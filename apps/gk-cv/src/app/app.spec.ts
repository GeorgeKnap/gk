import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('renders the CV sections', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h1')?.textContent).toContain('George Knap');
    for (const id of ['skills', 'experience', 'certificate', 'education']) {
      expect(el.querySelector(`#${id}`)).not.toBeNull();
    }
    expect(el.querySelector('#principles')).toBeNull();
    const mobileCertificateLink = el.querySelector<HTMLAnchorElement>(
      '#certificate a[aria-label="Open certificate in a new tab"]',
    );
    expect(mobileCertificateLink?.target).toBe('_blank');
    expect(mobileCertificateLink?.href).toContain('gk_senior_angular_cert.pdf');
    expect(el.querySelector('dialog')).toBeNull();
    expect(el.textContent).not.toContain('My coding style');
    expect(el.querySelectorAll('#experience li.reveal').length).toBeGreaterThan(0);
  });
});
