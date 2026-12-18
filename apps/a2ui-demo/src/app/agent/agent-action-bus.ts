import { Injectable } from '@angular/core';

type ActionHandler = (message: Record<string, unknown>) => void;

@Injectable()
export class AgentActionBus {
  private handler?: ActionHandler;

  connect(handler: ActionHandler): () => void {
    this.handler = handler;
    return () => {
      if (this.handler === handler) {
        this.handler = undefined;
      }
    };
  }

  dispatch(message: unknown): void {
    if (typeof message !== 'object' || message === null || !('action' in message)) {
      return;
    }

    if (!this.handler) {
      throw new Error('The A2UI action was sent before an agent session was ready.');
    }

    this.handler(message as Record<string, unknown>);
  }
}
