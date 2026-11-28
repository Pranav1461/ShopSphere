/**
 * Shared Feature Flag Helpers & Same-Origin Broadcast Synchronization
 */

export const FLAG_EFFECT_DESCRIPTIONS = {
  dark_mode: {
    enabledEffect: 'Customer storefront renders in the midnight dark color scheme immediately without reload.',
    disabledEffect: 'Customer storefront renders in the warm ivory light color scheme.'
  },
  wishlist: {
    enabledEffect: 'Wishlist heart buttons on product cards and header wishlist drawer are active.',
    disabledEffect: 'Wishlist buttons and wishlist drawer controls are hidden from customers.'
  },
  flash_sale: {
    enabledEffect: 'Promotional flash sale banner appears at the top of the storefront with sale pricing.',
    disabledEffect: 'Promotional flash sale banner and promo badges are hidden.'
  },
  ai_assistant: {
    enabledEffect: 'Simulated rule-based shopping assistant widget is visible in the storefront corner.',
    disabledEffect: 'Shopping assistant launcher and chat panel are hidden from the storefront.'
  },
  new_product_layout: {
    enabledEffect: 'Catalog switches to the 2-column horizontal editorial showcase with product descriptions.',
    disabledEffect: 'Catalog uses the classic 4-column vertical product grid.'
  },
  recommendations: {
    enabledEffect: 'Curated "Recommended for You" product section is displayed below the main catalog.',
    disabledEffect: 'Recommended products section is hidden from the storefront.'
  }
};

const channel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('shopsphere-flags') : null;

/**
 * Notifies any open storefront tabs on the same origin that feature flags changed.
 * Storefront tabs still verify state from /api/public/flags as the source of truth.
 */
export function notifyFlagsUpdated() {
  if (channel) {
    channel.postMessage({ type: 'flags-updated', timestamp: Date.now() });
  }
}

export function onFlagsUpdatedMessage(callback) {
  if (!channel) return () => {};
  const handler = (event) => {
    if (event.data?.type === 'flags-updated') {
      callback();
    }
  };
  channel.addEventListener('message', handler);
  return () => channel.removeEventListener('message', handler);
}
