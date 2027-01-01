"use client";

import * as React from "react";
import { Field, FormDialog } from "@/components/shared";
import { Textarea } from "@/components/ui";
import { closingService } from "@/services";
import { toast } from "@/stores";
import type { DailyClosing } from "@shared/types/closing";
import { formatBusinessDate } from "@shared/utils/dates";
import { CLOSING_LIMITS } from "@shared/utils/limits";

/** Opens a counted day again, so entries can be fixed and the cash counted once more. */
export function ReopenDialog({ closing, onClose }: { closing: DailyClosing; onClose: () => void }) {
  const day = formatBusinessDate(closing.businessDate);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());

  async function reopen() {
    if (!reason.trim()) {
      setError("Say what needs fixing.");
      return false;
    }
    const result = await closingService.requestClosingRecount({
      closingId: closing.id,
      businessDate: closing.businessDate,
      reason: reason.trim(),
      expectedRevisionNumber: closing.currentRevisionNumber ?? 1,
      idempotencyKey,
    });
    if (!result.ok) return result.error.message;
    toast({ variant: "success", title: `${day} is open again`, description: "Fix what is needed, then count the cash again." });
    return null;
  }

  return (
    <FormDialog
      title={`Reopen ${day}?`}
      description="Entries can be added and fixed again. The cash must then be counted once more. This count stays on record."
      submitLabel="Reopen day"
      onSubmit={reopen}
      onClose={onClose}
    >
      <Field id="reopen-reason" label="What needs fixing?" counter required error={error}>
        <Textarea
          rows={3}
          maxLength={CLOSING_LIMITS.REASON_MAX}
          placeholder="e.g. An expense was entered twice"
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setError("");
          }}
        />
      </Field>
    </FormDialog>
  );
}
