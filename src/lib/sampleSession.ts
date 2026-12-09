import {
  AdvocateOutput,
  EventInput,
  EventPlanSession,
  ExecutionEvent,
  MastermindOutput,
  WorkhorseOutput,
} from '../shared/types.ts';
import { validatePlanProgrammatically } from '../shared/validators.ts';

function getFutureIsoDate(daysFromToday: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysFromToday);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function offsetIsoDate(baseDate: string, deltaDays: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function createSampleEventSession(): EventPlanSession {
  const eventDate = getFutureIsoDate(30);
  const tMinus14 = offsetIsoDate(eventDate, -14);
  const tMinus7 = offsetIsoDate(eventDate, -7);
  const tMinus1 = offsetIsoDate(eventDate, -1);
  const tPlus1 = offsetIsoDate(eventDate, 1);

  const input: EventInput = {
    eventType: 'Corporate Event',
    eventDate,
    totalBudgetInr: 250_000,
    guestCount: 120,
  };

  const mastermind: MastermindOutput = {
    event_analysis: {
      summary:
        'Mid-scale single-day Corporate Event for 120 attendees in India within a hard ₹2,50,000 budget ceiling (₹2,083/guest). Prioritizes ₹650+/guest F&B quality, reliable ballroom AV with DG backup, mandatory 10% contingency (₹25,000), and >=15-minute stage transition buffers.',
      scale_tier: 'mid_scale',
      budget_per_guest_inr: 2083,
      key_constraints: [
        'Strict ₹2,50,000 hard budget cap including ₹25,000 (10%) contingency reserve.',
        'Minimum ₹650/guest Corporate Event catering floor (₹78,000 minimum F&B benchmark).',
        'Dedicated pre-arrival AV sound check, >=15-minute stage buffers, and post-event teardown.',
      ],
    },
    planning_strategy: {
      objective:
        'Deliver a punctual, zero-conflict 120-guest corporate summit with verified INR allocations and resilient on-ground staffing.',
      operational_approach:
        'Use a pre-equipped hotel ballroom to control AV rigging overhead, operate dual buffet counters for rapid lunch turnover, and lock T-14/T-7/T-1 vendor readiness milestones.',
      suggested_event_window: {
        start_time: '08:30',
        end_time: '17:30',
        rationale: 'Standard Indian corporate conference day including setup and teardown windows.',
      },
      priorities: [
        'Clear ₹650/guest catering floor while keeping total allocation <= ₹2,50,000',
        'Lock 10% contingency reserve (₹25,000)',
        'Enforce >=15-minute stage sound-check/changeover buffers between sessions',
      ],
    },
    assigned_tasks: [
      {
        id: 'mm-1',
        category: 'Venue & Power',
        task_title: 'Confirm ballroom layout, theatre seating & DG power backup',
        objective: 'Ensure 140-seat floor capacity and zero power cut risk.',
        owner_role: 'Operations Manager',
        priority: 'high',
      },
      {
        id: 'mm-2',
        category: 'Hospitality',
        task_title: 'Lock veg/non-veg buffet menu and dual-counter service plan',
        objective: 'Serve 120 guests within 75 minutes without queue bottlenecks.',
        owner_role: 'Catering Coordinator',
        priority: 'high',
      },
      {
        id: 'mm-3',
        category: 'AV & Sound',
        task_title: 'Configure LED backdrop, lapel/handheld mics & backup switcher',
        objective: 'Complete full line-check 60 minutes before doors open.',
        owner_role: 'AV & Sound Lead',
        priority: 'high',
      },
      {
        id: 'mm-4',
        category: 'Check-In',
        task_title: 'Deploy two-lane QR badge registration & welcome kits',
        objective: 'Process 120 arrivals under 25 minutes.',
        owner_role: 'Registration Desk',
        priority: 'medium',
      },
      {
        id: 'mm-5',
        category: 'Crowd Control',
        task_title: 'Coordinate lobby signage, VIP escort & fire-exit briefing',
        objective: 'Maintain clear aisles and safe ballroom egress.',
        owner_role: 'Security & Crowd Control',
        priority: 'medium',
      },
    ],
    resource_requirements: [
      {
        resource: 'Pre-equipped Hotel Ballroom (150-pax theatre capacity)',
        category: 'Venue',
        estimated_need: 'Full-day 08:00–18:00 slot',
        notes: 'Planning estimate only; availability unconfirmed.',
      },
      {
        resource: 'Dual-Counter Buffet & High-Tea Catering',
        category: 'Catering & Hospitality',
        estimated_need: '120 pax + 10 crew meals',
        notes: 'Benchmark >= ₹650/guest.',
      },
      {
        resource: 'PA System, 4 Wireless Mics, Podium & Projection Rig',
        category: 'AV & Technical Production',
        estimated_need: '1 main stage + dedicated sound technician',
        notes: 'Includes spare handheld mic and UPS backup.',
      },
    ],
    initial_risks: [
      {
        risk: 'Catering queue congestion during lunch hour',
        severity: 'high',
        mitigation: 'Mandate two mirror buffet lines and staggered table release.',
      },
      {
        risk: 'Wireless mic dropouts or HDMI handshake failure during keynote',
        severity: 'high',
        mitigation: 'Run T-1 tech rehearsal and keep wired podium backup mic live.',
      },
      {
        risk: 'Late vendor load-in delaying doors-open schedule',
        severity: 'medium',
        mitigation: 'Schedule 08:30–09:30 pre-arrival load-in and T-1 equipment drop.',
      },
    ],
    planning_assumptions: [
      'All INR figures are planning estimates based on Indian Tier-1/Tier-2 corporate benchmarks, not confirmed vendor quotations.',
      '08:30–17:30 event window is an editable planning assumption.',
    ],
  };

  // Draft 1 intentionally has a realistic benchmark shortfall caught by Devil's Advocate
  // (Catering ₹66,000 = ₹550/guest vs ₹650 floor; Contingency ₹15,000 = 6% vs 10% floor)
  const draft1: WorkhorseOutput = {
    event_window_assumption: {
      start_time: '08:30',
      end_time: '17:30',
      rationale: 'Standard single-day corporate conference window.',
    },
    schedule: [
      {
        id: 's1',
        activity_name: 'Venue Setup & AV Sound Check',
        event_date: eventDate,
        start_time: '08:30',
        end_time: '09:30',
        duration_minutes: 60,
        description: 'Stage lighting check, wireless mic line-check, and registration desk boot-up.',
        responsible_role: 'AV & Sound Lead',
      },
      {
        id: 's2',
        activity_name: 'Guest Registration & Welcome Tea',
        event_date: eventDate,
        start_time: '09:30',
        end_time: '10:15',
        duration_minutes: 45,
        description: 'Two-lane QR check-in, lanyard distribution, and filter coffee service.',
        responsible_role: 'Registration Desk',
      },
      {
        id: 's3',
        activity_name: 'Opening Keynote Address',
        event_date: eventDate,
        start_time: '10:15',
        end_time: '11:15',
        duration_minutes: 60,
        description: 'Leadership vision presentation and annual product roadmap.',
        responsible_role: 'Stage Manager',
      },
      {
        id: 's4',
        activity_name: 'Executive Panel Session',
        event_date: eventDate,
        start_time: '11:20',
        end_time: '12:30',
        duration_minutes: 70,
        description: 'Moderated industry panel with audience Q&A.',
        responsible_role: 'Stage Manager',
      },
      {
        id: 's5',
        activity_name: 'Seated Networking Lunch',
        event_date: eventDate,
        start_time: '12:30',
        end_time: '14:00',
        duration_minutes: 90,
        description: 'Dual-counter Indian & continental corporate buffet for 120 guests.',
        responsible_role: 'Catering Coordinator',
      },
      {
        id: 's6',
        activity_name: 'Interactive Breakout Workshops',
        event_date: eventDate,
        start_time: '14:00',
        end_time: '15:45',
        duration_minutes: 105,
        description: 'Hands-on customer case studies and leadership roundtables.',
        responsible_role: 'Operations Manager',
      },
      {
        id: 's7',
        activity_name: 'High Tea & Networking Break',
        event_date: eventDate,
        start_time: '15:45',
        end_time: '16:15',
        duration_minutes: 30,
        description: 'Evening masala chai, coffee, and hot savouries.',
        responsible_role: 'Catering Coordinator',
      },
      {
        id: 's8',
        activity_name: 'Closing Awards & Venue Teardown',
        event_date: eventDate,
        start_time: '16:15',
        end_time: '17:30',
        duration_minutes: 75,
        description: 'Closing vote of thanks, group photo, AV strike, and ballroom handover.',
        responsible_role: 'Operations Manager',
      },
    ],
    budget_breakdown: [
      {
        category: 'Venue & Hall Rental',
        allocated_inr: 76_000,
        percentage_of_budget: 30.4,
        rationale: 'Full-day hotel ballroom rental including basic chairs and banquet tables.',
      },
      {
        category: 'Catering & Hospitality',
        allocated_inr: 66_000,
        percentage_of_budget: 26.4,
        rationale: 'Initial catering estimate at ₹550/guest for 120 attendees.',
      },
      {
        category: 'AV & Technical Production',
        allocated_inr: 36_000,
        percentage_of_budget: 14.4,
        rationale: 'LED screen, sound console, 4 wireless microphones, and AV operator.',
      },
      {
        category: 'Stage Decor & Branding',
        allocated_inr: 32_000,
        percentage_of_budget: 12.8,
        rationale: 'Stage backdrop flex, floral podium accents, and lobby standees.',
      },
      {
        category: 'Registration & Guest Collaterals',
        allocated_inr: 15_000,
        percentage_of_budget: 6.0,
        rationale: 'Lanyards, printed badges, welcome folders, and pens.',
      },
      {
        category: 'Security & On-Ground Crew',
        allocated_inr: 10_000,
        percentage_of_budget: 4.0,
        rationale: '4 uniformed security marshals and 2 floor runners.',
      },
    ],
    contingency: {
      amount_inr: 15_000,
      percentage_of_budget: 6.0,
      purpose: 'Initial 6% reserve for ad-hoc venue or AV adjustments.',
    },
    total_allocated: 250_000,
    remaining_budget: 0,
    checklist: [
      {
        id: 'chk-1',
        task: '[T-14] Lock hotel ballroom floor plan and confirm DG power backup',
        category: 'Venue',
        phase: 'pre_event',
        owner_role: 'Operations Manager',
        deadline_date: tMinus14,
        priority: 'high',
      },
      {
        id: 'chk-2',
        task: '[T-14] Finalize buffet menu tasting and dual-counter service layout',
        category: 'Catering',
        phase: 'pre_event',
        owner_role: 'Catering Coordinator',
        deadline_date: tMinus14,
        priority: 'high',
      },
      {
        id: 'chk-3',
        task: '[T-7] Approve stage backdrop artwork, standees, and badge print files',
        category: 'Branding',
        phase: 'pre_event',
        owner_role: 'Registration Desk',
        deadline_date: tMinus7,
        priority: 'medium',
      },
      {
        id: 'chk-4',
        task: '[T-7] Confirm AV rider, wireless mic count, and backup HDMI switcher',
        category: 'AV & Sound',
        phase: 'pre_event',
        owner_role: 'AV & Sound Lead',
        deadline_date: tMinus7,
        priority: 'high',
      },
      {
        id: 'chk-5',
        task: '[T-1] Complete speaker slide deck consolidation and pre-event tech check',
        category: 'AV & Sound',
        phase: 'pre_event',
        owner_role: 'Stage Manager',
        deadline_date: tMinus1,
        priority: 'high',
      },
      {
        id: 'chk-6',
        task: '[Event Day] Run 08:30 full mic line-check and projector calibration',
        category: 'AV & Sound',
        phase: 'event_day',
        owner_role: 'AV & Sound Lead',
        deadline_date: eventDate,
        priority: 'high',
      },
      {
        id: 'chk-7',
        task: '[Event Day] Open two-lane QR registration desk and VIP escort desk',
        category: 'Check-In',
        phase: 'event_day',
        owner_role: 'Registration Desk',
        deadline_date: eventDate,
        priority: 'high',
      },
      {
        id: 'chk-8',
        task: '[T+1] Reconcile vendor invoices against INR budget and release security deposit',
        category: 'Finance',
        phase: 'post_event',
        owner_role: 'Operations Manager',
        deadline_date: tPlus1,
        priority: 'medium',
      },
    ],
    assumptions: [
      'All INR figures are planning estimates, not confirmed vendor quotes.',
      '08:30–17:30 window is an editable planning assumption.',
    ],
  };

  // Draft 2 resolves every Devil's Advocate finding cleanly
  const draft2: WorkhorseOutput = {
    event_window_assumption: {
      start_time: '08:30',
      end_time: '17:30',
      rationale: 'Standard corporate conference day with 15-minute stage changeover buffer.',
    },
    schedule: [
      draft1.schedule[0],
      draft1.schedule[1],
      draft1.schedule[2],
      {
        id: 's3b',
        activity_name: 'Stage Changeover & Panel Mic Sound Check',
        event_date: eventDate,
        start_time: '11:15',
        end_time: '11:30',
        duration_minutes: 15,
        description: 'Reset stage seating for 4 panelists and test lapel microphones.',
        responsible_role: 'AV & Sound Lead',
      },
      {
        id: 's4',
        activity_name: 'Executive Panel Session',
        event_date: eventDate,
        start_time: '11:30',
        end_time: '12:35',
        duration_minutes: 65,
        description: 'Moderated industry panel with structured audience Q&A.',
        responsible_role: 'Stage Manager',
      },
      {
        id: 's5',
        activity_name: 'Seated Networking Lunch',
        event_date: eventDate,
        start_time: '12:35',
        end_time: '14:00',
        duration_minutes: 85,
        description: 'Dual-counter Indian & continental corporate buffet for 120 guests.',
        responsible_role: 'Catering Coordinator',
      },
      draft1.schedule[5],
      draft1.schedule[6],
      draft1.schedule[7],
    ],
    budget_breakdown: [
      {
        category: 'Venue & Hall Rental',
        allocated_inr: 66_000,
        percentage_of_budget: 26.4,
        rationale: 'Negotiated corporate package on pre-equipped ballroom (-₹10,000 vs Draft 1).',
      },
      {
        category: 'Catering & Hospitality',
        allocated_inr: 84_000,
        percentage_of_budget: 33.6,
        rationale: 'Upgraded to ₹700/guest (+₹18,000) to exceed the ₹650/guest corporate floor.',
      },
      {
        category: 'AV & Technical Production',
        allocated_inr: 34_000,
        percentage_of_budget: 13.6,
        rationale: 'LED screen, PA system, 4 wireless mics, backup switcher, and AV operator.',
      },
      {
        category: 'Stage Decor & Branding',
        allocated_inr: 15_000,
        percentage_of_budget: 6.0,
        rationale: 'Streamlined modular backdrop & digital standees (-₹17,000 vs Draft 1).',
      },
      {
        category: 'Registration & Guest Collaterals',
        allocated_inr: 12_000,
        percentage_of_budget: 4.8,
        rationale: 'QR badges, lanyards, and digital agenda handouts.',
      },
      {
        category: 'Security & On-Ground Crew',
        allocated_inr: 10_000,
        percentage_of_budget: 4.0,
        rationale: '4 security marshals, fire-exit briefing, and 2 floor runners.',
      },
    ],
    contingency: {
      amount_inr: 25_000,
      percentage_of_budget: 10.0,
      purpose: 'Mandatory 10% contingency reserve for unexpected vendor or AV escalations.',
    },
    total_allocated: 246_000,
    remaining_budget: 4_000,
    checklist: [
      ...draft1.checklist,
      {
        id: 'chk-9',
        task: '[T-1] Brief Security & Crowd Control on emergency exits and VIP arrival lane',
        category: 'Safety',
        phase: 'pre_event',
        owner_role: 'Security & Crowd Control',
        deadline_date: tMinus1,
        priority: 'high',
      },
      {
        id: 'chk-10',
        task: '[Event Day] Verify dual buffet counter replenishment and dietary labels at 12:15',
        category: 'Catering',
        phase: 'event_day',
        owner_role: 'Catering Coordinator',
        deadline_date: eventDate,
        priority: 'medium',
      },
    ],
    assumptions: [
      'All INR figures are planning estimates based on Indian corporate event benchmarks, not confirmed vendor quotes.',
      '08:30–17:30 event window is an editable planning assumption.',
      'Reallocated ₹27,000 from Venue & Stage Decor to lift Catering to ₹700/guest and Contingency to 10%.',
    ],
  };

  const val1 = validatePlanProgrammatically(draft1, input);
  const val2 = validatePlanProgrammatically(draft2, input);

  const audit1: AdvocateOutput = {
    audit_status: 'needs_revision',
    issues_found: [
      {
        severity: 'critical',
        area: 'budget',
        description:
          'Catering & Hospitality is ₹66,000 (₹550/guest), which is ₹12,000 below the mandatory ₹650/guest Corporate Event benchmark (₹78,000).',
      },
      {
        severity: 'critical',
        area: 'budget',
        description:
          'Contingency reserve is ₹15,000 (6.0%), which is ₹10,000 short of the mandatory 10% floor (₹25,000).',
      },
      {
        severity: 'moderate',
        area: 'schedule',
        description:
          'Opening Keynote (ends 11:15) and Executive Panel Session (starts 11:20) have only a 5-minute gap — below the 15-minute minimum stage buffer.',
      },
      {
        severity: 'moderate',
        area: 'checklist',
        description: 'Missing explicit Security & Crowd Control emergency exit briefing task at T-1.',
      },
    ],
    budget_issues: [
      'Catering shortfall of ₹12,000 vs ₹650/guest corporate benchmark.',
      'Contingency shortfall of ₹10,000 vs 10% floor (₹25,000).',
    ],
    schedule_conflicts: [
      'Only 5m transition gap between Opening Keynote (11:15) and Executive Panel Session (11:20); minimum 15m buffer required.',
    ],
    missing_tasks: [
      'Add T-1 Security & Crowd Control fire-exit & VIP lane briefing.',
      'Add Event Day catering dual-counter replenishment check.',
    ],
    risk_assessment: [
      {
        risk: 'Underfunded corporate catering causing poor attendee experience',
        severity: 'high',
        impact: '₹550/guest cannot cover welcome tea, corporate buffet lunch, and high tea in Tier-1/2 venues.',
        mitigation: 'Trim discretionary Stage Decor and Venue rental to lift Catering to >= ₹700/guest.',
      },
      {
        risk: 'Back-to-back stage mic turnover delay between keynote and panel',
        severity: 'medium',
        impact: '5 minutes is insufficient to seat 4 panelists and line-check lapel mics.',
        mitigation: 'Insert a dedicated 15-minute Stage Changeover & Sound Check block.',
      },
      {
        risk: 'Insufficient contingency reserve for last-minute AV or overtime charges',
        severity: 'high',
        impact: '6% reserve leaves minimal buffer for venue overtime or extra projector rental.',
        mitigation: 'Raise contingency reserve to 10% (₹25,000).',
      },
    ],
    correction_instructions: [
      {
        target_section: 'budget',
        instruction:
          'Trim Stage Decor & Branding by ₹17,000 and Venue rental by ₹10,000; reallocate ₹18,000 to Catering (₹84,000 / ₹700 per guest) and ₹10,000 to Contingency (₹25,000 / 10%).',
        priority: 'critical',
      },
      {
        target_section: 'schedule',
        instruction:
          'Insert a 15-minute Stage Changeover & Panel Mic Sound Check block (11:15–11:30) between Opening Keynote and Executive Panel.',
        priority: 'high',
      },
      {
        target_section: 'checklist',
        instruction:
          'Add T-1 Security & Crowd Control safety briefing and Event Day catering replenishment verification.',
        priority: 'medium',
      },
    ],
    approval_recommendation: 'revise',
  };

  const audit2: AdvocateOutput = {
    audit_status: 'approved',
    issues_found: [],
    budget_issues: [],
    schedule_conflicts: [],
    missing_tasks: [],
    risk_assessment: [
      {
        risk: 'Peak lunch buffet congestion across 120 attendees',
        severity: 'medium',
        impact: 'Could delay afternoon breakout track start by 10–15 minutes.',
        mitigation: 'Operate two mirror buffet counters verified at 12:15 by Catering Coordinator.',
      },
      {
        risk: 'Wireless mic interference during executive panel',
        severity: 'medium',
        impact: 'Audio dropouts reduce Q&A clarity.',
        mitigation: '15-minute dedicated sound check (11:15–11:30) plus wired podium backup.',
      },
      {
        risk: 'Late vendor load-in or ballroom power fluctuation',
        severity: 'low',
        impact: 'Could delay 09:30 guest check-in.',
        mitigation: '60-minute pre-arrival setup block (08:30–09:30) and T-14 DG backup confirmation.',
      },
    ],
    correction_instructions: [],
    approval_recommendation: 'approve',
  };

  const now = Date.now();
  const ts = (offsetSec: number) => new Date(now - offsetSec * 1000).toISOString();

  const execution_log: ExecutionEvent[] = [
    {
      id: 'sample-evt-1',
      type: 'mastermind_started',
      agent: 'mastermind',
      timestamp: ts(32),
      message: `Mastermind analyzing Corporate Event for 120 guests on ${eventDate} within ₹2,50,000.`,
    },
    {
      id: 'sample-evt-2',
      type: 'mastermind_completed',
      agent: 'mastermind',
      timestamp: ts(27),
      message: 'Mastermind finalized strategic blueprint with 5 delegated tasks and 3 initial risk controls.',
    },
    {
      id: 'sample-evt-3',
      type: 'workhorse_draft_started',
      agent: 'workhorse',
      timestamp: ts(27),
      draft_version: 1,
      message: 'Workhorse generating Draft 1 (schedule, INR budget breakdown, and action checklist).',
    },
    {
      id: 'sample-evt-4',
      type: 'workhorse_draft_completed',
      agent: 'workhorse',
      timestamp: ts(20),
      draft_version: 1,
      message: 'Workhorse completed Draft 1: 8 schedule blocks, ₹2,50,000 allocated (100%), 8 checklist tasks.',
    },
    {
      id: 'sample-evt-5',
      type: 'advocate_audit_started',
      agent: 'advocate',
      timestamp: ts(20),
      draft_version: 1,
      message: "Devil's Advocate auditing Draft 1 against budget cap (₹2,50,000), Indian EventOps floors, and schedule buffers.",
    },
    {
      id: 'sample-evt-6',
      type: 'advocate_audit_completed',
      agent: 'advocate',
      timestamp: ts(14),
      draft_version: 1,
      message: "Devil's Advocate completed Audit 1: status \"needs_revision\" with 4 finding(s) and 3 correction instruction(s).",
    },
    {
      id: 'sample-evt-7',
      type: 'revision_requested',
      agent: 'advocate',
      timestamp: ts(14),
      draft_version: 2,
      message: 'Revision 1 of 2 requested: transmitting 3 structured correction instruction(s) to Workhorse.',
    },
    {
      id: 'sample-evt-8',
      type: 'workhorse_revision_started',
      agent: 'workhorse',
      timestamp: ts(14),
      draft_version: 2,
      message: "Workhorse applying Devil's Advocate feedback to generate Revised Draft 2.",
    },
    {
      id: 'sample-evt-9',
      type: 'workhorse_revision_completed',
      agent: 'workhorse',
      timestamp: ts(7),
      draft_version: 2,
      message: 'Workhorse completed Revised Draft 2: ₹2,46,000 allocated (98.4%), programmatic check passed.',
    },
    {
      id: 'sample-evt-10',
      type: 'advocate_audit_started',
      agent: 'advocate',
      timestamp: ts(7),
      draft_version: 2,
      message: "Devil's Advocate re-auditing Draft 2 against Indian EventOps floors and schedule integrity.",
    },
    {
      id: 'sample-evt-11',
      type: 'advocate_audit_completed',
      agent: 'advocate',
      timestamp: ts(2),
      draft_version: 2,
      message: "Devil's Advocate completed Audit 2: status \"approved\" with 0 finding(s) and 0 correction instruction(s).",
    },
    {
      id: 'sample-evt-12',
      type: 'validation_completed',
      agent: 'validator',
      timestamp: ts(1),
      draft_version: 2,
      message:
        "Final programmatic validation completed: status \"approved\". Plan approved by Devil's Advocate and verified by independent INR budget and schedule validators with zero critical issues.",
    },
  ];

  return {
    id: `sample-corporate-${Date.now()}`,
    created_at: new Date().toISOString(),
    model_used: 'gemini-4-hydrogen (sample blueprint)',
    input,
    mastermind,
    drafts: [
      {
        version: 1,
        created_at: ts(20),
        draft: draft1,
        programmatic_validation: val1,
        triggered_by_feedback: false,
      },
      {
        version: 2,
        created_at: ts(7),
        draft: draft2,
        programmatic_validation: val2,
        triggered_by_feedback: true,
      },
    ],
    audits: [
      {
        draft_version: 1,
        audited_at: ts(14),
        audit: audit1,
        programmatic_findings: val1.domain_benchmarks?.findings ?? [],
      },
      {
        draft_version: 2,
        audited_at: ts(2),
        audit: audit2,
        programmatic_findings: [],
      },
    ],
    final_draft: draft2,
    final_validation: val2,
    final_status: 'approved',
    final_status_reason:
      "Plan approved by Devil's Advocate and verified by independent INR budget and schedule validators with zero critical issues.",
    revision_count: 1,
    execution_log,
    completed_task_ids: ['chk-1', 'chk-2'],
  };
}
