import { escapeHtml, showToast } from './api.js';
import { PRODUCTS, formatCurrency, getEffectivePrice } from './products.js';

const STORAGE_KEY = 'shopsphere_cart_v1';

export class CartController {
  constructor(onChange) {
    this.items = this.load();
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch {
      // Ignore storage quota errors
    }
    this.onChange?.();
  }

  setFlashSale(enabled) {
    this.isFlashSale = Boolean(enabled);
  }

  getTotalCount() {
    return this.items.reduce((sum, item) => sum + item.quantity, 0);
  }

  getDetailedItems() {
    return this.items
      .map((entry) => {
        const product = PRODUCTS.find((p) => p.id === entry.productId);
        if (!product) return null;
        const unitPrice = getEffectivePrice(product, this.isFlashSale);
        return {
          product,
          quantity: entry.quantity,
          unitPrice,
          lineTotal: unitPrice * entry.quantity
        };
      })
      .filter(Boolean);
  }

  getSubtotal() {
    return this.getDetailedItems().reduce((sum, item) => sum + item.lineTotal, 0);
  }

  addItem(productId) {
    const product = PRODUCTS.find((p) => p.id === productId);
    if (!product) return;

    const existing = this.items.find((item) => item.productId === productId);
    if (existing) {
      existing.quantity += 1;
    } else {
      this.items.push({ productId, quantity: 1 });
    }
    this.save();
    showToast(`Added ${product.name} to cart.`, 'success');
  }

  updateQuantity(productId, delta) {
    const idx = this.items.findIndex((item) => item.productId === productId);
    if (idx === -1) return;

    const nextQty = this.items[idx].quantity + delta;
    if (nextQty <= 0) {
      this.items.splice(idx, 1);
    } else {
      this.items[idx].quantity = Math.min(nextQty, 99);
    }
    this.save();
  }

  removeItem(productId) {
    this.items = this.items.filter((item) => item.productId !== productId);
    this.save();
  }

  clear() {
    this.items = [];
    this.save();
  }

  render(containerEl, subtotalEl, countEl, checkoutBtn) {
    const count = this.getTotalCount();
    if (countEl) countEl.textContent = String(count);

    const detailed = this.getDetailedItems();
    const subtotal = this.getSubtotal();
    if (subtotalEl) subtotalEl.textContent = formatCurrency(subtotal);
    if (checkoutBtn) checkoutBtn.disabled = detailed.length === 0;

    if (!containerEl) return;

    if (detailed.length === 0) {
      containerEl.innerHTML = `
        <div class="empty-state">
          <h3>Your cart is empty</h3>
          <p>Add demonstration items from the catalog to test quantity and subtotal calculations.</p>
        </div>
      `;
      return;
    }

    containerEl.innerHTML = detailed
      .map(
        ({ product, quantity, unitPrice, lineTotal }) => `
        <div class="cart-item">
          <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}">
          <div>
            <div class="cart-item-title">${escapeHtml(product.name)}</div>
            <div class="cart-item-price">${formatCurrency(unitPrice)} each &middot; Line: ${formatCurrency(lineTotal)}</div>
            <div class="qty-controls">
              <button
                type="button"
                class="qty-btn"
                aria-label="Decrease quantity of ${escapeHtml(product.name)}"
                data-cart-dec="${escapeHtml(product.id)}"
              >&minus;</button>
              <span class="qty-value" aria-label="Quantity">${quantity}</span>
              <button
                type="button"
                class="qty-btn"
                aria-label="Increase quantity of ${escapeHtml(product.name)}"
                data-cart-inc="${escapeHtml(product.id)}"
              >+</button>
            </div>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            aria-label="Remove ${escapeHtml(product.name)} from cart"
            data-cart-remove="${escapeHtml(product.id)}"
          >Remove</button>
        </div>
      `
      )
      .join('');
  }
}
