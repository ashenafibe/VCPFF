import type { BranchInfo } from '../types/claim';
import type { ExtendedClaimRecord, PortalUserPublic } from '../types/portal';
import { isRecoveryCenterBranch } from './branchHelpers';
import {
  areDigitalBidsUnlockedForViewing,
  formatBidEndDateDisplay,
  getDigitalBidSubmissionStats,
  hasAssignedTowingCrane,
  hasEffectiveRole,
  isAuditorRole,
  isBidEndDateReached,
  isDigitalBiddingClosed,
  isDrivableAssessmentSupervisorRole,
  isExecutiveDirectorRole,
  isGarageSupervisorFocusRole,
  isInsuredNonDrivableAddisAbabaCase,
  isNonDrivableNonJointAddisAbabaCase,
  isPreliminaryReportApproved,
  isSystemAdminGroupUser,
  isTowingRequestApproved,
} from './roleHelpers';

export type ApprovalNotificationKind =
  | 'underwriting_verification'
  | 'towing_request'
  | 'driving_license_acceptance'
  | 'assessment_request'
  | 'assessment_type_change'
  | 'garage_invitation'
  | 'bid_committee'
  | 'sealed_bid_result'
  | 'joint_invoice_approval'
  | 'work_order'
  | 'post_bid_total_loss'
  | 'additional_repair'
  | 'release_request_approval'
  | 'release_authorization'
  | 'police_report_acceptance'
  | 'preliminary_report_review'
  | 'claim_branch_transfer'
  | 'tp_bidder_quota_approval'
  | 'tp_insurance_bidders_approval'
  | 'tp_prelim_supervisor_approval'
  | 'tp_insurance_eval_approval'
  | 'garage_registration';

export interface ApprovalNotificationItem {
  id: string;
  kind: ApprovalNotificationKind;
  title: string;
  summary: string;
  claimRef?: string;
  claimLabel?: string;
  plateNumber?: string;
  insuredName?: string;
  requestedBy?: string;
  requestedAt?: string;
  targetModule: 'claims' | 'garages-admin';
}

export function getPendingApprovalsForClaim(
  user: PortalUserPublic,
  claim: ExtendedClaimRecord
): ApprovalNotificationItem[] {
  if (user.portalType !== 'staff' || isSystemAdminGroupUser(user)) {
    return [];
  }

  const items: ApprovalNotificationItem[] = [];
  const isExecutive = isExecutiveDirectorRole(user.roles);
  const isPureAuditor =
    isAuditorRole(user.roles) &&
    !hasEffectiveRole(
      user.roles,
      'Director',
      'Vice Director',
      'Claim Manager',
      'Branch Supervisor',
      'Claim Adjuster',
      'Underwriting Manager',
      'Underwriter',
      'Surveyor',
      'Surveyor Supervisor',
      'Surveyor Head',
      'Non-Technical Manager',
      'Recovery Director'
    );

  if (isPureAuditor || isGarageSupervisorFocusRole(user)) {
    return [];
  }

  const claimLabel = claim.claimNumber || claim.referenceNumber;
  const plateNumber = claim.form.plateNumber;
  const insuredName = claim.form.insuredName;
  const isPolicyVerified = claim.policyVerificationStatus === 'Verified';
  const isDrivableOffRoad =
    claim.form.drivableStatus === 'drivable' &&
    claim.accidentRoadContext === 'off_road';
  const isPoliceVerifiedAndAttached = isDrivableOffRoad
    ? claim.investigationReport?.approvalStatus === 'Approved'
    : claim.policeRequestStatus === 'Received & Verified' &&
      Boolean(claim.receivedPoliceReportFile);
  const isAssessmentReportConfirmed =
    (Boolean(claim.surveyorReportSummary) &&
      claim.clientFeedbackStatus !== 'Reassessment Requested') ||
    claim.clientFeedbackStatus === 'Approved';
  const canEditAssessmentContent = !isAssessmentReportConfirmed || isExecutive;
  const isJointClaim =
    (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';

  // 1. Damage Assessment Request Approvals — emit for EVERY pending request (Insured & Third Party)
  if (hasEffectiveRole(user.roles, 'Claim Manager')) {
    const requestItems = Array.isArray(claim.assessmentRequests)
      ? claim.assessmentRequests
      : [];
    let emittedFromArray = false;
    for (const ar of requestItems) {
      if (ar.status !== 'Pending Approval') continue;
      if (ar.preparedByUserId && ar.preparedByUserId === user.id) continue;
      emittedFromArray = true;
      const modeDetail =
        ar.assessmentType === 'Joint' && ar.jointAssessmentMode
          ? ar.jointAssessmentMode === 'Invoice Assessment'
            ? 'Joint · Invoice Assessment'
            : `Joint · ${ar.jointDealerName || 'Authorized Dealer'}`
          : ar.assessmentType || 'Joint';
      const beneficiaryLabel =
        ar.partyType === 'Third Party'
          ? ar.thirdPartyVehicleRequester
            ? `Beneficiary: ${ar.thirdPartyVehicleRequester}`
            : `Third Party${ar.thirdPartyDamageCategory ? ` ${ar.thirdPartyDamageCategory}` : ''}`
          : 'Beneficiary: Insured';
      const descPart = ar.damagedItemLabel
        ? `${ar.damagedItemLabel}${ar.plateNumber ? ` [${ar.plateNumber}]` : ''}`
        : `${ar.partyType} Assessment`;
      items.push({
        id: `claim-assessment:${claim.referenceNumber}:${ar.id}:${ar.preparedAt || ar.preparedByUserId || ''}`,
        kind: 'assessment_request',
        title:
          ar.partyType === 'Third Party'
            ? `Third-Party Assessment Approval Requested (${ar.id})`
            : `Damage Assessment Approval Requested (${ar.id})`,
        summary: `${descPart} · ${beneficiaryLabel} · ${modeDetail} awaiting Claim Manager approval.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber: ar.plateNumber || plateNumber,
        insuredName,
        requestedBy: ar.preparedByName,
        requestedAt: ar.preparedAt,
        targetModule: 'claims',
      });
    }
    const primaryMatchesArray =
      requestItems.length > 0 &&
      requestItems.some(
        (ar) =>
          ar.status === 'Pending Approval' &&
          (ar.partyType === (claim.assessmentPartyType || 'Insured') ||
            ar.sequenceNo === 1)
      );
    if (
      !emittedFromArray &&
      !primaryMatchesArray &&
      claim.assessmentRequestStatus === 'Pending Approval' &&
      claim.assessmentRequestPreparedBy !== user.id &&
      canEditAssessmentContent
    ) {
      const modeDetail =
        claim.assessmentType === 'Joint' && claim.jointAssessmentMode
          ? claim.jointAssessmentMode === 'Invoice Assessment'
            ? 'Joint · Invoice Assessment'
            : `Joint · ${claim.jointDealerName || 'Authorized Dealer'}`
          : claim.assessmentType || 'Joint';
      items.push({
        id: `claim-assessment:${claim.referenceNumber}:${claim.assessmentRequestPreparedBy || ''}:${claim.assessmentType || ''}`,
        kind: 'assessment_request',
        title: 'Damage Assessment Approval Requested',
        summary: `${modeDetail} assessment request awaiting Claim Manager approval.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        targetModule: 'claims',
      });
    }
  }

  // 2. Assessment Type Change Request Approval
  if (
    claim.assessmentTypeChangeRequest?.status === 'Pending Approval' &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.assessmentTypeChangeRequest.requestedByUserId !== user.id &&
    canEditAssessmentContent
  ) {
    const req = claim.assessmentTypeChangeRequest;
    items.push({
      id: `claim-assessment-type:${claim.referenceNumber}:${req.requestedAt}`,
      kind: 'assessment_type_change',
      title: 'Assessment Type Change Approval Requested',
      summary: `${req.fromType} → ${req.toType} · ${req.remark}`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: `${req.requestedByName} (${req.requestedByRole})`,
      requestedAt: req.requestedAt,
      targetModule: 'claims',
    });
  }

  // 3. Garage / Bidder Invitation Approval (Non-Joint only)
  if (
    !isJointClaim &&
    claim.bidInvitationStatus === 'Pending Approval' &&
    claim.invitedGarageIds.length > 0 &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.bidPreparedBy !== user.id
  ) {
    const methodLabel =
      claim.bidReturnMethod === 'Sealed Box' ? 'Sealed Box' : 'Digital Form';
    items.push({
      id: `claim-garage-invite:${claim.referenceNumber}:${claim.invitedGarageIds.join(',')}:${methodLabel}`,
      kind: 'garage_invitation',
      title: 'Garage Invitation Approval Requested',
      summary: `${claim.invitedGarageIds.length} invited bidder(s) via ${methodLabel} awaiting Claim Manager approval.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.bidPreparedByName,
      targetModule: 'claims',
    });
  }

  // 4. Bid Committee Proposal Approval (Non-Joint only)
  if (
    !isJointClaim &&
    claim.bidCommittee?.status === 'Pending Approval' &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.bidCommittee.preparedByUserId !== user.id
  ) {
    items.push({
      id: `claim-bid-committee:${claim.referenceNumber}:${claim.bidCommittee.preparedAt}`,
      kind: 'bid_committee',
      title: 'Bid Committee Approval Requested',
      summary: `${claim.bidCommittee.members.length}-member Bid Committee awaiting Claim Manager approval.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.bidCommittee.preparedByName,
      requestedAt: claim.bidCommittee.preparedAt,
      targetModule: 'claims',
    });
  }

  // 5. Sealed Bid Result Member Approval (Non-Joint only)
  if (
    !isJointClaim &&
    claim.bidCommittee?.status === 'Approved' &&
    claim.sealedBidResult?.status === 'Submitted' &&
    claim.bidCommittee.members.some(
      (m) => m.userId === user.id && m.approvalStatus === 'Pending'
    )
  ) {
    items.push({
      id: `claim-sealed-result:${claim.referenceNumber}:${claim.sealedBidResult.submittedAt}`,
      kind: 'sealed_bid_result',
      title: 'Sealed Bid Result Committee Approval Requested',
      summary: `${claim.bids.length} sealed bid(s) submitted (${claim.sealedBidResult.openingDate}) — your committee member approval is required.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.sealedBidResult.submittedByName,
      requestedAt: claim.sealedBidResult.submittedAt,
      targetModule: 'claims',
    });
  }

  // 5a. Digital Bid Opening Approval (End Date Arrived OR Early Opening Requested by Manager/Opener)
  if (
    !isJointClaim &&
    (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
    claim.bidInvitationStatus === 'Open for Bids' &&
    (Boolean(claim.bidEndDate) || Boolean(claim.bidOpeningRequested)) &&
    (isBidEndDateReached(claim) || Boolean(claim.bidOpeningRequested)) &&
    !areDigitalBidsUnlockedForViewing(claim) &&
    claim.bidCommittee?.status === 'Approved' &&
    claim.bidCommittee.members.some(
      (m) => m.userId === user.id && m.openingApprovalStatus !== 'Approved'
    )
  ) {
    items.push({
      id: `claim-bid-opening:${claim.referenceNumber}:${claim.bidOpeningRequestedAt || claim.bidEndDate || ''}`,
      kind: 'sealed_bid_result',
      title: claim.bidOpeningRequested
        ? 'Bid Opening Approval Requested by Opener — Committee Approval Required'
        : 'Bid End Date Arrived — Digital Bid Opening Approval Required',
      summary: claim.bidOpeningRequested
        ? `${claim.bidOpeningRequestedByName || 'Manager / Opener'} requested all Bid Committee members to approve opening submitted digital bids for analysis. No one can view submitted bids until all members approve.`
        : `Bidding ended on ${formatBidEndDateDisplay(claim.bidEndDate)} (${claim.bids.length} bid(s) submitted). All Bid Committee members must approve opening before submitted digital bids can be viewed.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.bidOpeningRequestedByName,
      requestedAt: claim.bidOpeningRequestedAt || claim.bidEndDate,
      targetModule: 'claims',
    });
  }

  // 5a1. Digital Form Deadline Passed with < 75% Submitted -> Claim Manager Rebid Notification
  if (
    !isJointClaim &&
    (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
    claim.bidInvitationStatus === 'Open for Bids' &&
    isBidEndDateReached(claim) &&
    hasEffectiveRole(user.roles, 'Claim Manager', 'Director', 'Vice Director')
  ) {
    const stats = getDigitalBidSubmissionStats(claim);
    if (stats.isBelow75Percent) {
      items.push({
        id: `claim-digital-rebid:${claim.referenceNumber}:${claim.rebidCount || 0}:${claim.bidEndDate || ''}`,
        kind: 'garage_invitation',
        title: `Rebid Required — Only ${stats.percent}% Submitted (< 75%)`,
        summary: `Digital bidding ended on ${formatBidEndDateDisplay(claim.bidEndDate)} with ${stats.submittedCount}/${stats.totalInvited} (${stats.percent}%) invited bidders submitted. Reinitiate Rebid — Surveyor submitted result will stay as it is.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        requestedAt: claim.bidEndDate,
        targetModule: 'claims',
      });
    }
  }

  // 5a2. Surveyor Digital Bid Check / Approval Chain (Non-Drivable Insured: Sup Check -> Head Approve; Third Party / Drivable: Sup Approve)
  if (
    !isJointClaim &&
    (claim.bidReturnMethod || 'Digital Form') === 'Digital Form'
  ) {
    for (const bid of claim.bids || []) {
      const isSurv =
        bid.garageId === 'bidder-surveyor' ||
        String(bid.garageId || '').startsWith('surveyor:');
      if (!isSurv) continue;
      if (
        bid.surveyorBidApprovalStatus === 'Pending Supervisor Check' &&
        hasEffectiveRole(user.roles, 'Surveyor Supervisor')
      ) {
        items.push({
          id: `claim-surv-bid-sup:${claim.referenceNumber}:${bid.id}:${bid.submittedAt}`,
          kind: 'sealed_bid_result',
          title: bid.surveyorBidRequiresHeadApproval
            ? 'Surveyor Digital Bid Check Required (Supervisor)'
            : 'Surveyor Digital Bid Approval Required (Supervisor)',
          summary: bid.surveyorBidRequiresHeadApproval
            ? `${bid.garageName} submitted a digital bid (non-drivable insured vehicle) — check and forward to Surveyor Head for final approval.`
            : `${bid.garageName} submitted a digital bid (third-party / drivable vehicle) — Surveyor Supervisor approval required.`,
          claimRef: claim.referenceNumber,
          claimLabel,
          plateNumber,
          insuredName,
          requestedBy: bid.recordedByName || bid.garageName,
          requestedAt: bid.submittedAt,
          targetModule: 'claims',
        });
      } else if (
        bid.surveyorBidApprovalStatus === 'Pending Head Approval' &&
        hasEffectiveRole(user.roles, 'Surveyor Head')
      ) {
        items.push({
          id: `claim-surv-bid-head:${claim.referenceNumber}:${bid.id}:${bid.surveyorBidCheckedAt || bid.submittedAt}`,
          kind: 'sealed_bid_result',
          title: 'Surveyor Digital Bid Final Approval Required (Surveyor Head)',
          summary: `${bid.garageName}'s digital bid (non-drivable insured vehicle) was checked by ${bid.surveyorBidCheckedByName || 'Surveyor Supervisor'} — Surveyor Head approval required.`,
          claimRef: claim.referenceNumber,
          claimLabel,
          plateNumber,
          insuredName,
          requestedBy: bid.surveyorBidCheckedByName || bid.garageName,
          requestedAt: bid.surveyorBidCheckedAt || bid.submittedAt,
          targetModule: 'claims',
        });
      }
    }
  }

  // 5b. Joint Assessment Invoice Approval (Supervisor for Invoice Assessment / Claim Manager)
  const isInvoiceAssessmentMode =
    (claim.jointAssessmentMode ||
      claim.preliminaryReport?.jointAssessmentMode) === 'Invoice Assessment';
  const canApproveJointInvRole = isInvoiceAssessmentMode
    ? hasEffectiveRole(
        user.roles,
        'Surveyor Supervisor',
        'Branch Supervisor',
        'Surveyor Head',
        'Claim Manager'
      )
    : hasEffectiveRole(user.roles, 'Claim Manager');
  if (
    isJointClaim &&
    claim.jointInvoice?.status === 'Surveyor Verified' &&
    canApproveJointInvRole &&
    claim.jointInvoice.submittedByUserId !== user.id &&
    claim.jointInvoice.surveyorVerifiedByUserId !== user.id
  ) {
    items.push({
      id: `claim-joint-invoice:${claim.referenceNumber}:${claim.jointInvoice.surveyorVerifiedAt || claim.jointInvoice.submittedAt}`,
      kind: 'joint_invoice_approval',
      title: isInvoiceAssessmentMode
        ? 'Invoice Assessment Awaiting Supervisor Approval'
        : 'Joint Assessment Invoice Approval Requested',
      summary: `Invoice ${claim.jointInvoice.invoiceNumber} (${claim.jointInvoice.totalAmountETB.toLocaleString()} ETB) accepted by ${claim.jointInvoice.surveyorVerifiedByName || 'Surveyor'} — awaiting ${isInvoiceAssessmentMode ? 'Supervisor' : 'Claim Manager'} approval.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy:
        claim.jointInvoice.surveyorVerifiedByName ||
        claim.jointInvoice.submittedByName,
      requestedAt:
        claim.jointInvoice.surveyorVerifiedAt ||
        claim.jointInvoice.submittedAt,
      targetModule: 'claims',
    });
  }

  // 6. Work Order Approval
  if (
    claim.workOrder?.status === 'Pending Approval' &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.workOrder.preparedByUserId !== user.id
  ) {
    items.push({
      id: `claim-work-order:${claim.referenceNumber}:${claim.workOrder.id}`,
      kind: 'work_order',
      title: 'Work Order Approval Requested',
      summary: `${claim.workOrder.id} · ${claim.workOrder.garageName} (${claim.workOrder.authorizedAmountETB.toLocaleString()} ETB) prepared by Claim Adjuster ${claim.workOrder.preparedByName} — awaiting Claim Manager approval.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.workOrder.preparedByName,
      targetModule: 'claims',
    });
  }

  // 6b. Post-Bid Total Loss Classification Approval
  if (
    !isJointClaim &&
    claim.postBidOutcome?.outcome === 'Total Loss' &&
    claim.postBidOutcome.approvalStatus === 'Pending Manager Approval' &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.postBidOutcome.decidedByUserId !== user.id
  ) {
    items.push({
      id: `claim-total-loss:${claim.referenceNumber}:${claim.postBidOutcome.decidedAt}`,
      kind: 'post_bid_total_loss',
      title: 'Total Loss Classification Approval Requested',
      summary: `Post-bid analysis classified vehicle as Total Loss${
        claim.postBidOutcome.settlementAmountETB !== undefined
          ? ` (Settlement Est: ${claim.postBidOutcome.settlementAmountETB.toLocaleString()} ETB)`
          : ''
      } — awaiting Claim Manager approval.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.postBidOutcome.decidedByName,
      requestedAt: claim.postBidOutcome.decidedAt,
      targetModule: 'claims',
    });
  }

  // 7. Additional Repair Item Approvals
  for (const rep of claim.additionalRepairs || []) {
    if (rep.status !== 'Pending Review') continue;
    const needsMyReview =
      (hasEffectiveRole(user.roles, 'Claim Manager') && !rep.managerApproved) ||
      (hasEffectiveRole(user.roles, 'Surveyor', 'Surveyor Head') &&
        !rep.surveyorAccepted) ||
      (hasEffectiveRole(user.roles, 'Claim Adjuster') && !rep.adjusterReviewed);
    if (needsMyReview) {
      items.push({
        id: `claim-additional-repair:${claim.referenceNumber}:${rep.id}`,
        kind: 'additional_repair',
        title: 'Additional Repair Approval Requested',
        summary: `${rep.description} (${rep.estimatedCostETB.toLocaleString()} ETB) submitted for review.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        requestedBy: rep.garageName,
        requestedAt: rep.submittedAt,
        targetModule: 'claims',
      });
    }
  }

  // 7b. Release Request from Garage (Claim Adjuster prepared -> Claim Manager Approval)
  if (
    claim.releaseRequest?.approvalStatus === 'Pending Claim Manager Approval' &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.releaseRequest.preparedByUserId !== user.id
  ) {
    items.push({
      id: `claim-release-request:${claim.referenceNumber}:${claim.releaseRequest.preparedAt}`,
      kind: 'release_request_approval',
      title: 'Release Request from Garage Approval Requested',
      summary: `${claim.releaseRequest.garageName} (${claim.releaseRequest.plateNumber}) prepared by ${claim.releaseRequest.preparedByName} — review and approve Release Request.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.releaseRequest.preparedByName,
      requestedAt: claim.releaseRequest.preparedAt,
      targetModule: 'claims',
    });
  }

  // 8. Final Vehicle Release Authorization
  if (claim.workOrder?.status === 'Final Inspection Passed') {
    const needsManagerRelease =
      hasEffectiveRole(user.roles, 'Claim Manager') &&
      !claim.workOrder.releaseClaimManagerApprovedBy;
    const needsNonTechRelease =
      hasEffectiveRole(user.roles, 'Non-Technical Manager') &&
      !claim.workOrder.releaseNonTechAuthorizedBy;
    if (needsManagerRelease || needsNonTechRelease) {
      items.push({
        id: `claim-release-auth:${claim.referenceNumber}:${claim.workOrder.id}`,
        kind: 'release_authorization',
        title: 'Vehicle Release Approval Requested',
        summary: `Final repair inspection passed at ${claim.workOrder.garageName} — awaiting release authorization.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        targetModule: 'claims',
      });
    }
  }

  // 9. Role-Forwarded Traffic Police Report Acceptance
  if (
    isPolicyVerified &&
    claim.pendingPoliceReport?.status === 'Pending Acceptance' &&
    claim.pendingPoliceReport.submittedByUserId !== user.id &&
    (!isPoliceVerifiedAndAttached || isExecutive) &&
    hasEffectiveRole(
      user.roles,
      'Claim Adjuster',
      'Claim Manager',
      'Underwriting Manager',
      'Director',
      'Vice Director'
    )
  ) {
    const pr = claim.pendingPoliceReport;
    items.push({
      id: `claim-police-report:${claim.referenceNumber}:${pr.id}`,
      kind: 'police_report_acceptance',
      title: 'Submitted Police Report Acceptance Requested',
      summary: `${pr.file.name} submitted by ${pr.submittedByName} (${pr.submittedByRole}).`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: pr.submittedByName,
      requestedAt: pr.submittedAt,
      targetModule: 'claims',
    });
  }

  // 10. Underwriting Claim Verification Approval (Underwriting Manager)
  if (
    claim.policyVerificationStatus === 'Pending Manager Approval' &&
    Boolean(claim.underwritingDetails) &&
    hasEffectiveRole(user.roles, 'Underwriting Manager') &&
    claim.underwritingPreparedByUserId !== user.id
  ) {
    items.push({
      id: `claim-uw-verify:${claim.referenceNumber}:${claim.underwritingPreparedAt || claim.underwritingDetails?.updatedAt || ''}`,
      kind: 'underwriting_verification',
      title: 'Claim Verification Approval Requested',
      summary: `Policy ${claim.underwritingDetails?.policyNo || claim.form.policyNo} underwriting details saved — review and approve Claim Verification.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy:
        claim.underwritingPreparedByName || claim.underwritingDetails?.updatedBy,
      requestedAt:
        claim.underwritingPreparedAt || claim.underwritingDetails?.updatedAt,
      targetModule: 'claims',
    });
  }

  // 10b. Towing Request Approval (Claim Manager, Non-Drivable only)
  if (
    isPolicyVerified &&
    claim.form.drivableStatus !== 'drivable' &&
    claim.towingRequest?.approvalStatus === 'Pending Manager Approval' &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.towingRequest.preparedByUserId !== user.id
  ) {
    items.push({
      id: `claim-towing-request:${claim.referenceNumber}:${claim.towingRequest.preparedAt || ''}`,
      kind: 'towing_request',
      title: 'Towing Request Approval Requested',
      summary: `Towing Request (${claim.towingRequest.claimFileNo}${
        claim.towingRequest.pickupLocation
          ? ` · ${claim.towingRequest.pickupLocation}`
          : ''
      }) saved by ${claim.towingRequest.preparedByName} — review and approve before Tower Supervisor assignment.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: `${claim.towingRequest.preparedByName} (${claim.towingRequest.preparedByRole})`,
      requestedAt: claim.towingRequest.preparedAt,
      targetModule: 'claims',
    });
  }

  // 11. Driving Licence Acceptance Requested
  const hasClientLicenseDoc = (claim.form.evidenceFiles || []).some(
    (f) => f.category === 'Driver License' && Boolean(f.previewUrl)
  );
  const licenseStatus =
    claim.drivingLicenseStatus ||
    (hasClientLicenseDoc ? 'Pending Acceptance' : 'Not Submitted');
  if (
    isPolicyVerified &&
    licenseStatus === 'Pending Acceptance' &&
    (Boolean(claim.drivingLicenseFile) || hasClientLicenseDoc) &&
    claim.drivingLicenseFile?.submittedByUserId !== user.id &&
    hasEffectiveRole(
      user.roles,
      'Claim Adjuster',
      'Claim Manager',
      'Underwriting Manager',
      'Director',
      'Vice Director'
    )
  ) {
    items.push({
      id: `claim-driving-license:${claim.referenceNumber}:${claim.drivingLicenseFile?.submittedAt || claim.submittedAt}`,
      kind: 'driving_license_acceptance',
      title: 'Driving Licence Acceptance Requested',
      summary: `Driving Licence (${claim.form.licenseNo || claim.drivingLicenseFile?.name || 'uploaded file'}) submitted — review and accept before Assessment Request.`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: claim.drivingLicenseFile?.submittedByName || claim.form.driverName,
      requestedAt: claim.drivingLicenseFile?.submittedAt || claim.submittedAt,
      targetModule: 'claims',
    });
  }

  // 12. Preliminary Assessment Report Review / Verification / Final Approval
  const prelim = claim.preliminaryReport;
  if (prelim && canEditAssessmentContent) {
    const branchLabel = prelim.branchName || claim.branchName;
    const isDrivableSelfSupervisor =
      (prelim.workflowType === 'drivable' ||
        claim.form.drivableStatus === 'drivable') &&
      prelim.preparedById === user.id &&
      isDrivableAssessmentSupervisorRole(user.roles);
    if (
      prelim.approvalStatus === 'Pending Branch Supervisor Review' &&
      (isDrivableSelfSupervisor ||
        (hasEffectiveRole(user.roles, 'Branch Supervisor') &&
          prelim.preparedById !== user.id))
    ) {
      items.push({
        id: `claim-prelim-review:${claim.referenceNumber}:${prelim.preparedAt}:branch`,
        kind: 'preliminary_report_review',
        title: isDrivableSelfSupervisor
          ? 'Preliminary Report Ready for Supervisor Approval (Drivable)'
          : 'Preliminary Report Review Required (Drivable)',
        summary: isDrivableSelfSupervisor
          ? `Branch "${branchLabel}" drivable assessment conducted by you (${prelim.preparedByName}) — review and approve your assessment.`
          : `Branch "${branchLabel}" preliminary assessment submitted by ${prelim.preparedByName} — review and approve or reject.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        requestedBy: prelim.preparedByName,
        requestedAt: prelim.preparedAt,
        targetModule: 'claims',
      });
    } else if (
      isNonDrivableNonJointAddisAbabaCase(claim) &&
      prelim.approvalStatus === 'Pending Surveyor Supervisor Verification' &&
      hasEffectiveRole(user.roles, 'Surveyor Supervisor') &&
      prelim.preparedById !== user.id
    ) {
      items.push({
        id: `claim-prelim-review:${claim.referenceNumber}:${prelim.preparedAt}:supervisor-check`,
        kind: 'preliminary_report_review',
        title: 'Preliminary Report Check Required (Non-Joint · Addis Ababa)',
        summary: `Branch "${branchLabel}" non-drivable non-joint report prepared by ${prelim.preparedByName} — check and forward to Surveyor Head for approval.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        requestedBy: prelim.preparedByName,
        requestedAt: prelim.preparedAt,
        targetModule: 'claims',
      });
    } else if (
      isNonDrivableNonJointAddisAbabaCase(claim) &&
      prelim.approvalStatus === 'Pending Technical Head Approval' &&
      hasEffectiveRole(user.roles, 'Surveyor Head') &&
      prelim.preparedById !== user.id &&
      prelim.verifiedByUserId !== user.id
    ) {
      items.push({
        id: `claim-prelim-review:${claim.referenceNumber}:${prelim.verifiedAt || prelim.preparedAt}:head-approve`,
        kind: 'preliminary_report_review',
        title: 'Preliminary Report Approval Required (Surveyor Head)',
        summary: `Branch "${branchLabel}" non-drivable non-joint report checked by ${prelim.verifiedByName || 'Surveyor Supervisor'} — grant final Surveyor Head approval or reject.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        requestedBy: prelim.verifiedByName || prelim.preparedByName,
        requestedAt: prelim.verifiedAt || prelim.preparedAt,
        targetModule: 'claims',
      });
    } else if (
      !isNonDrivableNonJointAddisAbabaCase(claim) &&
      (prelim.approvalStatus === 'Pending Surveyor Supervisor Verification' ||
        prelim.approvalStatus === 'Pending Technical Head Approval') &&
      hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head') &&
      prelim.preparedById !== user.id
    ) {
      items.push({
        id: `claim-prelim-review:${claim.referenceNumber}:${prelim.preparedAt}:approve`,
        kind: 'preliminary_report_review',
        title: 'Preliminary Report Approval Required (Non-Drivable)',
        summary: `Branch "${branchLabel}" non-drivable report prepared by ${prelim.preparedByName} — review and approve or reject.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        requestedBy: prelim.preparedByName,
        requestedAt: prelim.preparedAt,
        targetModule: 'claims',
      });
    }
  }

  // 13. Claim File Transfer (Claim Adjuster request -> Claim Manager approval)
  if (
    claim.pendingBranchTransfer?.status === 'Pending Approval' &&
    hasEffectiveRole(user.roles, 'Claim Manager') &&
    claim.pendingBranchTransfer.requestedByUserId !== user.id
  ) {
    const p = claim.pendingBranchTransfer;
    items.push({
      id: `claim-branch-transfer:${claim.referenceNumber}:${p.id}`,
      kind: 'claim_branch_transfer',
      title: 'Claim File Transfer Approval Requested',
      summary: `${p.fromBranchName} → ${p.toBranchName} · Stage: ${p.currentStageLabel}${
        p.reason ? ` (${p.reason})` : ''
      }`,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      requestedBy: p.requestedByName,
      requestedAt: p.requestedAt,
      targetModule: 'claims',
    });
  }

  // 14. Third-Party Vehicle Requests (Owner Split Bidding & Insurance Assessment Evaluation)
  for (const ar of claim.assessmentRequests || []) {
    if (
      ar.partyType !== 'Third Party' ||
      ar.thirdPartyDamageCategory !== 'Vehicle' ||
      ar.status !== 'Approved'
    ) {
      continue;
    }
    const tpItemDesc = `${ar.damagedItemLabel}${ar.plateNumber ? ` [${ar.plateNumber}]` : ''}`;
    if (ar.thirdPartyVehicleRequester === 'Insurance') {
      const ev = ar.thirdPartyInsuranceEvaluation;
      if (
        ev?.status === 'Submitted' &&
        hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head') &&
        (ev.checkedByUserId !== user.id || isExecutive)
      ) {
        items.push({
          id: `tp-eval-approve:${claim.referenceNumber}:${ar.id}:${ev.checkedAt || ''}`,
          kind: 'tp_insurance_eval_approval',
          title: `Third-Party Evaluation Approval (${ar.id})`,
          summary: `${tpItemDesc}: Surveyor ${ev.checkedByName || 'Surveyor'} submitted evaluation (${ev.evaluatedAmountETB.toLocaleString()} ETB) — Branch Survey Supervisor approval required.`,
          claimRef: claim.referenceNumber,
          claimLabel,
          plateNumber,
          insuredName,
          requestedBy: ev.checkedByName,
          requestedAt: ev.checkedAt,
          targetModule: 'claims',
        });
      }
    } else {
      if (
        ar.preliminaryReportStatus === 'Submitted' &&
        hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head') &&
        (ar.preliminaryReport?.preparedById !== user.id || isExecutive)
      ) {
        items.push({
          id: `tp-prelim-approve:${claim.referenceNumber}:${ar.id}:${ar.preliminaryUpdatedAt || ''}`,
          kind: 'tp_prelim_supervisor_approval',
          title: `Third-Party Preliminary Report Approval (${ar.id})`,
          summary: `${tpItemDesc}: Surveyor preliminary report awaiting Branch Survey Supervisor approval.`,
          claimRef: claim.referenceNumber,
          claimLabel,
          plateNumber,
          insuredName,
          requestedBy: ar.preliminaryUpdatedByName,
          requestedAt: ar.preliminaryUpdatedAt,
          targetModule: 'claims',
        });
      }
      const bidding = ar.thirdPartyOwnerBidding;
      if (
        bidding?.quotaStatus === 'Pending Manager Approval' &&
        hasEffectiveRole(user.roles, 'Claim Manager') &&
        (bidding.quotaSetByUserId !== user.id || isExecutive)
      ) {
        items.push({
          id: `tp-quota-approve:${claim.referenceNumber}:${ar.id}:${bidding.quotaSetAt || ''}`,
          kind: 'tp_bidder_quota_approval',
          title: `Third-Party Bidder Split Approval (${ar.id})`,
          summary: `${tpItemDesc}: ${bidding.insuranceBidderCount} Insurance / ${bidding.clientBidderCount} Client split set by ${bidding.quotaSetByName || 'Claim Adjuster'} — Claim Manager approval required.`,
          claimRef: claim.referenceNumber,
          claimLabel,
          plateNumber,
          insuredName,
          requestedBy: bidding.quotaSetByName,
          requestedAt: bidding.quotaSetAt,
          targetModule: 'claims',
        });
      }
      if (
        bidding?.insuranceBiddersStatus === 'Pending Manager Approval' &&
        hasEffectiveRole(user.roles, 'Claim Manager') &&
        (bidding.insuranceBiddersPreparedByUserId !== user.id ||
          Boolean(bidding.insuranceBiddersUpdatedByUserId) ||
          isExecutive)
      ) {
        items.push({
          id: `tp-ins-bidders-approve:${claim.referenceNumber}:${ar.id}:${bidding.insuranceBiddersUpdatedAt || bidding.insuranceBiddersPreparedAt || ''}`,
          kind: 'tp_insurance_bidders_approval',
          title: `Insurance-Side Bidders Approval (${ar.id})`,
          summary: `${tpItemDesc}: ${bidding.insuranceBidders.length} Insurance-side bidder(s) prepared — Claim Manager / Director review and approval required.`,
          claimRef: claim.referenceNumber,
          claimLabel,
          plateNumber,
          insuredName,
          requestedBy:
            bidding.insuranceBiddersUpdatedByName ||
            bidding.insuranceBiddersPreparedByName,
          requestedAt:
            bidding.insuranceBiddersUpdatedAt ||
            bidding.insuranceBiddersPreparedAt,
          targetModule: 'claims',
        });
      }
    }
  }

  return items;
}

export function getPendingApprovalNotificationsForUser(
  user: PortalUserPublic,
  claims: ExtendedClaimRecord[],
  adminUsers: PortalUserPublic[] = []
): ApprovalNotificationItem[] {
  if (user.portalType !== 'staff') return [];

  if (isSystemAdminGroupUser(user)) {
    return adminUsers
      .filter((u) => u.portalType === 'garage' && u.status === 'Pending Approval')
      .map((g) => ({
        id: `garage-approval:${g.id}:${g.createdAt || ''}`,
        kind: 'garage_registration' as const,
        title: 'Garage Registration Approval Requested',
        summary: `${g.garageName || g.fullName}${
          g.garageLocation ? ` (${g.garageLocation})` : ''
        } awaiting admin activation.`,
        requestedBy: g.fullName,
        requestedAt: g.createdAt,
        targetModule: 'garages-admin' as const,
      }));
  }

  const all: ApprovalNotificationItem[] = [];
  for (const claim of claims) {
    if (claim.status === 'Closed' && !isExecutiveDirectorRole(user.roles)) {
      continue;
    }
    all.push(...getPendingApprovalsForClaim(user, claim));
  }
  return all;
}

export interface TechnicalAssessmentAlertItem {
  id: string;
  claimRef: string;
  claimLabel: string;
  plateNumber: string;
  insuredName: string;
  branchName: string;
  assessmentModeLabel: string;
  stageLabel: string;
  summary: string;
  approvedBy?: string;
  approvedAt?: string;
  assignedSurveyorName?: string;
  investigationSummary?: string;
  acknowledged: boolean;
}

export function isTechnicalTeamUser(user: PortalUserPublic): boolean {
  if (user.portalType !== 'staff' || isSystemAdminGroupUser(user)) {
    return false;
  }
  if (user.userGroup === 'Technical') {
    return true;
  }
  return user.roles.some(
    (r) =>
      r === 'Surveyor Head' ||
      r === 'Surveyor Supervisor' ||
      r === 'Surveyor' ||
      r === 'Garage Supervisor' ||
      r === 'Mechanic'
  );
}

export function getTechnicalAssessmentAlertForClaim(
  user: PortalUserPublic,
  claim: ExtendedClaimRecord
): TechnicalAssessmentAlertItem | null {
  if (!isTechnicalTeamUser(user)) return null;
  if (claim.assessmentRequestStatus !== 'Approved') return null;
  if (
    isPreliminaryReportApproved(claim.preliminaryReport) ||
    claim.surveyorReportSummary ||
    claim.status === 'Closed'
  ) {
    return null;
  }

  const isLeadOrSupervisor =
    user.roles.includes('Surveyor Head') ||
    user.roles.includes('Surveyor Supervisor') ||
    user.roles.includes('Garage Supervisor') ||
    (user.userGroup === 'Technical' &&
      !user.roles.includes('Surveyor') &&
      !user.roles.includes('Mechanic'));

  // Plain Surveyors and Mechanics only receive alerts for claims assigned to them
  if (
    !isLeadOrSupervisor &&
    claim.assignedSurveyorId !== user.id &&
    claim.readyForAssessment?.assignedMechanicUserId !== user.id
  ) {
    return null;
  }

  const assessmentModeLabel =
    claim.assessmentType === 'Non-Joint'
      ? 'Non-Joint Assessment'
      : claim.jointAssessmentMode === 'Invoice Assessment'
      ? 'Joint · Invoice Assessment'
      : claim.jointDealerName
      ? `Joint · Dealer (${claim.jointDealerName})`
      : 'Joint Assessment';

  let stageLabel = 'Assessment Approved — Ready for Technical Team';
  let summary =
    'Claim Manager approved the damage assessment request. Proceed with Technical Survey workflow.';

  const isAddisRecoveryRoute = isInsuredNonDrivableAddisAbabaCase(claim);
  const readyRec = claim.readyForAssessment;
  const readyLocLabel = readyRec
    ? readyRec.locationType === 'Other'
      ? `Other (${readyRec.locationDetail || ''})`
      : readyRec.locationDetail
      ? `Inside Garage (${readyRec.locationDetail})`
      : 'Inside Garage'
    : '';
  const readyMechanicLabel = readyRec?.assignedMechanicName
    ? ` · Assigned Mechanic: ${readyRec.assignedMechanicName}${
        readyRec.assignedMechanicPhone ? ` (${readyRec.assignedMechanicPhone})` : ''
      }`
    : '';
  const isAssignedSurveyorForClaim =
    claim.assignedSurveyorId === user.id ||
    Boolean(
      claim.assessmentRequests?.some((ar) => ar.assignedSurveyorId === user.id)
    );

  if (!claim.assignedSurveyorId) {
    if (isAddisRecoveryRoute && !claim.assignedSupervisorId) {
      stageLabel = 'Sent to Head Surveyor — Assign Recovery Center Supervisor';
      summary =
        'Insured Non-Drivable (Addis Ababa) assessment approved — Head Surveyor must assign a Recovery Center Supervisor.';
    } else if (isAddisRecoveryRoute && claim.assignedSupervisorId) {
      stageLabel = `Supervisor Assigned (${claim.assignedSupervisorName || 'Recovery Center'}) — Assign Surveyor`;
      summary =
        claim.assignedSupervisorId === user.id
          ? 'Assigned to you by Head Surveyor — assign a Recovery Center Surveyor to inspect the vehicle.'
          : `Assigned to Recovery Center Supervisor ${claim.assignedSupervisorName || ''} — awaiting Recovery Center Surveyor assignment.`;
    } else {
      stageLabel = readyRec?.assignedMechanicName
        ? 'Vehicle Ready for Assessment · Mechanic Assigned'
        : 'Awaiting Surveyor Assignment';
      summary = readyRec
        ? `Garage Supervisor marked vehicle Ready for Assessment on ${readyRec.assignDate} · ${readyLocLabel}${readyMechanicLabel}. Assign a Technical Surveyor to inspect vehicle damage.`
        : 'Assessment request approved — assign a Technical Surveyor and inspect vehicle damage.';
    }
  } else if (isAssignedSurveyorForClaim && !claim.preliminaryReport) {
    if (readyRec) {
      stageLabel = readyRec.assignedMechanicName
        ? 'Ready for Assessment · Mechanic Assigned'
        : 'Ready for Assessment — Conduct Survey';
      summary = `Garage Supervisor ${readyRec.preparedByName} marked vehicle Ready for Assessment on ${readyRec.assignDate} · Location: ${readyLocLabel}${readyMechanicLabel}. Proceed with Preliminary & Technical Survey.`;
    } else {
      stageLabel = 'Assigned to You — Prepare Preliminary Survey';
      summary =
        'Assessment request approved and assigned to you. Prepare the Preliminary & Technical Survey Report.';
    }
  } else if (!claim.preliminaryReport) {
    stageLabel = readyRec?.assignedMechanicName
      ? `Ready for Assessment · Mechanic Assigned (${readyRec.assignedMechanicName})`
      : `Surveyor Assigned (${claim.assignedSurveyorName || 'Surveyor'})`;
    summary = readyRec
      ? `Assigned to ${claim.assignedSurveyorName || 'Surveyor'} · Ready on ${readyRec.assignDate} (${readyLocLabel})${readyMechanicLabel}.`
      : `Assigned to ${claim.assignedSurveyorName || 'Surveyor'} — Preliminary Survey Report pending.`;
  } else if (claim.preliminaryReport.approvalStatus === 'Rejected') {
    stageLabel = 'Preliminary Report Rejected — Revision Needed';
    summary = `Preliminary report rejected${
      claim.preliminaryReport.rejectionReason
        ? `: "${claim.preliminaryReport.rejectionReason}"`
        : ''
    } — revise and resubmit.`;
  } else if (
    claim.preliminaryReport.approvalStatus === 'Pending Branch Supervisor Review'
  ) {
    stageLabel = 'Preliminary Survey Submitted — Branch Supervisor Review';
    summary = `Branch "${claim.preliminaryReport.branchName || claim.branchName}" preliminary report awaiting Branch Supervisor approval or rejection.`;
  } else if (
    claim.preliminaryReport.approvalStatus === 'Pending Surveyor Supervisor Verification' ||
    claim.preliminaryReport.approvalStatus === 'Pending Technical Head Approval'
  ) {
    stageLabel = 'Preliminary Survey Prepared — Supervisor Approval Pending';
    summary = `Branch "${claim.preliminaryReport.branchName || claim.branchName}" non-drivable report prepared by ${claim.preliminaryReport.preparedByName} — awaiting Supervisor approval.`;
  } else {
    stageLabel = 'Preliminary Survey Approved';
    summary = `Preliminary report approved (${claim.preliminaryReport.submissionMethod.toUpperCase()}) and sent to Client Portal.`;
  }

  const acknowledged = (
    claim.assessmentApprovalAcknowledgedByUserIds || []
  ).includes(user.id);

  return {
    id: `tech-assessment:${claim.referenceNumber}:${claim.assignedSurveyorId || 'unassigned'}:${claim.assessmentRequestApprovedAt || ''}:${readyRec?.surveyorNotifiedAt || readyRec?.updatedAt || readyRec?.preparedAt || ''}`,
    claimRef: claim.referenceNumber,
    claimLabel: claim.claimNumber || claim.referenceNumber,
    plateNumber: claim.form.plateNumber,
    insuredName: claim.form.insuredName,
    branchName: claim.branchName || claim.branchCode || claim.form.branchId,
    assessmentModeLabel,
    stageLabel,
    summary,
    approvedBy: claim.assessmentRequestApprovedBy,
    approvedAt: claim.assessmentRequestApprovedAt,
    assignedSurveyorName: claim.assignedSurveyorName,
    investigationSummary: claim.investigationSummary,
    acknowledged,
  };
}

export function getTechnicalAssessmentAlertsForUser(
  user: PortalUserPublic,
  claims: ExtendedClaimRecord[]
): TechnicalAssessmentAlertItem[] {
  if (!isTechnicalTeamUser(user)) return [];
  const list: TechnicalAssessmentAlertItem[] = [];
  for (const claim of claims) {
    const item = getTechnicalAssessmentAlertForClaim(user, claim);
    if (item) {
      list.push(item);
    }
  }
  return list;
}

export type TaskHandoffKind =
  | 'register_claim_no'
  | 'verify_policy'
  | 'dispatch_towing'
  | 'record_handover'
  | 'ready_for_assessment'
  | 'surveyor_ready_for_assessment'
  | 'submit_assessment_request'
  | 'verify_preliminary_report'
  | 'approve_preliminary_report'
  | 'revise_preliminary_report'
  | 'submit_final_survey_report'
  | 'client_reassessment_requested'
  | 'invite_bidders'
  | 'acknowledge_bid_submissions'
  | 'propose_bid_committee'
  | 'accept_sealed_box_bids'
  | 'submit_sealed_bid_result'
  | 'prepare_tender_analysis'
  | 'set_post_bid_outcome'
  | 'prepare_recovery_release'
  | 'select_winning_bid'
  | 'prepare_work_order'
  | 'submit_joint_invoice'
  | 'verify_joint_invoice'
  | 'post_repair_assessment'
  | 'garage_completion_followup'
  | 'final_repair_inspection'
  | 'client_satisfaction_pending'
  | 'prepare_release_request'
  | 'close_claim'
  | 'garage_submit_bid'
  | 'garage_submit_joint_invoice'
  | 'garage_execute_repair'
  | 'garage_release_vehicle'
  | 'tp_assign_surveyor'
  | 'tp_submit_prelim'
  | 'tp_set_bidder_quota'
  | 'tp_prepare_insurance_bidders'
  | 'tp_record_sealed_bidders'
  | 'tp_perform_bid_analysis'
  | 'tp_submit_insurance_eval'
  | 'tp_direct_payment';

export interface TaskHandoffNotificationItem {
  id: string;
  kind: TaskHandoffKind;
  completedStepLabel: string;
  nextTaskLabel: string;
  summary: string;
  claimRef: string;
  claimLabel: string;
  plateNumber: string;
  insuredName: string;
  branchName: string;
  targetModule: 'claims' | 'garage';
}

export interface TaskHandoffOptions {
  canAcceptSealedBids?: boolean;
  requirePoliceReportBeforeAssessment?: boolean;
  branches?: BranchInfo[];
}

function isSurveyorBenchmarkBidderId(garageId?: string): boolean {
  return (
    garageId === 'bidder-surveyor' ||
    String(garageId || '').startsWith('surveyor:')
  );
}

export function getTaskHandoffsForClaim(
  user: PortalUserPublic,
  claim: ExtendedClaimRecord,
  options: TaskHandoffOptions = {}
): TaskHandoffNotificationItem[] {
  if (claim.status === 'Closed') return [];

  const claimLabel = claim.claimNumber || claim.referenceNumber;
  const plateNumber = claim.form.plateNumber;
  const insuredName = claim.form.insuredName;
  const branchName = claim.branchName || claim.branchCode || claim.form.branchId;
  const isJointClaim =
    (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';

  if (user.portalType === 'garage') {
    const gid = user.garageId;
    if (!gid) return [];
    const items: TaskHandoffNotificationItem[] = [];

    // Garage 1: Bid invitation approved (Digital Form, Non-Joint only) -> Submit Bid
    if (
      !isJointClaim &&
      claim.bidInvitationStatus === 'Open for Bids' &&
      (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
      claim.invitedGarageIds.includes(gid) &&
      !claim.bids.some((b) => b.garageId === gid)
    ) {
      items.push({
        id: `handoff:garage_submit_bid:${claim.referenceNumber}:${claim.bidApprovedAt || ''}`,
        kind: 'garage_submit_bid',
        completedStepLabel: 'Garage Invitation Approved',
        nextTaskLabel: 'Submit Repair Price Bid',
        summary: `Digital bidding is open for ${claimLabel} (${plateNumber}). Submit your parts, labor, and completion days quote.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        branchName,
        targetModule: 'garage',
      });
    }

    // Garage 1b: Dealer Joint Assessment report approved (client notified, no approval required) -> Submit Joint Invoice
    if (
      isJointClaim &&
      claim.jointDealerId === gid &&
      Boolean(claim.surveyorReportSummary || isPreliminaryReportApproved(claim.preliminaryReport)) &&
      (!claim.jointInvoice ||
        claim.jointInvoice.status === 'Returned' ||
        claim.jointInvoice.status === 'Rejected')
    ) {
      const isRework =
        claim.jointInvoice?.status === 'Returned' ||
        claim.jointInvoice?.status === 'Rejected';
      items.push({
        id: `handoff:garage_submit_joint_invoice:${claim.referenceNumber}:${claim.jointInvoice?.status || 'ready'}:${claim.jointInvoice?.surveyorVerifiedAt || claim.jointInvoice?.approvedAt || ''}`,
        kind: 'garage_submit_joint_invoice',
        completedStepLabel: isRework
          ? `Joint Invoice ${claim.jointInvoice?.status}`
          : 'Joint Assessment Report Approved (Client Notified)',
        nextTaskLabel: isRework
          ? 'Revise & Resubmit Joint Assessment Invoice'
          : 'Submit Joint Assessment Invoice',
        summary: isRework
          ? `Joint invoice ${claim.jointInvoice?.invoiceNumber || ''} returned/rejected${claim.jointInvoice?.approvalNote || claim.jointInvoice?.surveyorVerificationNote ? `: "${claim.jointInvoice?.approvalNote || claim.jointInvoice?.surveyorVerificationNote}"` : ''} — update and resubmit for Surveyor verification.`
          : `Dealer Joint Assessment confirmed for ${claimLabel} (${plateNumber}) — submit parts & labor invoice for Surveyor verification.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        branchName,
        targetModule: 'garage',
      });
    }

    // Garage 2: Work Order approved OR Final Inspection returned corrections
    if (
      claim.workOrder &&
      claim.workOrder.garageId === gid &&
      (claim.workOrder.status === 'Approved' ||
        (claim.workOrder.status === 'In Repair' &&
          claim.workOrder.finalInspectionResult === 'Rejected'))
    ) {
      const isCorrection = claim.workOrder.finalInspectionResult === 'Rejected';
      items.push({
        id: `handoff:garage_execute_repair:${claim.referenceNumber}:${claim.workOrder.id}:${claim.workOrder.status}:${claim.workOrder.finalInspectionResult || ''}`,
        kind: 'garage_execute_repair',
        completedStepLabel: isCorrection
          ? 'Final Inspection Returned Corrections'
          : 'Work Order Approved',
        nextTaskLabel: isCorrection
          ? 'Complete Corrections & Re-Announce Completion'
          : 'Carry Out Repairs & Announce Completion',
        summary: isCorrection
          ? `${claim.workOrder.id}: ${claim.workOrder.finalInspectionNote || 'Surveyor requested repair corrections before release.'}`
          : `${claim.workOrder.id} (${claim.workOrder.authorizedAmountETB.toLocaleString()} ETB) approved — begin repairs and announce completion when ready.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        branchName,
        targetModule: 'garage',
      });
    }

    // Garage 3: Both managers authorized vehicle release -> Release Vehicle
    if (
      claim.workOrder &&
      claim.workOrder.garageId === gid &&
      claim.workOrder.status === 'Release Authorized'
    ) {
      items.push({
        id: `handoff:garage_release_vehicle:${claim.referenceNumber}:${claim.workOrder.id}`,
        kind: 'garage_release_vehicle',
        completedStepLabel: 'Vehicle Release Authorized',
        nextTaskLabel: 'Release Vehicle to Policyholder',
        summary: `Claim Manager & Non-Technical Manager authorized release for ${claim.workOrder.id}. Complete physical vehicle release.`,
        claimRef: claim.referenceNumber,
        claimLabel,
        plateNumber,
        insuredName,
        branchName,
        targetModule: 'garage',
      });
    }

    return items;
  }

  if (user.portalType !== 'staff' || isSystemAdminGroupUser(user)) {
    return [];
  }

  const isPureAuditor =
    isAuditorRole(user.roles) &&
    !hasEffectiveRole(
      user.roles,
      'Director',
      'Vice Director',
      'Claim Manager',
      'Branch Supervisor',
      'Claim Adjuster',
      'Underwriting Manager',
      'Underwriter',
      'Surveyor',
      'Surveyor Supervisor',
      'Surveyor Head',
      'Non-Technical Manager',
      'Tower Supervisor',
      'Handover Officer',
      'Secretary',
      'Investigator',
      'Garage Supervisor',
      'Recovery Collector'
    );
  if (isPureAuditor) return [];

  const items: TaskHandoffNotificationItem[] = [];
  const requirePoliceReport =
    options.requirePoliceReportBeforeAssessment !== false;
  const isDrivableOffRoad =
    claim.form.drivableStatus === 'drivable' &&
    claim.accidentRoadContext === 'off_road';
  const isPoliceVerifiedAndAttached = isDrivableOffRoad
    ? claim.investigationReport?.approvalStatus === 'Approved'
    : claim.policeRequestStatus === 'Received & Verified' &&
      Boolean(claim.receivedPoliceReportFile);
  const canAcceptSealedBids =
    Boolean(options.canAcceptSealedBids) ||
    user.roles.includes('Secretary');

  const pushItem = (
    kind: TaskHandoffKind,
    idSuffix: string,
    completedStepLabel: string,
    nextTaskLabel: string,
    summary: string
  ) => {
    items.push({
      id: `handoff:${kind}:${claim.referenceNumber}:${idSuffix}`,
      kind,
      completedStepLabel,
      nextTaskLabel,
      summary,
      claimRef: claim.referenceNumber,
      claimLabel,
      plateNumber,
      insuredName,
      branchName,
      targetModule: 'claims',
    });
  };

  const isPolicyVerified = claim.policyVerificationStatus === 'Verified';

  if (isGarageSupervisorFocusRole(user)) {
    if (
      isPolicyVerified &&
      !claim.readyForAssessment &&
      (Boolean(claim.handoverDetails) ||
        claim.assessmentRequestStatus === 'Approved' ||
        (claim.form.drivableStatus === 'non_drivable' &&
          (Boolean(claim.towingProvider) ||
            hasAssignedTowingCrane(claim.towingRequest))))
    ) {
      pushItem(
        'ready_for_assessment',
        claim.handoverDetails?.receivedAt ||
          claim.assessmentRequestApprovedAt ||
          claim.towingProvider ||
          'ready',
        claim.handoverDetails
          ? 'Vehicle Handover Recorded'
          : claim.assessmentRequestStatus === 'Approved'
          ? 'Damage Assessment Approved'
          : 'Towing Dispatched',
        'Make Ready (Ready for Assessment)',
        'Complete Ready for Assessment form with Assign Date, Location (Inside Garage or Other), and Assigned Mechanic.'
      );
    }
    return items;
  }

  // 1. FNOL Submitted -> Claim Adjuster assigns Claim No.
  if (!claim.claimNumber && hasEffectiveRole(user.roles, 'Claim Adjuster')) {
    pushItem(
      'register_claim_no',
      'open',
      'Motor Claim Notification Submitted',
      'Assign Official Claim No.',
      'New claim notification awaiting official Claim No. registration.'
    );
  }

  // 2. Official Claim No. assigned -> Underwriter completes verification & saves details
  if (
    Boolean(claim.claimNumber) &&
    (claim.policyVerificationStatus === 'Pending' ||
      claim.policyVerificationStatus === 'Rejected') &&
    hasEffectiveRole(user.roles, 'Underwriter')
  ) {
    pushItem(
      'verify_policy',
      `${claim.claimNumber || ''}:${claim.policyVerificationStatus}`,
      claim.policyVerificationStatus === 'Rejected'
        ? 'Claim Verification Returned'
        : 'Official Claim No. Assigned',
      'Complete & Save Underwriting Verification',
      claim.policyVerificationStatus === 'Rejected'
        ? `Underwriting verification returned${claim.policyVerificationRejectionNote ? `: "${claim.policyVerificationRejectionNote}"` : ''} — update details and resubmit for Underwriting Manager approval.`
        : `Claim No. ${claim.claimNumber} registered — complete underwriting verification and save details for Underwriting Manager approval.`
    );
  }

  // 3a. Non-drivable Claim Verified -> Claim Adjuster saves Towing Request (or revises returned request)
  if (
    isPolicyVerified &&
    claim.form.drivableStatus === 'non_drivable' &&
    Boolean(claim.claimNumber) &&
    (!claim.towingRequest ||
      claim.towingRequest.approvalStatus === 'Returned') &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    const isReturnedTowing = claim.towingRequest?.approvalStatus === 'Returned';
    pushItem(
      'dispatch_towing',
      `${claim.claimNumber || ''}:${claim.towingRequest?.returnedAt || 'req'}`,
      isReturnedTowing
        ? 'Towing Request Returned by Claim Manager'
        : 'Claim Verification Approved',
      isReturnedTowing
        ? 'Revise & Resubmit Towing Request'
        : 'Request Towing Service',
      isReturnedTowing
        ? `Returned${
            claim.towingRequest?.returnReason
              ? `: "${claim.towingRequest.returnReason}"`
              : ''
          } — update Part I and resubmit for Claim Manager approval.`
        : 'Non-drivable verified vehicle requires a Towing Request (Part I) saved by Claim Adjuster for Claim Manager approval.'
    );
  }

  // 3b. Towing Request Approved by Claim Manager -> Tower Supervisor assigns and dispatches towing (Non-Drivable only)
  if (
    isPolicyVerified &&
    claim.form.drivableStatus !== 'drivable' &&
    isTowingRequestApproved(claim.towingRequest) &&
    !claim.towingProvider &&
    !hasAssignedTowingCrane(claim.towingRequest) &&
    hasEffectiveRole(user.roles, 'Tower Supervisor')
  ) {
    pushItem(
      'dispatch_towing',
      claim.towingRequest?.approvedAt ||
        claim.towingRequest?.preparedAt ||
        claim.claimNumber ||
        '',
      'Towing Request Approved by Claim Manager',
      'Assign & Dispatch Towing',
      'Towing Request approved by Claim Manager — assign crane(s)/provider and complete Part II dispatch details.'
    );
  }

  // 4. Towing dispatched -> Handover Officer records vehicle handover receipt
  if (
    isPolicyVerified &&
    claim.form.drivableStatus === 'non_drivable' &&
    (Boolean(claim.towingProvider) || hasAssignedTowingCrane(claim.towingRequest)) &&
    !claim.handoverDetails &&
    hasEffectiveRole(user.roles, 'Handover Officer')
  ) {
    pushItem(
      'record_handover',
      claim.towingProvider || claim.towingRequest?.assignedCranePlateNo || 'towing',
      'Towing Provider Dispatched',
      'Record Vehicle Handover Receipt',
      `${claim.towingProvider || claim.towingRequest?.assignedCranePlateNo || 'Towing crane'} dispatched — record keys, mileage, and yard storage handover.`
    );
  }

  // 4b. Garage Supervisor marks vehicle Ready for Assessment (Assign Date & Location)
  if (
    isPolicyVerified &&
    !claim.readyForAssessment &&
    (Boolean(claim.handoverDetails) ||
      claim.assessmentRequestStatus === 'Approved' ||
      (claim.form.drivableStatus === 'non_drivable' &&
        (Boolean(claim.towingProvider) ||
          hasAssignedTowingCrane(claim.towingRequest)))) &&
    hasEffectiveRole(user.roles, 'Garage Supervisor')
  ) {
    pushItem(
      'ready_for_assessment',
      claim.handoverDetails?.receivedAt ||
        claim.assessmentRequestApprovedAt ||
        claim.towingProvider ||
        'ready',
      claim.handoverDetails
        ? 'Vehicle Handover Recorded'
        : claim.assessmentRequestStatus === 'Approved'
        ? 'Damage Assessment Approved'
        : 'Towing Dispatched',
      'Make Ready (Ready for Assessment)',
      'Complete Ready for Assessment form with Assign Date, Location (Inside Garage or Other), and Assigned Mechanic.'
    );
  }

  // 4c. Garage Supervisor marked Ready for Assessment (especially with Assigned Mechanic) -> Notify Assigned Surveyor
  if (
    claim.readyForAssessment &&
    !claim.preliminaryReport &&
    hasEffectiveRole(user.roles, 'Surveyor') &&
    (claim.assignedSurveyorId === user.id ||
      Boolean(
        claim.assessmentRequests?.some((ar) => ar.assignedSurveyorId === user.id)
      ))
  ) {
    const readyRec = claim.readyForAssessment;
    const readyLoc =
      readyRec.locationType === 'Other'
        ? `Other (${readyRec.locationDetail || ''})`
        : readyRec.locationDetail
        ? `Inside Garage (${readyRec.locationDetail})`
        : 'Inside Garage';
    const mechText = readyRec.assignedMechanicName
      ? ` · Assigned Mechanic: ${readyRec.assignedMechanicName}${
          readyRec.assignedMechanicPhone ? ` (${readyRec.assignedMechanicPhone})` : ''
        }`
      : '';
    pushItem(
      'surveyor_ready_for_assessment',
      readyRec.surveyorNotifiedAt || readyRec.updatedAt || readyRec.preparedAt,
      readyRec.assignedMechanicName
        ? `Ready for Assessment · Mechanic Assigned (${readyRec.assignedMechanicName})`
        : 'Vehicle Marked Ready for Assessment',
      'Conduct Technical Assessment',
      `Garage Supervisor ${readyRec.preparedByName} marked vehicle Ready for Assessment on ${readyRec.assignDate} · Location: ${readyLoc}${mechText}.`
    );
  }

  // 5. All 3 prerequisites satisfied (Police Report, Driving Licence, Claim Verification) -> Claim Adjuster submits Damage Assessment Request
  const hasDrivingLicenseReady =
    claim.drivingLicenseStatus === 'Accepted' &&
    (Boolean(claim.drivingLicenseFile) ||
      (claim.form.evidenceFiles || []).some(
        (f) => f.category === 'Driver License' && Boolean(f.previewUrl)
      ));
  if (
    claim.assignedInvestigatorId &&
    claim.assignedInvestigatorApprovalStatus === 'Pending Approval'
  ) {
    const invBranchName = claim.assignedInvestigatorBranchName || 'selected branch';
    if (claim.assignedInvestigatorId === user.id) {
      pushItem(
        'submit_assessment_request',
        `inv-pending-approval:${claim.assignedInvestigatorId}:${claim.assignedInvestigatorAssignedAt || ''}`,
        'Investigator Assignment Pending Branch Manager Approval',
        'Awaiting Manager Approval',
        `You have been requested to investigate this claim. Waiting for the ${invBranchName} branch/district manager to approve before you can submit the Investigation Report.`
      );
    } else if (
      hasEffectiveRole(
        user.roles,
        'Branch Supervisor',
        'Claim Manager',
        'Underwriting Manager',
        'Director',
        'Vice Director'
      ) &&
      (isExecutiveDirectorRole(user.roles) ||
        !claim.assignedInvestigatorBranchId ||
        user.branchId === claim.assignedInvestigatorBranchId)
    ) {
      pushItem(
        'submit_assessment_request',
        `inv-mgr-approval:${claim.assignedInvestigatorId}:${claim.assignedInvestigatorAssignedAt || ''}`,
        'Cross-Branch Investigator Request Pending Approval',
        'Approve or Decline Investigator Request',
        `${claim.assignedInvestigatorAssignedByName || 'Requester'} requested ${claim.assignedInvestigatorName || 'an investigator'} from ${invBranchName}. Towing Request is on hold until approved.`
      );
    }
  } else if (
    claim.assignedInvestigatorId &&
    claim.assignedInvestigatorApprovalStatus === 'Declined' &&
    hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager', 'Branch Supervisor')
  ) {
    pushItem(
      'submit_assessment_request',
      `inv-declined:${claim.assignedInvestigatorId}:${claim.assignedInvestigatorReviewedAt || ''}`,
      'Investigator Request Declined — Towing On Hold',
      'Change Assigned Investigator',
      `${claim.assignedInvestigatorReviewedByName || 'Branch Manager'} declined ${claim.assignedInvestigatorName || 'the investigator'}${claim.assignedInvestigatorDeclineReason ? `: "${claim.assignedInvestigatorDeclineReason}"` : ''}. Assign another investigator to lift the towing hold.`
    );
  } else if (
    (isDrivableOffRoad || claim.form.drivableStatus === 'non_drivable') &&
    claim.policyVerificationStatus === 'Verified' &&
    !claim.investigationReport
  ) {
    if (
      claim.form.drivableStatus === 'non_drivable' &&
      !claim.towingRequest &&
      claim.assignedInvestigatorId === user.id
    ) {
      pushItem(
        'dispatch_towing',
        `non-drivable-inv-awaiting-towing:${claim.assignedInvestigatorId}`,
        'Assigned as Investigator — Awaiting Towing Request',
        'View Towing Request',
        'For non-drivable vehicles, the Investigation Report comes after the Towing Request. Wait for the Towing Request to be submitted first.'
      );
    } else if (
      (isDrivableOffRoad || Boolean(claim.towingRequest)) &&
      (claim.assignedInvestigatorId === user.id ||
        (isDrivableOffRoad &&
          hasEffectiveRole(user.roles, 'Investigator') &&
          !claim.assignedInvestigatorId))
    ) {
      pushItem(
        'submit_assessment_request',
        `offroad-inv-needed:${claim.assignedInvestigatorId || 'unassigned'}`,
        isDrivableOffRoad
          ? 'Off-Road Claim Assigned for Investigation'
          : 'Non-Drivable Claim Ready for Investigation',
        isDrivableOffRoad
          ? 'Prepare Investigation Report (Used as Police Report)'
          : 'Prepare Investigation Report',
        isDrivableOffRoad
          ? 'Fill and save the Investigation Report for this off-road accident so it serves in place of the Traffic Police Report.'
          : 'The Towing Request has been submitted. Fill and save the Investigation Report for this non-drivable claim.'
      );
    } else if (
      isDrivableOffRoad &&
      !claim.assignedInvestigatorId &&
      hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager', 'Branch Supervisor')
    ) {
      pushItem(
        'submit_assessment_request',
        'offroad-assign-inv',
        'Off-Road Accident Selected',
        'Assign Investigator',
        'Assign an Investigator to prepare the Investigation Report (used as Police Report for off-road accidents).'
      );
    }
  }

  if (
    claim.policyVerificationStatus === 'Verified' &&
    claim.investigationReport &&
    claim.investigationReport.approvalStatus !== 'Approved' &&
    claim.investigationReport.approvalStatus !== 'Returned' &&
    hasEffectiveRole(
      user.roles,
      'Claim Manager',
      'Branch Supervisor',
      'Underwriting Manager',
      'Director',
      'Vice Director'
    )
  ) {
    pushItem(
      'submit_assessment_request',
      `inv-approve:${claim.investigationReport.updatedAt || claim.investigationReport.preparedAt}`,
      isDrivableOffRoad
        ? 'Off-Road Investigation Report Completed & Saved'
        : 'Investigation Report Completed & Saved',
      'Approve Investigation Report',
      isDrivableOffRoad
        ? 'Review and approve the saved Investigator Report so it serves as the Police Report and unlocks the Assessment Request.'
        : 'Review and approve or return the saved Investigation Report.'
    );
  }

  const isNonDrivable = claim.form.drivableStatus === 'non_drivable';
  const isNonDrivableInvReady =
    !isNonDrivable || claim.investigationReport?.approvalStatus === 'Approved';
  if (
    Boolean(claim.underwritingDetails) &&
    claim.policyVerificationStatus === 'Verified' &&
    isPoliceVerifiedAndAttached &&
    hasDrivingLicenseReady &&
    (claim.assessmentRequestStatus === 'None' ||
      claim.assessmentRequestStatus === 'Returned') &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    const tpOnlyPendingInv = isNonDrivable && !isNonDrivableInvReady;
    pushItem(
      'submit_assessment_request',
      `${claim.assessmentRequestStatus}:${
        isDrivableOffRoad || (isNonDrivable && isNonDrivableInvReady)
          ? claim.investigationReport?.updatedAt ||
            claim.investigationReport?.preparedAt ||
            ''
          : claim.receivedPoliceReportFile?.uploadedAt || ''
      }:${claim.drivingLicenseReviewedAt || ''}:${tpOnlyPendingInv ? 'tp' : 'all'}`,
      claim.assessmentRequestStatus === 'Returned'
        ? 'Assessment Request Returned'
        : isDrivableOffRoad
        ? 'Investigator Report (Off-Road), Driving Licence & Claim Verification Accepted'
        : tpOnlyPendingInv
        ? 'Police Report Accepted — Third Party Assessment Ready'
        : isNonDrivable
        ? 'Police Report, Investigation Report, Driving Licence & Claim Verification Accepted'
        : 'Police Report, Driving Licence & Claim Verification Accepted',
      tpOnlyPendingInv
        ? 'Submit Third Party Assessment Request'
        : 'Submit Damage Assessment Request',
      tpOnlyPendingInv
        ? 'Police Report submitted — Third Party assessment requests can be processed now. Insured assessment request requires an approved Investigation Report.'
        : 'All prerequisites fulfilled — select Joint or Non-Joint assessment and submit request to grant Technical Team access.'
    );
  }

  // 5b. Preliminary Assessment Report Workflow Handoffs
  const prelimReport = claim.preliminaryReport;
  if (prelimReport) {
    const prelimBranchLabel = prelimReport.branchName || branchName;
    const isDrivableSelfSupervisorNext =
      (prelimReport.workflowType === 'drivable' ||
        claim.form.drivableStatus === 'drivable') &&
      prelimReport.preparedById === user.id &&
      isDrivableAssessmentSupervisorRole(user.roles);
    const canConductOrEditPrelimNext =
      hasEffectiveRole(
        user.roles,
        'Surveyor',
        'Surveyor Supervisor',
        'Surveyor Head'
      ) ||
      (claim.form.drivableStatus === 'drivable' &&
        hasEffectiveRole(user.roles, 'Branch Supervisor'));
    if (
      prelimReport.approvalStatus === 'Pending Branch Supervisor Review' &&
      (isDrivableSelfSupervisorNext ||
        (hasEffectiveRole(user.roles, 'Branch Supervisor') &&
          prelimReport.preparedById !== user.id))
    ) {
      pushItem(
        'approve_preliminary_report',
        `${prelimReport.preparedAt}:branch`,
        isDrivableSelfSupervisorNext
          ? 'Preliminary Report Conducted by Supervisor (Drivable)'
          : 'Preliminary Report Prepared (Drivable)',
        isDrivableSelfSupervisorNext
          ? 'Approve Own Preliminary Report'
          : 'Review & Approve/Reject Preliminary Report',
        isDrivableSelfSupervisorNext
          ? `Drivable assessment for Branch "${prelimBranchLabel}" prepared by you — as Supervisor you are authorized to approve your own assessment.`
          : `Surveyor ${prelimReport.preparedByName} submitted preliminary report for Branch "${prelimBranchLabel}" — review and approve or reject.`
      );
    } else if (
      isNonDrivableNonJointAddisAbabaCase(claim) &&
      prelimReport.approvalStatus === 'Pending Surveyor Supervisor Verification' &&
      hasEffectiveRole(user.roles, 'Surveyor Supervisor') &&
      prelimReport.preparedById !== user.id
    ) {
      pushItem(
        'verify_preliminary_report',
        `${prelimReport.preparedAt}:supervisor-check`,
        'Preliminary Report Prepared by Surveyor (Non-Joint · Addis Ababa)',
        'Check & Forward to Surveyor Head',
        `Surveyor ${prelimReport.preparedByName} prepared preliminary report for Branch "${prelimBranchLabel}" — check and send to Surveyor Head for final approval.`
      );
    } else if (
      isNonDrivableNonJointAddisAbabaCase(claim) &&
      prelimReport.approvalStatus === 'Pending Technical Head Approval' &&
      hasEffectiveRole(user.roles, 'Surveyor Head') &&
      prelimReport.preparedById !== user.id &&
      prelimReport.verifiedByUserId !== user.id
    ) {
      pushItem(
        'approve_preliminary_report',
        `${prelimReport.verifiedAt || prelimReport.preparedAt}:head-approve`,
        'Preliminary Report Checked by Surveyor Supervisor',
        'Grant Final Surveyor Head Approval',
        `Surveyor Supervisor ${prelimReport.verifiedByName || ''} checked the non-drivable non-joint report for Branch "${prelimBranchLabel}" — review and approve or reject.`
      );
    } else if (
      !isNonDrivableNonJointAddisAbabaCase(claim) &&
      (prelimReport.approvalStatus === 'Pending Surveyor Supervisor Verification' ||
        prelimReport.approvalStatus === 'Pending Technical Head Approval') &&
      hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head') &&
      prelimReport.preparedById !== user.id
    ) {
      pushItem(
        'approve_preliminary_report',
        `${prelimReport.preparedAt}:approve`,
        'Preliminary Report Prepared by Surveyor (Non-Drivable)',
        'Approve Preliminary Report',
        `Surveyor ${prelimReport.preparedByName} prepared preliminary report for Branch "${prelimBranchLabel}" — review and approve or reject.`
      );
    } else if (
      prelimReport.approvalStatus === 'Rejected' &&
      canConductOrEditPrelimNext &&
      (prelimReport.preparedById === user.id ||
        !claim.assignedSurveyorId ||
        claim.assignedSurveyorId === user.id)
    ) {
      pushItem(
        'revise_preliminary_report',
        prelimReport.rejectedAt || prelimReport.preparedAt,
        `Preliminary Report Rejected by ${prelimReport.rejectedByName || 'Reviewer'}`,
        'Revise & Resubmit Preliminary Report',
        prelimReport.rejectionReason
          ? `Rejection reason: "${prelimReport.rejectionReason}" — update Preliminary Assessment Report and resubmit.`
          : 'Revise Preliminary Assessment Report and resubmit for review.'
      );
    }
  }

  // 6. Client Requested Reassessment -> Surveyor Head / Surveyor Supervisor reassigns & inspects
  if (
    claim.clientFeedbackStatus === 'Reassessment Requested' &&
    (hasEffectiveRole(user.roles, 'Surveyor Head', 'Surveyor Supervisor') ||
      (hasEffectiveRole(user.roles, 'Surveyor') &&
        claim.assignedSurveyorId === user.id))
  ) {
    pushItem(
      'client_reassessment_requested',
      claim.clientFeedbackNote || 'reassess',
      'Client Requested Reassessment',
      'Reassign Surveyor & Resubmit Assessment',
      claim.clientFeedbackNote
        ? `Policyholder complaint: "${claim.clientFeedbackNote}"`
        : 'Policyholder requested vehicle reassessment — assign/review updated technical survey.'
    );
  }

  // 7. Client Approved Assessment Report (Non-Joint only) -> Claim Adjuster invites bidders & proposes Bid Committee
  const hasConfirmedPrimaryAssessment =
    isPreliminaryReportApproved(claim.preliminaryReport) ||
    Boolean(claim.surveyorReportSummary);
  if (
    !isJointClaim &&
    hasConfirmedPrimaryAssessment &&
    claim.clientFeedbackStatus === 'Approved' &&
    !claim.clientApprovalPending &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    if (claim.bidInvitationStatus === 'None') {
      pushItem(
        'invite_bidders',
        claim.bidRejectionNote || 'ready',
        'Policyholder Approved Assessment Report',
        'Select & Submit Garage Invitations',
        'Assessment confirmed by policyholder — select invited garages/surveyor and bid return method.'
      );
    }
    const isDigitalMethod =
      (claim.bidReturnMethod || 'Digital Form') === 'Digital Form';
    const allBidsConfirmed =
      claim.bidInvitationStatus === 'Open for Bids' &&
      Boolean(claim.allSealedBidsDelivered?.allDelivered);
    const submissionsAcknowledged =
      allBidsConfirmed &&
      (claim.allSealedBidsDelivered?.acknowledgedByUserIds?.length || 0) > 0;
    const endDateArrived =
      isDigitalMethod &&
      claim.bidInvitationStatus === 'Open for Bids' &&
      isBidEndDateReached(claim);
    if (
      (isDigitalMethod
        ? allBidsConfirmed || endDateArrived
        : (allBidsConfirmed && submissionsAcknowledged) || endDateArrived) &&
      (!claim.bidCommittee ||
        claim.bidCommittee.status === 'None' ||
        claim.bidCommittee.status === 'Rejected')
    ) {
      pushItem(
        'propose_bid_committee',
        claim.bidCommittee?.rejectionNote ||
          claim.allSealedBidsDelivered?.deliveredAt ||
          claim.allSealedBidsDelivered?.acknowledgedAt ||
          claim.bidEndDate ||
          'ready',
        claim.bidCommittee?.status === 'Rejected'
          ? 'Bid Committee Proposal Returned'
          : endDateArrived
          ? 'Bid End Date Arrived'
          : isDigitalMethod
          ? 'All Bidders Submitted Before Deadline'
          : 'Bidder Submissions Confirmed & Acknowledged',
        'Propose Bid Committee',
        endDateArrived
          ? `Digital bidding ended on ${formatBidEndDateDisplay(claim.bidEndDate)} — form and approve the Bid Committee so members can approve opening submitted digital bids.`
          : isDigitalMethod
          ? 'All invited bidders submitted before the deadline — prepare the Bid Committee for Claim Manager approval and Bid Recorder selection.'
          : 'All invited bidder submissions are confirmed and acknowledged — appoint Bid Committee members for Claim Manager approval. Any member may record opened sealed bids.'
      );
    }
  }

  // 6b. Digital Form Bid Open -> Notify Invited Surveyor to Submit Digital Price Bid
  if (
    !isJointClaim &&
    (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
    claim.bidInvitationStatus === 'Open for Bids' &&
    !isDigitalBiddingClosed(claim) &&
    hasEffectiveRole(user.roles, 'Surveyor', 'Surveyor Supervisor', 'Surveyor Head') &&
    ((claim.invitedGarageIds || []).includes(`surveyor:${user.id}`) ||
      ((claim.invitedGarageIds || []).includes('bidder-surveyor') &&
        claim.assignedSurveyorId === user.id)) &&
    !claim.bids.some(
      (b) =>
        b.garageId === `surveyor:${user.id}` ||
        (b.garageId === 'bidder-surveyor' && claim.assignedSurveyorId === user.id)
    )
  ) {
    pushItem(
      'accept_sealed_box_bids',
      claim.bidApprovedAt || claim.bidEndDate || 'open',
      'Digital Form Bidding Approved & Open',
      'Submit Surveyor Digital Price Bid',
      `Digital bidding is open for ${claimLabel} (${plateNumber})${
        claim.bidEndDate ? ` until ${formatBidEndDateDisplay(claim.bidEndDate)}` : ''
      }. Submit your estimate with English item column, salvage items, and contribution items.`
    );
  }

  // 6c. Appointed Bid Recorder -> Call Bid Committee to Approve Opening (Digital Form)
  if (
    !isJointClaim &&
    (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
    claim.bidInvitationStatus === 'Open for Bids' &&
    claim.bidCommittee?.status === 'Approved' &&
    claim.bidCommittee.recorderUserId === user.id &&
    !claim.bidOpeningRequested &&
    !claim.bidOpeningApproved &&
    (isBidEndDateReached(claim) ||
      Boolean(claim.allSealedBidsDelivered?.allDelivered))
  ) {
    pushItem(
      'accept_sealed_box_bids',
      claim.bidCommittee.approvedAt || claim.bidEndDate || 'recorder-ready',
      'Bid Committee Approved — Submissions Closed',
      'Call Bid Committee to Approve Opening',
      'You are appointed as Bid Recorder. Bid submissions and edits are now closed (acting like deadline day). Call all Bid Committee members to approve opening so bids become visible.'
    );
  }

  // 7a. All Invited Bidders Submitted (Sealed Box only) -> Notify authorized roles to Acknowledge & Confirm Submissions before Bid Committee Selection
  if (
    !isJointClaim &&
    (claim.bidReturnMethod || 'Digital Form') === 'Sealed Box' &&
    claim.bidInvitationStatus === 'Open for Bids' &&
    Boolean(claim.allSealedBidsDelivered?.allDelivered) &&
    (claim.allSealedBidsDelivered?.acknowledgedByUserIds?.length || 0) === 0 &&
    hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director')
  ) {
    pushItem(
      'acknowledge_bid_submissions',
      `${claim.allSealedBidsDelivered?.deliveredAt || ''}:${claim.allSealedBidsDelivered?.deliveredCount || 0}`,
      'All Invited Bidders Submitted Bids',
      'Acknowledge & Confirm Bidder Submissions',
      `${claim.allSealedBidsDelivered?.deliveredCount}/${claim.allSealedBidsDelivered?.totalInvitedCount} invited bidder submissions confirmed — acknowledge to unlock Bid Committee Selection.`
    );
  }

  // 7b. Joint Assessment Invoice Workflow (Joint only, no bidding/committee)
  const isInvoiceModeHandoff =
    (claim.jointAssessmentMode ||
      claim.preliminaryReport?.jointAssessmentMode) === 'Invoice Assessment';
  const invoiceReadyForSubmit = isInvoiceModeHandoff
    ? Boolean(
        claim.preliminaryReport &&
          (!claim.preliminaryReport.approvalStatus ||
            claim.preliminaryReport.approvalStatus === 'Approved') &&
          claim.jointInvoiceGarageSelection?.claimantApproved
      )
    : hasConfirmedPrimaryAssessment;
  if (
    isJointClaim &&
    invoiceReadyForSubmit &&
    (!claim.jointInvoice ||
      claim.jointInvoice.status === 'Returned' ||
      claim.jointInvoice.status === 'Rejected') &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    const isRework =
      claim.jointInvoice?.status === 'Returned' ||
      claim.jointInvoice?.status === 'Rejected';
    pushItem(
      'submit_joint_invoice',
      `${claim.jointInvoice?.status || 'None'}:${claim.jointInvoice?.surveyorVerifiedAt || claim.jointInvoice?.approvedAt || ''}`,
      isRework
        ? `Joint Invoice ${claim.jointInvoice?.status}`
        : isInvoiceModeHandoff
        ? 'Claimant Selected Dealer / Garage'
        : 'Policyholder Approved Joint Assessment',
      isRework ? 'Revise & Re-Attach Invoice' : 'Attach & Submit Invoice Document',
      isRework
        ? `Joint invoice ${claim.jointInvoice?.invoiceNumber || ''} returned/rejected — update and resubmit for Surveyor review.`
        : isInvoiceModeHandoff
        ? `Claimant approved ${claim.jointInvoiceGarageSelection?.garageName || 'selected garage'} — attach the invoice document for Surveyor acceptance.`
        : 'Joint Assessment skips bidding & Bid Committee — submit the repair/dealer invoice for Surveyor verification.'
    );
  }

  if (
    isJointClaim &&
    claim.jointInvoice?.status === 'Submitted' &&
    (hasEffectiveRole(user.roles, 'Surveyor Head', 'Surveyor Supervisor') ||
      (hasEffectiveRole(user.roles, 'Surveyor') &&
        (!claim.assignedSurveyorId || claim.assignedSurveyorId === user.id)))
  ) {
    pushItem(
      'verify_joint_invoice',
      claim.jointInvoice.submittedAt || claim.jointInvoice.invoiceNumber,
      'Joint Assessment Invoice Submitted',
      isInvoiceModeHandoff ? 'Accept or Reject Invoice' : 'Review & Verify Joint Invoice',
      `Invoice ${claim.jointInvoice.invoiceNumber} (${claim.jointInvoice.totalAmountETB.toLocaleString()} ETB) submitted by ${claim.jointInvoice.submittedByName} — ${isInvoiceModeHandoff ? 'accept or reject for Supervisor approval.' : 'review and verify for Claim Manager approval.'}`
    );
  }

  if (
    isJointClaim &&
    isInvoiceModeHandoff &&
    claim.jointInvoice?.status === 'Approved' &&
    !claim.workOrder &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    pushItem(
      'prepare_work_order',
      `ji-wo:${claim.jointInvoice.approvedAt || claim.jointInvoice.id}`,
      'Invoice Approved by Supervisor',
      'Prepare Work Order',
      `Invoice ${claim.jointInvoice.invoiceNumber} (${claim.jointInvoice.totalAmountETB.toLocaleString()} ETB) for ${claim.jointInvoice.vendorOrDealerName} is approved — prepare the Work Order.`
    );
  }

  // 8. Sealed-Box Bidding Open (Non-Joint only) -> Secretary / acceptSealedBids staff accepts sealed bid receipts
  const remainingSealedReceipts = (claim.sealedBidReceipts || []).filter(
    (r) => !r.received
  );
  if (
    !isJointClaim &&
    claim.bidInvitationStatus === 'Open for Bids' &&
    claim.bidReturnMethod === 'Sealed Box' &&
    canAcceptSealedBids &&
    !claim.allSealedBidsDelivered?.allDelivered &&
    (claim.sealedBidReceipts || []).length > 0 &&
    remainingSealedReceipts.length > 0
  ) {
    pushItem(
      'accept_sealed_box_bids',
      `${remainingSealedReceipts.length}:${claim.bidApprovedAt || ''}`,
      'Sealed-Box Bidding Approved',
      'Accept Sealed Box Bids into List',
      `${remainingSealedReceipts.length} invited bidder sealed envelope receipt(s) awaiting acceptance.`
    );
  }

  // 9. Bid Committee Approved (Non-Joint only) -> Appointed Recorder or Claim Adjuster registers results, performs bid analysis & sends to committee
  if (
    !isJointClaim &&
    claim.bidCommittee?.status === 'Approved' &&
    ((Boolean(claim.bidCommittee.recorderUserId) &&
      claim.bidCommittee.recorderUserId === user.id) ||
      hasEffectiveRole(user.roles, 'Claim Adjuster')) &&
    (!claim.sealedBidResult ||
      claim.sealedBidResult.status === 'None' ||
      claim.sealedBidResult.status === 'Rejected') &&
    (claim.bidReturnMethod !== 'Sealed Box' ||
      Boolean(claim.allSealedBidsDelivered?.allDelivered) ||
      claim.bids.length > 0)
  ) {
    pushItem(
      'submit_sealed_bid_result',
      `${claim.bidCommittee.approvedAt || ''}:${claim.bids.length}:${claim.sealedBidResult?.status || 'None'}`,
      claim.sealedBidResult?.status === 'Rejected'
        ? 'Sealed Bid Result Returned by Committee'
        : claim.allSealedBidsDelivered?.allDelivered
        ? 'All Sealed Bids Delivered'
        : 'Appointed as Sealed Bid Recorder',
      'Register Results, Analyze & Send for Approval',
      claim.bids.length > 0
        ? `${claim.bids.length} bid(s) recorded — perform bid analysis and send the result for committee approval.`
        : 'Record opened sealed bids, perform bid analysis, and send for committee approval.'
    );
  }

  // 10. Bid Committee Approved & Bids Recorded -> Appointed Recorder / Claim Adjuster / Committee prepare Bid Analysis before sending for approval
  if (
    !isJointClaim &&
    claim.bidCommittee?.status === 'Approved' &&
    (!claim.tenderAnalysis || Boolean(claim.tenderAnalysis.isAutoGenerated)) &&
    claim.bids.length > 0 &&
    ((Boolean(claim.bidCommittee.recorderUserId) &&
      claim.bidCommittee.recorderUserId === user.id) ||
      claim.bidCommittee.members.some((m) => m.userId === user.id) ||
      hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager'))
  ) {
    pushItem(
      'prepare_tender_analysis',
      `${claim.bidCommittee.approvedAt || ''}:${claim.bids.length}`,
      'Bids Recorded — Bid Analysis Ready',
      'Perform Bid / Tender Analysis',
      'Evaluate the recorded bids and prepare the Bid Analysis before sending to the Bid Committee for approval.'
    );
  }

  // 11. Post-Bid Analysis Routing (Repairable vs Total Loss) -> Release from Recovery (if Non-Drivable) & Work Order
  const externalGarageBids = claim.bids.filter(
    (b) => !isSurveyorBenchmarkBidderId(b.garageId)
  );
  const committeeUnlocked =
    !claim.bidCommittee ||
    claim.bidCommittee.status === 'None' ||
    (claim.sealedBidResult?.status === 'Approved' && Boolean(claim.tenderAnalysis));
  if (
    !isJointClaim &&
    !claim.workOrder &&
    claim.bidInvitationStatus === 'Open for Bids' &&
    externalGarageBids.length > 0 &&
    committeeUnlocked &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    if (!claim.postBidOutcome || claim.postBidOutcome.approvalStatus === 'Returned') {
      const isReturned = claim.postBidOutcome?.approvalStatus === 'Returned';
      pushItem(
        'set_post_bid_outcome',
        `${claim.tenderAnalysis?.preparedAt || ''}:${claim.postBidOutcome?.returnReason || 'none'}`,
        isReturned
          ? 'Total Loss Proposal Returned by Claim Manager'
          : claim.tenderAnalysis
          ? 'Tender Analysis Prepared'
          : 'Garage Price Bids Submitted',
        'Determine Repairable or Total Loss',
        isReturned
          ? `Returned${claim.postBidOutcome?.returnReason ? `: "${claim.postBidOutcome.returnReason}"` : ''} — classify claim as Repairable or Total Loss.`
          : `${externalGarageBids.length} garage bid(s) analyzed — choose Repairable (proceed to Work Order${claim.form.drivableStatus === 'non_drivable' ? ' & Recovery Release' : ''}) or Total Loss.`
      );
    } else if (claim.postBidOutcome.outcome === 'Repairable') {
      if (
        claim.form.drivableStatus === 'non_drivable' &&
        !claim.recoveryReleaseRequest
      ) {
        pushItem(
          'prepare_recovery_release',
          `${claim.postBidOutcome.decidedAt}`,
          'Post-Bid Scenario: Repairable (Non-Drivable)',
          'Prepare Release from Recovery Form',
          'Prepare the Release from Recovery Form to move the non-drivable vehicle from Recovery Center to the winning garage.'
        );
      }
      pushItem(
        'select_winning_bid',
        `${claim.tenderAnalysis?.preparedAt || ''}:${externalGarageBids.length}:${claim.postBidOutcome.decidedAt}`,
        'Repairable Scenario Confirmed',
        'Select Winner & Prepare Work Order',
        `${externalGarageBids.length} garage bid(s) ready — select winning bidder and prepare repair Work Order for Claim Manager approval.`
      );
    }
  }

  // 12. Garage Announced Completion -> Technical Surveyor fills Post-Repair Assessment Form
  if (
    claim.workOrder?.status === 'Completion Announced' &&
    Boolean(claim.workOrder.completionAnnounced) &&
    (hasEffectiveRole(user.roles, 'Surveyor Head', 'Surveyor Supervisor') ||
      (hasEffectiveRole(user.roles, 'Surveyor') &&
        (!claim.assignedSurveyorId || claim.assignedSurveyorId === user.id)))
  ) {
    pushItem(
      'post_repair_assessment',
      `${claim.workOrder.id}:CompletionAnnounced`,
      'Garage Announced Repair Completion',
      'Fill Post-Repair Assessment Form',
      `${claim.workOrder.garageName} marked ${claim.workOrder.id} 100% complete — inspect vehicle and complete Post-Repair Assessment Form.`
    );
  }

  // 12a. Garage Announced Completion -> Notify Claim Adjuster to prepare Excess & Contribution Collection
  if (
    claim.workOrder?.status === 'Completion Announced' &&
    Boolean(claim.workOrder.completionAnnounced) &&
    !claim.excessContributionCollection &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    pushItem(
      'garage_completion_followup',
      `${claim.workOrder.id}:AdjusterFollowUp`,
      'Garage Announced Repair Completion',
      'Prepare Excess & Contribution Collection',
      `${claim.workOrder.garageName} marked ${claim.workOrder.id} 100% complete — prepare Excess & Contribution Collection and send it to the client.`
    );
  }

  // 12b. Post-Repair Assessment Passed -> Client Satisfaction Form & Claim Adjuster Release Request from Garage
  const postRepairPassedForClaim = Boolean(
    claim.workOrder &&
      (claim.postRepairAssessment?.overallResult === 'Accepted' ||
        claim.workOrder.status === 'Final Inspection Passed')
  );
  const hasSatisfactionDocumentOrForm = Boolean(
    claim.clientSatisfactionForm || claim.satisfactionDocument
  );
  if (
    postRepairPassedForClaim &&
    !hasSatisfactionDocumentOrForm &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    pushItem(
      'client_satisfaction_pending',
      `${claim.workOrder?.id || ''}:sat-pending`,
      'Post-Repair Assessment Passed',
      'Client Satisfaction Pending (Fill or Attach Document)',
      'Policyholder can submit the Post-Repair Satisfaction Form in Client Tracker, or Claim Adjuster can record / attach the signed Satisfaction Document.'
    );
  }
  if (
    postRepairPassedForClaim &&
    hasSatisfactionDocumentOrForm &&
    (!claim.releaseRequest || claim.releaseRequest.approvalStatus === 'Returned') &&
    hasEffectiveRole(user.roles, 'Claim Adjuster')
  ) {
    const isReturnedRel = claim.releaseRequest?.approvalStatus === 'Returned';
    pushItem(
      'prepare_release_request',
      `${claim.workOrder?.id || ''}:${claim.releaseRequest?.returnedAt || claim.clientSatisfactionForm?.submittedAt || claim.satisfactionDocument?.uploadedAt || ''}`,
      isReturnedRel
        ? 'Release Request Returned by Claim Manager'
        : claim.satisfactionDocument && !claim.clientSatisfactionForm
        ? 'Signed Satisfaction Document Attached'
        : 'Client Satisfaction Form Submitted',
      isReturnedRel
        ? 'Revise & Resubmit Release Request from Garage'
        : 'Prepare Release Request from Garage',
      isReturnedRel
        ? `Returned${claim.releaseRequest?.returnReason ? `: "${claim.releaseRequest.returnReason}"` : ''} — update Release Request from Garage and resubmit for Claim Manager approval.`
        : 'Client Satisfaction recorded — prepare Release Request from Garage for Claim Manager approval.'
    );
  }

  // 12c. Third-Party Vehicle Request Task Handoffs (Beneficiary: Owner vs Insurance, Direct Payment — No Work Order; Isolated from Recovery Center)
  const isRecoveryCenterBranchUser =
    !isExecutiveDirectorRole(user.roles) &&
    !user.roles.includes('Recovery Director') &&
    isRecoveryCenterBranch(user.branchId, options.branches || []);
  for (const ar of claim.assessmentRequests || []) {
    if (isRecoveryCenterBranchUser) break;
    if (
      ar.partyType !== 'Third Party' ||
      ar.thirdPartyDamageCategory !== 'Vehicle'
    ) {
      continue;
    }
    const tpItemDesc = `${ar.damagedItemLabel}${ar.plateNumber ? ` [${ar.plateNumber}]` : ''}`;
    if (
      ar.status === 'Pending Approval' &&
      hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head') &&
      (!ar.assignedSupervisorId ||
        ar.assignedSupervisorId === user.id ||
        hasEffectiveRole(user.roles, 'Surveyor Head'))
    ) {
      pushItem(
        'tp_assign_surveyor',
        `${ar.id}:routed-pending`,
        `Third-Party Vehicle Routed (${ar.id})`,
        'Third-Party Request Routed to Branch Survey Supervisor',
        `${tpItemDesc} (Beneficiary: ${ar.thirdPartyVehicleRequester || 'Owner'}) — auto-routed to your branch; awaiting Claim Manager approval before Surveyor assignment.`
      );
      continue;
    }
    if (ar.status !== 'Approved') {
      continue;
    }
    if (
      !ar.assignedSurveyorId &&
      hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head') &&
      (!ar.assignedSupervisorId ||
        ar.assignedSupervisorId === user.id ||
        hasEffectiveRole(user.roles, 'Surveyor Head'))
    ) {
      pushItem(
        'tp_assign_surveyor',
        `${ar.id}:assign`,
        `Third-Party Vehicle Approved (${ar.id})`,
        'Assign Branch Surveyor',
        `${tpItemDesc} (Beneficiary: ${ar.thirdPartyVehicleRequester || 'Owner'}) — Branch Survey Supervisor assigns a Surveyor under their branch.`
      );
      continue;
    }
    if (ar.thirdPartyVehicleRequester === 'Insurance') {
      const ev = ar.thirdPartyInsuranceEvaluation;
      if (
        (!ev || ev.status === 'Not Started' || ev.status === 'Returned') &&
        (hasEffectiveRole(user.roles, 'Surveyor', 'Surveyor Supervisor', 'Surveyor Head')) &&
        (!ar.assignedSurveyorId || ar.assignedSurveyorId === user.id || hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head'))
      ) {
        pushItem(
          'tp_submit_insurance_eval',
          `${ar.id}:${ev?.status || 'new'}`,
          ev?.status === 'Returned'
            ? 'Assessment Evaluation Returned'
            : 'Surveyor Assigned (Beneficiary: Insurance)',
          'Submit Third-Party Assessment Evaluation',
          `${tpItemDesc}: Surveyor checks damage & submits Assessment Evaluation for Branch Survey Supervisor approval.`
        );
      } else if (
        ev?.status === 'Approved' &&
        ar.thirdPartyPayment?.status !== 'Paid' &&
        hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager', 'Recovery Collector')
      ) {
        pushItem(
          'tp_direct_payment',
          `${ar.id}:ins-pay`,
          'Assessment Evaluation Approved by Supervisor',
          'Record Direct Settlement Payment (No Work Order)',
          `${tpItemDesc}: Evaluation approved at ${ev.evaluatedAmountETB.toLocaleString()} ETB — process direct settlement payment.`
        );
      }
    } else {
      if (
        (!ar.preliminaryReportStatus ||
          ar.preliminaryReportStatus === 'Not Started' ||
          ar.preliminaryReportStatus === 'Rejected') &&
        Boolean(ar.assignedSurveyorId) &&
        hasEffectiveRole(user.roles, 'Surveyor', 'Surveyor Supervisor', 'Surveyor Head') &&
        (ar.assignedSurveyorId === user.id || hasEffectiveRole(user.roles, 'Surveyor Supervisor', 'Surveyor Head'))
      ) {
        pushItem(
          'tp_submit_prelim',
          `${ar.id}:${ar.preliminaryReportStatus || 'new'}`,
          ar.preliminaryReportStatus === 'Rejected'
            ? 'Third-Party Preliminary Report Rejected'
            : 'Surveyor Assigned (Requester: Owner)',
          'Prepare Third-Party Preliminary Report',
          `${tpItemDesc}: Surveyor prepares Preliminary Report for Branch Survey Supervisor approval.`
        );
      } else if (ar.preliminaryReportStatus === 'Approved') {
        const bidding = ar.thirdPartyOwnerBidding;
        if (
          (!bidding || bidding.quotaStatus === 'Not Set' || bidding.quotaStatus === 'Returned') &&
          hasEffectiveRole(user.roles, 'Claim Adjuster')
        ) {
          pushItem(
            'tp_set_bidder_quota',
            `${ar.id}:${bidding?.quotaStatus || 'none'}`,
            'Preliminary Report Approved by Supervisor',
            'Set 2/3 or 3/2 Bidder Split & Insurance Bidders',
            `${tpItemDesc}: Claim Adjuster sets 2 Ins / 3 Client or 3 Ins / 2 Client bidder split for Claim Manager approval.`
          );
        } else if (
          bidding?.quotaStatus === 'Approved' &&
          (bidding.insuranceBiddersStatus === 'Not Started' || bidding.insuranceBiddersStatus === 'Returned') &&
          hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager')
        ) {
          pushItem(
            'tp_prepare_insurance_bidders',
            `${ar.id}:${bidding.insuranceBiddersStatus}`,
            'Bidder Split Approved',
            `Prepare ${bidding.insuranceBidderCount} Insurance-Side Bidders`,
            `${tpItemDesc}: Prepare ${bidding.insuranceBidderCount} Insurance-side bidder(s) for Claim Manager / Director approval.`
          );
        } else if (
          bidding?.quotaStatus === 'Approved' &&
          bidding.insuranceBiddersStatus === 'Approved' &&
          bidding.bidAnalysis?.status !== 'Completed'
        ) {
          const allClientEntered =
            bidding.clientBidders.length === (bidding.clientBidderCount || 3) &&
            bidding.clientBidders.every((c) => Number(c.totalAmountETB || 0) > 0);
          const allInsQuoted =
            bidding.insuranceBidders.length === (bidding.insuranceBidderCount || 2) &&
            bidding.insuranceBidders.every((b) => Number(b.totalAmountETB || 0) > 0);
          if ((!allClientEntered || !allInsQuoted) && canAcceptSealedBids) {
            pushItem(
              'tp_record_sealed_bidders',
              `${ar.id}:${bidding.clientBidders.length}`,
              'Insurance-Side Bidders Approved',
              `Secretary: Write ${bidding.clientBidderCount} Client Bidders & Sealed Quotes`,
              `${tpItemDesc}: Record ${bidding.clientBidderCount} Client-side bidders and sealed envelope amounts.`
            );
          } else if (
            allClientEntered &&
            allInsQuoted &&
            hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager')
          ) {
            pushItem(
              'tp_perform_bid_analysis',
              `${ar.id}:analyze`,
              'All 5 Sealed Bidders Recorded',
              'Perform Third-Party Bid Analysis',
              `${tpItemDesc}: Analyze all 5 sealed bids (${bidding.insuranceBidderCount} Insurance + ${bidding.clientBidderCount} Client) — no Work Order.`
            );
          }
        } else if (
          bidding?.bidAnalysis?.status === 'Completed' &&
          ar.thirdPartyPayment?.status !== 'Paid' &&
          hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager', 'Recovery Collector')
        ) {
          pushItem(
            'tp_direct_payment',
            `${ar.id}:owner-pay`,
            'Third-Party Bid Analysis Completed',
            'Record Direct Settlement Payment (No Work Order)',
            `${tpItemDesc}: Bid Analysis finalized at ${bidding.bidAnalysis.recommendedAmountETB.toLocaleString()} ETB — record direct payment.`
          );
        }
      }
    }
  }

  // 13. Vehicle Released by Garage (or legacy Dealer Invoice settled without Work Order) -> Claim Manager closes claim
  if (
    (claim.status === 'Released' ||
      (isJointClaim &&
        !isInvoiceModeHandoff &&
        claim.jointInvoice?.status === 'Approved' &&
        !claim.workOrder) ||
      Boolean(
        claim.assessmentRequests?.some(
          (ar) =>
            ar.partyType === 'Third Party' &&
            ar.thirdPartyDamageCategory === 'Vehicle' &&
            ar.thirdPartyPayment?.status === 'Paid'
        )
      )) &&
    hasEffectiveRole(user.roles, 'Claim Manager')
  ) {
    const isDirectInvoice = !claim.workOrder && claim.jointInvoice?.status === 'Approved';
    pushItem(
      'close_claim',
      claim.workOrder?.vehicleReleasedAt ||
        claim.jointInvoice?.approvedAt ||
        'Released',
      isDirectInvoice
        ? 'Joint Assessment Invoice Approved'
        : 'Vehicle Released to Policyholder',
      'Formally Close Claim',
      isDirectInvoice
        ? `Invoice ${claim.jointInvoice?.invoiceNumber} (${claim.jointInvoice?.totalAmountETB.toLocaleString()} ETB) approved — review archive and close claim.`
        : `Repaired vehicle released${
            claim.workOrder ? ` (${claim.workOrder.garageName})` : ''
          } — review archive and close claim.`
    );
  }

  return items;
}

export function getTaskHandoffsForUser(
  user: PortalUserPublic,
  claims: ExtendedClaimRecord[],
  options: TaskHandoffOptions = {}
): TaskHandoffNotificationItem[] {
  const list: TaskHandoffNotificationItem[] = [];
  for (const claim of claims) {
    list.push(...getTaskHandoffsForClaim(user, claim, options));
  }
  return list;
}


