DAD'S EXPENSE

App name: SuiDhaaga

Product Requirements & Technical Build Specification

Expo / React Native • Android-first • Local-first • QRD v1.0

1. Product Overview

Dad's Expense is a simple personal credit-card expense tracker designed around one primary job: recording a card expense in under 10 seconds. The experience must feel premium, calm, clean and native rather than like accounting software.

Primary interaction:

Unlock → Swipe/select 3D card → Enter amount + particular and Category → Optional receipt → Save

2. Product Principles

Fast: the common expense-entry flow should require minimal typing and no unnecessary confirmation screens.

Card-first: credit cards are the visual centerpiece of the home screen.

Simple: advanced analytics exist, but never interfere with quick expense entry.

Offline-first: core functionality must work without internet access.

Private: no full card numbers, CVVs, banking credentials or unnecessary personal data.

Premium UI: warm off-white surfaces, soft shadows, rounded components, realistic 3D cards and restrained animation.

3. Platform & Technology

Expo + React Native + TypeScript

Expo Router for navigation

react-native-reanimated for card/transition animation

react-native-gesture-handler for swipe interactions

expo-sqlite for persistent local data

expo-local-authentication for Android biometrics

expo-image-picker and/or expo-camera for receipt capture

Zustand for lightweight application state

React Hook Form + Zod for transaction/card forms

A maintained React Native chart library for dashboard charts

4. Navigation

Bottom navigation
├── Left: Dashboard
├── Center: + Add Transaction (large primary action)
└── Right: Settings

Home/card experience is the primary Add Transaction entry point.
The selected card should be preserved when opening the transaction form.

5. Authentication & App Lock

First launch and subsequent app launches must support biometric unlock.

Detect available Android biometric capability instead of hard-coding 'Face ID'.

Use Face Unlock, Fingerprint or generic Biometric Unlock wording based on device capability.

Provide device authentication/PIN fallback where supported.

Support configurable auto-lock: immediately, 1 minute, 5 minutes, or disabled.

Biometrics are a local app-access gate, not a server authentication system.

6. Home Screen / 3D Card Carousel

The home screen is the most important screen.

Header: 'Good Morning, User! 👋' with optional notification/profile controls. (profile creation and first card/add-on card creation on first launch and more cards are added later)

Section title: My Cards with Add Card action.

Centerpiece: horizontally swipeable 3D credit-card carousel.

Selected card is larger, centered and visually in front.

Adjacent cards are partially visible, scaled down and rotated in perspective.

Use Reanimated interpolation for translateX, scale, rotateY, perspective, opacity and depth/z-order.

Swipe should feel physical and settle on exactly one card.

Show pagination dots.

Selected card becomes the default card for Add Transaction.

Below the carousel: compact monthly spending summary and top categories.

Avoid overcrowding the home screen with full analytics.

7. Credit Card Model

Card
- id
- bankName
- cardName
- lastFourDigits
- cardNetwork
- creditLimit
- availableLimit
- billingDate
- dueDate
- appearance / gradient
- isPrimary or addon card ?
- createdAt
- updatedAt

Never store full card number, CVV, PIN or banking credentials.

8. Add Transaction

Required:

Amount

Particular and basic category

Optional / automatic:

Selected card: current carousel card

Date: today by default, but can be changed

Category: user-selectable; default Uncategorized/Other

Receipt: camera photo or gallery/screenshot

Add Transaction
[3D selected card]
Amount             ₹ 2,450.00
Particular         DMart
Category           Groceries >
Date               Today
Receipt            [preview] [ + Upload ]
[ Save Transaction ]

9. Receipt Handling

Allow Take Photo and Choose from Gallery.

Show a thumbnail after attachment.

Allow replacing/removing the receipt.

Store image files in app-local storage; store only the file URI/reference in SQLite.

Do not store large receipt images as SQLite blobs.

10. Transaction Flow

Select card
    ↓
Tap +
    ↓
Enter amount
    ↓
Enter particular
    ↓
Optional category/date/receipt
    ↓
Save
    ↓
Short success confirmation
    ↓
Return to previous/home state

Do not force a second review screen for normal transactions.

11. Categories

Groceries

Fuel

Food & Dining

Shopping

Bills & Utilities

Medical

Travel

Education

Home

Transport

Electronics

Gifts

Credit Card Payment (for the amount paid towards the credit card balance)

Other

Categories must be editable from Settings.

12. Dashboard

Date range selector: Today, This Week, This Month, Last Month, This Year, Custom.

Card filter: All Cards or a specific card.

Table by card + addon card filter (totals)

Category filter.

Total spending with comparison against previous equivalent period.

Spending trend line chart.

Category donut chart.

Recent transactions list with See All.

Dashboard must support filtering without changing the underlying transaction data.

13. Transaction History & Details

Search by particular/merchant text.

Filter by card, category and date.

Sort newest first by default.

Transaction detail screen shows amount, particular, card, category, date and receipt.

Allow edit and delete.

Deleting a transaction should require confirmation.

14. Settings

Manage Cards and Addon Cards (addon cards are billed on the main card or separately should be an option)

Manage Categories

Currency

Date Format

Theme

Biometric Unlock

Change PIN / device-auth fallback settings

Auto Lock

Backup & Restore

Export Data (csv/json)

Import Data

About / Version

Delete All Data

15. Local-First Data Architecture

App
├── SQLite
│   ├── cards
│   ├── transactions
│   ├── categories
│   └── settings
│
├── Local file storage
│   └── receipts/
│
└── Secure device storage
    └── local secrets / configuration where appropriate

No backend is required for MVP. The application must remain fully usable offline.

16. Suggested Database Schema

cards
- id TEXT PRIMARY KEY
- bank_name TEXT NOT NULL
- card_name TEXT NOT NULL
- last_four TEXT NOT NULL
- network TEXT
- credit_limit REAL
- available_limit REAL
- billing_date INTEGER
- due_date INTEGER
- appearance TEXT
- is_primary INTEGER DEFAULT 0
- created_at TEXT
- updated_at TEXT

transactions
- id TEXT PRIMARY KEY
- card_id TEXT NOT NULL
- amount REAL NOT NULL
- particular TEXT NOT NULL
- category_id TEXT
- transaction_date TEXT NOT NULL
- receipt_uri TEXT
- created_at TEXT
- updated_at TEXT

categories
- id TEXT PRIMARY KEY
- name TEXT NOT NULL
- icon TEXT
- is_default INTEGER DEFAULT 0

settings
- key TEXT PRIMARY KEY
- value TEXT

17. Suggested Project Structure

app/
  _layout.tsx
  (auth)/unlock.tsx
  (tabs)/dashboard.tsx
  (tabs)/index.tsx
  (tabs)/settings.tsx
  transactions/add.tsx
  transactions/[id].tsx
  transactions/edit.tsx
  cards/add.tsx
  cards/[id].tsx
  cards/edit.tsx
  categories/index.tsx

src/
  components/
    CreditCardCarousel.tsx
    CreditCard3D.tsx
    TransactionForm.tsx
    TransactionRow.tsx
    SpendingChart.tsx
    CategoryChart.tsx
    BottomNavigation.tsx
  database/
    database.ts
    migrations.ts
    queries/
  store/
    cards.ts
    transactions.ts
    settings.ts
  services/
    biometric.ts
    receipts.ts
    backup.ts
  types/
  constants/

18. MVP Acceptance Criteria

App launches successfully on Android through Expo development/build workflow and expo go while building.

User can unlock with supported device biometrics.

User can create, edit and delete credit cards.

Home screen shows a real swipeable 3D card carousel.

Carousel selection changes the card used for a new transaction.

User can save an expense using only amount and particular.

User can attach a camera photo or gallery screenshot.

Transactions persist after app restart.

Dashboard totals are calculated from stored transactions.

Dashboard charts update when transactions change.

Transactions can be searched, filtered and opened.

App works without an internet connection.

No full card number/CVV/PIN is stored.

Bottom navigation remains consistent across primary screens.

UI is responsive across common Android phone sizes.

19. Phase Plan

Phase 1 — Foundation

Expo project

Router

Theme

SQLite schema/migrations

Biometric lock

Bottom navigation

Phase 2 — Cards

Card CRUD

3D carousel

Card selection state

Primary card

Phase 3 — Transactions

Add/edit/delete

Categories

Receipt capture/upload

Transaction list/details

Phase 4 — Dashboard

Totals

Date/card/category filters

Charts

Recent activity

Phase 5 — Settings & Data

Preferences

Backup/restore

CSV export/import

Polish

Phase 6 — QA

Android device testing

Offline testing

Biometric edge cases

Animation/performance testing

Build/release validation

20. Agent Instructions

Agent should implement this as a production-quality Expo TypeScript application. Do not substitute the 3D carousel with a basic horizontal list. Do not introduce a backend unless explicitly requested. Keep business logic separated from UI, use migrations for SQLite, and build each phase so the application remains runnable.

Start by inspecting the existing repository before changing files.

Create the architecture and database layer before implementing dashboard calculations.

Implement the 3D carousel as a reusable component.

Use real device dimensions and responsive interpolation rather than hard-coded screen coordinates.

Prefer native Expo modules where available.

Keep animations at 60 FPS and avoid unnecessary JS-thread work.

Use TypeScript types throughout; avoid any unless unavoidable.

Add seed/demo data for development only; make it removable.

After each major phase, run TypeScript checks and the appropriate Expo validation.

Do not mark features complete until the acceptance criteria are satisfied.

21. Out of Scope for MVP

Bank API integrations

Automatic bank transaction syncing

Cloud accounts/login

Multi-user sharing

Credit-card statement parsing

OCR/AI receipt extraction

Payment processing

Credit-score monitoring

Full accounting/tax functionality

22. Product North Star

The app succeeds if Dad can unlock it, identify the correct card from the 3D carousel, record an amount and particular, optionally attach a receipt, and save the expense in roughly 10 seconds—while the dashboard quietly builds a useful picture of spending over time.