"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { useIstBusinessDate } from "@/hooks/use-ist-business-date";
import { entryService } from "@/services";
import { toast } from "@/stores";
import type { UserRole } from "@shared/types/auth";
import type { EntryOptions, EntryPreview } from "@shared/types/entry-preview";
import type { ServiceError } from "@shared/types/service-result";
import { formatBusinessDate } from "@shared/utils/dates";
import { LARGE_AMOUNT_PAISE } from "@shared/utils/limits";
import { formatINR } from "@shared/utils/money";
import { EMPTY_ENTRY, checkEntry, hasTyped, type EntryErrors, type EntryType, type EntryValues } from "./entry-values";

export const ENTRY_TITLE: Record<EntryType, string> = { cash_in: "Cash In", expense: "Expense" };

/** What is waiting for a yes. Staff have no preview: they are only asked about large amounts. */
export interface EntryReview {
  amountPaise: number;
  preview: EntryPreview | null;
}

/** Fills in what has only one possible answer, and drops choices that are no longer offered. */
function fitToOptions(values: EntryValues, options: EntryOptions): EntryValues {
  const onlyDepartment = options.departments.length === 1 ? options.departments[0].id : "";
  return {
    ...values,
    departmentId: options.departments.some((item) => item.id === values.departmentId) ? values.departmentId : onlyDepartment,
    categoryId: options.categories.some((item) => item.id === values.categoryId) ? values.categoryId : "",
    date: options.dates.includes(values.date) ? values.date : options.dates.includes(options.today) ? options.today : "",
  };
}

export function useEntryForm(type: EntryType, role: UserRole) {
  const router = useRouter();
  const deviceDate = useIstBusinessDate();
  const [loaded, setLoaded] = React.useState<{ options: EntryOptions; on: string } | null>(null);
  const [loadError, setLoadError] = React.useState("");
  const [values, setValues] = React.useState(EMPTY_ENTRY);
  const [errors, setErrors] = React.useState<EntryErrors>({});
  const [message, setMessage] = React.useState("");
  const [review, setReview] = React.useState<EntryReview | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const pending = React.useRef(false);
  // One key until a save is confirmed, even if the details are edited meanwhile: if a lost reply hid a saved entry, the
  // server then refuses the changed one instead of saving a second.
  const key = React.useRef("");

  const title = ENTRY_TITLE[type];
  const options = loaded?.options ?? null;
  const typed = hasTyped(values);
  const dayChanged = loaded !== null && loaded.on !== deviceDate;

  const load = React.useCallback(async () => {
    const result = await entryService.getOptions();
    if (!result.ok) {
      setLoadError(result.error.message);
      return;
    }
    setLoadError("");
    setLoaded({ options: result.data, on: deviceDate });
    setValues((current) => fitToOptions(current, result.data));
  }, [deviceDate]);

  // A new day is picked up by itself while the form is blank. Once something is typed, the person is asked first.
  const waitForYes = dayChanged && typed;
  React.useEffect(() => {
    if (!waitForYes) void Promise.resolve().then(load);
  }, [load, waitForYes]);
  useDataRefresh(() => {
    if (!waitForYes) void load();
  });

  React.useEffect(() => {
    if (!typed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [typed]);

  const departmentCategories = (options?.categories ?? []).filter(
    (item) => item.departmentId === values.departmentId && item.allowedTransactionTypes.includes(type)
  );
  const category = departmentCategories.find((item) => item.id === values.categoryId);

  function change(next: Partial<EntryValues>) {
    setValues((current) => ({ ...current, ...next }));
    setErrors((current) => {
      const rest = { ...current };
      for (const field of Object.keys(next)) delete rest[field as keyof EntryValues];
      return rest;
    });
    setMessage("");
  }

  function fail(error: ServiceError) {
    setReview(null);
    setMessage(error.message);
    // They have been told what happened, so the next save is a new entry.
    if (error.code === "duplicate_submission") key.current = "";
    if (error.code === "duplicate_reference") setErrors({ reference: error.message });
    if (error.code === "date_rollover" || error.code === "closed_day" || error.code === "forbidden") void load();
  }

  async function run(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const draft = (today: string) => ({
    departmentId: values.departmentId,
    categoryId: values.categoryId,
    businessDate: values.date,
    backdateReason: values.date === today ? undefined : values.reason.trim(),
    amountInput: values.amount,
    openedBusinessDate: today,
  });

  async function save(amountPaise: number, previewRevision?: string) {
    if (!options) return;
    key.current ||= crypto.randomUUID();
    const shared = { ...draft(options.today), previewRevision, remarks: values.remarks, idempotencyKey: key.current };
    const result =
      type === "expense"
        ? await entryService.createExpense({ ...shared, purpose: values.purpose, recipient: values.recipient })
        : await entryService.createCashIn({
            ...shared,
            collectionMode: values.batch ? "consolidated" : "individual",
            customerName: values.batch ? undefined : values.customer,
            consolidatedReference: values.batch ? values.reference : undefined,
            salesCountInput: values.batch ? values.count : undefined,
            confirmNoOverlap: values.batch ? values.confirmed : undefined,
          });
    if (!result.ok) return fail(result.error);
    key.current = "";
    setReview(null);
    setErrors({});
    setValues(fitToOptions(EMPTY_ENTRY, options));
    const { referenceCode, categoryName } = result.data.transaction;
    toast({
      variant: "success",
      title: `${title} saved: ${formatINR(amountPaise)}`,
      description: `${categoryName} · ${formatBusinessDate(values.date)} · ${referenceCode}`,
    });
    window.scrollTo({ top: 0 });
  }

  /** Checks the form, then saves it or opens the review. Returns the first field to fix. */
  function submit(): keyof EntryValues | undefined {
    if (!options || dayChanged) return undefined;
    const { amountPaise, errors: found } = checkEntry(values, type, options.today);
    setErrors(found);
    const first = Object.keys(found)[0] as keyof EntryValues | undefined;
    if (first) return first;
    void run(async () => {
      if (role === "staff") {
        if (amountPaise >= LARGE_AMOUNT_PAISE) setReview({ amountPaise, preview: null });
        else await save(amountPaise);
        return;
      }
      const preview = await entryService.preview(draft(options.today), type);
      if (preview.ok) setReview({ amountPaise, preview: preview.data });
      else fail(preview.error);
    });
    return undefined;
  }

  const home = role === "admin" ? "/admin" : "/staff";
  return {
    title,
    options,
    loadError,
    reload: load,
    values,
    change,
    errors,
    message,
    busy,
    dayChanged,
    deviceDate,
    departmentCategories,
    category,
    submit,
    review,
    cancelReview: () => setReview(null),
    confirmReview: () => review && void run(() => save(review.amountPaise, review.preview?.revision)),
    leaving,
    setLeaving,
    goBack: () => (typed ? setLeaving(true) : router.push(home)),
    leave: () => router.push(home),
  };
}
