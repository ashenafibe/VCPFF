import type { ClaimRecord } from './claim.ts';
import type { CalendarDateFormat } from '../utils/ethiopianCalendar.ts';

export type { CalendarDateFormat };

export type UserGroup =
  | 'System Administration'
  | 'Operational'
  | 'Technical'
  | 'Non-Technical'
  | 'External Garage';

export type KnownStaffRole =
  | 'Super Admin'
  | 'System Admin'
  | 'Director'
  | 'Vice Director'
  | 'Recovery Director'
  | 'Auditor'
  | 'Underwriting Manager'
  | 'Underwriter'
  | 'Claim Manager'
  | 'Claim Adjuster'
  | 'Branch Supervisor'
  | 'Investigator'
  | 'Recovery Collector'
  | 'Secretary'
  | 'Surveyor Head'
  | 'Surveyor Supervisor'
  | 'Surveyor'
  | 'Garage Supervisor'
  | 'Mechanic'
  | 'Non-Technical Manager'
  | 'Handover Officer'
  | 'Tower Supervisor'
  | 'Garage Partner';

export type StaffRole = KnownStaffRole | (string & {});

export type AccountStatus = 'Active' | 'Inactive' | 'Suspended' | 'Pending Approval';

export interface RolePermissionEntry {
  role: StaffRole;
  userGroup: UserGroup;
  view: boolean;
  createEdit: boolean;
  assign: boolean;
  approve: boolean;
  acceptSealedBids?: boolean;
  isCustom?: boolean;
}

export type VehicleTypeServiced =
  | 'Heavy Vehicles'
  | 'Light Vehicles'
  | 'Both Heavy and Light Vehicles';

export interface PortalUserPublic {
  id: string;
  employeeId: string;
  title?: string;
  titleAmharic?: string;
  fullName: string;
  fullNameAmharic?: string;
  username: string;
  email: string;
  phone: string;
  department: string;
  userGroup: UserGroup;
  roles: StaffRole[];
  branchId?: string;
  crossBranchAccess: boolean;
  reportingManager: string;
  status: AccountStatus;
  portalType: 'staff' | 'garage';
  garageId?: string;
  garageName?: string;
  tradeLicenseNo?: string;
  vehicleTypeServiced?: VehicleTypeServiced;
  garageLocation?: string;
  garageAddress?: string;
  isDealer?: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export type AssessmentPartyType = 'Insured' | 'Third Party';

export type JointAssessmentMode = 'Dealer Joint Assessment' | 'Invoice Assessment';

export type JointInvoiceGarageSourceType = 'dealer' | 'registered';

export interface JointInvoiceGarageSelectionRecord {
  sourceType: JointInvoiceGarageSourceType;
  garageId: string;
  garageName: string;
  garageLocation?: string;
  garagePhone?: string;
  isDealer: boolean;
  claimantApproved: boolean;
  claimantApprovedDate: string;
  claimantName: string;
  claimantApprovalNote?: string;
  recordedByUserId: string;
  recordedByName: string;
  recordedByRole: string;
  recordedAt: string;
}

export type ClientAssessmentReportKind =
  | 'preliminary'
  | 'final_survey'
  | 'request_preliminary';

export interface ClientAssessmentReportDispatchRecord {
  id: string;
  reportKind: ClientAssessmentReportKind;
  assessmentRequestId?: string;
  partyType: AssessmentPartyType;
  damagedItemLabel: string;
  plateNumber?: string;
  assessmentType: 'Joint' | 'Non-Joint';
  jointAssessmentMode?: JointAssessmentMode;
  reportTitle: string;
  reportStatus: string;
  summary: string;
  hasPreliminaryPdf?: boolean;
  hasPreliminaryForm?: boolean;
  sentAt: string;
  sentByUserId: string;
  sentByName: string;
  sentByRole: string;
  deliveryChannels: ('Client Portal' | 'In-App')[];
  recipientName: string;
  recipientPhone?: string;
  recipientEmail?: string;
  note?: string;
  autoSent: boolean;
  notificationOnly?: boolean;
  clientStatus: 'Pending Review' | 'Approved' | 'Reassessment Requested';
  clientRespondedAt?: string;
  clientResponseNote?: string;
}

export type ThirdPartyDamageCategory = 'Vehicle' | 'Property' | 'Injury';

export type ThirdPartyVehicleRequester = 'Owner' | 'Insurance';

export type ThirdPartyBidderSplitRatio = '2_3' | '3_2';

export interface ThirdPartyOwnerInsuranceBidderRecord {
  id: string;
  garageId?: string;
  bidderName: string;
  phone?: string;
  location?: string;
  sealedEnvelopeRef?: string;
  partsCostETB?: number;
  laborCostETB?: number;
  totalAmountETB?: number;
  completionDays?: number;
  receivedBySecretary?: boolean;
  receivedByName?: string;
  receivedAt?: string;
  notes?: string;
}

export interface ThirdPartyOwnerClientBidderRecord {
  id: string;
  bidderName: string;
  contactPhone?: string;
  location?: string;
  sealedEnvelopeRef?: string;
  partsCostETB?: number;
  laborCostETB?: number;
  totalAmountETB?: number;
  completionDays?: number;
  recordedByUserId: string;
  recordedByName: string;
  recordedAt: string;
  notes?: string;
}

export interface ThirdPartyOwnerBidAnalysisRecord {
  status: 'Not Started' | 'Completed';
  analyzedByUserId: string;
  analyzedByName: string;
  analyzedByRole?: string;
  analyzedAt: string;
  lowestBidderSide: 'Insurance' | 'Client';
  lowestBidderId: string;
  lowestBidderName: string;
  lowestTotalETB: number;
  selectedWinnerSide: 'Insurance' | 'Client';
  selectedWinnerId: string;
  selectedWinnerName: string;
  recommendedAmountETB: number;
  evaluationSummary: string;
  notes?: string;
}

export interface ThirdPartyOwnerBiddingRecord {
  splitRatio?: ThirdPartyBidderSplitRatio;
  insuranceBidderCount?: 2 | 3;
  clientBidderCount?: 2 | 3;
  quotaStatus: 'Not Set' | 'Pending Manager Approval' | 'Approved' | 'Returned';
  quotaSetByUserId?: string;
  quotaSetByName?: string;
  quotaSetAt?: string;
  quotaApprovedByUserId?: string;
  quotaApprovedByName?: string;
  quotaApprovedByRole?: string;
  quotaApprovedAt?: string;
  quotaRejectionNote?: string;
  insuranceBiddersStatus: 'Not Started' | 'Pending Manager Approval' | 'Approved' | 'Returned';
  insuranceBidders: ThirdPartyOwnerInsuranceBidderRecord[];
  insuranceBiddersPreparedByUserId?: string;
  insuranceBiddersPreparedByName?: string;
  insuranceBiddersPreparedAt?: string;
  insuranceBiddersUpdatedByUserId?: string;
  insuranceBiddersUpdatedByName?: string;
  insuranceBiddersUpdatedAt?: string;
  insuranceBiddersApprovedByUserId?: string;
  insuranceBiddersApprovedByName?: string;
  insuranceBiddersApprovedByRole?: string;
  insuranceBiddersApprovedAt?: string;
  insuranceBiddersNote?: string;
  clientBidders: ThirdPartyOwnerClientBidderRecord[];
  sealedClientRecordedAt?: string;
  sealedClientRecordedByName?: string;
  bidAnalysis?: ThirdPartyOwnerBidAnalysisRecord;
}

export interface ThirdPartyInsuranceEvaluationRecord {
  status: 'Not Started' | 'Submitted' | 'Approved' | 'Returned';
  partsCostETB?: number;
  laborCostETB?: number;
  evaluatedAmountETB: number;
  findings: string;
  recommendation?: string;
  checkedByUserId?: string;
  checkedByName?: string;
  checkedByRole?: string;
  checkedAt?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNote?: string;
  returnedByUserId?: string;
  returnedByName?: string;
  returnedAt?: string;
  returnedReason?: string;
}

export interface ThirdPartySettlementPaymentRecord {
  status: 'Pending Payment' | 'Paid';
  payeeName: string;
  payeeType: 'Third Party Owner' | 'Garage / Workshop' | 'Other';
  amountETB: number;
  paymentMethod?: string;
  paymentRef?: string;
  paymentDate?: string;
  paidByUserId?: string;
  paidByName?: string;
  paidByRole?: string;
  paidAt?: string;
  notes?: string;
}

export interface ClaimAssessmentRequestRecord {
  id: string;
  sequenceNo: number;
  partyType: AssessmentPartyType;
  thirdPartyDamageCategory?: ThirdPartyDamageCategory;
  thirdPartyVehicleRequester?: ThirdPartyVehicleRequester;
  damagedItemLabel: string;
  plateNumber?: string;
  ownerOrClaimantName?: string;
  vehicleOrPropertyType?: string;
  damageSummary?: string;
  assessmentType: 'Joint' | 'Non-Joint';
  jointAssessmentMode?: JointAssessmentMode;
  jointDealerId?: string;
  jointDealerName?: string;
  status: 'Pending Approval' | 'Approved' | 'Returned';
  preparedByUserId: string;
  preparedByName: string;
  preparedByBranchId?: string;
  preparedByBranchName?: string;
  preparedByBranchAmharicName?: string;
  preparedAt: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  returnReason?: string;
  assignedSupervisorId?: string;
  assignedSupervisorUsername?: string;
  assignedSupervisorName?: string;
  assignedSupervisorAt?: string;
  assignedSupervisorBy?: string;
  assignedSurveyorId?: string;
  assignedSurveyorUsername?: string;
  assignedSurveyorName?: string;
  assignedSurveyorAt?: string;
  assignedSurveyorBy?: string;
  preliminaryReportStatus?: 'Not Started' | 'Submitted' | 'Approved' | 'Rejected';
  preliminaryReportNote?: string;
  preliminaryUpdatedByName?: string;
  preliminaryUpdatedAt?: string;
  preliminaryReport?: PreliminarySurveyReport;
  thirdPartyOwnerBidding?: ThirdPartyOwnerBiddingRecord;
  thirdPartyInsuranceEvaluation?: ThirdPartyInsuranceEvaluationRecord;
  thirdPartyPayment?: ThirdPartySettlementPaymentRecord;
  sentToClientAt?: string;
  sentToClientByName?: string;
  clientFeedbackStatus?: 'Pending Review' | 'Approved' | 'Reassessment Requested';
  clientFeedbackNote?: string;
  jointInvoiceGarageSelection?: JointInvoiceGarageSelectionRecord;
  jointInvoice?: JointAssessmentInvoiceRecord;
  workOrderId?: string;
}

export type BidReturnMethod = 'Digital Form' | 'Sealed Box';

export interface SurveyListBidderQuoteItem {
  category: 'replace' | 'repair';
  index: number;
  itemName: string;
  englishName?: string;
  partAmountETB?: number;
  laborAmountETB?: number;
  amountETB: number;
}

export type SurveyorBidPriceVerdict =
  | 'Recommended'
  | 'Fair / Market Price'
  | 'Overpriced'
  | 'Underquoted / Risk';

export type BidEntryMode = 'gross' | 'parts_and_labor' | 'itemized';

export interface GarageBidRecord {
  id: string;
  claimRef: string;
  garageId: string;
  garageName: string;
  partsCostETB: number;
  laborCostETB: number;
  totalAmountETB: number;
  completionDays: number;
  notes: string;
  submittedAt: string;
  status: 'Submitted' | 'Selected Winner' | 'Not Selected';
  submissionChannel?: BidReturnMethod;
  bidEntryMode?: BidEntryMode;
  sealedEnvelopeRef?: string;
  recordedByName?: string;
  surveyListQuotes?: SurveyListBidderQuoteItem[];
  salvageItemsNote?: string;
  contributionItemsNote?: string;
  isMasked?: boolean;
  surveyorPriceVerdict?: SurveyorBidPriceVerdict;
  surveyorPriceComment?: string;
  surveyorReviewedByName?: string;
  surveyorReviewedAt?: string;
  surveyorBidApprovalStatus?:
    | 'Pending Supervisor Check'
    | 'Pending Head Approval'
    | 'Approved'
    | 'Rejected';
  surveyorBidRequiresHeadApproval?: boolean;
  surveyorBidCheckedByUserId?: string;
  surveyorBidCheckedByName?: string;
  surveyorBidCheckedAt?: string;
  surveyorBidApprovedByUserId?: string;
  surveyorBidApprovedByName?: string;
  surveyorBidApprovedAt?: string;
  surveyorBidApprovalNote?: string;
}

export interface WorkflowAttachmentFile {
  id?: string;
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
  uploadedByUserId?: string;
  uploadedByName?: string;
  uploadedByRole?: string;
  uploadedAt?: string;
}

export interface VehicleHandoverCustomChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface VehicleHandoverChecklist {
  spareTire?: boolean;
  jackAndTools?: boolean;
  battery?: boolean;
  radioAudio?: boolean;
  sideMirrors?: boolean;
  windshieldIntact?: boolean;
  lightsIntact?: boolean;
  registrationDocs?: boolean;
  customItems?: VehicleHandoverCustomChecklistItem[];
}

export interface VehicleHandoverDetails {
  officerName: string;
  officerUserId?: string;
  mileage: string;
  keysCount: string;
  storageLocation: string;
  receivedAt: string;
  receivedDate?: string;
  receivedDateFormat?: CalendarDateFormat;
  organizationAmharicName?: string;
  districtAmharicName?: string;
  claimFileNo?: string;
  plateNumber?: string;
  insuredName?: string;
  vehicleType?: string;
  deliveredByName?: string;
  deliveredByPhone?: string;
  towingProvider?: string;
  fuelLevel?: string;
  exteriorCondition?: string;
  checklist?: VehicleHandoverChecklist;
  notes?: string;
  attachments?: WorkflowAttachmentFile[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface InvestigationReportBackItem {
  id: string;
  label: string;
  answer: string;
  remarks?: string;
}

export interface InvestigationReportRecord {
  organizationAmharicName?: string;
  districtAmharicName?: string;
  reportRefNo: string;
  reportDate: string;
  reportDateFormat?: CalendarDateFormat;
  claimFileNo: string;
  plateNumber: string;
  insuredName: string;
  driverName?: string;
  vehicleType?: string;
  accidentDate?: string;
  accidentLocation?: string;
  investigatorName: string;
  investigatorRole?: string;
  investigationFindings: string;
  liabilityAssessment?: string;
  accountableParty?: PoliceReportAccountableParty;
  thirdPartyDamageDetails?: PoliceReportThirdPartyDamageDetails;
  recommendation?: string;
  backPageEnabled?: boolean;
  backPageTitle?: string;
  backPageIntroNote?: string;
  backPageItems?: InvestigationReportBackItem[];
  backPageSummary?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  photoAttachments?: WorkflowAttachmentFile[];
  reportAttachments?: WorkflowAttachmentFile[];
  preparedByUserId: string;
  preparedByName: string;
  preparedByRole: string;
  preparedAt: string;
  updatedByUserId?: string;
  updatedByName?: string;
  updatedByRole?: string;
  updatedAt?: string;
  approvalStatus?: 'Pending Approval' | 'Approved' | 'Returned';
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  returnedByName?: string;
  returnedByRole?: string;
  returnedAt?: string;
  returnReason?: string;
}

export interface SealedBidReceiptRecord {
  garageId: string;
  garageName: string;
  received: boolean;
  receivedDate?: string;
  receivedAt?: string;
  acceptedByUserId?: string;
  acceptedByName?: string;
  sealedEnvelopeRef?: string;
  notes?: string;
  attachments?: WorkflowAttachmentFile[];
}

export interface AllSealedBidsDeliveredAlert {
  allDelivered: boolean;
  deliveredCount: number;
  totalInvitedCount: number;
  deliveredAt: string;
  lastDeliveredByName: string;
  bidReturnMethod?: BidReturnMethod;
  notifiedRoles: StaffRole[];
  message: string;
  acknowledgedByUserIds?: string[];
  acknowledgedByName?: string;
  acknowledgedAt?: string;
}

export interface AdditionalRepairRecord {
  id: string;
  claimRef: string;
  garageId: string;
  garageName: string;
  description: string;
  estimatedCostETB: number;
  submittedAt: string;
  adjusterReviewed: boolean;
  managerApproved: boolean;
  surveyorAccepted: boolean;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  decisionNote?: string;
}

export type WorkOrderGarageSource = 'bidder' | 'registered' | 'custom';

export interface WorkOrderRecord {
  id: string;
  claimRef: string;
  assessmentRequestId?: string;
  assessmentPartyType?: AssessmentPartyType;
  targetPlateNumber?: string;
  damagedItemLabel?: string;
  garageId: string;
  garageName: string;
  garageLocation?: string;
  garagePhone?: string;
  garageSource?: WorkOrderGarageSource;
  selectedByClient?: boolean;
  isDealer?: boolean;
  authorizedAmountETB: number;
  preparedByUserId: string;
  preparedByName: string;
  preparedByTitleAmharic?: string;
  preparedByBranchId?: string;
  preparedByBranchName?: string;
  preparedByBranchAmharicName?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByTitleAmharic?: string;
  commencementDate: string;
  expectedCompletionDays: number;
  repairProgressPct: number;
  repairNotes: string;
  completionAnnounced: boolean;
  completionAnnouncedAt?: string;
  completionRequestedByRole?: 'Garage' | 'Client' | 'Claim Adjuster' | 'Claim Manager' | 'Executive';
  completionRequestedByName?: string;
  completionRequestNote?: string;
  finalInspectionResult?: 'Pending' | 'Accepted' | 'Rejected';
  finalInspectionNote?: string;
  releasePreparedByUserId?: string;
  releaseClaimManagerApprovedBy?: string;
  releaseNonTechAuthorizedBy?: string;
  vehicleReleasedAt?: string;
  paymentStatus?: 'Paid';
  paidAt?: string;
  paidByUserId?: string;
  paidByName?: string;
  paymentRef?: string;
  paidAmountETB?: number;
  paymentRequestStatus?: 'Pending' | 'Paid';
  paymentRequestedAt?: string;
  paymentRequestedByName?: string;
  paymentInvoiceNumber?: string;
  paymentRequestedAmountETB?: number;
  paymentRequestNote?: string;
  paymentRequestAttachment?: WorkflowAttachmentFile;
  status:
    | 'Draft'
    | 'Pending Approval'
    | 'Approved'
    | 'In Repair'
    | 'Completion Announced'
    | 'Final Inspection Passed'
    | 'Release Authorized'
    | 'Vehicle Released';
}

export interface UnderwritingThirdPartyLimits {
  viatpr: {
    bodilyInjuryPerPersonBirr: number;
    propertyDamageBirr: number;
    deathBirr: number;
    emergencyMedicalExpenseBirr: number;
  };
  standard: {
    deathOrBodilyInjuryPerPersonBirr: number;
    perEventBirr: number;
    propertyDamagePerEventBirr: number;
  };
}

export interface UnderwritingPolicyDetails {
  policyNo?: string;
  periodOfInsuranceFrom?: string;
  periodOfInsuranceTo?: string;
  chassisNo: string;
  engineNo: string;
  sumInsuredETB: number;
  thirdPartyLimitETB: number;
  thirdPartyLimits?: UnderwritingThirdPartyLimits;
  excessETB: number;
  previousClaim?: string;
  remark?: string;
  updatedBy: string;
  updatedAt: string;
}

export type PreliminaryReportApprovalStatus =
  | 'Pending Branch Supervisor Review'
  | 'Pending Surveyor Supervisor Verification'
  | 'Pending Technical Head Approval'
  | 'Approved'
  | 'Rejected';

export type PreliminaryReportWorkflowType =
  | 'drivable'
  | 'non_drivable_non_joint'
  | 'non_drivable_joint';

export interface PreliminarySurveyReport {
  submissionMethod: 'form' | 'pdf';
  preparedById: string;
  preparedByName: string;
  preparedByRole?: string;
  preparedByIsSupervisor?: boolean;
  preparedAt: string;
  assessmentType: 'Joint' | 'Non-Joint';
  jointAssessmentMode?: JointAssessmentMode;
  jointDealerId?: string;
  jointDealerName?: string;
  branchName?: string;
  inspectionDate?: string;
  inspectionLocation?: string;
  districtLabel?: string;
  insuredPlateNo?: string;
  vehicleType?: string;
  thirdPartyPlateNo?: string;
  chassisNo?: string;
  claimFileNo?: string;
  yearOfManufacture?: string;
  partsToReplace?: string[];
  partsToRepair?: string[];
  surveyedBy?: string;
  surveyedByNameAmharic?: string;
  surveyedByTitleAmharic?: string;
  surveyedBySignature?: string;
  checkedBy?: string;
  checkedByNameAmharic?: string;
  checkedByTitleAmharic?: string;
  checkedBySignature?: string;
  approvedBy?: string;
  approvedByNameAmharic?: string;
  approvedByTitleAmharic?: string;
  approvedBySignature?: string;
  findings?: string;
  recommendedScope?: string;
  preliminaryEstimateETB?: number;
  pdfFile?: {
    name: string;
    size: number;
    dataUrl: string;
  };
  workflowType?: PreliminaryReportWorkflowType;
  approvalStatus?: PreliminaryReportApprovalStatus;
  verifiedByUserId?: string;
  verifiedByName?: string;
  verifiedByRole?: string;
  verifiedAt?: string;
  verificationNote?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNote?: string;
  rejectedByUserId?: string;
  rejectedByName?: string;
  rejectedByRole?: string;
  rejectedAt?: string;
  rejectionReason?: string;
}

export type ReadyForAssessmentLocationType = 'Inside Garage' | 'Other';

export interface ReadyForAssessmentRecord {
  assignDate: string;
  assignDateFormat?: CalendarDateFormat;
  locationType: ReadyForAssessmentLocationType;
  locationDetail?: string;
  assignedMechanicUserId?: string;
  assignedMechanicName?: string;
  assignedMechanicPhone?: string;
  surveyorNotifiedAt?: string;
  surveyorNotifiedId?: string;
  surveyorNotifiedName?: string;
  notes?: string;
  preparedByUserId: string;
  preparedByName: string;
  preparedByRole: string;
  preparedAt: string;
  updatedByUserId?: string;
  updatedByName?: string;
  updatedAt?: string;
}

export interface PoliceReportRequestRecord {
  organizationAmharicName?: string;
  branchAmharicName?: string;
  referenceNo: string;
  requestDate: string;
  requestDateFormat?: CalendarDateFormat;
  policeDepartment: string;
  cityLocation: string;
  plateNumber: string;
  accidentDate: string;
  accidentDateFormat?: CalendarDateFormat;
  notes?: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByNameAmharic?: string;
  requestedByRole: string;
  requestedByTitleAmharic?: string;
  requestedByBranchId?: string;
  requestedByBranchName?: string;
  requestedByBranchAmharicName?: string;
  requestedAt: string;
  verifiedByName?: string;
  verifiedAt?: string;
}

export interface ReleaseRequestRecord {
  organizationAmharicName?: string;
  districtAmharicName?: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat?: CalendarDateFormat;
  garageName: string;
  cityLocation: string;
  plateNumber: string;
  insuredName: string;
  workOrderRef?: string;
  notes?: string;
  preparedByUserId: string;
  preparedByName: string;
  preparedByRole: string;
  preparedByTitleAmharic?: string;
  preparedAt: string;
  approvalStatus?: 'Pending Claim Manager Approval' | 'Approved' | 'Returned';
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedByTitleAmharic?: string;
  approvedAt?: string;
  approvalNote?: string;
  returnedByUserId?: string;
  returnedByName?: string;
  returnedAt?: string;
  returnReason?: string;
}

export type PostBidOutcomeType = 'Repairable' | 'Total Loss';

export interface PostBidOutcomeRecord {
  outcome: PostBidOutcomeType;
  decidedByUserId: string;
  decidedByName: string;
  decidedByRole: string;
  decidedAt: string;
  recommendedGarageName?: string;
  lowestBidAmountETB?: number;
  preAccidentValueETB?: number;
  salvageValueETB?: number;
  settlementAmountETB?: number;
  totalLossReason?: string;
  notes?: string;
  approvalStatus?: 'Recorded' | 'Pending Manager Approval' | 'Approved' | 'Returned';
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNote?: string;
  returnReason?: string;
}

export interface RecoveryReleaseRequestRecord {
  organizationAmharicName?: string;
  districtAmharicName?: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat?: CalendarDateFormat;
  recoveryLocation: string;
  garageName: string;
  cityLocation: string;
  plateNumber: string;
  insuredName: string;
  vehicleType?: string;
  workOrderRef?: string;
  handoverRef?: string;
  notes?: string;
  preparedByUserId: string;
  preparedByName: string;
  preparedByRole: string;
  preparedByTitleAmharic?: string;
  preparedAt: string;
  approvalStatus?: 'Pending Claim Manager Approval' | 'Approved' | 'Returned';
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNote?: string;
  returnedByUserId?: string;
  returnedByName?: string;
  returnedAt?: string;
  returnReason?: string;
}

export interface PostRepairAssessmentChecklistItem {
  id: string;
  label: string;
  status: 'Satisfactory' | 'Needs Correction' | 'N/A';
  remarks?: string;
}

export interface PostRepairAssessmentRecord {
  assessmentDate: string;
  assessmentDateFormat?: CalendarDateFormat;
  workOrderRef?: string;
  garageName: string;
  plateNumber: string;
  insuredName: string;
  vehicleType?: string;
  requestHeaderSubtitle?: string;
  toRecipient?: string;
  fromDepartment?: string;
  accidentCauseDescription?: string;
  reportRequiredForPlate?: string;
  kindOfSurveyRequested?: string;
  requestedByName?: string;
  placeOfInspection?: string;
  replacedPartsVerified: boolean;
  oldPartsReturned: boolean;
  paintAndBodyQuality: 'Excellent' | 'Good' | 'Fair' | 'Unsatisfactory';
  mechanicalAndRoadTest: 'Passed' | 'Issues Found' | 'N/A';
  overallResult: 'Accepted' | 'Rejected';
  checklistItems?: PostRepairAssessmentChecklistItem[];
  findings: string;
  correctionNote?: string;
  assessedByUserId: string;
  assessedByName: string;
  assessedByRole: string;
  assessedByTitleAmharic?: string;
  assessedAt: string;
}

export type SatisfactionRating =
  | 'Very Satisfied'
  | 'Satisfied'
  | 'Neutral'
  | 'Dissatisfied';

export interface SatisfactionDocumentAttachment {
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
  notes?: string;
  uploadedByUserId: string;
  uploadedByName: string;
  uploadedByRole: string;
  uploadedAt: string;
}

export interface ClientSatisfactionFormRecord {
  submittedAt: string;
  submissionDate: string;
  submissionDateFormat?: CalendarDateFormat;
  clientName: string;
  clientPhone?: string;
  plateNumber: string;
  claimFileNo: string;
  garageName: string;
  accidentDate?: string;
  unchangedDamagedParts?: string;
  receiverName?: string;
  overallSatisfaction: SatisfactionRating;
  repairQualityRating: SatisfactionRating;
  timelinessRating: SatisfactionRating;
  serviceCommunicationRating: SatisfactionRating;
  vehicleCleanAndComplete: boolean;
  satisfiedConfirmed: boolean;
  comments?: string;
  signatureName: string;
  submittedVia: 'Client Portal' | 'Staff Portal';
  recordedByUserId?: string;
  recordedByName?: string;
  satisfactionDocument?: SatisfactionDocumentAttachment;
}

export type TowingVehicleCategory = 'dry_cargo' | 'liquid' | 'bus' | 'other' | '';
export type TowingTrailerType = 'standard' | 'lowbed' | '';
export type TowingAccidentType = 'collision' | 'overturn' | 'fire' | '';
export type TowingCraneOwnership = 'rented' | 'company' | '';

export interface TowingAssignedCraneRecord {
  id: string;
  plateNumber: string;
  assignedDate?: string;
  craneOwnership?: TowingCraneOwnership;
  craneOwnershipDetail?: string;
  driverName?: string;
  driverDate?: string;
  driverPhone?: string;
  driverSignatureDate?: string;
  driverSignatureTime?: string;
  roleNote?: string;
}

export type TowingRequestApprovalStatus =
  | 'Pending Manager Approval'
  | 'Approved'
  | 'Returned';

export interface TowingRequestRecord {
  organizationAmharicName?: string;
  districtAmharicName?: string;
  recoveryFaxNumber?: string;
  mainBranchName?: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat?: CalendarDateFormat;
  towingProvider: string;
  cityLocation: string;
  plateNumber: string;
  vehicleType?: string;
  vehicleCategory?: TowingVehicleCategory;
  vehicleCategoryOther?: string;
  mainVehicleAxleCount?: string;
  mainVehicleTireCount?: string;
  trailerType?: TowingTrailerType;
  trailerAxleCount?: string;
  trailerTireCount?: string;
  accidentType?: TowingAccidentType;
  insuredName: string;
  accidentDate?: string;
  pickupLocation: string;
  destinationLocation: string;
  distanceFromAddisKm?: string;
  siteTerrainCondition?: string;
  tiresPresentAndCondition?: string;
  forkliftRequired?: string;
  cargoUnloadedStatus?: string;
  policeTechnicalInspectionStatus?: string;
  guardFeePaidStatus?: string;
  handoverRepresentativeName?: string;
  handoverWoreda?: string;
  handoverKebele?: string;
  handoverHouseNo?: string;
  handoverPhone?: string;
  investigatorName?: string;
  investigatorDistrictBranch?: string;
  requesterNameAndTitle?: string;
  leadClaimsTeamName?: string;
  recoveryReceivedDate?: string;
  recoveryRegisterNo?: string;
  assignedCranePlateNo?: string;
  assignedCraneDate?: string;
  craneOwnership?: TowingCraneOwnership;
  craneOwnershipDetail?: string;
  driverName?: string;
  driverDate?: string;
  driverPhone?: string;
  driverSignatureDate?: string;
  driverSignatureTime?: string;
  assignedCranes?: TowingAssignedCraneRecord[];
  recoverySupervisorName?: string;
  contactPhone?: string;
  estimatedCostETB?: number;
  notes?: string;
  preparedByUserId: string;
  preparedByName: string;
  preparedByNameAmharic?: string;
  preparedByRole: string;
  preparedByTitleAmharic?: string;
  requestedByBranchId?: string;
  requestedByBranchName?: string;
  requestedByBranchAmharicName?: string;
  preparedAt: string;
  approvalStatus?: TowingRequestApprovalStatus;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNote?: string;
  returnedByUserId?: string;
  returnedByName?: string;
  returnedByRole?: string;
  returnedAt?: string;
  returnReason?: string;
}

export type AccidentRoadContext = 'on_road' | 'off_road';

export type PoliceReportAccountableParty = 'Insured' | 'Third Party';

export interface ThirdPartyPropertyDamageItem {
  id: string;
  propertyName: string;
  ownerName?: string;
  details?: string;
}

export interface ThirdPartyVehicleDamageItem {
  id: string;
  plateNumber: string;
  vehicleType?: string;
  ownerName?: string;
  damageNote?: string;
}

export type ThirdPartyInjuryType = 'Body Injury' | 'Death';

export interface ThirdPartyInjuryItem {
  id: string;
  personName: string;
  injuryType: ThirdPartyInjuryType;
  notes?: string;
}

export interface PoliceReportThirdPartyDamageDetails {
  hasThirdPartyDamage: boolean;
  properties: ThirdPartyPropertyDamageItem[];
  vehicles: ThirdPartyVehicleDamageItem[];
  injuries: ThirdPartyInjuryItem[];
}

export interface AttachedPoliceReportFile {
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
  receivedDate: string;
  policeReportNo?: string;
  accountableParty?: PoliceReportAccountableParty;
  thirdPartyDamageDetails?: PoliceReportThirdPartyDamageDetails;
  remarks?: string;
  uploadedByUserId: string;
  uploadedByName: string;
  uploadedByRole: string;
  uploadedAt: string;
}

export interface AttachedDrivingLicenseFile {
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
  licenseNo?: string;
  licenseGrade?: string;
  licenseExpiryDate?: string;
  remarks?: string;
  submittedByUserId: string;
  submittedByName: string;
  submittedByRole: string;
  submittedAt: string;
}

export interface PendingPoliceReportSubmission {
  id: string;
  file: BranchDocumentTransferFile;
  receivedDate: string;
  policeReportNo?: string;
  accountableParty?: PoliceReportAccountableParty;
  thirdPartyDamageDetails?: PoliceReportThirdPartyDamageDetails;
  remarks?: string;
  submittedByUserId: string;
  submittedByName: string;
  submittedByRole: string;
  submittedByBranchId?: string;
  submittedByBranchName?: string;
  submittedAt: string;
  status: 'Pending Acceptance' | 'Accepted' | 'Declined';
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedByRole?: string;
  reviewedAt?: string;
  declineReason?: string;
}

export interface BidCommitteeMemberRecord {
  userId: string;
  fullName: string;
  title?: string;
  titleAmharic?: string;
  username: string;
  employeeId?: string;
  roles: StaffRole[];
  isRecorder: boolean;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  approvedAt?: string;
  comment?: string;
  openingApprovalStatus?: 'Pending' | 'Approved' | 'Rejected';
  openingApprovedAt?: string;
  openingComment?: string;
}

export interface BidCommitteeRecord {
  status: 'None' | 'Pending Approval' | 'Approved' | 'Rejected';
  members: BidCommitteeMemberRecord[];
  recorderUserId?: string;
  recorderName?: string;
  preparedByUserId: string;
  preparedByName: string;
  preparedAt: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionNote?: string;
}

export interface SealedBidResultRecord {
  status: 'None' | 'Submitted' | 'Approved' | 'Rejected';
  submittedByUserId: string;
  submittedByName: string;
  submittedAt: string;
  openingDate: string;
  tenderBoxRef?: string;
  summaryNote?: string;
  unlockedForAnalysis: boolean;
  memberApprovalsUpdatedAt?: string;
}

export interface TenderAnalysisRecord {
  analysisRef: string;
  analysisDate: string;
  preparedByUserId: string;
  preparedByName: string;
  preparedAt: string;
  recommendedBidId?: string;
  recommendedGarageId?: string;
  recommendedGarageName?: string;
  lowestBidId?: string;
  lowestGarageName?: string;
  lowestAmountETB?: number;
  surveyorBenchmarkBidId?: string;
  surveyorBenchmarkAmountETB?: number;
  evaluationSummary: string;
  priceComparisonNote?: string;
  completionComparisonNote?: string;
  committeeDecisionNote: string;
  status: 'Prepared' | 'Finalized';
  isAutoGenerated?: boolean;
  lastModifiedByUserId?: string;
  lastModifiedByName?: string;
  lastModifiedAt?: string;
  removed?: boolean;
  removedByUserId?: string;
  removedByName?: string;
  removedAt?: string;
  removalReason?: string;
}

export interface BidAnalysisEntryRecord {
  id: string;
  bidId: string;
  garageId: string;
  garageName: string;
  isSurveyor: boolean;
  submissionChannel: BidReturnMethod;
  partsCostETB: number;
  laborCostETB: number;
  totalAmountETB: number;
  completionDays: number;
  rank?: number;
  varianceVsLowestETB?: number;
  variancePct?: number;
  varianceVsBenchmarkETB?: number;
  status: 'Active' | 'Removed';
  createdAt: string;
  createdBySystem: boolean;
  lastModifiedByUserId?: string;
  lastModifiedByName?: string;
  lastModifiedByRole?: string;
  lastModifiedAt?: string;
  modificationReason?: string;
  removedByUserId?: string;
  removedByName?: string;
  removedByRole?: string;
  removedAt?: string;
  removalReason?: string;
}

export interface BidAnalysisHistoryEntry {
  id: string;
  timestamp: string;
  actionType:
    | 'AUTO_INITIALIZED'
    | 'AUTO_ENTRY_ADDED'
    | 'AUTO_METRICS_FILLED'
    | 'EXPLICIT_ENTRY_MODIFIED'
    | 'EXPLICIT_ENTRY_REMOVED'
    | 'EXPLICIT_ANALYSIS_MODIFIED'
    | 'EXPLICIT_ANALYSIS_REMOVED';
  actorUserId: string;
  actorName: string;
  actorRole: string;
  reason: string;
  targetGarageId?: string;
  targetBidderName?: string;
  targetField?: string;
  previousValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
}

export interface BidAnalysisRecord {
  analysisRef: string;
  status: 'Active' | 'Finalized' | 'Removed';
  entries: BidAnalysisEntryRecord[];
  lowestBidId?: string;
  lowestGarageName?: string;
  lowestAmountETB?: number;
  surveyorBenchmarkBidId?: string;
  surveyorBenchmarkAmountETB?: number;
  recommendedBidId?: string;
  recommendedGarageId?: string;
  recommendedGarageName?: string;
  evaluationSummary?: string;
  priceComparisonNote?: string;
  completionComparisonNote?: string;
  committeeDecisionNote?: string;
  createdAt: string;
  lastAutoMaintainedAt: string;
  lastModifiedByUserId?: string;
  lastModifiedByName?: string;
  lastModifiedByRole?: string;
  lastModifiedAt?: string;
  removedByUserId?: string;
  removedByName?: string;
  removedByRole?: string;
  removedAt?: string;
  removalReason?: string;
}

export interface AssessmentTypeChangeRequestRecord {
  status: 'Pending Approval' | 'Approved' | 'Rejected';
  fromType: 'Joint' | 'Non-Joint';
  toType: 'Joint' | 'Non-Joint';
  fromJointAssessmentMode?: JointAssessmentMode;
  fromJointDealerId?: string;
  fromJointDealerName?: string;
  toJointAssessmentMode?: JointAssessmentMode;
  toJointDealerId?: string;
  toJointDealerName?: string;
  remark: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByRole: string;
  requestedAt: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionNote?: string;
}

export interface ExtendedClaimRecord extends ClaimRecord {
  policyVerificationStatus:
    | 'Pending'
    | 'Pending Manager Approval'
    | 'Verified'
    | 'Rejected'
    | 'Expired';
  policyVerifiedBy?: string;
  policyVerifiedByUserId?: string;
  policyVerifiedAt?: string;
  policyVerificationRejectionNote?: string;
  underwritingPreparedByUserId?: string;
  underwritingPreparedByName?: string;
  underwritingPreparedAt?: string;
  underwritingDetails?: UnderwritingPolicyDetails;
  policeRequestStatus: 'Not Requested' | 'Submitted' | 'Received & Verified';
  accidentRoadContext?: AccidentRoadContext;
  accidentRoadContextUpdatedByName?: string;
  accidentRoadContextUpdatedAt?: string;
  assignedInvestigatorId?: string;
  assignedInvestigatorUsername?: string;
  assignedInvestigatorName?: string;
  assignedInvestigatorBranchId?: string;
  assignedInvestigatorBranchName?: string;
  assignedInvestigatorRequesterBranchId?: string;
  assignedInvestigatorRequesterBranchName?: string;
  assignedInvestigatorAssignedByUserId?: string;
  assignedInvestigatorAssignedByName?: string;
  assignedInvestigatorAssignedAt?: string;
  assignedInvestigatorNote?: string;
  assignedInvestigatorApprovalStatus?:
    | 'Not Required'
    | 'Pending Approval'
    | 'Approved'
    | 'Declined';
  assignedInvestigatorReviewedByUserId?: string;
  assignedInvestigatorReviewedByName?: string;
  assignedInvestigatorReviewedByRole?: string;
  assignedInvestigatorReviewedAt?: string;
  assignedInvestigatorReviewNote?: string;
  assignedInvestigatorDeclineReason?: string;
  policeReportRequest?: PoliceReportRequestRecord;
  receivedPoliceReportFile?: AttachedPoliceReportFile;
  pendingPoliceReport?: PendingPoliceReportSubmission;
  drivingLicenseStatus?:
    | 'Not Submitted'
    | 'Pending Acceptance'
    | 'Accepted'
    | 'Declined';
  drivingLicenseFile?: AttachedDrivingLicenseFile;
  drivingLicenseReviewedByUserId?: string;
  drivingLicenseReviewedByName?: string;
  drivingLicenseReviewedByRole?: string;
  drivingLicenseReviewedAt?: string;
  drivingLicenseDeclineReason?: string;
  towingProvider?: string;
  handoverDetails?: VehicleHandoverDetails;
  investigationSummary?: string;
  investigationReport?: InvestigationReportRecord;
  assessmentRequestPreparedBy?: string;
  assessmentRequestStatus: 'None' | 'Pending Approval' | 'Approved' | 'Returned';
  assessmentRequestApprovedBy?: string;
  assessmentRequestApprovedByUserId?: string;
  assessmentRequestApprovedAt?: string;
  assessmentRequestModifiedBy?: string;
  assessmentRequestModifiedAt?: string;
  assessmentRequestModificationRemark?: string;
  assessmentApprovalAcknowledgedByUserIds?: string[];
  assignedSupervisorId?: string;
  assignedSupervisorUsername?: string;
  assignedSupervisorName?: string;
  assignedSupervisorAt?: string;
  assignedSupervisorBy?: string;
  assignedSurveyorId?: string;
  assignedSurveyorUsername?: string;
  assignedSurveyorName?: string;
  assignedSurveyorAt?: string;
  assignedSurveyorBy?: string;
  preliminaryReport?: PreliminarySurveyReport;
  assessmentPartyType?: AssessmentPartyType;
  assessmentRequests?: ClaimAssessmentRequestRecord[];
  assessmentType?: 'Joint' | 'Non-Joint';
  jointAssessmentMode?: JointAssessmentMode;
  jointDealerId?: string;
  jointDealerName?: string;
  assessmentTypeChangeRequest?: AssessmentTypeChangeRequestRecord;
  assessmentTypeChangeHistory?: AssessmentTypeChangeRequestRecord[];
  bidInvitationStatus: 'None' | 'Pending Approval' | 'Open for Bids' | 'Awarded';
  bidReturnMethod?: BidReturnMethod;
  bidPreparedBy?: string;
  bidPreparedByName?: string;
  bidApprovedBy?: string;
  bidApprovedByName?: string;
  bidApprovedAt?: string;
  bidRejectionNote?: string;
  bidDurationDays?: number;
  bidSubmittedAt?: string;
  bidEndDate?: string;
  bidEndDateNotified?: boolean;
  bidOpeningRequested?: boolean;
  bidOpeningRequestedByUserId?: string;
  bidOpeningRequestedByName?: string;
  bidOpeningRequestedAt?: string;
  bidOpeningRequestNote?: string;
  bidOpeningApproved?: boolean;
  bidOpeningApprovedAt?: string;
  rebidCount?: number;
  lastRebidAt?: string;
  lastRebidByName?: string;
  lastRebidReason?: string;
  lastRebidDurationDays?: number;
  invitedGarageIds: string[];
  invitedBiddersHiddenBeforeOpening?: boolean;
  sealedBidReceipts?: SealedBidReceiptRecord[];
  allSealedBidsDelivered?: AllSealedBidsDeliveredAlert;
  bids: GarageBidRecord[];
  bidAnalysis?: BidAnalysisRecord;
  bidAnalysisHistory?: BidAnalysisHistoryEntry[];
  bidCommittee?: BidCommitteeRecord;
  sealedBidResult?: SealedBidResultRecord;
  tenderAnalysis?: TenderAnalysisRecord;
  surveyorBidOpinion?: {
    recommendedBidId?: string;
    comment: string;
    reviewedByUserId: string;
    reviewedByName: string;
    reviewedAt: string;
  };
  winningGarageId?: string;
  jointInvoiceGarageSelection?: JointInvoiceGarageSelectionRecord;
  jointInvoice?: JointAssessmentInvoiceRecord;
  workOrder?: WorkOrderRecord;
  workOrders?: WorkOrderRecord[];
  clientAssessmentDispatches?: ClientAssessmentReportDispatchRecord[];
  towingRequest?: TowingRequestRecord;
  readyForAssessment?: ReadyForAssessmentRecord;
  postBidOutcome?: PostBidOutcomeRecord;
  recoveryReleaseRequest?: RecoveryReleaseRequestRecord;
  excessContributionCollection?: ExcessContributionCollectionRecord;
  satisfactionFormSentAt?: string;
  satisfactionFormSentByName?: string;
  satisfactionFormSentNote?: string;
  postRepairAssessmentRequest?: PostRepairAssessmentRequestRecord;
  postRepairAssessment?: PostRepairAssessmentRecord;
  clientSatisfactionForm?: ClientSatisfactionFormRecord;
  satisfactionDocument?: SatisfactionDocumentAttachment;
  releaseRequest?: ReleaseRequestRecord;
  additionalRepairs: AdditionalRepairRecord[];
  recoveryCase?: {
    responsibleParty: string;
    thirdPartyPlate?: string;
    thirdPartyInsurer?: string;
    amountETB: number;
    collectedETB: number;
    status: 'Open' | 'In Collection' | 'Settled';
    transferred?: boolean;
    currentBranchId?: string;
    currentBranchName?: string;
    assignedCollectorUserId?: string;
    assignedCollectorName?: string;
    transferredByUserId?: string;
    transferredByName?: string;
    transferredAt?: string;
    transferNote?: string;
    transferHistory?: RecoveryTransferHistoryEntry[];
    collectionHistory?: RecoveryCollectionPaymentEntry[];
    updatedAt: string;
    updatedByName?: string;
  };
  branchTransferHistory?: ClaimBranchTransferEntry[];
  pendingBranchTransfer?: PendingClaimBranchTransferRecord;
}

export interface ExcessContributionCollectionRecord {
  excessAmountETB: number;
  contributionAmountETB: number;
  totalDueETB: number;
  bankAccountInfo?: string;
  notes?: string;
  sentAt: string;
  sentByUserId: string;
  sentByName: string;
  status: 'Sent to Client' | 'Payment Submitted' | 'Verified';
  paymentReference?: string;
  paymentDate?: string;
  paidAmountETB?: number;
  clientNote?: string;
  bankInvoiceAttachment?: WorkflowAttachmentFile;
  submittedAt?: string;
  verifiedAt?: string;
  verifiedByUserId?: string;
  verifiedByName?: string;
}

export interface PostRepairAssessmentRequestRecord {
  requestedAt: string;
  requestedByUserId: string;
  requestedByName: string;
  note?: string;
}

export type ClaimFileTransferStageKey =
  | 'verified'
  | 'towing_requested'
  | 'towing_assigned'
  | 'handover_finished'
  | 'police_and_license'
  | 'assessment_requested'
  | 'preliminary_submitted';

export interface ClaimFileTransferStageSnapshot {
  key: ClaimFileTransferStageKey;
  label: string;
  completed: boolean;
  detail?: string;
}

export interface PendingClaimBranchTransferRecord {
  id: string;
  claimRef: string;
  claimNumber?: string;
  plateNumber?: string;
  insuredName?: string;
  claimStatus: ClaimRecord['status'];
  fromBranchId: string;
  fromBranchName: string;
  fromBranchCode: string;
  toBranchId: string;
  toBranchName: string;
  toBranchCode: string;
  reason?: string;
  currentStageKey: ClaimFileTransferStageKey | 'not_verified';
  currentStageLabel: string;
  stages: ClaimFileTransferStageSnapshot[];
  status: 'Pending Approval' | 'Rejected';
  requestedByUserId: string;
  requestedByName: string;
  requestedByRole: string;
  requestedAt: string;
  rejectedByUserId?: string;
  rejectedByName?: string;
  rejectedByRole?: string;
  rejectedAt?: string;
  rejectionReason?: string;
}

export interface ClaimBranchTransferEntry {
  id: string;
  claimRef: string;
  claimNumber?: string;
  plateNumber?: string;
  insuredName?: string;
  claimStatus: ClaimRecord['status'];
  fromBranchId: string;
  fromBranchName: string;
  fromBranchCode: string;
  toBranchId: string;
  toBranchName: string;
  toBranchCode: string;
  reason?: string;
  transferStageKey?: ClaimFileTransferStageKey | 'not_verified';
  transferStageLabel?: string;
  transferStages?: ClaimFileTransferStageSnapshot[];
  requestedByUserId?: string;
  requestedByName?: string;
  requestedByRole?: string;
  requestedAt?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNote?: string;
  transferredByUserId: string;
  transferredByName: string;
  transferredByRole: string;
  transferredAt: string;
}

export interface RecoveryTransferHistoryEntry {
  id: string;
  fromBranchId: string;
  fromBranchName: string;
  toBranchId: string;
  toBranchName: string;
  assignedCollectorUserId?: string;
  assignedCollectorName?: string;
  transferredByUserId: string;
  transferredByName: string;
  transferredByRole: string;
  transferredAt: string;
  note?: string;
}

export interface RecoveryCollectionPaymentEntry {
  id: string;
  amountETB: number;
  paymentDate: string;
  receiptRef?: string;
  note?: string;
  recordedByUserId: string;
  recordedByName: string;
  recordedByRole: string;
  recordedAt: string;
}

export type JointInvoiceStatus =
  | 'Not Submitted'
  | 'Submitted'
  | 'Returned'
  | 'Surveyor Verified'
  | 'Approved'
  | 'Rejected';

export interface JointInvoiceAttachmentFile {
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
}

export interface JointAssessmentInvoiceRecord {
  id: string;
  claimRef: string;
  assessmentRequestId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  vendorOrDealerName: string;
  garageId?: string;
  garageSourceType?: JointInvoiceGarageSourceType;
  isDealer?: boolean;
  partsCostETB: number;
  laborCostETB: number;
  totalAmountETB: number;
  completionDays?: number;
  notes?: string;
  invoiceFile?: JointInvoiceAttachmentFile;
  status: JointInvoiceStatus;
  submittedByUserId: string;
  submittedByName: string;
  submittedByRole: string;
  submittedAt: string;
  surveyorVerifiedByUserId?: string;
  surveyorVerifiedByName?: string;
  surveyorVerifiedByRole?: string;
  surveyorVerifiedAt?: string;
  surveyorVerificationNote?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
  approvalNote?: string;
  rejectedReason?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorUsername: string;
  actorRole: string;
  branchId: string;
  action: string;
  targetRef: string;
  detail: string;
}

export interface LoginHistoryEntry {
  id: string;
  timestamp: string;
  username: string;
  portalType: 'staff' | 'garage' | 'client';
  outcome: 'Success' | 'Denied' | 'Locked';
  reason: string;
}

export interface AuthSession {
  token: string;
  expiresAt: string;
  user: PortalUserPublic;
}

export interface ClientAuthSession {
  token: string;
  expiresAt: string;
  referenceNumber: string;
  accessKey?: string;
}

export interface PoliceReportAttachmentFile {
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
}

export interface SiteBrandingSettings {
  organizationName: string;
  organizationNameAmharic?: string;
  organizationShortName: string;
  idPrefix?: string;
  logoDataUrl: string;
  logoAlt: string;
  policeReportLogoDataUrl?: string;
  policeReportLogoLayout?: 'standard' | 'banner';
  policeReportHeaderAmharic?: string;
  policeReportDistrictAmharic?: string;
  policeReportTitleAmharic?: string;
  policeReportSubjectAmharic?: string;
  policeReportBodyParagraph1?: string;
  policeReportBodyParagraph2?: string;
  policeReportClosingText?: string;
  policeReportDefaultDepartment?: string;
  policeReportDefaultCity?: string;
  policeReportDepartments?: string[];
  policeReportAttachmentNote?: string;
  policeReportFormTitleAmharic?: string;
  includePoliceInvestigationForm?: boolean;
  policeReportAttachmentSource?: 'builtin_form' | 'uploaded_file';
  policeReportAttachmentFile?: PoliceReportAttachmentFile;
  policeReportRequestDateFormat?: CalendarDateFormat;
  policeReportAccidentDateFormat?: CalendarDateFormat;
  requirePoliceReportBeforeAssessment?: boolean;
  workOrderLogoDataUrl?: string;
  workOrderLogoLayout?: 'standard' | 'centered' | 'banner';
  workOrderHeaderAmharic?: string;
  workOrderHeaderTitle?: string;
  workOrderHeaderSubtitle?: string;
  workOrderHeaderBorderColor?: string;
  workOrderHeaderBorderStyle?: 'solid' | 'double' | 'none';
  workOrderTitleAmharic?: string;
  workOrderTitleEnglish?: string;
  workOrderDealerTitleAmharic?: string;
  workOrderDealerTitleEnglish?: string;
  workOrderSubjectAmharic?: string;
  workOrderSubjectEnglish?: string;
  workOrderBodyAmharic?: string;
  workOrderBodyEnglish?: string;
  workOrderTermsNote?: string;
  workOrderShowSeal?: boolean;
  workOrderShowPartsTable?: boolean;
  policeReportHeaderTitle?: string;
  policeReportHeaderSubtitle?: string;
  preliminarySurveyLogoDataUrl?: string;
  preliminarySurveyLogoLayout?: 'standard' | 'centered' | 'banner';
  preliminarySurveyHeaderAmharic?: string;
  preliminarySurveyHeaderTitle?: string;
  preliminarySurveyHeaderSubtitle?: string;
  preliminarySurveyReportTitleAmharic?: string;
  preliminarySurveyReportTitleEnglish?: string;
  preliminarySurveyShowDistrict?: boolean;
  preliminarySurveyShowSeal?: boolean;
  preliminarySurveyHeaderBorderColor?: string;
  preliminarySurveyHeaderBorderStyle?: 'solid' | 'double' | 'none';
  releaseRequestLogoDataUrl?: string;
  releaseRequestRightLogoDataUrl?: string;
  releaseRequestLogoLayout?: 'standard' | 'centered' | 'banner';
  releaseRequestHeaderAmharic?: string;
  releaseRequestDistrictAmharic?: string;
  releaseRequestTitleLine1Amharic?: string;
  releaseRequestTitleLine2Amharic?: string;
  releaseRequestBodyParagraph1?: string;
  releaseRequestBodyParagraph2?: string;
  releaseRequestClosingText?: string;
  releaseRequestDefaultCity?: string;
  releaseRequestDateFormat?: CalendarDateFormat;
  releaseRequestShowLogos?: boolean;
  releaseRequestShowSignatureLine?: boolean;
  releaseRequestApprovalLabel?: string;
  recoveryReleaseLogoDataUrl?: string;
  recoveryReleaseRightLogoDataUrl?: string;
  recoveryReleaseLogoLayout?: 'standard' | 'centered' | 'banner';
  recoveryReleaseHeaderAmharic?: string;
  recoveryReleaseDistrictAmharic?: string;
  recoveryReleaseTitleAmharic?: string;
  recoveryReleaseTitleEnglish?: string;
  recoveryReleaseBodyParagraph1?: string;
  recoveryReleaseBodyParagraph2?: string;
  recoveryReleaseClosingText?: string;
  recoveryReleaseDefaultCity?: string;
  recoveryReleaseDefaultLocation?: string;
  recoveryReleaseDateFormat?: CalendarDateFormat;
  recoveryReleaseShowLogos?: boolean;
  recoveryReleaseShowSignatureLine?: boolean;
  satisfactionFormLogoDataUrl?: string;
  satisfactionFormRightLogoDataUrl?: string;
  satisfactionFormLogoLayout?: 'standard' | 'centered' | 'banner';
  satisfactionFormHeaderAmharic?: string;
  satisfactionFormDistrictAmharic?: string;
  satisfactionFormTitleAmharic?: string;
  satisfactionFormTitleEnglish?: string;
  satisfactionFormSubtitleLine1Amharic?: string;
  satisfactionFormSubtitleLine2Amharic?: string;
  satisfactionFormUnchangedPartsHeading?: string;
  satisfactionFormEnglishDeclarationText?: string;
  satisfactionFormShowEnglishSection?: boolean;
  satisfactionFormIntroText?: string;
  satisfactionFormDeclarationText?: string;
  satisfactionFormSignatureLabel?: string;
  satisfactionFormDefaultCity?: string;
  satisfactionFormDateFormat?: CalendarDateFormat;
  satisfactionFormShowLogos?: boolean;
  satisfactionFormShowSignatureLine?: boolean;
  postRepairAssessmentLogoDataUrl?: string;
  postRepairAssessmentRightLogoDataUrl?: string;
  postRepairAssessmentLogoLayout?: 'standard' | 'centered' | 'banner';
  postRepairAssessmentHeaderAmharic?: string;
  postRepairAssessmentDistrictAmharic?: string;
  postRepairAssessmentTitleAmharic?: string;
  postRepairAssessmentTitleEnglish?: string;
  postRepairAssessmentRequestTitle?: string;
  postRepairAssessmentToLabel?: string;
  postRepairAssessmentFromLabel?: string;
  postRepairAssessmentKindLabel?: string;
  postRepairAssessmentSurveyReportHeading?: string;
  postRepairAssessmentIntroNote?: string;
  postRepairAssessmentChecklistItems?: string[];
  postRepairAssessmentTermsNote?: string;
  postRepairAssessmentDateFormat?: CalendarDateFormat;
  postRepairAssessmentShowLogos?: boolean;
  postRepairAssessmentShowSignatureLine?: boolean;
  towingRequestLogoDataUrl?: string;
  towingRequestRightLogoDataUrl?: string;
  towingRequestLogoLayout?: 'standard' | 'centered' | 'banner';
  towingRequestHeaderAmharic?: string;
  towingRequestDistrictAmharic?: string;
  towingRequestTitleLine1Amharic?: string;
  towingRequestTitleLine2Amharic?: string;
  towingRequestFaxLabel?: string;
  towingRequestFaxNumber?: string;
  towingRequestRequesterSectionTitle?: string;
  towingRequestRecoverySectionTitle?: string;
  towingRequestRequesterRoleCaption?: string;
  towingRequestRecoverySupervisorLabel?: string;
  towingRequestShowRecoverySection?: boolean;
  towingRequestBodyParagraph1?: string;
  towingRequestBodyParagraph2?: string;
  towingRequestClosingText?: string;
  towingRequestDefaultCity?: string;
  towingRequestDateFormat?: CalendarDateFormat;
  towingRequestShowLogos?: boolean;
  towingRequestShowSignatureLine?: boolean;
  towingRequestShowDetailsTable?: boolean;
  handoverFormLogoDataUrl?: string;
  handoverFormRightLogoDataUrl?: string;
  handoverFormLogoLayout?: 'standard' | 'centered' | 'banner';
  handoverFormHeaderAmharic?: string;
  handoverFormDistrictAmharic?: string;
  handoverFormTitleAmharic?: string;
  handoverFormTitleEnglish?: string;
  handoverFormSection1Title?: string;
  handoverFormSection2Title?: string;
  handoverFormDefaultYardLocation?: string;
  handoverFormReceivedByLabel?: string;
  handoverFormDeliveredByLabel?: string;
  handoverFormTermsNote?: string;
  handoverFormDateFormat?: CalendarDateFormat;
  handoverFormShowLogos?: boolean;
  handoverFormShowChecklist?: boolean;
  investigationReportLogoDataUrl?: string;
  investigationReportRightLogoDataUrl?: string;
  investigationReportLogoLayout?: 'standard' | 'centered' | 'banner';
  investigationReportHeaderAmharic?: string;
  investigationReportDistrictAmharic?: string;
  investigationReportTitleAmharic?: string;
  investigationReportTitleEnglish?: string;
  investigationReportFrontSectionTitle?: string;
  investigationReportBackSectionTitle?: string;
  investigationReportBackIntroNote?: string;
  investigationReportBackCustomItems?: string[];
  investigationReportRecommendationLabel?: string;
  investigationReportInvestigatorLabel?: string;
  investigationReportReviewerLabel?: string;
  investigationReportTermsNote?: string;
  investigationReportDateFormat?: CalendarDateFormat;
  investigationReportShowLogos?: boolean;
  investigationReportIncludeBackPage?: boolean;
  investigationReportShowPhotoGallery?: boolean;
  policyVerificationLogoDataUrl?: string;
  policyVerificationRightLogoDataUrl?: string;
  policyVerificationLogoLayout?: 'standard' | 'centered' | 'banner';
  policyVerificationHeaderAmharic?: string;
  policyVerificationDistrictAmharic?: string;
  policyVerificationTitleAmharic?: string;
  policyVerificationTitleEnglish?: string;
  policyVerificationSectionATitle?: string;
  policyVerificationSectionBTitle?: string;
  policyVerificationSectionCTitle?: string;
  policyVerificationPreparedByLabel?: string;
  policyVerificationApprovedByLabel?: string;
  policyVerificationTermsNote?: string;
  policyVerificationDateFormat?: CalendarDateFormat;
  policyVerificationShowLogos?: boolean;
  policyVerificationShowThirdPartyLimits?: boolean;
  policyVerificationShowSignatureLine?: boolean;
  footerHeadline: string;
  footerContactLine: string;
  footerCopyright: string;
  sidebarBgColor: string;
  sidebarTextColor: string;
  buttonBgColor: string;
  buttonTextColor: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SurveyorOption {
  id: string;
  fullName: string;
  fullNameAmharic?: string;
  titleAmharic?: string;
  username: string;
  employeeId: string;
  branchId?: string;
  userGroup?: UserGroup;
  crossBranchAccess: boolean;
  roles: StaffRole[];
}

export interface StaffDirectoryOption {
  id: string;
  fullName: string;
  fullNameAmharic?: string;
  title?: string;
  titleAmharic?: string;
  username: string;
  employeeId: string;
  department: string;
  userGroup?: UserGroup;
  phone?: string;
  branchId?: string;
  crossBranchAccess: boolean;
  roles: StaffRole[];
}

export interface BranchDocumentTransferFile {
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
}

export type BranchDocumentTransferStatus =
  | 'Pending Acceptance'
  | 'Accepted'
  | 'Rejected';

export interface BranchDocumentTransferRecord {
  id: string;
  transferNumber: string;
  fromBranchId: string;
  fromBranchName: string;
  fromBranchCode: string;
  targetBranchId: string;
  targetBranchName: string;
  targetBranchCode: string;
  targetRole?: StaffRole;
  claimRef?: string;
  claimNumber?: string;
  plateNumber?: string;
  insuredName?: string;
  driverName?: string;
  policeReportFile?: BranchDocumentTransferFile;
  policeReportAccountableParty?: PoliceReportAccountableParty;
  policeReportThirdPartyDamageDetails?: PoliceReportThirdPartyDamageDetails;
  drivingLicenseFile?: BranchDocumentTransferFile;
  notes?: string;
  sentByUserId: string;
  sentByName: string;
  sentByRole: string;
  sentAt: string;
  status: BranchDocumentTransferStatus;
  attachedClaimRef?: string;
  attachedClaimNumber?: string;
  acceptedByUserId?: string;
  acceptedByName?: string;
  acceptedByRole?: string;
  acceptedAt?: string;
  acceptanceNote?: string;
  rejectedByUserId?: string;
  rejectedByName?: string;
  rejectedByRole?: string;
  rejectedAt?: string;
  rejectionReason?: string;
}

export type DailyReportScopeMode = 'all_branches' | 'branch_scoped';

export type DailyReportDrivableFilter = 'all' | 'drivable' | 'non_drivable';

export type DailyReportMetricKey =
  | 'all'
  | 'notifications'
  | 'towing'
  | 'handovers'
  | 'assessments'
  | 'preliminary'
  | 'released'
  | 'recovery_center'
  | 'active_claims';

export interface DailyReportMetrics {
  dailyNotifications: number;
  dailyTowingRequests: number;
  dailyHandovers: number;
  dailyAssessmentRequests: number;
  dailyPreliminaryReports: number;
  dailyReleasedVehicles: number;
  totalInRecoveryCenter: number;
  totalActiveClaims: number;
}

export interface DailyReportBranchRow extends DailyReportMetrics {
  branchId: string;
  branchCode: string;
  branchName: string;
  region: string;
  isOwnBranch?: boolean;
  drivableCount: number;
  nonDrivableCount: number;
}

export interface DailyReportDayRow {
  date: string;
  dailyNotifications: number;
  dailyTowingRequests: number;
  dailyHandovers: number;
  dailyAssessmentRequests: number;
  dailyPreliminaryReports: number;
  dailyReleasedVehicles: number;
}

export interface DailyReportClaimItem {
  referenceNumber: string;
  claimNumber?: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  plateNumber: string;
  insuredName: string;
  drivableStatus: 'drivable' | 'non_drivable';
  status: ClaimRecord['status'];
  statusUpdatedAt?: string;
  submittedAt: string;
  notificationDate: string;
  towingRequestDate?: string;
  handoverDate?: string;
  assessmentRequestDates: string[];
  preliminaryReportDates: string[];
  releasedVehicleDate?: string;
  inRecoveryCenter: boolean;
  recoveryYardLocation?: string;
  isActiveClaim: boolean;
  matchedMetrics: DailyReportMetricKey[];
  canInspectInClaimsPanel: boolean;
}

export type ReportPeriodType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'custom';

export interface DailyReportResponse {
  scopeMode: DailyReportScopeMode;
  scopeLabel: string;
  period: ReportPeriodType;
  fromDate: string;
  toDate: string;
  selectedDate: string;
  todayDate: string;
  drivableFilter: DailyReportDrivableFilter;
  summary: DailyReportMetrics;
  byBranch: DailyReportBranchRow[];
  dailySeries: DailyReportDayRow[];
  availableBranches: Array<{
    id: string;
    code: string;
    name: string;
    region: string;
  }>;
  matchingClaims: DailyReportClaimItem[];
  totalMatchedClaims: number;
}

export type RecoveryCollectionFilterStatus =
  | 'all'
  | 'ready_for_transfer'
  | 'transferred'
  | 'in_collection'
  | 'settled';

export interface RecoveryCollectionItem {
  referenceNumber: string;
  claimNumber?: string;
  originBranchId: string;
  originBranchCode: string;
  originBranchName: string;
  currentBranchId: string;
  currentBranchCode: string;
  currentBranchName: string;
  plateNumber: string;
  insuredName: string;
  thirdPartyName: string;
  thirdPartyPolicyDetails?: string;
  claimStatus: ClaimRecord['status'];
  settlementLabel: string;
  settledDate?: string;
  settledAmountETB: number;
  policeReportNo?: string;
  accountableParty: PoliceReportAccountableParty | 'Unspecified';
  transferred: boolean;
  collectionStatus: 'Ready for Transfer' | 'Open' | 'In Collection' | 'Settled';
  recoverableAmountETB: number;
  collectedAmountETB: number;
  outstandingAmountETB: number;
  assignedCollectorUserId?: string;
  assignedCollectorName?: string;
  transferredByName?: string;
  transferredAt?: string;
  transferNote?: string;
  transferHistory: RecoveryTransferHistoryEntry[];
  collectionHistory: RecoveryCollectionPaymentEntry[];
  updatedAt?: string;
  canTransfer: boolean;
  canCollect: boolean;
  canInspectInClaimsPanel: boolean;
}

export interface RecoveryCollectionSummary {
  totalCases: number;
  readyForTransferCount: number;
  transferredOpenCount: number;
  inCollectionCount: number;
  settledCount: number;
  totalRecoverableETB: number;
  totalCollectedETB: number;
  totalOutstandingETB: number;
}

export interface RecoveryCollectorOption {
  id: string;
  fullName: string;
  username: string;
  employeeId: string;
  branchId?: string;
  branchName?: string;
  roles: StaffRole[];
  isDedicatedCollector: boolean;
}

export interface RecoveryCollectionResponse {
  scopeMode: DailyReportScopeMode;
  scopeLabel: string;
  canManage: boolean;
  summary: RecoveryCollectionSummary;
  items: RecoveryCollectionItem[];
  collectors: RecoveryCollectorOption[];
  availableBranches: Array<{
    id: string;
    code: string;
    name: string;
    region: string;
  }>;
}
