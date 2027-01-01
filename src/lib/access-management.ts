import type { AccessManagementErrorCode } from "@shared/types/service-result";

/** What the staff and category screens throw and catch. */
export class AccessManagementError extends Error {
  public readonly code: AccessManagementErrorCode;

  constructor(code: AccessManagementErrorCode, message: string) {
    super(message);
    this.name = "AccessManagementError";
    this.code = code;
  }
}
