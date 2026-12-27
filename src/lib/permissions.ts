import type { Category, CategoryPermission, User } from "@/types";

export function isAdmin(user: User | null | undefined): boolean {
  return Boolean(user && user.active && user.role === "admin");
}

export function isStaff(user: User | null | undefined): boolean {
  return Boolean(user && user.active && user.role === "staff");
}

export function getDefaultRouteForUser(user: User): "/admin" | "/staff" {
  return user.role === "admin" ? "/admin" : "/staff";
}

export function canAccessRoute(user: User | null, pathname: string): boolean {
  if (pathname === "/login" || pathname.startsWith("/dev/")) {
    return true;
  }
  if (!user || !user.active) {
    return false;
  }
  if (pathname.startsWith("/admin")) {
    return user.role === "admin";
  }
  if (pathname.startsWith("/staff")) {
    return user.role === "staff";
  }
  return true;
}

export function getAssignedCategoriesForUser(
  user: User,
  categories: readonly Category[],
  permissions: readonly CategoryPermission[]
): Category[] {
  if (user.role === "admin") {
    return categories.filter((category) => category.active);
  }

  const allowedIds = new Set(
    permissions
      .filter((perm) => perm.userId === user.id && (perm.canCashIn || perm.canExpense))
      .map((perm) => perm.categoryId)
  );

  return categories.filter(
    (category) =>
      category.active &&
      category.departmentId === user.departmentId &&
      allowedIds.has(category.id)
  );
}
