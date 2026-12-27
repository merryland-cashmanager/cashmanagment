import { StaffShell } from "@/components/layouts/staff-shell";

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return <StaffShell>{children}</StaffShell>;
}
