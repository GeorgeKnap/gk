import { Route } from '@angular/router';
import { CAFE_RENDERER_PROVIDERS } from '../../a2ui/cafe-renderer-providers';

export const PLAYGROUND_ROUTES: Route[] = [
  {
    path: '',
    title: 'A2UI Café · Playground',
    providers: CAFE_RENDERER_PROVIDERS,
    loadComponent: () => import('./playground').then((module) => module.PlaygroundComponent),
  },
];
