import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { CatalogComponent } from '@a2ui/angular';
import { CafeMenuItemApi } from './cafe-contract';

@Component({
  selector: 'app-cafe-menu-item',
  imports: [CurrencyPipe],
  template: `
    <article class="menu-item">
      <div class="menu-item-copy">
        <div class="menu-item-topline">
          <span class="category">{{ category() }}</span>
          @if (badge()) {
            <span class="badge">{{ badge() }}</span>
          }
        </div>
        <h3>{{ name() }}</h3>
        <p>{{ description() }}</p>
      </div>
      <strong class="price">{{ price() | currency: 'USD' }}</strong>
    </article>
  `,
  styles: `
    :host {
      display: block;
    }

    .menu-item {
      align-items: flex-start;
      background: #fffdf8;
      border: 1px solid #e8e1d4;
      border-radius: 1rem;
      display: flex;
      gap: 1rem;
      justify-content: space-between;
      padding: 1rem 1.1rem;
    }

    .menu-item-topline {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    .category,
    .badge {
      border-radius: 999px;
      font-size: 0.67rem;
      font-weight: 700;
      letter-spacing: 0.07em;
      padding: 0.3rem 0.55rem;
      text-transform: uppercase;
    }

    .category {
      background: #f3eadc;
      color: #705739;
    }

    .badge {
      background: #e6efe2;
      color: #4b6548;
      letter-spacing: 0;
      text-transform: none;
    }

    h3 {
      color: #30251f;
      font: 600 1.05rem/1.3 var(--serif, Georgia, serif);
      margin: 0.55rem 0 0.25rem;
    }

    p {
      color: #746b61;
      font-size: 0.83rem;
      line-height: 1.5;
      margin: 0;
      max-width: 35rem;
    }

    .price {
      color: #613f2c;
      flex: 0 0 auto;
      font-size: 0.95rem;
      padding-top: 0.15rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CafeMenuItemComponent extends CatalogComponent<typeof CafeMenuItemApi> {
  protected readonly name = computed(() => this.props().name?.value() ?? '');
  protected readonly description = computed(() => this.props().description?.value() ?? '');
  protected readonly category = computed(() => this.props().category?.value() ?? 'drink');
  protected readonly price = computed(() => this.props().price?.value() ?? 0);
  protected readonly badge = computed(() => this.props().badge?.value());
}
