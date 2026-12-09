import {
  BudgetValidationResult,
  DomainBenchmarkReport,
  EventInput,
  EventType,
  ProgrammaticValidationResult,
  ScheduleItem,
  ScheduleOverlap,
  ScheduleValidationResult,
  TIME_24H_REGEX,
  WorkhorseOutput,
} from './types.ts';

const inrCurrencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const indianNumberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

export const INDIAN_CATERING_FLOOR_INR: Record<EventType, number> = {
  'College Fest': 250,
  Workshop: 250,
  'Birthday Party': 450,
  Conference: 550,
  'Corporate Event': 650,
  Wedding: 650,
  'Custom Event': 350,
};

export const MANDATORY_CONTINGENCY_MIN_PERCENT = 10;
export const MANDATORY_STAGE_BUFFER_MINUTES = 15;

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return inrCurrencyFormatter.format(Math.round(amount));
}

export function formatIndianNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return indianNumberFormatter.format(Math.round(value));
}

export function parseTimeToMinutes(timeStr: string): number | null {
  if (!TIME_24H_REGEX.test(timeStr)) return null;
  const [hoursStr, minutesStr] = timeStr.split(':');
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatDurationLabel(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function validateBudget(
  draft: WorkhorseOutput,
  maxBudgetInr: number
): BudgetValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Number.isFinite(maxBudgetInr) || maxBudgetInr <= 0) {
    errors.push('Maximum budget must be a positive INR amount.');
  }

  const safeMax = Number.isFinite(maxBudgetInr) ? Math.round(maxBudgetInr) : 0;

  if (!draft.budget_breakdown || draft.budget_breakdown.length === 0) {
    errors.push('Budget breakdown must include at least one operational category.');
  }

  let categorySum = 0;

  for (const item of draft.budget_breakdown) {
    if (!Number.isFinite(item.allocated_inr)) {
      errors.push(`Category "${item.category}" has a non-numeric allocation.`);
      continue;
    }
    if (item.allocated_inr < 0) {
      errors.push(
        `Category "${item.category}" has a negative allocation (${formatINR(item.allocated_inr)}).`
      );
    }
    const rounded = Math.round(item.allocated_inr);
    if (Math.abs(item.allocated_inr - rounded) > 0.01) {
      warnings.push(
        `Category "${item.category}" contained fractional rupees and was evaluated using whole-rupee rounding.`
      );
    }
    if (
      item.category.toLowerCase().includes('contingency') &&
      draft.contingency.amount_inr > 0
    ) {
      errors.push(
        `Category "${item.category}" duplicates the dedicated contingency reserve. Remove contingency from operational categories to avoid double-counting.`
      );
    }
    categorySum += rounded;
  }

  const rawContingency = draft.contingency?.amount_inr ?? 0;
  if (!Number.isFinite(rawContingency) || rawContingency < 0) {
    errors.push('Contingency reserve cannot be negative.');
  } else if (rawContingency === 0) {
    errors.push(
      'Contingency reserve must be greater than ₹0 and included in the overall budget allocation.'
    );
  }

  const contingencyInr = Number.isFinite(rawContingency)
    ? Math.round(rawContingency)
    : 0;
  const calculatedAllocated = categorySum + contingencyInr;
  const calculatedRemaining = safeMax - calculatedAllocated;
  const reportedAllocated = Number.isFinite(draft.total_allocated)
    ? Math.round(draft.total_allocated)
    : 0;
  const reportedRemaining = Number.isFinite(draft.remaining_budget)
    ? Math.round(draft.remaining_budget)
    : 0;

  if (reportedAllocated < 0) {
    errors.push(`Reported total allocated budget cannot be negative (${formatINR(reportedAllocated)}).`);
  }

  if (reportedRemaining < 0) {
    errors.push(`Reported remaining budget cannot be negative (${formatINR(reportedRemaining)}).`);
  }

  const exceedsBudget = calculatedAllocated > safeMax;
  if (exceedsBudget) {
    const overage = calculatedAllocated - safeMax;
    errors.push(
      `Allocated budget (${formatINR(calculatedAllocated)}) exceeds maximum budget (${formatINR(safeMax)}) by ${formatINR(overage)}.`
    );
  }

  if (Math.abs(reportedAllocated - calculatedAllocated) > 1) {
    errors.push(
      `Budget arithmetic mismatch: categories (${formatINR(categorySum)}) + contingency (${formatINR(contingencyInr)}) = ${formatINR(calculatedAllocated)}, but Workhorse reported total_allocated as ${formatINR(reportedAllocated)}.`
    );
  }

  if (Math.abs(reportedRemaining - calculatedRemaining) > 1) {
    errors.push(
      `Remaining budget mismatch: ${formatINR(safeMax)} - ${formatINR(calculatedAllocated)} = ${formatINR(calculatedRemaining)}, but Workhorse reported remaining_budget as ${formatINR(reportedRemaining)}.`
    );
  }

  const utilizationPercent =
    safeMax > 0 ? Number(((calculatedAllocated / safeMax) * 100).toFixed(1)) : 0;

  if (safeMax > 0 && contingencyInr > 0) {
    const contingencyRatio = (contingencyInr / safeMax) * 100;
    if (contingencyRatio < MANDATORY_CONTINGENCY_MIN_PERCENT - 0.1) {
      const target = Math.round(safeMax * (MANDATORY_CONTINGENCY_MIN_PERCENT / 100));
      const shortfall = Math.max(0, target - contingencyInr);
      warnings.push(
        `Contingency reserve is ${contingencyRatio.toFixed(1)}% (${formatINR(contingencyInr)}), which is ${formatINR(shortfall)} below the mandatory 10% floor (${formatINR(target)}).`
      );
    } else if (contingencyRatio > 25) {
      warnings.push(
        `Contingency reserve is unusually high at ${contingencyRatio.toFixed(1)}% of total budget.`
      );
    }
  }

  return {
    is_valid: errors.length === 0,
    max_budget_inr: safeMax,
    category_sum_inr: categorySum,
    contingency_inr: contingencyInr,
    calculated_allocated_inr: calculatedAllocated,
    calculated_remaining_inr: calculatedRemaining,
    reported_allocated_inr: reportedAllocated,
    reported_remaining_inr: reportedRemaining,
    utilization_percent: utilizationPercent,
    exceeds_budget: exceedsBudget,
    errors,
    warnings,
  };
}

export function validateSchedule(
  draft: WorkhorseOutput,
  expectedEventDate: string
): ScheduleValidationResult {
  const overlaps: ScheduleOverlap[] = [];
  const duration_errors: string[] = [];
  const date_errors: string[] = [];
  const deadline_warnings: string[] = [];
  const errors: string[] = [];

  if (!draft.schedule || draft.schedule.length === 0) {
    errors.push('Event schedule must include at least one scheduled activity.');
  }

  interface ParsedItem {
    item: ScheduleItem;
    startMin: number;
    endMin: number;
  }

  const parsedItems: ParsedItem[] = [];
  let totalDurationMinutes = 0;

  for (const item of draft.schedule) {
    if (item.event_date !== expectedEventDate) {
      const msg = `Activity "${item.activity_name}" is scheduled for ${item.event_date}, which does not match the event date ${expectedEventDate}.`;
      date_errors.push(msg);
      errors.push(msg);
    }

    const startMin = parseTimeToMinutes(item.start_time);
    const endMin = parseTimeToMinutes(item.end_time);

    if (startMin === null || endMin === null) {
      const msg = `Activity "${item.activity_name}" has an invalid time format (${item.start_time}–${item.end_time}).`;
      duration_errors.push(msg);
      errors.push(msg);
      continue;
    }

    if (endMin <= startMin) {
      const msg = `Activity "${item.activity_name}" ends at ${item.end_time}, which is not after its start time ${item.start_time}.`;
      duration_errors.push(msg);
      errors.push(msg);
      continue;
    }

    const actualDuration = endMin - startMin;
    if (actualDuration < 5) {
      const msg = `Activity "${item.activity_name}" has an unrealistically short duration (${actualDuration} minutes).`;
      duration_errors.push(msg);
      errors.push(msg);
    } else if (actualDuration > 720) {
      const msg = `Activity "${item.activity_name}" has an unrealistically long single-block duration (${actualDuration} minutes).`;
      duration_errors.push(msg);
      errors.push(msg);
    }

    if (Math.abs(item.duration_minutes - actualDuration) > 1) {
      const msg = `Activity "${item.activity_name}" reports duration ${item.duration_minutes}m, but ${item.start_time}–${item.end_time} spans ${actualDuration}m.`;
      duration_errors.push(msg);
      errors.push(msg);
    }

    totalDurationMinutes += actualDuration;
    parsedItems.push({ item, startMin, endMin });
  }

  const sorted = [...parsedItems].sort((a, b) =>
    a.startMin !== b.startMin ? a.startMin - b.startMin : a.endMin - b.endMin
  );

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (curr.startMin < prev.endMin) {
      const overlapMinutes = prev.endMin - curr.startMin;
      const overlap: ScheduleOverlap = {
        first_activity: prev.item.activity_name,
        first_window: `${prev.item.start_time}–${prev.item.end_time}`,
        second_activity: curr.item.activity_name,
        second_window: `${curr.item.start_time}–${curr.item.end_time}`,
        overlap_minutes: overlapMinutes,
      };
      overlaps.push(overlap);
      errors.push(
        `Schedule conflict: "${prev.item.activity_name}" (${overlap.first_window}) overlaps with "${curr.item.activity_name}" (${overlap.second_window}) by ${overlapMinutes} minutes.`
      );
    }
  }

  for (const task of draft.checklist) {
    if (task.phase === 'pre_event' && task.deadline_date > expectedEventDate) {
      deadline_warnings.push(
        `Pre-event task "${task.task}" has deadline ${task.deadline_date} after event date ${expectedEventDate}.`
      );
    } else if (task.phase === 'event_day' && task.deadline_date !== expectedEventDate) {
      deadline_warnings.push(
        `Event-day task "${task.task}" has deadline ${task.deadline_date} instead of ${expectedEventDate}.`
      );
    } else if (task.phase === 'post_event' && task.deadline_date < expectedEventDate) {
      deadline_warnings.push(
        `Post-event task "${task.task}" has deadline ${task.deadline_date} before event date ${expectedEventDate}.`
      );
    }
  }

  return {
    is_valid: errors.length === 0,
    total_items: draft.schedule.length,
    total_duration_minutes: totalDurationMinutes,
    overlaps,
    duration_errors,
    date_errors,
    deadline_warnings,
    errors,
  };
}

function isStageSessionActivity(activityName: string): boolean {
  const lower = activityName.toLowerCase();
  const stageKeywords = [
    'keynote',
    'panel',
    'performance',
    'concert',
    'session',
    'talk',
    'ceremony',
    'sangeet',
    'dj',
    'band',
    'awards',
    'competition',
    'demo',
    'workshop',
    'track',
    'speech',
  ];
  const bufferKeywords = [
    'buffer',
    'transition',
    'sound check',
    'sound-check',
    'soundcheck',
    'changeover',
    'break',
    'lunch',
    'dinner',
    'tea',
    'coffee',
    'networking',
    'setup',
    'teardown',
    'registration',
  ];

  if (bufferKeywords.some((kw) => lower.includes(kw))) return false;
  return stageKeywords.some((kw) => lower.includes(kw));
}

export function evaluateIndianEventBenchmarks(
  draft: WorkhorseOutput,
  input: EventInput
): DomainBenchmarkReport {
  const findings: string[] = [];

  const cateringFloor = INDIAN_CATERING_FLOOR_INR[input.eventType] ?? 350;
  const cateringKeywords = ['catering', 'food', 'beverage', 'f&b', 'hospitality', 'refreshment', 'meal', 'banquet'];

  const detectedCateringInr = draft.budget_breakdown
    .filter((item) => cateringKeywords.some((kw) => item.category.toLowerCase().includes(kw)))
    .reduce((sum, item) => sum + Math.round(item.allocated_inr), 0);

  const actualCateringPerGuest =
    input.guestCount > 0 ? Math.round(detectedCateringInr / input.guestCount) : 0;
  const minRequiredCateringTotal = cateringFloor * input.guestCount;
  const cateringShortfallInr = Math.max(0, minRequiredCateringTotal - detectedCateringInr);

  if (cateringShortfallInr > 0) {
    findings.push(
      `Indian catering floor breach: ${input.eventType} requires at least ${formatINR(cateringFloor)}/guest (${formatINR(minRequiredCateringTotal)} for ${input.guestCount} guests), but Food & Beverage allocation is ${formatINR(detectedCateringInr)} (${formatINR(actualCateringPerGuest)}/guest) — shortfall of ${formatINR(cateringShortfallInr)}.`
    );
  }

  const contingencyTargetInr = Math.round(
    input.totalBudgetInr * (MANDATORY_CONTINGENCY_MIN_PERCENT / 100)
  );
  const actualContingency = Math.round(draft.contingency.amount_inr);
  const contingencyPercent =
    input.totalBudgetInr > 0
      ? Number(((actualContingency / input.totalBudgetInr) * 100).toFixed(1))
      : 0;
  const contingencyShortfallInr = Math.max(0, contingencyTargetInr - actualContingency);

  if (contingencyShortfallInr > 0) {
    findings.push(
      `Contingency reserve below mandatory 10% floor: allocated ${formatINR(actualContingency)} (${contingencyPercent}%), shortfall of ${formatINR(contingencyShortfallInr)} vs required ${formatINR(contingencyTargetInr)}.`
    );
  }

  const parsedSchedule = draft.schedule
    .map((item) => ({
      item,
      startMin: parseTimeToMinutes(item.start_time),
      endMin: parseTimeToMinutes(item.end_time),
    }))
    .filter((entry): entry is { item: ScheduleItem; startMin: number; endMin: number } =>
      entry.startMin !== null && entry.endMin !== null
    )
    .sort((a, b) => a.startMin - b.startMin);

  const missingStageBuffers: string[] = [];
  for (let i = 1; i < parsedSchedule.length; i++) {
    const prev = parsedSchedule[i - 1];
    const curr = parsedSchedule[i];
    if (
      isStageSessionActivity(prev.item.activity_name) &&
      isStageSessionActivity(curr.item.activity_name)
    ) {
      const gap = curr.startMin - prev.endMin;
      if (gap < MANDATORY_STAGE_BUFFER_MINUTES) {
        const msg = `Back-to-back stage sessions "${prev.item.activity_name}" (${prev.item.end_time}) and "${curr.item.activity_name}" (${curr.item.start_time}) have only ${Math.max(0, gap)}m gap (minimum ${MANDATORY_STAGE_BUFFER_MINUTES}m transition/sound-check buffer required).`;
        missingStageBuffers.push(msg);
        findings.push(msg);
      }
    }
  }

  const hasSetupWindow = draft.schedule.some((item) =>
    /setup|load-in|sound\s*check|soundcheck|prep|venue\s*handover/i.test(
      `${item.activity_name} ${item.description}`
    )
  );
  const hasTeardownWindow = draft.schedule.some((item) =>
    /teardown|wrap|pack|strike|debrief|closing|load-out|dismantle/i.test(
      `${item.activity_name} ${item.description}`
    )
  );

  if (!hasSetupWindow) {
    findings.push('Schedule is missing a dedicated pre-arrival venue setup & AV sound-check window.');
  }
  if (!hasTeardownWindow) {
    findings.push('Schedule is missing a dedicated post-event wrap-up / venue teardown window.');
  }

  return {
    catering_floor_per_guest_inr: cateringFloor,
    detected_catering_inr: detectedCateringInr,
    actual_catering_per_guest_inr: actualCateringPerGuest,
    catering_shortfall_inr: cateringShortfallInr,
    contingency_target_inr: contingencyTargetInr,
    contingency_percent: contingencyPercent,
    contingency_shortfall_inr: contingencyShortfallInr,
    missing_stage_buffers: missingStageBuffers,
    has_setup_window: hasSetupWindow,
    has_teardown_window: hasTeardownWindow,
    findings,
  };
}

export function validatePlanProgrammatically(
  draft: WorkhorseOutput,
  input: EventInput
): ProgrammaticValidationResult {
  const budget_check = validateBudget(draft, input.totalBudgetInr);
  const schedule_check = validateSchedule(draft, input.eventDate);
  const domain_benchmarks = evaluateIndianEventBenchmarks(draft, input);

  const critical_errors = [...budget_check.errors, ...schedule_check.errors];
  const warnings = [...budget_check.warnings, ...schedule_check.deadline_warnings];

  return {
    is_valid: budget_check.is_valid && schedule_check.is_valid,
    validated_at: new Date().toISOString(),
    budget_check,
    schedule_check,
    domain_benchmarks,
    critical_errors,
    warnings,
  };
}

export function shiftScheduleByStartTime(
  schedule: ScheduleItem[],
  originalWindowStart: string,
  newWindowStart: string
): { items: ScheduleItem[]; overflowedDay: boolean } {
  const origStart = parseTimeToMinutes(originalWindowStart);
  const nextStart = parseTimeToMinutes(newWindowStart);
  if (origStart === null || nextStart === null) {
    return { items: schedule, overflowedDay: false };
  }

  const delta = nextStart - origStart;
  let overflowedDay = false;

  const items = schedule.map((item) => {
    const startMin = parseTimeToMinutes(item.start_time);
    const endMin = parseTimeToMinutes(item.end_time);
    if (startMin === null || endMin === null) return item;

    const shiftedStart = startMin + delta;
    const shiftedEnd = endMin + delta;

    if (shiftedStart < 0 || shiftedEnd > 23 * 60 + 59) {
      overflowedDay = true;
    }

    const safeStart = Math.max(0, Math.min(23 * 60 + 54, shiftedStart));
    const safeEnd = Math.max(safeStart + 5, Math.min(23 * 60 + 59, shiftedEnd));

    return {
      ...item,
      start_time: formatMinutesToTime(safeStart),
      end_time: formatMinutesToTime(safeEnd),
      duration_minutes: safeEnd - safeStart,
    };
  });

  return { items, overflowedDay };
}

export interface DraftComparisonSummary {
  budgetAllocatedDeltaInr: number;
  contingencyDeltaInr: number;
  scheduleItemDelta: number;
  checklistItemDelta: number;
  categoryDiffs: Array<{
    category: string;
    draft1Inr: number;
    finalInr: number;
    deltaInr: number;
  }>;
  addedChecklistTasks: string[];
  changedScheduleActivities: Array<{
    activity_name: string;
    draft1Window: string;
    finalWindow: string;
  }>;
}

export function compareDrafts(
  draft1: WorkhorseOutput,
  finalDraft: WorkhorseOutput
): DraftComparisonSummary {
  const d1Total =
    draft1.budget_breakdown.reduce((acc, c) => acc + Math.round(c.allocated_inr), 0) +
    Math.round(draft1.contingency.amount_inr);
  const fTotal =
    finalDraft.budget_breakdown.reduce((acc, c) => acc + Math.round(c.allocated_inr), 0) +
    Math.round(finalDraft.contingency.amount_inr);

  const categoryMap = new Map<string, { draft1Inr: number; finalInr: number }>();
  for (const item of draft1.budget_breakdown) {
    categoryMap.set(item.category, {
      draft1Inr: Math.round(item.allocated_inr),
      finalInr: 0,
    });
  }
  for (const item of finalDraft.budget_breakdown) {
    const existing = categoryMap.get(item.category);
    if (existing) {
      existing.finalInr = Math.round(item.allocated_inr);
    } else {
      categoryMap.set(item.category, {
        draft1Inr: 0,
        finalInr: Math.round(item.allocated_inr),
      });
    }
  }

  const categoryDiffs = Array.from(categoryMap.entries()).map(([category, vals]) => ({
    category,
    draft1Inr: vals.draft1Inr,
    finalInr: vals.finalInr,
    deltaInr: vals.finalInr - vals.draft1Inr,
  }));

  const d1Tasks = new Set(draft1.checklist.map((c) => c.task.trim().toLowerCase()));
  const addedChecklistTasks = finalDraft.checklist
    .filter((c) => !d1Tasks.has(c.task.trim().toLowerCase()))
    .map((c) => c.task);

  const d1ScheduleByName = new Map(
    draft1.schedule.map((s) => [s.activity_name.trim().toLowerCase(), s])
  );
  const changedScheduleActivities: DraftComparisonSummary['changedScheduleActivities'] = [];
  for (const item of finalDraft.schedule) {
    const prev = d1ScheduleByName.get(item.activity_name.trim().toLowerCase());
    const finalWindow = `${item.start_time}–${item.end_time}`;
    if (!prev) {
      changedScheduleActivities.push({
        activity_name: item.activity_name,
        draft1Window: 'Added in revision',
        finalWindow,
      });
    } else {
      const draft1Window = `${prev.start_time}–${prev.end_time}`;
      if (draft1Window !== finalWindow) {
        changedScheduleActivities.push({
          activity_name: item.activity_name,
          draft1Window,
          finalWindow,
        });
      }
    }
  }

  return {
    budgetAllocatedDeltaInr: fTotal - d1Total,
    contingencyDeltaInr:
      Math.round(finalDraft.contingency.amount_inr) -
      Math.round(draft1.contingency.amount_inr),
    scheduleItemDelta: finalDraft.schedule.length - draft1.schedule.length,
    checklistItemDelta: finalDraft.checklist.length - draft1.checklist.length,
    categoryDiffs,
    addedChecklistTasks,
    changedScheduleActivities,
  };
}
