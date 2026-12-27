import { AdminShell } from "@/components/layouts/admin-shell";
import { HandoverWorkspaceView } from "@/features/handover";

export const metadata = { title: "Admin Handover · CashTrack" };

export default function AdminHandoverPage() {
  return (
    <AdminShell>
      <HandoverWorkspaceView />
    </AdminShell>
  );
}
