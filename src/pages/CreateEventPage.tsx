import { AlertCircle, ArrowRight, FolderPlus } from 'lucide-react';
import { FormEvent, memo, useMemo, useState } from 'react';
import { EVENT_TYPES, EventInput, EventInputSchema, EventType } from '../shared/types.ts';
import {
  formatINR,
  formatIndianNumber,
  INDIAN_CATERING_FLOOR_INR,
} from '../shared/validators.ts';

interface CreateEventPageProps {
  onSubmitPlan: (input: EventInput) => void;
  onLoadSample: () => void;
  isGenerating: boolean;
  serverError: string | null;
}

interface FieldErrors {
  eventType?: string;
  eventDate?: string;
  totalBudgetInr?: string;
  guestCount?: string;
}

const DEFAULT_EVENT_WINDOWS: Record<EventType, string> = {
  'College Fest': '09:00 – 21:00',
  'Birthday Party': '17:00 – 22:00',
  Wedding: '11:00 – 23:00',
  'Corporate Event': '09:00 – 17:00',
  Workshop: '09:30 – 17:30',
  Conference: '08:30 – 18:00',
  'Custom Event': '10:00 – 18:00',
};

const QUICK_PRESETS: Array<{ label: string; eventType: EventType; budget: string; guests: string }> = [
  { label: 'Corporate · ₹2,50,000', eventType: 'Corporate Event', budget: '250000', guests: '120' },
  { label: 'College Fest · ₹1,50,000', eventType: 'College Fest', budget: '150000', guests: '400' },
  { label: 'Wedding · ₹8,00,000', eventType: 'Wedding', budget: '800000', guests: '300' },
];

function getDefaultEventDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const CreateEventPage = memo(function CreateEventPage({
  onSubmitPlan,
  onLoadSample,
  isGenerating,
  serverError,
}: CreateEventPageProps) {
  const [eventType, setEventType] = useState<EventType>('Corporate Event');
  const [eventDate, setEventDate] = useState<string>(getDefaultEventDate);
  const [budgetRaw, setBudgetRaw] = useState<string>('250000');
  const [guestsRaw, setGuestsRaw] = useState<string>('120');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const parsedBudget = useMemo(() => {
    const cleaned = budgetRaw.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [budgetRaw]);

  const parsedGuests = useMemo(() => {
    const cleaned = guestsRaw.trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && Number.isInteger(num) && num > 0 ? num : null;
  }, [guestsRaw]);

  const liveBaseline = useMemo(() => {
    const contingency10 = parsedBudget ? Math.round(parsedBudget * 0.1) : null;
    const workingPool = parsedBudget && contingency10 !== null ? parsedBudget - contingency10 : null;
    const perGuest = parsedBudget && parsedGuests ? Math.round(parsedBudget / parsedGuests) : null;
    const cateringFloor = INDIAN_CATERING_FLOOR_INR[eventType] ?? 350;
    const minCateringTotal = parsedGuests ? cateringFloor * parsedGuests : null;
    return {
      perGuest,
      contingency10,
      workingPool,
      cateringFloor,
      minCateringTotal,
      defaultWindow: DEFAULT_EVENT_WINDOWS[eventType],
    };
  }, [parsedBudget, parsedGuests, eventType]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    const cleanedBudget = budgetRaw.replace(/,/g, '').trim();
    const cleanedGuests = guestsRaw.trim();

    const candidate = {
      eventType,
      eventDate: eventDate.trim(),
      totalBudgetInr: cleanedBudget ? Number(cleanedBudget) : Number.NaN,
      guestCount: cleanedGuests ? Number(cleanedGuests) : Number.NaN,
    };

    const result = EventInputSchema.safeParse(candidate);
    if (!result.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    onSubmitPlan(result.data);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          New Event
        </h1>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Event presets">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isGenerating}
              onClick={() => {
                setEventType(preset.eventType);
                setBudgetRaw(preset.budget);
                setGuestsRaw(preset.guests);
                setFieldErrors({});
              }}
              className="px-2.5 py-1 text-[11px] font-medium font-mono tabular-nums text-slate-600 dark:text-slate-300 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Centered High-Craft 4-Input Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg p-5 space-y-4"
        >
          {/* 1. Event Type */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <label
                htmlFor="event-type-input"
                className="text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                Event Type
              </label>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Select event category
              </span>
            </div>
            <select
              id="event-type-input"
              name="eventType"
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value as EventType);
                setFieldErrors((prev) => ({ ...prev, eventType: undefined }));
              }}
              disabled={isGenerating}
              aria-invalid={Boolean(fieldErrors.eventType)}
              aria-describedby={fieldErrors.eventType ? 'event-type-error' : undefined}
              className={`w-full h-9 px-3 text-sm bg-white dark:bg-[#0B0F17] border rounded-md text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.eventType
                  ? 'border-rose-500'
                  : 'border-[#E5E7EB] dark:border-[#334155] hover:border-slate-300 dark:hover:border-slate-500 focus:border-[#2563EB]'
              }`}
            >
              {EVENT_TYPES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            {fieldErrors.eventType && (
              <p id="event-type-error" className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                {fieldErrors.eventType}
              </p>
            )}
          </div>

          {/* 2. Event Date */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <label
                htmlFor="event-date-input"
                className="text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                Event Date
              </label>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Target event date
              </span>
            </div>
            <input
              id="event-date-input"
              name="eventDate"
              type="date"
              required
              value={eventDate}
              onChange={(e) => {
                setEventDate(e.target.value);
                setFieldErrors((prev) => ({ ...prev, eventDate: undefined }));
              }}
              disabled={isGenerating}
              aria-invalid={Boolean(fieldErrors.eventDate)}
              aria-describedby={fieldErrors.eventDate ? 'event-date-error' : undefined}
              className={`w-full h-9 px-3 text-sm font-mono tabular-nums bg-white dark:bg-[#0B0F17] border rounded-md text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.eventDate
                  ? 'border-rose-500'
                  : 'border-[#E5E7EB] dark:border-[#334155] hover:border-slate-300 dark:hover:border-slate-500 focus:border-[#2563EB]'
              }`}
            />
            {fieldErrors.eventDate && (
              <p id="event-date-error" className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                {fieldErrors.eventDate}
              </p>
            )}
          </div>

          {/* 3. Total Budget (INR) */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <label
                htmlFor="total-budget-input"
                className="text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                Total Budget (INR)
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {parsedBudget ? formatINR(parsedBudget) : 'Hard cap in INR'}
              </span>
            </div>
            <div className="relative">
              <span
                className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm font-mono text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              >
                ₹
              </span>
              <input
                id="total-budget-input"
                name="totalBudgetInr"
                type="number"
                inputMode="numeric"
                min={1}
                step={1000}
                required
                placeholder="250000"
                value={budgetRaw}
                onChange={(e) => {
                  setBudgetRaw(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, totalBudgetInr: undefined }));
                }}
                disabled={isGenerating}
                aria-invalid={Boolean(fieldErrors.totalBudgetInr)}
                aria-describedby={fieldErrors.totalBudgetInr ? 'budget-error' : undefined}
                className={`w-full h-9 pl-7 pr-3 text-sm font-mono tabular-nums bg-white dark:bg-[#0B0F17] border rounded-md text-slate-900 dark:text-slate-100 transition-colors ${
                  fieldErrors.totalBudgetInr
                    ? 'border-rose-500'
                    : 'border-[#E5E7EB] dark:border-[#334155] hover:border-slate-300 dark:hover:border-slate-500 focus:border-[#2563EB]'
                }`}
              />
            </div>
            {fieldErrors.totalBudgetInr && (
              <p id="budget-error" className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                {fieldErrors.totalBudgetInr}
              </p>
            )}
          </div>

          {/* 4. Number of Guests */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <label
                htmlFor="guest-count-input"
                className="text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                Number of Guests
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {parsedGuests ? `${formatIndianNumber(parsedGuests)} guests` : 'Expected headcount'}
              </span>
            </div>
            <input
              id="guest-count-input"
              name="guestCount"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              placeholder="150"
              value={guestsRaw}
              onChange={(e) => {
                setGuestsRaw(e.target.value);
                setFieldErrors((prev) => ({ ...prev, guestCount: undefined }));
              }}
              disabled={isGenerating}
              aria-invalid={Boolean(fieldErrors.guestCount)}
              aria-describedby={fieldErrors.guestCount ? 'guests-error' : undefined}
              className={`w-full h-9 px-3 text-sm font-mono tabular-nums bg-white dark:bg-[#0B0F17] border rounded-md text-slate-900 dark:text-slate-100 transition-colors ${
                fieldErrors.guestCount
                  ? 'border-rose-500'
                  : 'border-[#E5E7EB] dark:border-[#334155] hover:border-slate-300 dark:hover:border-slate-500 focus:border-[#2563EB]'
              }`}
            />
            {fieldErrors.guestCount && (
              <p id="guests-error" className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                {fieldErrors.guestCount}
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#1F2937] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={onLoadSample}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#3B82F6] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Load Sample Plan</span>
            </button>

            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
            >
              <span>{isGenerating ? 'Orchestrating...' : 'Generate Event Plan'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </form>

        {/* Compact Live Baseline Panel */}
        <aside
          aria-label="Live Baseline Calculations"
          className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E5E7EB] dark:border-[#1F2937] rounded-lg overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#E5E7EB] dark:border-[#1F2937] bg-[#F9FAFB] dark:bg-[#0F172A] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 tracking-wide">
              Live Baseline
            </h2>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Real-time</span>
          </div>

          <dl className="divide-y divide-[#E5E7EB] dark:divide-[#1F2937] text-xs">
            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Per-Guest Allocation</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {liveBaseline.perGuest !== null ? formatINR(liveBaseline.perGuest) : '—'}
              </dd>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">10% Contingency Reserve</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {liveBaseline.contingency10 !== null ? formatINR(liveBaseline.contingency10) : '—'}
              </dd>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Operational Pool (90%)</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                {liveBaseline.workingPool !== null ? formatINR(liveBaseline.workingPool) : '—'}
              </dd>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">
                Catering Floor ({formatINR(liveBaseline.cateringFloor)}/guest)
              </dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                {liveBaseline.minCateringTotal !== null ? formatINR(liveBaseline.minCateringTotal) : '—'}
              </dd>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Default Event Window</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                {liveBaseline.defaultWindow}
              </dd>
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Budget Cap</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                {parsedBudget ? formatINR(parsedBudget) : '—'}
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
});
