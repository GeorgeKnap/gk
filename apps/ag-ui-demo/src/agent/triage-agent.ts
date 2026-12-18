import { type BaseEvent, contentToText, EventType, type RunAgentInput } from '@ag-ui/core';

export type TicketCategory = 'billing' | 'outage' | 'account' | 'feature-request' | 'general';
export type TicketPriority = 'urgent' | 'high' | 'normal' | 'low';
export type TicketSentiment = 'negative' | 'neutral' | 'positive';

export interface Ticket {
  status: 'triaging' | 'triaged';
  subject: string;
  category: TicketCategory | null;
  priority: TicketPriority | null;
  sentiment: TicketSentiment | null;
  team: string | null;
}

export interface TriageState {
  ticket: Ticket;
}

export interface Triage {
  category: TicketCategory;
  priority: TicketPriority;
  sentiment: TicketSentiment;
  team: string;
}

const CATEGORY_RULES: [TicketCategory, RegExp][] = [
  ['outage', /\b(down|outage|crash\w*|500|503|timeout|not (loading|working)|unavailable)\b/],
  ['billing', /\b(charged?|refund|invoice|payment|billed|billing|subscription|price)\b/],
  ['account', /\b(password|log ?in|sign ?in|2fa|locked|account|email change)\b/],
  ['feature-request', /\b(feature|would be (nice|great)|suggest\w*|please add|wish)\b/],
];

const TEAMS: Record<TicketCategory, string> = {
  outage: 'Site Reliability',
  billing: 'Billing Ops',
  account: 'Identity & Access',
  'feature-request': 'Product',
  general: 'Customer Success',
};

export function triageTicket(text: string): Triage {
  const t = text.toLowerCase();
  const category = CATEGORY_RULES.find(([, re]) => re.test(t))?.[0] ?? 'general';

  const sentiment: TicketSentiment =
    /\b(angry|furious|frustrat\w*|unacceptable|terrible|awful|worst)\b|!{2,}/.test(t)
      ? 'negative'
      : /\b(thanks?|thank you|love|great)\b/.test(t)
        ? 'positive'
        : 'neutral';

  const widespread = /\b(production|all (our )?users|everyone|asap|urgent)\b/.test(t);
  const priority: TicketPriority =
    category === 'outage' || widespread
      ? 'urgent'
      : category === 'billing' || sentiment === 'negative'
        ? 'high'
        : category === 'feature-request'
          ? 'low'
          : 'normal';

  return { category, priority, sentiment, team: TEAMS[category] };
}

function subjectOf(text: string): string {
  const firstLine = text.trim().split(/\r?\n/)[0] ?? '';
  return firstLine.length > 70 ? `${firstLine.slice(0, 67)}…` : firstLine;
}

function draftReply(triage: Triage): string {
  const opening =
    triage.sentiment === 'negative'
      ? 'I’m sorry for the trouble — I understand how disruptive this is.'
      : 'Thanks for reaching out!';
  const body: Record<TicketCategory, string> = {
    outage:
      'Our Site Reliability team is investigating right now. We’ll post updates on the status page and follow up here as soon as service is restored.',
    billing:
      'I’ve passed this to Billing Ops, who will review the charges on your account and process any refund that is due within 1–2 business days.',
    account:
      'For your security, please use the “Forgot password” link. If you are still locked out, our Identity & Access team will verify your identity and restore access.',
    'feature-request':
      'I’ve shared your idea with our Product team. We can’t promise a timeline, but requests like this directly shape our roadmap.',
    general: 'A member of our Customer Success team will look into this and get back to you shortly.',
  };
  return (
    `Classified as ${triage.category} with ${triage.priority} priority ` +
    `(customer sentiment: ${triage.sentiment}). Routed to ${triage.team}.\n\n` +
    `Suggested reply:\n${opening} ${body[triage.category]}`
  );
}

export interface TriageAgentOptions {
  delayMs?: number;
  signal?: AbortSignal;
}

/** Streams AG-UI events that triage the latest user message as a support ticket. */
export async function* runTriageAgent(
  input: RunAgentInput,
  { delayMs = 250, signal }: TriageAgentOptions = {},
): AsyncGenerator<BaseEvent> {
  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      if (ms <= 0 || signal?.aborted) return resolve();
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true });
    });

  const { threadId, runId } = input;
  yield { type: EventType.RUN_STARTED, threadId, runId } as BaseEvent;

  const lastUser = [...input.messages].reverse().find((m) => m.role === 'user');
  const text = lastUser ? contentToText(lastUser.content).trim() : '';
  if (!text) {
    yield { type: EventType.RUN_ERROR, message: 'Paste a support ticket to triage.' } as BaseEvent;
    return;
  }

  const triage = triageTicket(text);
  const state: TriageState = {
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

  const steps: [string, Partial<Ticket>][] = [
    ['classify', { category: triage.category }],
    ['prioritize', { sentiment: triage.sentiment, priority: triage.priority }],
    ['route', { team: triage.team }],
  ];

  for (const [stepName, changes] of steps) {
    if (signal?.aborted) return;
    yield { type: EventType.STEP_STARTED, stepName } as BaseEvent;
    await pause(delayMs * 2);
    yield {
      type: EventType.STATE_DELTA,
      delta: Object.entries(changes).map(([key, value]) => ({
        op: 'replace',
        path: `/ticket/${key}`,
        value,
      })),
    } as BaseEvent;
    yield { type: EventType.STEP_FINISHED, stepName } as BaseEvent;
  }

  const messageId = `msg-${runId}`;
  yield { type: EventType.TEXT_MESSAGE_START, messageId, role: 'assistant' } as BaseEvent;
  for (const delta of draftReply(triage).match(/\S+\s*/g) ?? []) {
    if (signal?.aborted) return;
    await pause(delayMs / 5);
    yield { type: EventType.TEXT_MESSAGE_CONTENT, messageId, delta } as BaseEvent;
  }
  yield { type: EventType.TEXT_MESSAGE_END, messageId } as BaseEvent;

  yield {
    type: EventType.STATE_DELTA,
    delta: [{ op: 'replace', path: '/ticket/status', value: 'triaged' }],
  } as BaseEvent;
  yield { type: EventType.RUN_FINISHED, threadId, runId } as BaseEvent;
}
