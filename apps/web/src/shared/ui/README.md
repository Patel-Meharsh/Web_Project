# Shared UI components

Use these shared primitives before introducing screen-specific controls. Components are built
with semantic HTML and the app's theme tokens so keyboard, touch and assistive-technology
behaviour stays consistent.

## Form and data display

```tsx
<AmountInput value={amount} onValueChange={setAmount} aria-label="Expense amount" />
<CategoryIcon label="Food" backgroundClassName="bg-accent-yellow">
  <UtensilsIcon aria-hidden />
</CategoryIcon>
<ListRow
  icon={<CategoryIcon label="Food"><UtensilsIcon aria-hidden /></CategoryIcon>}
  title="Food & Drinks"
  subtitle="Lunch · Cafe"
  amount={<Money amount={125000n} currency="INR" />}
  time="10:30"
  unreadCount={2}
/>
<Progress value={spent} max={budget} label="Monthly budget used" tone="warning" />
<RingGauge value={spent} max={budget} label="Budget used" />
```

## Actions and feedback

```tsx
<SwipeActions label="Groceries" onEdit={editCategory} onDelete={deleteCategory}>
  <ListRow icon={<CategoryIcon label="Groceries"><ShoppingBasketIcon /></CategoryIcon>}
    title="Groceries" />
</SwipeActions>
<ErrorState onRetry={() => refetch()} />
<BrandedLoader label="Loading your ledgers" />
```

The swipe row supports touch swipes and also exposes a keyboard-operable actions toggle.
The Edit and Delete controls are buttons, not pointer-only gestures. Progress components clamp
invalid and out-of-range values and expose their state through ARIA progressbar attributes.

Existing primitives include Button, Input, InputOTP, InputGroup, Textarea, Select/NativeSelect,
ToggleGroup, Checkbox, Switch, Avatar/PersonAvatar, Item, Dialog, Drawer, AlertDialog,
DropdownMenu, Tooltip, Skeleton, Empty, Spinner, Message, Bubble, Marker, Attachment and
Sonner. Use AlertDialog for destructive confirmation and Sonner for transient feedback.
