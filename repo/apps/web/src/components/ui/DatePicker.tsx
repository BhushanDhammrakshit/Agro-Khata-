"use client";

import { useEffect, useRef, useState } from "react";
import { useFloatingPosition } from "@/lib/use-floating-position";

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  /** Use a smaller footprint for inline filter bars (e.g. date-range filters). */
  size?: "md" | "sm";
  className?: string;
}

type CalendarView = "days" | "months" | "years";

const weekDays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const monthNames = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2024, month, 1)),
);
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function fromIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

function toIso(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isSameDay(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={direction === "left" ? "m12.5 4.5-5 5 5 5" : "m7.5 4.5 5 5-5 5"} />
    </svg>
  );
}

export function DatePicker({
  value,
  onChange,
  required = false,
  size = "md",
  className = "",
}: DatePickerProps) {
  const selectedDate = fromIso(value);
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<CalendarView>("days");
  const [visibleMonth, setVisibleMonth] = useState(() => selectedDate ?? new Date());
  const containerRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const rect = useFloatingPosition(btnRef, isOpen, 320, 340, 344);
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = Array.from(
    { length: 42 },
    (_, index) => new Date(year, month, index - firstDayOffset + 1),
  );
  const yearPageStart = Math.floor(year / 12) * 12;

  useEffect(() => {
    if (!isOpen) return;

    function closeOnOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (calendarRef.current?.contains(target)) return;
      setIsOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        btnRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  function moveCalendar(offset: number) {
    if (view === "years") {
      setVisibleMonth(new Date(year + offset * 12, month, 1));
    } else if (view === "months") {
      setVisibleMonth(new Date(year + offset, month, 1));
    } else {
      setVisibleMonth(new Date(year, month + offset, 1));
    }
  }

  function selectDate(date: Date) {
    onChange(toIso(date));
    setVisibleMonth(date);
    setView("days");
    setIsOpen(false);
    btnRef.current?.focus();
  }

  function clearDate() {
    onChange("");
    setIsOpen(false);
    btnRef.current?.focus();
  }

  function openCalendar() {
    if (!isOpen) {
      setVisibleMonth(selectedDate ?? new Date());
      setView("days");
    }
    setIsOpen((open) => !open);
  }

  const navigationLabel = view === "years"
    ? `${yearPageStart}–${yearPageStart + 11}`
    : view === "months"
      ? String(year)
      : `${monthNames[month]} ${year}`;

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`${selectedDate ? `Selected date: ${dateFormatter.format(selectedDate)}` : "Choose date"}${required ? " (required)" : ""}`}
        onClick={openCalendar}
        className={`flex w-full cursor-pointer items-center justify-between gap-3 border border-[var(--color-border)] bg-[var(--color-paper-light)] text-left text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/20 ${size === "sm" ? "min-h-9 px-2.5 py-1.5 text-sm" : "min-h-10 px-3 py-2 text-sm"} ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0 text-[var(--color-accent)]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v3m8-3v3M4.75 9h14.5M6 5h12a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 6 5Z" />
          </svg>
          <span className={`truncate ${selectedDate ? "font-medium" : "text-slate-400"}`}>
            {selectedDate ? dateFormatter.format(selectedDate) : "Select date"}
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className={`h-4 w-4 shrink-0 text-[var(--color-ink-soft)] transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m5 7.5 5 5 5-5" />
        </svg>
      </button>

      {isOpen && rect && (
        <div
          ref={calendarRef}
          role="dialog"
          aria-label="Choose date"
          aria-modal="false"
          style={{
            position: "fixed",
            top: rect.placement === "bottom" ? rect.top : undefined,
            bottom: rect.placement === "top" ? rect.bottom : undefined,
            left: rect.left,
            width: rect.width,
            maxHeight: rect.maxHeight,
            zIndex: 9999,
          }}
          className="overflow-y-auto border border-[var(--color-border)] bg-[var(--color-paper-light)] text-[var(--color-ink)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--color-border)] px-3 py-3">
            <button
              type="button"
              aria-label={view === "years" ? "Previous 12 years" : view === "months" ? "Previous year" : "Previous month"}
              onClick={() => moveCalendar(-1)}
              className="grid h-9 w-9 cursor-pointer place-items-center text-[var(--color-ink-soft)] transition-colors hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/30"
            >
              <Chevron direction="left" />
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Choose month"
                aria-pressed={view === "months"}
                onClick={() => setView(view === "months" ? "days" : "months")}
                className={`cursor-pointer px-2 py-1 text-sm font-semibold transition-colors hover:bg-[var(--color-paper)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/30 ${view === "months" ? "text-[var(--color-accent-dark)]" : ""}`}
              >
                {view === "days" ? monthNames[month] : "Month"}
              </button>
              <button
                type="button"
                aria-label="Choose year"
                aria-pressed={view === "years"}
                onClick={() => setView(view === "years" ? "days" : "years")}
                className={`cursor-pointer px-2 py-1 text-sm font-semibold transition-colors hover:bg-[var(--color-paper)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/30 ${view === "years" ? "text-[var(--color-accent-dark)]" : ""}`}
              >
                {view === "years" ? "Year" : year}
              </button>
              <span className="sr-only" aria-live="polite">{navigationLabel}</span>
            </div>
            <button
              type="button"
              aria-label={view === "years" ? "Next 12 years" : view === "months" ? "Next year" : "Next month"}
              onClick={() => moveCalendar(1)}
              className="grid h-9 w-9 cursor-pointer place-items-center text-[var(--color-ink-soft)] transition-colors hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/30"
            >
              <Chevron direction="right" />
            </button>
          </div>

          <div className="p-3">
            {view === "days" && (
              <div className="grid grid-cols-7 gap-y-1 text-center">
                {weekDays.map((day) => (
                  <span key={day} className="py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-ink-soft)]">
                    {day}
                  </span>
                ))}
                {days.map((date) => {
                  const isCurrentMonth = date.getMonth() === month;
                  const isSelected = !!selectedDate && isSameDay(date, selectedDate);
                  const isToday = isSameDay(date, new Date());
                  return (
                    <button
                      key={toIso(date)}
                      type="button"
                      aria-label={dateFormatter.format(date)}
                      aria-pressed={isSelected}
                      aria-current={isToday ? "date" : undefined}
                      onClick={() => selectDate(date)}
                      className={`mx-auto grid h-9 w-9 cursor-pointer place-items-center border text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/40 ${
                        isSelected
                          ? "border-[var(--color-accent)] bg-[var(--color-accent)] font-semibold text-white dark:text-[#1E1F2B]"
                          : isToday
                            ? "border-[var(--color-accent)] font-semibold text-[var(--color-accent-dark)] hover:bg-[var(--color-paper)]"
                            : "border-transparent text-[var(--color-ink)] hover:border-[var(--color-border)] hover:bg-[var(--color-paper)]"
                      } ${isCurrentMonth ? "" : "text-[var(--color-muted)] opacity-55"}`}
                    >
                      {date.getDate()}
                    </button>
                  );
                })}
              </div>
            )}

            {view === "months" && (
              <div className="grid grid-cols-3 gap-2 py-2">
                {monthNames.map((name, index) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={month === index}
                    onClick={() => {
                      setVisibleMonth(new Date(year, index, 1));
                      setView("days");
                    }}
                    className={`min-h-11 cursor-pointer border px-2 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/30 ${
                      month === index
                        ? "border-[var(--color-accent)] bg-[var(--color-accent)] font-semibold text-white dark:text-[#1E1F2B]"
                        : "border-transparent text-[var(--color-ink)] hover:border-[var(--color-border)] hover:bg-[var(--color-paper)]"
                    }`}
                  >
                    {name.slice(0, 3)}
                  </button>
                ))}
              </div>
            )}

            {view === "years" && (
              <div className="grid grid-cols-3 gap-2 py-2">
                {Array.from({ length: 12 }, (_, index) => yearPageStart + index).map((optionYear) => (
                  <button
                    key={optionYear}
                    type="button"
                    aria-pressed={year === optionYear}
                    onClick={() => {
                      setVisibleMonth(new Date(optionYear, month, 1));
                      setView("months");
                    }}
                    className={`min-h-11 cursor-pointer border px-2 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]/30 ${
                      year === optionYear
                        ? "border-[var(--color-accent)] bg-[var(--color-accent)] font-semibold text-white dark:text-[#1E1F2B]"
                        : "border-transparent text-[var(--color-ink)] hover:border-[var(--color-border)] hover:bg-[var(--color-paper)]"
                    }`}
                  >
                    {optionYear}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-[var(--color-border)] pt-2">
              {!required && (
                <button
                  type="button"
                  disabled={!value}
                  onClick={clearDate}
                  className="cursor-pointer px-2.5 py-2 text-xs font-semibold text-[var(--color-ink-soft)] transition-colors hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => selectDate(new Date())}
                className="ml-auto cursor-pointer px-2.5 py-2 text-xs font-semibold text-[var(--color-accent-dark)] transition-colors hover:bg-[var(--color-paper)]"
              >
                Today
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
