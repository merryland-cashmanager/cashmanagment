import { AdminNotificationsView } from "@/features/notifications";
import { DevicePreference } from "@/features/notifications/components/device-preference";

export const metadata = { title: "Admin Notifications · CashTrack" };

export default function AdminNotificationsPage() {
  return (
    <>
      <AdminNotificationsView />
      <DevicePreference />
    </>
  );
}

