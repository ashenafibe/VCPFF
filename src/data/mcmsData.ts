import type { WorkflowMilestone } from '../types/claim.ts';

export const POLICYHOLDER_DIRECTIVES = [
  {
    number: '01',
    title: 'Report Promptly & Accurately',
    amharicTitle: 'ትክክለኛ መረጃ በአስቸኳይ ያቅርቡ',
    body: 'Complete every section accurately, whether the facts appear in your favour or otherwise. Prompt disclosure enables rapid policy verification and protects your coverage rights.',
  },
  {
    number: '02',
    title: 'Do Not Admit Liability or Offer Payment',
    amharicTitle: 'የክፍያ ቃል ወይም ጥፋተኝነት አይቀበሉ',
    body: 'Never make any payment offer, promise of payment, or admission of liability at the scene or afterward. Doing so may prejudice your position and complicate settlement.',
  },
  {
    number: '03',
    title: 'Forward Third-Party Communications',
    amharicTitle: 'የደረሱዎትን ደብዳቤዎች ወዲያውኑ ያስተላልፉ',
    body: 'Forward any verbal or written claim, summons, or correspondence from third parties directly to MCS without replying. Issuing this form is not an admission of liability.',
  },
];

export const DRIVABLE_WORKFLOW_STEPS = [
  {
    step: 1,
    title: 'Claim Notification & Registration',
    role: 'Client & Claim Adjuster',
    detail: 'Policyholder submits notification with photos and sketch; unique reference issued and registered to branch.',
  },
  {
    step: 2,
    title: 'Policy & Police Verification',
    role: 'Underwriter & Claim Adjuster',
    detail: 'Policy validity, vehicle registration, coverage limits, and police station incident records are verified.',
  },
  {
    step: 3,
    title: 'Survey Assignment & Inspection',
    role: 'Survey Supervisor & Surveyor',
    detail: 'Survey Supervisor assigns a Surveyor for joint or non-joint vehicle inspection and damage assessment.',
  },
  {
    step: 4,
    title: 'Report Approval & Client Acceptance',
    role: 'Survey Supervisor & Client',
    detail: 'Approved damage assessment report is shared with the policyholder for acceptance or reassessment request.',
  },
  {
    step: 5,
    title: 'Garage Bidding & Work Order',
    role: 'Claim Adjuster & Claim Manager',
    detail: 'Registered garages submit sealed repair bids; Claim Adjuster prepares the work order and Claim Manager approves it.',
  },
  {
    step: 6,
    title: 'Final Inspection & Vehicle Release',
    role: 'Surveyor, Client & Garage',
    detail: 'Completed repairs pass Surveyor final inspection and Client confirmation before formal release authorization.',
  },
];

export const NON_DRIVABLE_WORKFLOW_STEPS = [
  {
    step: 1,
    title: 'Emergency Notification & Towing Request',
    role: 'Client & Claim Adjuster',
    detail: 'Client flags the vehicle as non-drivable; Claim Adjuster initiates an immediate towing request.',
  },
  {
    step: 2,
    title: 'Towing Assignment & Vehicle Handover',
    role: 'Tower Supervisor & Handover Officer',
    detail: 'Tower Supervisor dispatches an authorized towing provider; Handover Officer logs receipt, keys, mileage, and storage.',
  },
  {
    step: 3,
    title: 'Investigation & Damage Assessment Request',
    role: 'Claim Adjuster & Claim Manager',
    detail: 'Adjuster compiles police and witness findings, and Claim Manager approves formal technical assessment.',
  },
  {
    step: 4,
    title: 'Technical Assessment & Client Review',
    role: 'Surveyor Head, Surveyor & Client',
    detail: 'Surveyor inspects the immobilized vehicle; Surveyor Head approves the report and routes it to the policyholder.',
  },
  {
    step: 5,
    title: 'Garage Bidding, Work Order & Repairs',
    role: 'Claim Adjuster, Claim Manager & Garage',
    detail: 'Claim Adjuster prepares and Claim Manager approves the repair work order; winning garage executes authorized repairs.',
  },
  {
    step: 6,
    title: 'Release Authorization & Handover Collection',
    role: 'Non-Technical Manager & Garage',
    detail: 'After final inspection and client confirmation, Claim Manager and Non-Technical Manager authorize final vehicle release.',
  },
];

export function buildMilestonesForPath(
  path: 'drivable' | 'non_drivable',
  activeStepIndex: number,
  submittedAt: string
): WorkflowMilestone[] {
  if (path === 'non_drivable') {
    const template = [
      { step: 1, title: 'Accident Notification Submitted', responsibleRole: 'Client Portal', description: 'Digital notification, accident sketch, and evidence logged.' },
      { step: 2, title: 'Claim Registration & Policy Check', responsibleRole: 'Claim Adjuster / Underwriter', description: 'Branch intake and policy coverage verification.' },
      { step: 3, title: 'Towing Dispatch & Handover Receipt', responsibleRole: 'Tower Supervisor / Handover Officer', description: 'Authorized towing provider transport and custody receipt.' },
      { step: 4, title: 'Investigation & Assessment Approval', responsibleRole: 'Claim Adjuster / Claim Manager', description: 'Investigation report and assessment authorization.' },
      { step: 5, title: 'Technical Survey & Client Review', responsibleRole: 'Surveyor Head / Client', description: 'Damage assessment report approved for policyholder sign-off.' },
      { step: 6, title: 'Garage Bidding & Work Order', responsibleRole: 'Claim Adjuster / Claim Manager', description: 'Claim Adjuster prepares and Claim Manager approves the repair work order.' },
      { step: 7, title: 'Final Inspection & Vehicle Release', responsibleRole: 'Surveyor / Non-Technical Manager', description: 'Completed repair verification and final release authorization.' },
    ];
    return template.map((item, idx) => ({
      ...item,
      state: idx < activeStepIndex ? 'completed' : idx === activeStepIndex ? 'active' : 'upcoming',
      updatedAt: idx <= activeStepIndex ? submittedAt : undefined,
    }));
  }

  const template = [
    { step: 1, title: 'Accident Notification Submitted', responsibleRole: 'Client Portal', description: 'Digital notification, accident sketch, and evidence logged.' },
    { step: 2, title: 'Claim Registration & Policy Check', responsibleRole: 'Claim Adjuster / Underwriter', description: 'Branch intake, police reference check, and policy verification.' },
    { step: 3, title: 'Survey Assignment & Inspection', responsibleRole: 'Survey Supervisor / Surveyor', description: 'Vehicle damage inspection and preliminary assessment report.' },
    { step: 4, title: 'Report Approval & Client Review', responsibleRole: 'Survey Supervisor / Client', description: 'Reviewed assessment shared with policyholder for acceptance.' },
    { step: 5, title: 'Garage Bidding & Work Order', responsibleRole: 'Claim Adjuster / Claim Manager', description: 'Claim Adjuster prepares and Claim Manager approves the repair work order.' },
    { step: 6, title: 'Repair Execution & Final Inspection', responsibleRole: 'Garage / Surveyor', description: 'Authorized repairs completed and inspected.' },
    { step: 7, title: 'Client Confirmation & Vehicle Release', responsibleRole: 'Client / Claim Manager', description: 'Policyholder repair sign-off and formal garage release.' },
  ];

  return template.map((item, idx) => ({
    ...item,
    state: idx < activeStepIndex ? 'completed' : idx === activeStepIndex ? 'active' : 'upcoming',
    updatedAt: idx <= activeStepIndex ? submittedAt : undefined,
  }));
}

