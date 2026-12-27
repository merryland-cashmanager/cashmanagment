import type {
  AuthErrorCode,
  AuditEvent,
  CashTransaction,
  CatalogRevision,
  Category,
  CategoryActivationInput,
  CategoryCreateInput,
  CategoryPermission,
  CategoryUpdateInput,
  CommitCorrectionRecordPayload,
  CorrectionOperation,
  CorrectionRequest,
  CreateCashInRecordPayload,
  CreateCorrectionRequestPayload,
  CreateExpenseRecordPayload,
  CreateHandoverRecordPayload,
  DailyClosing,
  Department,
  HandoverSourceType,
  MoneyAmount,
  Notification,
  RejectCorrectionRequestPayload,
  ReportLedgerSnapshot,
  RequestClosingRecountPayload,
  Session,
  SignInCredentials,
  StaffAccountInput,
  StaffAccountUpdate,
  StaffActivationInput,
  StaffPasswordResetInput,
  SubmitClosingRecordPayload,
  User,
  VerifyAndLockClosingPayload,
} from "@/types";

export class AuthRepositoryError extends Error {
  public readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthRepositoryError";
    this.code = code;
  }
}

export interface AuthRepository {
  denied?(required: "admin"|"staff"): Promise<void>;
  getSession(): Promise<Session | null>;
  signInWithCredentials(credentials: SignInCredentials): Promise<Session>;
  signOut(): Promise<void>;
}

export interface CatalogRepository {
  getCatalogRevision(): Promise<CatalogRevision>;
  listDepartments(): Promise<readonly Department[]>;
  getDepartmentById(departmentId: string): Promise<Department | null>;
  listCategories(): Promise<readonly Category[]>;
  listCategoryPermissions(): Promise<readonly CategoryPermission[]>;
  listUsers(): Promise<readonly User[]>;
  getPrimaryAdminRecipientId(): Promise<string | null>;
}

export interface CatalogManagementSnapshot {
  catalogRevision: CatalogRevision;
  departments: readonly Department[];
  categories: readonly Category[];
  users: readonly User[];
  permissions: readonly CategoryPermission[];
  transactions: readonly CashTransaction[];
}

export interface StaffManagementRepository {
  getWorkspaceSnapshot(): Promise<CatalogManagementSnapshot>;
  createStaffAccount(params: {
    actorAdmin: User;
    input: StaffAccountInput;
  }): Promise<{
    user: User;
    permissions: readonly CategoryPermission[];
    auditEvent: AuditEvent;
    catalogRevision: CatalogRevision;
  }>;
  updateStaffAccount(params: {
    actorAdmin: User;
    input: StaffAccountUpdate;
  }): Promise<{
    user: User;
    permissions: readonly CategoryPermission[];
    auditEvents: readonly AuditEvent[];
    catalogRevision: CatalogRevision;
    departmentChanged: boolean;
    usernameChanged: boolean;
    categoriesChanged: boolean;
  }>;
  resetStaffPassword(params: {
    actorAdmin: User;
    input: StaffPasswordResetInput;
  }): Promise<{
    user: User;
    auditEvent: AuditEvent;
    catalogRevision: CatalogRevision;
  }>;
  setStaffActivation(params: {
    actorAdmin: User;
    input: StaffActivationInput;
  }): Promise<{
    user: User;
    auditEvent: AuditEvent;
    catalogRevision: CatalogRevision;
  }>;
}

export interface CategoryManagementRepository {
  getWorkspaceSnapshot(): Promise<CatalogManagementSnapshot>;
  createCategory(params: {
    actorAdmin: User;
    input: CategoryCreateInput;
  }): Promise<{
    category: Category;
    auditEvent: AuditEvent;
    catalogRevision: CatalogRevision;
  }>;
  updateCategory(params: {
    actorAdmin: User;
    input: CategoryUpdateInput;
  }): Promise<{
    category: Category;
    auditEvent: AuditEvent;
    catalogRevision: CatalogRevision;
    usageRestricted: boolean;
  }>;
  setCategoryActivation(params: {
    actorAdmin: User;
    input: CategoryActivationInput;
  }): Promise<{
    category: Category;
    auditEvent: AuditEvent;
    catalogRevision: CatalogRevision;
  }>;
}

export interface ExpenseIdempotencyCheckInput {
  backdateReason?: string;
  actorUserId: string;
  departmentId: string;
  categoryId: string;
  businessDate: string;
  amountPaise: MoneyAmount;
  purpose: string;
  recipient?: string;
  remarks?: string;
  receiptFileName?: string;
  receiptSizeBytes?: number;
}

export type ExpenseIdempotencyCheckResult =
  | { status: "none" }
  | {
      status: "replay";
      transaction: CashTransaction;
      notificationId: string | null;
    }
  | { status: "conflict" };

export interface HandoverIdempotencyCheckInput {
  actorUserId: string;
  receivedByUserId: string;
  businessDate: string;
  amountPaise: MoneyAmount;
  handoverSourceType: HandoverSourceType;
  handoverSourceUserId?: string;
  sourceReference: string;
  remarks?: string;
}

export type HandoverIdempotencyCheckResult =
  | { status: "none" }
  | { status: "replay"; transaction: CashTransaction }
  | { status: "conflict" };

export interface TransactionRepository {
  listTransactionsByDate(businessDate: string): Promise<readonly CashTransaction[]>;
  listAllTransactions(): Promise<readonly CashTransaction[]>;
  getTransactionById(transactionId: string): Promise<CashTransaction | null>;
  getOpeningBalanceForDate(businessDate: string): Promise<MoneyAmount>;
  getDailyClosing(businessDate: string): Promise<DailyClosing | null>;
  listClosings(): Promise<readonly DailyClosing[]>;
  listKnownBusinessDates(): Promise<readonly string[]>;
  listCorrectionRequests(): Promise<readonly CorrectionRequest[]>;
  listCorrectionOperations(): Promise<readonly CorrectionOperation[]>;
  listAuditEvents(): Promise<readonly AuditEvent[]>;
  getReportLedgerSnapshot(): Promise<ReportLedgerSnapshot>;
  createCashInTransaction(
    payload: CreateCashInRecordPayload
  ): Promise<{ transaction: CashTransaction; wasIdempotentReplay: boolean }>;
  checkExpenseIdempotency(
    idempotencyKey: string,
    payload: ExpenseIdempotencyCheckInput
  ): Promise<ExpenseIdempotencyCheckResult>;
  createExpenseTransaction(payload: CreateExpenseRecordPayload): Promise<{
    transaction: CashTransaction;
    notificationCreated: boolean;
    notificationId: string | null;
    wasIdempotentReplay: boolean;
  }>;
  checkHandoverIdempotency(
    idempotencyKey: string,
    payload: HandoverIdempotencyCheckInput
  ): Promise<HandoverIdempotencyCheckResult>;
  createHandoverTransaction(
    payload: CreateHandoverRecordPayload
  ): Promise<{ transaction: CashTransaction; wasIdempotentReplay: boolean }>;
  submitClosingRecord(payload: SubmitClosingRecordPayload): Promise<{
    closing: DailyClosing;
    notificationCreated: boolean;
    wasIdempotentReplay: boolean;
  }>;
  requestClosingRecountRecord(payload: RequestClosingRecountPayload): Promise<{
    closing: DailyClosing;
    wasIdempotentReplay: boolean;
  }>;
  verifyAndLockClosingRecord(payload: VerifyAndLockClosingPayload): Promise<{
    closing: DailyClosing;
    adjustmentTransaction: CashTransaction | null;
    affectedCarryForwardDates: readonly string[];
    wasIdempotentReplay: boolean;
  }>;
  createCorrectionRequestRecord(payload: CreateCorrectionRequestPayload): Promise<{
    request: CorrectionRequest;
    notificationCreated: boolean;
    wasIdempotentReplay: boolean;
  }>;
  rejectCorrectionRequestRecord(payload: RejectCorrectionRequestPayload): Promise<{
    request: CorrectionRequest;
    wasIdempotentReplay: boolean;
  }>;
  commitCorrectionRecord(payload: CommitCorrectionRecordPayload): Promise<{
    operation: CorrectionOperation;
    originalTransaction: CashTransaction;
    reversalTransaction: CashTransaction;
    replacementTransaction: CashTransaction | null;
    resolvedRequestId: string | null;
    wasIdempotentReplay: boolean;
  }>;
}

export interface NotificationRepository {
  listNotificationsForRecipient(
    recipientUserId: string
  ): Promise<readonly Notification[]>;
  getNotificationById(notificationId: string): Promise<Notification | null>;
  markNotificationRead(
    notificationId: string,
    recipientUserId: string,
    readAt?: string
  ): Promise<Notification | null>;
  markAllNotificationsRead(
    recipientUserId: string,
    targetIds?: readonly string[],
    readAt?: string
  ): Promise<{ markedCount: number; notifications: readonly Notification[] }>;
  ensureOverdueClosingNotifications(
    recipientUserId: string,
    currentBusinessDate: string
  ): Promise<number>;
}
