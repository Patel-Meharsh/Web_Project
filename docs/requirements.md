# Cashflow — Product Requirements

Status: v1.0 · 2026-12-08 · Owner: product

This document says **what** Cashflow must do. **How** it is built (stack, data model, security
model, web vs native split) is in [architecture.md](architecture.md); screens are in
[../design/figma.md](../design/figma.md) and [../design/screens/](../design/screens/); design
values are in [../design/style-guide.md](../design/style-guide.md). Where the Figma file and
this document disagree, this document wins (see §5).

Contents: 1 Product · 2 Users · 3 Concepts · 4 Navigation · 5 Decisions · 6 Non-functional
requirements · 7 Definition of done · 8 Releases · 9 Epics and stories.

---

## 1. Product

Cashflow is a personal and shared money manager that works like a chat app.

- **My Money** — every category of money (Salary, Rent, Food, SIP…) is a chat. Each inflow,
  outflow or saving is a message in that chat, optionally with a receipt or photo attached.
  Outflow categories carry a budget, and the chat header shows Budget / Spent / Balance.
- **Splitshare** — groups (a trip, a flat, a party) and friends are chats too. Each shared
  expense is a message ("Shekhar paid ₹2,200 · Train tickets") split between members equally,
  by exact amounts, by shares or by percentage. The app keeps running balances, suggests the
  fewest payments to settle up, and hands off to UPI to pay.
- **Dashboard** — inflow, outflow and savings for a period, a category breakdown, and a
  downloadable report.

It runs as a responsive web app (phone and desktop browsers) and as iOS and Android apps. The
mobile apps are a native shell hosting the same web app, with native features (push, contacts,
camera, biometrics, share sheet, UPI hand-off). Every feature works on the web; the apps add
native conveniences on top.

**Market:** India first (₹ INR default, +91 phone numbers, UPI), multi-currency supported.

### Out of scope for v1

Bank account / SMS auto-import of transactions, investments tracking beyond a savings
category, in-app payments (money never moves through Cashflow — UPI apps do that), chat
messages that are not money entries beyond short notes, team/business accounts, tablet-specific
layouts beyond the responsive web layout.

## 2. Users

| Persona                                                          | Needs                                                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Individual tracker** — salaried 22–40, tracks spending monthly | Log a transaction in under 5 seconds, see where money went, stay within category budgets         |
| **Group organiser** — plans trips, shares a flat                 | Create a group, add friends from contacts, log who paid, know who owes whom, nudge people to pay |
| **Group member** — invited by a friend                           | Join from a link without friction, see their share, pay with UPI in two taps                     |

## 3. Concepts

| Term                     | Meaning                                                                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Ledger**               | A chat. Kinds: **category** (personal, one owner), **friend** (two people), **group** (2–50 people).                                                                                 |
| **Category type**        | A category ledger is **Inflow** (money in: salary), **Outflow** (money out: food, rent) or **Savings** (money set aside: SIP, emergency fund).                                       |
| **Entry**                | A message in a ledger. Kinds: inflow, outflow, saving (category ledgers); **expense**, **settlement** (friend/group ledgers); **note**; **system** (member joined, budget changed…). |
| **Amount**               | Integer minor units (paise) plus a currency code. Never a float.                                                                                                                     |
| **Budget**               | Outflow categories: a monthly limit. Groups: one total budget for the group.                                                                                                         |
| **Share**                | For an expense: how much each member **paid** and how much each member **owes**. Paid and owed each sum to the amount.                                                               |
| **Balance**              | Per member per ledger: total paid − total owed (+ settlements received − sent). Positive = is owed money. All balances in a ledger sum to zero.                                      |
| **Settle-up suggestion** | The minimum set of "A pays B ₹X" transfers that clears all balances in a ledger.                                                                                                     |
| **Settlement**           | An entry recording that A paid B ₹X outside the app (UPI, cash).                                                                                                                     |
| **Recurring rule**       | A schedule that creates an entry automatically (e.g. Rent, monthly on the 1st).                                                                                                      |
| **Period**               | The date range a list, budget or dashboard is computed for (default: current calendar month).                                                                                        |

**Money arithmetic for a period (personal):** Net = Inflow − Outflow − Savings. Category
"Spent" = sum of outflow entries in the period. Category "Balance" = Budget − Spent.

## 4. Navigation

### Phone (web < 1024 px and native apps)

Bottom navigation, five slots (Figma 08-dashboard, 04-my-money):

| Slot | Destination            | Notes                               |
| ---- | ---------------------- | ----------------------------------- |
| 1    | **Dashboard**          | Overview, breakdown, report         |
| 2    | **My Money**           | Category chats                      |
| 3    | **＋ (centre button)** | Quick transaction sheet (Story 3.4) |
| 4    | **Splitshare**         | Groups and Friends chats            |
| 5    | **Account** (avatar)   | Profile and settings                |

A bell icon in the Dashboard, My Money and Splitshare headers opens **Notifications**, with an
unread count badge. Opening a chat pushes a full-screen thread; back returns to the list.
In the native apps the tab bar is native and each tab hosts the web screen.

### Desktop (web ≥ 1024 px)

- Left rail with the same five destinations (＋ becomes a "New transaction" button).
- My Money and Splitshare are **two-pane**: list on the left (360–400 px), selected chat on the
  right; an empty right pane says "Pick a chat".
- Dashboard uses a wide grid (overview and breakdown side by side).
- Sheets (add transaction, add expense) open as centred dialogs on desktop, bottom sheets on phone.
- Keyboard: `⌘K`/`Ctrl K` opens global search; `Esc` closes dialogs and sheets.

### Deep links

Every screen has a URL, so a refresh or a shared link restores it. Required routes:
`/login`, `/onboarding`, `/`, `/money`, `/money/:ledgerId`, `/splitshare`,
`/splitshare/:ledgerId`, `/splitshare/:ledgerId/summary`, `/splitshare/:ledgerId/info`,
`/notifications`, `/account`, `/account/settings`, `/invite/:code`. Native apps open these
from universal links (`https://<app-domain>/...`) and the `cashflow://` scheme.

## 5. Decisions

Where Figma is ambiguous, outdated or conflicts with the platform, the following apply.

| Topic                  | Decision                                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in                | Phone number + OTP is the primary method; Google and Apple are alternatives. **There are no passwords**, so the Figma "Change password" items become **Sign-in methods** (Story 12.4).      |
| OTP                    | 6 digits (Figma shows 4), valid 5 minutes, resend after 30 s, max 5 attempts per code.                                                                                                      |
| Theme                  | Dark is the default and matches Figma. A light theme exists behind the Theme toggle, derived from the same tokens. The downloadable report is light (printable).                            |
| Duplicate Figma frames | The current My Money list is `04-my-money/03-edit-delete.png` + `07-create-category/09-outflow-view.png` (amounts, arrows, budget footer). "Frame 5" and "updated my money" are superseded. |
| Friends                | Figma only has groups. Splitshare has two segments, **Groups** and **Friends**; a friend ledger is a two-person chat with the same expense/settle-up features.                              |
| Split types            | Equally, Exact amounts (Figma "Unequally"), Shares and Percent.                                                                                                                             |
| Who can add expenses   | Any group member, for any payer.                                                                                                                                                            |
| Settlements            | Recorded by either party. The payee sees "Shekhar recorded ₹880 paid to you" and can dispute it, which reverts it with a system entry.                                                      |
| Cloud backup           | Data lives on the server, so there is no separate backup feature; "Download data" (export) replaces "Cloud Backup".                                                                         |
| Reset data             | Deletes the user's personal category entries (optionally the categories), never group data.                                                                                                 |
| Currency               | One default currency per user (set at sign-up, changeable). Each ledger has a currency; no automatic FX conversion in v1.                                                                   |
| Group size             | 2–50 members.                                                                                                                                                                               |
| Attachments            | Images (JPEG, PNG, HEIC converted to JPEG, WebP) and PDF, ≤ 10 MB each, ≤ 5 per entry.                                                                                                      |
| Placeholder content    | Lorem ipsum, the grey splash logo, "OPPS", "Cancle" and other Figma typos are not shipped; real copy is required (Story 0.6).                                                               |

## 6. Non-functional requirements

### 6.1 Platforms and responsiveness

- **Browsers:** last 2 versions of Chrome, Edge, Firefox, Safari (macOS + iOS), Samsung Internet.
- **Apps:** iOS 16+, Android 9+ (API 28+).
- **Widths:** 360 px to 1920 px with no horizontal scroll; phone layout < 1024 px, desktop ≥ 1024 px.
- Phone layout respects safe areas (notch, home indicator) and the on-screen keyboard: the
  composer and sheet actions stay visible above the keyboard.

### 6.2 Performance

| Metric                            | Target (mid-range Android, 4G)               |
| --------------------------------- | -------------------------------------------- |
| First load of web app (cold, LCP) | ≤ 2.5 s                                      |
| App shell to interactive (warm)   | ≤ 1 s                                        |
| Chat list / thread data visible   | ≤ 800 ms p75                                 |
| Thread with 2,000 entries         | scrolls at 60 fps, opens at the newest entry |
| Add entry → bubble visible        | ≤ 100 ms (optimistic), confirmed ≤ 1 s p75   |
| API p95 latency (reads / writes)  | ≤ 300 ms / ≤ 500 ms                          |
| JS bundle (initial route, gzip)   | ≤ 250 KB                                     |

### 6.3 Reliability and data integrity

- Amounts are integer minor units end to end; rounding happens only when splitting, with the
  remainder assigned deterministically so parts always sum to the total.
- Every write is idempotent (client idempotency key): retries never duplicate an entry.
- Edits keep history (Story 9.4); deletes are soft and recoverable for 30 days server-side.
- Concurrent edits to the same entry are detected (version check) and the later one is
  rejected with a clear message.
- Availability target 99.5 % monthly for API and web.

### 6.4 Offline

- The app opens and shows cached lists and threads without a network.
- New entries made offline are queued, shown with a "pending" indicator, and sent automatically
  when online (Epic 13).
- Actions that cannot work offline (create group, invite, settle via UPI) are disabled with an
  explanation.

### 6.5 Security and privacy

- Sessions: HTTP-only, Secure, SameSite cookies; 30-day sliding expiry; sign-out invalidates
  server-side.
- Every API request is authorised against ledger membership; there is no direct client access
  to the database or storage (signed URLs only, short-lived).
- Rate limits: OTP send 5/hour per number and 20/hour per IP; API 300 requests/min per user.
- Personal data handled per India's DPDP Act 2023: consent at sign-up, export (Story 12.6) and
  erasure (Story 12.7) on request, data stored in India-region infrastructure.
- No amounts or names in push notification payloads beyond what the user sees in-app; no PII in
  logs or analytics.
- The production build has no development-only paths (dev SMS outbox, mock API).

### 6.6 Accessibility

- WCAG 2.2 AA: contrast ≥ 4.5:1 for text (the dark palette must be checked; adjust tokens where
  it fails), focus visible, full keyboard operation on desktop.
- Touch targets ≥ 44 × 44 px.
- Every icon-only button has an accessible name; bubbles announce "Lunch, ₹1,350, outflow,
  25 April, 10:30".
- Respects reduced-motion and the OS text size up to 200 % without loss of content.

### 6.7 Localisation and formatting

- English (India) copy for v1; all strings in one message catalogue so Hindi can follow.
- Amounts formatted per locale (₹1,23,456.00 in en-IN); dates "25 Apr 2026 · 10:30";
  relative dates in lists (Today, Yesterday, weekday, then date).

### 6.8 Observability and analytics

- Errors from web, API and native shell reported with release version and route.
- Product analytics events (no PII): signup_completed, entry_created (kind, has_attachment),
  group_created, member_invited, invite_accepted, settle_suggested_viewed, settlement_recorded,
  upi_handoff, report_downloaded.

### 6.9 App store requirements

- Sign in with Apple offered on iOS whenever Google sign-in is offered.
- In-app account deletion (Story 12.7).
- Native features sufficient for App Store guideline 4.2 (push, biometrics, contacts, share
  target, camera) — Epic 14.
- Privacy nutrition labels / Data safety form match actual data use.

## 7. Definition of done (every story)

1. Acceptance criteria met on phone (390 px) and desktop (1280 px) web, and inside the native
   shell where the story touches native features.
2. Matches the referenced Figma screens and `style-guide.md` tokens (no raw hex, no arbitrary
   spacing); dark and light themes both render.
3. Loading, empty, error and offline states implemented for every new screen.
4. Unit tests for logic (money logic with property tests); API tests for new endpoints
   including authorisation (a non-member gets 404); a system e2e journey in `e2e/` for each
   P0 story.
5. `/verify` run: an independent verifier drove the feature and screenshots are attached to the
   PR. `format:check · typecheck · lint · test · build · e2e` green on CI (Linux and Windows).
6. Accessible names, keyboard path and contrast checked.
7. Docs updated where behaviour or architecture changed (architecture.md, app CLAUDE.md files).

## 8. Releases

| Release                     | Epics                                           | Goal                                                                       |
| --------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------- |
| **R1 — MVP (web)**          | 0, 1, 2, 3, 4, 8, 9, 10 (P0 stories), 13.1–13.3 | Personal tracking and group splitting fully usable in the browser          |
| **R2 — Apps**               | 7, 11, 14, remaining P0/P1 of 10 and 13         | iOS/Android apps in the stores with push, contacts, UPI hand-off           |
| **R3 — Insight and polish** | 5, 6, 12, 15, 16, remaining P1/P2               | Recurring, dashboard and reports, full settings, compliance and operations |

Priorities inside stories: **P0** required for its release, **P1** should ship in the release,
**P2** next release if time runs out.

---

## 9. Epics and stories

Story format: **ID · Title (priority)** — user story, then acceptance criteria (AC), then
Figma references (paths under `design/screens/`).

### Epic 0 — Foundations and design system

Shared UI, layout and app-wide patterns that every other epic uses.

**0.1 · Design tokens and themes (P0)**
As a user, I see a consistent dark interface that matches the design.

- AC: Colours, type scale, radii, spacing and shadows from `style-guide.md` exist as tokens and
  are the only values used by components.
- AC: Dark theme is default; light theme renders every screen legibly; switching does not flash.
- AC: Type uses SF Pro on Apple devices and a system fallback elsewhere; sizes follow the
  style-guide type scale.
- Figma: `00-style-guide.png`.

**0.2 · Core component library (P0)**
As a developer, I build screens from shared components instead of one-offs.

- AC: Button (primary green, secondary, destructive, ghost, pill), icon button, input, amount
  input with ₹ prefix, textarea, select, segmented control, chips, switch, checkbox/radio,
  avatar (image + initials), category icon circle, list row (icon, title, subtitle, amount,
  time, unread badge, chevron), swipe actions (Edit/Delete), progress bar, ring gauge, bottom
  sheet / dialog, confirm dialog, toast, menu, tabs, skeleton, empty state, error state.
- AC: Each component has keyboard and screen-reader support and a documented usage example.
- Figma: `04-my-money/03-edit-delete.png`, `06-transactions/01-make-transaction.png`,
  `10-splitshare-flow/05-add-expense-equally.png`.

**0.3 · Chat primitives (P0)**
As a user, every ledger reads like a chat.

- AC: Bubble variants: outgoing transaction (green, right), incoming group expense (grey, left,
  avatar + payer name), settlement, note, system (centred pill), with tail on the first bubble
  of a run.
- AC: Timestamp sits in the last line when it fits, otherwise on its own line; date dividers
  read Today, Yesterday, weekday, then date.
- AC: Thread opens scrolled to the newest entry, keeps position when older pages load, and shows
  a "jump to latest" button when scrolled up; virtualised for 2,000+ entries.
- AC: Composer stays above the on-screen keyboard on iOS and Android.
- Figma: `06-transactions/01`, `10-splitshare-flow/04`, `11-group-expense-summary/05`.

**0.4 · App shell and responsive navigation (P0)**
As a user, I move between the main areas on any device.

- AC: Phone layout has the 5-slot bottom navigation from §4 with the green centre ＋; desktop
  has a left rail and two-pane My Money and Splitshare.
- AC: Every route in §4 is deep-linkable and survives refresh; back/forward work.
- AC: Inside the native shell the web navigation hides and native tabs drive routes.
- Figma: `08-dashboard/01-dashboard.png` (bottom nav).

**0.5 · Feedback patterns (P0)**
As a user, I always know what is happening.

- AC: Toasts for success ("Expense added" with Undo where an action is reversible for 5 s) and
  errors (with Retry where applicable).
- AC: Skeletons on first load of every list and thread; the branded loader (Lottie ripple from
  the Figma note) for full-screen waits longer than 300 ms.
- AC: Inline field validation messages under inputs; a form never submits with invalid fields.
- AC: A generic error screen with retry for unexpected failures, and a 404 screen for unknown
  routes or ledgers the user cannot see.
- Figma: `15-empty-states/03-loading.png`.

**0.6 · Real copy and assets (P1)**
As a user, I never see placeholder text.

- AC: Logo (from the Figma logo exploration chosen by product), splash, empty-state and
  onboarding illustrations, app icons and favicon in all required sizes.
- AC: No lorem ipsum, "OPPS", "Cancle" or other Figma typos; all copy in the message catalogue.

### Epic 1 — Onboarding and authentication

**1.1 · Splash (P1)**
As a user opening the app, I see the brand while it loads.

- AC: Logo + "Money & Budget Manager" tagline on black; shows at most 1.5 s on warm start and
  until the session check finishes on cold start.
- AC: Native: matches the OS splash so there is no flash between native and web.
- Figma: `01-splash/01-splash-screen.png`.

**1.2 · Intro carousel (P1)**
As a first-time user, I understand what the app does before signing in.

- AC: Four slides — Money Matters, Quick Transactions, Split the Bill, Dashboard — swipeable,
  with page dots, Skip and Next/Get started.
- AC: Shown once per device; Skip or finishing goes to sign-in.
- Figma: `02-tutorial/01–04`.

**1.3 · Phone sign-in (P0)**
As a user, I sign in with my mobile number.

- AC: +91 prefix preselected with a country picker for other codes; number validated
  (10 digits for India) before Continue is enabled.
- AC: Terms of Service and Privacy Policy links; continuing records consent with timestamp.
- AC: Continue sends an OTP and moves to verification; rate-limit and network errors show inline.
- Figma: `03-login/01-login-screen.png`, `03-login/02-login.png`.

**1.4 · OTP verification (P0)**
As a user, I confirm my number with the code I receive.

- AC: 6 separate digit boxes with paste support; auto-submit on the 6th digit.
- AC: Android auto-read (SMS Retriever / WebOTP) and iOS one-time-code autofill.
- AC: Resend available after a 30 s countdown; "Change number" goes back.
- AC: Wrong code shows "Incorrect code, N attempts left"; expired code says so and offers resend;
  after 5 failures the user waits 15 minutes.
- AC: Success creates the user on first sign-in (number marked verified) and signs in.
- Figma: `03-login/03-otp.png`, `03-login/04-otp-auto-read.png`.

**1.5 · Profile setup (P0)**
As a new user, I set up my profile before using the app.

- AC: Full name (required, 2–60 chars), optional photo (camera/gallery, cropped square), default
  currency (INR preselected, searchable list).
- AC: Shown only until completed; Continue lands on My Money with default categories created
  (Story 2.7).
- Figma: `03-login/05-profile-details.png`.

**1.6 · Google and Apple sign-in (P1)**
As a user, I can sign in with Google or Apple instead of OTP.

- AC: Buttons on the sign-in screen; Apple shown on iOS and web.
- AC: A first social sign-in asks for a phone number + OTP once, so contacts and group invites
  can find the user.
- AC: Signing in with a method linked to an existing account signs into that account.

**1.7 · Session and sign-out (P0)**
As a user, I stay signed in and can sign out.

- AC: Session persists across restarts for 30 days of inactivity; expired sessions return to
  sign-in with the intended route preserved.
- AC: Sign out (Account settings) asks for confirmation, clears local caches and queued data
  warnings ("2 entries not yet synced will be lost"), and returns to sign-in.
- Figma: `14-account-settings/01-account-settings.png` (Logout).

### Epic 2 — My Money: categories

**2.1 · Category list (P0)**
As a user, I see all my categories as chats with how much went in or out.

- AC: Rows show icon, name, last entry preview and time, period total with green ↑ (inflow) or
  red ↓ (outflow/savings) arrow; ordered by latest activity.
- AC: Type chips Outflow / Inflow / Savings (default Outflow) and a period chip (This month,
  Last month, 3 months, This year, Custom range).
- AC: Outflow view footer shows Total budget, Money spent and Balance with a progress bar that
  turns amber at 80 % and red above 100 %.
- AC: Search filters categories by name as you type.
- Figma: `04-my-money/03-edit-delete.png`, `07-create-category/09-outflow-view.png`,
  `07-create-category/08-create-new-category.png`.

**2.2 · Create category from presets (P0)**
As a user, I add a category quickly by picking a common one.

- AC: "+ Category" opens a searchable preset list for the selected type (e.g. Outflow:
  Food & Drinks, Groceries, Rent, Shopping, Movies, Travel, Bills, Health…; Inflow: Salary,
  Freelance, Interest; Savings: SIP, Emergency fund, FD).
- AC: Picking a preset opens the create form prefilled; "Didn't find the category? + Category"
  opens it empty.
- Figma: `07-create-category/02-select-category.png`.

**2.3 · Create / edit category form (P0)**
As a user, I define a category with an icon, name, budget and description.

- AC: Type toggle Inflow / Outflow / Savings; icon picker (searchable grid of pastel icons);
  name (required, unique per user and type, 1–40 chars); monthly budget (Outflow only,
  optional); description (optional, ≤ 200 chars).
- AC: Add/Save is disabled until valid; duplicate name shows "You already have a category
  called Groceries".
- AC: Editing a budget applies from the current period onward; past periods keep their budget.
- Figma: `07-create-category/03-outflow-form.png`, `04-inflow-form.png`, `05-savings-form.png`,
  `06-select-icon.png`, `07-category-information.png`, `04-my-money/04-edit-category.png`.

**2.4 · Delete category (P0)**
As a user, I remove a category I no longer need.

- AC: From swipe action, category menu or edit screen; confirm dialog names the category and how
  many entries it holds.
- AC: Deleting removes the category and its entries from all views and totals; Undo is offered
  for 5 seconds.
- Figma: `04-my-money/05-delete-category.png`.

**2.5 · Budget alerts (P1)**
As a user, I am warned before I overspend.

- AC: When an outflow entry takes a category to ≥ 80 % and ≥ 100 % of its budget in the period,
  an in-app alert and (if enabled) a push notification are sent once per threshold per period.
- AC: The category header's Spent turns amber/red to match.
- Figma: `12-notifications/01-notifications.png` (Alert item).

**2.6 · My Money empty state (P0)**

- AC: With no categories of the selected type: illustration, "No outflow categories yet" and a
  "+ Category" button; with no search results: "No categories match 'xyz'".
- Figma: `15-empty-states/01-no-data-found-my-money.png`.

**2.7 · Default categories (P1)**
As a new user, I can start logging immediately.

- AC: On profile completion the user gets Salary (inflow), Food & Drinks, Groceries, Rent,
  Travel, Bills (outflow) and Savings (savings) with no budgets; all editable and deletable.

### Epic 3 — Transactions in category chats

**3.1 · Category thread (P0)**
As a user, I see a category's transactions as a chat.

- AC: Header: back, icon, name, search, overflow menu (Edit category, Clear transactions).
- AC: Strip under the header: Budget, Spent (gold), Balance for the current period (outflow);
  Total received (inflow); Total saved (savings).
- AC: Bubbles show note + amount, date/time, attachment thumbnail, recurring icon when created
  by a rule, pending/failed status for unsynced entries.
- Figma: `06-transactions/01-make-transaction.png`.

**3.2 · Add from the thread composer (P0)**
As a user, I log a transaction in the open category in seconds.

- AC: Composer: ₹ amount, note ("What for?"), attach, repeat, ADD; the entry kind follows the
  category type.
- AC: Amount accepts up to 2 decimals and up to ₹99,99,99,999.99; Enter submits on desktop.
- AC: The bubble appears immediately (optimistic) and confirms when saved; failures show a retry
  affordance on the bubble.
- AC: Date defaults to now; a date/time picker allows backdating.
- Figma: `06-transactions/01-make-transaction.png`.

**3.3 · Edit and delete a transaction (P0)**
As a user, I fix mistakes.

- AC: Long-press (phone) or hover menu (desktop) on a bubble → Edit, Delete.
- AC: Edit loads the composer with note, amount, date and attachments; saving updates the bubble
  in place and marks it "edited".
- AC: Delete asks for confirmation; Undo for 5 seconds; totals update.
- Figma: `06-transactions/03-transaction-options.png`, `04-edit-transaction.png`,
  `05-delete-transaction.png`.

**3.4 · Quick transaction from anywhere (P0)**
As a user, I log a transaction without first finding the category.

- AC: Centre ＋ opens a sheet: type (Inflow / Outflow / Savings), category carousel (recent
  first, search, "+ New"), note with attach, amount, repeat toggle, ADD.
- AC: The sheet remembers the last type and category; ADD closes it and shows a toast with
  "View" linking to the category thread.
- Figma: `05-quick-transaction/01-frame-7.png`, `02-frame-8.png`.

**3.5 · Search within a category (P1)**

- AC: Search replaces the header; matches note text and amounts ("1350" finds ₹1,350);
  results highlight and step with up/down; "No results" state.
- Figma: `06-transactions/02-search-transaction.png`.

**3.6 · Clear transactions (P1)**

- AC: From the category menu; confirm dialog states the count; removes all entries in the
  category, keeps the category; Undo 5 s.
- Figma: `06-transactions/06-clear-transactions.png`.

**3.7 · Global search (P2)**

- AC: `⌘K` / search icon searches categories, groups, friends and entry notes across the account;
  results grouped by type; selecting opens the chat scrolled to the entry.

### Epic 4 — Attachments

**4.1 · Attach files to an entry (P0)**
As a user, I attach a receipt or photo to a transaction or expense.

- AC: Attach offers Camera, Photos, Document (native) or a file picker (web); up to 5 files,
  ≤ 10 MB each, images and PDF.
- AC: HEIC converts to JPEG; images over 2560 px are downscaled before upload.
- AC: Each file shows a thumbnail with upload progress, remove, and retry on failure; the entry
  cannot be submitted while uploads are in progress.
- Figma: `10-splitshare-flow/06-add-expense-unequally.png` (receipt thumbnail).

**4.2 · View attachments (P0)**

- AC: Tapping a thumbnail opens a full-screen viewer: pinch/scroll zoom, swipe between files,
  caption with note, amount and date, download, close.
- AC: PDFs open in the viewer (web) or the system viewer (native).
- Figma: `06-transactions/01-make-transaction.png` (receipt bubble).

**4.3 · Attachment security and lifecycle (P0)**

- AC: Only ledger members can view an attachment; links expire within 1 hour.
- AC: Deleting an entry deletes its files after the 30-day recovery window; orphaned uploads
  (never attached) are removed after 24 hours.

### Epic 5 — Recurring transactions

**5.1 · Create a recurring rule (P1)**
As a user, I set rent or SIP to repeat automatically.

- AC: Repeat in the composer/quick sheet: Daily, Weekly (weekday), Monthly (day of month; "last
  day" option), Yearly; optional end date or number of occurrences.
- AC: The first entry is created now (or on the chosen start date); the bubble shows a
  "Repeats every month" tag.
- Figma: `05-quick-transaction/02-frame-8.png` ("Repeat Every Month").

**5.2 · Generate recurring entries (P1)**

- AC: A background job creates due entries at 06:00 in the user's time zone, exactly once even
  if the job retries; created entries show the recurring icon.
- AC: Missed runs (outage) catch up on the next run without duplicates.

**5.3 · Manage recurring rules (P1)**

- AC: Account → Recurring lists all rules with next date; each can be edited (applies to future
  entries), paused/resumed or deleted (past entries stay).
- AC: From a recurring bubble, "Manage repeat" opens the rule.

### Epic 6 — Dashboard and reports

**6.1 · Overview (P1)**
As a user, I see where my money went this period.

- AC: Greeting with first name; period chips and a date-range bar.
- AC: Overview donut with Inflow, Outflow, Savings totals and percentages; tapping a segment
  filters the breakdown.
- AC: Net = Inflow − Outflow − Savings shown prominently, green when positive, red when negative.
- Figma: `08-dashboard/01-dashboard.png`.

**6.2 · Category breakdown (P1)**

- AC: Pie/donut of outflow by category with legend; more than 8 categories group into "Other";
  tapping a category opens its thread.
- AC: Toggle to see inflow or savings breakdown.
- Figma: `08-dashboard/01-dashboard.png`, `02-dashboard-v2-more-categories.png`.

**6.3 · Download report (P1)**
As a user, I download a report for a date range.

- AC: Download button → choose range (defaults to selected period) and format (PDF, CSV).
- AC: PDF is light-themed and printable: header with name and range, Inflow, Outflow, Savings
  tables (date, category, note, amount) with subtotals and net; CSV has one row per entry.
- AC: Generated within 10 s for a year of data; on native, opens the share sheet.
- Figma: `08-dashboard/03-download-report-full.png`.

**6.4 · Dashboard empty and desktop states (P1)**

- AC: No data in the period: illustration and "Add your first transaction" button.
- AC: Desktop shows overview and breakdown side by side plus a monthly trend bar chart for the
  last 6 months.

### Epic 7 — Contacts and friends

**7.1 · Find people (P0)**
As a user, I find friends to add to a group or split with.

- AC: Web: search by phone number or name among people I already share a ledger with; entering
  a full phone number that is not a user offers "Invite".
- AC: Native: contacts picker (permission requested with an explanation; denial falls back to
  web search); contacts on Cashflow are marked and listed first.
- AC: Contact data is used only on device to match numbers; the server receives only numbers the
  user selects.
- Figma: `09-splitshare/04-contact-list-add-members.png`, `06-contact-list-select-members.png`.

**7.2 · Invite people not on Cashflow (P0)**

- AC: Inviting a non-user creates a placeholder member (name + number) that can be added to
  groups and assigned expenses immediately.
- AC: An invite link (`/invite/:code`) is shareable via the share sheet/WhatsApp/SMS; codes
  expire after 14 days and can be revoked.
- AC: When the invitee signs up with that number or opens the link, the placeholder becomes
  their account and they see all their groups and balances.
- AC: A placeholder whose invite has not been shared or accepted remains in a distinct
  Pending invitations list; the inviter can share a fresh link later from the friend chat.
  Expired and revoked links cannot be accepted.

**7.3 · Profile preview (P2)**

- AC: Tapping a member shows their photo, name and number (masked unless already a contact) and
  shared groups; no email, gender or DOB shown to others.
- Figma: `09-splitshare/05-preview-profile.png` (fields reduced for privacy).

**7.4 · Friend ledgers (P0)**
As a user, I split with one person without creating a group.

- AC: Splitshare → Friends lists friends with net balance across all shared ledgers ("You owe
  ₹450" red / "Owes you ₹1,200" green / "Settled up").
- AC: Opening a friend shows a two-person chat with the same add-expense, balance and settle-up
  features as groups; group expenses with that friend are summarised at the top ("₹300 from
  Goa Trip").
- AC: "+ Friend" starts a friend ledger from Find people (7.1).
- AC: Removing a friend archives only the caller's membership; it never deletes shared
  entries, shares, balances or group memberships. The other member retains their history.
- AC: Clearing a friend conversation hides messages only for the caller; it does not delete
  entries or change balances and does not affect the other member's chat.

### Epic 8 — Splitshare groups

**8.1 · Splitshare list (P0)**
As a user, I see my groups and friends as chats.

- AC: Segments Groups / Friends; search; "+ Group".
- AC: Group rows: image, name, last entry preview ("Shekhar paid ₹2,200"), time, unread badge,
  my balance in the group, and a budget bar when a budget is set (red above 100 %).
- Figma: `09-splitshare/01-split-share-unread.png`, `10-splitshare-flow/01-split-share-groups.png`.

**8.2 · Create group (P0)**

- AC: Image (camera/gallery/preset), name (required, 1–60), budget (optional), description
  (optional), Add members (7.1) with selected avatars removable; at least one other member
  required.
- AC: "Start Splitshare" creates the group, posts a system entry "Anita created the group" and
  opens the chat; members are notified.
- Figma: `09-splitshare/02-add-group.png`, `03-group-details.png`, `07-create-group.png`.

**8.3 · Group info and edit (P0)**

- AC: Info screen: image, name, description, budget, member list with balances, Add members,
  Leave group, Delete group, Clear data.
- AC: Admins (creator plus anyone promoted) edit name, image, budget, description; changes post
  system entries.
- Figma: `10-splitshare-flow/02-edit-group.png`, `11-group-expense-summary/06-group-details.png`.

**8.4 · Members: add, remove, leave, roles (P0)**

- AC: Admins add members (7.1, 7.2) and remove members; any member can leave.
- AC: A member with a non-zero balance cannot be removed or leave until settled; the dialog says
  why and links to settle-up.
- AC: Admins can promote/demote admins; the last admin leaving promotes the longest-standing member.

**8.5 · Delete group and clear data (P1)**

- AC: Admin only; confirmation names the group; Delete removes the group for everyone (members
  notified); Clear data removes all entries but keeps members, only when all balances are zero
  or after an explicit "I understand balances will be lost" confirmation.
- Figma: `10-splitshare-flow/03-delete-group.png`, `11-group-expense-summary/07-clear-transactions.png`,
  `08-delete-group.png`.

**8.6 · Join by invite link (P0)**

- AC: Opening `/invite/:code` shows the group name, image and member count with Join; signed-out
  users sign in first and return to the invite; joining posts "Kriti joined".
- AC: Expired or revoked links show a clear message.

**8.7 · Unread state (P1)**

- AC: Unread counts per ledger since the member last viewed it; opening the chat marks read;
  total unread shows on the Splitshare tab.

### Epic 9 — Group and friend expenses

**9.1 · Group thread (P0)**

- AC: Header: back, image, name, member names (truncated), info, overflow (Summary, Search,
  Group info).
- AC: Strip: Budget, Spent (gold), my balance; tapping opens the summary.
- AC: Bubbles "Shekhar paid ₹2,200" with description, attachment, split summary ("split equally
  between 5"), my share ("you owe ₹440" / "you lent ₹1,760"), time; settlements and system
  entries render distinctly.
- AC: "Add Expense" button above the bottom edge (and an optional quick note field).
- Figma: `10-splitshare-flow/04-kolad-trip-group-view.png`, `07-kolad-trip-expense-added.png`,
  `11-group-expense-summary/05-group.png`.

**9.2 · Add expense (P0)**
As a member, I record what someone paid and how it is split.

- AC: Sheet: Paid by (defaults to me, any member selectable), amount, description (required),
  date, attachments, category tag (optional), split method, members included (all by default).
- AC: Split methods:
  - **Equally** — between selected members; remainder paise go to the first members so parts sum
    exactly.
  - **Exact amounts** — per-member inputs; a live "₹X left to assign" indicator; Add disabled
    until the total matches.
  - **Shares** — integer shares per member (e.g. 2 for a couple).
  - **Percent** — per-member percentages that must total 100.
- AC: Member pills show each person's share live as inputs change.
- AC: Optional payer UPI ID field saved to the payer's profile for settle-up (if not set).
- AC: Add posts the bubble, updates balances for everyone in real time and notifies members.
- Figma: `10-splitshare-flow/05-add-expense-equally.png`, `06-add-expense-unequally.png`.

**9.3 · Expense detail (P0)**

- AC: Tapping a bubble opens detail: payer, amount, description, date, category, attachments,
  per-member paid/owed table, created by and when, edit history link.
- AC: Edit and Delete for the creator and group admins.

**9.4 · Edit and delete expense with history (P0)**

- AC: Editing re-opens the add-expense sheet prefilled; saving bumps the version, posts a
  system entry "Anika edited Train tickets: ₹2,000 → ₹2,200" and recalculates balances.
- AC: Edit history lists every version with who and when.
- AC: Delete asks for confirmation, posts a system entry, recalculates balances; restorable by
  admins for 30 days from the history.

**9.5 · Multiple payers (P2)**

- AC: "Paid by" can be multiple people with amounts that sum to the total.

**9.6 · Group and friend currency (P2)**

- AC: A ledger's currency is set at creation; expenses default to it; an expense in another
  currency asks for the converted amount (no automatic FX).

### Epic 10 — Balances and settle-up

**10.1 · Group summary — contributions (P0)**

- AC: Summary tab: each member's total paid and total share, group total vs budget with spent in
  red when over budget.
- Figma: `11-group-expense-summary/01-summary-1.png`.

**10.2 · Group summary — balances and suggestions (P0)**

- AC: Balance tab lists suggested transfers "Anika will pay ₹880 to Shekhar" using the minimum
  number of transfers; my own debts first with a Pay button; amounts owed to me show Remind.
- AC: A "Simplify debts" setting per group (default on); off shows pairwise balances instead.
- AC: When everyone is settled: "All settled up" state.
- Figma: `11-group-expense-summary/02-summary-2.png`.

**10.3 · Pay with UPI (P0 web QR / P1 native hand-off)**

- AC: Pay shows the payee's UPI QR and UPI ID with Copy (web and native) for the exact amount.
- AC: Native: "Pay with UPI app" opens the UPI chooser via a `upi://pay` intent prefilled with
  payee UPI ID, name, amount and note "Cashflow · Kolad Trip".
- AC: If the payee has no UPI ID: "Ask Shekhar to add a UPI ID" with a one-tap request
  notification; cash settlement is still possible (10.4).
- AC: Returning to the app asks "Did the payment go through?" → Yes records a settlement (10.4),
  No dismisses.
- Figma: `11-group-expense-summary/03-qr-upi.png`.

**10.4 · Record a settlement (P0)**

- AC: "Record payment" (from Pay, a balance row, or a friend chat): payer, payee, amount
  (prefilled with the suggestion, editable for partial payments), method (UPI, cash, other),
  date, note.
- AC: Posts a settlement bubble "You paid Shekhar ₹880", updates balances, notifies the payee.
- AC: The payee can dispute within 7 days; disputing reverts the settlement with a system entry
  and notifies the payer.
- Figma: `11-group-expense-summary/04-summary-add-amount-paid.png`, `05-group.png`.

**10.5 · Settlement history (P1)**

- AC: Summary → History lists settlements with method, date and status (recorded, disputed).

**10.6 · Reminders (P1)**

- AC: Remind on a balance row sends the debtor a notification "Shekhar reminded you to pay
  ₹880 for Kolad Trip"; at most once per 24 h per pair.

**10.7 · Overall balances (P1)**

- AC: Splitshare header shows "You owe ₹X · You are owed ₹Y" across all groups and friends;
  tapping lists people with net amounts.

### Epic 11 — Notifications and activity

**11.1 · Notification feed (P0)**

- AC: Notifications screen grouped by Today, Yesterday, then date; types: expense
  added/edited/deleted, settlement recorded/disputed, reminder, member joined/left, added to a
  group, budget alert, payment request.
- AC: Unread items highlighted; opening an item marks it read and deep-links to the entry;
  "Mark all as read"; empty state "You're all caught up".
- Figma: `12-notifications/01-notifications.png`.

**11.2 · Real-time updates (P0)**

- AC: New entries, edits, balance changes and unread counts appear in open lists and threads
  within 2 seconds without refresh, for all members.
- AC: Reconnects automatically after network loss and refetches missed changes.

**11.3 · In-app banner (P1)**

- AC: A notification for a chat other than the open one slides in at the top for 4 s ("'Shekhar'
  added expenses to Kolad Trip"); tapping opens it; swiping dismisses.
- Figma: `15-empty-states/04-app-notifications-inside-app.png`.

**11.4 · Push notifications (P1)**

- AC: Native: permission asked after the first group join or budget creation (not at launch),
  with an explanation; push for the types in 11.1 that the user has enabled.
- AC: Web: browser push opt-in from notification settings (desktop browsers and installed iOS
  web apps).
- AC: Tapping a push opens the exact entry; the app icon badge shows total unread.

**11.5 · Notification settings (P1)**

- AC: Toggles: Group activity, Settlements and reminders, Budget alerts, Tips and product news
  (off by default); per-group mute from group info.
- Figma: `14-account-settings/06-notification-settings.png`.

### Epic 12 — Account and settings

**12.1 · My account (P0)**

- AC: Profile hero (photo, name, number), personal details, links: Account settings,
  Notifications, Recurring, Rate us, Feedback & report a bug, Privacy & Terms, Thank you
  community, social links, app version.
- Figma: `13-my-account/01-my-account.png`.

**12.2 · Edit profile (P0)**

- AC: Photo, name, email (optional, verified by link), UPI ID (validated format `name@bank`),
  default currency; phone number change requires OTP on the new number.
- AC: Gender and date of birth are not collected (not needed for the product).
- Figma: `13-my-account/02-edit-profile.png` (fields adjusted).

**12.3 · Theme (P1)**

- AC: Theme setting Dark (default), Light, System; applies instantly across web and native shell.
- Figma: `14-account-settings/01-account-settings.png`.

**12.4 · Sign-in methods (P1)**

- AC: Lists phone (always), Google and Apple with Link/Unlink; the last method cannot be
  unlinked; active sessions list with "Sign out of other devices".
- Replaces Figma "Change password" (`14-account-settings/07-change-password.png`).

**12.5 · App lock (P1, native)**

- AC: Toggle "Require Face ID / fingerprint"; when on, the app locks after 60 s in background
  and on cold start; fallback to device passcode.

**12.6 · Download my data (P1)**

- AC: Generates a ZIP (JSON + CSV per ledger + attachments) and emails a link or downloads
  directly; available within 15 minutes; link valid 24 h.
- Figma: `14-account-settings/01-account-settings.png` (Download data).

**12.7 · Delete account (P0)**

- AC: Four steps: confirm intent → reason (radio list incl. "Something else" with text) →
  type "delete" to confirm → done.
- AC: Blocked while the user has non-zero balances in any group/friend ledger, with links to
  settle.
- AC: Personal data and personal ledgers are erased within 30 days; in shared ledgers the user
  is shown as "Deleted user" so others' history stays consistent.
- Figma: `14-account-settings/02–05-delete-account-*.png`.

**12.8 · Reset data (P2)**

- AC: Deletes all personal category entries (option to also delete categories) after typing
  "reset"; group data untouched.

**12.9 · Rate us (P2)**

- AC: Native: OS in-app review prompt after 10 entries and 7 days, at most once per 90 days;
  web: the rating sheet stores the rating and optional review.
- Figma: `14-account-settings/08-rate-us.png`.

**12.10 · Feedback and bug report (P1)**

- AC: Type (Feedback, Bug, Feature request), message (required), optional screenshot; app
  version, platform and route attached automatically; confirmation toast.
- Figma: `14-account-settings/10-feedback.png`.

**12.11 · Legal and credits (P1)**

- AC: Privacy Policy and Terms rendered from versioned content with last-updated date; users
  re-accept on material changes. Thank you community lists illustration and library credits
  with links.
- Figma: `14-account-settings/09-privacy-terms.png`, `11-thank-you-community.png`.

**12.12 · What's new (P2)**

- AC: After an update with release notes, a "What's new" sheet lists changes once per version.
- Figma: `15-empty-states/05-update-popup-change-log.png`.

### Epic 13 — Offline, sync and system states

**13.1 · Offline indicator (P0)**

- AC: A slim "You're offline" banner appears within 2 s of losing connection and hides on
  reconnect; actions that need the network are disabled with a tooltip.
- AC: A full-screen "No internet connection" state only when nothing is cached to show.
- Figma: `15-empty-states/02-no-internet-connection.png`.

**13.2 · Cached reading (P0)**

- AC: Lists, threads (last 200 entries per ledger), balances and the profile are readable
  offline after one online visit; data older than 24 h shows "Last updated 3 h ago".

**13.3 · Offline entry queue (P0)**

- AC: Entries and expenses created offline are stored locally with an idempotency key, shown
  with a clock icon, and sent in order on reconnect; failed sends show a red retry icon with the
  reason.
- AC: Pending changes survive app restarts; sign-out warns when unsynced items exist.

**13.4 · Conflict handling (P1)**

- AC: Editing an entry that changed on the server since it was loaded shows "This expense was
  changed by Shekhar" with the latest values and lets the user re-apply or discard their edit.

**13.5 · Empty states everywhere (P0)**

- AC: Empty states for Splitshare groups, friends, a new group chat ("Add the first expense"),
  dashboard, notifications and every search; each with an illustration and a next action.

### Epic 14 — Mobile apps (native shell)

**14.1 · Native tabs and navigation (P0)**

- AC: Native tab bar with the §4 destinations; the centre ＋ opens the quick transaction sheet;
  Android back navigates web history first, then exits from a tab root.
- AC: Each tab keeps its state when switching.

**14.2 · Deep and universal links (P0)**

- AC: `https://<app-domain>/...` and `cashflow://...` open the matching screen in the app
  (invite links, notifications); web fallback when the app is not installed.

**14.3 · Share into Cashflow (P1)**

- AC: Sharing an image or PDF (e.g. a UPI payment screenshot) to Cashflow opens the quick
  transaction sheet with the file attached.

**14.4 · Native capabilities via bridge (P0)**

- AC: Camera/gallery/document pickers, contacts, haptics on add/delete, push registration,
  UPI intent, biometrics, badge count — each callable from the web app with a web fallback.
- AC: The shell reports its bridge version; the web hides features the installed shell lacks
  and prompts to update the app when a required version is missing.

**14.5 · Over-the-air updates (P1)**

- AC: Web changes reach the app without a store release; shell JS updates via OTA channels
  (preview, production); store releases only for native changes.

**14.6 · Store readiness (P0 for R2)**

- AC: App icons, splash, store listings, screenshots, privacy labels, Data safety form, review
  notes with a demo account; builds pass App Store and Play review.

### Epic 15 — Security, privacy and compliance

**15.1 · Production SMS provider (P0 for launch)**

- AC: OTPs sent through a DLT-registered Indian SMS provider with an approved template;
  delivery failures surface as "Couldn't send code, try again"; provider swappable.

**15.2 · Rate limiting and abuse protection (P0)**

- AC: Limits from §6.5 enforced and tested; repeated failures from one IP trigger a temporary
  block; invite and reminder endpoints limited per user.

**15.3 · Authorisation tests (P0)**

- AC: Every API endpoint has a test proving a non-member cannot read or change the ledger,
  entry or attachment (expects 404, not 403, to avoid leaking existence).

**15.4 · Consent and policy versioning (P1)**

- AC: Consent records (policy version, timestamp) stored per user; material policy changes
  require re-acceptance before continuing.

**15.5 · Data retention (P1)**

- AC: Soft-deleted data purged after 30 days; deleted accounts erased within 30 days; logs keep
  no PII beyond 30 days.

### Epic 16 — Deployment and operations

**16.1 · Environments (P0)**

- AC: Local, staging and production; staging mirrors production config with test SMS and
  sandbox keys; each environment has its own database and storage.

**16.2 · Hosting (P0)**

- AC: Web and API served from the same origin (`/api` routed to the API) over HTTPS with HSTS;
  API and worker deploy as containers; zero-downtime deploys.

**16.3 · Database migrations in the pipeline (P0)**

- AC: Migrations run automatically on deploy to staging, and to production after approval; a
  failed migration stops the deploy; backups with point-in-time recovery enabled.

**16.4 · CI/CD (P0)**

- AC: Every PR runs format, typecheck, lint, unit and API tests on Linux and Windows, and the
  system e2e against an ephemeral stack; main deploys to staging automatically; production
  deploys are tagged releases.

**16.5 · Monitoring (P1)**

- AC: Error tracking for web, API, worker and shell; uptime checks for `/api/health`; alerts on
  error-rate and latency SLO breaches; dashboards for the analytics events in §6.8.
