import { Route } from '@angular/router';
import { CAFE_RENDERER_PROVIDERS } from '../../a2ui/cafe-renderer-providers';

export const REPLAY_ROUTES: Route[] = [
  {
    path: '',
    title: 'A2UI Café · Replay',
    providers: CAFE_RENDERER_PROVIDERS,
    loadComponent: () => import('./replay').then((module) => module.ReplayComponent),
  },
];
