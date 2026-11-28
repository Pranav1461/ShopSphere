import { PRODUCTS, formatCurrency } from './products.js';

/**
 * Simulated Rule-Based Shopping Assistant
 * Uses deterministic JavaScript keyword matching and predefined responses.
 * Does not connect to any external AI API.
 */
export class ShoppingAssistant {
  constructor() {
    this.shell = document.getElementById('assistant-shell');
    this.launcher = document.getElementById('assistant-launcher');
    this.panel = document.getElementById('assistant-panel');
    this.closeBtn = document.getElementById('assistant-close');
    this.messagesEl = document.getElementById('assistant-messages');
    this.form = document.getElementById('assistant-form');
    this.input = document.getElementById('assistant-input');
    this.quickPrompts = document.querySelectorAll('[data-assistant-prompt]');
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;

    this.appendMessage(
      'Hello! I am the ShopSphere simulated shopping assistant (predefined JavaScript responses). Ask about products, categories, flash sale pricing, or demo checkout.',
      'bot'
    );

    this.launcher?.addEventListener('click', () => {
      const opening = this.panel.hidden;
      this.panel.hidden = !opening;
      this.launcher.setAttribute('aria-expanded', String(opening));
      if (opening) {
        this.input?.focus();
      }
    });

    this.closeBtn?.addEventListener('click', () => {
      this.panel.hidden = true;
      this.launcher.setAttribute('aria-expanded', 'false');
      this.launcher.focus();
    });

    this.quickPrompts.forEach((btn) => {
      btn.addEventListener('click', () => {
        const promptText = btn.dataset.assistantPrompt;
        if (promptText) {
          this.handleUserMessage(promptText);
        }
      });
    });

    this.form?.addEventListener('submit', (event) => {
      event.preventDefault();
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = '';
      this.handleUserMessage(text);
    });
  }

  setEnabled(enabled) {
    if (!this.shell) return;
    this.shell.hidden = !enabled;
    if (!enabled && this.panel) {
      this.panel.hidden = true;
      this.launcher?.setAttribute('aria-expanded', 'false');
    }
  }

  appendMessage(text, sender) {
    if (!this.messagesEl) return;
    const bubble = document.createElement('div');
    bubble.className = `chat-msg chat-msg-${sender}`;
    bubble.textContent = text;
    this.messagesEl.append(bubble);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  handleUserMessage(text) {
    this.appendMessage(text, 'user');
    const reply = this.generatePredefinedReply(text);
    this.appendMessage(reply, 'bot');
  }

  generatePredefinedReply(inputText) {
    const q = inputText.toLowerCase();

    if (q.includes('shipping') || q.includes('return') || q.includes('delivery')) {
      return 'Demo store policy: Standard shipping is complimentary over $75, with simulated 30-day returns. No real orders or payments are processed.';
    }

    if (q.includes('sale') || q.includes('discount') || q.includes('promo')) {
      return 'When the Flash Sale feature flag is enabled by an administrator, eligible demonstration products display 15% promotional member pricing.';
    }

    if (q.includes('top') || q.includes('best') || q.includes('rated') || q.includes('recommend')) {
      const top = [...PRODUCTS].sort((a, b) => b.rating - a.rating).slice(0, 3);
      return `Highest-rated demo picks: ${top
        .map((p) => `${p.name} (${p.rating}/5, ${formatCurrency(p.price)})`)
        .join('; ')}.`;
    }

    if (q.includes('under') || q.includes('cheap') || q.includes('budget')) {
      const affordable = PRODUCTS.filter((p) => p.price <= 80);
      return `Items under $80: ${affordable
        .map((p) => `${p.name} (${formatCurrency(p.price)})`)
        .join(', ')}.`;
    }

    const matchedCategory = ['electronics', 'fashion', 'accessories', 'home'].find((c) =>
      q.includes(c)
    );
    if (matchedCategory) {
      const items = PRODUCTS.filter((p) =>
        p.category.toLowerCase().includes(matchedCategory)
      );
      return `${items.length} products in that category: ${items
        .map((p) => `${p.name} (${formatCurrency(p.price)})`)
        .join(', ')}.`;
    }

    const matchedProduct = PRODUCTS.find(
      (p) =>
        q.includes(p.name.toLowerCase()) ||
        p.name
          .toLowerCase()
          .split(' ')
          .some((word) => word.length > 3 && q.includes(word))
    );
    if (matchedProduct) {
      return `${matchedProduct.name} (${matchedProduct.category}, ${formatCurrency(
        matchedProduct.price
      )}): ${matchedProduct.description}`;
    }

    if (q.includes('cart') || q.includes('checkout') || q.includes('pay')) {
      return 'Use "Add to Cart" on any product card, then open the Cart drawer to adjust quantities or test the simulated checkout.';
    }

    return 'I can answer questions about our 10 demo products, categories (Electronics, Fashion, Accessories, Home & Living), top-rated picks, items under $80, or shipping/checkout simulation.';
  }
}
