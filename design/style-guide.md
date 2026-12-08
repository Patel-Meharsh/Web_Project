# Cashflow design values

Pulled from the Figma file (https://www.figma.com/design/WHCTo8LXA7VRWC7E6ZbQqb) with `get_design_context`. The file defines no Figma variables, so these values come from the "style guide" frame (226:649) and from four sampled screens. Units are Figma px on the 428 x 926 phone frame (iPhone 14 Pro Max size).

Rendered style guide: [`screens/00-style-guide.png`](screens/00-style-guide.png).

## 1. Style guide frame (226:649)

### Colours

| Label in frame | Hex | Notes |
|---|---|---|
| Primary (button) | `#07BC64` | Also the large brand swatch |
| Secondary (button) | `#304043` | |
| Black | `#000000` | App background |
| 1D1E1E | `#1D1E1E` | Surface: chips, date-range bar |
| White | `#FFFFFF` | |
| Accent, row 1 | `#FFE588`, `#F85B33`, `#71EC85`, `#40AC9F` | Yellow, orange-red, light green, teal |
| Accent, row 2 | `#242424`, `#2D2E32`, `#2D2E32`, `#304043`, `#01563F` | Dark greys (`#2D2E32` appears twice) and dark green |
| Style guide text | `#333333` | Text on the guide itself, not in the app |
| Typography card bg | `#F5F5F5` | Guide only |

The swatches have no names beyond the hex labels above. The accent swatches have no labels at all.

### Typography

- The family named in the guide is **SF Pro Text**. Specimens use Regular 24.
- The screens also use **SF Pro Display** for titles, amounts and chips. Both are Apple system fonts, so `-apple-system` / `system-ui` covers them on iOS and macOS.
- Weights found on screens: Regular (400), Medium (500), Semibold (600), Bold (700).
- The guide itself does not define a type scale. The scale below comes from the screens.
- iOS text styles that exist in the file (seen on 74:871):
  - `iOS/iOS Body`: SF Pro Text Regular 17, line-height 22, letter-spacing -0.408
  - `iOS/iOS Label`: SF Pro Text Regular 13, line-height 16, letter-spacing -0.408
- Named colour style: `iOS/Color 5` = `#9C9CA3`

## 2. Values that recur on screens

Sampled screens: dashboard 20:4430, make transaction 74:871, Kolad Trip equally 100:9896, Kolad Trip group view 100:9721, My Money edit/delete 96:994.

### Type scale in use

| Use | Font / weight | Size | Colour |
|---|---|---|---|
| Dashboard greeting ("Welcome Anita") | SF Pro Display Bold | 24 | `#FFFFFF` |
| Screen title ("My Money", "Food & Drinks", "Kolad Trip") | SF Pro Display Bold | 20 | `#FFFFFF` / `#F4F4F4` |
| Group subtitle under title | SF Pro Text Regular | 12, tracking 0.11 | `#999999` |
| Card title ("Overview") | SF Pro Text Semibold | 18 | `#FFFFFF` |
| Budget/Spent figures (category header) | SF Pro Display Bold | 18 | white; Spent is `#C3A63D` |
| Budget/Spent figures (group header) | SF Pro Display Bold | 20 | white; Spent is `#C3A63D` |
| Budget/Spent labels | SF Pro Display Regular | 10 | `#FFFFFF` |
| Primary CTA label ("Add Expense", "Add") | SF Pro Display Bold | 20 | `#FFFFFF` |
| List row title (category name) | SF Pro Display Bold | 16 | `#FFFFFF` |
| List row amount | SF Pro Display / Text Medium | 16 | `#FFFFFF` |
| List row subtitle | SF Pro Display Regular | 14 | `#ADADAD` |
| List row timestamp | SF Pro Display Regular | 10 | `#ADADAD` |
| Transaction bubble text ("Lunch ₹1350") | SF Pro Text Regular | 17 / lh 22, tracking -0.408 | `#FFFFFF` |
| Bubble timestamp | SF Pro Text Regular | 13 / lh 16 (12 in group chat), tracking -0.408 | `#9C9CA3` |
| Group bubble payer name ("You", "Shekhar") | SF Pro Text Bold | 16, lh 1.29 | `#B8FFC3` |
| Group bubble body | SF Pro Text Regular | 16, lh 1.29 | `#FFFFFF` |
| Form section label ("Expense Details", "Split Among") | SF Pro Text Bold | 14 | `#FFFFFF` |
| Input text / placeholder | SF Pro Text Regular | 16 | white / placeholder `#999999` |
| Amount entry placeholder ("Enter Amount") | SF Pro Text Regular | 18 | `#666666`; `₹` prefix Semibold 18 `#07BC64` |
| "Add Transaction" composer label | SF Pro Display Bold | 16 | `#FFFFFF` |
| ADD button label | SF Pro Text Bold | 16 | `#FFFFFF` |
| Filter chip label | SF Pro Display Regular | 12 | `#EEEEEE` / white |
| Chart legend | SF Pro Text Regular | 11 | `#FFFFFF` |
| Chart % labels | SF Pro Text Medium 12 (donut) / Bold 10 (pie) | | `#FFFFFF` |
| Overflow menu item | SF Pro Text Regular | 14 | `#FFFFFF` |
| Swipe action label (Edit/Delete) | SF Pro Text Semibold | 14 | `#FFFFFF` |
| Status bar time | SF Pro Text Semibold | 15, tracking -0.3 | `#E5DEDE` |

### Surfaces and colours

| Role | Value |
|---|---|
| App background | `#000000` |
| Header bar (category chat, group) | `#242424`; 102 px tall on category chat, 109 px on group chat (includes the 49 px status bar) |
| Budget/Spent strip under header | `#242424`; 50 px (category) / 73 px (group, with a faint white gradient overlay and 40 px backdrop blur) |
| Input / field / search background | `#2D2E32` |
| Chip, inactive | `#1D1E1E` (period selector chip `#2D2E32`) |
| Chip, active | `#01563F` |
| Bottom sheet / composer | `#242424`, 1 px top border `#4A4A4A` |
| List divider | 1 px `#333333`, starts at x=72 (after the icon) |
| Overflow menu | `#3A3B3E`, 1 px border `#454954` |
| Segmented control track | `#2D2E32`; selected segment `#C7A320` (split options) or `#07BC64` (Inflow/Outflow/Savings) |
| Member pill (split among) | `#000000`, 1 px border `#333333` |
| Swipe actions | Edit `#4E89E0`, Delete `#E33D47`, each 71 x 80 |
| Spent / used amount | `#C3A63D` (ring gauge track `#323232`) |

### Inflow / outflow / savings

- List-row direction arrows: **inflow `#07BC64`** (green) and **outflow `#DC4F4F`** (red).
- Dashboard "Overview" donut legend: **Inflow `#F8961E`** (gradient `#F8961E` to `#FFC52F`), **Outflow `#F94144`** (gradient `#F84B25` to `#F96D41`), **Savings `#23988A`** (gradient `#23988A` to `#6BCBBF`).
- Category breakdown pie legend: Salary `#E9B00D`, Food & Drinks `#2E99E1`, Rent `#6F58A7`, Groceries `#EA4E7F`, SIP `#55BCAF`.
- Category icon circles (41 px) use pastel fills: Food `#FFE588`, Salary `#71EC85`, Rent `#E4CFFF`, SIP `#FFB388`, Shopping `#DBFF88`, Investment `#88B8FF`. The base circle under them is `#EAEAEA`.

### Bubbles

| Bubble | Fill | Radius | Size / padding |
|---|---|---|---|
| Category transaction (own entry, right-aligned) | `#01563F` | 10 | 263 wide; text-only bubble 54 tall; attached receipt image inset 6 px, radius 10 |
| Group expense (chat, left-aligned with 30 px avatar) | `#313232` | 11 | 10 px padding, max text width 266; has a tail (11 x 20) in `#313232` at the top-left |

### Radii

| Element | Radius |
|---|---|
| Dashboard cards (Overview, Breakdown) | 20 |
| Bottom sheet (top corners) | 20 |
| Inputs, search field, primary full-width button | 15 |
| Overflow menu | 15 |
| Filter chips | 15 (25 px tall) |
| Date-range bar, download button, "+ Category" button | 10 |
| Transaction bubble | 10 |
| Group chat bubble | 11 |
| Composer ADD pill | 30 (74 x 40) |
| Member pill | 24 (104 x 48, avatar 35) |
| Split-options segmented control | 20 (30 tall) |
| FAB (bottom nav "+") | 50 (57 px circle) |
| Style guide button swatches | 50 |

### Spacing and sizing

- Horizontal page margin: 20–21 px. Content width: 386–387 px.
- Primary full-width button: 387 x 50, radius 15, 27–30 px from the bottom.
- Input height: 50. Two-up inputs: 189 each with a 9 px gap. Gap between stacked inputs: 12.
- Filter chips: 25 tall with a 7 px gap.
- List rows: 81 px pitch, 41 px icon circle at x=20, text at x=72, chevron 15 px at the right edge.
- Status bar: 49 px.
- Header icons: 24 px. Back chevron at x=11, y=60.

### Shadows and effects

- Overflow menu: `0 4px 15px rgba(0,0,0,0.25)`.
- Composer / bottom sheet: `0 -4px 15px rgba(0,0,0,0.5)`.
- Dashboard cards are glassy: 0.5 px black border, 70% opacity, 40 px backdrop blur, and a linear gradient from `rgba(255,255,255,0.4)` to `rgba(255,255,255,0)` at about 131–135 deg.

### Bottom navigation

- 428 x 65 bar with a 15 px backdrop blur, a gradient from `rgba(125,125,125,0.3)` to `rgba(255,255,255,0.02)`, and a 0.2 px border `rgba(138,138,138,0.3)`.
- Five slots, left to right: Dashboard (pie chart), My Money (wallet), centre FAB, Splitshare (arrow-split), profile avatar (25 px).
- FAB: 57 px `#07BC64` circle with a white "+" (SF Pro Text Regular 32). It sits 8 px above the bar (top at y=853).
- Icons are 28 px Material Symbols Light. The active icon is `#07BC64`, inactive icons are white.
