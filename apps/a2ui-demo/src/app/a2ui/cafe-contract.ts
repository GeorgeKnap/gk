import { DynamicNumberSchema, DynamicStringSchema } from '@a2ui/web_core/v1_0';
import type { ComponentApi } from '@a2ui/web_core';
import { z } from 'zod';

export const CAFE_CATALOG_ID = 'https://gk.dev/catalogs/cafe/v1/catalog.json';

export const CafeMenuItemApi = {
  name: 'CafeMenuItem',
  schema: z.object({
    itemId: z.string().describe('Stable ID from the cafe menu.'),
    name: DynamicStringSchema.describe('Name of the drink or pastry.'),
    description: DynamicStringSchema.describe('Short, appetizing menu description.'),
    price: DynamicNumberSchema.describe('Price in US dollars.'),
    category: z.enum(['drink', 'bakery']).describe('Which cafe menu section contains this item.'),
    badge: DynamicStringSchema.optional().describe('Optional short dietary or popularity label.'),
  }),
} satisfies ComponentApi;

export type CafeMenuItem = z.infer<typeof CafeMenuItemApi.schema>;

export const CAFE_MENU: CafeMenuItem[] = [
  {
    itemId: 'oat-latte',
    name: 'Honey oat latte',
    description: 'Double espresso, steamed oat milk and a little local honey.',
    price: 5.25,
    category: 'drink',
    badge: 'Guest favorite',
  },
  {
    itemId: 'maple-cold-brew',
    name: 'Maple cold brew',
    description: 'Slow-steeped coffee with a splash of maple cream.',
    price: 4.75,
    category: 'drink',
  },
  {
    itemId: 'cardamom-bun',
    name: 'Cardamom morning bun',
    description: 'Flaky, buttery layers rolled in fragrant cardamom sugar.',
    price: 4.5,
    category: 'bakery',
    badge: 'Baked today',
  },
  {
    itemId: 'lemon-loaf',
    name: 'Lemon olive-oil loaf',
    description: 'Bright lemon cake with a tender olive-oil crumb.',
    price: 3.95,
    category: 'bakery',
  },
];
