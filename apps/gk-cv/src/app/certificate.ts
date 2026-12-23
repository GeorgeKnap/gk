import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'gk-certificate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="certificate" class="mx-auto max-w-5xl px-6 py-24">
      <h2 class="reveal text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
        Senior Angular Developer Certification
      </h2>
      <div
        class="reveal relative mt-8 aspect-[1.414/1] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-800"
      >
        <iframe
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 h-full w-full border-0 bg-white"
          src="assets/gk_senior_angular_cert.pdf#toolbar=0&navpanes=0&scrollbar=0&view=Fit"
          tabindex="-1"
          title="Certificate thumbnail"
        ></iframe>
        <a
          href="assets/gk_senior_angular_cert.pdf"
          target="_blank"
          rel="noopener"
          aria-label="Open certificate in a new tab"
          class="absolute inset-0 flex cursor-pointer items-end justify-center p-5 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-ng-violet sm:hidden"
        ></a>
      </div>
    </section>
  `,
})
export class Certificate {}
