import { type BaseEvent, contentToText, EventType, type RunAgentInput } from '@ag-ui/core';
import { z } from 'zod';

export const MAX_TICKET_LENGTH = 4000;

export const ClassificationSchema = z.object({
  category: z.enum(['billing', 'outage', 'account', 'feature-request', 'general']),
  priority: z.enum(['urgent', 'high', 'normal', 'low']),
  sentiment: z.enum(['negative', 'neutral', 'positive']),
});

export type Classification = z.infer<typeof ClassificationSchema>;
export type TicketCategory = Classification['category'];

export interface Triage extends Classification {
  team: string;
}

export interface Ticket {
  status: 'triaging' | 'triaged';
  subject: string;
  category: TicketCategory | null;
  priority: Classification['priority'] | null;
  sentiment: Classification['sentiment'] | null;
  team: string | null;
}

export interface AgentInfo {
  model: string;
}

export interface TriageState {
  agent: AgentInfo;
  ticket: Ticket;
}

/** The model-facing operations the agent needs; implemented by `createOpenAiLlm` or test fakes. */
export interface TriageLlm {
  readonly model: string;
  /** Returns the model's raw JSON text; the agent validates it. */
  classify(ticket: string, signal: AbortSignal): Promise<string>;
  streamReply(ticket: string, triage: Triage, signal: AbortSignal): AsyncIterable<string>;
}

/** Routing stays in code so ticket text can never steer a ticket to an arbitrary team. */
export const TEAMS: Record<TicketCategory, string> = {
  outage: 'Site Reliability',
  billing: 'Billing Ops',
  account: 'Identity & Access',
  'feature-request': 'Product',
  general: 'Customer Success',
};

function parseClassification(raw: string): Classification {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('The model returned invalid JSON for the classification.');
  }
  const result = ClassificationSchema.safeParse(json);
  if (!result.success) {
    throw new Error('The model returned a classification that does not match the schema.');
  }
  return result.data;
}

/** Text of the latest user message, i.e. the ticket. */
export function ticketText(input: RunAgentInput): string {
  const lastUser = [...input.messages].reverse().find((m) => m.role === 'user');
  return lastUser ? contentToText(lastUser.content).trim() : '';
}

function subjectOf(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  return firstLine.length > 70 ? `${firstLine.slice(0, 67)}…` : firstLine;
}

const patch = (fields: Partial<Ticket>) =>
  Object.entries(fields).map(([key, value]) => ({ op: 'replace', path: `/ticket/${key}`, value }));

export interface TriageAgentOptions {
  llm: TriageLlm;
  signal?: AbortSignal;
}

/**
 * Streams AG-UI events that triage the latest user message as a support ticket.
 * When `signal` aborts, the generator stops quietly; the caller decides what to report.
 */
export async function* runTriageAgent(
  input: RunAgentInput,
  { llm, signal = new AbortController().signal }: TriageAgentOptions,
): AsyncGenerator<BaseEvent> {
  const { threadId, runId } = input;
  yield { type: EventType.RUN_STARTED, threadId, runId } as BaseEvent;

  const text = ticketText(input);
  if (!text || text.length > MAX_TICKET_LENGTH) {
    const message = text
      ? `Tickets are limited to ${MAX_TICKET_LENGTH} characters.`
      : 'Paste a support ticket to triage.';
    yield { type: EventType.RUN_ERROR, message } as BaseEvent;
    return;
  }

  const state: TriageState = {
    agent: { model: llm.model },
    ticket: {
      status: 'triaging',
      subject: subjectOf(text),
      category: null,
      priority: null,
      sentiment: null,
      team: null,
    },
  };
  yield { type: EventType.STATE_SNAPSHOT, snapshot: state } as BaseEvent;

  try {
    yield { type: EventType.STEP_STARTED, stepName: 'analyze' } as BaseEvent;
    const classification = parseClassification(await llm.classify(text, signal));
    if (signal.aborted) return;
    yield { type: EventType.STATE_DELTA, delta: patch(classification) } as BaseEvent;
    yield { type: EventType.STEP_FINISHED, stepName: 'analyze' } as BaseEvent;

    yield { type: EventType.STEP_STARTED, stepName: 'route' } as BaseEvent;
    const triage: Triage = { ...classification, team: TEAMS[classification.category] };
    if (signal.aborted) return;
    yield { type: EventType.STATE_DELTA, delta: patch({ team: triage.team }) } as BaseEvent;
    yield { type: EventType.STEP_FINISHED, stepName: 'route' } as BaseEvent;

    yield { type: EventType.STEP_STARTED, stepName: 'draft-reply' } as BaseEvent;
    const messageId = `msg-${runId}`;
    yield { type: EventType.TEXT_MESSAGE_START, messageId, role: 'assistant' } as BaseEvent;
    for await (const delta of llm.streamReply(text, triage, signal)) {
      if (signal.aborted) return;
      if (delta) yield { type: EventType.TEXT_MESSAGE_CONTENT, messageId, delta } as BaseEvent;
    }
    yield { type: EventType.TEXT_MESSAGE_END, messageId } as BaseEvent;
    yield { type: EventType.STEP_FINISHED, stepName: 'draft-reply' } as BaseEvent;

    yield { type: EventType.STATE_DELTA, delta: patch({ status: 'triaged' }) } as BaseEvent;
    yield { type: EventType.RUN_FINISHED, threadId, runId } as BaseEvent;
  } catch (error) {
    if (signal.aborted) return;
    const message = error instanceof Error ? error.message : 'The agent failed.';
    yield { type: EventType.RUN_ERROR, message } as BaseEvent;
  }
}
