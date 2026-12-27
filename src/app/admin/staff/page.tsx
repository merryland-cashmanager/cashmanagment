import { AuthGuard } from "@/components/shared";
import { StaffManagementView } from "@/features/staff-management/components/staff-management-view";

export const metadata = { title: "Admin Staff · CashTrack" };

export default function AdminStaffPage() {
  return (
    <AuthGuard requiredRole="admin">
      <StaffManagementView />
    </AuthGuard>
  );
}
