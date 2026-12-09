import crypto from 'node:crypto';
import {
  AdvocateOutput,
  AuditRecord,
  DraftRecord,
  EventInput,
  EventInputSchema,
  EventPlanSession,
  ExecutionEvent,
  ExecutionEventType,
  FinalPlanStatus,
  MastermindOutput,
  ProgrammaticValidationResult,
  StressTestImpactSummary,
  StressTestScenario,
  WorkhorseOutput,
} from '../src/shared/types.ts';
import {
  compareDrafts,
  formatINR,
  formatIndianNumber,
  formatMinutesToTime,
  parseTimeToMinutes,
  validatePlanProgrammatically,
} from '../src/shared/validators.ts';
import { runAdvocateAuditAgent } from './agents/advocate.ts';
import { runMastermindAgent } from './agents/mastermind.ts';
import { runWorkhorseDraftAgent, runWorkhorseRevisionAgent } from './agents/workhorse.ts';
import { createLiveGeminiRunner, GeminiRunner } from './geminiClient.ts';

export const MAX_REVISIONS_AFTER_DRAFT_1 = 2;

export interface OrchestratorOptions {
  runner?: GeminiRunner;
  onEvent?: (event: ExecutionEvent) => void;
}

const STRESS_TEST_LABELS: Record<StressTestScenario, string> = {
  budget_cut_20: '-20% Budget Cut',
  guest_surge_30: '+30% Guest Surge',
  venue_delay_90: '-90 Min Venue Delay',
};

function createEvent(
  type: ExecutionEventType,
  agent: ExecutionEvent['agent'],
  message: string,
  draftVersion?: number,
  metadata?: Record<string, unknown>
): ExecutionEvent {
  return {
    id: crypto.randomUUID(),
    type,
    agent,
    timestamp: new Date().toISOString(),
    message,
    ...(draftVersion !== undefined ? { draft_version: draftVersion } : {}),
    ...(metadata ? { metadata } : {}),
  };
}

function hasCriticalOrModerateAuditIssues(audit: AdvocateOutput): boolean {
  if (audit.audit_status !== 'approved' || audit.approval_recommendation !== 'approve') {
    return true;
  }
  return audit.issues_found.some(
    (issue) => issue.severity === 'critical' || issue.severity === 'moderate'
  );
}

function hasCriticalAuditIssues(audit: AdvocateOutput): boolean {
  if (audit.audit_status === 'rejected' || audit.approval_recommendation === 'reject') {
    return true;
  }
  return audit.issues_found.some((issue) => issue.severity === 'critical');
}

function synthesizeCorrectionInstructions(
  audit: AdvocateOutput,
  validation: ProgrammaticValidationResult
): AdvocateOutput {
  const instructions = [...audit.correction_instructions];

  for (const err of validation.budget_check.errors) {
    instructions.push({
      target_section: 'budget',
      instruction: `Fix programmatic budget defect: ${err}`,
      priority: 'critical',
    });
  }

  for (const err of validation.schedule_check.errors) {
    instructions.push({
      target_section: 'schedule',
      instruction: `Fix programmatic schedule defect: ${err}`,
      priority: 'critical',
    });
  }

  if (instructions.length === 0 && hasCriticalOrModerateAuditIssues(audit)) {
    for (const issue of audit.issues_found) {
      const targetSection =
        issue.area === 'budget'
          ? 'budget'
          : issue.area === 'schedule'
            ? 'schedule'
            : issue.area === 'checklist'
              ? 'checklist'
              : 'assumptions';
      instructions.push({
        target_section: targetSection,
        instruction: `Resolve ${issue.severity} ${issue.area} issue: ${issue.description}`,
        priority: issue.severity === 'critical' ? 'critical' : 'high',
      });
    }
  }

  return {
    ...audit,
    audit_status:
      !validation.is_valid && audit.audit_status === 'approved'
        ? 'needs_revision'
        : audit.audit_status,
    approval_recommendation:
      !validation.is_valid && audit.approval_recommendation === 'approve'
        ? 'revise'
        : audit.approval_recommendation,
    correction_instructions: instructions,
  };
}

function determineFinalStatus(
  finalValidation: ProgrammaticValidationResult,
  latestAudit: AdvocateOutput
): { status: FinalPlanStatus; reason: string } {
  if (!finalValidation.is_valid) {
    return {
      status: 'unresolved',
      reason: `Programmatic validation failed with ${finalValidation.critical_errors.length} critical error(s): ${finalValidation.critical_errors[0]}`,
    };
  }

  if (hasCriticalAuditIssues(latestAudit)) {
    return {
      status: 'unresolved',
      reason: `Devil's Advocate flagged unresolved critical audit issue(s) after maximum revision attempts.`,
    };
  }

  if (
    latestAudit.audit_status === 'needs_revision' ||
    latestAudit.approval_recommendation === 'revise'
  ) {
    return {
      status: 'needs_attention',
      reason: `Plan passed mathematical budget and schedule validation, but Devil's Advocate recommends reviewing remaining operational notes.`,
    };
  }

  if (finalValidation.warnings.length > 0) {
    return {
      status: 'approved',
      reason: `Plan approved by Devil's Advocate and verified by independent budget and schedule validators (${finalValidation.warnings.length} advisory note(s)).`,
    };
  }

  return {
    status: 'approved',
    reason: `Plan approved by Devil's Advocate and verified by independent INR budget and schedule validators with zero critical issues.`,
  };
}

export async function orchestrateEventPlan(
  rawInput: EventInput,
  options: OrchestratorOptions = {}
): Promise<EventPlanSession> {
  const input = EventInputSchema.parse(rawInput);
  const runner = options.runner ?? createLiveGeminiRunner();
  const execution_log: ExecutionEvent[] = [];

  const emit = (
    type: ExecutionEventType,
    agent: ExecutionEvent['agent'],
    message: string,
    draftVersion?: number,
    metadata?: Record<string, unknown>
  ) => {
    const event = createEvent(type, agent, message, draftVersion, metadata);
    execution_log.push(event);
    options.onEvent?.(event);
    return event;
  };

  // =========================================================================
  // STAGE 1: AGENT 01 — MASTERMIND
  // =========================================================================
  emit(
    'mastermind_started',
    'mastermind',
    `Mastermind analyzing ${input.eventType} for ${input.guestCount} guests on ${input.eventDate} within ${formatINR(input.totalBudgetInr)}.`
  );

  const mastermind: MastermindOutput = await runMastermindAgent(input, runner);

  emit(
    'mastermind_completed',
    'mastermind',
    `Mastermind finalized strategic blueprint with ${mastermind.assigned_tasks.length} delegated tasks and ${mastermind.initial_risks.length} initial risk controls.`,
    undefined,
    {
      scale_tier: mastermind.event_analysis.scale_tier,
      delegated_tasks: mastermind.assigned_tasks.length,
      suggested_window: `${mastermind.planning_strategy.suggested_event_window.start_time}–${mastermind.planning_strategy.suggested_event_window.end_time}`,
    }
  );

  // =========================================================================
  // STAGE 2: AGENT 02 — WORKHORSE (DRAFT 1)
  // =========================================================================
  const drafts: DraftRecord[] = [];
  const audits: AuditRecord[] = [];

  emit(
    'workhorse_draft_started',
    'workhorse',
    `Workhorse generating Draft 1 (schedule, INR budget breakdown, and action checklist) from Mastermind strategy.`,
    1
  );

  let currentDraft: WorkhorseOutput = await runWorkhorseDraftAgent(input, mastermind, runner);
  let currentValidation = validatePlanProgrammatically(currentDraft, input);

  drafts.push({
    version: 1,
    created_at: new Date().toISOString(),
    draft: currentDraft,
    programmatic_validation: currentValidation,
    triggered_by_feedback: false,
  });

  emit(
    'workhorse_draft_completed',
    'workhorse',
    `Workhorse completed Draft 1: ${currentDraft.schedule.length} schedule blocks, ${formatINR(currentValidation.budget_check.calculated_allocated_inr)} allocated (${currentValidation.budget_check.utilization_percent}%), ${currentDraft.checklist.length} checklist tasks.`,
    1,
    {
      allocated_inr: currentValidation.budget_check.calculated_allocated_inr,
      programmatic_valid: currentValidation.is_valid,
      critical_errors: currentValidation.critical_errors.length,
    }
  );

  // =========================================================================
  // STAGE 3 & 4: DEVIL'S ADVOCATE AUDIT + REAL REVISION LOOP (MAX 2 REVISIONS)
  // =========================================================================
  let revisionCount = 0;
  let latestAudit: AdvocateOutput;

  while (true) {
    const draftVersion = drafts.length;

    emit(
      'advocate_audit_started',
      'advocate',
      `Devil's Advocate auditing Draft ${draftVersion} against budget cap (${formatINR(input.totalBudgetInr)}), Indian EventOps floors, and schedule integrity.`,
      draftVersion
    );

    const rawAudit = await runAdvocateAuditAgent({
      input,
      mastermind,
      draft: currentDraft,
      draftVersion,
      programmaticValidation: currentValidation,
      runner,
    });

    latestAudit = synthesizeCorrectionInstructions(rawAudit, currentValidation);

    audits.push({
      draft_version: draftVersion,
      audited_at: new Date().toISOString(),
      audit: latestAudit,
      programmatic_findings: [...currentValidation.critical_errors],
    });

    emit(
      'advocate_audit_completed',
      'advocate',
      `Devil's Advocate completed Audit ${draftVersion}: status "${latestAudit.audit_status}" with ${latestAudit.issues_found.length} finding(s) and ${latestAudit.correction_instructions.length} correction instruction(s).`,
      draftVersion,
      {
        audit_status: latestAudit.audit_status,
        approval_recommendation: latestAudit.approval_recommendation,
        issues_count: latestAudit.issues_found.length,
        instructions_count: latestAudit.correction_instructions.length,
      }
    );

    const requiresRevision =
      !currentValidation.is_valid || hasCriticalOrModerateAuditIssues(latestAudit);

    if (!requiresRevision) {
      break;
    }

    if (revisionCount >= MAX_REVISIONS_AFTER_DRAFT_1) {
      break;
    }

    revisionCount += 1;
    const nextDraftVersion = draftVersion + 1;

    emit(
      'revision_requested',
      'advocate',
      `Revision ${revisionCount} of ${MAX_REVISIONS_AFTER_DRAFT_1} requested: transmitting ${latestAudit.correction_instructions.length} structured correction instruction(s) to Workhorse.`,
      nextDraftVersion,
      {
        revision_number: revisionCount,
        instructions: latestAudit.correction_instructions.map((c) => c.instruction),
      }
    );

    emit(
      'workhorse_revision_started',
      'workhorse',
      `Workhorse applying Devil's Advocate feedback to generate Revised Draft ${nextDraftVersion}.`,
      nextDraftVersion
    );

    currentDraft = await runWorkhorseRevisionAgent({
      input,
      mastermind,
      previousDraft: currentDraft,
      advocateAudit: latestAudit,
      programmaticValidation: currentValidation,
      revisionNumber: revisionCount,
      runner,
    });

    currentValidation = validatePlanProgrammatically(currentDraft, input);

    drafts.push({
      version: nextDraftVersion,
      created_at: new Date().toISOString(),
      draft: currentDraft,
      programmatic_validation: currentValidation,
      triggered_by_feedback: true,
    });

    emit(
      'workhorse_revision_completed',
      'workhorse',
      `Workhorse completed Revised Draft ${nextDraftVersion}: ${formatINR(currentValidation.budget_check.calculated_allocated_inr)} allocated (${currentValidation.budget_check.utilization_percent}%), programmatic check ${currentValidation.is_valid ? 'passed' : 'flagged issues'}.`,
      nextDraftVersion,
      {
        allocated_inr: currentValidation.budget_check.calculated_allocated_inr,
        programmatic_valid: currentValidation.is_valid,
        critical_errors: currentValidation.critical_errors.length,
      }
    );
  }

  // =========================================================================
  // STAGE 5: FINAL AUTHORITATIVE PROGRAMMATIC VALIDATION GATE
  // =========================================================================
  const finalValidation = validatePlanProgrammatically(currentDraft, input);
  const { status: finalStatus, reason: finalStatusReason } = determineFinalStatus(
    finalValidation,
    latestAudit
  );

  emit(
    'validation_completed',
    'validator',
    `Final programmatic validation completed: status "${finalStatus}". ${finalStatusReason}`,
    drafts.length,
    {
      final_status: finalStatus,
      budget_valid: finalValidation.budget_check.is_valid,
      schedule_valid: finalValidation.schedule_check.is_valid,
      total_drafts: drafts.length,
      total_revisions: revisionCount,
    }
  );

  return {
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    model_used: runner.model,
    input,
    mastermind,
    drafts,
    audits,
    final_draft: currentDraft,
    final_validation: finalValidation,
    final_status: finalStatus,
    final_status_reason: finalStatusReason,
    revision_count: revisionCount,
    execution_log,
    completed_task_ids: [],
  };
}

// ============================================================================
// LIVE STRESS-TEST SIMULATOR ENGINE
// ============================================================================

function computeCompressedWindow(draft: WorkhorseOutput): {
  originalStart: string;
  originalEnd: string;
  delayedStart: string;
  fixedEnd: string;
} {
  const firstStart = draft.schedule[0]?.start_time ?? draft.event_window_assumption.start_time;
  const lastEnd =
    draft.schedule[draft.schedule.length - 1]?.end_time ?? draft.event_window_assumption.end_time;

  const startMin = parseTimeToMinutes(firstStart) ?? 9 * 60;
  const endMin = parseTimeToMinutes(lastEnd) ?? 17 * 60;

  // Delay start by 90 minutes while preserving the venue closing curfew (leave at least 60m window)
  const safeDelayedMin = Math.min(startMin + 90, Math.max(startMin, endMin - 60));

  return {
    originalStart: formatMinutesToTime(startMin),
    originalEnd: formatMinutesToTime(endMin),
    delayedStart: formatMinutesToTime(safeDelayedMin),
    fixedEnd: formatMinutesToTime(endMin),
  };
}

function validateCompressedWindowBounds(
  draft: WorkhorseOutput,
  delayedStart: string,
  fixedEnd: string
): string[] {
  const errors: string[] = [];
  const minStart = parseTimeToMinutes(delayedStart);
  const maxEnd = parseTimeToMinutes(fixedEnd);
  if (minStart === null || maxEnd === null) return errors;

  for (const item of draft.schedule) {
    const s = parseTimeToMinutes(item.start_time);
    const e = parseTimeToMinutes(item.end_time);
    if (s !== null && s < minStart) {
      errors.push(
        `Activity "${item.activity_name}" starts at ${item.start_time}, before the delayed venue handover time ${delayedStart}.`
      );
    }
    if (e !== null && e > maxEnd) {
      errors.push(
        `Activity "${item.activity_name}" ends at ${item.end_time}, past the fixed venue curfew ${fixedEnd}.`
      );
    }
  }
  return errors;
}

export async function runStressTestSimulation(params: {
  session: EventPlanSession;
  scenario: StressTestScenario;
  options?: OrchestratorOptions;
}): Promise<EventPlanSession> {
  const { session, scenario, options = {} } = params;
  const runner = options.runner ?? createLiveGeminiRunner();
  const label = STRESS_TEST_LABELS[scenario];

  const execution_log: ExecutionEvent[] = [...session.execution_log];
  const drafts: DraftRecord[] = [...session.drafts];
  const audits: AuditRecord[] = [...session.audits];
  const baselineDraft = session.final_draft;

  const emit = (
    type: ExecutionEventType,
    agent: ExecutionEvent['agent'],
    message: string,
    draftVersion?: number,
    metadata?: Record<string, unknown>
  ) => {
    const event = createEvent(type, agent, message, draftVersion, metadata);
    execution_log.push(event);
    options.onEvent?.(event);
    return event;
  };

  let stressedInput: EventInput = { ...session.input };
  let beforeConstraint = '';
  let afterConstraint = '';
  let disruptionPrompt = '';
  let compressedWindow: ReturnType<typeof computeCompressedWindow> | null = null;

  if (scenario === 'budget_cut_20') {
    const cutBudget = Math.max(1000, Math.round(session.input.totalBudgetInr * 0.8));
    beforeConstraint = `${formatINR(session.input.totalBudgetInr)} budget cap`;
    afterConstraint = `${formatINR(cutBudget)} budget cap (-20%)`;
    stressedInput = { ...session.input, totalBudgetInr: cutBudget };
    disruptionPrompt = `DISRUPTION: -20% BUDGET CUT. Maximum budget dropped from ${formatINR(session.input.totalBudgetInr)} to ${formatINR(cutBudget)} (reduction of ${formatINR(session.input.totalBudgetInr - cutBudget)}). You MUST trim non-essential/discretionary categories, keep >=10% contingency (${formatINR(Math.round(cutBudget * 0.1))}), protect per-guest catering as much as possible, and keep total_allocated <= ${formatINR(cutBudget)}.`;
  } else if (scenario === 'guest_surge_30') {
    const surgedGuests = Math.ceil(session.input.guestCount * 1.3);
    beforeConstraint = `${formatIndianNumber(session.input.guestCount)} guests`;
    afterConstraint = `${formatIndianNumber(surgedGuests)} guests (+30%, same ${formatINR(session.input.totalBudgetInr)} cap)`;
    stressedInput = { ...session.input, guestCount: surgedGuests };
    disruptionPrompt = `DISRUPTION: +30% GUEST SURGE. Attendance surged from ${session.input.guestCount} to ${surgedGuests} guests under the SAME ${formatINR(session.input.totalBudgetInr)} budget cap. You MUST reallocate budget from discretionary decor/stage extras into Catering & Hospitality, Registration Desk capacity, and Security & Crowd Control, while keeping >=10% contingency and total_allocated <= ${formatINR(session.input.totalBudgetInr)}.`;
  } else {
    compressedWindow = computeCompressedWindow(baselineDraft);
    beforeConstraint = `${compressedWindow.originalStart}–${compressedWindow.originalEnd} window`;
    afterConstraint = `${compressedWindow.delayedStart}–${compressedWindow.fixedEnd} compressed window (-90m)`;
    disruptionPrompt = `DISRUPTION: -90 MIN VENUE DELAY. Venue access is delayed by 90 minutes while the closing curfew stays fixed. Every single schedule activity MUST fit strictly inside ${compressedWindow.delayedStart} to ${compressedWindow.fixedEnd} (updating event_window_assumption to ${compressedWindow.delayedStart}–${compressedWindow.fixedEnd}), with ZERO overlaps, exact durations, shortened transitions/sessions where needed, and retained setup + teardown blocks.`;
  }

  emit(
    'stress_test_started',
    'system',
    `Stress-Test Simulator triggered "${label}": ${beforeConstraint} → ${afterConstraint}.`,
    drafts.length,
    { scenario, beforeConstraint, afterConstraint }
  );

  // Step 1: Evaluate existing draft under NEW disrupted constraints
  const preStressValidation = validatePlanProgrammatically(baselineDraft, stressedInput);
  if (compressedWindow) {
    const windowErrors = validateCompressedWindowBounds(
      baselineDraft,
      compressedWindow.delayedStart,
      compressedWindow.fixedEnd
    );
    if (windowErrors.length > 0) {
      preStressValidation.schedule_check.errors.push(...windowErrors);
      preStressValidation.critical_errors.push(...windowErrors);
      preStressValidation.schedule_check.is_valid = false;
      preStressValidation.is_valid = false;
    }
  }

  // Step 2: Devil's Advocate audits the baseline draft against the disruption
  const auditDraftVersion = drafts.length;
  emit(
    'advocate_audit_started',
    'advocate',
    `Devil's Advocate re-auditing Draft ${auditDraftVersion} under "${label}" constraints (${afterConstraint}).`,
    auditDraftVersion
  );

  const rawStressAudit = await runAdvocateAuditAgent({
    input: stressedInput,
    mastermind: session.mastermind,
    draft: baselineDraft,
    draftVersion: auditDraftVersion,
    programmaticValidation: preStressValidation,
    runner,
    disruptionContext: disruptionPrompt,
  });

  const stressAudit = synthesizeCorrectionInstructions(rawStressAudit, preStressValidation);
  audits.push({
    draft_version: auditDraftVersion,
    audited_at: new Date().toISOString(),
    audit: stressAudit,
    programmatic_findings: [...preStressValidation.critical_errors],
    stress_test_scenario: scenario,
  });

  emit(
    'advocate_audit_completed',
    'advocate',
    `Devil's Advocate completed stress-test audit: ${stressAudit.issues_found.length} impact finding(s), ${stressAudit.correction_instructions.length} correction instruction(s).`,
    auditDraftVersion,
    { scenario, audit_status: stressAudit.audit_status }
  );

  // Step 3: Workhorse revises the plan to absorb the disruption
  const nextDraftVersion = drafts.length + 1;
  emit(
    'revision_requested',
    'advocate',
    `Transmitting ${stressAudit.correction_instructions.length} disruption recovery instruction(s) to Workhorse for Draft ${nextDraftVersion}.`,
    nextDraftVersion,
    { scenario }
  );

  emit(
    'workhorse_revision_started',
    'workhorse',
    `Workhorse generating recovery Draft ${nextDraftVersion} for "${label}".`,
    nextDraftVersion
  );

  let revisedDraft = await runWorkhorseRevisionAgent({
    input: stressedInput,
    mastermind: session.mastermind,
    previousDraft: baselineDraft,
    advocateAudit: stressAudit,
    programmaticValidation: preStressValidation,
    revisionNumber: nextDraftVersion - 1,
    runner,
    disruptionInstruction: disruptionPrompt,
  });

  let revisedValidation = validatePlanProgrammatically(revisedDraft, stressedInput);
  if (compressedWindow) {
    const windowErrors = validateCompressedWindowBounds(
      revisedDraft,
      compressedWindow.delayedStart,
      compressedWindow.fixedEnd
    );
    if (windowErrors.length > 0) {
      revisedValidation.schedule_check.errors.push(...windowErrors);
      revisedValidation.critical_errors.push(...windowErrors);
      revisedValidation.schedule_check.is_valid = false;
      revisedValidation.is_valid = false;
    }
  }

  drafts.push({
    version: nextDraftVersion,
    created_at: new Date().toISOString(),
    draft: revisedDraft,
    programmatic_validation: revisedValidation,
    triggered_by_feedback: true,
    stress_test_scenario: scenario,
  });

  emit(
    'workhorse_revision_completed',
    'workhorse',
    `Workhorse completed recovery Draft ${nextDraftVersion}: ${formatINR(revisedValidation.budget_check.calculated_allocated_inr)} allocated (${revisedValidation.budget_check.utilization_percent}%), programmatic check ${revisedValidation.is_valid ? 'passed' : 'flagged issues'}.`,
    nextDraftVersion,
    {
      scenario,
      allocated_inr: revisedValidation.budget_check.calculated_allocated_inr,
      programmatic_valid: revisedValidation.is_valid,
    }
  );

  // If recovery Draft still has programmatic errors, run one targeted second recovery pass
  let latestValidation = revisedValidation;
  let latestAuditForStatus: AdvocateOutput = {
    ...stressAudit,
    audit_status: revisedValidation.is_valid ? 'approved' : 'needs_revision',
    approval_recommendation: revisedValidation.is_valid ? 'approve' : 'revise',
    issues_found: revisedValidation.is_valid ? [] : stressAudit.issues_found,
  };

  if (!revisedValidation.is_valid) {
    const retryVersion = drafts.length + 1;
    const retryAudit = synthesizeCorrectionInstructions(
      {
        ...stressAudit,
        audit_status: 'needs_revision',
        approval_recommendation: 'revise',
      },
      revisedValidation
    );

    emit(
      'workhorse_revision_started',
      'workhorse',
      `Workhorse executing secondary recovery pass (Draft ${retryVersion}) to clear remaining programmatic defects.`,
      retryVersion
    );

    revisedDraft = await runWorkhorseRevisionAgent({
      input: stressedInput,
      mastermind: session.mastermind,
      previousDraft: revisedDraft,
      advocateAudit: retryAudit,
      programmaticValidation: revisedValidation,
      revisionNumber: retryVersion - 1,
      runner,
      disruptionInstruction: disruptionPrompt,
    });

    latestValidation = validatePlanProgrammatically(revisedDraft, stressedInput);
    if (compressedWindow) {
      const windowErrors = validateCompressedWindowBounds(
        revisedDraft,
        compressedWindow.delayedStart,
        compressedWindow.fixedEnd
      );
      if (windowErrors.length > 0) {
        latestValidation.schedule_check.errors.push(...windowErrors);
        latestValidation.critical_errors.push(...windowErrors);
        latestValidation.schedule_check.is_valid = false;
        latestValidation.is_valid = false;
      }
    }

    drafts.push({
      version: retryVersion,
      created_at: new Date().toISOString(),
      draft: revisedDraft,
      programmatic_validation: latestValidation,
      triggered_by_feedback: true,
      stress_test_scenario: scenario,
    });

    emit(
      'workhorse_revision_completed',
      'workhorse',
      `Workhorse completed secondary recovery Draft ${retryVersion}: programmatic check ${latestValidation.is_valid ? 'passed' : 'still unresolved'}.`,
      retryVersion
    );

    latestAuditForStatus = {
      ...retryAudit,
      audit_status: latestValidation.is_valid ? 'approved' : 'needs_revision',
      approval_recommendation: latestValidation.is_valid ? 'approve' : 'revise',
      issues_found: latestValidation.is_valid ? [] : retryAudit.issues_found,
    };
  }

  const { status: finalStatus, reason: finalStatusReason } = determineFinalStatus(
    latestValidation,
    latestAuditForStatus
  );

  // Build structured Impact & Trade-off Summary comparing baseline vs recovered draft
  const diff = compareDrafts(baselineDraft, revisedDraft);
  const categoriesTrimmed = diff.categoryDiffs
    .filter((c) => c.deltaInr !== 0)
    .sort((a, b) => a.deltaInr - b.deltaInr)
    .map((c) => ({
      category: c.category,
      before_inr: c.draft1Inr,
      after_inr: c.finalInr,
      delta_inr: c.deltaInr,
    }));

  const scheduleChanges = diff.changedScheduleActivities.map((c) => ({
    activity_name: c.activity_name,
    before_window: c.draft1Window,
    after_window: c.finalWindow,
  }));

  const tradeOffs: string[] = [];
  if (diff.budgetAllocatedDeltaInr !== 0) {
    tradeOffs.push(
      `Total allocation adjusted by ${diff.budgetAllocatedDeltaInr > 0 ? '+' : ''}${formatINR(diff.budgetAllocatedDeltaInr)} to ${formatINR(latestValidation.budget_check.calculated_allocated_inr)} (${latestValidation.budget_check.utilization_percent}% utilization).`
    );
  }
  const biggestTrim = categoriesTrimmed.find((c) => c.delta_inr < 0);
  if (biggestTrim) {
    tradeOffs.push(
      `Largest reduction: ${biggestTrim.category} trimmed by ${formatINR(Math.abs(biggestTrim.delta_inr))} (${formatINR(biggestTrim.before_inr)} → ${formatINR(biggestTrim.after_inr)}).`
    );
  }
  const biggestBoost = [...categoriesTrimmed].reverse().find((c) => c.delta_inr > 0);
  if (biggestBoost) {
    tradeOffs.push(
      `Reallocated +${formatINR(biggestBoost.delta_inr)} into ${biggestBoost.category} to absorb operational pressure.`
    );
  }
  if (scheduleChanges.length > 0) {
    tradeOffs.push(
      `${scheduleChanges.length} schedule block(s) shifted or compressed (${revisedDraft.event_window_assumption.start_time}–${revisedDraft.event_window_assumption.end_time}).`
    );
  }
  if (latestValidation.domain_benchmarks?.catering_shortfall_inr) {
    tradeOffs.push(
      `Catering stands at ${formatINR(latestValidation.domain_benchmarks.actual_catering_per_guest_inr)}/guest under stressed constraints.`
    );
  }
  if (tradeOffs.length === 0) {
    tradeOffs.push('Plan absorbed the disruption while preserving validated allocations and timeline integrity.');
  }

  const impactSummary: StressTestImpactSummary = {
    id: crypto.randomUUID(),
    scenario,
    label,
    triggered_at: new Date().toISOString(),
    before_constraint: beforeConstraint,
    after_constraint: afterConstraint,
    budget_delta_inr: diff.budgetAllocatedDeltaInr,
    categories_trimmed: categoriesTrimmed,
    schedule_changes: scheduleChanges,
    trade_offs: tradeOffs,
    resolved: latestValidation.is_valid,
    final_status: finalStatus,
  };

  emit(
    'validation_completed',
    'validator',
    `Stress-test "${label}" validation finished: status "${finalStatus}". ${finalStatusReason}`,
    drafts.length,
    { scenario, final_status: finalStatus, resolved: latestValidation.is_valid }
  );

  emit(
    'stress_test_completed',
    'system',
    `Disruption "${label}" complete: ${tradeOffs[0]}`,
    drafts.length,
    { scenario, resolved: latestValidation.is_valid }
  );

  return {
    ...session,
    input: stressedInput,
    drafts,
    audits,
    final_draft: revisedDraft,
    final_validation: latestValidation,
    final_status: finalStatus,
    final_status_reason: finalStatusReason,
    revision_count: session.revision_count + (drafts.length - session.drafts.length),
    execution_log,
    schedule_window_override: undefined,
    last_stress_test: impactSummary,
    stress_test_history: [impactSummary, ...(session.stress_test_history ?? [])].slice(0, 10),
  };
}
