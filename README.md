# ShopSphere — Full-Stack E-Commerce Platform with Secure Feature Flag Management

ShopSphere is a modular, full-stack e-commerce web application pairing a public **Customer Storefront** with a session-authenticated **Administrator Feature Flag Dashboard**. Both interfaces read from and synchronize against a centralized Node.js + Express + SQLite backend.

---

## 1. Problem Statement

In modern e-commerce engineering, deploying new UI layouts, themes, promotional banners, or experimental shopping tools directly to production without runtime controls increases release risk. Hardcoded toggles in frontend JavaScript expose administrative logic to end users and cannot be controlled safely across sessions. ShopSphere addresses this by separating public capability delivery from authenticated server-side configuration management.

## 2. Project Objectives

- Deliver a responsive, accessible e-commerce storefront using pure HTML5, CSS3, and Vanilla ES6+ JavaScript.
- Protect all administrative views and APIs with server-side SQLite sessions, `bcrypt` password hashing, `HttpOnly` cookies, and CSRF validation.
- Persist six storefront feature flags in SQLite and record every genuine configuration change in an immutable audit trail.
- Keep the customer storefront synchronized with backend flag changes without requiring manual page reloads.

## 3. Technologies Used

- **Frontend:** HTML5, CSS3 (custom design tokens, Container Queries, Popover API, native `<dialog>`), Vanilla JavaScript (ES6 modules).
- **Backend:** Node.js, Express.js, `express-session`, `helmet`, `express-rate-limit`, `dotenv`.
- **Database:** SQLite (`node:sqlite` built-in `DatabaseSync` with prepared statements and WAL mode).
- **Security:** `bcrypt` password hashing, server-side SQLite session store, `HttpOnly` + `SameSite=Lax` cookies (`Secure` in production), synchronizer CSRF tokens (`X-CSRF-Token`).

## 4. System Architecture

```text
ShopSphere/
├── client/
│   ├── admin/
│   │   ├── login.html          # Dedicated administrator sign-in page
│   │   └── index.html          # Protected 5-section admin dashboard
│   ├── store/
│   │   └── index.html          # Public customer e-commerce storefront
│   ├── assets/
│   │   ├── hero-showcase.svg   # Hero illustration
│   │   └── products/*.svg      # Consistent 4:3 demonstration product imagery
│   ├── css/
│   │   ├── base.css            # Color system, typography, theme tokens
│   │   ├── components.css      # Buttons, switches, modals, tables, validation
│   │   ├── dashboard.css       # Admin login & SaaS dashboard styles
│   │   ├── storefront.css      # Storefront layout, drawers, assistant widget
│   │   └── responsive.css      # 1440px down to 360px responsive rules
│   └── js/
│       ├── api.js              # Fetch client, CSRF injection, validation & dialog helpers
│       ├── auth.js             # Admin login form controller
│       ├── dashboard.js        # Overview, Feature Flags, Preview, Activity, Settings
│       ├── featureFlags.js     # Flag effect metadata & BroadcastChannel sync
│       ├── products.js         # 10 demonstration products across 4 categories
│       ├── cart.js             # Cart persistence, quantities, subtotal, simulated checkout
│       ├── wishlist.js         # Wishlist persistence & drawer rendering
│       ├── assistant.js        # Simulated rule-based JS shopping assistant
│       └── store.js            # Storefront state, search, filtering, live flag sync
└── server/
    ├── app.js                  # Express app, Helmet CSP, session store, page guards
    ├── database.js             # SQLite initialization, default flags, SQLiteSessionStore
    ├── database/
    │   └── schema.sql          # users, feature_flags, activity_logs, sessions tables
    ├── middleware/
    │   ├── auth.js             # requireAdminApi & requireAdminPage middleware
    │   └── csrf.js             # Session-bound CSRF token validation
    ├── routes/
    │   ├── authRoutes.js       # /api/auth/csrf, /login, /logout, /me
    │   ├── featureFlagRoutes.js# /api/admin/flags, /:flagKey, /reset
    │   ├── adminRoutes.js      # /api/admin/overview, /activity, /settings
    │   └── publicRoutes.js     # /api/public/flags, /health
    ├── services/
    │   └── featureFlagService.js # Centralized SQLite feature flag & audit logic
    ├── scripts/
    │   ├── init-db.js          # Schema + default flags initializer
    │   └── create-admin.js     # Secure CLI tool to create/update initial admin
    └── tests/
        └── run-tests.js        # End-to-end API & security integration test suite
```

## 5. Database Structure (`server/database/schema.sql`)

- **`users`**: Stores administrator accounts (`id`, `email`, `display_name`, `password_hash`, `role`, `created_at`). Public registration is disabled.
- **`feature_flags`**: Stores the six flags (`id`, `flag_key`, `name`, `description`, `category`, `enabled`, `default_enabled`, `updated_at`, `updated_by`).
- **`activity_logs`**: Records genuine admin mutations (`id`, `admin_id`, `admin_email`, `flag_key`, `feature_name`, `previous_value`, `new_value`, `action_type`, `created_at`).
- **`sessions`**: Stores serialized server-side sessions (`sid`, `sess`, `expired`).

## 6. The Six Feature Flags

1. **`dark_mode` (Dark Mode):** Switches the storefront between Warm Ivory light mode and Midnight Navy dark mode without reloading the page.
2. **`wishlist` (Wishlist):** Shows or hides wishlist heart buttons on product cards and the header Wishlist drawer.
3. **`flash_sale` (Flash Sale):** Displays or hides the seasonal Member Event promotional banner and 15% promotional catalog pricing.
4. **`ai_assistant` (AI Assistant):** Shows or hides the simulated rule-based JavaScript shopping assistant widget.
5. **`new_product_layout` (New Product Layout):** Switches the catalog between the standard 4-column vertical card grid and a 2-column horizontal editorial showcase with full product descriptions.
6. **`recommendations` (Recommendations):** Shows or hides the curated "Recommended for You" product section.

## 7. Authentication & Security Model

- Administrator passwords are hashed with `bcrypt` (12 salt rounds) before storage.
- Public administrator sign-up does not exist; accounts are provisioned via `npm run create-admin`.
- Sessions are stored in SQLite via `express-session` and delivered using `HttpOnly`, `SameSite=Lax`, and `Secure` (when `NODE_ENV=production`) cookies.
- Requesting `/admin` without a valid session triggers a server-side `302` redirect to `/admin/login`.
- Every `/api/admin/*` endpoint enforces `requireAdminApi`, and every state-changing request (`POST`, `PATCH`) enforces `verifyCsrf` using `X-CSRF-Token`.
- The public storefront endpoint `/api/public/flags` exposes only boolean flag values and the latest update timestamp.

## 8. Setup & Running Locally

### Step 1: Install Dependencies
```bash
cd ShopSphere
npm install
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env` and customize `SESSION_SECRET` and your initial administrator credentials:
```bash
cp .env.example .env
```

### Step 3: Initialize the SQLite Database
```bash
npm run init-db
```

### Step 4: Create the Initial Administrator Account
Run the CLI provisioning script (reads `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`, or accepts `--email`, `--password`, `--name`):
```bash
npm run create-admin
```
Or pass explicit arguments:
```bash
node server/scripts/create-admin.js --email admin@shopsphere.local --password "YourStrongPassword!2026" --name "Alex Rivera"
```

### Step 5: Start the Server
```bash
npm start
```

- **Customer Storefront:** `http://localhost:3000/`
- **Administrator Login:** `http://localhost:3000/admin/login`
- **Administrator Dashboard (protected):** `http://localhost:3000/admin`

## 9. Testing Instructions

Run the automated integration & security test suite:
```bash
npm test
```

The test suite creates a temporary SQLite database, starts the Express server on an ephemeral port, and verifies:
- Unauthenticated redirect from `/admin` to `/admin/login` and `401` rejections on `/api/admin/*`
- CSRF protection on login, flag mutations, reset, and logout
- Invalid credential rejection and public endpoint data minimization
- Toggling all 6 feature flags, persistence, validation errors, activity log recording, reset-to-defaults, and session invalidation on logout.
