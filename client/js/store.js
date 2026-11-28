import { escapeHtml, initAccessibleFormValidation, initDialogClosedByFallback } from './api.js';
import { onFlagsUpdatedMessage } from './featureFlags.js';
import { CATEGORIES, PRODUCTS, formatCurrency, getEffectivePrice } from './products.js';
import { CartController } from './cart.js';
import { WishlistController } from './wishlist.js';
import { ShoppingAssistant } from './assistant.js';

const state = {
  flags: {
    dark_mode: false,
    wishlist: true,
    flash_sale: true,
    ai_assistant: true,
    new_product_layout: false,
    recommendations: true
  },
  selectedCategory: 'All',
  searchQuery: '',
  sortBy: 'featured',
  lastConfigTimestamp: null
};

// DOM Elements
const siteHeader = document.getElementById('site-header');
const headerInner = document.getElementById('header-inner');
const siteMenu = document.getElementById('site-menu');
const menuBtn = document.getElementById('menu-button');

const flashSaleBanner = document.getElementById('flash-sale-banner');
const productGrid = document.getElementById('product-grid');
const catalogCountEl = document.getElementById('catalog-result-count');
const layoutModeBadge = document.getElementById('layout-mode-badge');
const recommendationsSection = document.getElementById('recommendations-section');
const recommendationsGrid = document.getElementById('recommendations-grid');
const searchInput = document.getElementById('store-search-input');
const sortSelect = document.getElementById('store-sort-select');
const categoryPillsContainer = document.getElementById('category-pills');
const quickViewDialog = document.getElementById('product-detail-dialog');
const quickViewBody = document.getElementById('quickview-body');
const navCatButtons = document.querySelectorAll('[data-nav-category]');
const syncWarningBanner = document.getElementById('sync-warning-banner');

// Cart & Wishlist Dialogs
const cartDialog = document.getElementById('cart-dialog');
const cartItemsEl = document.getElementById('cart-items');
const cartSubtotalEl = document.getElementById('cart-subtotal');
const cartCountEl = document.getElementById('cart-count');
const checkoutOpenBtn = document.getElementById('checkout-open-btn');

const wishlistDialog = document.getElementById('wishlist-dialog');
const wishlistOpenBtn = document.getElementById('wishlist-open-btn');
const wishlistItemsEl = document.getElementById('wishlist-items');
const wishlistCountEl = document.getElementById('wishlist-count');

const checkoutDialog = document.getElementById('checkout-dialog');
const checkoutSummaryEl = document.getElementById('checkout-summary');
const checkoutForm = document.getElementById('checkout-form');
const checkoutSuccessEl = document.getElementById('checkout-success');

const assistant = new ShoppingAssistant();
const cart = new CartController(refreshCartAndCatalog);
const wishlist = new WishlistController(refreshWishlistAndCatalog);

/* ==========================================================================
   Feature Flag Synchronization
   ========================================================================== */

function haveFlagsChanged(nextFlags) {
  const keys = new Set([...Object.keys(state.flags), ...Object.keys(nextFlags)]);
  for (const key of keys) {
    if (Boolean(state.flags[key]) !== Boolean(nextFlags[key])) {
      return true;
    }
  }
  return false;
}

function applyFeatureFlags(nextFlags, forceRender = false) {
  if (!forceRender && !haveFlagsChanged(nextFlags)) {
    return;
  }

  state.flags = { ...state.flags, ...nextFlags };

  // 1. Dark Mode (updates live without reload)
  document.documentElement.dataset.theme = state.flags.dark_mode ? 'dark' : 'light';

  // 2. Flash Sale banner & sale pricing
  if (flashSaleBanner) {
    flashSaleBanner.hidden = !state.flags.flash_sale;
  }
  cart.setFlashSale(state.flags.flash_sale);
  wishlist.setFlashSale(state.flags.flash_sale);

  // 3. Wishlist visibility
  if (wishlistOpenBtn) {
    wishlistOpenBtn.hidden = !state.flags.wishlist;
  }
  if (!state.flags.wishlist && wishlistDialog?.open) {
    wishlistDialog.close();
  }

  // 4. Simulated Shopping Assistant
  assistant.setEnabled(state.flags.ai_assistant);

  // 5. New Product Layout (4-col vertical grid vs 2-col horizontal showcase)
  if (productGrid) {
    productGrid.classList.toggle('layout-editorial', Boolean(state.flags.new_product_layout));
  }
  if (layoutModeBadge) {
    layoutModeBadge.textContent = state.flags.new_product_layout
      ? 'Showcase Layout Active'
      : 'Standard Grid';
  }

  // 6. Recommendations section
  if (recommendationsSection) {
    recommendationsSection.hidden = !state.flags.recommendations;
  }

  renderProducts();
  renderRecommendations();
  cart.render(cartItemsEl, cartSubtotalEl, cartCountEl, checkoutOpenBtn);
  wishlist.render(wishlistItemsEl, wishlistCountEl);
}

async function syncFlagsFromServer(forceRender = false) {
  try {
    const res = await fetch('/api/public/flags', {
      method: 'GET',
      cache: 'no-cache',
      headers: { Accept: 'application/json' }
    });
    if (res.status === 304) {
      if (syncWarningBanner) syncWarningBanner.hidden = true;
      return;
    }
    if (!res.ok) throw new Error(`Status ${res.status}`);
    const data = await res.json();
    if (!data || typeof data.flags !== 'object') {
      throw new Error('Invalid flag configuration response');
    }
    if (syncWarningBanner) syncWarningBanner.hidden = true;
    applyFeatureFlags(data.flags, forceRender);
    state.lastConfigTimestamp = data.updatedAt;
  } catch {
    if (syncWarningBanner) syncWarningBanner.hidden = false;
  }
}

function connectFlagStream() {
  if (typeof EventSource === 'undefined') return;
  try {
    const stream = new EventSource('/api/public/flags/stream');
    stream.addEventListener('flags', (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data?.flags) {
          if (syncWarningBanner) syncWarningBanner.hidden = true;
          applyFeatureFlags(data.flags);
          state.lastConfigTimestamp = data.updatedAt;
        }
      } catch {
        // Ignore malformed event payloads
      }
    });
  } catch {
    // Fallback polling remains active
  }
}

/* ==========================================================================
   Catalog & Recommendations Rendering
   ========================================================================== */

function getFilteredProducts() {
  const query = state.searchQuery.trim().toLowerCase();
  const filtered = PRODUCTS.filter((product) => {
    const matchesCategory =
      state.selectedCategory === 'All' || product.category === state.selectedCategory;
    if (!matchesCategory) return false;
    if (!query) return true;
    return (
      product.name.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query) ||
      product.description.toLowerCase().includes(query)
    );
  });

  const sorted = [...filtered];
  if (state.sortBy === 'price-asc') {
    sorted.sort(
      (a, b) => getEffectivePrice(a, state.flags.flash_sale) - getEffectivePrice(b, state.flags.flash_sale)
    );
  } else if (state.sortBy === 'price-desc') {
    sorted.sort(
      (a, b) => getEffectivePrice(b, state.flags.flash_sale) - getEffectivePrice(a, state.flags.flash_sale)
    );
  } else if (state.sortBy === 'rating') {
    sorted.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
  }
  return sorted;
}

function openProductQuickView(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product || !quickViewDialog || !quickViewBody) return;

  const isSale = Boolean(state.flags.flash_sale);
  const price = getEffectivePrice(product, isSale);
  const wishlisted = wishlist.has(product.id);

  document.getElementById('quickview-title').textContent = product.name;
  quickViewBody.innerHTML = `
    <div class="quickview-layout">
      <div class="quickview-media">
        <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" width="400" height="300">
      </div>
      <div style="display:flex; flex-direction:column; gap:0.75rem;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
          <span class="badge badge-category">${escapeHtml(product.category)}</span>
          <span class="product-rating">Rated ${product.rating.toFixed(1)} (${product.reviews} reviews)</span>
        </div>
        <p style="color:var(--text-secondary);">${escapeHtml(product.description)}</p>
        <div class="product-price-group">
          <span class="product-price" style="font-size:1.35rem;">${formatCurrency(price)}</span>
          ${isSale ? `<span class="product-price-compare">${formatCurrency(product.price)}</span>` : ''}
          ${isSale ? '<span class="badge badge-promo">15% Off Member Event</span>' : ''}
        </div>
        <p class="field-hint">Sample demonstration product data.</p>
        <div style="display:flex; gap:0.65rem; flex-wrap:wrap; margin-top:0.25rem;">
          <button type="button" class="btn btn-primary" data-qv-add="${escapeHtml(product.id)}">Add to Cart</button>
          ${
            state.flags.wishlist
              ? `<button type="button" class="btn btn-secondary" data-qv-wish="${escapeHtml(product.id)}">${
                  wishlisted ? 'Remove from Wishlist' : 'Save to Wishlist'
                }</button>`
              : ''
          }
        </div>
      </div>
    </div>
  `;
  quickViewDialog.showModal();
}

function renderProductCard(product) {
  const isSale = Boolean(state.flags.flash_sale);
  const price = getEffectivePrice(product, isSale);
  const wishlisted = wishlist.has(product.id);

  const wishlistControl = state.flags.wishlist
    ? `
      <button
        type="button"
        class="wishlist-toggle"
        aria-pressed="${wishlisted ? 'true' : 'false'}"
        aria-label="${wishlisted ? 'Remove' : 'Add'} ${escapeHtml(product.name)} ${wishlisted ? 'from' : 'to'} wishlist"
        data-wishlist-toggle="${escapeHtml(product.id)}"
      >
        <svg viewBox="0 0 24 24" fill="${wishlisted ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
        </svg>
      </button>
    `
    : '';

  const saleBadge = isSale
    ? '<span class="badge badge-promo">15% Off</span>'
    : '';

  const comparePrice = isSale
    ? `<span class="product-price-compare">${formatCurrency(product.price)}</span>`
    : '';

  return `
    <article class="card product-card">
      <div class="product-media">
        <button type="button" class="product-media-trigger" aria-label="View details for ${escapeHtml(product.name)}" data-quick-view="${escapeHtml(product.id)}">
          <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" width="400" height="300">
        </button>
        ${wishlistControl}
      </div>
      <div class="product-body">
        <div class="product-meta">
          <span>${escapeHtml(product.category)}</span>
          <span class="product-rating" aria-label="Rated ${product.rating} out of 5">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
            <span>${product.rating.toFixed(1)}</span>
            <span class="muted">(${product.reviews})</span>
          </span>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem;">
          <h3 class="product-title">
            <button type="button" class="product-title-btn" data-quick-view="${escapeHtml(product.id)}">${escapeHtml(product.name)}</button>
          </h3>
          ${saleBadge}
        </div>
        <p class="product-desc">${escapeHtml(product.description)}</p>
        <div class="product-footer">
          <div class="product-price-group">
            <span class="product-price">${formatCurrency(price)}</span>
            ${comparePrice}
          </div>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-add-to-cart="${escapeHtml(product.id)}"
          >Add to Cart</button>
        </div>
      </div>
    </article>
  `;
}

function renderProducts() {
  const filtered = getFilteredProducts();
  if (catalogCountEl) {
    catalogCountEl.textContent = `Showing ${filtered.length} of ${PRODUCTS.length} demo products`;
  }

  if (!productGrid) return;

  if (filtered.length === 0) {
    productGrid.innerHTML = `
      <div class="card empty-state" style="grid-column: 1 / -1;">
        <h3>No products match your search</h3>
        <p style="margin-bottom:1rem;">Try a different search term or reset the category filter.</p>
        <button type="button" class="btn btn-secondary btn-sm" id="reset-catalog-filters">Show All Products</button>
      </div>
    `;
    document.getElementById('reset-catalog-filters')?.addEventListener('click', () => {
      state.selectedCategory = 'All';
      state.searchQuery = '';
      if (searchInput) searchInput.value = '';
      updateCategoryActiveState();
      renderProducts();
    });
    return;
  }

  productGrid.innerHTML = filtered.map(renderProductCard).join('');
}

function renderRecommendations() {
  if (!recommendationsGrid) return;
  const recommended = PRODUCTS.filter((p) => p.recommended).slice(0, 4);
  recommendationsGrid.innerHTML = recommended.map(renderProductCard).join('');
}

function renderCategoryPills() {
  if (!categoryPillsContainer) return;
  categoryPillsContainer.innerHTML = CATEGORIES.map(
    (category) => `
      <button
        type="button"
        class="cat-pill"
        data-filter-category="${escapeHtml(category)}"
        aria-pressed="${category === state.selectedCategory ? 'true' : 'false'}"
      >${escapeHtml(category)}</button>
    `
  ).join('');
}

function updateCategoryActiveState() {
  document.querySelectorAll('[data-filter-category]').forEach((btn) => {
    btn.setAttribute(
      'aria-pressed',
      btn.dataset.filterCategory === state.selectedCategory ? 'true' : 'false'
    );
  });

  navCatButtons.forEach((btn) => {
    if (btn.dataset.navCategory === state.selectedCategory) {
      btn.setAttribute('aria-current', 'true');
    } else {
      btn.removeAttribute('aria-current');
    }
  });
}

function refreshCartAndCatalog() {
  cart.render(cartItemsEl, cartSubtotalEl, cartCountEl, checkoutOpenBtn);
}

function refreshWishlistAndCatalog() {
  wishlist.render(wishlistItemsEl, wishlistCountEl);
  renderProducts();
  renderRecommendations();
}

/* ==========================================================================
   Responsive Navbar Measurement (ResizeObserver)
   ========================================================================== */

function setupResponsiveNavbar() {
  if (!siteHeader || !headerInner || !siteMenu) return;

  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  let lastHeaderWidth = 0;

  // Fallback click handler if browser lacks Popover API
  if (!supportsPopover && menuBtn) {
    menuBtn.addEventListener('click', () => {
      siteMenu.classList.toggle(':popover-open');
    });
  }

  const updateNavLayout = () => {
    const currentWidth = headerInner.clientWidth;
    const isCurrentlyWide = siteHeader.classList.contains('is-wide');
    if (!isCurrentlyWide && currentWidth <= lastHeaderWidth) {
      return;
    }
    lastHeaderWidth = currentWidth;

    const wasOpen = supportsPopover && siteMenu.matches(':popover-open');
    siteHeader.classList.add('is-measuring', 'is-wide');
    siteMenu.removeAttribute('popover');

    const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth;
    if (!fitsInline) {
      siteHeader.classList.remove('is-wide');
      siteMenu.setAttribute('popover', 'auto');
      if (wasOpen) {
        try {
          siteMenu.showPopover();
        } catch {
          // Ignore if already open or detached
        }
      }
    }

    requestAnimationFrame(() => {
      siteHeader.classList.remove('is-measuring');
    });
  };

  const ro = new ResizeObserver(updateNavLayout);
  ro.observe(siteHeader);
  ro.observe(siteMenu);
  updateNavLayout();
}

/* ==========================================================================
   Event Listeners & Initialization
   ========================================================================== */

function wireStoreEvents() {
  // Category navigation (header & filter bar)
  const selectCategory = (category) => {
    state.selectedCategory = category;
    updateCategoryActiveState();
    renderProducts();
    if (Object.hasOwn(HTMLElement.prototype, 'popover') && siteMenu?.matches(':popover-open')) {
      siteMenu.hidePopover();
    } else {
      siteMenu?.classList.remove(':popover-open');
    }
  };

  navCatButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectCategory(btn.dataset.navCategory);
      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  categoryPillsContainer?.addEventListener('click', (event) => {
    const pill = event.target.closest('[data-filter-category]');
    if (pill) {
      selectCategory(pill.dataset.filterCategory);
    }
  });

  // Search & Sort inputs
  searchInput?.addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    renderProducts();
  });

  sortSelect?.addEventListener('change', (event) => {
    state.sortBy = event.target.value;
    renderProducts();
  });

  // Delegated product card clicks (Add to Cart, Wishlist Toggle, Quick View)
  const handleProductAction = (event) => {
    const addBtn = event.target.closest('[data-add-to-cart]');
    if (addBtn) {
      cart.addItem(addBtn.dataset.addToCart);
      return;
    }

    const wishBtn = event.target.closest('[data-wishlist-toggle]');
    if (wishBtn && state.flags.wishlist) {
      wishlist.toggle(wishBtn.dataset.wishlistToggle);
      return;
    }

    const qvBtn = event.target.closest('[data-quick-view]');
    if (qvBtn) {
      openProductQuickView(qvBtn.dataset.quickView);
    }
  };

  quickViewBody?.addEventListener('click', (event) => {
    const qvAdd = event.target.closest('[data-qv-add]');
    if (qvAdd) {
      cart.addItem(qvAdd.dataset.qvAdd);
      quickViewDialog.close();
      return;
    }
    const qvWish = event.target.closest('[data-qv-wish]');
    if (qvWish && state.flags.wishlist) {
      wishlist.toggle(qvWish.dataset.qvWish);
      openProductQuickView(qvWish.dataset.qvWish);
    }
  });

  productGrid?.addEventListener('click', handleProductAction);
  recommendationsGrid?.addEventListener('click', handleProductAction);

  // Cart Drawer Controls
  document.getElementById('cart-open-btn')?.addEventListener('click', () => {
    cart.render(cartItemsEl, cartSubtotalEl, cartCountEl, checkoutOpenBtn);
    cartDialog.showModal();
  });

  cartItemsEl?.addEventListener('click', (event) => {
    const incBtn = event.target.closest('[data-cart-inc]');
    if (incBtn) return cart.updateQuantity(incBtn.dataset.cartInc, 1);

    const decBtn = event.target.closest('[data-cart-dec]');
    if (decBtn) return cart.updateQuantity(decBtn.dataset.cartDec, -1);

    const remBtn = event.target.closest('[data-cart-remove]');
    if (remBtn) return cart.removeItem(remBtn.dataset.cartRemove);
  });

  // Wishlist Drawer Controls
  wishlistOpenBtn?.addEventListener('click', () => {
    if (!state.flags.wishlist) return;
    wishlist.render(wishlistItemsEl, wishlistCountEl);
    wishlistDialog.showModal();
  });

  wishlistItemsEl?.addEventListener('click', (event) => {
    const toCartBtn = event.target.closest('[data-wishlist-to-cart]');
    if (toCartBtn) {
      cart.addItem(toCartBtn.dataset.wishlistToCart);
      wishlist.remove(toCartBtn.dataset.wishlistToCart);
      return;
    }

    const remBtn = event.target.closest('[data-wishlist-remove]');
    if (remBtn) {
      wishlist.remove(remBtn.dataset.wishlistRemove);
    }
  });

  // Simulated Checkout Flow (no real payment info collected)
  checkoutOpenBtn?.addEventListener('click', () => {
    const items = cart.getDetailedItems();
    if (items.length === 0) return;

    checkoutSuccessEl.hidden = true;
    checkoutForm.hidden = false;

    const total = cart.getSubtotal();
    checkoutSummaryEl.innerHTML = `
      <strong>Order Summary (${cart.getTotalCount()} item${cart.getTotalCount() === 1 ? '' : 's'})</strong>
      <div class="muted" style="margin-top:0.25rem;">
        Subtotal: <strong style="color:var(--text-primary);">${formatCurrency(total)}</strong> (Simulated Demo — No payment collected)
      </div>
    `;

    cartDialog.close();
    checkoutDialog.showModal();
  });

  checkoutForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!checkoutForm.checkValidity()) {
      checkoutForm.querySelector(':invalid')?.focus();
      return;
    }

    const customerName = document.getElementById('checkout-name').value.trim();
    const orderNumber = `SS-DEMO-${Math.floor(100000 + Math.random() * 900000)}`;
    cart.clear();
    checkoutForm.hidden = true;
    checkoutSuccessEl.hidden = false;
    document.getElementById('checkout-confirmation-text').textContent =
      `Thank you, ${customerName}. Your simulated demo order ${orderNumber} has been recorded locally.`;
  });

  // Dialog close buttons
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeDialog)?.close();
    });
  });

  // Keyboard shortcut: '/' focuses catalog search when not typing in a field or modal
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (searchInput) {
      event.preventDefault();
      searchInput.focus();
    }
  });

  // Live backend synchronization (SSE stream + same-origin broadcast + focus + 15s fallback poll)
  onFlagsUpdatedMessage(() => syncFlagsFromServer());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncFlagsFromServer();
    }
  });
  window.addEventListener('focus', () => syncFlagsFromServer());
  // Defer SSE connection slightly after load so networkidle checks settle cleanly
  if (document.readyState === 'complete') {
    setTimeout(connectFlagStream, 1500);
  } else {
    window.addEventListener('load', () => setTimeout(connectFlagStream, 1500), { once: true });
  }
  setInterval(() => syncFlagsFromServer(), 15000);
}

async function initStorefront() {
  initDialogClosedByFallback();
  initAccessibleFormValidation(checkoutForm);
  renderCategoryPills();
  updateCategoryActiveState();
  setupResponsiveNavbar();
  assistant.init();
  wireStoreEvents();

  renderProducts();
  renderRecommendations();
  cart.render(cartItemsEl, cartSubtotalEl, cartCountEl, checkoutOpenBtn);
  wishlist.render(wishlistItemsEl, wishlistCountEl);

  await syncFlagsFromServer(true);
}

initStorefront();
