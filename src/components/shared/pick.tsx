"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface PickProps {
  label: string;
  /** Shown first, and means no filter. */
  all: string;
  value: string;
  options: readonly { id: string; name: string }[];
  onChange: (value: string) => void;
}

/** One filter that starts at everything. */
export function Pick({ label, all, value, options, onChange }: PickProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id}>
            {option.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
