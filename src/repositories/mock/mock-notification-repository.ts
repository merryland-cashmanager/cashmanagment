import { requireCurrentActor } from "@/stores/demo-storage";
import { formatBusinessDate, getCurrentBusinessDateIST } from "@/lib/dates";
import { computeSharedCounterSnapshot } from "@/lib/ledger";
import { formatINR } from "@/lib/money";
import type { NotificationRepository } from "@/repositories/contracts";
import {
  ledgerStorageAdapter,
  withLedgerMutationLock,
  type LedgerPersistenceAdapter,
  type PersistedLedgerState,
} from "@/stores/ledger-storage";
import type { Notification } from "@/types";

export class MockNotificationRepository implements NotificationRepository {
  private readonly adapter: LedgerPersistenceAdapter;
  private readonly dateProvider: () => string;

  constructor(options?: {
    adapter?: LedgerPersistenceAdapter;
    dateProvider?: () => string;
  }) {
    this.adapter = options?.adapter ?? ledgerStorageAdapter;
    this.dateProvider = options?.dateProvider ?? getCurrentBusinessDateIST;
  }

  private loadState(): PersistedLedgerState {
    return this.adapter.loadOrSeed(this.dateProvider());
  }

  async listNotificationsForRecipient(
    recipientUserId: string
  ): Promise<readonly Notification[]> {
    const state = this.loadState();
    return state.notifications
      .filter((item) => item.recipientUserId === recipientUserId)
      .sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));
  }

  async getNotificationById(
    notificationId: string
  ): Promise<Notification | null> {
    const state = this.loadState();
    return (
      state.notifications.find((item) => item.id === notificationId) ?? null
    );
  }

  async markNotificationRead(
    notificationId: string,
    recipientUserId: string,
    readAt?: string
  ): Promise<Notification | null> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, recipientUserId, "admin");
      }
      const targetIndex = state.notifications.findIndex(
        (item) =>
          item.id === notificationId &&
          item.recipientUserId === recipientUserId
      );
      if (targetIndex === -1) {
        return null;
      }

      const existing = state.notifications[targetIndex];
      if (existing.readAt) {
        return existing;
      }

      const updated: Notification = {
        ...existing,
        readAt: readAt ?? new Date().toISOString(),
      };
      const nextNotifications = [...state.notifications];
      nextNotifications[targetIndex] = updated;

      this.adapter.saveState({
        ...state,
        notifications: nextNotifications,
      });

      return updated;
    });
  }

  async markAllNotificationsRead(
    recipientUserId: string,
    targetIds?: readonly string[],
    readAt?: string
  ): Promise<{ markedCount: number; notifications: readonly Notification[] }> {
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      if (this.adapter === ledgerStorageAdapter && typeof window !== "undefined") {
        requireCurrentActor(state.catalogUsers, recipientUserId, "admin");
      }
      const targetSet = targetIds ? new Set(targetIds) : null;
      const timestamp = readAt ?? new Date().toISOString();
      let markedCount = 0;

      const nextNotifications = state.notifications.map((item) => {
        if (item.recipientUserId !== recipientUserId || item.readAt !== null) {
          return item;
        }
        if (targetSet && !targetSet.has(item.id)) {
          return item;
        }
        markedCount += 1;
        return {
          ...item,
          readAt: timestamp,
        };
      });

      if (markedCount > 0) {
        this.adapter.saveState({
          ...state,
          notifications: nextNotifications,
        });
      }

      const recipientList = nextNotifications
        .filter((item) => item.recipientUserId === recipientUserId)
        .sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));

      return {
        markedCount,
        notifications: recipientList,
      };
    });
  }

  async ensureOverdueClosingNotifications(
    recipientUserId: string,
    currentBusinessDate: string
  ): Promise<number> {
    if (!globalThis.navigator?.locks?.request) return 0;
    return withLedgerMutationLock(async () => {
      const state = this.loadState();
      const overdueOpenClosings = Object.values(state.closingsByDate)
        .filter(
          (closing) =>
            closing.businessDate < currentBusinessDate &&
            closing.status === "open"
        )
        .sort((a, b) => a.businessDate.localeCompare(b.businessDate));

      if (overdueOpenClosings.length === 0) {
        return 0;
      }

      const existingEventIds = new Set(
        state.notifications.map((n) => n.eventId)
      );
      const added: Notification[] = [];
      const nowIso = new Date().toISOString();

      for (const closing of overdueOpenClosings) {
        const eventId = `evt_closing_overdue_${closing.businessDate}`;
        if (existingEventIds.has(eventId)) {
          continue;
        }
        const opening =
          state.openingBalanceByDate[closing.businessDate] ??
          closing.openingBalancePaise;
        const snapshot = computeSharedCounterSnapshot({
          businessDate: closing.businessDate,
          openingBalancePaise: opening,
          transactions: state.transactions,
          isProvisionalOpening: false,
        });
        const uniqueSuffix = Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase();

        added.push({
          id: `ntf_cls_over_${Date.now()}_${uniqueSuffix}`,
          recipientUserId,
          eventId,
          type: "closing_overdue",
          title: `Overdue Closing · ${formatBusinessDate(closing.businessDate)}`,
          message: `Daily closing for ${formatBusinessDate(
            closing.businessDate
          )} was not submitted (provisional expected ${formatINR(
            snapshot.sharedCashBalancePaise
          )}).`,
          actorName: "System Counter Monitor",
          amountPaise: snapshot.sharedCashBalancePaise,
          purpose: "Missed end-of-day physical cash count requires chronological reconciliation",
          businessDate: closing.businessDate,
          balanceSnapshotAtEventPaise: snapshot.sharedCashBalancePaise,
          createdAt: nowIso,
          readAt: null,
        });
        existingEventIds.add(eventId);
      }

      if (added.length > 0) {
        this.adapter.saveState({
          ...state,
          notifications: [...added, ...state.notifications],
        });
      }

      return added.length;
    });
  }
}
