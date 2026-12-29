"use client";

import * as React from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { ErrorState, FormActions, PageHeader, PageSkeleton } from "@/components/shared";
import {
  AmountInput,
  Button,
  Card,
  CardContent,
  Checkbox,
  FilePicker,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { useErrorToast } from "@/hooks/use-error-toast";
import { formatBusinessDate } from "@/lib/dates";
import { formatINR, parseRupeesToPaise } from "@/lib/money";
import { cashInService, expenseService } from "@/services";
import { entryOptions, reviewEntry } from "@/services/admin-entry-service";
import { CASH_IN_LIMITS } from "@/services/cash-in-service";
import { EXPENSE_LIMITS } from "@/services/expense-service";
import { toast } from "@/stores";
import { formatReceiptFileSize, validateReceiptAttachment } from "@/stores/receipt-storage";

type Errors = Partial<Record<string, string>>;

/** Label, control and message, wired together for screen readers. */
function Field({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactElement<Record<string, unknown>>;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {error
        ? React.cloneElement(children, {
            "aria-invalid": true,
            "aria-describedby": `${id}-error`,
          })
        : children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-[var(--destructive)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function SelectControl({
  id,
  name,
  value,
  onValueChange,
  placeholder,
  disabled,
  options,
  ...aria
}: {
  id: string;
  name: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <Select name={name} value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger id={id} {...aria}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AdminEntry({ type }: { type: "expense" | "cash_in" }) {
  const expense = type === "expense";
  const title = expense ? "Expense" : "Cash In";
  const [options, setOptions] = React.useState<Awaited<ReturnType<typeof entryOptions>>>();
  const [loadError, setLoadError] = React.useState("");
  const [department, setDepartment] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [date, setDate] = React.useState("");
  const [batch, setBatch] = React.useState(false);
  const [confirmed, setConfirmed] = React.useState(false);
  const [receipt, setReceipt] = React.useState<{ file: File; url: string } | null>(null);
  const [preview, setPreview] = React.useState<Awaited<ReturnType<typeof reviewEntry>>>();
  const [errors, setErrors] = React.useState<Errors>({});
  const [message, setMessage] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const key = React.useRef("");
  const pending = React.useRef(false);

  useErrorToast(`${title} not saved`, message);

  React.useEffect(() => {
    entryOptions()
      .then((loaded) => {
        setOptions(loaded);
        setDate(loaded.dates.includes(loaded.today) ? loaded.today : "");
      })
      .catch((error) => setLoadError(error.message));
  }, []);

  const receiptUrl = receipt?.url;
  React.useEffect(
    () => () => {
      if (receiptUrl) URL.revokeObjectURL(receiptUrl);
    },
    [receiptUrl]
  );

  if (loadError) {
    return <ErrorState title={`Unable to open ${title}`} description={loadError} />;
  }
  if (!options) return <PageSkeleton kind="form" label={`Loading ${title} form`} />;

  const categories = options.categories.filter(
    (c) => c.departmentId === department && c.allowedTransactionTypes.includes(type)
  );
  const selected = categories.find((c) => c.id === category);
  const earlier = Boolean(date) && date !== options.today;
  const canSave = Boolean(navigator.locks);

  // Any edit makes the reviewed impact out of date.
  function edited() {
    setPreview(undefined);
    setMessage("");
    setErrors({});
  }

  function resetForm(form: HTMLFormElement, today: string, dates: readonly string[]) {
    form.reset();
    setBatch(false);
    setConfirmed(false);
    setReceipt(null);
    setDepartment("");
    setCategory("");
    setDate(dates.includes(today) ? today : "");
    setPreview(undefined);
  }

  async function submit(form: HTMLFormElement) {
    if (!options || pending.current) return;
    const fields = new FormData(form);
    const read = (field: string) => String(fields.get(field) ?? "").trim();
    const amountInput = read("amount");
    const amount = parseRupeesToPaise(amountInput);

    const found: Errors = {};
    if (!amount.ok) found.amount = amount.error;
    if (!date) found.date = "Choose an open day.";
    if (earlier && !read("reason")) found.reason = "Explain why this was missed.";
    if (!department) found.department = "Choose a department.";
    if (!category) found.category = "Choose a category.";
    if (expense && !read("purpose")) found.purpose = "Enter what the money was spent on.";
    if (!expense && batch && !read("reference")) found.reference = "Enter the batch reference.";
    if (!expense && batch && !confirmed) found.confirmed = "Confirm there is no overlap.";
    if (!expense && !batch && !read("customer")) found.customer = "Enter the customer or patient name.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first || !amount.ok) {
      document.getElementById(`admin-entry-${first}`)?.focus();
      return;
    }

    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (receipt) {
        const result = await validateReceiptAttachment(receipt.file);
        if (!result.ok) throw new Error(result.error);
      }
      key.current ||= crypto.randomUUID();
      const input = {
        departmentId: department,
        categoryId: category,
        businessDate: date,
        openedBusinessDate: options.today,
        backdateReason: read("reason") || undefined,
        amountInput,
        amountPaise: amount.paise,
        idempotencyKey: key.current,
        previewRevision: preview?.revision,
        remarks: read("remarks"),
      };
      if (!preview) {
        setSummary(
          [
            options.departments.find((d) => d.id === department)?.name,
            selected?.name,
            formatINR(amount.paise),
            read("purpose") || read("customer") || read("reference"),
            read("reason"),
          ]
            .filter(Boolean)
            .join(" · ")
        );
        setPreview(await reviewEntry(input, type));
        return;
      }
      const result = expense
        ? await expenseService.createExpense({
            ...input,
            purpose: read("purpose"),
            recipient: read("recipient"),
            receiptFile: receipt?.file ?? null,
          })
        : await cashInService.createCashIn({
            ...input,
            customerName: read("customer"),
            collectionMode: batch ? "consolidated" : "individual",
            consolidatedReference: read("reference"),
            salesCountInput: read("count"),
            confirmNoOverlap: confirmed,
          });
      if (!result.ok) throw new Error(result.error.message);
      toast({
        variant: "success",
        title: `${title} saved`,
        description: `${formatINR(amount.paise)} · ${formatBusinessDate(date)}`,
      });
      key.current = "";
      resetForm(form, options.today, options.dates);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save. Review before retrying.");
      setPreview(undefined);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <PageHeader
        title={expense ? "Add Expense" : "Record Cash In"}
        description="Recorded under your Admin account"
      />

      <Card>
        <CardContent className="p-5 sm:p-6">
          <form
            noValidate
            className="space-y-6"
            onInput={edited}
            onSubmit={(event) => {
              event.preventDefault();
              void submit(event.currentTarget);
            }}
          >
            <fieldset disabled={busy} className="min-w-0 space-y-6">
              <Field id="admin-entry-amount" label="Amount (INR)" required error={errors.amount}>
                <AmountInput id="admin-entry-amount" name="amount" />
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field id="admin-entry-department" label="Department" required error={errors.department}>
                  <SelectControl
                    id="admin-entry-department"
                    name="department"
                    value={department}
                    placeholder="Choose department"
                    disabled={busy}
                    options={options.departments.map((d) => ({ value: d.id, label: d.name }))}
                    onValueChange={(next) => {
                      edited();
                      setDepartment(next);
                      setCategory("");
                      setBatch(false);
                    }}
                  />
                </Field>
                <Field id="admin-entry-category" label="Category" required error={errors.category}>
                  <SelectControl
                    id="admin-entry-category"
                    name="category"
                    value={category}
                    placeholder={department ? "Choose category" : "Choose department first"}
                    disabled={busy || !department}
                    options={categories.map((c) => ({ value: c.id, label: c.name }))}
                    onValueChange={(next) => {
                      edited();
                      setCategory(next);
                      setBatch(false);
                    }}
                  />
                </Field>
              </div>

              {expense ? (
                <>
                  <Field id="admin-entry-purpose" label="Spent on" required error={errors.purpose}>
                    <Input
                      id="admin-entry-purpose"
                      name="purpose"
                      autoComplete="off"
                      maxLength={EXPENSE_LIMITS.PURPOSE_MAX}
                      placeholder="e.g. Kitchen vegetables"
                    />
                  </Field>
                  <Field id="admin-entry-recipient" label="Paid to (optional)">
                    <Input
                      id="admin-entry-recipient"
                      name="recipient"
                      autoComplete="off"
                      maxLength={EXPENSE_LIMITS.RECIPIENT_MAX}
                    />
                  </Field>
                  <div className="space-y-2">
                    <Label htmlFor="admin-entry-receipt">Receipt photo (optional)</Label>
                    <FilePicker
                      id="admin-entry-receipt"
                      name="receipt"
                      accept="image/jpeg,image/png,image/webp"
                      hint={`JPEG, PNG or WebP, up to ${formatReceiptFileSize(EXPENSE_LIMITS.RECEIPT_MAX_BYTES)}`}
                      disabled={busy}
                      selected={
                        receipt
                          ? {
                              previewUrl: receipt.url,
                              fileName: receipt.file.name,
                              detail: formatReceiptFileSize(receipt.file.size),
                            }
                          : null
                      }
                      onSelect={(file) => {
                        edited();
                        setReceipt({ file, url: URL.createObjectURL(file) });
                      }}
                      onRemove={() => {
                        edited();
                        setReceipt(null);
                      }}
                    />
                  </div>
                </>
              ) : (
                <>
                  {selected?.supportsConsolidatedCollection ? (
                    <div className="space-y-2">
                      <Label id="admin-entry-mode">Collection</Label>
                      <Tabs
                        filter
                        value={batch ? "batch" : "one"}
                        onValueChange={(next) => {
                          edited();
                          setBatch(next === "batch");
                        }}
                      >
                        <TabsList aria-labelledby="admin-entry-mode" className="grid w-full grid-cols-2">
                          <TabsTrigger value="one">One customer</TabsTrigger>
                          <TabsTrigger value="batch">Batch of sales</TabsTrigger>
                        </TabsList>
                      </Tabs>
                    </div>
                  ) : null}
                  {batch ? (
                    <>
                      <div className="grid gap-5 sm:grid-cols-2">
                        <Field id="admin-entry-reference" label="Batch reference" required error={errors.reference}>
                          <Input
                            id="admin-entry-reference"
                            name="reference"
                            autoComplete="off"
                            maxLength={CASH_IN_LIMITS.CONSOLIDATED_REF_MAX}
                          />
                        </Field>
                        <Field id="admin-entry-count" label="Number of sales (optional)">
                          <Input id="admin-entry-count" name="count" inputMode="numeric" autoComplete="off" />
                        </Field>
                      </div>
                      <div className="space-y-2">
                        <label
                          htmlFor="admin-entry-confirmed"
                          className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-[var(--foreground)]"
                        >
                          <Checkbox
                            id="admin-entry-confirmed"
                            checked={confirmed}
                            onCheckedChange={(next) => {
                              edited();
                              setConfirmed(next === true);
                            }}
                          />
                          None of these sales were entered one by one
                        </label>
                        {errors.confirmed ? (
                          <p role="alert" className="text-xs font-medium text-[var(--destructive)]">
                            {errors.confirmed}
                          </p>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <Field id="admin-entry-customer" label="Customer or patient name" required error={errors.customer}>
                      <Input
                        id="admin-entry-customer"
                        name="customer"
                        autoComplete="off"
                        maxLength={CASH_IN_LIMITS.CUSTOMER_NAME_MAX}
                      />
                    </Field>
                  )}
                </>
              )}

              <Field id="admin-entry-date" label="Business day (IST)" required error={errors.date}>
                <SelectControl
                  id="admin-entry-date"
                  name="date"
                  value={date}
                  placeholder="Choose an open day"
                  disabled={busy}
                  options={options.dates.map((d) => ({
                    value: d,
                    label: `${formatBusinessDate(d)} · ${d === options.today ? "Today" : "Earlier open day"}`,
                  }))}
                  onValueChange={(next) => {
                    edited();
                    setDate(next);
                  }}
                />
              </Field>
              {earlier ? (
                <Field
                  id="admin-entry-reason"
                  label="Why was this missed? It changes later openings"
                  required
                  error={errors.reason}
                >
                  <Input id="admin-entry-reason" name="reason" autoComplete="off" />
                </Field>
              ) : null}

              <Field id="admin-entry-remarks" label="Remarks (optional)">
                <Input
                  id="admin-entry-remarks"
                  name="remarks"
                  autoComplete="off"
                  maxLength={CASH_IN_LIMITS.REMARKS_MAX}
                />
              </Field>
            </fieldset>

            {preview ? (
              <div
                aria-live="polite"
                className="space-y-3 rounded-[14px] bg-[var(--surface)] p-4 text-sm shadow-[var(--shadow-recessed)]"
              >
                <p className="font-semibold text-[var(--foreground)]">Check before saving</p>
                <p className="break-words text-[var(--foreground-secondary)]">{summary}</p>
                <ul className="divide-y divide-[var(--hairline)]">
                  {preview.rows.map((row) => (
                    <li key={row.day} className="space-y-1 py-2.5">
                      <p className="font-medium text-[var(--foreground)]">
                        {formatBusinessDate(row.day)}
                        {row.status === "submitted" ? " · will need a recount" : ""}
                      </p>
                      {row.opening !== row.nextOpening ? (
                        <p className="tabular-nums-inr flex flex-wrap items-center gap-1.5">
                          Opening {formatINR(row.opening)}
                          <ArrowRight className="size-3.5" aria-label="becomes" />
                          {formatINR(row.nextOpening)}
                        </p>
                      ) : null}
                      <p className="tabular-nums-inr flex flex-wrap items-center gap-1.5">
                        Balance {formatINR(row.before)}
                        <ArrowRight className="size-3.5" aria-label="becomes" />
                        <strong className="font-semibold">{formatINR(row.after)}</strong>
                      </p>
                    </li>
                  ))}
                </ul>
                {preview.issue ? (
                  <p role="alert" className="font-medium text-[var(--destructive)]">
                    {preview.issue}
                  </p>
                ) : null}
              </div>
            ) : null}

            {message || !canSave ? (
              <p role="alert" className="text-sm font-medium break-words text-[var(--destructive)]">
                {message || "Saving requires Web Locks on localhost or HTTPS."}
              </p>
            ) : null}

            <FormActions>
              {preview ? (
                <Button variant="secondary" size="lg" disabled={busy} onClick={edited}>
                  Edit
                </Button>
              ) : null}
              <Button
                type="submit"
                size="lg"
                className="only:col-span-2 sm:min-w-48"
                disabled={busy || Boolean(preview?.issue) || !canSave}
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                <span>
                  {preview ? "Confirm" : "Review"} {title}
                </span>
              </Button>
            </FormActions>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
