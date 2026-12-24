export type DrivableStatus = 'drivable' | 'non_drivable';

export type ClaimOverallStatus =
  | 'Open'
  | 'In Progress'
  | 'Pending Approval'
  | 'Pending Client Action'
  | 'Pending Garage Action'
  | 'Pending Release'
  | 'Released'
  | 'Closed';

export interface BranchInfo {
  id: string;
  code: string;
  name: string;
  amharicName: string;
  region: 'Addis Ababa' | 'Regional';
  parentBranchId?: string;
  address: string;
  phone: string;
  fax?: string;
  email: string;
  adjusterDesk: string;
  hours: string;
}

export interface UploadedEvidenceFile {
  id: string;
  name: string;
  size: number;
  type: string;
  previewUrl?: string;
  category: 'Accident Photo' | 'Driver License' | 'Policy Document' | 'Police Report' | 'Other';
}

export interface ClaimNotificationFormData {
  // Branch & Policy
  branchId: string;
  notificationDate?: string;
  policyNo: string;
  renewalDate: string;

  // Insured (መድን የገባው ሰው)
  insuredName: string;
  insuredNameEnglish?: string;
  insuredNameAmharic?: string;
  insuredAddress: string;
  insuredPhone: string;
  insuredEmail: string;
  insuredOccupation: string;

  // Insured Vehicle (የመድን ዋስትና የተሰጠው መኪና)
  vehicleMake: string;
  vehicleYear: string;
  plateNumber: string;
  engineCC: string;
  purposeOfUse: string;
  carryingCapacityAndType: string;
  drivableStatus: DrivableStatus;
  towingDestination: string;

  // Driver's Particulars (የሹፌሩ መግለጫ)
  driverName: string;
  driverPhone: string;
  driverAddress: string;
  driverOccupation: string;
  driverAge: string;
  licenseNo: string;
  licenseGrade: string;
  licenseExpiryDate: string;

  // Details of Accident (ስለ አደጋው ዝርዝር መግለጫ)
  accidentDate: string;
  accidentTime: string;
  accidentPlace: string;
  vehicleSpeedKmh: string;
  distanceFromNearSide: string;
  hornSounded: 'yes' | 'no' | 'na';
  insuredInVehicle: 'yes' | 'no';
  accidentDescription: string;

  // Other Parties, Liability & Policies
  otherPartyOwnerDriver: string;
  responsibleOpinion: string;
  hasOtherInsuredPolicy: 'yes' | 'no';
  otherInsuredPolicyDetails: string;
  hasOtherDriverPolicy: 'yes' | 'no';
  otherDriverPolicyDetails: string;

  // Police & Witnesses
  policeParticularsTaken: 'yes' | 'no';
  policeStation: string;
  policeOfficerName: string;
  policeOfficerId: string;
  inVehicleWitnesses: string;
  independentWitnesses: string;
  noWitnessReason: string;

  // Damages, Injuries & Sketch
  damageToOwnVehicle: string;
  damageToThirdParty: string;
  injuriesDetails: string;
  sketchDataUrl?: string;
  evidenceFiles: UploadedEvidenceFile[];

  // Declaration & Signatures
  declarationAccepted: boolean;
  driverSignatureName: string;
  insuredSignatureName: string;
  declarationDate: string;
}

export type NotificationRecipientRole =
  | 'Client'
  | 'Surveyor'
  | 'Claim Adjuster'
  | 'Staff'
  | 'All';

export interface NotificationDeliveryEvent {
  id: string;
  channel: 'In-App' | 'SMS' | 'Email';
  eventTitle: string;
  message: string;
  timestamp: string;
  status: 'Delivered' | 'Sent' | 'Pending';
  actionLabel?: string;
  recipientRole?: NotificationRecipientRole;
  recipientRoles?: NotificationRecipientRole[];
}

export interface WorkflowMilestone {
  step: number;
  title: string;
  responsibleRole: string;
  description: string;
  state: 'completed' | 'active' | 'upcoming';
  updatedAt?: string;
}

export interface ClaimStatusHistoryEntry {
  status: ClaimOverallStatus;
  enteredAt: string;
  exitedAt?: string;
}

export interface ClaimRecord {
  referenceNumber: string;
  claimNumber?: string;
  claimNumberAssignedBy?: string;
  claimNumberAssignedAt?: string;
  submittedAt: string;
  status: ClaimOverallStatus;
  statusUpdatedAt?: string;
  lastTrackedStatus?: ClaimOverallStatus;
  statusHistory?: ClaimStatusHistoryEntry[];
  branchName: string;
  branchCode: string;
  assignedAdjuster: string;
  surveyorReportSummary?: string;
  assessmentAmountETB?: number;
  clientApprovalPending?: boolean;
  clientFeedbackStatus?: 'Approved' | 'Reassessment Requested' | null;
  clientFeedbackNote?: string;
  form: ClaimNotificationFormData;
  milestones: WorkflowMilestone[];
  notifications: NotificationDeliveryEvent[];
}
