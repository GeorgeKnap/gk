import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { A2uiRendererService } from '@a2ui/angular';
import { AgentActionBus } from './agent-action-bus';

type SessionStatus = 'idle' | 'connecting' | 'streaming' | 'error';

interface AgentRequest {
  sessionId: string;
  prompt?: string;
  message?: Record<string, unknown>;
}

export interface TraceEntry {
  direction: 'to agent' | 'from agent';
  payload: unknown;
}

@Injectable({ providedIn: 'root' })
export class AgentSession {
  private readonly renderer = inject(A2uiRendererService);
  private readonly actionBus = inject(AgentActionBus);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sessionId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `cafe-${Date.now()}`;
  private activeRequest?: AbortController;
  private readonly disconnectActionBus = this.actionBus.connect((message) => {
    this.trace.update((entries) => [...entries, { direction: 'to agent', payload: message }]);
    void this.request({ message });
  });

  readonly surfaceId = 'cafe-order';
  readonly status = signal<SessionStatus>('idle');
  readonly error = signal('');
  readonly trace = signal<TraceEntry[]>([]);
  readonly hasSurface = signal(false);
  readonly isBusy = computed(() => this.status() === 'connecting' || this.status() === 'streaming');
  readonly statusLabel = computed(() => {
    switch (this.status()) {
      case 'connecting':
        return 'Connecting to the café agent…';
      case 'streaming':
        return 'The agent is composing your interface…';
      case 'error':
        return 'The agent could not complete this turn.';
      default:
        return 'Ready when you are.';
    }
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.disconnectActionBus();
      this.activeRequest?.abort();
    });
  }

  sendPrompt(prompt: string): Promise<void> {
    return this.request({ prompt });
  }

  clearTrace(): void {
    this.trace.set([]);
  }

  private async request(request: Omit<AgentRequest, 'sessionId'>): Promise<void> {
    if (this.isBusy()) {
      return;
    }

    const controller = new AbortController();
    this.activeRequest = controller;
    this.status.set('connecting');
    this.error.set('');

    try {
      const response = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, sessionId: this.sessionId }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = (await response.json()) as { error?: unknown };
        const message =
          typeof body.error === 'string'
            ? body.error
            : `The agent request failed (${response.status}).`;
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error('The server did not provide a response stream.');
      }

      this.status.set('streaming');
      await this.readEvents(response.body.getReader(), controller.signal);
      if (!controller.signal.aborted) {
        this.status.set('idle');
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.error.set(
          error instanceof Error ? error.message : 'An unexpected agent error occurred.',
        );
        this.status.set('error');
      }
    } finally {
      if (this.activeRequest === controller) {
        this.activeRequest = undefined;
      }
    }
  }

  private async readEvents(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    signal: AbortSignal,
  ): Promise<void> {
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done }).replaceAll('\r\n', '\n');

        let boundary = buffer.indexOf('\n\n');
        while (boundary >= 0) {
          this.processEventBlock(buffer.slice(0, boundary));
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf('\n\n');
        }

        if (done) {
          break;
        }
      }

      if (buffer.trim()) {
        this.processEventBlock(buffer);
      }
    } finally {
      reader.releaseLock();
    }
  }

  private processEventBlock(block: string): void {
    const lines = block.split('\n');
    const eventName =
      lines
        .find((line) => line.startsWith('event:'))
        ?.slice(6)
        .trim() ?? 'message';
    const data = lines
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');

    if (!data) {
      return;
    }

    const payload: unknown = JSON.parse(data);
    if (eventName === 'error') {
      const message =
        typeof payload === 'object' &&
        payload !== null &&
        'error' in payload &&
        typeof payload.error === 'string'
          ? payload.error
          : 'The agent stream failed.';
      throw new Error(message);
    }

    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      throw new Error('The server sent an invalid A2UI message.');
    }

    this.renderer.processMessages(payload as Record<string, unknown>);
    if (this.getSurfaceId(payload as Record<string, unknown>) === this.surfaceId) {
      this.hasSurface.set(!('deleteSurface' in payload));
    }
    this.trace.update((entries) => [...entries, { direction: 'from agent', payload }]);
  }

  private getSurfaceId(payload: Record<string, unknown>): string | undefined {
    for (const key of ['createSurface', 'updateComponents', 'updateDataModel', 'deleteSurface']) {
      const envelope = payload[key];
      if (
        typeof envelope === 'object' &&
        envelope !== null &&
        'surfaceId' in envelope &&
        typeof envelope.surfaceId === 'string'
      ) {
        return envelope.surfaceId;
      }
    }
    return undefined;
  }
}
