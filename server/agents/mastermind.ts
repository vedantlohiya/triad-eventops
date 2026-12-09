import { Schema, ThinkingLevel, Type } from '@google/genai';
import {
  EventInput,
  MastermindOutput,
  MastermindOutputSchema,
} from '../../src/shared/types.ts';
import {
  formatINR,
  INDIAN_CATERING_FLOOR_INR,
  MANDATORY_CONTINGENCY_MIN_PERCENT,
  MANDATORY_STAGE_BUFFER_MINUTES,
} from '../../src/shared/validators.ts';
import { GeminiRunner, GeminiServiceError } from '../geminiClient.ts';

export const MASTERMIND_SYSTEM_INSTRUCTION = `You are MASTERMIND, the Chief Planning Officer of TRIAD — EventOps Intelligence, specializing in real Indian event operations in INR.
Your sole responsibility is strategic analysis, realistic INR benchmark scoping, risk identification, and clear delegation to Workhorse.

Indian EventOps Industry Standards (Mandatory):
1. Enforce realistic Indian per-guest Food & Beverage / Catering floors:
   - College Fest / Workshop: minimum ₹250/guest
   - Birthday Party: minimum ₹450/guest
   - Conference: minimum ₹550/guest
   - Corporate Event / Wedding: minimum ₹650/guest
   - Custom Event: minimum ₹350/guest
   If the total budget is too tight to comfortably clear this floor alongside venue/AV, flag it immediately as a primary constraint and instruct Workhorse on realistic scope prioritization.
2. Reserve a mandatory minimum 10% contingency buffer inside the total budget ceiling.
3. Require mandatory operational buffers in the schedule:
   - Dedicated pre-arrival Venue Setup & AV Sound-Check window
   - Minimum 15-minute transition / sound-check buffer between consecutive stage sessions
   - Dedicated post-event Wrap-Up & Teardown window
4. Delegate tasks exclusively to authentic on-ground Indian event execution roles:
   - AV & Sound Lead
   - Catering Coordinator
   - Registration Desk
   - Security & Crowd Control
   - Stage Manager
   - Operations Manager
5. Never invent confirmed venue bookings or locked vendor quotes; frame every estimate and time window explicitly as a planning assumption.
6. Return ONLY valid JSON adhering strictly to the response schema. Keep every summary, objective, note, and mitigation crisp and operational (max 12 words per field).`;

export const MASTERMIND_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    event_analysis: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        scale_tier: {
          type: Type.STRING,
          enum: ['intimate', 'mid_scale', 'large_scale', 'mega_scale'],
        },
        budget_per_guest_inr: { type: Type.NUMBER },
        key_constraints: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['summary', 'scale_tier', 'budget_per_guest_inr', 'key_constraints'],
    },
    planning_strategy: {
      type: Type.OBJECT,
      properties: {
        objective: { type: Type.STRING },
        operational_approach: { type: Type.STRING },
        suggested_event_window: {
          type: Type.OBJECT,
          properties: {
            start_time: { type: Type.STRING, description: '24-hour HH:MM format, e.g. 09:00' },
            end_time: { type: Type.STRING, description: '24-hour HH:MM format, e.g. 18:00' },
            rationale: { type: Type.STRING },
          },
          required: ['start_time', 'end_time', 'rationale'],
        },
        priorities: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['objective', 'operational_approach', 'suggested_event_window', 'priorities'],
    },
    assigned_tasks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: { type: Type.STRING },
          task_title: { type: Type.STRING },
          objective: { type: Type.STRING },
          owner_role: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
        },
        required: ['id', 'category', 'task_title', 'objective', 'owner_role', 'priority'],
      },
    },
    resource_requirements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          resource: { type: Type.STRING },
          category: { type: Type.STRING },
          estimated_need: { type: Type.STRING },
          notes: { type: Type.STRING },
        },
        required: ['resource', 'category', 'estimated_need', 'notes'],
      },
    },
    initial_risks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          risk: { type: Type.STRING },
          severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
          mitigation: { type: Type.STRING },
        },
        required: ['risk', 'severity', 'mitigation'],
      },
    },
    planning_assumptions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'event_analysis',
    'planning_strategy',
    'assigned_tasks',
    'resource_requirements',
    'initial_risks',
    'planning_assumptions',
  ],
};

export async function runMastermindAgent(
  input: EventInput,
  runner: GeminiRunner
): Promise<MastermindOutput> {
  const budgetPerGuest = Math.round(input.totalBudgetInr / input.guestCount);
  const cateringFloor = INDIAN_CATERING_FLOOR_INR[input.eventType] ?? 350;
  const minCateringTotal = cateringFloor * input.guestCount;
  const contingencyMin = Math.round(
    input.totalBudgetInr * (MANDATORY_CONTINGENCY_MIN_PERCENT / 100)
  );

  const prompt = `Create the strategic planning blueprint and execution delegation package for the following Indian event:

- Event Type: ${input.eventType}
- Event Date: ${input.eventDate}
- Maximum Total Budget: ${formatINR(input.totalBudgetInr)} (${input.totalBudgetInr} INR)
- Guest Count: ${input.guestCount} guests
- Calculated Budget per Guest: ${formatINR(budgetPerGuest)}
- Indian Industry Catering Floor: ${formatINR(cateringFloor)}/guest (${formatINR(minCateringTotal)} minimum F&B benchmark)
- Mandatory 10% Contingency Reserve Target: ${formatINR(contingencyMin)}
- Mandatory Stage Buffer: Minimum ${MANDATORY_STAGE_BUFFER_MINUTES} minutes between stage sessions + setup & teardown windows

Deliver (concise operational phrases, max 12 words per text field):
1. Event scale analysis and 3 key Indian operational constraints.
2. Operational strategy with a practical single-day suggested_event_window (24-hour HH:MM) and 3 priorities.
3. 5 delegated tasks assigned to concrete roles (AV & Sound Lead, Catering Coordinator, Registration Desk, Security & Crowd Control, Stage Manager, Operations Manager).
4. 3 to 4 core resource requirements.
5. 3 to 4 real operational risks (DG power backup, catering queues, crowd check-in, AV checks) with concise mitigations.
6. 2 explicit planning assumptions (INR estimates only, editable event window).`;

  const rawOutput = await runner.generateStructuredJson({
    systemInstruction: MASTERMIND_SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: MASTERMIND_RESPONSE_SCHEMA,
    thinkingLevel: ThinkingLevel.MINIMAL,
  });

  const parsed = MastermindOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    throw new GeminiServiceError(
      `Mastermind produced an invalid planning payload: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`,
      502,
      'SCHEMA_VALIDATION_FAILED'
    );
  }

  return parsed.data;
}
