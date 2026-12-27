import { BrowserCredentialStorageAdapter } from "@/stores/credential-storage";
import { ledgerStorageAdapter } from "@/stores/ledger-storage";
import { MockAuthRepository } from "./mock/mock-auth-repository";
import { MockCatalogRepository } from "./mock/mock-catalog-repository";
import { MockNotificationRepository } from "./mock/mock-notification-repository";
import { MockTransactionRepository } from "./mock/mock-transaction-repository";

export * from "./contracts";

const sharedCredentialAdapter = new BrowserCredentialStorageAdapter();

export const authRepository = new MockAuthRepository({
  persistence: ledgerStorageAdapter,
  credentials: sharedCredentialAdapter,
});
export const catalogRepository = new MockCatalogRepository({
  persistence: ledgerStorageAdapter,
  credentials: sharedCredentialAdapter,
});
export const staffManagementRepository = catalogRepository;
export const categoryManagementRepository = catalogRepository;
export const transactionRepository = new MockTransactionRepository();
export const notificationRepository = new MockNotificationRepository();
