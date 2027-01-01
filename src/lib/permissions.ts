import type { User } from "@shared/types/auth";

export function getDefaultRouteForUser(user: User): "/admin" | "/staff" {
  return user.role === "admin" ? "/admin" : "/staff";
}
