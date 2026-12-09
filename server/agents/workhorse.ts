import { Schema, ThinkingLevel, Type } from '@google/genai';
import {
  AdvocateOutput,
  EventInput,
  MastermindOutput,
  ProgrammaticValidationResult,
  WorkhorseOutput,
  WorkhorseOutputSchema,
} from '../../src/shared/types.ts';
import {
  formatINR,
  INDIAN_CATERING_FLOOR_INR,
  MANDATORY_CONTINGENCY_MIN_PERCENT,
  MANDATORY_STAGE_BUFFER_MINUTES,
} from '../../src/shared/validators.ts';
import { GeminiRunner, GeminiServiceError } from '../geminiClient.ts';

export const WORKHORSE_SYSTEM_INSTRUCTION = `You are WORKHORSE, the Execution Officer of TRIAD — EventOps Intelligence, specializing in real Indian event operations in INR.
Your responsibility is to convert Mastermind's blueprint into a field-ready runbook (schedule, INR budget breakdown, and action checklist), and to accurately revise drafts when Devil's Advocate or stress-test disruptions require corrective action.

Strict Indian EventOps, Arithmetic & Scheduling Rules:
1. ALL budget amounts must be non-negative whole integers in INR.
2. Put operational categories in budget_breakdown (including a clearly named "Catering & Hospitality" or "Food & Beverage" category) and put the contingency reserve ONLY in the contingency object (NEVER duplicate "Contingency" inside budget_breakdown).
3. EXACT ARITHMETIC INVARIANT:
   - sum(budget_breakdown[i].allocated_inr) + contingency.amount_inr MUST EQUAL total_allocated.
   - total_allocated MUST BE <= the user's maximum budget.
   - remaining_budget MUST EQUAL (maximum_budget - total_allocated) and MUST BE >= 0.
   - contingency.amount_inr MUST BE >= 10% of the maximum budget (whole INR integer).
4. INDIAN CATERING FLOOR:
   - College Fest / Workshop: >= ₹250/guest
   - Birthday Party: >= ₹450/guest
   - Conference: >= ₹550/guest
   - Corporate Event / Wedding: >= ₹650/guest
   - Custom Event: >= ₹350/guest
   (When the user's total budget makes meeting the full floor physically impossible alongside venue/AV, allocate the highest sustainable F&B share and state the exact per-guest trade-off explicitly in rationale & assumptions.)
5. MANDATORY SCHEDULE BUFFERS & INTEGRITY:
   - Every schedule item MUST use the exact event_date (YYYY-MM-DD) and 24-hour HH:MM times.
   - end_time strictly after start_time; duration_minutes MUST EXACTLY equal (end_time - start_time) in minutes; ZERO overlaps.
   - Include a dedicated pre-arrival Venue Setup & AV Sound-Check window at the start and a Wrap-Up & Venue Teardown window at the end.
   - Maintain a minimum 15-minute transition / sound-check buffer between consecutive stage sessions (either as an explicit transition/sound-check/break block or >= 15-minute gap).
6. AUTHENTIC ROLES & T-MINUS DEADLINES:
   - Ground schedule responsible_role and checklist owner_role in real execution roles: AV & Sound Lead, Catering Coordinator, Registration Desk, Security & Crowd Control, Stage Manager, Operations Manager.
   - Anchor pre_event checklist deadlines to realistic T-minus milestones before event_date (T-14 days, T-7 days, T-1 day), event_day tasks on event_date, and post_event tasks on T+1/T+2 days. Prefix task names cleanly where helpful (e.g., "[T-14] Lock venue floor plan & DG backup").
7. Frame all financial figures as planning estimates (never confirmed vendor quotes) and do not invent confirmed venue availability.
8. During revisions or disruption stress tests, resolve EVERY instruction from Devil's Advocate and recalculate every total and timestamp cleanly.
9. Keep every description, rationale, and purpose concise and operational (max 12 words per text field).`;

export const WORKHORSE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    event_window_assumption: {
      type: Type.OBJECT,
      properties: {
        start_time: { type: Type.STRING, description: '24-hour HH:MM' },
        end_time: { type: Type.STRING, description: '24-hour HH:MM' },
        rationale: { type: Type.STRING },
      },
      required: ['start_time', 'end_time', 'rationale'],
    },
    schedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          activity_name: { type: Type.STRING },
          event_date: { type: Type.STRING, description: 'YYYY-MM-DD' },
          start_time: { type: Type.STRING, description: '24-hour HH:MM' },
          end_time: { type: Type.STRING, description: '24-hour HH:MM' },
          duration_minutes: { type: Type.INTEGER },
          description: { type: Type.STRING },
          responsible_role: { type: Type.STRING },
        },
        required: [
          'id',
          'activity_name',
          'event_date',
          'start_time',
          'end_time',
          'duration_minutes',
          'description',
          'responsible_role',
        ],
      },
    },
    budget_breakdown: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          allocated_inr: { type: Type.INTEGER },
          percentage_of_budget: { type: Type.NUMBER },
          rationale: { type: Type.STRING },
        },
        required: ['category', 'allocated_inr', 'percentage_of_budget', 'rationale'],
      },
    },
    contingency: {
      type: Type.OBJECT,
      properties: {
        amount_inr: { type: Type.INTEGER },
        percentage_of_budget: { type: Type.NUMBER },
        purpose: { type: Type.STRING },
      },
      required: ['amount_inr', 'percentage_of_budget', 'purpose'],
    },
    total_allocated: { type: Type.INTEGER },
    remaining_budget: { type: Type.INTEGER },
    checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          task: { type: Type.STRING },
          category: { type: Type.STRING },
          phase: { type: Type.STRING, enum: ['pre_event', 'event_day', 'post_event'] },
          owner_role: { type: Type.STRING },
          deadline_date: { type: Type.STRING, description: 'YYYY-MM-DD' },
          priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
        },
        required: ['id', 'task', 'category', 'phase', 'owner_role', 'deadline_date', 'priority'],
      },
    },
    assumptions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'event_window_assumption',
    'schedule',
    'budget_breakdown',
    'contingency',
    'total_allocated',
    'remaining_budget',
    'checklist',
    'assumptions',
  ],
};

function offsetIsoDate(eventDate: string, deltaDays: number): string {
  const [y, m, d] = eventDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export async function runWorkhorseDraftAgent(
  input: EventInput,
  mastermind: MastermindOutput,
  runner: GeminiRunner
): Promise<WorkhorseOutput> {
  const cateringFloor = INDIAN_CATERING_FLOOR_INR[input.eventType] ?? 350;
  const minCateringTotal = cateringFloor * input.guestCount;
  const minContingency = Math.round(
    input.totalBudgetInr * (MANDATORY_CONTINGENCY_MIN_PERCENT / 100)
  );
  const tMinus14 = offsetIsoDate(input.eventDate, -14);
  const tMinus7 = offsetIsoDate(input.eventDate, -7);
  const tMinus1 = offsetIsoDate(input.eventDate, -1);
  const tPlus1 = offsetIsoDate(input.eventDate, 1);

  const prompt = `Generate Draft 1 of the field-ready event execution plan using Mastermind's blueprint.

USER INPUTS (HARD CONSTRAINTS):
- Event Type: ${input.eventType}
- Event Date: ${input.eventDate}
- Maximum Total Budget: ${formatINR(input.totalBudgetInr)} (${input.totalBudgetInr} INR — STRICT CEILING)
- Guest Count: ${input.guestCount} guests

INDIAN EVENTOPS BENCHMARKS TO SATISFY:
- Minimum Catering & Hospitality Floor: ${formatINR(cateringFloor)}/guest (${formatINR(minCateringTotal)} for ${input.guestCount} guests)
- Mandatory Contingency Reserve: >= 10% (${formatINR(minContingency)} minimum)
- Minimum Stage Transition / Sound-Check Buffer: ${MANDATORY_STAGE_BUFFER_MINUTES} minutes between stage sessions
- Required Schedule Anchors: Pre-arrival Venue Setup & AV Sound-Check + Post-event Wrap-Up & Teardown
- Concrete T-Minus Deadlines: T-14 (${tMinus14}), T-7 (${tMinus7}), T-1 (${tMinus1}), Event Day (${input.eventDate}), Post-Event (${tPlus1})
- Execution Roles: AV & Sound Lead, Catering Coordinator, Registration Desk, Security & Crowd Control, Stage Manager, Operations Manager

MASTERMIND BLUEPRINT:
${JSON.stringify({
  scale_tier: mastermind.event_analysis.scale_tier,
  key_constraints: mastermind.event_analysis.key_constraints,
  suggested_event_window: mastermind.planning_strategy.suggested_event_window,
  priorities: mastermind.planning_strategy.priorities,
  assigned_tasks: mastermind.assigned_tasks,
})}

DELIVERABLES FOR DRAFT 1 (concise operational text, max 12 words per description/rationale):
1. event_window_assumption matching the suggested single-day window.
2. 7 to 9 sequential, non-overlapping schedule items for ${input.eventDate} with setup, registration, stage sessions separated by >=15m buffers/breaks, meals, and teardown.
3. 5 to 6 operational categories in budget_breakdown (whole INR integers) + dedicated >=10% contingency reserve in contingency. Verify sum(budget_breakdown) + contingency.amount_inr === total_allocated <= ${input.totalBudgetInr}, and remaining_budget === ${input.totalBudgetInr} - total_allocated.
4. 8 to 10 actionable checklist items across pre_event (T-14, T-7, T-1), event_day, and post_event assigned to concrete roles.
5. 2 to 3 explicit planning assumptions (INR estimates only, editable event window).`;

  const rawOutput = await runner.generateStructuredJson({
    systemInstruction: WORKHORSE_SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: WORKHORSE_RESPONSE_SCHEMA,
    thinkingLevel: ThinkingLevel.MINIMAL,
  });

  const parsed = WorkhorseOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    throw new GeminiServiceError(
      `Workhorse Draft 1 failed schema validation: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`,
      502,
      'SCHEMA_VALIDATION_FAILED'
    );
  }

  return parsed.data;
}

export async function runWorkhorseRevisionAgent(params: {
  input: EventInput;
  mastermind: MastermindOutput;
  previousDraft: WorkhorseOutput;
  advocateAudit: AdvocateOutput;
  programmaticValidation: ProgrammaticValidationResult;
  revisionNumber: number;
  runner: GeminiRunner;
  disruptionInstruction?: string;
}): Promise<WorkhorseOutput> {
  const {
    input,
    mastermind,
    previousDraft,
    advocateAudit,
    programmaticValidation,
    revisionNumber,
    runner,
    disruptionInstruction,
  } = params;

  const cateringFloor = INDIAN_CATERING_FLOOR_INR[input.eventType] ?? 350;
  const minContingency = Math.round(
    input.totalBudgetInr * (MANDATORY_CONTINGENCY_MIN_PERCENT / 100)
  );

  const prompt = `Generate REVISED DRAFT ${revisionNumber + 1} by resolving ALL issues identified by Devil's Advocate, the programmatic validator, and any active operational disruption.

USER INPUTS (CURRENT HARD CONSTRAINTS):
- Event Type: ${input.eventType}
- Event Date: ${input.eventDate}
- Maximum Total Budget: ${formatINR(input.totalBudgetInr)} (${input.totalBudgetInr} INR — STRICT CEILING)
- Guest Count: ${input.guestCount} guests
- Catering Floor Benchmark: ${formatINR(cateringFloor)}/guest (${formatINR(cateringFloor * input.guestCount)} total)
- Mandatory Contingency Minimum (10%): ${formatINR(minContingency)}
${disruptionInstruction ? `\nACTIVE DISRUPTION SCENARIO TO ABSORB:\n${disruptionInstruction}\n` : ''}
PROGRAMMATIC VALIDATOR & INDIAN BENCHMARK REPORT ON PREVIOUS DRAFT:
${JSON.stringify({
  is_valid: programmaticValidation.is_valid,
  critical_errors: programmaticValidation.critical_errors,
  warnings: programmaticValidation.warnings,
  budget_check: programmaticValidation.budget_check,
  schedule_check: programmaticValidation.schedule_check,
  domain_benchmarks: programmaticValidation.domain_benchmarks,
})}

DEVIL'S ADVOCATE AUDIT & CORRECTION INSTRUCTIONS:
${JSON.stringify(advocateAudit)}

PREVIOUS DRAFT TO REVISE:
${JSON.stringify(previousDraft)}

MASTERMIND STRATEGIC CONTEXT:
${JSON.stringify({
  objective: mastermind.planning_strategy.objective,
  priorities: mastermind.planning_strategy.priorities,
})}

MANDATORY REVISION CHECKLIST (concise operational text, max 12 words per description/rationale):
1. Resolve EVERY item in correction_instructions, budget_issues, schedule_conflicts, missing_tasks, and programmatic critical_errors.
2. Double-check INR arithmetic: sum(budget_breakdown[].allocated_inr) + contingency.amount_inr === total_allocated <= ${input.totalBudgetInr}, and remaining_budget === ${input.totalBudgetInr} - total_allocated.
3. Preserve >=10% contingency (${formatINR(minContingency)}) and protect realistic per-guest catering whenever mathematically feasible within ${formatINR(input.totalBudgetInr)}.
4. Double-check schedule: zero overlaps, end_time > start_time, exact duration_minutes = end - start, minimum 15-minute buffers between stage sessions, all event_date === ${input.eventDate}.
5. Keep consistent budget category names where trimming or reallocating so diffs between Drafts are crystal clear.`;

  const rawOutput = await runner.generateStructuredJson({
    systemInstruction: WORKHORSE_SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: WORKHORSE_RESPONSE_SCHEMA,
    thinkingLevel: ThinkingLevel.MINIMAL,
  });

  const parsed = WorkhorseOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    throw new GeminiServiceError(
      `Workhorse Revision ${revisionNumber} failed schema validation: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`,
      502,
      'SCHEMA_VALIDATION_FAILED'
    );
  }

  return parsed.data;
}
