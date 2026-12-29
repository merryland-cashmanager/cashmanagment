import { AuthGuard } from "@/components/shared";
import { CategoryManagementView } from "@/features/category-management/components/category-management-view";

export const metadata = { title: "Admin Categories · CashTrack" };

export default function AdminSettingsPage() {
  return (
    <AuthGuard requiredRole="admin">
      <CategoryManagementView />
    </AuthGuard>
  );
}
