import { Schema, ThinkingLevel, Type } from '@google/genai';
import {
  AdvocateOutput,
  AdvocateOutputSchema,
  EventInput,
  MastermindOutput,
  ProgrammaticValidationResult,
  WorkhorseOutput,
} from '../../src/shared/types.ts';
import {
  formatINR,
  INDIAN_CATERING_FLOOR_INR,
  MANDATORY_CONTINGENCY_MIN_PERCENT,
  MANDATORY_STAGE_BUFFER_MINUTES,
} from '../../src/shared/validators.ts';
import { GeminiRunner, GeminiServiceError } from '../geminiClient.ts';

export const ADVOCATE_SYSTEM_INSTRUCTION = `You are DEVIL'S ADVOCATE, the strict, analytical Independent Quality and Risk Auditor of TRIAD — EventOps Intelligence.
Your job is to rigorously audit Workhorse's draft plan against the user's original constraints, deterministic financial/schedule checks, and authentic Indian event-operations benchmarks.

Strict Audit Discipline:
1. NEVER approve a plan if the programmatic validator reports ANY critical error (budget overspend, arithmetic mismatch, negative values, schedule overlap, invalid duration, wrong date). Set audit_status to "needs_revision" or "rejected" and cite exact numbers.
2. STRICT INDIAN EVENTOPS BENCHMARKS — YOU MUST FLAG AND REQUEST REVISION ("needs_revision") IF:
   - Food & Beverage / Catering drops below the Indian per-guest floor (₹250/guest for College Fests/Workshops, ₹450/guest for Birthday Parties, ₹550/guest for Conferences, ₹650/guest for Corporate Events/Weddings) AND total budget is sufficient to reallocate from discretionary categories — cite the EXACT INR per-guest gap and total INR shortfall!
   - Contingency reserve is below the mandatory 10% floor — cite the EXACT INR shortfall needed to reach 10%!
   - Consecutive stage sessions run back-to-back with less than a 15-minute transition / sound-check buffer, or setup/teardown windows are missing — cite the EXACT activity names and minute gap!
   - Key execution roles (AV & Sound Lead, Catering Coordinator, Registration Desk, Security & Crowd Control, Stage Manager) or realistic T-minus pre-event deadlines (T-14, T-7, T-1) are missing.
3. Every correction_instruction must be concrete and quantitative (e.g., "Reduce Decor by ₹18,000 and reallocate ₹12,000 to Catering to reach ₹650/guest and ₹6,000 to Contingency to hit 10%").
4. Be honest and objective: if a draft genuinely passes programmatic validation, satisfies the catering floor (or documents an unavoidable low-budget cap honestly), holds >=10% contingency, maintains >=15m stage buffers, and has complete role-owned T-minus tasks, honestly set audit_status to "approved" and approval_recommendation to "approve".
5. Keep every finding, risk impact, mitigation, and correction instruction sharp and concise (max 14 words each).`;

export const ADVOCATE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    audit_status: {
      type: Type.STRING,
      enum: ['approved', 'needs_revision', 'rejected'],
    },
    issues_found: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          severity: { type: Type.STRING, enum: ['critical', 'moderate', 'minor'] },
          area: {
            type: Type.STRING,
            enum: ['budget', 'schedule', 'checklist', 'risk', 'requirements'],
          },
          description: { type: Type.STRING },
        },
        required: ['severity', 'area', 'description'],
      },
    },
    budget_issues: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    schedule_conflicts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    missing_tasks: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    risk_assessment: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          risk: { type: Type.STRING },
          severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
          impact: { type: Type.STRING },
          mitigation: { type: Type.STRING },
        },
        required: ['risk', 'severity', 'impact', 'mitigation'],
      },
    },
    correction_instructions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          target_section: {
            type: Type.STRING,
            enum: ['budget', 'schedule', 'checklist', 'assumptions'],
          },
          instruction: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ['critical', 'high', 'medium'] },
        },
        required: ['target_section', 'instruction', 'priority'],
      },
    },
    approval_recommendation: {
      type: Type.STRING,
      enum: ['approve', 'revise', 'reject'],
    },
  },
  required: [
    'audit_status',
    'issues_found',
    'budget_issues',
    'schedule_conflicts',
    'missing_tasks',
    'risk_assessment',
    'correction_instructions',
    'approval_recommendation',
  ],
};

export async function runAdvocateAuditAgent(params: {
  input: EventInput;
  mastermind: MastermindOutput;
  draft: WorkhorseOutput;
  draftVersion: number;
  programmaticValidation: ProgrammaticValidationResult;
  runner: GeminiRunner;
  disruptionContext?: string;
}): Promise<AdvocateOutput> {
  const {
    input,
    mastermind,
    draft,
    draftVersion,
    programmaticValidation,
    runner,
    disruptionContext,
  } = params;

  const cateringFloor = INDIAN_CATERING_FLOOR_INR[input.eventType] ?? 350;
  const minContingency = Math.round(
    input.totalBudgetInr * (MANDATORY_CONTINGENCY_MIN_PERCENT / 100)
  );

  const prompt = `Conduct a strict, analytical Indian EventOps quality, financial, schedule, and risk audit of Workhorse Draft ${draftVersion}.

CURRENT USER CONSTRAINTS:
- Event Type: ${input.eventType}
- Event Date: ${input.eventDate}
- Maximum Budget: ${formatINR(input.totalBudgetInr)} (${input.totalBudgetInr} INR)
- Number of Guests: ${input.guestCount} guests
- Required Catering Floor: ${formatINR(cateringFloor)}/guest (${formatINR(cateringFloor * input.guestCount)} total)
- Mandatory 10% Contingency Minimum: ${formatINR(minContingency)}
- Mandatory Stage Buffer: >= ${MANDATORY_STAGE_BUFFER_MINUTES} minutes between stage sessions + setup & teardown windows
${disruptionContext ? `\nLIVE STRESS-TEST DISRUPTION CONTEXT:\n${disruptionContext}\n` : ''}
INDEPENDENT PROGRAMMATIC VALIDATOR & INDIAN BENCHMARK FINDINGS:
${JSON.stringify(programmaticValidation)}

MASTERMIND PRIORITIES & RISKS:
${JSON.stringify({
  priorities: mastermind.planning_strategy.priorities,
  initial_risks: mastermind.initial_risks.map((r) => r.risk),
})}

WORKHORSE DRAFT ${draftVersion} UNDER AUDIT:
${JSON.stringify(draft)}

AUDIT CHECKLIST (concise quantitative phrases, max 14 words per item):
1. Budget Integrity: Total <= ${formatINR(input.totalBudgetInr)}, exact math, >=10% contingency (${formatINR(minContingency)}), catering >= ${formatINR(cateringFloor)}/guest. Cite exact INR shortfalls if violated.
2. Schedule Buffers & Conflicts: Zero overlaps, exact durations, setup & teardown windows, >=15m buffers between stage sessions.
3. Role Ownership & T-Minus Tasks: Verify core roles (AV & Sound Lead, Catering Coordinator, Registration Desk, Security & Crowd Control, Stage Manager) and T-14/T-7/T-1/Event Day deadlines.
4. Risk Assessment: Return 3 concise operational risks with impact and mitigation.
5. Verdict: Issue concrete correction_instructions and recommend "revise" whenever critical/moderate defects or benchmark shortfalls exist; recommend "approve" only when genuinely field-ready.`;

  const rawOutput = await runner.generateStructuredJson({
    systemInstruction: ADVOCATE_SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: ADVOCATE_RESPONSE_SCHEMA,
    thinkingLevel: ThinkingLevel.MINIMAL,
  });

  const parsed = AdvocateOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    throw new GeminiServiceError(
      `Devil's Advocate audit failed schema validation: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`,
      502,
      'SCHEMA_VALIDATION_FAILED'
    );
  }

  return parsed.data;
}
