import http from 'node:http';
import { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../server/app.ts';
import { GeminiRunner, StructuredJsonRequest } from '../server/geminiClient.ts';
import { orchestrateEventPlan, runStressTestSimulation } from '../server/orchestrator.ts';
import {
  AdvocateOutput,
  AdvocateOutputSchema,
  EventInput,
  EventInputSchema,
  ExecutionEvent,
  MastermindOutput,
  MastermindOutputSchema,
  WorkhorseOutput,
  WorkhorseOutputSchema,
} from '../src/shared/types.ts';
import {
  compareDrafts,
  evaluateIndianEventBenchmarks,
  formatINR,
  validateBudget,
  validatePlanProgrammatically,
  validateSchedule,
} from '../src/shared/validators.ts';
import { createSampleEventSession } from '../src/lib/sampleSession.ts';
import { getChartTheme } from '../src/lib/theme.ts';

const VALID_INPUT: EventInput = {
  eventType: 'Corporate Event',
  eventDate: '2026-12-20',
  totalBudgetInr: 250_000,
  guestCount: 120,
};

function createValidMastermindOutput(): MastermindOutput {
  return {
    event_analysis: {
      summary: 'Mid-scale corporate gathering for 120 attendees with balanced catering and AV needs.',
      scale_tier: 'mid_scale',
      budget_per_guest_inr: 2083,
      key_constraints: ['Strict INR 2,50,000 ceiling', 'Single-day corporate schedule'],
    },
    planning_strategy: {
      objective: 'Deliver a polished corporate event within budget and zero timeline conflicts.',
      operational_approach: 'Prioritize venue AV readiness, hospitality flow, and contingency buffer.',
      suggested_event_window: {
        start_time: '09:00',
        end_time: '17:00',
        rationale: 'Standard daytime corporate window (editable planning assumption).',
      },
      priorities: ['Stay under budget', 'Prevent session overlaps', 'Maintain 10% contingency'],
    },
    assigned_tasks: [
      {
        id: 'mm-1',
        category: 'Venue & AV',
        task_title: 'Configure main hall and AV sound check',
        objective: 'Ensure keynote microphones and projection are tested prior to arrival.',
        owner_role: 'AV Lead',
        priority: 'high',
      },
      {
        id: 'mm-2',
        category: 'Catering',
        task_title: 'Plan hospitality menu for 120 guests',
        objective: 'Provide tea breaks and buffet lunch within per-guest budget.',
        owner_role: 'Hospitality Coordinator',
        priority: 'high',
      },
    ],
    resource_requirements: [
      {
        resource: 'Main Conference Hall',
        category: 'Venue',
        estimated_need: '150-seat capacity',
        notes: 'Planning estimate only; availability unconfirmed.',
      },
    ],
    initial_risks: [
      {
        risk: 'AV technical delay during opening keynote',
        severity: 'high',
        mitigation: 'Schedule dedicated pre-event technical check block.',
      },
    ],
    planning_assumptions: [
      'Costs are INR planning estimates rather than confirmed vendor quotations.',
      'Suggested 09:00–17:00 event window is an editable planning assumption.',
    ],
  };
}

function createValidWorkhorseOutput(overrides: Partial<WorkhorseOutput> = {}): WorkhorseOutput {
  return {
    event_window_assumption: {
      start_time: '09:00',
      end_time: '17:00',
      rationale: 'Standard business-day window for corporate events.',
    },
    schedule: [
      {
        id: 'sch-1',
        activity_name: 'Venue Setup & AV Sound Check',
        event_date: '2026-12-20',
        start_time: '09:00',
        end_time: '10:00',
        duration_minutes: 60,
        description: 'Stage checks, microphone testing, and registration desk setup.',
        responsible_role: 'AV Lead',
      },
      {
        id: 'sch-2',
        activity_name: 'Guest Registration & Welcome Coffee',
        event_date: '2026-12-20',
        start_time: '10:00',
        end_time: '11:00',
        duration_minutes: 60,
        description: 'Check-in desk and networking refreshments.',
        responsible_role: 'Guest Ops Lead',
      },
      {
        id: 'sch-3',
        activity_name: 'Keynote & Panel Sessions',
        event_date: '2026-12-20',
        start_time: '11:00',
        end_time: '13:00',
        duration_minutes: 120,
        description: 'Leadership keynote followed by moderated Q&A panel.',
        responsible_role: 'Program Director',
      },
      {
        id: 'sch-4',
        activity_name: 'Networking Lunch',
        event_date: '2026-12-20',
        start_time: '13:00',
        end_time: '14:30',
        duration_minutes: 90,
        description: 'Seated buffet lunch for 120 guests.',
        responsible_role: 'Hospitality Coordinator',
      },
      {
        id: 'sch-5',
        activity_name: 'Breakout Workshops & Closing',
        event_date: '2026-12-20',
        start_time: '14:30',
        end_time: '17:00',
        duration_minutes: 150,
        description: 'Interactive tracks, closing remarks, and teardown.',
        responsible_role: 'Operations Manager',
      },
    ],
    budget_breakdown: [
      {
        category: 'Venue & Hall Rental',
        allocated_inr: 75_000,
        percentage_of_budget: 30,
        rationale: 'Full-day conference hall planning estimate.',
      },
      {
        category: 'Catering & Hospitality',
        allocated_inr: 96_000,
        percentage_of_budget: 38.4,
        rationale: 'Welcome coffee, lunch, and evening tea for 120 guests at INR 800/guest.',
      },
      {
        category: 'AV & Technical Production',
        allocated_inr: 34_000,
        percentage_of_budget: 13.6,
        rationale: 'Sound system, projection, and lighting technicians.',
      },
      {
        category: 'Signage & Guest Collaterals',
        allocated_inr: 15_000,
        percentage_of_budget: 6,
        rationale: 'Badges, standees, and directional signage.',
      },
    ],
    contingency: {
      amount_inr: 25_000,
      percentage_of_budget: 10,
      purpose: '10% reserve for unexpected vendor or technical adjustments.',
    },
    total_allocated: 245_000,
    remaining_budget: 5_000,
    checklist: [
      {
        id: 'chk-1',
        task: 'Finalize venue floor plan and seating capacity',
        category: 'Venue',
        phase: 'pre_event',
        owner_role: 'Operations Manager',
        deadline_date: '2026-12-10',
        priority: 'high',
      },
      {
        id: 'chk-2',
        task: 'Run full AV and microphone check before doors open',
        category: 'Technical',
        phase: 'event_day',
        owner_role: 'AV Lead',
        deadline_date: '2026-12-20',
        priority: 'high',
      },
      {
        id: 'chk-3',
        task: 'Reconcile vendor invoices against planning estimates',
        category: 'Finance',
        phase: 'post_event',
        owner_role: 'Finance Lead',
        deadline_date: '2026-12-22',
        priority: 'medium',
      },
    ],
    assumptions: [
      'All INR figures are planning estimates, not confirmed vendor quotes.',
      'Event window 09:00–17:00 is editable based on final venue slot.',
    ],
    ...overrides,
  };
}

function createAdvocateOutput(overrides: Partial<AdvocateOutput> = {}): AdvocateOutput {
  return {
    audit_status: 'approved',
    issues_found: [],
    budget_issues: [],
    schedule_conflicts: [],
    missing_tasks: [],
    risk_assessment: [
      {
        risk: 'Catering queue congestion during lunch',
        severity: 'medium',
        impact: 'Could delay afternoon sessions by 15 minutes.',
        mitigation: 'Deploy dual buffet counters for 120 guests.',
      },
    ],
    correction_instructions: [],
    approval_recommendation: 'approve',
    ...overrides,
  };
}

describe('TRIAD EventOps Intelligence — Input Validation (Tests 1–4)', () => {
  it('1. accepts valid event input', () => {
    const result = EventInputSchema.safeParse(VALID_INPUT);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.eventType).toBe('Corporate Event');
      expect(result.data.totalBudgetInr).toBe(250_000);
      expect(result.data.guestCount).toBe(120);
    }
  });

  it('2. rejects missing required input fields', () => {
    const result = EventInputSchema.safeParse({
      eventType: 'Workshop',
      totalBudgetInr: 50_000,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((i) => i.path[0]);
      expect(fields).toContain('eventDate');
      expect(fields).toContain('guestCount');
    }
  });

  it('3. rejects invalid guest count (zero, negative, or non-integer)', () => {
    expect(EventInputSchema.safeParse({ ...VALID_INPUT, guestCount: 0 }).success).toBe(false);
    expect(EventInputSchema.safeParse({ ...VALID_INPUT, guestCount: -15 }).success).toBe(false);
    expect(EventInputSchema.safeParse({ ...VALID_INPUT, guestCount: 12.5 }).success).toBe(false);
  });

  it('4. rejects negative or zero budget', () => {
    expect(EventInputSchema.safeParse({ ...VALID_INPUT, totalBudgetInr: -10_000 }).success).toBe(
      false
    );
    expect(EventInputSchema.safeParse({ ...VALID_INPUT, totalBudgetInr: 0 }).success).toBe(false);
  });
});

describe('TRIAD EventOps Intelligence — Budget & Schedule Validators (Tests 5–8)', () => {
  it('5. independently verifies budget category arithmetic, contingency inclusion, remaining budget, and INR formatting', () => {
    const draft = createValidWorkhorseOutput();
    const result = validateBudget(draft, VALID_INPUT.totalBudgetInr);

    expect(result.is_valid).toBe(true);
    expect(result.category_sum_inr).toBe(220_000);
    expect(result.contingency_inr).toBe(25_000);
    expect(result.calculated_allocated_inr).toBe(245_000);
    expect(result.calculated_remaining_inr).toBe(5_000);
    expect(result.utilization_percent).toBe(98);
    expect(formatINR(250_000)).toBe('₹2,50,000');

    // Arithmetic mismatch between reported total_allocated and true category + contingency sum
    const mismatchedDraft = createValidWorkhorseOutput({ total_allocated: 200_000 });
    const mismatchResult = validateBudget(mismatchedDraft, VALID_INPUT.totalBudgetInr);
    expect(mismatchResult.is_valid).toBe(false);
    expect(mismatchResult.errors.some((e) => e.includes('Budget arithmetic mismatch'))).toBe(true);
  });

  it('6. detects when allocated budget exceeds user budget limit', () => {
    const overspentDraft = createValidWorkhorseOutput({
      budget_breakdown: [
        {
          category: 'Venue',
          allocated_inr: 150_000,
          percentage_of_budget: 60,
          rationale: 'Venue rental',
        },
        {
          category: 'Catering',
          allocated_inr: 100_000,
          percentage_of_budget: 40,
          rationale: 'Catering',
        },
      ],
      contingency: {
        amount_inr: 25_000,
        percentage_of_budget: 10,
        purpose: 'Contingency',
      },
      total_allocated: 275_000,
      remaining_budget: -25_000,
    });

    const result = validateBudget(overspentDraft, 250_000);
    expect(result.is_valid).toBe(false);
    expect(result.exceeds_budget).toBe(true);
    expect(result.calculated_allocated_inr).toBe(275_000);
    expect(result.calculated_remaining_inr).toBe(-25_000);
    expect(result.errors.some((e) => e.includes('exceeds maximum budget'))).toBe(true);
  });

  it('7. detects overlapping schedule activities accurately', () => {
    const overlappingDraft = createValidWorkhorseOutput({
      schedule: [
        {
          id: 's1',
          activity_name: 'Keynote Session',
          event_date: '2026-12-20',
          start_time: '10:00',
          end_time: '11:30',
          duration_minutes: 90,
          description: 'Opening address',
          responsible_role: 'Director',
        },
        {
          id: 's2',
          activity_name: 'Workshop Track A',
          event_date: '2026-12-20',
          start_time: '11:00',
          end_time: '12:30',
          duration_minutes: 90,
          description: 'Overlaps keynote by 30 minutes',
          responsible_role: 'Facilitator',
        },
      ],
    });

    const result = validateSchedule(overlappingDraft, '2026-12-20');
    expect(result.is_valid).toBe(false);
    expect(result.overlaps).toHaveLength(1);
    expect(result.overlaps[0].overlap_minutes).toBe(30);
    expect(result.errors.some((e) => e.includes('overlaps with'))).toBe(true);
  });

  it('8. detects invalid schedule durations (end before start or mismatched duration)', () => {
    const invalidDurationDraft = createValidWorkhorseOutput({
      schedule: [
        {
          id: 's1',
          activity_name: 'Broken Window Activity',
          event_date: '2026-12-20',
          start_time: '14:00',
          end_time: '13:00',
          duration_minutes: 60,
          description: 'End time precedes start time',
          responsible_role: 'Coordinator',
        },
        {
          id: 's2',
          activity_name: 'Mismatched Duration Activity',
          event_date: '2026-12-20',
          start_time: '15:00',
          end_time: '16:00',
          duration_minutes: 90,
          description: 'Reports 90m for a 60m slot',
          responsible_role: 'Coordinator',
        },
      ],
    });

    const result = validateSchedule(invalidDurationDraft, '2026-12-20');
    expect(result.is_valid).toBe(false);
    expect(result.duration_errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('TRIAD EventOps Intelligence — Agent Schema Validation (Tests 9–11)', () => {
  it('9. validates Mastermind structured output schema', () => {
    const valid = createValidMastermindOutput();
    expect(MastermindOutputSchema.safeParse(valid).success).toBe(true);
    expect(MastermindOutputSchema.safeParse({ event_analysis: {} }).success).toBe(false);
  });

  it('10. validates Workhorse structured output schema', () => {
    const valid = createValidWorkhorseOutput();
    expect(WorkhorseOutputSchema.safeParse(valid).success).toBe(true);
    expect(WorkhorseOutputSchema.safeParse({ schedule: [] }).success).toBe(false);
  });

  it('11. validates Devil\'s Advocate structured output schema', () => {
    const valid = createAdvocateOutput();
    expect(AdvocateOutputSchema.safeParse(valid).success).toBe(true);
    expect(AdvocateOutputSchema.safeParse({ audit_status: 'unknown' }).success).toBe(false);
  });
});

describe('TRIAD EventOps Intelligence — Real Revision Loop & Orchestration (Tests 12–15)', () => {
  it('12 & 13. passes Devil\'s Advocate feedback to Workhorse and produces a visibly different revised Draft 2', async () => {
    const overspentDraft1 = createValidWorkhorseOutput({
      budget_breakdown: [
        {
          category: 'Venue & Hall Rental',
          allocated_inr: 120_000,
          percentage_of_budget: 48,
          rationale: 'Initial high venue estimate',
        },
        {
          category: 'Catering & Hospitality',
          allocated_inr: 130_000,
          percentage_of_budget: 52,
          rationale: 'Initial catering estimate',
        },
      ],
      contingency: {
        amount_inr: 25_000,
        percentage_of_budget: 10,
        purpose: 'Contingency reserve',
      },
      total_allocated: 275_000,
      remaining_budget: -25_000,
    });

    const correctedDraft2 = createValidWorkhorseOutput({
      checklist: [
        ...createValidWorkhorseOutput().checklist,
        {
          id: 'chk-4',
          task: 'Confirm emergency medical standby contact',
          category: 'Safety',
          phase: 'pre_event',
          owner_role: 'Safety Officer',
          deadline_date: '2026-12-18',
          priority: 'high',
        },
      ],
    });

    const audit1 = createAdvocateOutput({
      audit_status: 'needs_revision',
      approval_recommendation: 'revise',
      issues_found: [
        {
          severity: 'critical',
          area: 'budget',
          description: 'Draft 1 exceeds the INR 2,50,000 cap by INR 25,000.',
        },
        {
          severity: 'moderate',
          area: 'checklist',
          description: 'Missing emergency medical standby task.',
        },
      ],
      budget_issues: ['Reduce Venue and Catering totals by at least INR 30,000.'],
      missing_tasks: ['Add emergency medical standby contact task.'],
      correction_instructions: [
        {
          target_section: 'budget',
          instruction: 'Trim Venue and Catering allocations so total including contingency stays <= INR 2,50,000.',
          priority: 'critical',
        },
        {
          target_section: 'checklist',
          instruction: 'Add emergency medical standby contact before event day.',
          priority: 'high',
        },
      ],
    });

    const audit2 = createAdvocateOutput({
      audit_status: 'approved',
      approval_recommendation: 'approve',
    });

    const capturedPrompts: string[] = [];
    const responses = [
      createValidMastermindOutput(),
      overspentDraft1,
      audit1,
      correctedDraft2,
      audit2,
    ];

    let callIndex = 0;
    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi.fn(async (req: StructuredJsonRequest) => {
        capturedPrompts.push(req.prompt);
        const next = responses[callIndex];
        callIndex += 1;
        return next;
      }),
    };

    const emittedEvents: ExecutionEvent[] = [];
    const session = await orchestrateEventPlan(VALID_INPUT, {
      runner: mockRunner,
      onEvent: (evt) => emittedEvents.push(evt),
    });

    // Test 12: Devil's Advocate feedback explicitly passed into Workhorse revision prompt (call index 3)
    expect(capturedPrompts[3]).toContain(
      'Trim Venue and Catering allocations so total including contingency stays <= INR 2,50,000.'
    );
    expect(capturedPrompts[3]).toContain('Add emergency medical standby contact before event day.');

    // Test 13: Revised Draft 2 differs cleanly from Draft 1 and both drafts are preserved
    expect(session.drafts).toHaveLength(2);
    expect(session.audits).toHaveLength(2);
    expect(session.revision_count).toBe(1);
    const diff = compareDrafts(session.drafts[0].draft, session.drafts[1].draft);
    expect(diff.budgetAllocatedDeltaInr).toBe(-30_000);
    expect(diff.addedChecklistTasks).toContain('Confirm emergency medical standby contact');

    // Verify real lifecycle events were emitted
    const eventTypes = emittedEvents.map((e) => e.type);
    expect(eventTypes).toContain('mastermind_started');
    expect(eventTypes).toContain('workhorse_draft_completed');
    expect(eventTypes).toContain('advocate_audit_completed');
    expect(eventTypes).toContain('revision_requested');
    expect(eventTypes).toContain('workhorse_revision_completed');
    expect(eventTypes).toContain('validation_completed');
  });

  it('14. prevents approval when critical issues remain unresolved after max 2 revisions', async () => {
    const permanentlyOverspentDraft = createValidWorkhorseOutput({
      budget_breakdown: [
        {
          category: 'Venue',
          allocated_inr: 240_000,
          percentage_of_budget: 96,
          rationale: 'Still overspending',
        },
      ],
      contingency: {
        amount_inr: 30_000,
        percentage_of_budget: 12,
        purpose: 'Contingency',
      },
      total_allocated: 270_000,
      remaining_budget: -20_000,
    });

    const rejectAudit = createAdvocateOutput({
      audit_status: 'rejected',
      approval_recommendation: 'reject',
      issues_found: [
        {
          severity: 'critical',
          area: 'budget',
          description: 'Plan persistently exceeds maximum INR budget.',
        },
      ],
      budget_issues: ['Total exceeds cap by INR 20,000.'],
      correction_instructions: [
        {
          target_section: 'budget',
          instruction: 'Reduce venue allocation by at least INR 20,000.',
          priority: 'critical',
        },
      ],
    });

    // Mastermind + Draft 1 + Audit 1 + Draft 2 + Audit 2 + Draft 3 + Audit 3 (stops at max 2 revisions)
    const responses = [
      createValidMastermindOutput(),
      permanentlyOverspentDraft,
      rejectAudit,
      permanentlyOverspentDraft,
      rejectAudit,
      permanentlyOverspentDraft,
      rejectAudit,
    ];

    let idx = 0;
    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi.fn(async () => responses[idx++]),
    };

    const session = await orchestrateEventPlan(VALID_INPUT, { runner: mockRunner });

    expect(session.revision_count).toBe(2);
    expect(session.drafts).toHaveLength(3);
    expect(session.final_validation.is_valid).toBe(false);
    expect(session.final_status).toBe('unresolved');
    expect(session.final_status).not.toBe('approved');
  });

  it('15. marks final validation as approved when budget, schedule, and Devil\'s Advocate checks succeed', async () => {
    const validDraft = createValidWorkhorseOutput();
    const programmatic = validatePlanProgrammatically(validDraft, VALID_INPUT);
    expect(programmatic.is_valid).toBe(true);

    const responses = [
      createValidMastermindOutput(),
      validDraft,
      createAdvocateOutput({ audit_status: 'approved', approval_recommendation: 'approve' }),
    ];

    let idx = 0;
    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi.fn(async () => responses[idx++]),
    };

    const session = await orchestrateEventPlan(VALID_INPUT, { runner: mockRunner });

    expect(session.final_validation.is_valid).toBe(true);
    expect(session.final_status).toBe('approved');
    expect(session.final_validation.budget_check.calculated_allocated_inr).toBe(245_000);
    expect(session.final_validation.budget_check.calculated_remaining_inr).toBe(5_000);
    expect(session.final_validation.schedule_check.overlaps).toHaveLength(0);
  });
});

describe('TRIAD Express API Endpoints (JSON & SSE)', () => {
  async function withTestServer(
    runner: GeminiRunner,
    fn: (baseUrl: string) => Promise<void>
  ) {
    const app = createApiApp({ runner, disableRateLimit: true });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      await fn(baseUrl);
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it('returns 400 for invalid input and 200 for valid orchestration over JSON and SSE', async () => {
    const responses = [
      createValidMastermindOutput(),
      createValidWorkhorseOutput(),
      createAdvocateOutput(),
      createValidMastermindOutput(),
      createValidWorkhorseOutput(),
      createAdvocateOutput(),
    ];
    let idx = 0;
    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi.fn(async () => responses[idx++]),
    };

    await withTestServer(mockRunner, async (baseUrl) => {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const healthData = await healthRes.json();
      expect(healthData.status).toBe('ok');

      const badRes = await fetch(`${baseUrl}/api/events/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'Wedding', totalBudgetInr: -500 }),
      });
      expect(badRes.status).toBe(400);

      const okRes = await fetch(`${baseUrl}/api/events/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(VALID_INPUT),
      });
      expect(okRes.status).toBe(200);
      const okJson = await okRes.json();
      expect(okJson.session.final_status).toBe('approved');

      const sseRes = await fetch(`${baseUrl}/api/events/plan/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(VALID_INPUT),
      });
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
      const sseText = await sseRes.text();
      expect(sseText).toContain('event: execution_event');
      expect(sseText).toContain('event: session_complete');
    });
  });

  it('handles POST /api/events/stress-test (400 & 200) and /api/events/stress-test/stream SSE', async () => {
    const baseSession = await orchestrateEventPlan(VALID_INPUT, {
      runner: {
        model: 'gemini-4-hydrogen-test',
        generateStructuredJson: vi
          .fn()
          .mockResolvedValueOnce(createValidMastermindOutput())
          .mockResolvedValueOnce(createValidWorkhorseOutput())
          .mockResolvedValueOnce(createAdvocateOutput()),
      },
    });

    const trimmedDraft = createValidWorkhorseOutput({
      budget_breakdown: [
        {
          category: 'Venue & Hall Rental',
          allocated_inr: 55_000,
          percentage_of_budget: 27.5,
          rationale: 'Negotiated compact hall rate.',
        },
        {
          category: 'Catering & Hospitality',
          allocated_inr: 84_000,
          percentage_of_budget: 42,
          rationale: '₹700/guest corporate catering for 120 guests.',
        },
        {
          category: 'AV & Technical Production',
          allocated_inr: 28_000,
          percentage_of_budget: 14,
          rationale: 'Core AV rig.',
        },
        {
          category: 'Signage & Guest Collaterals',
          allocated_inr: 10_000,
          percentage_of_budget: 5,
          rationale: 'Minimalist digital signage.',
        },
      ],
      contingency: {
        amount_inr: 20_000,
        percentage_of_budget: 10,
        purpose: '10% mandatory reserve.',
      },
      total_allocated: 197_000,
      remaining_budget: 3_000,
    });

    const stressAudit = createAdvocateOutput({
      audit_status: 'needs_revision',
      approval_recommendation: 'revise',
      correction_instructions: [
        {
          target_section: 'budget',
          instruction: 'Reduce allocations by ₹48,000 to fit ₹2,00,000 cap.',
          priority: 'critical',
        },
      ],
    });

    const responses = [stressAudit, trimmedDraft, stressAudit, trimmedDraft];
    let idx = 0;
    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi.fn(async () => responses[idx++]),
    };

    await withTestServer(mockRunner, async (baseUrl) => {
      const badRes = await fetch(`${baseUrl}/api/events/stress-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario: 'invalid_scenario' }),
      });
      expect(badRes.status).toBe(400);

      const okRes = await fetch(`${baseUrl}/api/events/stress-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: baseSession, scenario: 'budget_cut_20' }),
      });
      expect(okRes.status).toBe(200);
      const okJson = await okRes.json();
      expect(okJson.session.input.totalBudgetInr).toBe(200_000);
      expect(okJson.session.last_stress_test.resolved).toBe(true);

      const sseRes = await fetch(`${baseUrl}/api/events/stress-test/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: baseSession, scenario: 'budget_cut_20' }),
      });
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
      const sseText = await sseRes.text();
      expect(sseText).toContain('event: execution_event');
      expect(sseText).toContain('stress_test_started');
      expect(sseText).toContain('event: session_complete');
    });
  });
});

describe('TRIAD Indian EventOps Domain Benchmarks', () => {
  it('flags exact INR catering shortfall for Corporate Event (₹650/guest) and Workshop (₹250/guest)', () => {
    const lowCorporateDraft = createValidWorkhorseOutput({
      budget_breakdown: [
        {
          category: 'Venue & Hall Rental',
          allocated_inr: 150_000,
          percentage_of_budget: 60,
          rationale: 'Hall',
        },
        {
          category: 'Catering & Hospitality',
          allocated_inr: 60_000, // ₹500/guest vs ₹650 floor -> ₹18,000 shortfall for 120 guests
          percentage_of_budget: 24,
          rationale: 'Underfunded meals',
        },
      ],
      contingency: { amount_inr: 25_000, percentage_of_budget: 10, purpose: 'Reserve' },
      total_allocated: 235_000,
      remaining_budget: 15_000,
    });

    const corpReport = evaluateIndianEventBenchmarks(lowCorporateDraft, VALID_INPUT);
    expect(corpReport.catering_floor_per_guest_inr).toBe(650);
    expect(corpReport.actual_catering_per_guest_inr).toBe(500);
    expect(corpReport.catering_shortfall_inr).toBe(18_000);
    expect(corpReport.findings.some((f) => f.includes('shortfall of ₹18,000'))).toBe(true);

    const workshopInput: EventInput = {
      eventType: 'Workshop',
      eventDate: '2026-12-20',
      totalBudgetInr: 50_000,
      guestCount: 100,
    };
    const lowWorkshopDraft = createValidWorkhorseOutput({
      budget_breakdown: [
        { category: 'Venue', allocated_inr: 25_000, percentage_of_budget: 50, rationale: 'Room' },
        {
          category: 'Food & Beverage',
          allocated_inr: 15_000, // ₹150/guest vs ₹250 floor -> ₹10,000 shortfall
          percentage_of_budget: 30,
          rationale: 'Light snacks',
        },
      ],
      contingency: { amount_inr: 5_000, percentage_of_budget: 10, purpose: 'Reserve' },
      total_allocated: 45_000,
      remaining_budget: 5_000,
    });

    const workshopReport = evaluateIndianEventBenchmarks(lowWorkshopDraft, workshopInput);
    expect(workshopReport.catering_floor_per_guest_inr).toBe(250);
    expect(workshopReport.catering_shortfall_inr).toBe(10_000);
  });

  it('flags contingency shortfall below mandatory 10% floor and missing 15-minute stage buffers', () => {
    const tightDraft = createValidWorkhorseOutput({
      schedule: [
        {
          id: 's1',
          activity_name: 'Venue Setup & AV Sound Check',
          event_date: '2026-12-20',
          start_time: '09:00',
          end_time: '10:00',
          duration_minutes: 60,
          description: 'Setup and sound check.',
          responsible_role: 'AV & Sound Lead',
        },
        {
          id: 's2',
          activity_name: 'Opening Keynote Talk',
          event_date: '2026-12-20',
          start_time: '10:00',
          end_time: '11:00',
          duration_minutes: 60,
          description: 'Keynote session.',
          responsible_role: 'Stage Manager',
        },
        {
          id: 's3',
          activity_name: 'Executive Panel Session',
          event_date: '2026-12-20',
          start_time: '11:05', // Only 5m gap (< 15m mandatory stage buffer)
          end_time: '12:05',
          duration_minutes: 60,
          description: 'Panel discussion.',
          responsible_role: 'Stage Manager',
        },
        {
          id: 's4',
          activity_name: 'Closing & Venue Teardown',
          event_date: '2026-12-20',
          start_time: '12:30',
          end_time: '13:30',
          duration_minutes: 60,
          description: 'Wrap and strike.',
          responsible_role: 'Operations Manager',
        },
      ],
      contingency: {
        amount_inr: 15_000, // 6% vs 10% required (₹25,000) -> ₹10,000 shortfall
        percentage_of_budget: 6,
        purpose: 'Underfunded reserve',
      },
      total_allocated: 235_000,
      remaining_budget: 15_000,
    });

    const report = evaluateIndianEventBenchmarks(tightDraft, VALID_INPUT);
    expect(report.contingency_shortfall_inr).toBe(10_000);
    expect(report.missing_stage_buffers).toHaveLength(1);
    expect(report.missing_stage_buffers[0]).toContain('only 5m gap');
  });
});

describe('TRIAD Live Stress-Test Simulator Engine', () => {
  async function createApprovedSession() {
    return orchestrateEventPlan(VALID_INPUT, {
      runner: {
        model: 'gemini-4-hydrogen-test',
        generateStructuredJson: vi
          .fn()
          .mockResolvedValueOnce(createValidMastermindOutput())
          .mockResolvedValueOnce(createValidWorkhorseOutput())
          .mockResolvedValueOnce(createAdvocateOutput()),
      },
    });
  }

  it('executes -20% Budget Cut recovery pass and returns trimmed categories and audit events', async () => {
    const baseSession = await createApprovedSession();

    const recoveredDraft = createValidWorkhorseOutput({
      budget_breakdown: [
        {
          category: 'Venue & Hall Rental',
          allocated_inr: 58_000,
          percentage_of_budget: 29,
          rationale: 'Trimmed venue package by ₹17,000.',
        },
        {
          category: 'Catering & Hospitality',
          allocated_inr: 84_000,
          percentage_of_budget: 42,
          rationale: 'Preserved ₹700/guest floor.',
        },
        {
          category: 'AV & Technical Production',
          allocated_inr: 26_000,
          percentage_of_budget: 13,
          rationale: 'Standardized AV kit.',
        },
        {
          category: 'Signage & Guest Collaterals',
          allocated_inr: 8_000,
          percentage_of_budget: 4,
          rationale: 'Reduced print collaterals.',
        },
      ],
      contingency: { amount_inr: 20_000, percentage_of_budget: 10, purpose: '10% reserve' },
      total_allocated: 196_000,
      remaining_budget: 4_000,
    });

    const emitted: ExecutionEvent[] = [];
    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi
        .fn()
        .mockResolvedValueOnce(
          createAdvocateOutput({
            audit_status: 'needs_revision',
            approval_recommendation: 'revise',
            correction_instructions: [
              {
                target_section: 'budget',
                instruction: 'Trim total allocation by at least ₹45,000 to fit ₹2,00,000 cap.',
                priority: 'critical',
              },
            ],
          })
        )
        .mockResolvedValueOnce(recoveredDraft),
    };

    const stressed = await runStressTestSimulation({
      session: baseSession,
      scenario: 'budget_cut_20',
      options: { runner: mockRunner, onEvent: (e) => emitted.push(e) },
    });

    expect(stressed.input.totalBudgetInr).toBe(200_000);
    expect(stressed.final_status).toBe('approved');
    expect(stressed.last_stress_test?.resolved).toBe(true);
    expect(stressed.last_stress_test?.budget_delta_inr).toBe(-49_000);
    expect(stressed.last_stress_test?.categories_trimmed.length).toBeGreaterThan(0);

    const types = emitted.map((e) => e.type);
    expect(types).toContain('stress_test_started');
    expect(types).toContain('advocate_audit_completed');
    expect(types).toContain('workhorse_revision_completed');
    expect(types).toContain('stress_test_completed');
  });

  it('executes +30% Guest Surge under the same INR budget cap', async () => {
    const baseSession = await createApprovedSession();

    const surgeDraft = createValidWorkhorseOutput({
      budget_breakdown: [
        { category: 'Venue & Hall Rental', allocated_inr: 65_000, percentage_of_budget: 26, rationale: 'Hall' },
        {
          category: 'Catering & Hospitality',
          allocated_inr: 112_000, // Reallocated +₹16,000 to cover 156 guests (> ₹650/guest)
          percentage_of_budget: 44.8,
          rationale: 'Scaled catering for 156 guests.',
        },
        { category: 'AV & Technical Production', allocated_inr: 33_000, percentage_of_budget: 13.2, rationale: 'AV' },
        { category: 'Signage & Guest Collaterals', allocated_inr: 12_000, percentage_of_budget: 4.8, rationale: 'Badges' },
      ],
      contingency: { amount_inr: 25_000, percentage_of_budget: 10, purpose: '10% reserve' },
      total_allocated: 247_000,
      remaining_budget: 3_000,
    });

    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi
        .fn()
        .mockResolvedValueOnce(createAdvocateOutput({ audit_status: 'needs_revision', approval_recommendation: 'revise' }))
        .mockResolvedValueOnce(surgeDraft),
    };

    const stressed = await runStressTestSimulation({
      session: baseSession,
      scenario: 'guest_surge_30',
      options: { runner: mockRunner },
    });

    expect(stressed.input.guestCount).toBe(156); // ceil(120 * 1.3)
    expect(stressed.input.totalBudgetInr).toBe(250_000);
    expect(stressed.final_status).toBe('approved');
    expect(stressed.last_stress_test?.resolved).toBe(true);
  });

  it('enforces -90 Min Venue Delay compressed window bounds and rejects unshifted activities', async () => {
    const baseSession = await createApprovedSession();

    // Unshifted draft still starts at 09:00 instead of delayed 10:30 -> must fail compressed bounds
    const unshiftedDraft = createValidWorkhorseOutput();
    const compressedDraft = createValidWorkhorseOutput({
      event_window_assumption: {
        start_time: '10:30',
        end_time: '17:00',
        rationale: 'Compressed after 90-minute venue delay.',
      },
      schedule: [
        {
          id: 'c1',
          activity_name: 'Express Venue Setup & AV Sound Check',
          event_date: '2026-12-20',
          start_time: '10:30',
          end_time: '11:15',
          duration_minutes: 45,
          description: 'Rapid load-in and sound check.',
          responsible_role: 'AV & Sound Lead',
        },
        {
          id: 'c2',
          activity_name: 'Registration & Keynote Session',
          event_date: '2026-12-20',
          start_time: '11:15',
          end_time: '13:00',
          duration_minutes: 105,
          description: 'Combined check-in and keynote.',
          responsible_role: 'Stage Manager',
        },
        {
          id: 'c3',
          activity_name: 'Working Networking Lunch',
          event_date: '2026-12-20',
          start_time: '13:00',
          end_time: '14:15',
          duration_minutes: 75,
          description: 'Express buffet.',
          responsible_role: 'Catering Coordinator',
        },
        {
          id: 'c4',
          activity_name: 'Breakout Track & Venue Teardown',
          event_date: '2026-12-20',
          start_time: '14:15',
          end_time: '17:00',
          duration_minutes: 165,
          description: 'Shortened workshop and closing strike.',
          responsible_role: 'Operations Manager',
        },
      ],
    });

    const mockRunner: GeminiRunner = {
      model: 'gemini-4-hydrogen-test',
      generateStructuredJson: vi
        .fn()
        // Audit sees pre-stress window errors
        .mockResolvedValueOnce(createAdvocateOutput({ audit_status: 'needs_revision', approval_recommendation: 'revise' }))
        // First recovery attempt fails to compress (starts at 09:00) -> triggers secondary recovery pass!
        .mockResolvedValueOnce(unshiftedDraft)
        // Secondary recovery pass compresses cleanly into 10:30–17:00
        .mockResolvedValueOnce(compressedDraft),
    };

    const stressed = await runStressTestSimulation({
      session: baseSession,
      scenario: 'venue_delay_90',
      options: { runner: mockRunner },
    });

    expect(stressed.drafts.length).toBe(3); // Draft 1 + failed recovery Draft 2 + valid compressed Draft 3
    expect(stressed.drafts[1].programmatic_validation.is_valid).toBe(false);
    expect(
      stressed.drafts[1].programmatic_validation.schedule_check.errors.some((e) =>
        e.includes('before the delayed venue handover time 10:30')
      )
    ).toBe(true);
    expect(stressed.final_validation.is_valid).toBe(true);
    expect(stressed.final_status).toBe('approved');
    expect(stressed.last_stress_test?.resolved).toBe(true);
  });
});

describe('TRIAD Sample Session & Dual-Theme Chart Tokens', () => {
  it('builds a schema-valid 2-draft sample Corporate Event where Draft 1 shortfalls are resolved in Draft 2', () => {
    const sample = createSampleEventSession();

    expect(EventInputSchema.safeParse(sample.input).success).toBe(true);
    expect(MastermindOutputSchema.safeParse(sample.mastermind).success).toBe(true);
    expect(sample.drafts).toHaveLength(2);
    expect(sample.audits).toHaveLength(2);
    expect(WorkhorseOutputSchema.safeParse(sample.drafts[0].draft).success).toBe(true);
    expect(WorkhorseOutputSchema.safeParse(sample.drafts[1].draft).success).toBe(true);
    expect(AdvocateOutputSchema.safeParse(sample.audits[0].audit).success).toBe(true);
    expect(AdvocateOutputSchema.safeParse(sample.audits[1].audit).success).toBe(true);

    // Draft 1 has realistic Indian Corporate Event shortfalls caught by programmatic benchmarks
    const d1Bench = sample.drafts[0].programmatic_validation.domain_benchmarks;
    expect(d1Bench?.catering_shortfall_inr).toBe(12_000);
    expect(d1Bench?.contingency_shortfall_inr).toBe(10_000);
    expect(d1Bench?.missing_stage_buffers.length).toBeGreaterThanOrEqual(1);

    // Draft 2 resolves all shortfalls and passes programmatic + domain validation
    const d2Val = sample.final_validation;
    expect(d2Val.is_valid).toBe(true);
    expect(d2Val.budget_check.calculated_allocated_inr).toBe(246_000);
    expect(d2Val.budget_check.calculated_remaining_inr).toBe(4_000);
    expect(d2Val.domain_benchmarks?.catering_shortfall_inr).toBe(0);
    expect(d2Val.domain_benchmarks?.contingency_shortfall_inr).toBe(0);
    expect(d2Val.domain_benchmarks?.missing_stage_buffers).toHaveLength(0);
    expect(sample.final_status).toBe('approved');
  });

  it('returns distinct Light and Dark chart theme palettes with sufficient category colors', () => {
    const light = getChartTheme(false);
    const dark = getChartTheme(true);

    expect(light.isDark).toBe(false);
    expect(dark.isDark).toBe(true);
    expect(light.tooltipBg).not.toBe(dark.tooltipBg);
    expect(light.gridStroke).not.toBe(dark.gridStroke);
    expect(light.categoryColors.length).toBeGreaterThanOrEqual(6);
    expect(dark.categoryColors.length).toBeGreaterThanOrEqual(6);
  });
});


