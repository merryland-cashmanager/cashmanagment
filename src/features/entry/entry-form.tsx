"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, Loader2, Lock } from "lucide-react";
import { AmountDisplay, ConfirmActionDialog, ErrorState, Field, FormActions, Notice, PageHeader, PageSkeleton } from "@/components/shared";
import {
  AmountInput,
  Button,
  Card,
  CardContent,
  Checkbox,
  ChoiceGroup,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  type Choice,
} from "@/components/ui";
import { useErrorToast } from "@/hooks/use-error-toast";
import type { UserRole } from "@shared/types/auth";
import type { EntryOptions } from "@shared/types/entry-preview";
import { formatBusinessDate } from "@shared/utils/dates";
import { CASH_IN_LIMITS, EXPENSE_LIMITS } from "@shared/utils/limits";
import { formatINR, parseRupeesToPaise } from "@shared/utils/money";
import { EntryReviewDialog } from "./entry-review-dialog";
import type { EntryType, EntryValues } from "./entry-values";
import { useEntryForm } from "./use-entry-form";

const fieldId = (field: keyof EntryValues) => `entry-${field}`;

function Choices({ field, label, error, ...group }: { field: keyof EntryValues; label: string; error?: string; choices: readonly Choice[]; value: string; onValueChange: (value: string) => void; className?: string }) {
  return (
    <div id={fieldId(field)} tabIndex={-1} className="space-y-2.5 outline-none">
      <Label id={`${fieldId(field)}-label`} required>
        {label}
      </Label>
      <ChoiceGroup aria-labelledby={`${fieldId(field)}-label`} {...group} />
      {error ? (
        <p role="alert" className="text-xs font-medium text-[var(--destructive)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Why today can't take entries, and who can change that. */
function TodayNotice({ options, role }: { options: EntryOptions; role: UserRole }) {
  if (options.todayStatus === "open") return null;
  if (options.todayStatus === "locked") {
    return (
      <Notice icon={Lock} title="Today is closed">
        {role === "admin" && options.dates.length > 0 ? "You can still add to an earlier open day below." : "New entries start tomorrow."}
      </Notice>
    );
  }
  return (
    <Notice
      icon={Lock}
      title="Today's cash is already counted"
      action={
        role === "admin" ? (
          <Button asChild variant="secondary">
            <Link href="/admin/closing">Go to Closing</Link>
          </Button>
        ) : undefined
      }
    >
      {role === "admin" ? "To add something for today, reopen the day in Closing. It will need a new count." : "If something is missing, ask the owner to reopen the day."}
    </Notice>
  );
}

/** Records cash in or an expense. Owner and staff use the same form; the server decides what each may choose. */
export function EntryForm({ type, role }: { type: EntryType; role: UserRole }) {
  const form = useEntryForm(type, role);
  const { title, options, values, errors, change, busy } = form;
  useErrorToast(`${title} not saved`, form.message);

  const heading = type === "expense" ? "Add Expense" : "Record Cash In";
  if (!options) {
    if (!form.loadError) return <PageSkeleton kind="form" label={`Loading ${title} form`} />;
    return <ErrorState title={`Unable to open ${title}`} description={form.loadError} onRetry={() => void form.reload()} />;
  }

  const disabled = busy || form.dayChanged;
  const earlier = values.date !== "" && values.date !== options.today;
  const amount = parseRupeesToPaise(values.amount);
  const text = (field: "amount" | "customer" | "reference" | "count" | "purpose" | "recipient" | "remarks" | "reason") => ({
    value: values[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ [field]: event.target.value }),
  });
  const department = options.departments.find((item) => item.id === values.departmentId);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={form.goBack} disabled={busy} className="-ml-2 gap-2 text-[var(--foreground-secondary)]">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back</span>
        </Button>
        <p className="flex items-center gap-2 rounded-full border border-white/60 bg-[var(--surface)] px-3.5 py-1.5 shadow-[var(--shadow-raised-sm)]">
          <span className="text-xs font-medium text-[var(--foreground-secondary)]">Cash in counter</span>
          <AmountDisplay paise={options.balancePaise} size="sm" className="font-semibold text-[var(--primary)]" />
        </p>
      </div>

      <PageHeader title={heading} description={`${options.departments.length === 1 && department ? `${department.name} · ` : ""}${formatBusinessDate(options.today)}`} />

      {form.dayChanged ? (
        <Notice icon={CalendarClock} title="A new day has started" action={<Button onClick={() => void form.reload()}>Use the new day</Button>}>
          It is now {formatBusinessDate(form.deviceDate)}. What you typed is kept.
        </Notice>
      ) : (
        <TodayNotice options={options} role={role} />
      )}

      {options.dates.length === 0 ? null : options.departments.length > 1 || form.departmentCategories.length > 0 ? (
        <Card>
          <CardContent className="p-5 sm:p-6">
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                const first = form.submit();
                if (first) document.getElementById(fieldId(first))?.focus();
              }}
            >
              <fieldset disabled={disabled} className="min-w-0 space-y-6">
                <Field
                  id={fieldId("amount")}
                  label="Amount"
                  required
                  error={errors.amount}
                  hint={
                    amount.ok
                      ? type === "expense" && !earlier && amount.paise <= options.balancePaise
                        ? `${formatINR(amount.paise)} · leaves ${formatINR(options.balancePaise - amount.paise)} in the counter`
                        : formatINR(amount.paise)
                      : undefined
                  }
                >
                  <AmountInput name="amount" {...text("amount")} />
                </Field>

                {options.departments.length > 1 ? (
                  <Choices
                    field="departmentId"
                    label="Department"
                    error={errors.departmentId}
                    choices={options.departments.map((item) => ({ value: item.id, label: item.name }))}
                    value={values.departmentId}
                    onValueChange={(departmentId) => change({ departmentId, categoryId: "", batch: false })}
                  />
                ) : null}

                {values.departmentId ? (
                  form.departmentCategories.length > 0 ? (
                    <Choices
                      field="categoryId"
                      label="Category"
                      error={errors.categoryId}
                      className="sm:grid-cols-3"
                      choices={form.departmentCategories.map((item) => ({ value: item.id, label: item.name }))}
                      value={values.categoryId}
                      onValueChange={(categoryId) => change({ categoryId, batch: false })}
                    />
                  ) : (
                    <p className="text-sm text-[var(--foreground-secondary)]">This department has no {title} categories.</p>
                  )
                ) : null}

                {type === "expense" ? (
                  <>
                    <Field id={fieldId("purpose")} label="Spent on" required error={errors.purpose}>
                      <Input name="purpose" autoComplete="off" maxLength={EXPENSE_LIMITS.PURPOSE_MAX} placeholder="e.g. Kitchen vegetables" {...text("purpose")} />
                    </Field>
                    <Field id={fieldId("recipient")} label="Paid to (optional)">
                      <Input name="recipient" autoComplete="off" maxLength={EXPENSE_LIMITS.RECIPIENT_MAX} {...text("recipient")} />
                    </Field>
                  </>
                ) : (
                  <>
                    {form.category?.supportsConsolidatedCollection ? (
                      <Choices
                        field="batch"
                        label="What is this for?"
                        choices={[
                          { value: "one", label: "One customer" },
                          { value: "batch", label: "Batch of sales" },
                        ]}
                        value={values.batch ? "batch" : "one"}
                        onValueChange={(next) => change({ batch: next === "batch" })}
                      />
                    ) : null}
                    {values.batch ? (
                      <>
                        <div className="grid gap-5 sm:grid-cols-2">
                          <Field id={fieldId("reference")} label="Batch reference" required error={errors.reference} hint="Use each reference once a day.">
                            <Input name="reference" autoComplete="off" maxLength={CASH_IN_LIMITS.CONSOLIDATED_REF_MAX} {...text("reference")} />
                          </Field>
                          <Field id={fieldId("count")} label="Number of sales (optional)" error={errors.count}>
                            <Input name="count" inputMode="numeric" autoComplete="off" maxLength={6} {...text("count")} />
                          </Field>
                        </div>
                        <div className="space-y-2">
                          <label htmlFor={fieldId("confirmed")} className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-[var(--foreground)]">
                            <Checkbox
                              id={fieldId("confirmed")}
                              checked={values.confirmed}
                              aria-invalid={Boolean(errors.confirmed)}
                              onCheckedChange={(next) => change({ confirmed: next === true })}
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
                      <Field id={fieldId("customer")} label="Customer or patient name" required error={errors.customer}>
                        <Input name="customer" autoComplete="off" maxLength={CASH_IN_LIMITS.CUSTOMER_NAME_MAX} {...text("customer")} />
                      </Field>
                    )}
                  </>
                )}

                {options.dates.length > 1 || options.dates[0] !== options.today ? (
                  <Field id={fieldId("date")} label="Day" required error={errors.date}>
                    <DaySelect options={options} value={values.date} disabled={disabled} onChange={(date) => change({ date })} />
                  </Field>
                ) : null}
                {earlier ? (
                  <Field id={fieldId("reason")} label="Why was this missed?" required error={errors.reason} hint="This also changes the opening cash of the days after it.">
                    <Input name="reason" autoComplete="off" maxLength={300} {...text("reason")} />
                  </Field>
                ) : null}

                <Field id={fieldId("remarks")} label="Remarks (optional)" counter>
                  <Textarea name="remarks" rows={2} maxLength={CASH_IN_LIMITS.REMARKS_MAX} {...text("remarks")} />
                </Field>

                {form.message ? (
                  <p role="alert" className="text-sm font-medium break-words text-[var(--destructive)]">
                    {form.message}
                  </p>
                ) : null}
                <FormActions>
                  <Button type="submit" size="lg" className="only:col-span-2 sm:min-w-48">
                    {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                    <span>Save {title}</span>
                  </Button>
                </FormActions>
              </fieldset>
            </form>
          </CardContent>
        </Card>
      ) : (
        <ErrorState title={`No ${title} categories`} description="You have no categories for this yet. Ask the owner to give you one." />
      )}

      <EntryReviewDialog
        title={title}
        review={form.review}
        details={[formatBusinessDate(values.date || options.today), department?.name, form.category?.name, type === "expense" ? values.purpose : values.batch ? values.reference : values.customer].filter((item): item is string => Boolean(item))}
        busy={busy}
        onCancel={form.cancelReview}
        onConfirm={form.confirmReview}
      />
      <ConfirmActionDialog
        open={form.leaving}
        onOpenChange={form.setLeaving}
        title="Leave without saving?"
        description="What you typed will be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        destructive
        onConfirm={form.leave}
      />
    </div>
  );
}

/** Takes the id and error wiring that Field passes down, and puts it on the button. */
function DaySelect({ options, value, disabled, onChange, ...aria }: { options: EntryOptions; value: string; disabled: boolean; onChange: (date: string) => void }) {
  return (
    <Select name="date" value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger {...aria}>
        <SelectValue placeholder="Choose an open day" />
      </SelectTrigger>
      <SelectContent>
        {options.dates.map((date) => (
          <SelectItem key={date} value={date}>
            {formatBusinessDate(date)}
            {date === options.today ? " · Today" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
