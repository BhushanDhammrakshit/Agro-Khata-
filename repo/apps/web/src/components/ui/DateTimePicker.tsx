"use client";

import { DatePicker } from "@/components/ui/DatePicker";
import { inputClass } from "@/components/ui/styles";

interface DateTimePickerProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}

export function DateTimePicker({ value, onChange, required = false }: DateTimePickerProps) {
  const [date = "", time = ""] = value.split("T");

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
      <DatePicker
        value={date}
        required={required}
        onChange={(selectedDate) => onChange(`${selectedDate}T${time || "09:00"}`)}
      />
      <input
        type="time"
        required={required}
        disabled={!date}
        aria-label="Time"
        value={time}
        onChange={(event) => onChange(date ? `${date}T${event.target.value}` : "")}
        className={inputClass}
      />
    </div>
  );
}
