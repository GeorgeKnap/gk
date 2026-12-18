import { BasicCatalog, createComponentImplementation } from '@a2ui/angular';
import { CAFE_CATALOG_ID, CafeMenuItemApi } from './cafe-contract';
import { CafeMenuItemComponent } from './menu-item-card';

export function createCafeCatalog(): BasicCatalog {
  return new BasicCatalog({
    id: CAFE_CATALOG_ID,
    extraComponents: [createComponentImplementation(CafeMenuItemApi, CafeMenuItemComponent)],
  });
}
