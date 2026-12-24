import type {
  ClaimFileTransferStageKey,
  ClaimFileTransferStageSnapshot,
  ExtendedClaimRecord,
} from '../types/portal.ts';
import { hasAssignedTowingCrane } from './roleHelpers.ts';

export interface ClaimFileTransferEvaluation {
  eligible: boolean;
  currentStageKey: ClaimFileTransferStageKey | 'not_verified';
  currentStageLabel: string;
  stages: ClaimFileTransferStageSnapshot[];
  completedCount: number;
}

export function evaluateClaimFileTransferStages(
  claim: Pick<
    ExtendedClaimRecord,
    | 'form'
    | 'accidentRoadContext'
    | 'investigationReport'
    | 'policyVerificationStatus'
    | 'towingRequest'
    | 'towingProvider'
    | 'handoverDetails'
    | 'policeRequestStatus'
    | 'receivedPoliceReportFile'
    | 'drivingLicenseStatus'
    | 'drivingLicenseFile'
    | 'assessmentRequestStatus'
    | 'assessmentRequests'
    | 'preliminaryReport'
  >
): ClaimFileTransferEvaluation {
  const isVerified = claim.policyVerificationStatus === 'Verified';
  const isTowingRequested = Boolean(
    claim.towingRequest ||
      (typeof claim.towingProvider === 'string' && claim.towingProvider.trim())
  );
  const isTowingAssigned =
    hasAssignedTowingCrane(claim.towingRequest) ||
    Boolean(typeof claim.towingProvider === 'string' && claim.towingProvider.trim());
  const isHandoverFinished = Boolean(claim.handoverDetails);

  const isOffRoad =
    claim.form?.drivableStatus === 'drivable' &&
    claim.accidentRoadContext === 'off_road';
  const isNonDrivable = claim.form?.drivableStatus === 'non_drivable';
  const investigationApproved =
    claim.investigationReport?.approvalStatus === 'Approved';
  const policeReportDone =
    claim.policeRequestStatus === 'Received & Verified' ||
    Boolean(claim.receivedPoliceReportFile);
  const policeDone = isOffRoad
    ? investigationApproved
    : policeReportDone && (!isNonDrivable || investigationApproved);
  const licenseDone =
    claim.drivingLicenseStatus === 'Accepted' || Boolean(claim.drivingLicenseFile);
  const isPoliceAndLicenseDone = policeDone && licenseDone;
  const policeLabel = isOffRoad
    ? 'Investigator Report (Off-Road)'
    : isNonDrivable
    ? 'Police & Investigation Reports (Insured)'
    : 'Police Report';
  const policeLicenseDetail = isPoliceAndLicenseDone
    ? `${policeLabel} complete & Driving Licence accepted`
    : isNonDrivable && policeReportDone && !investigationApproved
    ? `Police Report complete (Third Party eligible) · Investigation Report pending (Insured)${
        licenseDone ? ' · Driving Licence accepted' : ' · Driving Licence pending'
      }`
    : policeDone
    ? `${policeLabel} complete · Driving Licence pending`
    : licenseDone
    ? `Driving Licence accepted · ${policeLabel} pending`
    : `Awaiting ${policeLabel} & Driving Licence`;

  const isAssessmentRequested =
    claim.assessmentRequestStatus === 'Pending Approval' ||
    claim.assessmentRequestStatus === 'Approved' ||
    Boolean(
      claim.assessmentRequests?.some(
        (ar) => ar.status === 'Pending Approval' || ar.status === 'Approved'
      )
    );

  const isPreliminarySubmitted = Boolean(
    claim.preliminaryReport ||
      claim.assessmentRequests?.some(
        (ar) =>
          ar.preliminaryReportStatus === 'Submitted' ||
          ar.preliminaryReportStatus === 'Approved'
      )
  );

  const stages: ClaimFileTransferStageSnapshot[] = [
    {
      key: 'verified',
      label: 'Verified',
      completed: isVerified,
      detail: isVerified
        ? 'Underwriting verification approved'
        : `Status: ${claim.policyVerificationStatus || 'Pending'}`,
    },
    {
      key: 'towing_requested',
      label: 'Towing Requested',
      completed: isTowingRequested,
      detail: claim.towingRequest
        ? claim.towingRequest.approvalStatus === 'Approved'
          ? 'Approved towing request'
          : claim.towingRequest.approvalStatus || 'Requested'
        : undefined,
    },
    {
      key: 'towing_assigned',
      label: 'Towing Assigned',
      completed: isTowingAssigned,
      detail: claim.towingProvider || claim.towingRequest?.assignedCranePlateNo || undefined,
    },
    {
      key: 'handover_finished',
      label: 'Handover Finished (Vehicle Arrived on Recovery Center)',
      completed: isHandoverFinished,
      detail: claim.handoverDetails?.storageLocation || undefined,
    },
    {
      key: 'police_and_license',
      label: 'Police Report & Driving Licence',
      completed: isPoliceAndLicenseDone,
      detail: policeLicenseDetail,
    },
    {
      key: 'assessment_requested',
      label: 'Assessment Requested',
      completed: isAssessmentRequested,
      detail:
        claim.assessmentRequestStatus && claim.assessmentRequestStatus !== 'None'
          ? claim.assessmentRequestStatus
          : undefined,
    },
    {
      key: 'preliminary_submitted',
      label: 'Preliminary Submitted (Amharic Report)',
      completed: isPreliminarySubmitted,
      detail: claim.preliminaryReport?.approvalStatus || undefined,
    },
  ];

  let currentStageKey: ClaimFileTransferStageKey | 'not_verified' = 'not_verified';
  let currentStageLabel = 'Pending Verification';
  for (const stage of stages) {
    if (stage.completed) {
      currentStageKey = stage.key;
      currentStageLabel = stage.label;
    }
  }

  return {
    eligible: isVerified,
    currentStageKey,
    currentStageLabel,
    stages,
    completedCount: stages.filter((s) => s.completed).length,
  };
}
