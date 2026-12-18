import { CAFE_CATALOG_ID } from '../../a2ui/cafe-contract';

export const CAFE_REPLAY_MESSAGES: Record<string, unknown>[] = [
  {
    version: '1.0',
    createSurface: {
      surfaceId: 'cafe-replay',
      catalogId: CAFE_CATALOG_ID,
    },
  },
  {
    version: '1.0',
    updateComponents: {
      surfaceId: 'cafe-replay',
      components: [
        { id: 'root', component: 'Card', child: 'layout' },
        { id: 'layout', component: 'Column', children: ['intro', 'drink', 'outro'] },
        {
          id: 'intro',
          component: 'Text',
          text: 'A little something for your morning',
        },
        {
          id: 'drink',
          component: 'CafeMenuItem',
          itemId: 'oat-latte',
          name: { '@path': '/item/name' },
          description: { '@path': '/item/description' },
          price: { '@path': '/item/price' },
          category: 'drink',
          badge: { '@path': '/item/badge' },
        },
        {
          id: 'outro',
          component: 'Text',
          text: 'Every component above is part of the client-approved catalog.',
        },
      ],
    },
  },
  {
    version: '1.0',
    updateDataModel: {
      surfaceId: 'cafe-replay',
      path: '/',
      value: {
        item: {
          name: 'Honey oat latte',
          description: 'Double espresso, steamed oat milk and a little local honey.',
          price: 5.25,
          category: 'drink',
          badge: 'Guest favorite',
        },
      },
    },
  },
];
