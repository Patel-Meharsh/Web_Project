import { money } from "@cashflow/shared";
import type { Attachment, Entry, Member } from "@cashflow/shared";

export type MockLedger = {
  id: string;
  kind: "category" | "friend" | "group";
  name: string;
  icon: string | null;
  currency: string;
  memberIds: string[];
  unreadCount: number;
  categoryType?: "inflow" | "outflow" | "savings" | null;
  color?: string | null;
  description?: string | null;
  monthlyBudgetMinor?: bigint | null;
};

type SeedEntry = Omit<Entry, "seq" | "createdAt" | "version">;

export type MockDb = {
  me: Member;
  people: Map<string, Member>;
  ledgers: Map<string, MockLedger>;
  entries: Map<string, Entry[]>;
};

const person = (id: string, name: string, phone: string): Member => ({
  id,
  name,
  phone,
  avatarUrl: null,
  isPlaceholder: false,
  invitePending: false,
  role: id === "u_me" ? "owner" : "member",
});

const ME = person("u_me", "Aarav Shah", "+919800000001");
const PEOPLE = [
  ME,
  person("u_priya", "Priya Raman", "+919800000002"),
  person("u_rohan", "Rohan Mehta", "+919800000003"),
  person("u_ananya", "Ananya Venkataraman-Subramaniam", "+919800000004"),
  person("u_kabir", "Kabir Singh", "+919800000005"),
  person("u_meera", "Meera Iyer", "+919800000006"),
  person("u_zoe", "Zoë D'Souza", "+919800000007"),
  person("u_ishaan", "Ishaan Chatterjee-Bandyopadhyay", "+919800000008"),
];

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = ReturnType<typeof mulberry32>;

const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)]!;
const between = (rng: Rng, min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

const RECEIPT_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320"><rect width="240" height="320" fill="#f4f1ea"/><g fill="#c9c3b6"><rect x="24" y="32" width="120" height="14" rx="4"/><rect x="24" y="72" width="192" height="8" rx="4"/><rect x="24" y="92" width="160" height="8" rx="4"/><rect x="24" y="112" width="176" height="8" rx="4"/><rect x="24" y="132" width="140" height="8" rx="4"/><rect x="24" y="260" width="192" height="16" rx="4"/></g></svg>',
)}`;

const EXPENSE_NOTES = [
  "Dinner at Thalassa",
  "Cab to the airport",
  "Scuba diving deposit",
  "Groceries for the villa",
  "Beach shack lunch",
  "Fuel",
  "Scooter rentals for three days, including the helmet deposit we will get back",
  "Water and snacks",
  "Sunset cruise tickets",
  "Electricity bill",
  "Internet — Airtel Xstream",
  "Cook's salary",
  "Movie night 🍿",
];

const CATEGORY_NOTES: Record<string, string[]> = {
  salary: ["Salary credited", "Performance bonus", "Reimbursement — travel"],
  rent: ["Rent for the month", "Maintenance charges", "Society parking"],
  food: ["Swiggy", "Zepto groceries", "Coffee", "Lunch with team", "Blinkit", "Bakery"],
  invest: ["SIP — index fund", "Fixed deposit", "Gold ETF", "Dividend received"],
};

function attachmentFor(rng: Rng, id: string): Attachment[] {
  const roll = rng();
  if (roll < 0.12) {
    return [
      {
        id: `${id}_a`,
        name: "receipt.svg",
        mime: "image/svg+xml",
        size: 18_432,
        url: RECEIPT_SVG,
        width: 240,
        height: 320,
      },
    ];
  }
  if (roll < 0.16) {
    return [
      {
        id: `${id}_d`,
        name: "Invoice-2026-11-very-long-file-name-from-the-vendor-portal.pdf",
        mime: "application/pdf",
        size: 482_113,
        url: "#",
        width: null,
        height: null,
      },
    ];
  }
  return [];
}

type GenOptions = {
  rng: Rng;
  ledger: MockLedger;
  count: number;
  now: number;
  spanDays: number;
  amount: () => bigint;
};

function generateGroupEntries({
  rng,
  ledger,
  count,
  now,
  spanDays,
  amount,
}: GenOptions): SeedEntry[] {
  const entries: SeedEntry[] = [];
  const step = (spanDays * 86_400_000) / count;
  for (let i = 0; i < count; i++) {
    const id = `${ledger.id}_e${i}`;
    const occurredAt = new Date(now - (count - i) * step + rng() * step * 0.5).toISOString();
    const roll = rng();
    const createdBy = pick(rng, ledger.memberIds);
    if (roll < 0.08) {
      entries.push({
        id,
        ledgerId: ledger.id,
        kind: "note",
        amount: 0n,
        currency: ledger.currency,
        occurredAt,
        note: pick(rng, [
          "Who has the villa keys?",
          "Adding the cab receipts tonight",
          "Can we settle before the 5th? I am travelling after that and won't be able to check the app much.",
          "👍",
        ]),
        categoryTag: null,
        createdBy,
        shares: [],
        attachments: [],
      });
      continue;
    }
    if (roll < 0.14) {
      const to = pick(
        rng,
        ledger.memberIds.filter((m) => m !== createdBy),
      );
      const total = amount();
      entries.push({
        id,
        ledgerId: ledger.id,
        kind: "settlement",
        amount: total,
        currency: ledger.currency,
        occurredAt,
        note: null,
        categoryTag: null,
        createdBy,
        shares: [
          { userId: createdBy, paid: total, owed: 0n },
          { userId: to, paid: 0n, owed: total },
        ],
        attachments: [],
      });
      continue;
    }
    const total = amount();
    const participants = ledger.memberIds.filter((m) => m === createdBy || rng() > 0.2);
    const owed =
      rng() < 0.75
        ? money.splitEqual(total, participants.length)
        : money.splitByWeights(
            total,
            participants.map(() => between(rng, 1, 3)),
          );
    entries.push({
      id,
      ledgerId: ledger.id,
      kind: "expense",
      amount: total,
      currency: ledger.currency,
      occurredAt,
      note: pick(rng, EXPENSE_NOTES),
      categoryTag: null,
      createdBy,
      shares: participants.map((userId, idx) => ({
        userId,
        paid: userId === createdBy ? total : 0n,
        owed: owed[idx]!,
      })),
      attachments: attachmentFor(rng, id),
    });
  }
  return entries;
}

function generateCategoryEntries(
  { rng, ledger, count, now, spanDays, amount }: GenOptions,
  notes: string[],
  inflowShare: number,
): SeedEntry[] {
  const step = (spanDays * 86_400_000) / Math.max(count, 1);
  return Array.from({ length: count }, (_, i) => {
    const id = `${ledger.id}_e${i}`;
    return {
      id,
      ledgerId: ledger.id,
      kind: rng() < inflowShare ? "inflow" : "outflow",
      amount: amount(),
      currency: ledger.currency,
      occurredAt: new Date(now - (count - i) * step).toISOString(),
      note: pick(rng, notes),
      categoryTag: null,
      createdBy: ME.id,
      shares: [],
      attachments: attachmentFor(rng, id),
    } satisfies SeedEntry;
  });
}

export function createSeed(now = Date.now()): MockDb {
  const rng = mulberry32(42);
  const ledgers: MockLedger[] = [
    {
      id: "l_goa",
      kind: "group",
      name: "Goa Trip 2026",
      icon: "🌴",
      currency: "INR",
      memberIds: ["u_me", "u_priya", "u_rohan", "u_ananya", "u_kabir"],
      unreadCount: 12,
    },
    {
      id: "l_flat",
      kind: "group",
      name: "Flat 4B · Koramangala",
      icon: "🏠",
      currency: "INR",
      memberIds: ["u_me", "u_priya", "u_meera"],
      unreadCount: 0,
    },
    {
      id: "l_priya",
      kind: "friend",
      name: "Priya Raman",
      icon: null,
      currency: "INR",
      memberIds: ["u_me", "u_priya"],
      unreadCount: 2,
    },
    {
      id: "l_salary",
      kind: "category",
      name: "Salary",
      icon: "💼",
      currency: "INR",
      memberIds: ["u_me"],
      unreadCount: 0,
    },
    {
      id: "l_rent",
      kind: "category",
      name: "Rent",
      icon: "🔑",
      currency: "INR",
      memberIds: ["u_me"],
      unreadCount: 0,
    },
    {
      id: "l_food",
      kind: "category",
      name: "Food & Groceries",
      icon: "🥑",
      currency: "INR",
      memberIds: ["u_me"],
      unreadCount: 0,
    },
    {
      id: "l_reunion",
      kind: "group",
      name: "Annual family reunion at Nani's house in Udaipur — travel, catering & decorations",
      icon: "🎉",
      currency: "INR",
      memberIds: ["u_me", "u_zoe", "u_ishaan", "u_ananya"],
      unreadCount: 128,
    },
    {
      id: "l_kabir",
      kind: "friend",
      name: "Kabir Singh",
      icon: null,
      currency: "INR",
      memberIds: ["u_me", "u_kabir"],
      unreadCount: 3,
    },
    {
      id: "l_invest",
      kind: "category",
      name: "Investments",
      icon: "📈",
      currency: "INR",
      memberIds: ["u_me"],
      unreadCount: 0,
    },
    {
      id: "l_ishaan",
      kind: "friend",
      name: "Ishaan Chatterjee-Bandyopadhyay",
      icon: null,
      currency: "INR",
      memberIds: ["u_me", "u_ishaan"],
      unreadCount: 0,
    },
    {
      id: "l_car",
      kind: "category",
      name: "Car fund",
      icon: "🚗",
      currency: "INR",
      memberIds: ["u_me"],
      unreadCount: 0,
    },
  ];

  const rupees = (min: number, max: number) => () => BigInt(between(rng, min, max)) * 100n;
  const paise = (min: number, max: number) => () => BigInt(between(rng, min * 100, max * 100));
  const day = 86_400_000;
  const byId = new Map(ledgers.map((l) => [l.id, l]));
  const at = (id: string) => byId.get(id)!;

  const seeded = new Map<string, SeedEntry[]>([
    [
      "l_goa",
      generateGroupEntries({
        rng,
        ledger: at("l_goa"),
        count: 650,
        now: now - 20 * 60_000,
        spanDays: 40,
        amount: paise(80, 18_000),
      }),
    ],
    [
      "l_flat",
      generateGroupEntries({
        rng,
        ledger: at("l_flat"),
        count: 120,
        now: now - 3 * 3_600_000,
        spanDays: 200,
        amount: rupees(200, 48_000),
      }),
    ],
    [
      "l_priya",
      generateGroupEntries({
        rng,
        ledger: at("l_priya"),
        count: 40,
        now: now - day,
        spanDays: 90,
        amount: paise(50, 4_000),
      }),
    ],
    [
      "l_salary",
      generateCategoryEntries(
        {
          rng,
          ledger: at("l_salary"),
          count: 24,
          now: now - 6 * day,
          spanDays: 720,
          amount: rupees(180_000, 245_000),
        },
        CATEGORY_NOTES.salary!,
        1,
      ),
    ],
    [
      "l_rent",
      generateCategoryEntries(
        {
          rng,
          ledger: at("l_rent"),
          count: 24,
          now: now - 7 * day,
          spanDays: 720,
          amount: rupees(2_000, 48_000),
        },
        CATEGORY_NOTES.rent!,
        0,
      ),
    ],
    [
      "l_food",
      generateCategoryEntries(
        {
          rng,
          ledger: at("l_food"),
          count: 300,
          now: now - 2 * 3_600_000,
          spanDays: 120,
          amount: paise(40, 3_500),
        },
        CATEGORY_NOTES.food!,
        0.03,
      ),
    ],
    [
      "l_reunion",
      generateGroupEntries({
        rng,
        ledger: at("l_reunion"),
        count: 60,
        now: now - 2 * day,
        spanDays: 30,
        amount: paise(50_000, 12_345_678),
      }),
    ],
    [
      "l_kabir",
      generateGroupEntries({
        rng,
        ledger: at("l_kabir"),
        count: 6,
        now: now - 40 * 60_000,
        spanDays: 5,
        amount: paise(100, 900),
      }),
    ],
    [
      "l_invest",
      generateCategoryEntries(
        {
          rng,
          ledger: at("l_invest"),
          count: 30,
          now: now - 12 * day,
          spanDays: 900,
          amount: rupees(5_000, 987_654_321),
        },
        CATEGORY_NOTES.invest!,
        0.2,
      ),
    ],
    [
      "l_ishaan",
      [
        {
          id: "l_ishaan_e0",
          ledgerId: "l_ishaan",
          kind: "note",
          amount: 0n,
          currency: "INR",
          occurredAt: new Date(now - 400 * day).toISOString(),
          note: "Started a ledger for the concert tickets",
          categoryTag: null,
          createdBy: "u_ishaan",
          shares: [],
          attachments: [],
        },
      ],
    ],
    ["l_car", []],
  ]);

  const seqOf = new Map(
    [...seeded.values()]
      .flat()
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
      .map((e, i) => [e.id, String(i + 1)]),
  );
  const entries = new Map(
    [...seeded].map(([id, list]) => [
      id,
      list.map((e): Entry => ({
        ...e,
        seq: seqOf.get(e.id)!,
        createdAt: e.occurredAt,
        version: 1,
      })),
    ]),
  );

  return {
    me: ME,
    people: new Map(PEOPLE.map((p) => [p.id, p])),
    ledgers: byId,
    entries,
  };
}
