import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CAFE_CATALOG_ID } from '../../a2ui/cafe-contract';

interface CatalogEntry {
  name: string;
  group: string;
  summary: string;
  properties?: string[];
  custom?: boolean;
}

const CATALOG_ENTRIES: CatalogEntry[] = [
  {
    name: 'CafeMenuItem',
    group: 'Café',
    summary: 'A native Angular menu card with name, description, price and dietary badge.',
    properties: [
      'itemId: string',
      'name: string',
      'description: string',
      'price: number',
      'category: drink | bakery',
      'badge?: string',
    ],
    custom: true,
  },
  { name: 'Button', group: 'Actions', summary: 'A button with a typed agent or renderer action.' },
  { name: 'Card', group: 'Layout', summary: 'A contained surface for related content.' },
  {
    name: 'CheckBox',
    group: 'Input',
    summary: 'A boolean choice bound to the surface data model.',
  },
  {
    name: 'ChoicePicker',
    group: 'Input',
    summary: 'A single or multiple choice from a fixed option set.',
  },
  { name: 'Column', group: 'Layout', summary: 'Stacks child components vertically.' },
  {
    name: 'DateTimeInput',
    group: 'Input',
    summary: 'A date or time value bound to the surface data model.',
  },
  { name: 'Divider', group: 'Layout', summary: 'Separates neighboring content.' },
  { name: 'Icon', group: 'Content', summary: 'A named icon from the renderer catalog.' },
  { name: 'Image', group: 'Content', summary: 'An image from an approved URL.' },
  { name: 'List', group: 'Layout', summary: 'Repeats a child template for data-model items.' },
  { name: 'Modal', group: 'Layout', summary: 'A dialog surface with a trigger and content.' },
  { name: 'Row', group: 'Layout', summary: 'Places child components horizontally.' },
  { name: 'Slider', group: 'Input', summary: 'A bounded numeric value with a range.' },
  { name: 'Tabs', group: 'Layout', summary: 'Switches between labeled content panels.' },
  { name: 'Text', group: 'Content', summary: 'Plain or markdown text with optional styling.' },
  { name: 'TextField', group: 'Input', summary: 'A text value bound to the surface data model.' },
  { name: 'AudioPlayer', group: 'Media', summary: 'A native audio player.' },
  { name: 'Video', group: 'Media', summary: 'A native video player.' },
];

@Component({
  selector: 'app-catalog',
  templateUrl: './catalog.html',
  styleUrl: './catalog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogComponent {
  protected readonly catalogId = CAFE_CATALOG_ID;
  protected readonly groups = [...new Set(CATALOG_ENTRIES.map((entry) => entry.group))].map(
    (name) => ({
      name,
      entries: CATALOG_ENTRIES.filter((entry) => entry.group === name),
    }),
  );
}
