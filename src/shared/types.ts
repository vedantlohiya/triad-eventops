import { z } from 'zod';

export const EVENT_TYPES = [
  'College Fest',
  'Birthday Party',
  'Wedding',
  'Corporate Event',
  'Workshop',
  'Conference',
  'Custom Event',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (year < 2000 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const EventInputSchema = z.object({
  eventType: z.enum(EVENT_TYPES, {
    message: 'Select a valid event type.',
  }),
  eventDate: z
    .string()
    .trim()
    .regex(ISO_DATE_REGEX, 'Event date must use YYYY-MM-DD format.')
    .refine(isValidCalendarDate, 'Enter a valid calendar date.'),
  totalBudgetInr: z
    .number({ message: 'Total budget must be a valid number.' })
    .finite('Total budget must be a finite number.')
    .positive('Total budget must be greater than zero.')
    .max(1_000_000_000, 'Total budget exceeds supported operational limit.'),
  guestCount: z
    .number({ message: 'Number of guests must be a valid number.' })
    .int('Number of guests must be a whole integer.')
    .positive('Number of guests must be greater than zero.')
    .max(500_000, 'Guest count exceeds supported operational limit.'),
});

export type EventInput = z.infer<typeof EventInputSchema>;

// ============================================================================
// AGENT 01: MASTERMIND SCHEMA
// ============================================================================

export const MastermindOutputSchema = z.object({
  event_analysis: z.object({
    summary: z.string().min(10),
    scale_tier: z.enum(['intimate', 'mid_scale', 'large_scale', 'mega_scale']),
    budget_per_guest_inr: z.number().nonnegative(),
    key_constraints: z.array(z.string().min(1)).min(1),
  }),
  planning_strategy: z.object({
    objective: z.string().min(10),
    operational_approach: z.string().min(10),
    suggested_event_window: z.object({
      start_time: z.string().regex(TIME_24H_REGEX),
      end_time: z.string().regex(TIME_24H_REGEX),
      rationale: z.string().min(5),
    }),
    priorities: z.array(z.string().min(1)).min(1),
  }),
  assigned_tasks: z
    .array(
      z.object({
        id: z.string().min(1),
        category: z.string().min(1),
        task_title: z.string().min(1),
        objective: z.string().min(1),
        owner_role: z.string().min(1),
        priority: z.enum(['high', 'medium', 'low']),
      })
    )
    .min(1),
  resource_requirements: z
    .array(
      z.object({
        resource: z.string().min(1),
        category: z.string().min(1),
        estimated_need: z.string().min(1),
        notes: z.string().min(1),
      })
    )
    .min(1),
  initial_risks: z
    .array(
      z.object({
        risk: z.string().min(1),
        severity: z.enum(['high', 'medium', 'low']),
        mitigation: z.string().min(1),
      })
    )
    .min(1),
  planning_assumptions: z.array(z.string().min(1)).min(1),
});

export type MastermindOutput = z.infer<typeof MastermindOutputSchema>;

// ============================================================================
// AGENT 02: WORKHORSE SCHEMA
// ============================================================================

export const ScheduleItemSchema = z.object({
  id: z.string().min(1),
  activity_name: z.string().min(1),
  event_date: z.string().regex(ISO_DATE_REGEX),
  start_time: z.string().regex(TIME_24H_REGEX),
  end_time: z.string().regex(TIME_24H_REGEX),
  duration_minutes: z.number().int().positive(),
  description: z.string().min(1),
  responsible_role: z.string().min(1),
});

export type ScheduleItem = z.infer<typeof ScheduleItemSchema>;

export const BudgetCategoryItemSchema = z.object({
  category: z.string().min(1),
  allocated_inr: z.number().finite(),
  percentage_of_budget: z.number().finite(),
  rationale: z.string().min(1),
});

export type BudgetCategoryItem = z.infer<typeof BudgetCategoryItemSchema>;

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  task: z.string().min(1),
  category: z.string().min(1),
  phase: z.enum(['pre_event', 'event_day', 'post_event']),
  owner_role: z.string().min(1),
  deadline_date: z.string().regex(ISO_DATE_REGEX),
  priority: z.enum(['high', 'medium', 'low']),
});

export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const WorkhorseOutputSchema = z.object({
  event_window_assumption: z.object({
    start_time: z.string().regex(TIME_24H_REGEX),
    end_time: z.string().regex(TIME_24H_REGEX),
    rationale: z.string().min(5),
  }),
  schedule: z.array(ScheduleItemSchema).min(1),
  budget_breakdown: z.array(BudgetCategoryItemSchema).min(1),
  contingency: z.object({
    amount_inr: z.number().finite(),
    percentage_of_budget: z.number().finite(),
    purpose: z.string().min(1),
  }),
  total_allocated: z.number().finite(),
  remaining_budget: z.number().finite(),
  checklist: z.array(ChecklistItemSchema).min(1),
  assumptions: z.array(z.string().min(1)).min(1),
});

export type WorkhorseOutput = z.infer<typeof WorkhorseOutputSchema>;

// ============================================================================
// AGENT 03: DEVIL'S ADVOCATE SCHEMA
// ============================================================================

export const AdvocateOutputSchema = z.object({
  audit_status: z.enum(['approved', 'needs_revision', 'rejected']),
  issues_found: z.array(
    z.object({
      severity: z.enum(['critical', 'moderate', 'minor']),
      area: z.enum(['budget', 'schedule', 'checklist', 'risk', 'requirements']),
      description: z.string().min(1),
    })
  ),
  budget_issues: z.array(z.string().min(1)),
  schedule_conflicts: z.array(z.string().min(1)),
  missing_tasks: z.array(z.string().min(1)),
  risk_assessment: z
    .array(
      z.object({
        risk: z.string().min(1),
        severity: z.enum(['high', 'medium', 'low']),
        impact: z.string().min(1),
        mitigation: z.string().min(1),
      })
    )
    .min(1),
  correction_instructions: z.array(
    z.object({
      target_section: z.enum(['budget', 'schedule', 'checklist', 'assumptions']),
      instruction: z.string().min(1),
      priority: z.enum(['critical', 'high', 'medium']),
    })
  ),
  approval_recommendation: z.enum(['approve', 'revise', 'reject']),
});

export type AdvocateOutput = z.infer<typeof AdvocateOutputSchema>;

// ============================================================================
// PROGRAMMATIC VALIDATION & INDIAN BENCHMARK TYPES
// ============================================================================

export interface BudgetValidationResult {
  is_valid: boolean;
  max_budget_inr: number;
  category_sum_inr: number;
  contingency_inr: number;
  calculated_allocated_inr: number;
  calculated_remaining_inr: number;
  reported_allocated_inr: number;
  reported_remaining_inr: number;
  utilization_percent: number;
  exceeds_budget: boolean;
  errors: string[];
  warnings: string[];
}

export interface ScheduleOverlap {
  first_activity: string;
  first_window: string;
  second_activity: string;
  second_window: string;
  overlap_minutes: number;
}

export interface ScheduleValidationResult {
  is_valid: boolean;
  total_items: number;
  total_duration_minutes: number;
  overlaps: ScheduleOverlap[];
  duration_errors: string[];
  date_errors: string[];
  deadline_warnings: string[];
  errors: string[];
}

export interface DomainBenchmarkReport {
  catering_floor_per_guest_inr: number;
  detected_catering_inr: number;
  actual_catering_per_guest_inr: number;
  catering_shortfall_inr: number;
  contingency_target_inr: number;
  contingency_percent: number;
  contingency_shortfall_inr: number;
  missing_stage_buffers: string[];
  has_setup_window: boolean;
  has_teardown_window: boolean;
  findings: string[];
}

export interface ProgrammaticValidationResult {
  is_valid: boolean;
  validated_at: string;
  budget_check: BudgetValidationResult;
  schedule_check: ScheduleValidationResult;
  domain_benchmarks?: DomainBenchmarkReport;
  critical_errors: string[];
  warnings: string[];
}

// ============================================================================
// STRESS-TEST SIMULATOR TYPES
// ============================================================================

export const STRESS_TEST_SCENARIOS = [
  'budget_cut_20',
  'guest_surge_30',
  'venue_delay_90',
] as const;

export type StressTestScenario = (typeof STRESS_TEST_SCENARIOS)[number];

export interface StressTestImpactSummary {
  id: string;
  scenario: StressTestScenario;
  label: string;
  triggered_at: string;
  before_constraint: string;
  after_constraint: string;
  budget_delta_inr: number;
  categories_trimmed: Array<{
    category: string;
    before_inr: number;
    after_inr: number;
    delta_inr: number;
  }>;
  schedule_changes: Array<{
    activity_name: string;
    before_window: string;
    after_window: string;
  }>;
  trade_offs: string[];
  resolved: boolean;
  final_status: FinalPlanStatus;
}

// ============================================================================
// ORCHESTRATION & EXECUTION EVENT TYPES
// ============================================================================

export type ExecutionEventType =
  | 'mastermind_started'
  | 'mastermind_completed'
  | 'workhorse_draft_started'
  | 'workhorse_draft_completed'
  | 'advocate_audit_started'
  | 'advocate_audit_completed'
  | 'revision_requested'
  | 'workhorse_revision_started'
  | 'workhorse_revision_completed'
  | 'stress_test_started'
  | 'stress_test_completed'
  | 'validation_completed'
  | 'pipeline_error';

export type AgentRole = 'mastermind' | 'workhorse' | 'advocate' | 'validator' | 'system';

export interface ExecutionEvent {
  id: string;
  type: ExecutionEventType;
  agent: AgentRole;
  timestamp: string;
  message: string;
  draft_version?: number;
  metadata?: Record<string, unknown>;
}

export interface DraftRecord {
  version: number;
  created_at: string;
  draft: WorkhorseOutput;
  programmatic_validation: ProgrammaticValidationResult;
  triggered_by_feedback: boolean;
  stress_test_scenario?: StressTestScenario;
}

export interface AuditRecord {
  draft_version: number;
  audited_at: string;
  audit: AdvocateOutput;
  programmatic_findings: string[];
  stress_test_scenario?: StressTestScenario;
}

export type FinalPlanStatus = 'approved' | 'needs_attention' | 'unresolved';

export interface EventPlanSession {
  id: string;
  created_at: string;
  model_used: string;
  input: EventInput;
  mastermind: MastermindOutput;
  drafts: DraftRecord[];
  audits: AuditRecord[];
  final_draft: WorkhorseOutput;
  final_validation: ProgrammaticValidationResult;
  final_status: FinalPlanStatus;
  final_status_reason: string;
  revision_count: number;
  execution_log: ExecutionEvent[];
  completed_task_ids: string[];
  schedule_window_override?: {
    start_time: string;
    updated_at: string;
  };
  last_stress_test?: StressTestImpactSummary;
  stress_test_history?: StressTestImpactSummary[];
}

export const StressTestRequestSchema = z.object({
  scenario: z.enum(STRESS_TEST_SCENARIOS),
  session: z.object({
    id: z.string().min(1),
    created_at: z.string().min(1),
    model_used: z.string().min(1),
    input: EventInputSchema,
    mastermind: MastermindOutputSchema,
    drafts: z.array(z.any()).min(1),
    audits: z.array(z.any()),
    final_draft: WorkhorseOutputSchema,
    final_validation: z.any(),
    final_status: z.enum(['approved', 'needs_attention', 'unresolved']),
    final_status_reason: z.string(),
    revision_count: z.number().int().nonnegative(),
    execution_log: z.array(z.any()),
    completed_task_ids: z.array(z.string()),
    schedule_window_override: z
      .object({
        start_time: z.string().regex(TIME_24H_REGEX),
        updated_at: z.string(),
      })
      .optional(),
    last_stress_test: z.any().optional(),
    stress_test_history: z.array(z.any()).optional(),
  }),
});

export type StressTestRequest = z.infer<typeof StressTestRequestSchema>;
