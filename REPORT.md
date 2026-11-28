# Project Report — ShopSphere Full-Stack E-Commerce Platform with Feature Flag Management

**Project Type:** Academic Full-Stack Web Engineering Project  
**Tech Stack:** HTML5, CSS3, Vanilla JavaScript (ES6+ Modules), Node.js, Express.js, SQLite (`node:sqlite`), `bcrypt`, `express-session`  
**Interfaces:** Customer Storefront (`/`) · Protected Admin Console (`/admin/login` & `/admin`)

---

## 1. Executive Summary

**ShopSphere** is a full-stack e-commerce platform combining a public **Customer Storefront** with a session-authenticated **Administrator Feature Flag Dashboard** backed by SQLite. Rather than hardcoding toggles in frontend JavaScript, ShopSphere centralizes all runtime configuration on the Express + SQLite backend, enforces server-side administrator authentication and CSRF validation on every mutation, records an immutable audit trail of genuine configuration changes, and synchronizes the customer storefront dynamically without requiring page reloads.

---

## 2. Problem Statement & Objectives

Deploying visual themes, layout changes, promotional banners, or experimental shopping tools without runtime kill-switches increases release risk. Client-only toggles also expose administrative state to end users.

ShopSphere solves this with five core objectives:

1. **Server-Side Security:** Protect all administrative HTML routes and `/api/admin/*` endpoints with `bcrypt` password verification, `HttpOnly` + `SameSite=Lax` session cookies stored in SQLite, and timing-safe synchronizer CSRF tokens (`X-CSRF-Token`).
2. **Data Minimization:** Expose only the six public boolean flag states and latest update timestamp on `/api/public/flags`, never leaking administrator accounts or internal metadata.
3. **Six Live Feature Flags:** Control `dark_mode`, `wishlist`, `flash_sale`, `ai_assistant`, `new_product_layout`, and `recommendations` cleanly from SQLite.
4. **Genuine Auditability:** Persist every real flag toggle and reset in `activity_logs` with administrator email, previous value, new value, action type, and timestamp—never fabricating history.
5. **Accessible, Responsive Design:** Deliver WCAG AA contrast, keyboard navigation, native `<dialog>` modals, and zero horizontal overflow from `1440px` desktops down to `360px` mobile viewports.

---

## 3. System Architecture & Database Schema

### 3.1 Modular Directory Structure

- **Frontend (`client/`):**
  - `store/index.html` + `js/store.js`, `js/products.js`, `js/cart.js`, `js/wishlist.js`, `js/assistant.js`: Public storefront with 10 demonstration products across 4 categories, search, category filters, sorting, Quick-View modal, Cart drawer, Wishlist drawer, simulated checkout, and rule-based assistant.
  - `admin/login.html` + `js/auth.js`: Dedicated admin sign-in page with deferred `:user-invalid` validation and password visibility toggle.
  - `admin/index.html` + `js/dashboard.js`, `js/featureFlags.js`, `js/api.js`: Protected 5-section dashboard (`Overview`, `Feature Flags`, `Store Preview`, `Activity Log`, `Settings`).
  - `css/base.css`, `css/components.css`, `css/dashboard.css`, `css/storefront.css`, `css/responsive.css`: Shared design tokens (`Outfit` + `IBM Plex Sans` + `JetBrains Mono`), Midnight Navy / Warm Ivory / Deep Teal / Terracotta Coral palette, and responsive breakpoints.
- **Backend (`server/`):**
  - `app.js`: Express app, `helmet` CSP, SQLite-backed `express-session`, and server-enforced `requireAdminPage` redirects.
  - `database.js` & `database/schema.sql`: SQLite schema (`users`, `feature_flags`, `activity_logs`, `sessions`) and idempotent seeding.
  - `middleware/auth.js` & `middleware/csrf.js`: Session verification, role checks, and CSRF protection.
  - `services/featureFlagService.js`: Centralized transactional service for flag reads, updates, resets, overview metrics, and activity queries.
  - `routes/`: `authRoutes.js`, `featureFlagRoutes.js`, `adminRoutes.js`, and `publicRoutes.js`.

---

## 4. Visual Walkthrough — Administrator Views

### 4.1 Administrator Login (`/admin/login`)

Dedicated sign-in surface with split-panel layout, accessible labels and hints above inputs, deferred validation feedback, password show/hide toggle, and CSRF-protected authentication. No public administrator registration route exists; accounts are provisioned securely via `npm run create-admin`.

![ShopSphere Administrator Login Page on Desktop](docs/screenshots/admin-login-desktop.png)

---

### 4.2 Admin Dashboard — Overview (`/admin`)

Displays dynamically calculated SQLite metrics (`Total Feature Flags`, `Enabled Flags`, `Disabled Flags`, `Last Configuration Update`), a real-data category coverage breakdown chart, and the latest genuine configuration audit entries.

![ShopSphere Admin Overview Dashboard with Live KPIs and Category Chart](docs/screenshots/admin-overview-desktop.png)

---

### 4.3 Feature Flags Management Console

Displays all six storefront feature flags with their unique identifier (`flag_key`), category badge, description, current status indicator, accessible toggle switch (`role="switch"`), last updated timestamp, search, category/status filters, and a confirmation-gated **Reset All to Defaults** action.

![ShopSphere Admin Feature Flags Management View](docs/screenshots/admin-feature-flags-desktop.png)

---

### 4.4 Store Preview

Summarizes the active storefront effect of every enabled or disabled feature flag and embeds a synchronized live preview of `/` alongside a button to open the Customer Storefront in a separate tab.

![ShopSphere Admin Store Preview View](docs/screenshots/admin-store-preview-desktop.png)

---

### 4.5 Activity Log

Records every genuine administrator toggle or reset operation (`admin_email`, `feature_name`, `flag_key`, `previous_value`, `new_value`, `action_type`, `created_at`) with search and filtering by feature or action type.

![ShopSphere Admin Activity Log Table](docs/screenshots/admin-activity-log-desktop.png)

---

### 4.6 Settings

Shows the signed-in administrator profile, server-side session policy (`HttpOnly` cookie TTL), logout trigger, and a reference table comparing default vs. current SQLite states for all six flags.

![ShopSphere Admin Settings View](docs/screenshots/admin-settings-desktop.png)

---

## 5. Visual Walkthrough — Customer Storefront Views

### 5.1 Customer Storefront — Default Light Mode (`1440x900`)

The default storefront combines the **Flash Sale** promotional banner (`flash_sale`), responsive category header navigation, Midnight Navy hero section, 4-column product catalog (`Wishlist` hearts, ratings, sale prices), **Recommended for You** section (`recommendations`), and the **Shopping Help** assistant launcher (`ai_assistant`).

![ShopSphere Customer Storefront in Light Mode on Desktop](docs/screenshots/storefront-light-desktop.png)

---

### 5.2 Live Feature Flag Effects: Dark Mode + New Product Layout

Toggling `dark_mode` and `new_product_layout` ON in the Admin Dashboard switches the open storefront immediately without reload (`data-theme="dark"` with `color-scheme: dark`), hides disabled sections cleanly, and transforms the catalog into the 2-column horizontal editorial showcase displaying full product descriptions.

![ShopSphere Storefront with Dark Mode and Editorial Showcase Layout Enabled](docs/screenshots/storefront-dark-editorial-desktop.png)

---

### 5.3 Product Quick-View Modal (`<dialog>`)

Clicking any product image or title opens a native modal `<dialog>` showing full product details, rating summary, effective promotional pricing, **Add to Cart**, and **Save to Wishlist** (when `wishlist` is enabled).

![ShopSphere Product Quick-View Modal](docs/screenshots/storefront-quickview.png)

---

### 5.4 Shopping Cart Drawer & Simulated Checkout

The slide-over Cart `<dialog>` supports quantity increments/decrements, item removal, automatic subtotal calculation (`tabular-nums`), and a demonstration-only Simulated Checkout modal that collects no real payment details.

![ShopSphere Shopping Cart Drawer with Live Subtotal](docs/screenshots/storefront-cart-drawer.png)

---

### 5.5 Simulated Rule-Based Shopping Assistant

Controlled by the `ai_assistant` flag, the Shopping Help widget provides predefined quick prompts and deterministic JavaScript keyword matching for product discovery, budget picks, promotional pricing, and demo shipping policies without calling any external AI API.

![ShopSphere Simulated Shopping Assistant Panel](docs/screenshots/storefront-assistant.png)

---

## 6. Testing & Verification Results

| Verification Suite | Scope | Outcome |
| --- | --- | --- |
| **Backend Integration & Security (`npm test`)** | Unauthenticated `/admin` redirect & `401` API guards, minimal `/api/public/flags`, CSRF rejection (`403`), invalid login (`401`), SQLite flag toggle & audit log, reset-to-defaults, logout invalidation | **3/3 Passing** |
| **Playwright End-to-End Browser Suite** | `1440x900`, `1366x768`, `1024x768`, `768x1024`, `390x844`, `360x780` overflow checks; all images loaded; Quick-View, sort, search, filters, cart, simulated checkout, wishlist, assistant, admin login, all 5 views, all 6 live flags, reset, logout | **Passed (0 console errors, 0 broken images, 0 overflow)** |
| **Impeccable Browser Quality Detector** | Live DOM/computed-style checks on `/` (`1440x900` & `390x844`) and `/admin/login` (`1440x900`) for WCAG AA contrast, typography, spacing, and anti-patterns | **0 Findings (`[]`)** |

---

## 7. Conclusion

ShopSphere demonstrates how clean vanilla web standards paired with an authenticated Express + SQLite backend can deliver a secure, responsive, and visually intentional e-commerce platform with real-time feature flag orchestration.
