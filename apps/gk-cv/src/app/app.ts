import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Certificate } from './certificate';
import { Contact } from './contact';
import { Education } from './education';
import { Experience } from './experience';
import { Hero } from './hero';
import { Nav } from './nav';
import { Skills } from './skills';

@Component({
  imports: [Nav, Hero, Skills, Experience, Certificate, Education, Contact],
  selector: 'gk-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gk-nav />
    <main>
      <gk-hero />
      <gk-skills />
      <gk-experience />
      <gk-certificate />
      <gk-education />
    </main>
    <gk-contact />
  `,
})
export class App {}
