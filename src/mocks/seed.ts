import { addDaysToBusinessDate, createIstTimestamp } from "@/lib/dates";
import type {
  CashTransaction,
  Category,
  CategoryPermission,
  DailyClosing,
  Department,
  MoneyAmount,
  User,
} from "@/types";

export const DEMO_DEPARTMENTS: readonly Department[] = [
  {
    id: "dept_wellness",
    code: "wellness",
    name: "Wellness & Treatment",
    description: "Yoga, Food, and Ayurvedic Treatment counter operations",
    active: true,
  },
  {
    id: "dept_pharmacy",
    code: "pharmacy",
    name: "Pharmacy",
    description: "IP, OP, and Counter Sale pharmacy cash operations",
    active: true,
  },
];

export const DEMO_USERS: readonly User[] = [
  {
    id: "usr_admin_01",
    username: "admin",
    name: "Dr. Meera Nair",
    displayLabel: "Owner / Admin",
    role: "admin",
    departmentId: null,
    active: true,
    avatarInitials: "MN",
  },
  {
    id: "usr_staff_wellness",
    username: "staff01",
    name: "Aarav Menon",
    displayLabel: "Staff 01 — Wellness & Treatment",
    role: "staff",
    departmentId: "dept_wellness",
    active: true,
    avatarInitials: "AM",
  },
  {
    id: "usr_staff_pharmacy",
    username: "staff02",
    name: "Priya Pillai",
    displayLabel: "Staff 02 — Pharmacy",
    role: "staff",
    departmentId: "dept_pharmacy",
    active: true,
    avatarInitials: "PP",
  },
];

export const DEMO_CATEGORIES: readonly Category[] = [
  // Wellness & Treatment: Yoga, Food, Treatment (each supports Cash In + Expense)
  {
    id: "cat_yoga",
    departmentId: "dept_wellness",
    name: "Yoga",
    allowedTransactionTypes: ["cash_in", "expense"],
    supportsConsolidatedCollection: false,
    active: true,
  },
  {
    id: "cat_food",
    departmentId: "dept_wellness",
    name: "Food",
    allowedTransactionTypes: ["cash_in", "expense"],
    supportsConsolidatedCollection: false,
    active: true,
  },
  {
    id: "cat_treatment",
    departmentId: "dept_wellness",
    name: "Treatment",
    allowedTransactionTypes: ["cash_in", "expense"],
    supportsConsolidatedCollection: false,
    active: true,
  },
  // Pharmacy Collections: IP, OP, Counter Sale (individual + consolidated)
  {
    id: "cat_ip",
    departmentId: "dept_pharmacy",
    name: "IP",
    allowedTransactionTypes: ["cash_in"],
    supportsConsolidatedCollection: true,
    active: true,
  },
  {
    id: "cat_op",
    departmentId: "dept_pharmacy",
    name: "OP",
    allowedTransactionTypes: ["cash_in"],
    supportsConsolidatedCollection: true,
    active: true,
  },
  {
    id: "cat_counter_sale",
    departmentId: "dept_pharmacy",
    name: "Counter Sale",
    allowedTransactionTypes: ["cash_in"],
    supportsConsolidatedCollection: true,
    active: true,
  },
  // Provisional Pharmacy Expense Categories (pending owner confirmation before production)
  {
    id: "cat_pharmacy_supplies",
    departmentId: "dept_pharmacy",
    name: "Medicines & Stock",
    allowedTransactionTypes: ["expense"],
    supportsConsolidatedCollection: false,
    active: true,
    isProvisional: true,
  },
  {
    id: "cat_pharmacy_consumables",
    departmentId: "dept_pharmacy",
    name: "Packaging & Consumables",
    allowedTransactionTypes: ["expense"],
    supportsConsolidatedCollection: false,
    active: true,
    isProvisional: true,
  },
];

export const DEMO_CATEGORY_PERMISSIONS: readonly CategoryPermission[] = [
  // Staff 01 — Wellness & Treatment
  {
    userId: "usr_staff_wellness",
    categoryId: "cat_yoga",
    canCashIn: true,
    canExpense: true,
  },
  {
    userId: "usr_staff_wellness",
    categoryId: "cat_food",
    canCashIn: true,
    canExpense: true,
  },
  {
    userId: "usr_staff_wellness",
    categoryId: "cat_treatment",
    canCashIn: true,
    canExpense: true,
  },
  // Staff 02 — Pharmacy
  {
    userId: "usr_staff_pharmacy",
    categoryId: "cat_ip",
    canCashIn: true,
    canExpense: false,
  },
  {
    userId: "usr_staff_pharmacy",
    categoryId: "cat_op",
    canCashIn: true,
    canExpense: false,
  },
  {
    userId: "usr_staff_pharmacy",
    categoryId: "cat_counter_sale",
    canCashIn: true,
    canExpense: false,
  },
  {
    userId: "usr_staff_pharmacy",
    categoryId: "cat_pharmacy_supplies",
    canCashIn: false,
    canExpense: true,
  },
  {
    userId: "usr_staff_pharmacy",
    categoryId: "cat_pharmacy_consumables",
    canCashIn: false,
    canExpense: true,
  },
];

export interface MockLedgerFixture {
  todayBusinessDate: string;
  yesterdayBusinessDate: string;
  openingBalanceByDate: Readonly<Record<string, MoneyAmount>>;
  closingsByDate: Readonly<Record<string, DailyClosing>>;
  transactions: readonly CashTransaction[];
}

/**
 * Builds an authoritative mock ledger fixture anchored to the supplied IST business date.
 * Reconciles exactly:
 *   Today Opening: ₹15,000.00 (1,500,000 paise) — provisional while yesterday's closing is "submitted"
 *   Today Cash In: Staff 01 ₹6,500.00 + Staff 02 ₹8,000.00 = ₹14,500.00 (1,450,000 paise)
 *   Today Expenses: Staff 01 ₹1,000.00 + Staff 02 ₹1,500.00 = ₹2,500.00 (250,000 paise)
 *   Today Handover: ₹5,000.00 (500,000 paise)
 *   Today Shared Cash Balance: ₹22,000.00 (2,200,000 paise)
 */
export function buildMockLedgerFixture(
  todayBusinessDate: string
): MockLedgerFixture {
  const yesterdayBusinessDate = addDaysToBusinessDate(todayBusinessDate, -1);

  const openingBalanceByDate: Record<string, MoneyAmount> = {
    [yesterdayBusinessDate]: 1_050_000, // ₹10,500.00
    [todayBusinessDate]: 1_500_000, // ₹15,000.00
  };

  const closingsByDate: Record<string, DailyClosing> = {
    [yesterdayBusinessDate]: {
      id: `cls_${yesterdayBusinessDate}`,
      businessDate: yesterdayBusinessDate,
      version: 1,
      status: "submitted",
      openingBalancePaise: 1_050_000,
      expectedClosingPaise: 1_500_000,
      actualCountedPaise: 1_500_000,
      differencePaise: 0,
      adjustmentPaise: null,
      submittedByUserId: "usr_staff_wellness",
      submittedAt: createIstTimestamp(yesterdayBusinessDate, 20, 15),
      verifiedByUserId: null,
      verifiedAt: null,
    },
    [todayBusinessDate]: {
      id: `cls_${todayBusinessDate}`,
      businessDate: todayBusinessDate,
      version: 1,
      status: "open",
      openingBalancePaise: 1_500_000,
      expectedClosingPaise: 2_200_000,
      actualCountedPaise: null,
      differencePaise: null,
      adjustmentPaise: null,
      submittedByUserId: null,
      submittedAt: null,
      verifiedByUserId: null,
      verifiedAt: null,
    },
  };

  const transactions: CashTransaction[] = [
    // Restricted Historical Records (Yesterday in IST — must never leak to Staff views)
    {
      id: "tx_hist_s1_01",
      referenceCode: "CT-IN-HIST-01",
      businessDate: yesterdayBusinessDate,
      createdAt: createIstTimestamp(yesterdayBusinessDate, 10, 0),
      type: "cash_in",
      amountPaise: 250_000,
      actorUserId: "usr_staff_wellness",
      departmentId: "dept_wellness",
      categoryId: "cat_yoga",
      collectionMode: "individual",
      customerName: "Historical Guest A",
      remarks: "Yesterday yoga session (restricted from staff today view)",
    },
    {
      id: "tx_hist_s1_02",
      referenceCode: "CT-EX-HIST-01",
      businessDate: yesterdayBusinessDate,
      createdAt: createIstTimestamp(yesterdayBusinessDate, 12, 30),
      type: "expense",
      amountPaise: 50_000,
      actorUserId: "usr_staff_wellness",
      departmentId: "dept_wellness",
      categoryId: "cat_food",
      purpose: "Yesterday pantry refill (restricted)",
    },
    {
      id: "tx_hist_s2_01",
      referenceCode: "CT-IN-HIST-02",
      businessDate: yesterdayBusinessDate,
      createdAt: createIstTimestamp(yesterdayBusinessDate, 15, 45),
      type: "cash_in",
      amountPaise: 250_000,
      actorUserId: "usr_staff_pharmacy",
      departmentId: "dept_pharmacy",
      categoryId: "cat_op",
      collectionMode: "individual",
      customerName: "Historical Patient B",
    },

    // Staff 01 — Wellness & Treatment (Today in IST)
    {
      id: "tx_today_s1_01",
      referenceCode: "CT-IN-101",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 9, 15),
      type: "cash_in",
      amountPaise: 150_000, // ₹1,500.00
      actorUserId: "usr_staff_wellness",
      departmentId: "dept_wellness",
      categoryId: "cat_yoga",
      collectionMode: "individual",
      customerName: "Ananya Krishnan",
      remarks: "Morning therapeutic yoga session",
    },
    {
      id: "tx_today_s1_02",
      referenceCode: "CT-EX-101",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 10, 20),
      type: "expense",
      amountPaise: 65_000, // ₹650.00
      actorUserId: "usr_staff_wellness",
      departmentId: "dept_wellness",
      categoryId: "cat_food",
      purpose: "Fresh organic vegetables and herbs",
      recipient: "Green Valley Produce",
      remarks: "Kitchen morning delivery",
    },
    {
      id: "tx_today_s1_03",
      referenceCode: "CT-IN-102",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 11, 40),
      type: "cash_in",
      amountPaise: 420_000, // ₹4,200.00
      actorUserId: "usr_staff_wellness",
      departmentId: "dept_wellness",
      categoryId: "cat_treatment",
      collectionMode: "individual",
      customerName: "Rohan Deshmukh",
      remarks: "Abhyanga & Shirodhara session package",
    },
    {
      id: "tx_today_s1_04",
      referenceCode: "CT-EX-102",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 13, 10),
      type: "expense",
      amountPaise: 35_000, // ₹350.00
      actorUserId: "usr_staff_wellness",
      departmentId: "dept_wellness",
      categoryId: "cat_yoga",
      purpose: "Cotton yoga mat cleaning supplies",
    },
    {
      id: "tx_today_s1_05",
      referenceCode: "CT-IN-103",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 15, 5),
      type: "cash_in",
      amountPaise: 80_000, // ₹800.00
      actorUserId: "usr_staff_wellness",
      departmentId: "dept_wellness",
      categoryId: "cat_food",
      collectionMode: "individual",
      customerName: "Meenakshi Iyer",
      remarks: "Ayurvedic sattvic meal plan",
    },

    // Staff 02 — Pharmacy (Today in IST)
    {
      id: "tx_today_s2_01",
      referenceCode: "CT-IN-201",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 9, 30),
      type: "cash_in",
      amountPaise: 185_000, // ₹1,850.00
      actorUserId: "usr_staff_pharmacy",
      departmentId: "dept_pharmacy",
      categoryId: "cat_op",
      collectionMode: "individual",
      customerName: "Suresh Nair",
      remarks: "Out-patient herbal formulation",
    },
    {
      id: "tx_today_s2_02",
      referenceCode: "CT-EX-201",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 10, 50),
      type: "expense",
      amountPaise: 120_000, // ₹1,200.00
      actorUserId: "usr_staff_pharmacy",
      departmentId: "dept_pharmacy",
      categoryId: "cat_pharmacy_supplies",
      purpose: "Urgent Dashamoolarishta stock replenishment",
      recipient: "Kerala Ayurveda Wholesale",
    },
    {
      id: "tx_today_s2_03",
      referenceCode: "CT-IN-202",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 12, 30),
      type: "cash_in",
      amountPaise: 340_000, // ₹3,400.00
      actorUserId: "usr_staff_pharmacy",
      departmentId: "dept_pharmacy",
      categoryId: "cat_counter_sale",
      collectionMode: "consolidated",
      consolidatedReference: "PHARM-AM-01",
      salesCount: 6,
      remarks: "Morning counter batch excluding individual OP/IP bills",
    },
    {
      id: "tx_today_s2_04",
      referenceCode: "CT-EX-202",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 14, 15),
      type: "expense",
      amountPaise: 30_000, // ₹300.00
      actorUserId: "usr_staff_pharmacy",
      departmentId: "dept_pharmacy",
      categoryId: "cat_pharmacy_consumables",
      purpose: "Amber glass bottles and dispensing labels",
    },
    {
      id: "tx_today_s2_05",
      referenceCode: "CT-IN-203",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 16, 0),
      type: "cash_in",
      amountPaise: 275_000, // ₹2,750.00
      actorUserId: "usr_staff_pharmacy",
      departmentId: "dept_pharmacy",
      categoryId: "cat_ip",
      collectionMode: "individual",
      customerName: "Kavitha Menon",
      remarks: "In-patient herbal decoction kit",
    },

    // Admin Read-Only Counter Handover (Today in IST — affects shared cash balance; hidden from Staff lists)
    {
      id: "tx_today_ho_01",
      referenceCode: "CT-HO-001",
      businessDate: todayBusinessDate,
      createdAt: createIstTimestamp(todayBusinessDate, 14, 45),
      type: "handover",
      amountPaise: 500_000, // ₹5,000.00
      actorUserId: "usr_admin_01",
      departmentId: null,
      categoryId: null,
      sourceReference: "Shared Counter — Midday Transfer",
      remarks: "Afternoon cash transfer to owner safe",
    },
  ];

  return {
    todayBusinessDate,
    yesterdayBusinessDate,
    openingBalanceByDate,
    closingsByDate,
    transactions,
  };
}
