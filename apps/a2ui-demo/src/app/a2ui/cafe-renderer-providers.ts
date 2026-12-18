import { inject } from '@angular/core';
import { A2uiRendererService, provideA2UI } from '@a2ui/angular';
import { AgentActionBus } from '../agent/agent-action-bus';
import { AgentSession } from '../agent/agent-session';
import { createCafeCatalog } from './cafe-catalog';

export const CAFE_RENDERER_PROVIDERS = [
  AgentActionBus,
  AgentSession,
  A2uiRendererService,
  provideA2UI(() => {
    const actionBus = inject(AgentActionBus);
    return {
      catalogs: [createCafeCatalog()],
      processorOptions: {
        unifiedOutbound: true,
        outboundListener: (message) => actionBus.dispatch(message),
      },
    };
  }),
];
