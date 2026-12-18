import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required, submit } from '@angular/forms/signals';
import { JsonPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SurfaceComponent } from '@a2ui/angular';
import { AgentSession } from '../../agent/agent-session';

const EXAMPLE_PROMPTS = [
  'A large oat latte, not too sweet',
  'Surprise me with something sweet',
  'Show me a coffee and a pastry under $10',
];

@Component({
  selector: 'app-playground',
  imports: [FormField, JsonPipe, RouterLink, SurfaceComponent],
  templateUrl: './playground.html',
  styleUrl: './playground.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaygroundComponent {
  protected readonly agent = inject(AgentSession);
  protected readonly promptModel = signal({ text: '' });
  protected readonly promptForm = form(this.promptModel, (schema) => {
    required(schema.text, { message: 'Enter a request for the café agent.' });
    minLength(schema.text, 4, { message: 'Use at least four characters.' });
    maxLength(schema.text, 500, { message: 'Keep your request under 500 characters.' });
  });
  protected readonly examplePrompts = EXAMPLE_PROMPTS;
  protected readonly inspectorOpen = signal(false);
  protected readonly canSend = computed(
    () => !this.agent.isBusy() && this.promptForm.text().valid(),
  );
  protected readonly surfaceId = this.agent.surfaceId;
  protected readonly hasSurface = this.agent.hasSurface;

  protected choosePrompt(prompt: string): void {
    this.promptModel.update((model) => ({ ...model, text: prompt }));
  }

  protected async submitPrompt(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    await submit(this.promptForm, async () => {
      const prompt = this.promptModel().text.trim();
      if (!prompt) {
        return;
      }

      this.promptModel.update((model) => ({ ...model, text: '' }));
      await this.agent.sendPrompt(prompt);
    });
  }
}
