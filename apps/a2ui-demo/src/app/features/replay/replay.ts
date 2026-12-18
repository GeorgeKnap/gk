import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { A2uiRendererService, SurfaceComponent } from '@a2ui/angular';
import { CAFE_REPLAY_MESSAGES } from './replay-fixture';

const STEP_TITLES = ['Create the surface', 'Describe the component tree', 'Stream the data model'];

@Component({
  selector: 'app-replay',
  imports: [JsonPipe, SurfaceComponent],
  templateUrl: './replay.html',
  styleUrl: './replay.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReplayComponent {
  private readonly renderer = inject(A2uiRendererService);
  private readonly runId = signal(1);
  protected readonly surfaceId = computed(() => `cafe-replay-${this.runId()}`);
  protected readonly step = signal(0);
  protected readonly appliedMessages = signal<Record<string, unknown>[]>([]);
  protected readonly error = signal('');
  protected readonly totalSteps = CAFE_REPLAY_MESSAGES.length;
  protected readonly stepTitles = STEP_TITLES;
  protected readonly hasComponents = computed(() => this.step() > 1);
  protected readonly isComplete = computed(() => this.step() === this.totalSteps);

  protected advance(): void {
    if (this.step() >= this.totalSteps) {
      return;
    }

    try {
      const message = this.messageForStep(this.step());
      this.renderer.processMessages(message);
      this.appliedMessages.update((messages) => [...messages, message]);
      this.step.update((step) => step + 1);
      this.error.set('');
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'The sample message could not be rendered.',
      );
    }
  }

  protected restart(): void {
    this.renderer.processMessages({
      version: '1.0',
      deleteSurface: { surfaceId: this.surfaceId() },
    });
    this.runId.update((runId) => runId + 1);
    this.step.set(0);
    this.appliedMessages.set([]);
    this.error.set('');
    this.advance();
  }

  private messageForStep(index: number): Record<string, unknown> {
    const message = structuredClone(CAFE_REPLAY_MESSAGES[index]);
    const envelope =
      message['createSurface'] ?? message['updateComponents'] ?? message['updateDataModel'];
    if (typeof envelope !== 'object' || envelope === null) {
      throw new Error('The recorded A2UI message has no surface envelope.');
    }

    return {
      ...message,
      [message['createSurface']
        ? 'createSurface'
        : message['updateComponents']
          ? 'updateComponents'
          : 'updateDataModel']: {
        ...envelope,
        surfaceId: this.surfaceId(),
      },
    };
  }
}
