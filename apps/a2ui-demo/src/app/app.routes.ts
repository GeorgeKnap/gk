import { Route } from '@angular/router';

export const appRoutes: Route[] = [
  {
    path: '',
    title: 'A2UI Café · Playground',
    loadChildren: () =>
      import('./features/playground/playground.routes').then((module) => module.PLAYGROUND_ROUTES),
  },
  {
    path: 'catalog',
    title: 'A2UI Café · Catalog',
    loadComponent: () =>
      import('./features/catalog/catalog').then((module) => module.CatalogComponent),
  },
  {
    path: 'replay',
    title: 'A2UI Café · Replay',
    loadChildren: () =>
      import('./features/replay/replay.routes').then((module) => module.REPLAY_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
