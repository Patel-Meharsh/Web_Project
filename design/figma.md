# Figma reference

Source file: https://www.figma.com/design/WHCTo8LXA7VRWC7E6ZbQqb

This folder lets developers without a Figma seat see the designs. Every phone screen on "Page 1" is exported as a PNG under `screens/`, grouped into flows by the section headings on the canvas. Design values (colours, type, radii, spacing) are in [`style-guide.md`](style-guide.md).

- **Base frame:** 428 x 926, which is iPhone 14 Pro Max / Plus size. Every screen is that width. A few are taller because content overflows the frame, and "download - report" is 428 x 3026.
- **Exports:** rendered at 1x, so most PNGs are 428 px wide. The long report screen is also exported at full height as `03-download-report-full.png`.
- **No Figma variables are defined.** Tokens come from the "style guide" frame (226:649), exported as [`screens/00-style-guide.png`](screens/00-style-guide.png).
- **Theme:** the whole app is dark (black background, `#07BC64` green accent). There is no light-theme design, although Account Settings shows a "Theme" toggle.
- **Other pages are not exported:**
  - "Page 2" (11:1961) holds scratch work and older versions.
  - A "components" page also exists.
- **Not exported from Page 1:**
  - Logo explorations: 1024 x 1024 frames "6", "7", "10", "11" at y=-5269, and a hidden "2" at y=-4133.
  - A 1191 x 370 reference image (65:640).
  - The "logo" frame (66:664) and a big "CF" text mark (205:3589).
  - A note linking a Lottie ripple-loading animation (330:597): https://lottiefiles.com/animations/ripple-loading-animation-FDPWc85Xcn
  - Flow arrows and section headings.

Node ids can be opened directly with `https://www.figma.com/design/WHCTo8LXA7VRWC7E6ZbQqb?node-id=<id with : replaced by ->`.

## 01 Splash

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | splash screen | 47:30 | [01-splash-screen.png](screens/01-splash/01-splash-screen.png) | Black splash with a "Money & Budget Manager" tagline and copyright footer. The logo area is a grey placeholder dot. |

## 02 Tutorial (onboarding carousel)

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | tutorial 1 | 197:675 | [01-tutorial-1.png](screens/02-tutorial/01-tutorial-1.png) | "Money Matters": illustration plus a My Money phone mock, page dot 1 of 4, Skip. |
| 02 | tutorial 2 | 205:2106 | [02-tutorial-2.png](screens/02-tutorial/02-tutorial-2.png) | "Quick Transactions": mock of the add-transaction sheet. |
| 03 | tutorial 3 | 204:1171 | [03-tutorial-3.png](screens/02-tutorial/03-tutorial-3.png) | "Split the Bill, Share the Joy": mock of the Kolad Trip group chat. |
| 04 | tutorial 4 | 205:2528 | [04-tutorial-4.png](screens/02-tutorial/04-tutorial-4.png) | "Dashboard": mock of the overview donut chart. |

## 03 Login

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | login screen | 205:2836 | [01-login-screen.png](screens/03-login/01-login-screen.png) | Cashflow wordmark and illustration, +91 mobile input, Terms link, green Continue. |
| 02 | login | 96:8664 | [02-login.png](screens/03-login/02-login.png) | Same login with the numeric keypad open. |
| 03 | otp | 374:774 | [03-otp.png](screens/03-login/03-otp.png) | OTP verification screen, blurred under a "Please wait" spinner. |
| 04 | otp (Auto Read otp) | 374:683 | [04-otp-auto-read.png](screens/03-login/04-otp-auto-read.png) | "Auto reading OTP": 4-digit boxes filled, Resend OTP, Verify button, keypad. |
| 05 | profile details | 50:1003 | [05-profile-details.png](screens/03-login/05-profile-details.png) | "Add your details": empty image area, Full Name and currency fields, Continue, keyboard. |

## 04 My Money (category list)

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | Frame 5 | 20:3251 | [01-frame-5.png](screens/04-my-money/01-frame-5.png) | My Money home: chips (Outflow/Inflow/Savings, 1 Month), search, "+ Category", category list, bottom nav. |
| 02 | updated my money | 86:2296 | [02-updated-my-money.png](screens/04-my-money/02-updated-my-money.png) | Same list. Visually almost identical to Frame 5. |
| 03 | edit delete | 96:994 | [03-edit-delete.png](screens/04-my-money/03-edit-delete.png) | Rows with amounts and green/red direction arrows. Groceries row swiped to show Edit (blue) and Delete (red). |
| 04 | edit category | 222:2905 | [04-edit-category.png](screens/04-my-money/04-edit-category.png) | Edit Category: yellow icon banner, Inflow/Outflow/Savings toggle, name, budget, description, Add Entry, trash icon. |
| 05 | delete | 144:1437 | [05-delete-category.png](screens/04-my-money/05-delete-category.png) | Confirm dialog "delete category 'Groceries'" over a blurred list. |

## 05 Quick transaction

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | Frame 7 | 171:1298 | [01-frame-7.png](screens/05-quick-transaction/01-frame-7.png) | Add Transaction sheet over My Money: Inflow/Outflow/Savings, category picker (Salary), note with attach, amount, repeat, ADD. |
| 02 | Frame 8 | 173:2021 | [02-frame-8.png](screens/05-quick-transaction/02-frame-8.png) | Expanded sheet: Outflow, Food icon banner, category carousel, "Breakfast everyday" note, ₹4500, "Repeat Every Month" tag, ADD. |

## 06 Transactions (category chat)

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | make transaction | 74:871 | [01-make-transaction.png](screens/06-transactions/01-make-transaction.png) | "Food & Drinks" chat: Budget/Spent/Balance strip, receipt-image bubble and a recurring bubble, composer, overflow menu (Edit, Clear transactions). |
| 02 | search transaction | 139:1015 | [02-search-transaction.png](screens/06-transactions/02-search-transaction.png) | Search field replaces the header. Keyboard open. |
| 03 | transaction options | 96:909 | [03-transaction-options.png](screens/06-transactions/03-transaction-options.png) | Per-bubble menu (Edit, Delete) opened from the Lunch bubble. |
| 04 | edit-transaction | 139:574 | [04-edit-transaction.png](screens/06-transactions/04-edit-transaction.png) | Edit mode: receipt thumbnail, note "Lunch", amount ₹1350, Send button. |
| 05 | delete-transaction | 139:495 | [05-delete-transaction.png](screens/06-transactions/05-delete-transaction.png) | Confirm "delete this transaction?" dialog. |
| 06 | clear-transactions | 139:790 | [06-clear-transactions.png](screens/06-transactions/06-clear-transactions.png) | Confirm "clear transactions?" dialog for the category. |
| 07 | edit category | 143:397 | [07-edit-category.png](screens/06-transactions/07-edit-category.png) | Edit Category reached from the chat. Same as 04-my-money/04. |

## 07 Create category

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | CReate new category | 173:2343 | [01-create-new-category.png](screens/07-create-category/01-create-new-category.png) | My Money list (Outflow tab), the starting point. |
| 02 | select cat | 144:752 | [02-select-category.png](screens/07-create-category/02-select-category.png) | "Select Category" preset list (Shopping, Movies, …) with "Didn't find the category? + Category". |
| 03 | outflow | 20:3620 | [03-outflow-form.png](screens/07-create-category/03-outflow-form.png) | Create Category form, Outflow: CF placeholder image, name, budget, description, disabled Add Category. |
| 04 | inflow (inflow form) | 222:2180 | [04-inflow-form.png](screens/07-create-category/04-inflow-form.png) | "New Entry" form, Inflow: name and description, no budget. |
| 05 | savings (Savings form) | 222:2224 | [05-savings-form.png](screens/07-create-category/05-savings-form.png) | "New Entry" form, Savings: name and description. |
| 06 | select icon | 139:874 | [06-select-icon.png](screens/07-create-category/06-select-icon.png) | Icon picker grid of pastel circles (Food, Shopping, Movies, …) with search. |
| 07 | category information | 86:2228 | [07-category-information.png](screens/07-create-category/07-category-information.png) | Filled form: Vehicle icon on a lime banner, budget 3,000, description, Add Category enabled. |
| 08 | CReate new category | 173:2524 | [08-create-new-category.png](screens/07-create-category/08-create-new-category.png) | My Money on the Inflow tab showing only Salary. |
| 09 | outflow (outflow view) | 150:2438 | [09-outflow-view.png](screens/07-create-category/09-outflow-view.png) | Outflow list including the new Vehicles category, with a Total Budget / Money Spent / Balance progress footer. |

## 08 Dashboard

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | dashboard | 20:4430 | [01-dashboard.png](screens/08-dashboard/01-dashboard.png) | "Welcome Anita": filter chips, date range, download button, Overview donut (inflow/outflow/savings), category breakdown pie. |
| 02 | dashboard v2 - more categories | 161:896 | [02-dashboard-v2-more-categories.png](screens/08-dashboard/02-dashboard-v2-more-categories.png) | Same layout with 9 categories in the pie. |
| 03 | download - report | 338:592 | [03-download-report.png](screens/08-dashboard/03-download-report.png) ([full height](screens/08-dashboard/03-download-report-full.png)) | Light-theme printable report: Cashflow header, then Inflow, Outflow and Savings tables with dates, amounts and totals. |

## 09 Splitshare (groups and creation)

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | split share (Unread) | 20:4757 | [01-split-share-unread.png](screens/09-splitshare/01-split-share-unread.png) | Split Share list: search, "+ Group", one group row with budget, an unread badge and a red budget bar. |
| 02 | add group | 86:2846 | [02-add-group.png](screens/09-splitshare/02-add-group.png) | Empty Create Group form: image, name, budget, description, + Add Members, Start Splitshare. |
| 03 | group details | 86:2608 | [03-group-details.png](screens/09-splitshare/03-group-details.png) | Create Group filled in (Kolad Trip, waterfall photo, 18,000). |
| 04 | contact list (Add members) | 87:2988 | [04-contact-list-add-members.png](screens/09-splitshare/04-contact-list-add-members.png) | "New Group / Add participants": searchable contact list. |
| 05 | preview profile | 168:923 | [05-preview-profile.png](screens/09-splitshare/05-preview-profile.png) | Profile of a contact who has an account: photo, gender, DOB, email, phone. |
| 06 | contact list (Select members) | 96:632 | [06-contact-list-select-members.png](screens/09-splitshare/06-contact-list-select-members.png) | Selected-member avatars (removable) above the contact list. |
| 07 | create group | 87:2918 | [07-create-group.png](screens/09-splitshare/07-create-group.png) | Create Group filled in with selected members and Start Splitshare. |

## 10 Splitshare flow (group chat and expenses)

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | split share (edit delete) | 86:2738 | [01-split-share-groups.png](screens/10-splitshare-flow/01-split-share-groups.png) | Group list with one row swiped to show Edit and Delete. |
| 02 | edit group | 168:766 | [02-edit-group.png](screens/10-splitshare-flow/02-edit-group.png) | Edit group: round image, Change Image, description, members, + Add new members, Delete Group, Clear Data, Save. |
| 03 | delete group | 168:675 | [03-delete-group.png](screens/10-splitshare-flow/03-delete-group.png) | Confirm "delete the group 'Riddhi's Spinsters Party'" dialog. |
| 04 | Kolad Trip (group view) | 100:9721 | [04-kolad-trip-group-view.png](screens/10-splitshare-flow/04-kolad-trip-group-view.png) | Group chat: Budget/Spent strip, "X paid ₹…" bubbles with avatars and times, Add Expense button. |
| 05 | Kolad Trip equally (add expense) | 100:9896 | [05-add-expense-equally.png](screens/10-splitshare-flow/05-add-expense-equally.png) | Add-expense sheet: paid by, amount, description/attach, Equally selected, member share pills, UPI/QR field, Add. |
| 06 | unequally (details) | 109:10362 | [06-add-expense-unequally.png](screens/10-splitshare-flow/06-add-expense-unequally.png) | Unequally selected: per-member editable amounts, receipt thumbnail, UPI filled in. |
| 07 | Kolad Trip (new expense added) | 109:10489 | [07-kolad-trip-expense-added.png](screens/10-splitshare-flow/07-kolad-trip-expense-added.png) | Chat with the new "Shekhar paid ₹2,200 Train Tickets" bubble. Spent now ₹20,000. |

## 11 Expense summary of group (settle up)

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | summary-1 | 96:9105 | [01-summary-1.png](screens/11-group-expense-summary/01-summary-1.png) | Contribution details, Summary tab: contributors and their total spend, budget vs spent footer (spent in red). |
| 02 | summary-2 | 100:10052 | [02-summary-2.png](screens/11-group-expense-summary/02-summary-2.png) | Balance tab: "A will pay ₹X to B" cards, a Pay button on your own debt, a QR icon on the payee. |
| 03 | QR (QR Code / UPI ID) | 213:631 | [03-qr-upi.png](screens/11-group-expense-summary/03-qr-upi.png) | Payee QR code with a copyable UPI ID. |
| 04 | summary (Add amount paid) | 111:546 | [04-summary-add-amount-paid.png](screens/11-group-expense-summary/04-summary-add-amount-paid.png) | Balance tab with a "Share amount with Shekhar" sheet: amount input and ADD. |
| 05 | group | 111:461 | [05-group.png](screens/11-group-expense-summary/05-group.png) | Group chat after settling: dated expense cards ending with "You paid Shekhar ₹880". |
| 06 | group details | 145:1861 | [06-group-details.png](screens/11-group-expense-summary/06-group-details.png) | Group info: photo, description, members, + Add new members, Delete Group, Clear Data, Edit. |
| 07 | clear transactions | 145:2100 | [07-clear-transactions.png](screens/11-group-expense-summary/07-clear-transactions.png) | Confirm "clear all transactions in this group?" dialog (button misspelt "Cancle"). |
| 08 | delete group | 145:2181 | [08-delete-group.png](screens/11-group-expense-summary/08-delete-group.png) | Confirm "delete the group 'Kolad Trip'?" dialog. |

## 12 Notifications

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | Notifications | 98:9575 | [01-notifications.png](screens/12-notifications/01-notifications.png) | Notification list under "Today": a SplitShare expense-added item and a budget "Alert" item. |

## 13 My account

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | My account | 222:1388 | [01-my-account.png](screens/13-my-account/01-my-account.png) | Profile hero, personal details, Settings list (Account Settings, Notifications, Rate us, Change password, Feedback, Reset, Cloud Backup, Privacy & Terms), social links, version. Frame overflows to 1623 px. |
| 02 | edit profile | 40:542 | [02-edit-profile.png](screens/13-my-account/02-edit-profile.png) | Editable name, gender, DOB, email, phone, Save. |

## 14 Account settings

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | account settings | 133:1430 | [01-account-settings.png](screens/14-account-settings/01-account-settings.png) | Theme toggle, Change password, Reset data, Download data, Thank You Community, Delete Account, Logout. |
| 02 | delete account | 139:404 | [02-delete-account-1.png](screens/14-account-settings/02-delete-account-1.png) | Confirm "delete your account?" with Delete / Keep my account. |
| 03 | 2 delete account | 220:1044 | [03-delete-account-2.png](screens/14-account-settings/03-delete-account-2.png) | "We are sad to see you go": reason radio list. |
| 04 | 3 delete account | 222:1156 | [04-delete-account-3.png](screens/14-account-settings/04-delete-account-3.png) | "Something else" selected, which reveals a free-text reason box. |
| 05 | 4 delete account | 222:1263 | [05-delete-account-4.png](screens/14-account-settings/05-delete-account-4.png) | Type the word "delete" to confirm. |
| 06 | notifications (notification settings) | 39:305 | [06-notification-settings.png](screens/14-account-settings/06-notification-settings.png) | Toggles for Tips, Alerts and Reminders. |
| 07 | change password | 96:1292 | [07-change-password.png](screens/14-account-settings/07-change-password.png) | New and re-enter password fields, Save. |
| 08 | Rate us | 139:265 | [08-rate-us.png](screens/14-account-settings/08-rate-us.png) | "How do you like our app?" sheet: emoji, 5 stars, review box, Submit. |
| 09 | Privacy Terms | 96:1391 | [09-privacy-terms.png](screens/14-account-settings/09-privacy-terms.png) | Privacy & Terms long text (lorem ipsum). |
| 10 | feedback | 96:1436 | [10-feedback.png](screens/14-account-settings/10-feedback.png) | Feedback & Report Bug: type dropdown, name, email, message, Send. |
| 11 | thank you Community | 278:1582 | [11-thank-you-community.png](screens/14-account-settings/11-thank-you-community.png) | Attribution list (Storyset x4) with external-link icons. |

## 15 Empty states and system

| # | Screen | Node | PNG | Shows |
|---|---|---|---|---|
| 01 | no data found-my money | 268:957 | [01-no-data-found-my-money.png](screens/15-empty-states/01-no-data-found-my-money.png) | My Money with an "OPPS! Data not found" illustration. |
| 02 | no inetrnet connection | 268:905 | [02-no-internet-connection.png](screens/15-empty-states/02-no-internet-connection.png) | My Money with "OPPS! No Internet Connection found!" and a sleeping-cloud illustration. |
| 03 | loading | 330:598 | [03-loading.png](screens/15-empty-states/03-loading.png) | My Money with an empty body and a tiny loader mark (meant to be the Lottie ripple). |
| 04 | app notifications- inside app | 278:772 | [04-app-notifications-inside-app.png](screens/15-empty-states/04-app-notifications-inside-app.png) | In-app notification banner ("'Shekhar' added expenses to Kolad Trip") over My Money. |
| 05 | Update popup/change log | 312:593 | [05-update-popup-change-log.png](screens/15-empty-states/05-update-popup-change-log.png) | "What's New?" changelog list with Continue. |

## Gaps / likely outdated

### Naming and duplication in the file

- **Unnamed frames:** "Frame 5" (20:3251), "Frame 7" (171:1298), "Frame 8" (173:2021). They are named here by their section (My Money, Quick transaction).
- **Duplicate names:**
  - "otp" x2 (374:774, 374:683)
  - "CReate new category" x2 (173:2343, 173:2524)
  - "outflow" x2 (20:3620 form, 150:2438 list)
  - "edit category" x2 (143:397, 222:2905), and they look identical
  - "split share" x2 (20:4757, 86:2738)
  - "contact list" x2 (87:2988, 96:632)
  - "group details" x2 (86:2608 create form, 145:1861 info page)
  - "delete group" x2 (168:675, 145:2181)
  - "Kolad Trip" x2 (100:9721, 109:10489)
  - "notifications" / "Notifications" (39:305 is settings, 98:9575 is the feed)
- **Near-duplicate screens:** Frame 5 (20:3251), "updated my money" (86:2296) and "CReate new category" (173:2343) are essentially the same My Money list. It is unclear which one is current.
- **Inconsistent sample data:** the user is "Anita" on the dashboard but "Anika" in tutorial 4. Budgets differ for the same group (18,000 vs 20,000 vs ₹20,000 with ₹17,800 spent). Groups "Riddhi's Spinsters Party" and "Kolad Trip" appear in different screens of the same flow.
- **Unfinished text and assets:**
  - Typos: "Cancle" (145:2100), "OPPS", "no inetrnet connection", "CReate".
  - Lorem ipsum in Privacy & Terms, group description and changelog.
  - The splash logo is a grey dot.
  - Profile details (50:1003) has an empty image area.
  - The loading screen shows almost nothing.
- **Theme mismatch:** the report export (338:592) is light-themed while the app is dark-only. A "Theme" toggle exists in settings, but no light screens exist.
- **No variables:** colours and text styles are raw values, apart from a few iOS styles (`iOS/iOS Body`, `iOS/iOS Label`, `iOS/Color 5`). Treat `style-guide.md` as the token source.
- **Other pages:** Page 2 (11:1961) and the components page were not reviewed and may hold older or newer variants.

### Flows the product needs that have no screen

- **Desktop / web layout:** nothing beyond the 428 px phone frame. There is no two-pane layout (list + chat), no wide dashboard, and no responsive breakpoints.
- **Settle up beyond the QR screen:** no UPI app hand-off or intent, payment pending/success/failure states, "mark as settled" confirmation, settlement history, or partial-payment handling. Only the QR/UPI screen (213:631) and "Share amount" sheet (111:546) exist.
- **Attachments:** no full-screen receipt/image viewer, attachment picker (camera vs gallery), multiple attachments, or upload progress/failure states.
- **Activity feed:** the Notifications screen holds two items. There is no per-group or global activity log, no filtering, no notification empty state, and no read/unread states.
- **Offline and sync:** only a full-page "no internet" state. There are no offline banners, queued/pending transaction indicators, sync conflict states or retry.
- **Errors and validation:** no form error states (bad OTP, invalid amount, duplicate category, budget exceeded), toasts/snackbars, or OTP expiry/resend countdown.
- **Empty states for other tabs:** no empty Splitshare list, empty group chat, empty dashboard, or empty search results (only My Money has one).
- **Recurring transactions:** a repeat toggle and a "Repeat Every Month" tag exist, but there is no screen to configure or manage recurring entries.
- **Other gaps:**
  - Group member management beyond add: no remove member, leave group, or admin roles.
  - Invite flow for contacts without an account.
  - Currency selection beyond the "₹" field on profile details.
  - Logout confirmation, reset-data confirmation and cloud-backup screens (all listed in settings, none designed).
  - Download data (account settings) and report date-range selection.
- **Accessibility and system states:** no light-mode, large-text or landscape variants, and no tablet sizes.
