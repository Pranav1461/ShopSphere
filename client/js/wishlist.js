import { escapeHtml, showToast } from './api.js';
import { PRODUCTS, formatCurrency, getEffectivePrice } from './products.js';

const STORAGE_KEY = 'shopsphere_wishlist_v1';

export class WishlistController {
  constructor(onChange) {
    this.productIds = this.load();
    this.onChange = onChange;
    this.isFlashSale = false;
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.productIds));
    } catch {
      // Ignore storage errors
    }
    this.onChange?.();
  }

  setFlashSale(enabled) {
    this.isFlashSale = Boolean(enabled);
  }

  has(productId) {
    return this.productIds.includes(productId);
  }

  toggle(productId) {
    const product = PRODUCTS.find((p) => p.id === productId);
    if (!product) return;

    if (this.has(productId)) {
      this.productIds = this.productIds.filter((id) => id !== productId);
      showToast(`Removed ${product.name} from wishlist.`, 'info');
    } else {
      this.productIds.push(productId);
      showToast(`Saved ${product.name} to wishlist.`, 'success');
    }
    this.save();
  }

  remove(productId) {
    this.productIds = this.productIds.filter((id) => id !== productId);
    this.save();
  }

  getCount() {
    return this.productIds.length;
  }

  render(containerEl, countEl) {
    if (countEl) countEl.textContent = String(this.getCount());
    if (!containerEl) return;

    const savedProducts = this.productIds
      .map((id) => PRODUCTS.find((p) => p.id === id))
      .filter(Boolean);

    if (savedProducts.length === 0) {
      containerEl.innerHTML = `
        <div class="empty-state">
          <h3>Your wishlist is empty</h3>
          <p>Select the heart icon on any product card to save items for later.</p>
        </div>
      `;
      return;
    }

    containerEl.innerHTML = savedProducts
      .map((product) => {
        const price = getEffectivePrice(product, this.isFlashSale);
        return `
          <div class="cart-item">
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}">
            <div>
              <div class="cart-item-title">${escapeHtml(product.name)}</div>
              <div class="cart-item-price">${escapeHtml(product.category)} &middot; ${formatCurrency(price)}</div>
              <div style="margin-top:0.4rem;">
                <button type="button" class="btn btn-primary btn-sm" data-wishlist-to-cart="${escapeHtml(product.id)}">
                  Move to Cart
                </button>
              </div>
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              aria-label="Remove ${escapeHtml(product.name)} from wishlist"
              data-wishlist-remove="${escapeHtml(product.id)}"
            >Remove</button>
          </div>
        `;
      })
      .join('');
  }
}
