/**
 * ShopSphere Demonstration Product Catalog
 * All items, prices, and ratings are sample demonstration data.
 */

export const CATEGORIES = [
  'All',
  'Electronics',
  'Fashion',
  'Accessories',
  'Home & Living'
];

export const PRODUCTS = [
  {
    id: 'prod-wireless-headphones',
    name: 'Wireless Headphones',
    category: 'Electronics',
    price: 149.0,
    promoPrice: 126.65,
    rating: 4.8,
    reviews: 124,
    recommended: true,
    image: '/assets/products/wireless-headphones.svg',
    description:
      'Active noise-canceling over-ear headphones with 35-hour battery life and memory-foam cushions.'
  },
  {
    id: 'prod-smart-watch',
    name: 'Smart Watch',
    category: 'Electronics',
    price: 219.0,
    promoPrice: 186.15,
    rating: 4.7,
    reviews: 98,
    recommended: true,
    image: '/assets/products/smart-watch.svg',
    description:
      'AMOLED fitness and notification watch with brushed aluminum casing and 7-day battery endurance.'
  },
  {
    id: 'prod-running-shoes',
    name: 'Running Shoes',
    category: 'Fashion',
    price: 118.0,
    promoPrice: 100.3,
    rating: 4.7,
    reviews: 86,
    recommended: false,
    image: '/assets/products/running-shoes.svg',
    description:
      'Breathable engineered-knit road runners with responsive foam cushioning for daily mileage.'
  },
  {
    id: 'prod-casual-backpack',
    name: 'Casual Backpack',
    category: 'Accessories',
    price: 78.0,
    promoPrice: 66.3,
    rating: 4.8,
    reviews: 142,
    recommended: true,
    image: '/assets/products/casual-backpack.svg',
    description:
      'Water-resistant 22L commuter pack with a padded 16-inch laptop sleeve and quick-access pockets.'
  },
  {
    id: 'prod-mechanical-keyboard',
    name: 'Mechanical Keyboard',
    category: 'Electronics',
    price: 129.0,
    promoPrice: 109.65,
    rating: 4.9,
    reviews: 210,
    recommended: true,
    image: '/assets/products/mechanical-keyboard.svg',
    description:
      'Compact 75% tactile mechanical keyboard with PBT keycaps, aluminum frame, and USB-C connectivity.'
  },
  {
    id: 'prod-desk-lamp',
    name: 'Desk Lamp',
    category: 'Home & Living',
    price: 68.0,
    promoPrice: 57.8,
    rating: 4.8,
    reviews: 64,
    recommended: false,
    image: '/assets/products/desk-lamp.svg',
    description:
      'Articulated architectural task lamp with stepless warm-to-daylight dimming for focused study.'
  },
  {
    id: 'prod-smartphone-stand',
    name: 'Smartphone Stand',
    category: 'Home & Living',
    price: 36.0,
    promoPrice: 30.6,
    rating: 4.7,
    reviews: 53,
    recommended: false,
    image: '/assets/products/smartphone-stand.svg',
    description:
      'Weighted machined-aluminum desk dock with adjustable viewing angle and cable pass-through.'
  },
  {
    id: 'prod-bluetooth-speaker',
    name: 'Bluetooth Speaker',
    category: 'Electronics',
    price: 89.0,
    promoPrice: 75.65,
    rating: 4.6,
    reviews: 77,
    recommended: false,
    image: '/assets/products/bluetooth-speaker.svg',
    description:
      'Portable 360-degree acoustic speaker with IPX6 splash resistance and dual passive radiators.'
  },
  {
    id: 'prod-merino-overshirt',
    name: 'Merino Wool Overshirt',
    category: 'Fashion',
    price: 94.0,
    promoPrice: 79.9,
    rating: 4.5,
    reviews: 41,
    recommended: false,
    image: '/assets/products/merino-overshirt.svg',
    description:
      'Midweight tailored overshirt woven from breathable merino blend with dual utility chest pockets.'
  },
  {
    id: 'prod-leather-cardholder',
    name: 'Leather Cardholder',
    category: 'Accessories',
    price: 44.0,
    promoPrice: 37.4,
    rating: 4.6,
    reviews: 68,
    recommended: false,
    image: '/assets/products/leather-cardholder.svg',
    description:
      'Slim vegetable-tanned full-grain card sleeve holding up to six cards plus folded bills.'
  }
];

export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(amount);
}

export function getEffectivePrice(product, isFlashSale) {
  return isFlashSale ? product.promoPrice : product.price;
}
