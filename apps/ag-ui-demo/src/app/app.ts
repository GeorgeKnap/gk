import { HttpAgent } from '@ag-ui/client';
import type { BaseEvent } from '@ag-ui/core';
import { Component, computed, signal } from '@angular/core';
import type { AgentInfo, Ticket, TriageState } from '../agent/triage-agent';

type StepStatus = 'pending' | 'active' | 'done';

interface LoggedEvent {
  seq: number;
  type: string;
  payload: string;
}

const STEPS = ['analyze', 'route', 'draft-reply'] as const;

const SAMPLES = [
  {
    label: 'Outage',
    text: 'Dashboard is down for all our users\nSince 9:00 every page returns a 503 error. Our whole support team is blocked — please fix this ASAP!!',
  },
  {
    label: 'Billing',
    text: 'Charged twice for my March invoice\nHi, I was billed twice for the Pro subscription this month. Could you refund the duplicate payment? Thanks.',
  },
  {
    label: 'Feature idea',
    text: 'Dark mode would be great\nLove the app! It would be nice to have a dark mode for late-night work.',
  },
];

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  protected readonly samples = SAMPLES;
  protected readonly ticketText = signal(SAMPLES[0].text);
  protected readonly running = signal(false);
  protected readonly ticket = signal<Ticket | null>(null);
  protected readonly agentInfo = signal<AgentInfo | null>(null);
  protected readonly reply = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly cancelled = signal(false);
  protected readonly events = signal<LoggedEvent[]>([]);
  protected readonly stepStatus = signal<Record<string, StepStatus>>({});
  protected readonly steps = computed(() =>
    STEPS.map((name) => ({ name, status: this.stepStatus()[name] ?? 'pending' })),
  );
  private agent: HttpAgent | null = null;

  protected onInput(event: Event): void {
    this.ticketText.set((event.target as HTMLTextAreaElement).value);
  }

  /** Aborting the request closes the SSE connection, which also stops the server-side model call. */
  protected cancel(): void {
    if (!this.running()) return;
    this.cancelled.set(true);
    this.agent?.abortRun();
  }

  protected async triage(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const text = this.ticketText().trim();
    if (!text || this.running()) return;

    this.running.set(true);
    this.ticket.set(null);
    this.agentInfo.set(null);
    this.reply.set('');
    this.error.set(null);
    this.cancelled.set(false);
    this.events.set([]);
    this.stepStatus.set({});

    // One thread per ticket; the user's ticket text is the only message.
    const agent = (this.agent = new HttpAgent({
      url: '/api/agent',
      threadId: crypto.randomUUID(),
      initialMessages: [{ id: crypto.randomUUID(), role: 'user', content: text }],
    }));

    try {
      await agent.runAgent(
        {},
        {
          onEvent: ({ event }) => this.log(event),
          onStateChanged: ({ state }) => {
            const { ticket, agent: info } = state as Partial<TriageState>;
            this.ticket.set(ticket ?? null);
            this.agentInfo.set(info ?? null);
          },
          onStepStartedEvent: ({ event }) => this.setStep(event.stepName, 'active'),
          onStepFinishedEvent: ({ event }) => this.setStep(event.stepName, 'done'),
          onTextMessageContentEvent: ({ event }) => this.reply.update((r) => r + event.delta),
          onRunErrorEvent: ({ event }) => {
            if (!this.cancelled()) this.error.set(event.message);
          },
        },
      );
    } catch (e) {
      if (!this.cancelled()) {
        this.error.update((current) => current ?? (e instanceof Error ? e.message : 'Run failed'));
      }
    } finally {
      this.running.set(false);
      this.agent = null;
    }
  }

  private log(event: BaseEvent): void {
    const { type, ...payload } = event;
    this.events.update((list) => [
      ...list,
      { seq: list.length + 1, type, payload: JSON.stringify(payload, null, 2) },
    ]);
  }

  private setStep(name: string, status: StepStatus): void {
    this.stepStatus.update((s) => ({ ...s, [name]: status }));
  }
}
