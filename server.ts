import './server/loadEnv.ts';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  isPostgresConfigured,
  testPostgresConnection,
  type PostgresConnectionInput,
} from './server/db/postgres.ts';
import {
  filterClientNotifications,
  mcmsStore,
  sanitizePoliceReportThirdPartyDamageDetails,
  signClientToken,
  signToken,
  verifyClientToken,
  verifyToken,
  type StoredUser,
} from './server/mcmsStore.ts';
import {
  canApproveTowingRequestSection,
  canEditPoliceReportFill,
  canEditTowingRecoverySection,
  canRequestTowingSection,
  areDigitalBidsUnlockedForViewing,
  canViewClaimNotificationLog,
  doesSurveyorDigitalBidRequireHeadApproval,
  formatBidEndDateDisplay,
  getAssignedCranePlates,
  getDigitalBidSubmissionStats,
  getEffectiveAssignedCranes,
  hasAssignedTowingCrane,
  isBidEndDateReached,
  isBidOpenedOrUnlocked,
  isDigitalBiddingClosed,
  isTowingRequestApproved,
  hasEffectiveRole,
  isAuditorRole,
  isDrivableAssessmentSupervisorRole,
  isExecutiveDirectorRole,
  isInsuredNonDrivableAddisAbabaCase,
  isNonDrivableNonJointAddisAbabaCase,
  isPreliminaryReportApproved,
  isRecoveryCenterSupervisorCandidate,
  isRecoveryCenterSurveyorCandidate,
  normalizeTowingDestination,
  resolveMatchedRoleLabel,
  TOWING_RECOVERY_PART_FIELDS,
  TOWING_REQUESTER_PART_FIELDS,
} from './src/utils/roleHelpers.ts';
import { normalizeCalendarDateFormat } from './src/utils/ethiopianCalendar.ts';
import { reconcileClaimStatusTimestamp } from './src/utils/claimStatusDuration.ts';
import { validateNotificationAndAccidentDates } from './src/utils/claimDateValidation.ts';
import {
  normalizeInsuredNamesInput,
  resolveInsuredNames,
} from './src/utils/insuredNameHelpers.ts';
import {
  formatPreliminaryReportDispatchTitle,
  resolveAssessmentRequestSenderBranchName,
} from './src/utils/preliminaryReportTitle.ts';
import type { ClaimNotificationFormData } from './src/types/claim.ts';
import type {
  AccountStatus,
  AssessmentPartyType,
  BidCommitteeMemberRecord,
  ClaimAssessmentRequestRecord,
  ClientAssessmentReportDispatchRecord,
  ClientAssessmentReportKind,
  ClientSatisfactionFormRecord,
  ExtendedClaimRecord,
  InvestigationReportBackItem,
  JointAssessmentInvoiceRecord,
  JointAssessmentMode,
  JointInvoiceAttachmentFile,
  JointInvoiceGarageSelectionRecord,
  JointInvoiceGarageSourceType,
  PoliceReportAccountableParty,
  PostRepairAssessmentChecklistItem,
  ReadyForAssessmentLocationType,
  SatisfactionDocumentAttachment,
  SatisfactionRating,
  SiteBrandingSettings,
  StaffRole,
  SurveyListBidderQuoteItem,
  SurveyorBidPriceVerdict,
  ThirdPartyBidderSplitRatio,
  ThirdPartyDamageCategory,
  ThirdPartyOwnerClientBidderRecord,
  ThirdPartyOwnerInsuranceBidderRecord,
  ThirdPartyVehicleRequester,
  TowingAssignedCraneRecord,
  UserGroup,
  VehicleHandoverChecklist,
  VehicleTypeServiced,
  WorkOrderRecord,
  WorkflowAttachmentFile,
} from './src/types/portal.ts';

const WORKFLOW_ALLOWED_DATA_PREFIXES = [
  'data:application/pdf;base64,',
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
];

function sanitizeWorkflowAttachments(
  raw: unknown,
  actor: { id: string; fullName: string; role: string },
  timestamp: string,
  contextLabel: string
): { attachments?: WorkflowAttachmentFile[]; error?: string } {
  if (raw === undefined || raw === null) {
    return { attachments: undefined };
  }
  if (!Array.isArray(raw)) {
    return { error: `${contextLabel} attachments must be a list of files.` };
  }
  if (raw.length > 6) {
    return { error: `Maximum 6 ${contextLabel.toLowerCase()} attachments allowed per record.` };
  }
  const sanitized: WorkflowAttachmentFile[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i] as Record<string, unknown> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const name = String(item.name || '').trim().slice(0, 160);
    const size = Number(item.size || 0);
    const dataUrl = String(item.dataUrl || '').trim();
    if (!name || !dataUrl) {
      return { error: `Invalid ${contextLabel.toLowerCase()} attachment file entry.` };
    }
    if (!Number.isFinite(size) || size <= 0 || size > 5 * 1024 * 1024 || dataUrl.length > 7_200_000) {
      return { error: `${contextLabel} attachment "${name}" exceeds the 5 MB limit.` };
    }
    const lowerUrl = dataUrl.toLowerCase();
    const matchedPrefix = WORKFLOW_ALLOWED_DATA_PREFIXES.find((p) => lowerUrl.startsWith(p));
    if (!matchedPrefix) {
      return {
        error: `${contextLabel} attachment "${name}" must be a PDF, PNG, JPG, or WEBP file.`,
      };
    }
    const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
    sanitized.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 80)
          : `ATT-${Date.now()}-${i + 1}`,
      name,
      size,
      mimeType,
      dataUrl,
      uploadedByUserId:
        typeof item.uploadedByUserId === 'string' && item.uploadedByUserId.trim()
          ? item.uploadedByUserId.trim().slice(0, 80)
          : actor.id,
      uploadedByName:
        typeof item.uploadedByName === 'string' && item.uploadedByName.trim()
          ? item.uploadedByName.trim().slice(0, 120)
          : actor.fullName,
      uploadedByRole:
        typeof item.uploadedByRole === 'string' && item.uploadedByRole.trim()
          ? item.uploadedByRole.trim().slice(0, 80)
          : actor.role,
      uploadedAt:
        typeof item.uploadedAt === 'string' && item.uploadedAt.trim()
          ? item.uploadedAt.trim().slice(0, 80)
          : timestamp,
    });
  }
  return { attachments: sanitized };
}

function normalizePoliceReportAccountableParty(
  value: unknown
): PoliceReportAccountableParty | undefined {
  if (value === 'Insured' || value === 'Third Party') return value;
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'insured') return 'Insured';
  if (
    normalized === 'third party' ||
    normalized === 'third_party' ||
    normalized === 'thirdparty'
  ) {
    return 'Third Party';
  }
  return undefined;
}

function sanitizeClaimForClient(claim: ExtendedClaimRecord): ExtendedClaimRecord {
  reconcileClaimStatusTimestamp(claim, nowEat());
  return {
    ...claim,
    bids: [],
    sealedBidReceipts: [],
    notifications: filterClientNotifications(claim.notifications),
    allSealedBidsDelivered: undefined,
    bidAnalysis: undefined,
    bidAnalysisHistory: undefined,
  };
}

function upsertClientAssessmentReportDispatch(
  claim: ExtendedClaimRecord,
  params: {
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
    recipientName?: string;
    note?: string;
    autoSent: boolean;
    notificationOnly?: boolean;
    preserveExistingClientStatus?: boolean;
  }
): ClientAssessmentReportDispatchRecord {
  const reqId = (params.assessmentRequestId || 'AR-1').trim();
  const stableId = `CAD-${params.reportKind}-${reqId}`;
  const current = Array.isArray(claim.clientAssessmentDispatches)
    ? claim.clientAssessmentDispatches
    : [];
  const existing = current.find(
    (d) =>
      d.reportKind === params.reportKind &&
      (d.assessmentRequestId || 'AR-1') === reqId
  );
  const keepStatus = Boolean(
    params.preserveExistingClientStatus && existing && existing.clientStatus !== 'Pending Review'
  );
  const recipientName = String(
    params.recipientName || claim.form.insuredName || 'Policyholder / Claimant'
  )
    .trim()
    .slice(0, 140);
  const record: ClientAssessmentReportDispatchRecord = {
    id: existing?.id || stableId,
    reportKind: params.reportKind,
    assessmentRequestId: reqId,
    partyType: params.partyType,
    damagedItemLabel: String(params.damagedItemLabel || 'Insured Vehicle')
      .trim()
      .slice(0, 140),
    ...(params.plateNumber
      ? { plateNumber: String(params.plateNumber).trim().slice(0, 40) }
      : {}),
    assessmentType: params.assessmentType,
    ...(params.assessmentType === 'Joint' && params.jointAssessmentMode
      ? { jointAssessmentMode: params.jointAssessmentMode }
      : {}),
    reportTitle: String(params.reportTitle).trim().slice(0, 180),
    reportStatus: String(params.reportStatus).trim().slice(0, 80),
    summary: String(params.summary || 'Assessment report ready for client review.')
      .trim()
      .slice(0, 800),
    ...(params.hasPreliminaryPdf ? { hasPreliminaryPdf: true } : {}),
    ...(params.hasPreliminaryForm ? { hasPreliminaryForm: true } : {}),
    sentAt: params.sentAt,
    sentByUserId: params.sentByUserId,
    sentByName: params.sentByName,
    sentByRole: params.sentByRole,
    deliveryChannels: ['Client Portal', 'In-App'],
    recipientName,
    ...(claim.form.insuredPhone
      ? { recipientPhone: claim.form.insuredPhone }
      : {}),
    ...(claim.form.insuredEmail
      ? { recipientEmail: claim.form.insuredEmail }
      : {}),
    ...(params.note ? { note: params.note.trim().slice(0, 500) } : {}),
    autoSent: params.autoSent,
    ...(params.notificationOnly ? { notificationOnly: true } : {}),
    clientStatus: keepStatus && existing ? existing.clientStatus : 'Pending Review',
    ...(keepStatus && existing?.clientRespondedAt
      ? { clientRespondedAt: existing.clientRespondedAt }
      : {}),
    ...(keepStatus && existing?.clientResponseNote
      ? { clientResponseNote: existing.clientResponseNote }
      : {}),
  };
  claim.clientAssessmentDispatches = [
    record,
    ...current.filter((d) => d.id !== record.id),
  ];
  if (Array.isArray(claim.assessmentRequests)) {
    const matchedReq = claim.assessmentRequests.find((r) => r.id === reqId);
    if (matchedReq) {
      matchedReq.sentToClientAt = params.sentAt;
      matchedReq.sentToClientByName = params.sentByName;
      if (!keepStatus) {
        matchedReq.clientFeedbackStatus = 'Pending Review';
        delete matchedReq.clientFeedbackNote;
      }
    }
  }
  return record;
}

function normalizeAssessmentPartyType(
  value: unknown,
  fallback: AssessmentPartyType = 'Insured'
): AssessmentPartyType {
  if (value === 'Insured' || value === 'Third Party') return value;
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'insured') return 'Insured';
  if (
    normalized === 'third party' ||
    normalized === 'third_party' ||
    normalized === 'thirdparty'
  ) {
    return 'Third Party';
  }
  return fallback;
}

function isThirdPartyVehicleRequestRecord(
  req?: ClaimAssessmentRequestRecord | null
): boolean {
  return Boolean(
    req &&
      req.partyType === 'Third Party' &&
      req.thirdPartyDamageCategory === 'Vehicle'
  );
}

function resolveRequesterLabel(req?: ClaimAssessmentRequestRecord | null): string {
  return req?.thirdPartyVehicleRequester === 'Insurance' ? 'Insurance' : 'Owner';
}

function resolveBranchSurveySupervisorForClaim(
  claim: ExtendedClaimRecord,
  preferredBranchId?: string
): StoredUser | undefined {
  const targetBranchId = preferredBranchId || claim.form.branchId || '';
  const nonRecoveryCandidates = mcmsStore.users.filter(
    (u) =>
      u.portalType === 'staff' &&
      u.status === 'Active' &&
      !mcmsStore.isRecoveryCenterBranch(u.branchId)
  );
  const exactBranchSup = nonRecoveryCandidates.find(
    (u) =>
      u.roles.includes('Surveyor Supervisor') &&
      Boolean(targetBranchId) &&
      u.branchId === targetBranchId
  );
  if (exactBranchSup) return exactBranchSup;
  const scopedBranchSup = nonRecoveryCandidates.find(
    (u) =>
      u.roles.includes('Surveyor Supervisor') &&
      Boolean(targetBranchId) &&
      mcmsStore.hasBranchScopeAccess(u, targetBranchId)
  );
  if (scopedBranchSup) return scopedBranchSup;
  const exactBranchHead = nonRecoveryCandidates.find(
    (u) =>
      u.roles.includes('Surveyor Head') &&
      Boolean(targetBranchId) &&
      u.branchId === targetBranchId
  );
  if (exactBranchHead) return exactBranchHead;
  return nonRecoveryCandidates.find(
    (u) =>
      u.roles.includes('Surveyor Head') &&
      Boolean(targetBranchId) &&
      mcmsStore.hasBranchScopeAccess(u, targetBranchId)
  );
}

function ensureAssessmentRequestsList(
  claim: ExtendedClaimRecord,
  fallbackTimestamp: string
): ClaimAssessmentRequestRecord[] {
  if (Array.isArray(claim.assessmentRequests) && claim.assessmentRequests.length > 0) {
    return claim.assessmentRequests;
  }
  if (claim.assessmentRequestStatus && claim.assessmentRequestStatus !== 'None') {
    const partyType: AssessmentPartyType = claim.assessmentPartyType || 'Insured';
    const seed: ClaimAssessmentRequestRecord = {
      id: 'AR-1',
      sequenceNo: 1,
      partyType,
      damagedItemLabel:
        partyType === 'Third Party'
          ? 'Third Party Vehicle / Property #1'
          : 'Insured Vehicle',
      ...(partyType === 'Insured' && claim.form.plateNumber
        ? { plateNumber: claim.form.plateNumber }
        : {}),
      ...(partyType === 'Insured' && claim.form.insuredName
        ? { ownerOrClaimantName: claim.form.insuredName }
        : {}),
      assessmentType:
        claim.assessmentType || claim.preliminaryReport?.assessmentType || 'Joint',
      ...(claim.jointAssessmentMode
        ? { jointAssessmentMode: claim.jointAssessmentMode }
        : {}),
      ...(claim.jointDealerId ? { jointDealerId: claim.jointDealerId } : {}),
      ...(claim.jointDealerName ? { jointDealerName: claim.jointDealerName } : {}),
      ...(claim.investigationSummary
        ? { damageSummary: claim.investigationSummary }
        : {}),
      status: claim.assessmentRequestStatus,
      preparedByUserId: claim.assessmentRequestPreparedBy || 'system',
      preparedByName:
        mcmsStore.users.find((u) => u.id === claim.assessmentRequestPreparedBy)
          ?.fullName || 'Claim Adjuster',
      preparedAt: claim.assessmentRequestApprovedAt || fallbackTimestamp,
      ...(claim.assessmentRequestApprovedByUserId
        ? { approvedByUserId: claim.assessmentRequestApprovedByUserId }
        : {}),
      ...(claim.assessmentRequestApprovedBy
        ? { approvedByName: claim.assessmentRequestApprovedBy }
        : {}),
      ...(claim.assessmentRequestApprovedAt
        ? { approvedAt: claim.assessmentRequestApprovedAt }
        : {}),
      ...(claim.assignedSupervisorId
        ? {
            assignedSupervisorId: claim.assignedSupervisorId,
            assignedSupervisorUsername: claim.assignedSupervisorUsername,
            assignedSupervisorName: claim.assignedSupervisorName,
            assignedSupervisorAt: claim.assignedSupervisorAt,
            assignedSupervisorBy: claim.assignedSupervisorBy,
          }
        : {}),
      ...(claim.assignedSurveyorId
        ? {
            assignedSurveyorId: claim.assignedSurveyorId,
            assignedSurveyorUsername: claim.assignedSurveyorUsername,
            assignedSurveyorName: claim.assignedSurveyorName,
            assignedSurveyorAt: claim.assignedSurveyorAt,
            assignedSurveyorBy: claim.assignedSurveyorBy,
          }
        : {}),
      preliminaryReportStatus: claim.preliminaryReport
        ? isPreliminaryReportApproved(claim.preliminaryReport)
          ? 'Approved'
          : claim.preliminaryReport.approvalStatus === 'Rejected'
          ? 'Rejected'
          : 'Submitted'
        : 'Not Started',
      ...(claim.jointInvoiceGarageSelection
        ? { jointInvoiceGarageSelection: claim.jointInvoiceGarageSelection }
        : {}),
      ...(claim.jointInvoice ? { jointInvoice: claim.jointInvoice } : {}),
      ...(claim.workOrder ? { workOrderId: claim.workOrder.id } : {}),
    };
    claim.assessmentRequests = [seed];
    return claim.assessmentRequests;
  }
  claim.assessmentRequests = [];
  return claim.assessmentRequests;
}

function upsertClaimWorkOrder(
  claim: ExtendedClaimRecord,
  wo: WorkOrderRecord,
  syncPrimary: boolean
): void {
  const list: WorkOrderRecord[] = Array.isArray(claim.workOrders)
    ? [...claim.workOrders]
    : claim.workOrder
    ? [claim.workOrder]
    : [];
  const existingIdx = list.findIndex(
    (item) =>
      item.id === wo.id ||
      (Boolean(wo.assessmentRequestId) &&
        item.assessmentRequestId === wo.assessmentRequestId)
  );
  if (existingIdx >= 0) {
    list[existingIdx] = wo;
  } else {
    list.push(wo);
  }
  claim.workOrders = list;
  if (syncPrimary || !claim.workOrder) {
    claim.workOrder = wo;
  }
}

function isDealerWorkOrder(
  claim: ExtendedClaimRecord,
  wo: WorkOrderRecord
): boolean {
  if (wo.isDealer) return true;
  const linkedReq = wo.assessmentRequestId
    ? (claim.assessmentRequests || []).find((ar) => ar.id === wo.assessmentRequestId)
    : undefined;
  if (linkedReq?.jointAssessmentMode === 'Dealer Joint Assessment') return true;
  if (linkedReq?.jointDealerId && linkedReq.jointDealerId === wo.garageId) return true;
  if (!linkedReq && claim.jointAssessmentMode === 'Dealer Joint Assessment') return true;
  if (!linkedReq && claim.jointDealerId && claim.jointDealerId === wo.garageId) return true;
  return false;
}

function announceWorkOrderCompletion(
  claim: ExtendedClaimRecord,
  wo: WorkOrderRecord,
  actorRole: 'Garage' | 'Client' | 'Claim Adjuster' | 'Claim Manager' | 'Executive',
  actorName: string,
  completionTs: string,
  note?: string
): void {
  const cleanNote = String(note || '').trim().slice(0, 600);
  const garageLabel = wo.garageName || 'Assigned Garage';
  const claimLabel = claim.claimNumber || claim.referenceNumber;
  const plateLabel = wo.targetPlateNumber || claim.form.plateNumber;
  wo.repairProgressPct = 100;
  wo.completionAnnounced = true;
  wo.completionAnnouncedAt = completionTs;
  wo.completionRequestedByRole = actorRole;
  wo.completionRequestedByName = actorName;
  if (cleanNote) {
    wo.completionRequestNote = cleanNote;
  }
  wo.status = 'Completion Announced';
  claim.status = 'In Progress';
  const raisedByText =
    actorRole === 'Garage'
      ? `Garage "${garageLabel}"`
      : `${actorRole} (${actorName}) on behalf of dealer garage "${garageLabel}"`;
  const noteSuffix = cleanNote ? ` Note: ${cleanNote}` : '';
  claim.notifications.unshift(
    {
      id: `notif-${Date.now()}-client-garage-done`,
      channel: 'In-App',
      eventTitle:
        actorRole === 'Garage'
          ? 'Garage Finished'
          : 'Work Accomplishment Request Submitted',
      message: `${raisedByText} submitted repair completion on your vehicle (plate ${plateLabel}, Claim ${claimLabel}).${noteSuffix} Technical post-repair assessment will now proceed.`,
      timestamp: completionTs,
      status: 'Delivered',
      recipientRole: 'Client',
      recipientRoles: ['Client'],
    },
    {
      id: `notif-${Date.now()}-surveyor-garage-done`,
      channel: 'In-App',
      eventTitle: 'Work Accomplishment Submitted — Post-Repair Assessment Required',
      message: `${raisedByText} submitted 100% repair completion on ${wo.id} (Claim ${claimLabel}, plate ${plateLabel}).${noteSuffix} Technical Surveyor notified to complete the Post-Repair Assessment Form.`,
      timestamp: completionTs,
      status: 'Delivered',
      actionLabel: 'Fill Post-Repair Assessment',
      recipientRole: 'Surveyor',
      recipientRoles: ['Surveyor'],
    },
    {
      id: `notif-${Date.now()}-adjuster-garage-done`,
      channel: 'In-App',
      eventTitle: 'Work Accomplishment Submitted — Prepare Excess & Contribution Collection',
      message: `${raisedByText} submitted 100% repair completion on ${wo.id} (Claim ${claimLabel}, plate ${plateLabel}).${noteSuffix} Please prepare Excess & Contribution Collection and send it to the client.`,
      timestamp: completionTs,
      status: 'Delivered',
      actionLabel: 'Prepare Excess & Contribution',
      recipientRole: 'Claim Adjuster',
      recipientRoles: ['Claim Adjuster'],
    }
  );
}

function assignInvestigatorToClaimRecord(
  claim: ExtendedClaimRecord,
  targetInv: StoredUser,
  actor: StoredUser,
  timestamp: string,
  note: string,
  roleLabel: string,
  contextLabel: string,
  options?: {
    autoApproveByTargetBranchManager?: boolean;
    targetBranchManagerRole?: string;
  }
): {
  changed: boolean;
  needsBranchApproval: boolean;
  approvalStatus: 'Not Required' | 'Pending Approval' | 'Approved' | 'Declined';
} {
  const cleanNote = note.trim().slice(0, 500);
  const prevInvId = claim.assignedInvestigatorId;
  const prevInvName = claim.assignedInvestigatorName;
  const prevNote = claim.assignedInvestigatorNote || '';
  const prevStatus = claim.assignedInvestigatorApprovalStatus;
  const autoApproveByMgr = Boolean(options?.autoApproveByTargetBranchManager);

  const requesterBranchId = autoApproveByMgr
    ? claim.assignedInvestigatorRequesterBranchId ||
      claim.towingRequest?.requestedByBranchId ||
      claim.form.branchId ||
      ''
    : actor.branchId ||
      claim.towingRequest?.requestedByBranchId ||
      claim.form.branchId ||
      '';
  const invBranchId = targetInv.branchId || '';
  const requesterBranch = requesterBranchId
    ? mcmsStore.branches.find((b) => b.id === requesterBranchId)
    : undefined;
  const invBranch = invBranchId
    ? mcmsStore.branches.find((b) => b.id === invBranchId)
    : undefined;
  const isCrossBranch = Boolean(
    invBranchId && requesterBranchId && invBranchId !== requesterBranchId
  );
  const isInvestigatorChanged = prevInvId !== targetInv.id;
  const shouldReevaluateApproval =
    isInvestigatorChanged ||
    !prevStatus ||
    prevStatus === 'Declined' ||
    (autoApproveByMgr && prevStatus === 'Pending Approval');
  const nextApprovalStatus:
    | 'Not Required'
    | 'Pending Approval'
    | 'Approved'
    | 'Declined' = autoApproveByMgr
    ? isCrossBranch
      ? 'Approved'
      : 'Not Required'
    : shouldReevaluateApproval
    ? isCrossBranch
      ? 'Pending Approval'
      : 'Not Required'
    : prevStatus;
  const changed =
    isInvestigatorChanged ||
    prevNote !== cleanNote ||
    shouldReevaluateApproval;

  claim.assignedInvestigatorId = targetInv.id;
  claim.assignedInvestigatorUsername = targetInv.username;
  claim.assignedInvestigatorName = targetInv.fullName;
  if (invBranchId) {
    claim.assignedInvestigatorBranchId = invBranchId;
    claim.assignedInvestigatorBranchName = invBranch?.name || invBranchId;
  } else {
    delete claim.assignedInvestigatorBranchId;
    delete claim.assignedInvestigatorBranchName;
  }
  if (claim.towingRequest && (isInvestigatorChanged || autoApproveByMgr)) {
    claim.towingRequest.investigatorName = targetInv.fullName;
    if (invBranch?.name) {
      claim.towingRequest.investigatorDistrictBranch = invBranch.name;
    }
  }
  if (requesterBranchId) {
    claim.assignedInvestigatorRequesterBranchId = requesterBranchId;
    claim.assignedInvestigatorRequesterBranchName =
      requesterBranch?.name || claim.branchName || requesterBranchId;
  }
  if (autoApproveByMgr) {
    if (!claim.assignedInvestigatorAssignedByUserId) {
      claim.assignedInvestigatorAssignedByUserId = actor.id;
      claim.assignedInvestigatorAssignedByName = actor.fullName;
      claim.assignedInvestigatorAssignedAt = timestamp;
    }
    claim.assignedInvestigatorReviewedByUserId = actor.id;
    claim.assignedInvestigatorReviewedByName = actor.fullName;
    claim.assignedInvestigatorReviewedByRole =
      options?.targetBranchManagerRole || roleLabel;
    claim.assignedInvestigatorReviewedAt = timestamp;
    if (cleanNote) {
      claim.assignedInvestigatorReviewNote = cleanNote;
    } else {
      delete claim.assignedInvestigatorReviewNote;
    }
    delete claim.assignedInvestigatorDeclineReason;
  } else if (isInvestigatorChanged || shouldReevaluateApproval) {
    claim.assignedInvestigatorAssignedByUserId = actor.id;
    claim.assignedInvestigatorAssignedByName = actor.fullName;
    claim.assignedInvestigatorAssignedAt = timestamp;
    delete claim.assignedInvestigatorReviewedByUserId;
    delete claim.assignedInvestigatorReviewedByName;
    delete claim.assignedInvestigatorReviewedByRole;
    delete claim.assignedInvestigatorReviewedAt;
    delete claim.assignedInvestigatorReviewNote;
    delete claim.assignedInvestigatorDeclineReason;
  }
  claim.assignedInvestigatorApprovalStatus = nextApprovalStatus;
  if (cleanNote) {
    claim.assignedInvestigatorNote = cleanNote;
  } else {
    delete claim.assignedInvestigatorNote;
  }

  if (changed && shouldReevaluateApproval) {
    const claimLabel = claim.claimNumber || claim.referenceNumber;
    const invBranchLabel = invBranch?.name || 'selected branch';
    const reqBranchLabel = requesterBranch?.name || claim.branchName || 'requester branch';
    if (autoApproveByMgr) {
      const reviewerRole = options?.targetBranchManagerRole || roleLabel;
      claim.notifications.unshift(
        {
          id: `notif-${Date.now()}-inv-mgr-changed-req`,
          channel: 'In-App',
          eventTitle: `Investigator Changed & Approved (${invBranchLabel}) — Towing Hold Lifted`,
          message: `${actor.fullName} (${reviewerRole}, ${invBranchLabel}) reassigned the investigator on ${claimLabel}${prevInvName ? ` from ${prevInvName}` : ''} to ${targetInv.fullName} within ${invBranchLabel}${cleanNote ? ` (${cleanNote})` : ''}. Towing Request hold is lifted.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'Review Towing Request',
          recipientRole: 'Claim Adjuster',
          recipientRoles: ['Claim Adjuster', 'Staff'],
        },
        {
          id: `notif-${Date.now()}-inv-mgr-changed-inv`,
          channel: 'In-App',
          eventTitle: `Assigned as Investigator (${invBranchLabel} Manager Approved)`,
          message: `${actor.fullName} (${reviewerRole}, ${invBranchLabel}) assigned you (${targetInv.fullName}) to investigate ${claimLabel}${cleanNote ? ` (${cleanNote})` : ''}. You may fill and save the Investigation Report once the Towing Request is submitted.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'Fill Investigation Report',
          recipientRole: 'Staff',
          recipientRoles: ['Staff'],
        }
      );
      mcmsStore.addAudit(
        actor.username,
        reviewerRole,
        actor.branchId || claim.form.branchId,
        'INVESTIGATOR_CHANGED_BY_BRANCH_MANAGER',
        claim.referenceNumber,
        `Target branch manager reassigned investigator${prevInvName ? ` from ${prevInvName}` : ''} to ${targetInv.fullName} (${invBranchLabel}) — ${nextApprovalStatus}`
      );
    } else if (nextApprovalStatus === 'Pending Approval') {
      claim.notifications.unshift(
        {
          id: `notif-${Date.now()}-inv-mgr-req`,
          channel: 'In-App',
          eventTitle: `Investigator Request Pending Branch Manager Approval (${invBranchLabel})`,
          message: `${actor.fullName} (${reqBranchLabel}) requested ${targetInv.fullName} from ${invBranchLabel} to investigate ${claimLabel}${cleanNote ? ` (${cleanNote})` : ''}. The Towing Request is ON HOLD until the ${invBranchLabel} branch/district manager approves or declines.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'Review Investigator Request',
          recipientRole: 'Staff',
          recipientRoles: ['Staff'],
        },
        {
          id: `notif-${Date.now()}-inv-assigned-pending`,
          channel: 'In-App',
          eventTitle: `Assigned as Investigator — Pending ${invBranchLabel} Manager Approval`,
          message: `${actor.fullName} requested you (${targetInv.fullName}) to investigate ${claimLabel}${cleanNote ? ` (${cleanNote})` : ''}. Waiting for your branch/district manager (${invBranchLabel}) to approve before you can submit the Investigation Report.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'View Claim Request',
          recipientRole: 'Staff',
          recipientRoles: ['Staff'],
        }
      );
      mcmsStore.addAudit(
        actor.username,
        roleLabel,
        claim.form.branchId,
        'INVESTIGATOR_ASSIGNED',
        claim.referenceNumber,
        `Assigned investigator ${targetInv.fullName} (${invBranchLabel}) — ${nextApprovalStatus} (${contextLabel})`
      );
    } else {
      claim.notifications.unshift({
        id: `notif-${Date.now()}-inv-assigned`,
        channel: 'In-App',
        eventTitle: `Investigator Assigned (${contextLabel})`,
        message: `${actor.fullName} assigned ${targetInv.fullName} (${invBranchLabel}) to investigate ${claimLabel}${cleanNote ? ` (${cleanNote})` : ''}. Same branch — no additional manager approval required. Fill and save the Investigation Report.`,
        timestamp,
        status: 'Delivered',
        actionLabel: 'Fill Investigation Report',
        recipientRole: 'Staff',
        recipientRoles: ['Staff'],
      });
      mcmsStore.addAudit(
        actor.username,
        roleLabel,
        claim.form.branchId,
        'INVESTIGATOR_ASSIGNED',
        claim.referenceNumber,
        `Assigned investigator ${targetInv.fullName} (${invBranchLabel}) — ${nextApprovalStatus} (${contextLabel})`
      );
    }
  }
  return {
    changed,
    needsBranchApproval: nextApprovalStatus === 'Pending Approval',
    approvalStatus: nextApprovalStatus,
  };
}

interface JointInvoiceTargetContext {
  isPrimary: boolean;
  request?: ClaimAssessmentRequestRecord;
  requestId?: string;
  partyType: AssessmentPartyType;
  assessmentType: 'Joint' | 'Non-Joint' | undefined;
  jointAssessmentMode: JointAssessmentMode | undefined;
  jointDealerId: string | undefined;
  jointDealerName: string | undefined;
  isPrelimApproved: boolean;
  label: string;
  getSelection: () => JointInvoiceGarageSelectionRecord | undefined;
  setSelection: (val: JointInvoiceGarageSelectionRecord) => void;
  getInvoice: () => JointAssessmentInvoiceRecord | undefined;
  setInvoice: (val: JointAssessmentInvoiceRecord) => void;
  getWorkOrder: () => WorkOrderRecord | undefined;
}

function resolveJointInvoiceTargetContext(
  claim: ExtendedClaimRecord,
  rawRequestId: unknown,
  timestamp: string
): JointInvoiceTargetContext | { error: string } {
  const requestedId = String(rawRequestId || '').trim();
  const list = ensureAssessmentRequestsList(claim, timestamp);
  const primaryReq = list[0];
  if (requestedId && (!primaryReq || primaryReq.id !== requestedId)) {
    const found = list.find((r) => r.id === requestedId);
    if (!found) {
      return { error: `Assessment request "${requestedId}" was not found on this claim.` };
    }
    return {
      isPrimary: false,
      request: found,
      requestId: found.id,
      partyType: found.partyType,
      assessmentType: found.assessmentType,
      jointAssessmentMode: found.jointAssessmentMode,
      jointDealerId: found.jointDealerId,
      jointDealerName: found.jointDealerName,
      isPrelimApproved: found.preliminaryReportStatus === 'Approved',
      label: `#${found.sequenceNo} ${found.damagedItemLabel}${found.plateNumber ? ` (${found.plateNumber})` : ''}`,
      getSelection: () => found.jointInvoiceGarageSelection,
      setSelection: (val) => {
        found.jointInvoiceGarageSelection = val;
      },
      getInvoice: () => found.jointInvoice,
      setInvoice: (val) => {
        found.jointInvoice = val;
      },
      getWorkOrder: () =>
        (claim.workOrders || []).find(
          (w) => w.assessmentRequestId === found.id || (found.workOrderId && w.id === found.workOrderId)
        ),
    };
  }
  const effectiveType =
    claim.assessmentType ||
    primaryReq?.assessmentType ||
    claim.preliminaryReport?.assessmentType;
  const effectiveMode =
    effectiveType === 'Joint'
      ? claim.jointAssessmentMode ||
        primaryReq?.jointAssessmentMode ||
        claim.preliminaryReport?.jointAssessmentMode
      : undefined;
  const effectiveDealerId =
    claim.jointDealerId ||
    primaryReq?.jointDealerId ||
    claim.preliminaryReport?.jointDealerId;
  const effectiveDealerName =
    claim.jointDealerName ||
    primaryReq?.jointDealerName ||
    claim.preliminaryReport?.jointDealerName;
  const partyType: AssessmentPartyType =
    claim.assessmentPartyType || primaryReq?.partyType || 'Insured';
  return {
    isPrimary: true,
    request: primaryReq,
    requestId: primaryReq?.id,
    partyType,
    assessmentType: effectiveType,
    jointAssessmentMode: effectiveMode,
    jointDealerId: effectiveDealerId,
    jointDealerName: effectiveDealerName,
    isPrelimApproved: isPreliminaryReportApproved(claim.preliminaryReport),
    label: primaryReq
      ? `#${primaryReq.sequenceNo} ${primaryReq.damagedItemLabel}`
      : 'Primary Insured Vehicle',
    getSelection: () =>
      claim.jointInvoiceGarageSelection || primaryReq?.jointInvoiceGarageSelection,
    setSelection: (val) => {
      claim.jointInvoiceGarageSelection = val;
      if (primaryReq) {
        primaryReq.jointInvoiceGarageSelection = val;
      }
    },
    getInvoice: () => claim.jointInvoice || primaryReq?.jointInvoice,
    setInvoice: (val) => {
      claim.jointInvoice = val;
      if (primaryReq) {
        primaryReq.jointInvoice = val;
      }
    },
    getWorkOrder: () => claim.workOrder,
  };
}

const PORT = 3000;

function nowEat(): string {
  return `${new Date().toISOString().slice(0, 16).replace('T', ' ')} EAT`;
}

function sanitizeJointInvoiceFile(
  raw: unknown
):
  | { ok: true; file?: JointInvoiceAttachmentFile }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: true, file: undefined };
  }
  const obj = raw as {
    name?: unknown;
    size?: unknown;
    mimeType?: unknown;
    dataUrl?: unknown;
  };
  const fileName = String(obj.name || '').trim().slice(0, 180);
  const fileSize = Number(obj.size || 0);
  const fileDataUrl = String(obj.dataUrl || '').trim();
  if (!fileName && !fileDataUrl) {
    return { ok: true, file: undefined };
  }
  const allowedPrefixes = [
    'data:application/pdf;base64,',
    'data:image/png;base64,',
    'data:image/jpeg;base64,',
    'data:image/webp;base64,',
  ];
  const matchedPrefix = allowedPrefixes.find((prefix) =>
    fileDataUrl.startsWith(prefix)
  );
  if (!fileName || !matchedPrefix) {
    return {
      ok: false,
      error:
        'Attach a valid Joint Assessment invoice file (PDF, PNG, JPG, or WEBP).',
    };
  }
  const base64Body = fileDataUrl.slice(matchedPrefix.length);
  if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
    return {
      ok: false,
      error: 'Attached Joint Assessment invoice contains invalid file encoding.',
    };
  }
  if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 5 * 1024 * 1024) {
    return {
      ok: false,
      error: 'Attached Joint Assessment invoice file must be 5 MB or smaller.',
    };
  }
  const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
  return {
    ok: true,
    file: {
      name: fileName,
      size: fileSize,
      mimeType,
      dataUrl: fileDataUrl,
    },
  };
}

function resolveJointAssessmentSelection(
  assessmentType: 'Joint' | 'Non-Joint',
  payload: Record<string, unknown> | undefined
):
  | {
      ok: true;
      jointAssessmentMode?: JointAssessmentMode;
      jointDealerId?: string;
      jointDealerName?: string;
    }
  | { ok: false; error: string } {
  if (assessmentType === 'Non-Joint') {
    return { ok: true };
  }
  const rawMode = String(payload?.jointAssessmentMode || '').trim();
  if (
    rawMode !== 'Dealer Joint Assessment' &&
    rawMode !== 'Invoice Assessment'
  ) {
    return {
      ok: false,
      error:
        'For Joint Assessment, select either Dealer Joint Assessment (with a registered dealer) or Invoice Assessment.',
    };
  }
  if (rawMode === 'Invoice Assessment') {
    return {
      ok: true,
      jointAssessmentMode: 'Invoice Assessment',
    };
  }
  const dealerId = String(payload?.jointDealerId || '').trim();
  const dealerUser = mcmsStore.findActiveDealerByGarageId(dealerId);
  if (!dealerUser) {
    return {
      ok: false,
      error:
        'Select an active registered Authorized Dealer to join the Joint Assessment.',
    };
  }
  return {
    ok: true,
    jointAssessmentMode: 'Dealer Joint Assessment',
    jointDealerId: dealerUser.garageId,
    jointDealerName: dealerUser.garageName || dealerUser.fullName,
  };
}

function formatAssessmentModeLabel(
  assessmentType: 'Joint' | 'Non-Joint',
  jointAssessmentMode?: JointAssessmentMode,
  jointDealerName?: string
): string {
  if (assessmentType !== 'Joint') return 'Non-Joint Assessment';
  if (jointAssessmentMode === 'Invoice Assessment') {
    return 'Joint Assessment (Invoice Assessment)';
  }
  if (jointAssessmentMode === 'Dealer Joint Assessment') {
    return jointDealerName
      ? `Joint Assessment (Dealer: ${jointDealerName})`
      : 'Joint Assessment (Dealer)';
  }
  return 'Joint Assessment';
}

function sanitizeSurveyListQuotes(raw: unknown): SurveyListBidderQuoteItem[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: SurveyListBidderQuoteItem[] = [];
  for (const item of raw.slice(0, 120)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const category = rec.category === 'repair' ? 'repair' : rec.category === 'replace' ? 'replace' : null;
    if (!category) continue;
    const itemName = String(rec.itemName || '').trim().slice(0, 200);
    if (!itemName) continue;
    const hasPart =
      rec.partAmountETB !== undefined &&
      rec.partAmountETB !== null &&
      rec.partAmountETB !== '';
    const hasLabor =
      rec.laborAmountETB !== undefined &&
      rec.laborAmountETB !== null &&
      rec.laborAmountETB !== '';
    const partAmountRaw = hasPart ? Number(rec.partAmountETB) : undefined;
    const laborAmountRaw = hasLabor ? Number(rec.laborAmountETB) : undefined;
    if (
      (partAmountRaw !== undefined &&
        (!Number.isFinite(partAmountRaw) || partAmountRaw < 0)) ||
      (laborAmountRaw !== undefined &&
        (!Number.isFinite(laborAmountRaw) || laborAmountRaw < 0))
    ) {
      continue;
    }
    const partRounded =
      partAmountRaw !== undefined ? Math.round(partAmountRaw * 100) / 100 : undefined;
    const laborRounded =
      laborAmountRaw !== undefined ? Math.round(laborAmountRaw * 100) / 100 : undefined;
    const amountRaw =
      partRounded !== undefined || laborRounded !== undefined
        ? (partRounded || 0) + (laborRounded || 0)
        : Number(rec.amountETB);
    if (!Number.isFinite(amountRaw) || amountRaw < 0) continue;
    const indexRaw = Number(rec.index);
    const index = Number.isFinite(indexRaw) && indexRaw >= 1 ? Math.round(indexRaw) : cleaned.length + 1;
    const englishName = String(rec.englishName || '').trim().slice(0, 200);
    cleaned.push({
      category,
      index,
      itemName,
      ...(englishName ? { englishName } : {}),
      ...(partRounded !== undefined ? { partAmountETB: partRounded } : {}),
      ...(laborRounded !== undefined ? { laborAmountETB: laborRounded } : {}),
      amountETB: Math.round(amountRaw * 100) / 100,
    });
  }
  return cleaned;
}

function getBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function requireAuth(
  req: express.Request,
  res: express.Response
) {
  const token = getBearerToken(req);
  if (!token || mcmsStore.revokedTokens.has(token)) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  const decoded = verifyToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return null;
  }
  const user = mcmsStore.users.find((u) => u.id === decoded.uid);
  if (!user || user.status !== 'Active') {
    res.status(403).json({ error: 'Account inactive or not found.' });
    return null;
  }
  return { user, token };
}

function requireClientAuth(
  req: express.Request,
  res: express.Response
) {
  const token = getBearerToken(req);
  if (!token || mcmsStore.revokedTokens.has(token)) {
    res.status(401).json({ error: 'Client Access Key session required.' });
    return null;
  }
  const decoded = verifyClientToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Client access session expired or invalid.' });
    return null;
  }
  const claim = mcmsStore.claims.find(
    (c) => c.referenceNumber.toUpperCase() === decoded.ref.toUpperCase()
  );
  if (!claim) {
    res.status(404).json({ error: 'Claim record not found.' });
    return null;
  }
  return { claim, token };
}

async function flushPersistence(res: express.Response): Promise<boolean> {
  try {
    await mcmsStore.flush();
    return true;
  } catch {
    if (!res.headersSent) {
      res.status(503).json({ error: 'Database persistence failed. Please try again.' });
    }
    return false;
  }
}

async function startServer() {
  await mcmsStore.init();
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // Public settings + notification intake + Client Access Key authentication (BR-006)
  app.get('/api/settings/public', (_req, res) => {
    res.json({ branding: mcmsStore.branding });
  });

  app.get('/api/branches', (_req, res) => {
    res.json({ branches: mcmsStore.branches });
  });

  app.post('/api/claims', async (req, res) => {
    const form = req.body?.form as ClaimNotificationFormData | undefined;
    const normalizedNames = normalizeInsuredNamesInput(form);
    if (
      !form ||
      !form.policyNo?.trim() ||
      !normalizedNames.insuredName ||
      !form.plateNumber?.trim()
    ) {
      return res.status(400).json({
        error:
          'Policy number, insured name (English or Amharic), and vehicle plate number are required.',
      });
    }
    const fallbackNotificationDate = new Date().toISOString().slice(0, 10);
    const rawNotificationDate =
      form.notificationDate === undefined
        ? fallbackNotificationDate
        : form.notificationDate;
    const dateValidation = validateNotificationAndAccidentDates(
      rawNotificationDate,
      form.accidentDate
    );
    if (!dateValidation.ok || !dateValidation.notificationDate || !dateValidation.accidentDate) {
      return res.status(400).json({
        error:
          dateValidation.message ||
          'Claim Notification Date cannot be earlier than the Accident Date.',
      });
    }
    const normalizedTowingDestination =
      form.drivableStatus === 'non_drivable'
        ? normalizeTowingDestination(form.towingDestination)
        : '';
    if (form.drivableStatus === 'non_drivable' && !normalizedTowingDestination) {
      return res.status(400).json({
        error: 'Select a Towing Destination (Addis Ababa or Outlying) for non-drivable vehicles.',
      });
    }
    let created: ReturnType<typeof mcmsStore.submitPublicClaim>;
    try {
      created = mcmsStore.submitPublicClaim({
        ...form,
        insuredName: normalizedNames.insuredName,
        insuredNameEnglish: normalizedNames.insuredNameEnglish,
        insuredNameAmharic: normalizedNames.insuredNameAmharic,
        towingDestination: normalizedTowingDestination,
        notificationDate: dateValidation.notificationDate,
        accidentDate: dateValidation.accidentDate,
      });
    } catch (err) {
      return res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Invalid motor claim notification dates or fields.',
      });
    }
    const { claim, clientAccessKey } = created;
    if (!(await flushPersistence(res))) return;
    const { token, expiresAt } = signClientToken(claim.referenceNumber);
    return res.status(201).json({
      claim: {
        ...claim,
        bids: [],
        sealedBidReceipts: [],
        notifications: filterClientNotifications(claim.notifications),
        allSealedBidsDelivered: undefined,
        bidAnalysis: undefined,
        bidAnalysisHistory: undefined,
      },
      clientAccessKey,
      clientToken: token,
      clientExpiresAt: expiresAt,
    });
  });

  app.post('/api/client/auth', (req, res) => {
    const { referenceNumber, accessKey } = req.body as {
      referenceNumber?: string;
      accessKey?: string;
    };
    const result = mcmsStore.authenticateClientByKey(
      referenceNumber || '',
      accessKey || ''
    );
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json(result);
  });

  app.get('/api/client/claim', (req, res) => {
    const session = requireClientAuth(req, res);
    if (!session) return;
    return res.json({
      claim: sanitizeClaimForClient(session.claim),
    });
  });

  app.post('/api/client/logout', (req, res) => {
    const session = requireClientAuth(req, res);
    if (!session) return;
    mcmsStore.revokedTokens.add(session.token);
    return res.json({ ok: true });
  });

  app.post('/api/client/claim/feedback', async (req, res) => {
    const session = requireClientAuth(req, res);
    if (!session) return;
    const { claim } = session;

    const { decision, note, dispatchId } = req.body as {
      decision?: 'Approved' | 'Reassessment Requested' | 'Repair Confirmed';
      note?: string;
      dispatchId?: string;
    };
    if (
      decision !== 'Approved' &&
      decision !== 'Reassessment Requested' &&
      decision !== 'Repair Confirmed'
    ) {
      return res.status(400).json({ error: 'Invalid client decision.' });
    }
    const cleanNote = String(note || '').trim().slice(0, 600);
    const cleanDispatchId = String(dispatchId || '').trim().slice(0, 120);

    const timestamp = nowEat();

    if (decision === 'Repair Confirmed') {
      claim.clientFeedbackStatus = 'Approved';
      claim.clientFeedbackNote = (
        cleanNote || 'Policyholder confirmed completed vehicle repairs.'
      ).trim();
      if (claim.workOrder) {
        claim.status = 'Pending Release';
      }
      claim.notifications.unshift({
        id: `notif-${Date.now()}`,
        channel: 'In-App',
        eventTitle: 'Client Confirmed Completed Repairs',
        message: claim.clientFeedbackNote,
        timestamp,
        status: 'Delivered',
      });
      mcmsStore.addAudit(
        claim.form.insuredName,
        'Client (Key Auth)',
        claim.form.branchId,
        'CLIENT_REPAIR_CONFIRMED',
        claim.referenceNumber,
        claim.clientFeedbackNote
      );
      mcmsStore.persist();
      if (!(await flushPersistence(res))) return;
      return res.json({
        claim: sanitizeClaimForClient(claim),
      });
    }

    const isApproved = decision === 'Approved';
    const dispatches = Array.isArray(claim.clientAssessmentDispatches)
      ? claim.clientAssessmentDispatches
      : [];
    const matchedDispatch = cleanDispatchId
      ? dispatches.find((d) => d.id === cleanDispatchId)
      : undefined;
    if (cleanDispatchId && !matchedDispatch) {
      return res.status(404).json({
        error: 'The selected assessment report dispatch was not found on this claim.',
      });
    }
    if (matchedDispatch && !isApproved && !cleanNote) {
      return res.status(400).json({
        error: 'Please include a short reason when requesting a reassessment.',
      });
    }

    if (
      matchedDispatch &&
      matchedDispatch.reportKind === 'request_preliminary' &&
      matchedDispatch.assessmentRequestId !== 'AR-1'
    ) {
      matchedDispatch.clientStatus = decision;
      matchedDispatch.clientRespondedAt = timestamp;
      matchedDispatch.clientResponseNote =
        cleanNote ||
        (isApproved
          ? `Client accepted ${matchedDispatch.reportTitle}.`
          : 'Client requested reassessment.');
      if (Array.isArray(claim.assessmentRequests)) {
        const linkedReq = claim.assessmentRequests.find(
          (r) => r.id === (matchedDispatch.assessmentRequestId || 'AR-1')
        );
        if (linkedReq) {
          linkedReq.clientFeedbackStatus = decision;
          linkedReq.clientFeedbackNote = matchedDispatch.clientResponseNote;
        }
      }
      claim.notifications.unshift({
        id: `notif-${Date.now()}`,
        channel: 'In-App',
        eventTitle: isApproved
          ? `Client Approved — ${matchedDispatch.reportTitle}`
          : `Client Requested Reassessment — ${matchedDispatch.reportTitle}`,
        message: matchedDispatch.clientResponseNote,
        timestamp,
        status: 'Delivered',
      });
      mcmsStore.addAudit(
        claim.form.insuredName,
        'Client (Key Auth)',
        claim.form.branchId,
        isApproved ? 'CLIENT_REPORT_APPROVED' : 'CLIENT_COMPLAINT_REASSESSMENT',
        claim.referenceNumber,
        `${matchedDispatch.reportTitle}: ${matchedDispatch.clientResponseNote}`
      );
      mcmsStore.persist();
      if (!(await flushPersistence(res))) return;
      return res.json({ claim: sanitizeClaimForClient(claim) });
    }

    claim.status = isApproved ? 'Pending Garage Action' : 'In Progress';
    claim.clientApprovalPending = false;
    claim.clientFeedbackStatus = decision;
    claim.clientFeedbackNote = cleanNote;
    const finalDispatch =
      matchedDispatch ||
      dispatches.find((d) => d.reportKind === 'final_survey') ||
      dispatches.find((d) => d.reportKind === 'preliminary');
    if (finalDispatch) {
      finalDispatch.clientStatus = decision;
      finalDispatch.clientRespondedAt = timestamp;
      finalDispatch.clientResponseNote = cleanNote || decision;
    }
    if (Array.isArray(claim.assessmentRequests) && claim.assessmentRequests[0]) {
      claim.assessmentRequests[0].clientFeedbackStatus = decision;
      claim.assessmentRequests[0].clientFeedbackNote = cleanNote || decision;
    }
    claim.milestones = claim.milestones.map((m, idx) => {
      if (isApproved) {
        if (idx <= 3) return { ...m, state: 'completed', updatedAt: timestamp };
        if (idx === 4) return { ...m, state: 'active', updatedAt: timestamp };
        return m;
      }
      if (idx === 2) {
        return {
          ...m,
          state: 'active',
          description: 'Reassessment assigned to a new Surveyor by Surveyor Head.',
          updatedAt: timestamp,
        };
      }
      if (idx === 3) return { ...m, state: 'upcoming' };
      return m;
    });
    claim.notifications.unshift({
      id: `notif-${Date.now()}`,
      channel: 'In-App',
      eventTitle: isApproved
        ? 'Assessment Accepted — Client Approved Report'
        : 'Reassessment Complaint Routed to Surveyor Head',
      message: claim.clientFeedbackNote || decision,
      timestamp,
      status: 'Delivered',
    });

    mcmsStore.addAudit(
      claim.form.insuredName,
      'Client (Key Auth)',
      claim.form.branchId,
      isApproved ? 'CLIENT_REPORT_APPROVED' : 'CLIENT_COMPLAINT_REASSESSMENT',
      claim.referenceNumber,
      claim.clientFeedbackNote || decision
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.json({
      claim: sanitizeClaimForClient(claim),
    });
  });

  app.post('/api/client/claim/excess-payment', async (req, res) => {
    const session = requireClientAuth(req, res);
    if (!session) return;
    const claim = session.claim;
    if (!claim.excessContributionCollection) {
      return res.status(400).json({
        error:
          'No Excess & Contribution Collection request has been sent by the Claim Adjuster yet.',
      });
    }
    const {
      paymentReference,
      paymentDate,
      paidAmountETB,
      clientNote,
      bankInvoiceAttachment,
    } = (req.body || {}) as {
      paymentReference?: string;
      paymentDate?: string;
      paidAmountETB?: number;
      clientNote?: string;
      bankInvoiceAttachment?: unknown;
    };

    const cleanRef = String(paymentReference || '').trim().slice(0, 100);
    if (!cleanRef) {
      return res.status(400).json({
        error: 'Enter the bank payment reference / transaction number.',
      });
    }
    const cleanDate = String(paymentDate || '').trim().slice(0, 20) || new Date().toISOString().slice(0, 10);
    const parsedAmt = Number(paidAmountETB);
    if (!Number.isFinite(parsedAmt) || parsedAmt < 0 || parsedAmt > 100000000) {
      return res.status(400).json({
        error: 'Enter a valid paid amount in ETB.',
      });
    }
    const cleanNote = String(clientNote || '').trim().slice(0, 600);
    const ts = nowEat();

    if (!bankInvoiceAttachment) {
      return res.status(400).json({
        error: 'Please attach the bank payment invoice / deposit slip (PDF, PNG, JPG, or WEBP).',
      });
    }
    const sanitizedAtt = sanitizeWorkflowAttachments(
      [bankInvoiceAttachment],
      {
        id: `client-${claim.referenceNumber}`,
        fullName: claim.form.insuredName || 'Client',
        role: 'Client',
      },
      ts,
      'Bank invoice'
    );
    if (sanitizedAtt.error || !sanitizedAtt.attachments?.[0]) {
      return res.status(400).json({
        error: sanitizedAtt.error || 'Please attach a valid bank invoice file (PDF, PNG, JPG, or WEBP, max 5 MB).',
      });
    }

    claim.excessContributionCollection = {
      ...claim.excessContributionCollection,
      status: 'Payment Submitted',
      paymentReference: cleanRef,
      paymentDate: cleanDate,
      paidAmountETB: Math.round(parsedAmt * 100) / 100,
      ...(cleanNote ? { clientNote: cleanNote } : {}),
      bankInvoiceAttachment: sanitizedAtt.attachments[0],
      submittedAt: ts,
    };

    const claimLabel = claim.claimNumber || claim.referenceNumber;
    claim.notifications.unshift(
      {
        id: `notif-${Date.now()}-excess-paid-staff`,
        channel: 'In-App',
        eventTitle: 'Client Submitted Excess & Contribution Payment',
        message: `Client submitted payment of ${claim.excessContributionCollection.paidAmountETB?.toLocaleString() || '0'} ETB (Ref: ${cleanRef}) with bank invoice attached for Claim ${claimLabel}. Claim Adjuster notified to verify payment, send the Satisfaction Form to the client, and request Post-Repair Assessment from Surveyors.`,
        timestamp: ts,
        status: 'Delivered',
        actionLabel: 'Verify & Send Satisfaction Form',
        recipientRole: 'Claim Adjuster',
        recipientRoles: ['Claim Adjuster', 'Staff'],
      },
      {
        id: `notif-${Date.now()}-excess-paid-client`,
        channel: 'In-App',
        eventTitle: 'Excess & Contribution Payment Submitted',
        message: `Your payment receipt (Ref: ${cleanRef}) and bank invoice were submitted to the Claim Adjuster for verification.`,
        timestamp: ts,
        status: 'Delivered',
        recipientRole: 'Client',
        recipientRoles: ['Client'],
      }
    );

    mcmsStore.addAudit(
      claim.form.insuredName || 'client',
      'Client',
      claim.form.branchId,
      'CLIENT_EXCESS_PAYMENT_SUBMITTED',
      claim.referenceNumber,
      `Submitted excess & contribution payment ref ${cleanRef} (${parsedAmt.toLocaleString()} ETB) with bank invoice`
    );
    reconcileClaimStatusTimestamp(claim, ts);
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.json({
      claim: sanitizeClaimForClient(claim),
    });
  });

  app.post('/api/client/claim/work-accomplishment', async (req, res) => {
    const session = requireClientAuth(req, res);
    if (!session) return;
    const claim = session.claim;
    const wo = claim.workOrder;
    if (!wo) {
      return res.status(400).json({
        error: 'No active Work Order exists for this claim.',
      });
    }
    if (!isDealerWorkOrder(claim, wo)) {
      return res.status(403).json({
        error:
          'Only Dealer garage work orders allow the client to raise a work accomplishment request.',
      });
    }
    if (wo.completionAnnounced) {
      return res.status(400).json({
        error: 'Work accomplishment has already been submitted for this Work Order.',
      });
    }
    if (wo.status !== 'Approved' && wo.status !== 'In Repair') {
      return res.status(400).json({
        error:
          'Work accomplishment can only be raised after the Work Order is approved and repairs are underway.',
      });
    }
    const { note } = (req.body || {}) as { note?: string };
    const cleanNote = String(note || '').trim().slice(0, 600);
    const ts = nowEat();
    announceWorkOrderCompletion(
      claim,
      wo,
      'Client',
      claim.form.insuredName || 'Client',
      ts,
      cleanNote
    );
    upsertClaimWorkOrder(claim, wo, true);
    mcmsStore.addAudit(
      claim.form.insuredName || 'client',
      'Client',
      claim.form.branchId,
      'CLIENT_DEALER_WORK_ACCOMPLISHMENT_REQUESTED',
      claim.referenceNumber,
      `Client raised work accomplishment request for dealer garage Work Order ${wo.id}${cleanNote ? ` (${cleanNote})` : ''}`
    );
    reconcileClaimStatusTimestamp(claim, ts);
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.json({
      claim: sanitizeClaimForClient(claim),
    });
  });

  app.post('/api/client/claim/satisfaction', async (req, res) => {
    const session = requireClientAuth(req, res);
    if (!session) return;
    const {
      overallSatisfaction,
      repairQualityRating,
      timelinessRating,
      serviceCommunicationRating,
      communicationRating,
      vehicleCleanAndComplete,
      satisfiedConfirmed,
      comments,
      unchangedDamagedParts,
      receiverName,
      signatureName,
      submissionDate,
      signedDate,
      submissionDateFormat,
    } = (req.body || {}) as {
      overallSatisfaction?: SatisfactionRating;
      repairQualityRating?: SatisfactionRating;
      timelinessRating?: SatisfactionRating;
      serviceCommunicationRating?: SatisfactionRating;
      communicationRating?: SatisfactionRating;
      vehicleCleanAndComplete?: boolean;
      satisfiedConfirmed?: boolean;
      comments?: string;
      unchangedDamagedParts?: string;
      receiverName?: string;
      signatureName?: string;
      submissionDate?: string;
      signedDate?: string;
      submissionDateFormat?: 'gc' | 'ec' | 'both';
    };

    const resolvedCommRating = serviceCommunicationRating || communicationRating;
    const allowedRatings: SatisfactionRating[] = [
      'Very Satisfied',
      'Satisfied',
      'Neutral',
      'Dissatisfied',
    ];
    if (
      !overallSatisfaction ||
      !allowedRatings.includes(overallSatisfaction) ||
      !repairQualityRating ||
      !allowedRatings.includes(repairQualityRating) ||
      !timelinessRating ||
      !allowedRatings.includes(timelinessRating) ||
      !resolvedCommRating ||
      !allowedRatings.includes(resolvedCommRating)
    ) {
      return res.status(400).json({
        error: 'Valid satisfaction ratings are required for all four categories.',
      });
    }

    const cleanSignatureName = String(signatureName || '').trim().slice(0, 140);
    if (!cleanSignatureName) {
      return res.status(400).json({
        error: 'Please enter your full name as your confirmation signature.',
      });
    }

    const claim = session.claim;
    const postRepairPassed =
      claim.postRepairAssessment?.overallResult === 'Accepted' ||
      claim.workOrder?.status === 'Final Inspection Passed' ||
      claim.workOrder?.status === 'Release Authorized' ||
      claim.workOrder?.status === 'Vehicle Released';
    const satisfactionFormSent = Boolean(claim.satisfactionFormSentAt);
    if (!claim.workOrder || (!postRepairPassed && !satisfactionFormSent)) {
      return res.status(400).json({
        error:
          'The Client Satisfaction Form must be sent by the Claim Adjuster (or Post-Repair Assessment passed) before submitting.',
      });
    }

    const timestamp = nowEat();
    const cleanComments = String(comments || '').trim().slice(0, 1200);
    const cleanUnchangedParts = String(unchangedDamagedParts || '')
      .trim()
      .slice(0, 1200);
    const cleanReceiverName = String(receiverName || cleanSignatureName)
      .trim()
      .slice(0, 140);
    const rawDate = String(submissionDate || signedDate || '').trim();
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const dateFmt = normalizeCalendarDateFormat(
      submissionDateFormat,
      mcmsStore.branding.satisfactionFormDateFormat || 'ec'
    );
    const isConfirmed = satisfiedConfirmed !== false;

    claim.clientSatisfactionForm = {
      submittedAt: timestamp,
      submissionDate: cleanDate,
      submissionDateFormat: dateFmt,
      clientName: String(claim.form.insuredName || cleanSignatureName)
        .trim()
        .slice(0, 140),
      ...(claim.form.insuredPhone ? { clientPhone: claim.form.insuredPhone } : {}),
      plateNumber: claim.form.plateNumber || '',
      claimFileNo: claim.claimNumber || claim.referenceNumber,
      garageName: claim.workOrder?.garageName || claim.jointDealerName || '',
      ...(claim.form.accidentDate ? { accidentDate: claim.form.accidentDate } : {}),
      ...(cleanUnchangedParts
        ? { unchangedDamagedParts: cleanUnchangedParts }
        : {}),
      ...(cleanReceiverName ? { receiverName: cleanReceiverName } : {}),
      overallSatisfaction,
      repairQualityRating,
      timelinessRating,
      serviceCommunicationRating: resolvedCommRating,
      vehicleCleanAndComplete: vehicleCleanAndComplete !== false,
      satisfiedConfirmed: isConfirmed,
      ...(cleanComments ? { comments: cleanComments } : {}),
      signatureName: cleanSignatureName,
      submittedVia: 'Client Portal',
    };
    claim.clientFeedbackStatus = isConfirmed
      ? 'Approved'
      : 'Reassessment Requested';
    claim.clientFeedbackNote = cleanComments
      ? `${overallSatisfaction} — ${cleanComments}`
      : `Client Satisfaction Form submitted (${overallSatisfaction}).`;
    claim.status =
      claim.workOrder.status === 'Vehicle Released'
        ? 'Released'
        : isConfirmed
        ? 'Pending Release'
        : 'In Progress';
    reconcileClaimStatusTimestamp(claim, timestamp);

    claim.notifications.unshift({
      id: `notif-${Date.now()}`,
      channel: 'In-App',
      eventTitle: 'Client Satisfaction Form Submitted',
      message: `${cleanSignatureName} submitted the Post-Repair Satisfaction Form (${overallSatisfaction}). Ready for Claim Adjuster Release Request preparation and Claim Manager approval.`,
      timestamp,
      status: 'Delivered',
      recipientRole: 'Client',
      recipientRoles: ['Client', 'Claim Adjuster'],
    });

    mcmsStore.addAudit(
      cleanSignatureName,
      'Client (Key Auth)',
      claim.form.branchId,
      'CLIENT_SATISFACTION_FORM_SUBMITTED',
      claim.referenceNumber,
      `Overall: ${overallSatisfaction} | Quality: ${repairQualityRating} | Clean & Complete: ${
        vehicleCleanAndComplete !== false ? 'Yes' : 'No'
      }`
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.json({
      claim: sanitizeClaimForClient(claim),
    });
  });

  // Auth & first-time installation routes
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    res.json({
      bootstrapRequired: mcmsStore.isBootstrapRequired(),
      installed: mcmsStore.installed,
      installedAt: mcmsStore.installedAt || null,
      primaryBranchId: mcmsStore.primaryBranchId,
      envOverrideActive: Boolean(mcmsStore.getEnvAdminPasscode()),
      postgresConnected: mcmsStore.isPostgresActive(),
      postgresConfigured: isPostgresConfigured(),
      postgresInitError: mcmsStore.getPostgresInitError(),
    });
  });

  app.post('/api/auth/retry-env-postgres', async (_req, res) => {
    if (!mcmsStore.isBootstrapRequired()) {
      return res.status(403).json({
        error: 'System installation is already complete.',
      });
    }
    if (mcmsStore.isPostgresActive()) {
      return res.json({
        ok: true,
        postgresConnected: true,
        restoredExisting: mcmsStore.installed || mcmsStore.hasAdminAccount(),
        branding: mcmsStore.branding,
        branches: mcmsStore.branches,
      });
    }
    try {
      const outcome = await mcmsStore.retryEnvPostgresInit();
      if (!outcome.connected) {
        return res.status(400).json({
          error: outcome.error || 'Unable to connect to configured local PostgreSQL database.',
        });
      }
      return res.json({
        ok: true,
        postgresConnected: true,
        restoredExisting: outcome.restoredExisting,
        branding: mcmsStore.branding,
        branches: mcmsStore.branches,
      });
    } catch (err) {
      return res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to retry local PostgreSQL environment connection.',
      });
    }
  });

  app.post('/api/auth/test-postgres', async (req, res) => {
    if (!mcmsStore.isBootstrapRequired()) {
      return res.status(403).json({
        error: 'System installation is already complete.',
      });
    }
    if (mcmsStore.isPostgresActive()) {
      return res.status(400).json({
        error: 'PostgreSQL database is already connected.',
      });
    }
    try {
      const result = await testPostgresConnection(
        (req.body || {}) as PostgresConnectionInput
      );
      return res.json(result);
    } catch (err) {
      return res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to connect to PostgreSQL server.',
      });
    }
  });

  app.post('/api/auth/connect-existing-postgres', async (req, res) => {
    if (!mcmsStore.isBootstrapRequired()) {
      return res.status(403).json({
        error: 'System installation is already complete.',
      });
    }
    if (mcmsStore.isPostgresActive()) {
      return res.status(400).json({
        error: 'PostgreSQL database is already connected.',
      });
    }
    try {
      const result = await mcmsStore.connectPostgresForInstall(
        (req.body || {}) as PostgresConnectionInput
      );
      if (!result.restoredExisting) {
        return res.status(400).json({
          error:
            'PostgreSQL connected, but no existing MCMS installation was found. Complete the Super Admin setup form to initialize this database.',
        });
      }
      return res.json({
        ok: true,
        restoredExisting: true,
        branding: mcmsStore.branding,
        branches: mcmsStore.branches,
        postgresConnected: mcmsStore.isPostgresActive(),
      });
    } catch (err) {
      return res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to connect to existing PostgreSQL database.',
      });
    }
  });

  app.post('/api/auth/bootstrap-admin', async (req, res) => {
    if (!mcmsStore.isBootstrapRequired()) {
      return res.status(403).json({
        error: 'System installation is already complete. System Admin can only be created during first installation.',
      });
    }
    try {
      const {
        companyName,
        companyNameAmharic,
        idPrefix,
        username,
        fullName,
        employeeId,
        email,
        branchId,
        password,
        postgres,
        seedDemoData,
        policeReportLogoDataUrl,
        policeReportLogoLayout,
        policeReportHeaderAmharic,
        policeReportTitleAmharic,
        policeReportSubjectAmharic,
        policeReportDefaultDepartment,
        policeReportDefaultCity,
        policeReportHeaderSubtitle,
        policeReportAttachmentNote,
        policeReportFormTitleAmharic,
        includePoliceInvestigationForm,
        policeReportAttachmentSource,
        policeReportAttachmentFile,
        requirePoliceReportBeforeAssessment,
      } = req.body as {
        companyName?: string;
        companyNameAmharic?: string;
        idPrefix?: string;
        username?: string;
        fullName?: string;
        employeeId?: string;
        email?: string;
        branchId?: string;
        password?: string;
        postgres?: PostgresConnectionInput;
        seedDemoData?: boolean;
        policeReportLogoDataUrl?: string;
        policeReportLogoLayout?: 'standard' | 'banner';
        policeReportHeaderAmharic?: string;
        policeReportTitleAmharic?: string;
        policeReportSubjectAmharic?: string;
        policeReportDefaultDepartment?: string;
        policeReportDefaultCity?: string;
        policeReportHeaderSubtitle?: string;
        policeReportAttachmentNote?: string;
        policeReportFormTitleAmharic?: string;
        includePoliceInvestigationForm?: boolean;
        policeReportAttachmentSource?: 'builtin_form' | 'uploaded_file';
        policeReportAttachmentFile?: {
          name: string;
          size: number;
          mimeType: string;
          dataUrl: string;
        } | null;
        requirePoliceReportBeforeAssessment?: boolean;
      };
      if (companyName !== undefined && typeof companyName !== 'string') {
        return res.status(400).json({ error: 'Company name must be a string.' });
      }
      if (companyNameAmharic !== undefined && typeof companyNameAmharic !== 'string') {
        return res.status(400).json({ error: 'Company Amharic name must be a string.' });
      }
      if (idPrefix !== undefined && typeof idPrefix !== 'string') {
        return res.status(400).json({ error: 'ID prefix must be a string.' });
      }
      if (seedDemoData !== undefined && typeof seedDemoData !== 'boolean') {
        return res.status(400).json({ error: 'seedDemoData must be a boolean.' });
      }
      if (postgres !== undefined && (typeof postgres !== 'object' || postgres === null)) {
        return res.status(400).json({ error: 'Invalid PostgreSQL connection configuration.' });
      }
      const outcome = await mcmsStore.connectAndBootstrapAdmin(
        {
          companyName,
          companyNameAmharic,
          idPrefix,
          username: username || '',
          fullName: fullName || '',
          employeeId,
          email,
          branchId,
          password: password || '',
          policeReportLogoDataUrl,
          policeReportLogoLayout,
          policeReportHeaderAmharic,
          policeReportTitleAmharic,
          policeReportSubjectAmharic,
          policeReportDefaultDepartment,
          policeReportDefaultCity,
          policeReportHeaderSubtitle,
          policeReportAttachmentNote,
          policeReportFormTitleAmharic,
          includePoliceInvestigationForm,
          policeReportAttachmentSource,
          policeReportAttachmentFile,
          requirePoliceReportBeforeAssessment,
        },
        postgres,
        Boolean(seedDemoData)
      );

      if (outcome.restoredExisting) {
        return res.status(409).json({
          restoredExisting: true,
          branding: mcmsStore.branding,
          branches: mcmsStore.branches,
          postgresConnected: mcmsStore.isPostgresActive(),
          error:
            'Connected to an existing PostgreSQL database that already has an active Super Admin. Please sign in with your existing administrator credentials.',
        });
      }

      const { token, expiresAt } = signToken(outcome.admin.id);
      return res.status(201).json({
        token,
        expiresAt,
        user: mcmsStore.toPublicUser(outcome.admin),
        branding: mcmsStore.branding,
        branches: mcmsStore.branches,
        installed: mcmsStore.installed,
        installedAt: mcmsStore.installedAt,
        postgresConnected: mcmsStore.isPostgresActive(),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to complete System Admin installation.',
      });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const { portalType, username, password } = req.body as {
      portalType?: 'staff' | 'garage';
      username?: string;
      password?: string;
    };
    if (portalType !== 'staff' && portalType !== 'garage') {
      return res.status(400).json({ error: 'Invalid portal type.' });
    }
    const result = mcmsStore.authenticate(portalType, username || '', password || '');
    if (!(await flushPersistence(res))) return;
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    const { token, expiresAt } = signToken(result.user.id);
    return res.json({
      token,
      expiresAt,
      user: mcmsStore.toPublicUser(result.user),
    });
  });

  app.post('/api/auth/register-garage', (_req, res) => {
    const orgName = mcmsStore.branding.organizationName || 'MCS';
    return res.status(403).json({
      error: `Garage registration is restricted exclusively to ${orgName} System Administration. Contact System Administration to register an authorized garage.`,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    return res.json({ user: mcmsStore.toPublicUser(session.user) });
  });

  app.post('/api/auth/change-password', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    try {
      mcmsStore.changeOwnPassword(
        session.user,
        currentPassword || '',
        newPassword || ''
      );
      if (!(await flushPersistence(res))) return;
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to change password.',
      });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    mcmsStore.revokedTokens.add(session.token);
    mcmsStore.addAudit(
      session.user.username,
      session.user.roles.join(', '),
      session.user.branchId || 'external',
      'LOGOUT',
      session.user.username,
      'User signed out cleanly.'
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;
    return res.json({ ok: true });
  });

  // Authenticated Staff & Garage portal routes
  app.get('/api/portal/claims', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only access tasks under the System Administrator menu.',
      });
    }
    const claims = mcmsStore.getClaimsForUser(session.user);
    return res.json({
      claims,
      permissions: {
        acceptSealedBids: mcmsStore.canAcceptSealedBids(session.user),
        isTechnicalRestricted: mcmsStore.isTechnicalTeamRestrictedUser(session.user),
        visibilityMode: mcmsStore.getStaffClaimVisibilityMode(session.user),
      },
    });
  });

  app.get('/api/portal/reports/daily', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Daily operational reports are available to internal staff accounts only.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only access tasks under the System Administrator menu.',
      });
    }
    const rawPeriod =
      req.query.period === 'daily' ||
      req.query.period === 'weekly' ||
      req.query.period === 'monthly' ||
      req.query.period === 'quarterly' ||
      req.query.period === 'yearly' ||
      req.query.period === 'custom'
        ? req.query.period
        : 'daily';
    const rawDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    const rawFromDate =
      typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
    const rawToDate =
      typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
    const rawDrivable =
      req.query.drivable === 'drivable' || req.query.drivable === 'non_drivable'
        ? req.query.drivable
        : 'all';
    const rawBranchId =
      typeof req.query.branchId === 'string' ? req.query.branchId : 'All';
    const rawSearch =
      typeof req.query.search === 'string' ? req.query.search : '';

    const report = mcmsStore.getDailyReportForUser(session.user, {
      period: rawPeriod,
      date: rawDate,
      fromDate: rawFromDate,
      toDate: rawToDate,
      drivable: rawDrivable,
      branchId: rawBranchId,
      search: rawSearch,
    });
    return res.json(report);
  });

  app.get('/api/portal/garages', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only access tasks under the System Administrator menu.',
      });
    }
    return res.json({ garages: mcmsStore.getGaragesForPortal(session.user) });
  });

  app.get('/api/portal/surveyors', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({ error: 'Only internal staff may view surveyor rosters.' });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only access tasks under the System Administrator menu.',
      });
    }
    return res.json({ surveyors: mcmsStore.getSurveyorsForPortal(session.user) });
  });

  app.get('/api/portal/staff', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({ error: 'Only internal staff may view the staff directory.' });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only access tasks under the System Administrator menu.',
      });
    }
    return res.json({ staff: mcmsStore.getStaffForBidCommittee(session.user) });
  });

  // Staff workflow actions with RBAC & Separation of Duties enforcement
  app.post('/api/portal/claims/:ref/action', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    const { user } = session;

    if (user.portalType !== 'staff') {
      return res.status(403).json({ error: 'Only internal staff may execute claim workflow transitions.' });
    }
    if (mcmsStore.isAdminUser(user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only perform tasks under the System Administrator menu.',
      });
    }

    const claim = mcmsStore.claims.find((c) => c.referenceNumber === req.params.ref);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const isBidCommitteeMember = Boolean(
      claim.bidCommittee?.members.some((m) => m.userId === user.id)
    );
    const isAssignedInvestigatorAccess = Boolean(
      claim.assignedInvestigatorId && claim.assignedInvestigatorId === user.id
    );
    const isInvestigatorBranchManagerAccess = Boolean(
      claim.assignedInvestigatorBranchId &&
        mcmsStore.hasBranchScopeAccess(user, claim.assignedInvestigatorBranchId) &&
        hasEffectiveRole(
          user.roles,
          'Branch Supervisor',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director'
        )
    );

    if (
      !mcmsStore.hasBranchScopeAccess(user, claim.form.branchId) &&
      !isBidCommitteeMember &&
      !isAssignedInvestigatorAccess &&
      !isInvestigatorBranchManagerAccess
    ) {
      return res.status(403).json({ error: 'Access denied: claim belongs to another branch (BR-020).' });
    }

    const lifecycleGate = mcmsStore.canStaffUserAccessClaimLifecycle(user, claim);

    if (
      mcmsStore.isScopedSurveyorOnly(user) &&
      !isBidCommitteeMember &&
      !isAssignedInvestigatorAccess &&
      !isInvestigatorBranchManagerAccess
    ) {
      const primaryParty =
        claim.assessmentRequests?.[0]?.partyType ||
        claim.assessmentPartyType ||
        'Insured';
      const isInsuredOnlyScope =
        lifecycleGate.mode === 'recovery_center_technical_insured';
      const assignedPrimary =
        claim.assignedSurveyorId === user.id &&
        (!isInsuredOnlyScope || primaryParty === 'Insured');
      const assignedRequest = (claim.assessmentRequests || []).some(
        (ar) =>
          ar.assignedSurveyorId === user.id &&
          (!isInsuredOnlyScope || ar.partyType === 'Insured')
      );
      if (!assignedPrimary && !assignedRequest) {
        return res.status(403).json({
          error: isInsuredOnlyScope
            ? 'Access denied: Recovery Center Surveyors can only view and act on assigned insured vehicle assessments.'
            : 'Access denied: Surveyors can only view and act on tasks assigned to them.',
        });
      }
    }

    if (!lifecycleGate.allowed) {
      return res.status(403).json({
        error:
          lifecycleGate.reason ||
          'Access denied: You do not currently have visibility into this claim.',
      });
    }

    const { action, payload } = req.body as {
      action: string;
      payload?: Record<string, unknown>;
    };

    const isRecoveryCenterRestrictedActionUser =
      !isAssignedInvestigatorAccess &&
      (lifecycleGate.mode === 'recovery_center_technical_insured' ||
        mcmsStore.isRecoveryCenterRestrictedUser(user));

    if (isRecoveryCenterRestrictedActionUser) {
      if (action.startsWith('tp_')) {
        return res.status(403).json({
          error:
            'Access denied: Recovery Center staff do not have access to third-party vehicle assessment requests.',
        });
      }
      const requestedAssessmentId = String(
        payload?.assessmentRequestId || payload?.requestId || ''
      ).trim();
      if (requestedAssessmentId) {
        const targetReq = (claim.assessmentRequests || []).find(
          (ar) => ar.id === requestedAssessmentId
        );
        if (targetReq && targetReq.partyType !== 'Insured') {
          return res.status(403).json({
            error:
              'Access denied: Recovery Center staff can only access or act on assessment requests for insured vehicles.',
          });
        }
      }
      const requestedWorkOrderId = String(payload?.workOrderId || '').trim();
      if (requestedWorkOrderId) {
        const targetWo = (claim.workOrders || []).find(
          (wo) => wo.id === requestedWorkOrderId
        );
        const linkedReq = targetWo?.assessmentRequestId
          ? (claim.assessmentRequests || []).find(
              (ar) => ar.id === targetWo.assessmentRequestId
            )
          : undefined;
        if (
          targetWo &&
          (targetWo.assessmentPartyType === 'Third Party' ||
            (linkedReq && linkedReq.partyType !== 'Insured'))
        ) {
          return res.status(403).json({
            error:
              'Access denied: Recovery Center staff can only access work orders for insured vehicles.',
          });
        }
      }
      if (
        action === 'request_assessment' &&
        String(payload?.partyType || '').trim() === 'Third Party'
      ) {
        return res.status(403).json({
          error:
            'Access denied: Recovery Center staff cannot initiate assessment requests for third-party vehicles.',
        });
      }
      const assessmentScopedActions = new Set([
        'approve_assessment',
        'return_assessment_request',
        'update_assessment_request_prelim',
        'modify_assessment_request',
        'request_assessment_type_change',
        'approve_assessment_type_change',
        'assign_supervisor',
        'assign_surveyor',
        'acknowledge_assessment_notification',
        'submit_preliminary_report',
        'verify_preliminary_report',
        'approve_preliminary_report',
        'reject_preliminary_report',
        'submit_survey_report',
        'surveyor_bid_review',
        'prepare_work_order',
        'approve_work_order',
        'set_post_bid_outcome',
        'submit_post_repair_assessment',
        'select_joint_invoice_garage',
        'submit_joint_invoice',
        'verify_joint_invoice',
        'approve_joint_invoice',
        'send_assessment_report_to_client',
      ]);
      const primaryParty =
        claim.assessmentRequests?.[0]?.partyType ||
        claim.assessmentPartyType ||
        'Insured';
      if (
        !requestedAssessmentId &&
        !requestedWorkOrderId &&
        assessmentScopedActions.has(action) &&
        primaryParty === 'Third Party'
      ) {
        return res.status(403).json({
          error:
            'Access denied: Select an insured vehicle assessment request to perform this action.',
        });
      }
    }

    const hasRole = (...allowed: StaffRole[]) =>
      hasEffectiveRole(user.roles, ...allowed);

    const timestamp = nowEat();
    const isExecutive = isExecutiveDirectorRole(user.roles);
    const isPoliceVerifiedAndAttached =
      claim.policeRequestStatus === 'Received & Verified' &&
      Boolean(claim.receivedPoliceReportFile);
    const isDrivableOffRoadClaim =
      claim.form.drivableStatus === 'drivable' &&
      claim.accidentRoadContext === 'off_road';
    const isReq1PoliceOrOffRoadReady = isDrivableOffRoadClaim
      ? claim.investigationReport?.approvalStatus === 'Approved'
      : isPoliceVerifiedAndAttached;
    const hasClientLicenseEvidence = (claim.form.evidenceFiles || []).some(
      (f) => f.category === 'Driver License' && Boolean(f.previewUrl)
    );
    const isDrivingLicenseAccepted =
      claim.drivingLicenseStatus === 'Accepted' &&
      (Boolean(claim.drivingLicenseFile) || hasClientLicenseEvidence);
    const isPolicyVerified = claim.policyVerificationStatus === 'Verified';
    const isAssessmentReportConfirmed =
      ((Boolean(claim.surveyorReportSummary) ||
        isPreliminaryReportApproved(claim.preliminaryReport)) &&
        claim.clientFeedbackStatus !== 'Reassessment Requested') ||
      claim.clientFeedbackStatus === 'Approved';
    const isJointClaim =
      (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';

    switch (action) {
      case 'assign_claim_number': {
        if (!hasRole('Claim Adjuster') && !isExecutive) {
          return res.status(403).json({
            error: 'Only Claim Adjuster can assign or update the official Claim No.',
          });
        }
        if (
          claim.claimNumber &&
          ((isAssessmentReportConfirmed && isReq1PoliceOrOffRoadReady) ||
            (isReq1PoliceOrOffRoadReady && isPolicyVerified)) &&
          !isExecutive
        ) {
          return res.status(403).json({
            error:
              'After verification and confirmation, Claim No. edits can only be done by Director or Vice Director.',
          });
        }
        const rawClaimNo = String(payload?.claimNumber || '').trim().toUpperCase();
        if (!/^[A-Z0-9/_.-]{3,50}$/.test(rawClaimNo)) {
          return res.status(400).json({
            error:
              'Official Claim No. must be 3–50 characters using letters, numbers, -, /, ., or _.',
          });
        }
        const duplicate = mcmsStore.claims.find(
          (c) =>
            c.referenceNumber !== claim.referenceNumber &&
            c.claimNumber?.toUpperCase() === rawClaimNo
        );
        if (duplicate) {
          return res.status(409).json({
            error: `Claim No. ${rawClaimNo} is already assigned to ${duplicate.referenceNumber}.`,
          });
        }
        claim.claimNumber = rawClaimNo;
        claim.claimNumberAssignedBy = user.fullName;
        claim.claimNumberAssignedAt = timestamp;
        claim.assignedAdjuster = `${user.fullName} (${user.username})`;
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Official Claim No. Assigned',
          message: `Claim No. ${rawClaimNo} registered by ${user.fullName}. Underwriter policy verification is now active.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'update_insured_name': {
        if (
          (!hasRole('Claim Adjuster') && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Director, or Vice Director can update the insured English and Amharic names.',
          });
        }
        const rawEnglish =
          typeof payload?.insuredNameEnglish === 'string'
            ? payload.insuredNameEnglish.trim().slice(0, 160)
            : '';
        const rawAmharic =
          typeof payload?.insuredNameAmharic === 'string'
            ? payload.insuredNameAmharic.trim().slice(0, 160)
            : '';
        if (!rawEnglish && !rawAmharic) {
          return res.status(400).json({
            error: 'Enter at least one insured name (English or Amharic).',
          });
        }
        claim.form.insuredNameEnglish = rawEnglish;
        claim.form.insuredNameAmharic = rawAmharic;
        claim.form.insuredName = rawEnglish || rawAmharic;
        const displayBilingual =
          rawEnglish && rawAmharic && rawEnglish !== rawAmharic
            ? `${rawEnglish} / ${rawAmharic}`
            : claim.form.insuredName;
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Insured Name Updated (English / Amharic)',
          message: `Insured full name updated to "${displayBilingual}" by ${user.fullName}.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'save_underwriting_details': {
        if (
          (!hasRole('Underwriter', 'Underwriting Manager') && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error: 'Only Underwriter or Underwriting Manager can complete and save underwriting verification details.',
          });
        }
        if (isPolicyVerified && !isExecutive) {
          return res.status(403).json({
            error:
              'After Claim Verification approval, underwriting and verification edits can only be done by Director or Vice Director.',
          });
        }
        if (!claim.claimNumber) {
          return res.status(400).json({
            error:
              'Claim registration required: Claim Adjuster must assign an official Claim No. before Underwriter verification becomes active.',
          });
        }
        const policyNo = String(payload?.policyNo || claim.form.policyNo || '')
          .replace(/\s+/g, ' ')
          .trim()
          .toUpperCase();
        const periodOfInsuranceFrom = String(
          payload?.periodOfInsuranceFrom || ''
        ).trim();
        const periodOfInsuranceTo = String(
          payload?.periodOfInsuranceTo || ''
        ).trim();
        const chassisNo = String(payload?.chassisNo || '')
          .replace(/\s+/g, ' ')
          .trim()
          .toUpperCase();
        const engineNo = String(payload?.engineNo || '')
          .replace(/\s+/g, ' ')
          .trim()
          .toUpperCase();
        const sumInsuredETB = Number(payload?.sumInsuredETB);
        const excessETB = Number(payload?.excessETB);
        const viatprBodilyInjury = Number(payload?.viatprBodilyInjury ?? 250000);
        const viatprPropertyDamage = Number(payload?.viatprPropertyDamage ?? 100000);
        const viatprDeath = Number(payload?.viatprDeath ?? 250000);
        const viatprEmergencyMedical = Number(payload?.viatprEmergencyMedical ?? 15000);
        const standardDeathOrBodilyInjury = Number(
          payload?.standardDeathOrBodilyInjury ?? 0
        );
        const standardPerEvent = Number(payload?.standardPerEvent ?? 0);
        const standardPropertyDamagePerEvent = Number(
          payload?.standardPropertyDamagePerEvent ?? 0
        );
        const previousClaimRaw = String(payload?.previousClaim ?? '')
          .trim()
          .slice(0, 300);
        const remarkRaw = String(payload?.remark ?? '').trim().slice(0, 500);
        const verifyPolicy = payload?.verifyPolicy === true;
        if (verifyPolicy && !hasRole('Underwriting Manager') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Underwriting Manager, Director, or Vice Director can approve Claim Verification.',
          });
        }

        const nonNegativeNumbers: Array<[string, number]> = [
          ['VIATPR Bodily injury per person (Birr)', viatprBodilyInjury],
          ['VIATPR Property Damage (Birr)', viatprPropertyDamage],
          ['VIATPR Death (Birr)', viatprDeath],
          ['VIATPR Emergency Medical Expense (Birr)', viatprEmergencyMedical],
          ['Standard Death / bodily injury Per person (Birr)', standardDeathOrBodilyInjury],
          ['Standard Per event (Birr)', standardPerEvent],
          ['Standard Property Damage per Event (Birr)', standardPropertyDamagePerEvent],
          ['C. Own Damage Excess (Birr)', excessETB],
        ];

        if (!/^[A-Z0-9/_ .-]{3,60}$/.test(policyNo)) {
          return res.status(400).json({
            error:
              'Policy No. is required (3–60 characters using letters, numbers, spaces, -, /, ., or _).',
          });
        }
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(periodOfInsuranceFrom) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(periodOfInsuranceTo)
        ) {
          return res.status(400).json({
            error:
              'Period of Insurance (From and To dates in YYYY-MM-DD format) is required.',
          });
        }
        if (periodOfInsuranceTo < periodOfInsuranceFrom) {
          return res.status(400).json({
            error:
              'Period of Insurance end date cannot be earlier than the start date.',
          });
        }
        if (!/^[A-Z0-9/_ .-]{3,60}$/.test(chassisNo)) {
          return res.status(400).json({
            error:
              'Chassis No. is required (3–60 characters using letters, numbers, spaces, -, /, ., or _).',
          });
        }
        if (!/^[A-Z0-9/_ .-]{3,60}$/.test(engineNo)) {
          return res.status(400).json({
            error:
              'Engine No. is required (3–60 characters using letters, numbers, spaces, -, /, ., or _).',
          });
        }
        if (!Number.isFinite(sumInsuredETB) || sumInsuredETB <= 0) {
          return res.status(400).json({
            error: 'Sum Insured (ETB) must be a valid amount greater than 0.',
          });
        }
        for (const [label, num] of nonNegativeNumbers) {
          if (!Number.isFinite(num) || num < 0) {
            return res.status(400).json({
              error: `${label} must be a valid non-negative amount.`,
            });
          }
        }

        const thirdPartyLimitETB =
          payload?.thirdPartyLimitETB !== undefined &&
          Number.isFinite(Number(payload.thirdPartyLimitETB)) &&
          Number(payload.thirdPartyLimitETB) >= 0
            ? Number(payload.thirdPartyLimitETB)
            : viatprBodilyInjury +
              viatprPropertyDamage +
              viatprDeath +
              viatprEmergencyMedical +
              standardPerEvent +
              standardPropertyDamagePerEvent;

        claim.form.policyNo = policyNo;
        claim.underwritingDetails = {
          policyNo,
          periodOfInsuranceFrom,
          periodOfInsuranceTo,
          chassisNo,
          engineNo,
          sumInsuredETB,
          thirdPartyLimitETB,
          thirdPartyLimits: {
            viatpr: {
              bodilyInjuryPerPersonBirr: viatprBodilyInjury,
              propertyDamageBirr: viatprPropertyDamage,
              deathBirr: viatprDeath,
              emergencyMedicalExpenseBirr: viatprEmergencyMedical,
            },
            standard: {
              deathOrBodilyInjuryPerPersonBirr: standardDeathOrBodilyInjury,
              perEventBirr: standardPerEvent,
              propertyDamagePerEventBirr: standardPropertyDamagePerEvent,
            },
          },
          excessETB,
          ...(previousClaimRaw ? { previousClaim: previousClaimRaw } : {}),
          ...(remarkRaw ? { remark: remarkRaw } : {}),
          updatedBy: `${user.fullName} (${user.roles[0]})`,
          updatedAt: timestamp,
        };
        claim.underwritingPreparedByUserId = user.id;
        claim.underwritingPreparedByName = user.fullName;
        claim.underwritingPreparedAt = timestamp;
        delete claim.policyVerificationRejectionNote;
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        if (verifyPolicy) {
          const approverRole = resolveMatchedRoleLabel(
            user.roles,
            ['Underwriting Manager', 'Director', 'Vice Director'],
            user.roles[0] || 'Underwriting Manager'
          );
          claim.policyVerificationStatus = 'Verified';
          claim.policyVerifiedBy = `${user.fullName} (${approverRole})`;
          claim.policyVerifiedByUserId = user.id;
          claim.policyVerifiedAt = timestamp;
          claim.status = 'In Progress';
          const assessmentReadyNow =
            isReq1PoliceOrOffRoadReady && isDrivingLicenseAccepted;
          claim.notifications.unshift({
            id: `notif-${Date.now()}-verify`,
            channel: 'In-App',
            eventTitle: 'Claim Verification Approved',
            message: `Policy ${policyNo} (${periodOfInsuranceFrom} to ${periodOfInsuranceTo}) underwriting details saved & approved by ${user.fullName} (${approverRole}).${
              assessmentReadyNow
                ? ' All requirements met — Claim Adjuster notified to submit Damage Assessment Request.'
                : isDrivableOffRoadClaim
                ? ' Ensure the Investigator Report (used as Police Report for Off-Road) and Driving Licence are completed to enable Assessment Request.'
                : ' Ensure Police Report and Driving Licence are attached & accepted to enable Assessment Request.'
            }`,
            timestamp,
            status: 'Delivered',
          });
        } else if (isPolicyVerified && isExecutive) {
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Underwriting Details Updated (Executive)',
            message: `Confirmed underwriting details for Policy ${policyNo} updated by ${user.fullName} (${user.roles.join(', ')}).`,
            timestamp,
            status: 'Delivered',
          });
        } else {
          claim.policyVerificationStatus = 'Pending Manager Approval';
          delete claim.policyVerifiedBy;
          delete claim.policyVerifiedByUserId;
          delete claim.policyVerifiedAt;
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Underwriting Verification Saved — Pending Manager Approval',
            message: `Policy ${policyNo} (${periodOfInsuranceFrom} to ${periodOfInsuranceTo}), Chassis ${chassisNo}, Engine ${engineNo}, Sum Insured ${sumInsuredETB.toLocaleString()} Birr completed & saved by ${user.fullName}. Underwriting Manager notified to review and approve Claim Verification.`,
            timestamp,
            status: 'Delivered',
          });
        }
        break;
      }

      case 'verify_policy': {
        if (
          (!hasRole('Underwriting Manager') && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Underwriting Manager, Director, or Vice Director can review and approve Claim Verification.',
          });
        }
        if (isPolicyVerified && !isExecutive) {
          return res.status(403).json({
            error:
              'After Claim Verification approval, verification edits can only be done by Director or Vice Director.',
          });
        }
        if (!claim.claimNumber) {
          return res.status(400).json({
            error:
              'Claim registration required: Claim Adjuster must assign an official Claim No. before Claim Verification becomes active.',
          });
        }
        const status = payload?.status === 'Rejected' ? 'Rejected' : 'Verified';
        if (status === 'Verified' && !claim.underwritingDetails) {
          return res.status(400).json({
            error:
              'Underwriter must complete and save underwriting verification details before Underwriting Manager approval.',
          });
        }
        const matchedApproverRole = resolveMatchedRoleLabel(
          user.roles,
          ['Underwriting Manager', 'Director', 'Vice Director'],
          user.roles[0] || 'Underwriting Manager'
        );
        const rejectionNote = String(payload?.note || payload?.reason || '')
          .trim()
          .slice(0, 400);
        claim.policyVerificationStatus = status;
        claim.policyVerifiedBy = `${user.fullName} (${matchedApproverRole})`;
        claim.policyVerifiedByUserId = user.id;
        claim.policyVerifiedAt = timestamp;
        if (status === 'Rejected') {
          if (rejectionNote) {
            claim.policyVerificationRejectionNote = rejectionNote;
          } else {
            delete claim.policyVerificationRejectionNote;
          }
          claim.status = 'Pending Approval';
        } else {
          delete claim.policyVerificationRejectionNote;
          claim.status = 'In Progress';
        }
        const allThreeReady =
          status === 'Verified' &&
          isReq1PoliceOrOffRoadReady &&
          isDrivingLicenseAccepted;
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            status === 'Verified'
              ? 'Claim Verification Approved'
              : 'Claim Verification Returned / Rejected',
          message:
            status === 'Verified'
              ? `Policy ${claim.form.policyNo} Claim Verification reviewed and approved by ${user.fullName} (${matchedApproverRole}).${
                  allThreeReady
                    ? ' All assessment requirements satisfied — Claim Adjuster notified to submit Damage Assessment Request.'
                    : isDrivableOffRoadClaim
                    ? ' Next: ensure the Investigator Report (used as Police Report for Off-Road) and Driving Licence are completed to enable Assessment Request.'
                    : ' Next: ensure Police Report and Driving Licence are attached & accepted to enable Assessment Request.'
                }`
              : `Policy ${claim.form.policyNo} verification marked ${status} by ${user.fullName} (${matchedApproverRole})${
                  rejectionNote ? `: ${rejectionNote}` : '.'
                }`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Staff',
        });
        if (status === 'Verified') {
          claim.notifications.unshift({
            id: `notif-${Date.now()}-client-verified`,
            channel: 'In-App',
            eventTitle: 'Verified',
            message: `Your Claim ${claim.claimNumber || claim.referenceNumber} (Policy ${claim.form.policyNo}, plate ${claim.form.plateNumber}) has been verified.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          });
        }
        break;
      }

      case 'request_police_report': {
        const policeAllowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Underwriter',
          'Claim Manager',
          'Underwriting Manager',
          'Secretary',
          'Recovery Collector',
          'Director',
          'Vice Director',
        ];
        if (!canEditPoliceReportFill(user) && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Operational user group staff can edit and issue Traffic Police Report header and fill details.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Traffic Police Report actions can proceed.',
          });
        }
        if (isPoliceVerifiedAndAttached && !isExecutive) {
          return res.status(403).json({
            error:
              'After Traffic Police Report attachment and verification, edits can only be done by Director or Vice Director.',
          });
        }
        const requesterBranch =
          mcmsStore.branches.find(
            (b) => b.id === (user.branchId || claim.form.branchId)
          ) || mcmsStore.branches.find((b) => b.id === claim.form.branchId);
        const requestedByBranchId =
          requesterBranch?.id || user.branchId || claim.form.branchId;
        const requestedByBranchName =
          requesterBranch?.name || claim.branchName || '';
        const requestedByBranchAmharicName =
          requesterBranch?.amharicName || requestedByBranchName;
        const organizationAmharicName = String(
          payload?.organizationAmharicName ??
            mcmsStore.branding.policeReportHeaderAmharic ??
            ''
        )
          .trim()
          .slice(0, 160);
        const branchAmharicName = (
          String(payload?.branchAmharicName ?? '').trim().slice(0, 160) ||
          requestedByBranchAmharicName
        );
        const referenceNo = String(
          payload?.referenceNo ?? (claim.claimNumber || claim.referenceNumber)
        )
          .trim()
          .slice(0, 80);
        const requestDate = String(
          payload?.requestDate || new Date().toISOString().slice(0, 10)
        )
          .trim()
          .slice(0, 40);
        const defaultDept =
          mcmsStore.branding.policeReportDefaultDepartment || 'ቦሌ ክ/ከተማ ፖሊስ መምሪያ';
        const defaultCity =
          mcmsStore.branding.policeReportDefaultCity || 'አዲስ አበባ';
        const policeDepartment = String(
          payload?.policeDepartment ?? claim.form.policeStation ?? defaultDept
        )
          .trim()
          .slice(0, 160);
        const cityLocation =
          String(payload?.cityLocation ?? defaultCity)
            .trim()
            .slice(0, 100) || defaultCity;
        const plateNumber = String(
          payload?.plateNumber ?? claim.form.plateNumber ?? ''
        )
          .trim()
          .slice(0, 40);
        const accidentDate = String(
          payload?.accidentDate ?? claim.form.accidentDate ?? ''
        )
          .trim()
          .slice(0, 40);
        const requestDateFormat = normalizeCalendarDateFormat(
          payload?.requestDateFormat,
          claim.policeReportRequest?.requestDateFormat ||
            mcmsStore.branding.policeReportRequestDateFormat ||
            'both'
        );
        const accidentDateFormat = normalizeCalendarDateFormat(
          payload?.accidentDateFormat,
          claim.policeReportRequest?.accidentDateFormat ||
            mcmsStore.branding.policeReportAccidentDateFormat ||
            'both'
        );
        const notes = String(payload?.notes ?? '').trim().slice(0, 400);

        if (!referenceNo) {
          return res.status(400).json({
            error: 'Letter reference / claim number is required.',
          });
        }
        if (!requestDate) {
          return res.status(400).json({
            error: 'Request date is required.',
          });
        }
        if (!policeDepartment) {
          return res.status(400).json({
            error: 'Police department / station name is required.',
          });
        }
        if (!plateNumber) {
          return res.status(400).json({
            error: 'Vehicle plate number is required.',
          });
        }
        if (!accidentDate) {
          return res.status(400).json({
            error: 'Accident date is required.',
          });
        }

        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          policeAllowedRoles,
          user.roles[0] || 'Operational Staff'
        );

        claim.policeReportRequest = {
          ...(organizationAmharicName ? { organizationAmharicName } : {}),
          ...(branchAmharicName ? { branchAmharicName } : {}),
          referenceNo,
          requestDate,
          requestDateFormat,
          policeDepartment,
          cityLocation,
          plateNumber,
          accidentDate,
          accidentDateFormat,
          ...(notes ? { notes } : {}),
          requestedByUserId: user.id,
          requestedByName: user.fullName,
          ...(user.fullNameAmharic
            ? { requestedByNameAmharic: user.fullNameAmharic }
            : {}),
          requestedByRole: matchedRole,
          ...(user.titleAmharic ? { requestedByTitleAmharic: user.titleAmharic } : {}),
          ...(requestedByBranchId ? { requestedByBranchId } : {}),
          ...(requestedByBranchName ? { requestedByBranchName } : {}),
          ...(requestedByBranchAmharicName
            ? { requestedByBranchAmharicName }
            : {}),
          requestedAt: timestamp,
          ...(claim.policeReportRequest?.verifiedByName
            ? {
                verifiedByName: claim.policeReportRequest.verifiedByName,
                verifiedAt: claim.policeReportRequest.verifiedAt,
              }
            : {}),
        };
        if (claim.policeRequestStatus !== 'Received & Verified') {
          claim.policeRequestStatus = 'Submitted';
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Traffic Police Report Requested',
          message: `Traffic police report request letter (${referenceNo}) issued to ${policeDepartment} (${cityLocation}) for plate ${plateNumber} by ${user.fullName} (${matchedRole}).`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'receive_police_report':
      case 'verify_police_report': {
        const policeAllowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if ((!hasRole(...policeAllowedRoles) && !isExecutive) || isAuditorRole(user.roles)) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Underwriting Manager, Director, or Vice Director can directly attach and accept a Traffic Police Report. Underwriters should attach and submit for acceptance.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Traffic Police Report actions can proceed.',
          });
        }
        if (isPoliceVerifiedAndAttached && !isExecutive) {
          return res.status(403).json({
            error:
              'After Traffic Police Report attachment and verification, edits or replacements can only be done by Director or Vice Director.',
          });
        }
        const fileRaw = payload?.reportFile as
          | { name?: unknown; size?: unknown; mimeType?: unknown; dataUrl?: unknown }
          | undefined;
        const fileName = String(fileRaw?.name || '').trim().slice(0, 180);
        const fileSize = Number(fileRaw?.size || 0);
        const fileDataUrl = String(fileRaw?.dataUrl || '').trim();
        const allowedPrefixes = [
          'data:application/pdf;base64,',
          'data:image/png;base64,',
          'data:image/jpeg;base64,',
          'data:image/webp;base64,',
        ];
        const matchedPrefix = allowedPrefixes.find((prefix) =>
          fileDataUrl.startsWith(prefix)
        );
        if (!fileName || !matchedPrefix) {
          return res.status(400).json({
            error:
              'Attach the received Traffic Police Report file (PDF, PNG, JPG, or WEBP) before confirming receipt.',
          });
        }
        const base64Body = fileDataUrl.slice(matchedPrefix.length);
        if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
          return res.status(400).json({
            error: 'Attached Traffic Police Report contains invalid file encoding.',
          });
        }
        if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 5 * 1024 * 1024) {
          return res.status(400).json({
            error: 'Attached Traffic Police Report file must be 5 MB or smaller.',
          });
        }
        const receivedDate = String(
          payload?.receivedDate || new Date().toISOString().slice(0, 10)
        )
          .trim()
          .slice(0, 40);
        if (!receivedDate) {
          return res.status(400).json({
            error: 'Police report received date is required.',
          });
        }
        const policeReportNo = String(payload?.policeReportNo || '')
          .trim()
          .slice(0, 80);
        const accountableParty = normalizePoliceReportAccountableParty(
          payload?.accountableParty
        );
        if (!accountableParty) {
          return res.status(400).json({
            error:
              'Please select who is accountable on the Traffic Police Report (Insured or Third Party).',
          });
        }
        const remarks = String(payload?.remarks || '').trim().slice(0, 400);
        const tpDamageCheck = sanitizePoliceReportThirdPartyDamageDetails(
          payload?.thirdPartyDamageDetails,
          accountableParty
        );
        if (!tpDamageCheck.ok) {
          return res.status(400).json({ error: tpDamageCheck.error });
        }
        const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          policeAllowedRoles,
          'Staff'
        );

        claim.receivedPoliceReportFile = {
          name: fileName,
          size: fileSize,
          mimeType,
          dataUrl: fileDataUrl,
          receivedDate,
          ...(policeReportNo ? { policeReportNo } : {}),
          accountableParty,
          ...(tpDamageCheck.value
            ? { thirdPartyDamageDetails: tpDamageCheck.value }
            : {}),
          ...(remarks ? { remarks } : {}),
          uploadedByUserId: user.id,
          uploadedByName: user.fullName,
          uploadedByRole: matchedRole,
          uploadedAt: timestamp,
        };
        claim.policeRequestStatus = 'Received & Verified';
        if (claim.policeReportRequest) {
          claim.policeReportRequest = {
            ...claim.policeReportRequest,
            verifiedByName: user.fullName,
            verifiedAt: timestamp,
          };
        }
        if (
          claim.pendingPoliceReport &&
          claim.pendingPoliceReport.status === 'Pending Acceptance'
        ) {
          claim.pendingPoliceReport = {
            ...claim.pendingPoliceReport,
            status: 'Accepted',
            reviewedByUserId: user.id,
            reviewedByName: user.fullName,
            reviewedByRole: matchedRole,
            reviewedAt: timestamp,
          };
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const assessmentReady =
          Boolean(claim.underwritingDetails) &&
          claim.policyVerificationStatus === 'Verified' &&
          isDrivingLicenseAccepted &&
          (claim.assessmentRequestStatus === 'None' ||
            claim.assessmentRequestStatus === 'Returned');
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-police`,
            channel: 'In-App',
            eventTitle: 'Police Report Submitted',
            message: `Traffic Police Report${policeReportNo ? ` (${policeReportNo})` : ''} has been submitted for Claim ${claim.claimNumber || claim.referenceNumber} (plate ${claim.form.plateNumber}).`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Traffic Police Report Attached & Accepted',
            message: `Traffic police report (${fileName}${policeReportNo ? `, Ref ${policeReportNo}` : ''}, Accountable: ${accountableParty}) received on ${receivedDate} and attached by ${user.fullName} (${matchedRole}).${
              assessmentReady ? ' All requirements satisfied — Damage Assessment Request is now active and ready.' : ''
            }`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'submit_police_report_from_role': {
        if (isAuditorRole(user.roles)) {
          return res.status(403).json({
            error: 'Auditor accounts have read-only access.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Traffic Police Report actions can proceed.',
          });
        }
        if (isPoliceVerifiedAndAttached && !isExecutive) {
          return res.status(403).json({
            error:
              'After Traffic Police Report attachment and verification, edits can only be done by Director or Vice Director.',
          });
        }
        const fileRaw = payload?.reportFile as
          | { name?: unknown; size?: unknown; mimeType?: unknown; dataUrl?: unknown }
          | undefined;
        const fileName = String(fileRaw?.name || '').trim().slice(0, 180);
        const fileSize = Number(fileRaw?.size || 0);
        const fileDataUrl = String(fileRaw?.dataUrl || '').trim();
        const allowedPrefixes = [
          'data:application/pdf;base64,',
          'data:image/png;base64,',
          'data:image/jpeg;base64,',
          'data:image/webp;base64,',
        ];
        const matchedPrefix = allowedPrefixes.find((prefix) =>
          fileDataUrl.startsWith(prefix)
        );
        if (!fileName || !matchedPrefix) {
          return res.status(400).json({
            error:
              'Attach a Traffic Police Report file (PDF, PNG, JPG, or WEBP) before forwarding to the Claim Adjuster.',
          });
        }
        const base64Body = fileDataUrl.slice(matchedPrefix.length);
        if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
          return res.status(400).json({
            error: 'Submitted Traffic Police Report contains invalid file encoding.',
          });
        }
        if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 5 * 1024 * 1024) {
          return res.status(400).json({
            error: 'Submitted Traffic Police Report file must be 5 MB or smaller.',
          });
        }
        const receivedDate = String(
          payload?.receivedDate || new Date().toISOString().slice(0, 10)
        )
          .trim()
          .slice(0, 40);
        if (!receivedDate) {
          return res.status(400).json({
            error: 'Police report received date is required.',
          });
        }
        const policeReportNo = String(payload?.policeReportNo || '')
          .trim()
          .slice(0, 80);
        const accountableParty = normalizePoliceReportAccountableParty(
          payload?.accountableParty
        );
        if (!accountableParty) {
          return res.status(400).json({
            error:
              'Please select who is accountable on the Traffic Police Report (Insured or Third Party).',
          });
        }
        const remarks = String(payload?.remarks || '').trim().slice(0, 400);
        const tpSubmitCheck = sanitizePoliceReportThirdPartyDamageDetails(
          payload?.thirdPartyDamageDetails,
          accountableParty
        );
        if (!tpSubmitCheck.ok) {
          return res.status(400).json({ error: tpSubmitCheck.error });
        }
        const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
        const userBranch = user.branchId
          ? mcmsStore.branches.find((b) => b.id === user.branchId)
          : undefined;
        const submitterRole = user.roles.join(', ') || 'Staff';

        claim.pendingPoliceReport = {
          id: `prsub-${Date.now()}`,
          file: {
            name: fileName,
            size: fileSize,
            mimeType,
            dataUrl: fileDataUrl,
          },
          receivedDate,
          ...(policeReportNo ? { policeReportNo } : {}),
          accountableParty,
          ...(tpSubmitCheck.value
            ? { thirdPartyDamageDetails: tpSubmitCheck.value }
            : {}),
          ...(remarks ? { remarks } : {}),
          submittedByUserId: user.id,
          submittedByName: user.fullName,
          submittedByRole: submitterRole,
          ...(userBranch ? { submittedByBranchId: userBranch.id, submittedByBranchName: userBranch.name } : {}),
          submittedAt: timestamp,
          status: 'Pending Acceptance',
        };
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-police-sub`,
            channel: 'In-App',
            eventTitle: 'Police Report Submitted',
            message: `Traffic Police Report${policeReportNo ? ` (${policeReportNo})` : ''} has been submitted for verification on Claim ${claim.claimNumber || claim.referenceNumber} (plate ${claim.form.plateNumber}).`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Traffic Police Report Attached & Submitted',
            message: `${user.fullName} (${submitterRole}${userBranch ? ` · ${userBranch.name}` : ''}) attached and submitted Traffic Police Report (${fileName}, Accountable: ${accountableParty}) for Underwriting Manager / Claim Adjuster acceptance.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'accept_role_police_report': {
        const acceptRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if ((!hasRole(...acceptRoles) && !isExecutive) || isAuditorRole(user.roles)) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Underwriting Manager, Director, or Vice Director can accept a role-forwarded Police Report.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Traffic Police Report actions can proceed.',
          });
        }
        if (isPoliceVerifiedAndAttached && !isExecutive) {
          return res.status(403).json({
            error:
              'After Traffic Police Report attachment and verification, edits or replacements can only be done by Director or Vice Director.',
          });
        }
        const pending = claim.pendingPoliceReport;
        if (!pending || pending.status !== 'Pending Acceptance') {
          return res.status(400).json({
            error: 'There is no pending role-submitted Traffic Police Report on this claim.',
          });
        }
        const receivedDate = String(
          payload?.receivedDate || pending.receivedDate || new Date().toISOString().slice(0, 10)
        )
          .trim()
          .slice(0, 40);
        const policeReportNo = String(
          payload?.policeReportNo ?? pending.policeReportNo ?? ''
        )
          .trim()
          .slice(0, 80);
        const accountableParty =
          normalizePoliceReportAccountableParty(payload?.accountableParty) ??
          normalizePoliceReportAccountableParty(pending.accountableParty);
        if (!accountableParty) {
          return res.status(400).json({
            error:
              'Please select who is accountable on the Traffic Police Report (Insured or Third Party) before accepting.',
          });
        }
        const acceptNote = String(payload?.remarks || '').trim();
        const tpAcceptCheck = sanitizePoliceReportThirdPartyDamageDetails(
          payload?.thirdPartyDamageDetails ?? pending.thirdPartyDamageDetails,
          accountableParty
        );
        if (!tpAcceptCheck.ok) {
          return res.status(400).json({ error: tpAcceptCheck.error });
        }
        const combinedRemarks = [
          acceptNote || null,
          pending.remarks || null,
          `Accepted from ${pending.submittedByName} (${pending.submittedByRole}${pending.submittedByBranchName ? ` · ${pending.submittedByBranchName}` : ''})`,
        ]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 400);
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          acceptRoles,
          'Claim Adjuster'
        );

        claim.receivedPoliceReportFile = {
          name: pending.file.name,
          size: pending.file.size,
          mimeType: pending.file.mimeType,
          dataUrl: pending.file.dataUrl,
          receivedDate,
          ...(policeReportNo ? { policeReportNo } : {}),
          accountableParty,
          ...(tpAcceptCheck.value
            ? { thirdPartyDamageDetails: tpAcceptCheck.value }
            : {}),
          ...(combinedRemarks ? { remarks: combinedRemarks } : {}),
          uploadedByUserId: user.id,
          uploadedByName: user.fullName,
          uploadedByRole: matchedRole,
          uploadedAt: timestamp,
        };
        claim.policeRequestStatus = 'Received & Verified';
        if (claim.policeReportRequest) {
          claim.policeReportRequest = {
            ...claim.policeReportRequest,
            verifiedByName: user.fullName,
            verifiedAt: timestamp,
          };
        }
        claim.pendingPoliceReport = {
          ...pending,
          accountableParty,
          ...(tpAcceptCheck.value
            ? { thirdPartyDamageDetails: tpAcceptCheck.value }
            : {}),
          status: 'Accepted',
          reviewedByUserId: user.id,
          reviewedByName: user.fullName,
          reviewedByRole: matchedRole,
          reviewedAt: timestamp,
        };
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const assessmentReady =
          Boolean(claim.underwritingDetails) &&
          claim.policyVerificationStatus === 'Verified' &&
          isDrivingLicenseAccepted &&
          (claim.assessmentRequestStatus === 'None' ||
            claim.assessmentRequestStatus === 'Returned');
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-police-acc`,
            channel: 'In-App',
            eventTitle: 'Police Report Submitted',
            message: `Traffic Police Report${policeReportNo ? ` (${policeReportNo})` : ''} has been submitted and accepted for Claim ${claim.claimNumber || claim.referenceNumber} (plate ${claim.form.plateNumber}).`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Submitted Police Report Accepted & Attached',
            message: `Traffic police report (${pending.file.name}, Accountable: ${accountableParty}) submitted by ${pending.submittedByName} (${pending.submittedByRole}) accepted by ${user.fullName} (${matchedRole}).${
              assessmentReady ? ' All requirements satisfied — Damage Assessment Request is now active and ready.' : ''
            }`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'decline_role_police_report': {
        const declineRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if ((!hasRole(...declineRoles) && !isExecutive) || isAuditorRole(user.roles)) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Underwriting Manager, Director, or Vice Director can decline a role-forwarded Police Report.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Traffic Police Report actions can proceed.',
          });
        }
        if (isPoliceVerifiedAndAttached && !isExecutive) {
          return res.status(403).json({
            error:
              'After Traffic Police Report attachment and verification, edits can only be done by Director or Vice Director.',
          });
        }
        const pending = claim.pendingPoliceReport;
        if (!pending || pending.status !== 'Pending Acceptance') {
          return res.status(400).json({
            error: 'There is no pending role-submitted Traffic Police Report on this claim.',
          });
        }
        const reason = String(payload?.reason || '').trim().slice(0, 400);
        if (!reason) {
          return res.status(400).json({
            error: 'Please provide a reason when declining a role-submitted Police Report.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          declineRoles,
          'Claim Adjuster'
        );
        claim.pendingPoliceReport = {
          ...pending,
          status: 'Declined',
          reviewedByUserId: user.id,
          reviewedByName: user.fullName,
          reviewedByRole: matchedRole,
          reviewedAt: timestamp,
          declineReason: reason,
        };
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Role-Submitted Police Report Declined',
          message: `Police report (${pending.file.name}) from ${pending.submittedByName} (${pending.submittedByRole}) declined by ${user.fullName}: ${reason}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'submit_driving_license': {
        if (isAuditorRole(user.roles)) {
          return res.status(403).json({
            error: 'Auditor accounts have read-only access.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Driving Licence actions can proceed.',
          });
        }
        if (isDrivingLicenseAccepted && !isExecutive) {
          return res.status(403).json({
            error:
              'After Driving Licence acceptance, edits or replacements can only be done by Director or Vice Director.',
          });
        }
        const acceptImmediately = payload?.acceptImmediately === true;
        const licenseAcceptRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          acceptImmediately &&
          !hasRole(...licenseAcceptRoles) &&
          !isExecutive
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Underwriting Manager, Director, or Vice Director can accept a Driving Licence.',
          });
        }

        const fileRaw = payload?.licenseFile as
          | { name?: unknown; size?: unknown; mimeType?: unknown; dataUrl?: unknown }
          | undefined;
        const fileName = String(fileRaw?.name || '').trim().slice(0, 180);
        const fileSize = Number(fileRaw?.size || 0);
        const fileDataUrl = String(fileRaw?.dataUrl || '').trim();
        const allowedPrefixes = [
          'data:application/pdf;base64,',
          'data:image/png;base64,',
          'data:image/jpeg;base64,',
          'data:image/webp;base64,',
        ];
        const matchedPrefix = allowedPrefixes.find((prefix) =>
          fileDataUrl.startsWith(prefix)
        );
        if (!fileName || !matchedPrefix) {
          return res.status(400).json({
            error:
              'Attach a valid Driving Licence file (PDF, PNG, JPG, or WEBP) before submitting.',
          });
        }
        const base64Body = fileDataUrl.slice(matchedPrefix.length);
        if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
          return res.status(400).json({
            error: 'Attached Driving Licence contains invalid file encoding.',
          });
        }
        if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 5 * 1024 * 1024) {
          return res.status(400).json({
            error: 'Attached Driving Licence file must be 5 MB or smaller.',
          });
        }
        const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
        const licenseNo = String(payload?.licenseNo ?? claim.form.licenseNo ?? '')
          .trim()
          .slice(0, 80);
        const licenseGrade = String(payload?.licenseGrade ?? claim.form.licenseGrade ?? '')
          .trim()
          .slice(0, 80);
        const licenseExpiryDate = String(
          payload?.licenseExpiryDate ?? claim.form.licenseExpiryDate ?? ''
        )
          .trim()
          .slice(0, 40);
        const remarks = String(payload?.remarks || '').trim().slice(0, 400);
        if (licenseNo) claim.form.licenseNo = licenseNo;
        if (licenseGrade) claim.form.licenseGrade = licenseGrade;
        if (licenseExpiryDate) claim.form.licenseExpiryDate = licenseExpiryDate;

        const submitterRole = user.roles.join(', ') || 'Staff';
        claim.drivingLicenseFile = {
          name: fileName,
          size: fileSize,
          mimeType,
          dataUrl: fileDataUrl,
          ...(licenseNo ? { licenseNo } : {}),
          ...(licenseGrade ? { licenseGrade } : {}),
          ...(licenseExpiryDate ? { licenseExpiryDate } : {}),
          ...(remarks ? { remarks } : {}),
          submittedByUserId: user.id,
          submittedByName: user.fullName,
          submittedByRole: submitterRole,
          submittedAt: timestamp,
        };
        if (acceptImmediately) {
          const matchedRole = resolveMatchedRoleLabel(
            user.roles,
            licenseAcceptRoles,
            'Claim Adjuster'
          );
          claim.drivingLicenseStatus = 'Accepted';
          claim.drivingLicenseReviewedByUserId = user.id;
          claim.drivingLicenseReviewedByName = user.fullName;
          claim.drivingLicenseReviewedByRole = matchedRole;
          claim.drivingLicenseReviewedAt = timestamp;
          delete claim.drivingLicenseDeclineReason;
        } else {
          claim.drivingLicenseStatus = 'Pending Acceptance';
          delete claim.drivingLicenseReviewedByUserId;
          delete claim.drivingLicenseReviewedByName;
          delete claim.drivingLicenseReviewedByRole;
          delete claim.drivingLicenseReviewedAt;
          delete claim.drivingLicenseDeclineReason;
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const assessmentReady =
          acceptImmediately &&
          Boolean(claim.underwritingDetails) &&
          claim.policyVerificationStatus === 'Verified' &&
          isReq1PoliceOrOffRoadReady &&
          (claim.assessmentRequestStatus === 'None' ||
            claim.assessmentRequestStatus === 'Returned');
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: acceptImmediately
            ? 'Driving Licence Attached & Accepted'
            : 'Driving Licence Submitted for Acceptance',
          message: acceptImmediately
            ? `Driving Licence (${fileName}${licenseNo ? `, No. ${licenseNo}` : ''}) attached and accepted by ${user.fullName}.${
                assessmentReady
                  ? ' All requirements satisfied — Damage Assessment Request is now active and ready.'
                  : ''
              }`
            : `Driving Licence (${fileName}${licenseNo ? `, No. ${licenseNo}` : ''}) submitted by ${user.fullName} (${submitterRole}) for acceptance.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'accept_driving_license': {
        const licenseAcceptRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          (!hasRole(...licenseAcceptRoles) && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Underwriting Manager, Director, or Vice Director can accept a Driving Licence.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Driving Licence actions can proceed.',
          });
        }
        if (isDrivingLicenseAccepted && !isExecutive) {
          return res.status(403).json({
            error:
              'After Driving Licence acceptance, edits or replacements can only be done by Director or Vice Director.',
          });
        }
        if (!claim.drivingLicenseFile) {
          const clientLicenseFile = (claim.form.evidenceFiles || []).find(
            (f) => f.category === 'Driver License' && Boolean(f.previewUrl)
          );
          if (clientLicenseFile && clientLicenseFile.previewUrl) {
            claim.drivingLicenseFile = {
              name: clientLicenseFile.name,
              size: clientLicenseFile.size,
              mimeType: clientLicenseFile.type || 'image/jpeg',
              dataUrl: clientLicenseFile.previewUrl,
              ...(claim.form.licenseNo ? { licenseNo: claim.form.licenseNo } : {}),
              ...(claim.form.licenseGrade
                ? { licenseGrade: claim.form.licenseGrade }
                : {}),
              ...(claim.form.licenseExpiryDate
                ? { licenseExpiryDate: claim.form.licenseExpiryDate }
                : {}),
              submittedByUserId: 'client-portal',
              submittedByName: claim.form.driverName || claim.form.insuredName,
              submittedByRole: 'Client Portal',
              submittedAt: claim.submittedAt,
            };
          }
        }
        if (!claim.drivingLicenseFile) {
          return res.status(400).json({
            error: 'No Driving Licence document has been submitted on this claim yet.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          licenseAcceptRoles,
          'Claim Adjuster'
        );
        claim.drivingLicenseStatus = 'Accepted';
        claim.drivingLicenseReviewedByUserId = user.id;
        claim.drivingLicenseReviewedByName = user.fullName;
        claim.drivingLicenseReviewedByRole = matchedRole;
        claim.drivingLicenseReviewedAt = timestamp;
        delete claim.drivingLicenseDeclineReason;
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const assessmentReady =
          Boolean(claim.underwritingDetails) &&
          claim.policyVerificationStatus === 'Verified' &&
          isReq1PoliceOrOffRoadReady &&
          (claim.assessmentRequestStatus === 'None' ||
            claim.assessmentRequestStatus === 'Returned');
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Driving Licence Accepted',
          message: `Driving Licence (${claim.drivingLicenseFile.name}) accepted by ${user.fullName} (${matchedRole}).${
            assessmentReady
              ? ' All requirements satisfied — Damage Assessment Request is now active and ready.'
              : ''
          }`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'decline_driving_license': {
        const licenseDeclineRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          (!hasRole(...licenseDeclineRoles) && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Underwriting Manager, Director, or Vice Director can decline a Driving Licence.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before Driving Licence actions can proceed.',
          });
        }
        if (isDrivingLicenseAccepted && !isExecutive) {
          return res.status(403).json({
            error:
              'After Driving Licence acceptance, edits can only be done by Director or Vice Director.',
          });
        }
        const reason = String(payload?.reason || '').trim().slice(0, 400);
        if (!reason) {
          return res.status(400).json({
            error: 'Please provide a reason when declining a Driving Licence submission.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          licenseDeclineRoles,
          'Claim Adjuster'
        );
        claim.drivingLicenseStatus = 'Declined';
        claim.drivingLicenseReviewedByUserId = user.id;
        claim.drivingLicenseReviewedByName = user.fullName;
        claim.drivingLicenseReviewedByRole = matchedRole;
        claim.drivingLicenseReviewedAt = timestamp;
        claim.drivingLicenseDeclineReason = reason;
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Driving Licence Declined',
          message: `Driving Licence submission declined by ${user.fullName} (${matchedRole}): ${reason}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'assign_towing': {
        if (claim.form.drivableStatus === 'drivable') {
          return res.status(400).json({
            error: 'Towing requests and dispatch are not available for drivable vehicles.',
          });
        }
        if (!canEditTowingRecoverySection(user)) {
          return res.status(403).json({
            error: 'Only a Tower Supervisor may assign or dispatch towing.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before a Towing Request can be issued or assigned.',
          });
        }
        if (!claim.towingRequest) {
          return res.status(400).json({
            error:
              'A Towing Request must be saved by a Claim Adjuster and approved by a Claim Manager before towing can be assigned.',
          });
        }
        if (!isTowingRequestApproved(claim.towingRequest)) {
          return res.status(400).json({
            error:
              'Towing Request must be approved by a Claim Manager before a Tower Supervisor can assign towing.',
          });
        }
        const provider = String(payload?.provider || '').trim().slice(0, 160);
        if (!provider) {
          return res.status(400).json({
            error: 'Towing provider name is required.',
          });
        }
        const assignedCranePlate =
          String(
            payload?.assignedCranePlateNo ||
              payload?.cranePlateNo ||
              claim.towingRequest.assignedCranePlateNo ||
              ''
          )
            .trim()
            .slice(0, 60);
        const towerDriverName =
          String(
            payload?.driverName ||
              payload?.towerDriverName ||
              claim.towingRequest.driverName ||
              ''
          )
            .trim()
            .slice(0, 140);
        const towerDriverPhone =
          String(
            payload?.driverPhone ||
              payload?.towerDriverPhone ||
              claim.towingRequest.driverPhone ||
              ''
          )
            .trim()
            .slice(0, 60);
        claim.towingProvider = provider;
        claim.towingRequest = {
          ...claim.towingRequest,
          towingProvider: provider,
          ...(assignedCranePlate ? { assignedCranePlateNo: assignedCranePlate } : {}),
          ...(towerDriverName ? { driverName: towerDriverName } : {}),
          ...(towerDriverPhone ? { driverPhone: towerDriverPhone } : {}),
          ...(!claim.towingRequest.craneOwnershipDetail
            ? { craneOwnershipDetail: provider }
            : {}),
        };
        claim.status = 'In Progress';
        const craneList = getEffectiveAssignedCranes(claim.towingRequest);
        const craneSummaries = craneList
          .filter((c) => c.plateNumber || c.driverName || c.driverPhone)
          .map((c) =>
            [
              c.plateNumber ? `Plate No: ${c.plateNumber}` : null,
              c.driverName ? `Tower Driver: ${c.driverName}` : null,
              c.driverPhone ? `Phone: ${c.driverPhone}` : null,
            ]
              .filter(Boolean)
              .join(', ')
          );
        const clientTowerSummary =
          craneSummaries.length > 0
            ? craneSummaries.join(' | ')
            : [
                assignedCranePlate ? `Plate No: ${assignedCranePlate}` : null,
                towerDriverName ? `Tower Driver: ${towerDriverName}` : null,
                towerDriverPhone ? `Phone: ${towerDriverPhone}` : null,
                `Provider: ${provider}`,
              ]
                .filter(Boolean)
                .join(', ');
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-tower`,
            channel: 'In-App',
            eventTitle: 'Tower Assigned',
            message: `Tower assigned for Claim ${claim.claimNumber || claim.referenceNumber} (vehicle plate ${claim.form.plateNumber}): ${clientTowerSummary}.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Towing Provider Assigned',
            message: `${claim.towingProvider} assigned and dispatched by ${user.fullName} (Tower Supervisor). Handover Officer notified to record vehicle handover receipt.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'record_handover': {
        if (!hasRole('Handover Officer') && !isExecutive) {
          return res.status(403).json({ error: 'Requires Handover Officer role.' });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before recording a vehicle handover receipt.',
          });
        }
        const hasTowingAssignment = Boolean(
          claim.towingProvider || hasAssignedTowingCrane(claim.towingRequest)
        );
        if (!hasTowingAssignment) {
          return res.status(400).json({
            error: 'Dispatch Towing must be completed before recording a vehicle handover receipt.',
          });
        }
        const readOpt = (val: unknown, max = 160): string =>
          typeof val === 'string' ? val.trim().slice(0, max) : '';
        const existingHandover = claim.handoverDetails;
        const mileage =
          readOpt(payload?.mileage, 80) || existingHandover?.mileage || '';
        const keysCount =
          readOpt(payload?.keysCount, 80) || existingHandover?.keysCount || '';
        const storageLocation =
          readOpt(payload?.storageLocation, 160) ||
          existingHandover?.storageLocation ||
          mcmsStore.branding.handoverFormDefaultYardLocation ||
          claim.form.towingDestination ||
          'Central Recovery Yard';
        if (!mileage || !keysCount || !storageLocation) {
          return res.status(400).json({
            error:
              'Storage yard location, odometer mileage, and ignition key count are required to record a vehicle handover receipt.',
          });
        }
        const receivedDate =
          readOpt(payload?.receivedDate, 40) ||
          existingHandover?.receivedDate ||
          new Date().toISOString().slice(0, 10);
        const receivedDateFormat = normalizeCalendarDateFormat(
          payload?.receivedDateFormat ??
            existingHandover?.receivedDateFormat ??
            mcmsStore.branding.handoverFormDateFormat,
          'ec'
        );
        const rawChecklist =
          payload?.checklist && typeof payload.checklist === 'object'
            ? (payload.checklist as Record<string, unknown>)
            : undefined;
        const rawCustomChecklist = rawChecklist?.customItems;
        const customItems = Array.isArray(rawCustomChecklist)
          ? rawCustomChecklist
              .slice(0, 30)
              .map((entry, idx) => {
                if (!entry || typeof entry !== 'object') return null;
                const rec = entry as Record<string, unknown>;
                const label =
                  typeof rec.label === 'string'
                    ? rec.label.trim().slice(0, 120)
                    : '';
                if (!label) return null;
                const id =
                  typeof rec.id === 'string' && rec.id.trim()
                    ? rec.id.trim().slice(0, 64)
                    : `custom-${Date.now()}-${idx + 1}`;
                return {
                  id,
                  label,
                  checked: Boolean(rec.checked),
                };
              })
              .filter(
                (item): item is { id: string; label: string; checked: boolean } =>
                  Boolean(item)
              )
          : Array.isArray(existingHandover?.checklist?.customItems)
          ? existingHandover.checklist.customItems
          : [];
        const checklist: VehicleHandoverChecklist = {
          spareTire: rawChecklist
            ? Boolean(rawChecklist.spareTire)
            : Boolean(existingHandover?.checklist?.spareTire),
          jackAndTools: rawChecklist
            ? Boolean(rawChecklist.jackAndTools)
            : Boolean(existingHandover?.checklist?.jackAndTools),
          battery: rawChecklist
            ? Boolean(rawChecklist.battery)
            : Boolean(existingHandover?.checklist?.battery),
          radioAudio: rawChecklist
            ? Boolean(rawChecklist.radioAudio)
            : Boolean(existingHandover?.checklist?.radioAudio),
          sideMirrors: rawChecklist
            ? Boolean(rawChecklist.sideMirrors)
            : Boolean(existingHandover?.checklist?.sideMirrors),
          windshieldIntact: rawChecklist
            ? Boolean(rawChecklist.windshieldIntact)
            : Boolean(existingHandover?.checklist?.windshieldIntact),
          lightsIntact: rawChecklist
            ? Boolean(rawChecklist.lightsIntact)
            : Boolean(existingHandover?.checklist?.lightsIntact),
          registrationDocs: rawChecklist
            ? Boolean(rawChecklist.registrationDocs)
            : Boolean(existingHandover?.checklist?.registrationDocs),
          ...(customItems.length > 0 ? { customItems } : {}),
        };

        const handoverRoleLabel = resolveMatchedRoleLabel(
          user.roles,
          ['Handover Officer', 'Director', 'Vice Director'],
          'Handover Officer'
        );
        const attachmentValidation = sanitizeWorkflowAttachments(
          payload?.attachments,
          { id: user.id, fullName: user.fullName, role: handoverRoleLabel },
          timestamp,
          'Handover'
        );
        if (attachmentValidation.error) {
          return res.status(400).json({ error: attachmentValidation.error });
        }
        const finalAttachments =
          payload?.attachments !== undefined
            ? attachmentValidation.attachments || []
            : existingHandover?.attachments || [];

        const isUpdatingExisting = Boolean(existingHandover);
        claim.handoverDetails = {
          officerName: existingHandover?.officerName || user.fullName,
          officerUserId: existingHandover?.officerUserId || user.id,
          mileage,
          keysCount,
          storageLocation,
          receivedAt: existingHandover?.receivedAt || timestamp,
          receivedDate,
          receivedDateFormat,
          organizationAmharicName:
            readOpt(payload?.organizationAmharicName, 160) ||
            existingHandover?.organizationAmharicName ||
            mcmsStore.branding.handoverFormHeaderAmharic ||
            'የኢትዮጵያ መድን ድርጅት',
          districtAmharicName:
            readOpt(payload?.districtAmharicName, 160) ||
            existingHandover?.districtAmharicName ||
            mcmsStore.branding.handoverFormDistrictAmharic ||
            '',
          claimFileNo:
            readOpt(payload?.claimFileNo, 80) ||
            existingHandover?.claimFileNo ||
            claim.claimNumber ||
            claim.referenceNumber,
          plateNumber:
            readOpt(payload?.plateNumber, 60) ||
            existingHandover?.plateNumber ||
            claim.form.plateNumber,
          insuredName:
            readOpt(payload?.insuredName, 140) ||
            existingHandover?.insuredName ||
            claim.form.insuredName,
          vehicleType:
            readOpt(payload?.vehicleType, 140) ||
            existingHandover?.vehicleType ||
            [claim.form.vehicleMake, claim.form.vehicleYear].filter(Boolean).join(' '),
          deliveredByName:
            readOpt(payload?.deliveredByName, 140) ||
            existingHandover?.deliveredByName ||
            claim.towingRequest?.driverName ||
            '',
          deliveredByPhone:
            readOpt(payload?.deliveredByPhone, 60) ||
            existingHandover?.deliveredByPhone ||
            claim.towingRequest?.driverPhone ||
            '',
          towingProvider:
            readOpt(payload?.towingProvider, 140) ||
            existingHandover?.towingProvider ||
            claim.towingProvider ||
            '',
          fuelLevel:
            readOpt(payload?.fuelLevel, 60) || existingHandover?.fuelLevel || '',
          exteriorCondition:
            readOpt(payload?.exteriorCondition, 500) ||
            existingHandover?.exteriorCondition ||
            '',
          checklist,
          notes: readOpt(payload?.notes, 600) || existingHandover?.notes || '',
          attachments: finalAttachments,
          updatedAt: timestamp,
          updatedBy: user.fullName,
        };
        const attCountSuffix =
          finalAttachments.length > 0
            ? ` · ${finalAttachments.length} attachment${finalAttachments.length === 1 ? '' : 's'}`
            : '';
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-handover`,
            channel: 'In-App',
            eventTitle: 'Handover Finished (Vehicle Arrived at Recovery)',
            message: `Vehicle handover finished — your vehicle (plate ${claim.handoverDetails.plateNumber}) arrived at recovery center (${claim.handoverDetails.storageLocation}).`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: isUpdatingExisting
              ? 'Vehicle Handover Receipt Updated'
              : 'Vehicle Handover Receipt Recorded',
            message: `Handover Officer ${user.fullName} ${isUpdatingExisting ? 'updated' : 'recorded'} vehicle receipt at ${claim.handoverDetails.storageLocation} (${claim.handoverDetails.keysCount}, ${claim.handoverDetails.mileage}${attCountSuffix}).`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'save_ready_for_assessment': {
        if (!hasRole('Garage Supervisor') && !isExecutive) {
          return res.status(403).json({
            error: 'Requires Garage Supervisor (or Director / Vice Director) role.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before marking a vehicle Ready for Assessment.',
          });
        }
        if (claim.status === 'Closed' && !isExecutive) {
          return res.status(400).json({
            error: 'Closed claims cannot be updated.',
          });
        }
        const assignDate = String(payload?.assignDate || '').trim().slice(0, 40);
        if (!assignDate || !/^\d{4}-\d{2}-\d{2}$/.test(assignDate)) {
          return res.status(400).json({
            error: 'Valid Assign Date (YYYY-MM-DD) is required.',
          });
        }
        const assignDateFormat = normalizeCalendarDateFormat(
          payload?.assignDateFormat ?? claim.readyForAssessment?.assignDateFormat,
          'both'
        );
        const rawLocationType = String(payload?.locationType || '').trim();
        if (rawLocationType !== 'Inside Garage' && rawLocationType !== 'Other') {
          return res.status(400).json({
            error: 'Select a valid Location ("Inside Garage" or "Other").',
          });
        }
        const locationType: ReadyForAssessmentLocationType = rawLocationType;
        const locationDetail = String(payload?.locationDetail || '')
          .trim()
          .slice(0, 200);
        if (locationType === 'Other' && !locationDetail) {
          return res.status(400).json({
            error: 'Specify the location details when "Other" is selected.',
          });
        }
        const notes = String(payload?.notes || '').trim().slice(0, 500);
        const rawMechanicUserId = String(
          payload?.assignedMechanicUserId || ''
        )
          .trim()
          .slice(0, 100);
        const rawMechanicName = String(payload?.assignedMechanicName || '')
          .trim()
          .slice(0, 140);
        const rawMechanicPhone = String(payload?.assignedMechanicPhone || '')
          .trim()
          .slice(0, 40);

        let assignedMechanicUserId = '';
        let assignedMechanicName = rawMechanicName;
        let assignedMechanicPhone = rawMechanicPhone;
        if (rawMechanicUserId) {
          const mechanicUser = mcmsStore.users.find(
            (u) =>
              u.id === rawMechanicUserId &&
              u.portalType === 'staff' &&
              u.status === 'Active'
          );
          if (!mechanicUser) {
            return res.status(400).json({
              error: 'Selected Mechanic account was not found or is inactive.',
            });
          }
          assignedMechanicUserId = mechanicUser.id;
          assignedMechanicName = mechanicUser.fullName;
          if (!assignedMechanicPhone && mechanicUser.phone) {
            assignedMechanicPhone = mechanicUser.phone;
          }
        }

        const roleLabel = resolveMatchedRoleLabel(
          user.roles,
          ['Garage Supervisor', 'Director', 'Vice Director'],
          'Garage Supervisor'
        );
        const existingReady = claim.readyForAssessment;
        const isUpdating = Boolean(existingReady);
        const primaryAssignedSurveyorId =
          claim.assignedSurveyorId ||
          claim.assessmentRequests?.find((ar) => ar.assignedSurveyorId)
            ?.assignedSurveyorId ||
          '';
        const primaryAssignedSurveyorName =
          claim.assignedSurveyorName ||
          claim.assessmentRequests?.find((ar) => ar.assignedSurveyorName)
            ?.assignedSurveyorName ||
          '';
        const shouldNotifySurveyor = Boolean(
          assignedMechanicName ||
            primaryAssignedSurveyorId ||
            claim.assessmentRequestStatus === 'Approved'
        );
        claim.readyForAssessment = {
          assignDate,
          assignDateFormat,
          locationType,
          ...(locationDetail ? { locationDetail } : {}),
          ...(assignedMechanicUserId ? { assignedMechanicUserId } : {}),
          ...(assignedMechanicName ? { assignedMechanicName } : {}),
          ...(assignedMechanicPhone ? { assignedMechanicPhone } : {}),
          ...(shouldNotifySurveyor
            ? {
                surveyorNotifiedAt: timestamp,
                ...(primaryAssignedSurveyorId
                  ? { surveyorNotifiedId: primaryAssignedSurveyorId }
                  : {}),
                ...(primaryAssignedSurveyorName
                  ? { surveyorNotifiedName: primaryAssignedSurveyorName }
                  : {}),
              }
            : existingReady?.surveyorNotifiedAt
            ? {
                surveyorNotifiedAt: existingReady.surveyorNotifiedAt,
                ...(existingReady.surveyorNotifiedId
                  ? { surveyorNotifiedId: existingReady.surveyorNotifiedId }
                  : {}),
                ...(existingReady.surveyorNotifiedName
                  ? { surveyorNotifiedName: existingReady.surveyorNotifiedName }
                  : {}),
              }
            : {}),
          ...(notes ? { notes } : {}),
          preparedByUserId: existingReady?.preparedByUserId || user.id,
          preparedByName: existingReady?.preparedByName || user.fullName,
          preparedByRole: existingReady?.preparedByRole || roleLabel,
          preparedAt: existingReady?.preparedAt || timestamp,
          ...(isUpdating
            ? {
                updatedByUserId: user.id,
                updatedByName: user.fullName,
                updatedAt: timestamp,
              }
            : {}),
        };
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const locationSummary =
          locationType === 'Other'
            ? `Other: ${locationDetail}`
            : locationDetail
            ? `Inside Garage (${locationDetail})`
            : 'Inside Garage';
        const mechanicSummary = assignedMechanicName
          ? ` · Assigned Mechanic: ${assignedMechanicName}${
              assignedMechanicPhone ? ` (${assignedMechanicPhone})` : ''
            }`
          : '';
        if (shouldNotifySurveyor) {
          const surveyorIdsToAlert = new Set<string>();
          if (claim.assignedSurveyorId) {
            surveyorIdsToAlert.add(claim.assignedSurveyorId);
          }
          for (const ar of claim.assessmentRequests || []) {
            if (ar.assignedSurveyorId) {
              surveyorIdsToAlert.add(ar.assignedSurveyorId);
            }
          }
          if (
            surveyorIdsToAlert.size > 0 &&
            Array.isArray(claim.assessmentApprovalAcknowledgedByUserIds)
          ) {
            claim.assessmentApprovalAcknowledgedByUserIds =
              claim.assessmentApprovalAcknowledgedByUserIds.filter(
                (uid) => !surveyorIdsToAlert.has(uid)
              );
          }
          const surveyorRecipientLabel = primaryAssignedSurveyorName
            ? `assigned Surveyor ${primaryAssignedSurveyorName}`
            : 'Technical Surveyor team';
          claim.notifications.unshift({
            id: `notif-${Date.now()}-srv`,
            channel: 'In-App',
            eventTitle: assignedMechanicName
              ? 'Ready for Assessment · Surveyor Notified (Mechanic Assigned)'
              : 'Ready for Assessment · Surveyor Notified',
            message: `Notification sent to ${surveyorRecipientLabel}: Garage Supervisor ${user.fullName} marked vehicle Ready for Assessment on ${assignDate} · Location: ${locationSummary}${mechanicSummary}.`,
            timestamp,
            status: 'Delivered',
          });
        } else {
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: isUpdating
              ? 'Ready for Assessment Updated'
              : 'Vehicle Marked Ready for Assessment',
            message: `Garage Supervisor ${user.fullName} ${isUpdating ? 'updated' : 'marked'} vehicle ready for assessment on ${assignDate} · Location: ${locationSummary}${mechanicSummary}.`,
            timestamp,
            status: 'Delivered',
          });
        }
        break;
      }

      case 'set_accident_road_context': {
        if (!canEditPoliceReportFill(user) && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Operational user group staff can set the On-Road / Off-Road accident choice.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before setting the On-Road / Off-Road choice.',
          });
        }
        const rawCtx = String(payload?.roadContext || '').trim();
        if (rawCtx !== 'on_road' && rawCtx !== 'off_road') {
          return res.status(400).json({
            error: 'Select either On Road or Off Road.',
          });
        }
        claim.accidentRoadContext = rawCtx;
        claim.accidentRoadContextUpdatedByName = user.fullName;
        claim.accidentRoadContextUpdatedAt = timestamp;
        claim.notifications.unshift({
          id: `notif-${Date.now()}-road-ctx`,
          channel: 'In-App',
          eventTitle:
            rawCtx === 'off_road'
              ? 'Incident Marked Off-Road — Assign Investigator'
              : 'Incident Marked On-Road — Police Report Required',
          message:
            rawCtx === 'off_road'
              ? `${user.fullName} marked ${claim.claimNumber || claim.referenceNumber} as Off-Road. Assign an investigator to complete the Investigation Report.`
              : `${user.fullName} marked ${claim.claimNumber || claim.referenceNumber} as On-Road. Prepare the Police Report Requisition and attach the Traffic Police Report.`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Claim Adjuster',
          recipientRoles: ['Claim Adjuster', 'Staff'],
        });
        mcmsStore.addAudit(
          user.username,
          user.roles[0] || 'Claim Adjuster',
          claim.form.branchId,
          'ACCIDENT_ROAD_CONTEXT_SET',
          claim.referenceNumber,
          `Set accident road context to ${rawCtx === 'off_road' ? 'Off-Road' : 'On-Road'}`
        );
        break;
      }

      case 'assign_investigator': {
        const assignInvAllowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Branch Supervisor',
          'Underwriting Manager',
          'Surveyor Supervisor',
          'Surveyor Head',
          'Director',
          'Vice Director',
        ];
        const invMgrRoles: StaffRole[] = [
          'Branch Supervisor',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          isAuditorRole(user.roles) ||
          (!assignInvAllowedRoles.some((r) => hasRole(r)) && !isExecutive)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Branch Supervisor, Underwriting Manager, Surveyor Supervisor/Head, or Executive staff can assign an investigator.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before assigning an investigator.',
          });
        }
        const targetInvId = String(payload?.investigatorUserId || '').trim();
        const targetInv = mcmsStore.users.find(
          (u) => u.id === targetInvId && u.portalType === 'staff' && u.status === 'Active'
        );
        if (!targetInv) {
          return res.status(404).json({
            error: 'Select an active internal staff member to assign as investigator.',
          });
        }
        if (
          claim.form.drivableStatus === 'non_drivable' &&
          !(targetInv.roles || []).includes('Investigator')
        ) {
          return res.status(400).json({
            error:
              'For non-drivable vehicles, select an employee who holds the Investigator role.',
          });
        }
        const existingInvBranchId = claim.assignedInvestigatorBranchId || '';
        const hasClaimBranchAccess = mcmsStore.hasBranchScopeAccess(
          user,
          claim.form.branchId
        );
        const isTargetBranchManager = Boolean(
          existingInvBranchId &&
            mcmsStore.hasBranchScopeAccess(user, existingInvBranchId) &&
            invMgrRoles.some((r) => hasRole(r))
        );
        const isActingAsTargetBranchManagerOnly = Boolean(
          isTargetBranchManager && !hasClaimBranchAccess && !isExecutive
        );
        if (
          isActingAsTargetBranchManagerOnly &&
          targetInv.branchId !== existingInvBranchId
        ) {
          return res.status(403).json({
            error: `As the manager of ${claim.assignedInvestigatorBranchName || 'the target branch'}, you can only change the investigator to another Investigator within your branch.`,
          });
        }
        const requesterBranchRef =
          claim.assignedInvestigatorRequesterBranchId ||
          claim.towingRequest?.requestedByBranchId ||
          claim.form.branchId ||
          '';
        const isCrossBranchAssignment = Boolean(
          targetInv.branchId &&
            requesterBranchRef &&
            targetInv.branchId !== requesterBranchRef
        );
        const autoApproveByTargetBranchManager = Boolean(
          isTargetBranchManager &&
            isCrossBranchAssignment &&
            targetInv.branchId === existingInvBranchId &&
            (isExecutive ||
              !claim.assignedInvestigatorAssignedByUserId ||
              claim.assignedInvestigatorAssignedByUserId !== user.id)
        );
        const assignNote = String(payload?.note || '').trim().slice(0, 500);
        if (claim.form.drivableStatus === 'drivable' && claim.accidentRoadContext !== 'off_road') {
          claim.accidentRoadContext = 'off_road';
          claim.accidentRoadContextUpdatedByName = user.fullName;
          claim.accidentRoadContextUpdatedAt = timestamp;
        }
        assignInvestigatorToClaimRecord(
          claim,
          targetInv,
          user,
          timestamp,
          assignNote,
          resolveMatchedRoleLabel(
            user.roles,
            assignInvAllowedRoles,
            user.roles[0] || 'Claim Adjuster'
          ),
          claim.form.drivableStatus === 'drivable'
            ? 'Off-Road Claim'
            : 'Non-Drivable Claim',
          autoApproveByTargetBranchManager
            ? {
                autoApproveByTargetBranchManager: true,
                targetBranchManagerRole: resolveMatchedRoleLabel(
                  user.roles,
                  invMgrRoles,
                  user.roles[0] || 'Branch Supervisor'
                ),
              }
            : undefined
        );
        break;
      }

      case 'approve_investigator_request':
      case 'decline_investigator_request': {
        const invReviewRoles: StaffRole[] = [
          'Branch Supervisor',
          'Claim Manager',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          isAuditorRole(user.roles) ||
          (!invReviewRoles.some((r) => hasRole(r)) && !isExecutive)
        ) {
          return res.status(403).json({
            error:
              'Only the selected branch/district manager (Branch Supervisor, Claim Manager, Underwriting Manager) or Executive staff can approve or decline an investigator request.',
          });
        }
        if (!claim.assignedInvestigatorId) {
          return res.status(400).json({
            error: 'No investigator assignment request exists on this claim.',
          });
        }
        if (claim.assignedInvestigatorApprovalStatus !== 'Pending Approval') {
          return res.status(400).json({
            error:
              'This investigator assignment is not currently pending branch manager approval.',
          });
        }
        if (
          !isExecutive &&
          claim.assignedInvestigatorBranchId &&
          !mcmsStore.hasBranchScopeAccess(user, claim.assignedInvestigatorBranchId)
        ) {
          return res.status(403).json({
            error: `Access denied: only the manager of ${claim.assignedInvestigatorBranchName || 'the assigned investigator branch'} may approve or decline this request.`,
          });
        }
        if (
          !isExecutive &&
          claim.assignedInvestigatorAssignedByUserId &&
          claim.assignedInvestigatorAssignedByUserId === user.id
        ) {
          return res.status(403).json({
            error:
              'Separation of duties: the requester cannot approve their own cross-branch investigator request.',
          });
        }
        const matchedInvReviewerRole = resolveMatchedRoleLabel(
          user.roles,
          invReviewRoles,
          user.roles[0] || 'Branch Supervisor'
        );
        const isDecline =
          action === 'decline_investigator_request' ||
          payload?.decision === 'Declined';
        const noteText = String(payload?.reason || payload?.note || '')
          .trim()
          .slice(0, 500);
        const claimLabel = claim.claimNumber || claim.referenceNumber;
        const invBranchLabel = claim.assignedInvestigatorBranchName || 'selected branch';
        if (isDecline) {
          if (!noteText) {
            return res.status(400).json({
              error:
                'Please enter a reason when declining an investigator request.',
            });
          }
          claim.assignedInvestigatorApprovalStatus = 'Declined';
          claim.assignedInvestigatorDeclineReason = noteText;
          delete claim.assignedInvestigatorReviewNote;
          claim.assignedInvestigatorReviewedByUserId = user.id;
          claim.assignedInvestigatorReviewedByName = user.fullName;
          claim.assignedInvestigatorReviewedByRole = matchedInvReviewerRole;
          claim.assignedInvestigatorReviewedAt = timestamp;
          claim.notifications.unshift(
            {
              id: `notif-${Date.now()}-inv-declined-req`,
              channel: 'In-App',
              eventTitle: 'Investigator Request Declined — Towing Request On Hold',
              message: `${user.fullName} (${matchedInvReviewerRole}, ${invBranchLabel}) declined the request for ${claim.assignedInvestigatorName || 'the investigator'} on ${claimLabel}. Reason: "${noteText}". The Towing Request remains on hold until you change the assigned investigator.`,
              timestamp,
              status: 'Delivered',
              actionLabel: 'Change Assigned Investigator',
              recipientRole: 'Claim Adjuster',
              recipientRoles: ['Claim Adjuster', 'Staff'],
            },
            {
              id: `notif-${Date.now()}-inv-declined-inv`,
              channel: 'In-App',
              eventTitle: 'Investigator Assignment Declined',
              message: `${user.fullName} (${invBranchLabel}) declined your assignment request for ${claimLabel}. Reason: "${noteText}".`,
              timestamp,
              status: 'Delivered',
              recipientRole: 'Staff',
              recipientRoles: ['Staff'],
            }
          );
          mcmsStore.addAudit(
            user.username,
            matchedInvReviewerRole,
            user.branchId || claim.form.branchId,
            'INVESTIGATOR_REQUEST_DECLINED',
            claim.referenceNumber,
            `Declined cross-branch investigator ${claim.assignedInvestigatorName || ''}: ${noteText}`
          );
        } else {
          claim.assignedInvestigatorApprovalStatus = 'Approved';
          delete claim.assignedInvestigatorDeclineReason;
          if (noteText) {
            claim.assignedInvestigatorReviewNote = noteText;
          } else {
            delete claim.assignedInvestigatorReviewNote;
          }
          claim.assignedInvestigatorReviewedByUserId = user.id;
          claim.assignedInvestigatorReviewedByName = user.fullName;
          claim.assignedInvestigatorReviewedByRole = matchedInvReviewerRole;
          claim.assignedInvestigatorReviewedAt = timestamp;
          claim.notifications.unshift(
            {
              id: `notif-${Date.now()}-inv-approved-mgr`,
              channel: 'In-App',
              eventTitle: 'Investigator Request Approved — Towing Request Hold Lifted',
              message: `${user.fullName} (${matchedInvReviewerRole}, ${invBranchLabel}) approved ${claim.assignedInvestigatorName || 'the investigator'} for ${claimLabel}${noteText ? ` (${noteText})` : ''}. The Towing Request may now proceed to approval.`,
              timestamp,
              status: 'Delivered',
              actionLabel: 'Review Towing Request',
              recipientRole: 'Claim Adjuster',
              recipientRoles: ['Claim Adjuster', 'Staff'],
            },
            {
              id: `notif-${Date.now()}-inv-approved-inv`,
              channel: 'In-App',
              eventTitle: 'Investigator Assignment Approved — Fill Investigation Report',
              message: `${user.fullName} (${invBranchLabel}) approved your assignment to ${claimLabel}. You may now fill and save the Investigation Report.`,
              timestamp,
              status: 'Delivered',
              actionLabel: 'Fill Investigation Report',
              recipientRole: 'Staff',
              recipientRoles: ['Staff'],
            }
          );
          mcmsStore.addAudit(
            user.username,
            matchedInvReviewerRole,
            user.branchId || claim.form.branchId,
            'INVESTIGATOR_REQUEST_APPROVED',
            claim.referenceNumber,
            `Approved cross-branch investigator ${claim.assignedInvestigatorName || ''} (${invBranchLabel})`
          );
        }
        break;
      }

      case 'save_investigation_report': {
        if (
          claim.form.drivableStatus === 'drivable' &&
          claim.accidentRoadContext !== 'off_road'
        ) {
          return res.status(400).json({
            error:
              'For drivable vehicles, switch the accident choice to Off-Road and assign an investigator before filling the Investigation Report.',
          });
        }
        if (
          claim.form.drivableStatus === 'non_drivable' &&
          !claim.towingRequest
        ) {
          return res.status(400).json({
            error:
              'For non-drivable vehicles, the Investigation Report comes after the Towing Request. Submit the Towing Request first before recording the Investigation Report.',
          });
        }
        const investigationAllowedRoles: StaffRole[] = [
          'Investigator',
          'Director',
          'Vice Director',
        ];
        const isAssignedInvestigator = Boolean(
          claim.assignedInvestigatorId && claim.assignedInvestigatorId === user.id
        );
        const canRecordAsInvestigator = claim.assignedInvestigatorId
          ? isAssignedInvestigator
          : hasRole('Investigator');
        if (
          isAuditorRole(user.roles) ||
          (!canRecordAsInvestigator && !isExecutive)
        ) {
          return res.status(403).json({
            error: claim.assignedInvestigatorId
              ? `Only the assigned Investigator (${claim.assignedInvestigatorName || 'Investigator'}) or Director/Vice Director can record or update the Investigation Report.`
              : 'Only an Investigator can record or update the Investigation Report.',
          });
        }
        if (
          isAssignedInvestigator &&
          !isExecutive &&
          (claim.assignedInvestigatorApprovalStatus === 'Pending Approval' ||
            claim.assignedInvestigatorApprovalStatus === 'Declined')
        ) {
          return res.status(403).json({
            error:
              claim.assignedInvestigatorApprovalStatus === 'Declined'
                ? 'Your investigator assignment request was declined by the branch/district manager.'
                : `Your assignment is awaiting approval from the ${claim.assignedInvestigatorBranchName || 'selected'} branch/district manager before you can submit the Investigation Report.`,
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before an Investigation Report can be recorded.',
          });
        }
        if (
          claim.investigationReport?.approvalStatus === 'Approved' &&
          !isExecutive
        ) {
          return res.status(403).json({
            error:
              'This Investigation Report has already been approved by management. Only Director or Vice Director can modify it.',
          });
        }
        const readStr = (val: unknown, max = 300): string =>
          typeof val === 'string' ? val.trim().slice(0, max) : '';
        const existingInv = claim.investigationReport;
        const invRoleLabel = resolveMatchedRoleLabel(
          user.roles,
          investigationAllowedRoles,
          user.roles[0] || 'Investigator'
        );

        const photoValidation = sanitizeWorkflowAttachments(
          payload?.photoAttachments,
          { id: user.id, fullName: user.fullName, role: invRoleLabel },
          timestamp,
          'Investigation photo'
        );
        if (photoValidation.error) {
          return res.status(400).json({ error: photoValidation.error });
        }
        const reportValidation = sanitizeWorkflowAttachments(
          payload?.reportAttachments,
          { id: user.id, fullName: user.fullName, role: invRoleLabel },
          timestamp,
          'Investigation report'
        );
        if (reportValidation.error) {
          return res.status(400).json({ error: reportValidation.error });
        }

        const photoAttachments =
          payload?.photoAttachments !== undefined
            ? photoValidation.attachments || []
            : existingInv?.photoAttachments || [];
        const reportAttachments =
          payload?.reportAttachments !== undefined
            ? reportValidation.attachments || []
            : existingInv?.reportAttachments || [];

        const rawBackItems = Array.isArray(payload?.backPageItems)
          ? (payload.backPageItems as Array<Record<string, unknown>>)
          : undefined;
        const sanitizedBackItems: InvestigationReportBackItem[] = rawBackItems
          ? rawBackItems
              .slice(0, 25)
              .map((item, idx): InvestigationReportBackItem | null => {
                const label = readStr(item?.label, 240);
                if (!label) return null;
                return {
                  id: readStr(item?.id, 60) || `inv-back-${idx + 1}`,
                  label,
                  answer: readStr(item?.answer, 240),
                  remarks: readStr(item?.remarks, 400),
                };
              })
              .filter((item): item is InvestigationReportBackItem => Boolean(item))
          : existingInv?.backPageItems || [];

        const investigationFindings =
          payload?.investigationFindings !== undefined
            ? readStr(payload.investigationFindings, 3000)
            : existingInv?.investigationFindings ||
              claim.investigationSummary ||
              '';
        const liabilityAssessment =
          payload?.liabilityAssessment !== undefined
            ? readStr(payload.liabilityAssessment, 1200)
            : existingInv?.liabilityAssessment || '';
        const recommendation =
          payload?.recommendation !== undefined
            ? readStr(payload.recommendation, 1500)
            : existingInv?.recommendation || '';
        const backPageSummary =
          payload?.backPageSummary !== undefined
            ? readStr(payload.backPageSummary, 2000)
            : existingInv?.backPageSummary || '';

        const hasAnsweredBackItem = sanitizedBackItems.some(
          (item) => item.answer.trim() || (item.remarks && item.remarks.trim())
        );
        if (
          !investigationFindings &&
          !backPageSummary &&
          !recommendation &&
          !hasAnsweredBackItem &&
          photoAttachments.length === 0 &&
          reportAttachments.length === 0
        ) {
          return res.status(400).json({
            error:
              'Enter investigation findings, complete a back-page item, or attach an optional photo/report document before saving.',
          });
        }

        const reportDate =
          readStr(payload?.reportDate, 40) ||
          existingInv?.reportDate ||
          new Date().toISOString().slice(0, 10);
        const reportDateFormat = normalizeCalendarDateFormat(
          payload?.reportDateFormat ??
            existingInv?.reportDateFormat ??
            mcmsStore.branding.investigationReportDateFormat,
          'ec'
        );
        const backPageEnabled =
          typeof payload?.backPageEnabled === 'boolean'
            ? payload.backPageEnabled
            : existingInv?.backPageEnabled ??
              mcmsStore.branding.investigationReportIncludeBackPage !== false;

        const rawInvAccountableParty =
          payload?.accountableParty === 'Insured' ||
          payload?.accountableParty === 'Third Party'
            ? (payload.accountableParty as PoliceReportAccountableParty)
            : payload?.accountableParty === ''
            ? undefined
            : existingInv?.accountableParty;
        const invTpDamageCheck = rawInvAccountableParty
          ? sanitizePoliceReportThirdPartyDamageDetails(
              payload?.thirdPartyDamageDetails !== undefined
                ? payload.thirdPartyDamageDetails
                : existingInv?.thirdPartyDamageDetails,
              rawInvAccountableParty
            )
          : { ok: true as const, value: undefined };
        if (!invTpDamageCheck.ok) {
          return res.status(400).json({ error: invTpDamageCheck.error });
        }

        const isUpdating = Boolean(existingInv);
        claim.investigationReport = {
          organizationAmharicName:
            readStr(payload?.organizationAmharicName, 160) ||
            existingInv?.organizationAmharicName ||
            mcmsStore.branding.investigationReportHeaderAmharic ||
            'የኢትዮጵያ መድን ድርጅት',
          districtAmharicName:
            readStr(payload?.districtAmharicName, 160) ||
            existingInv?.districtAmharicName ||
            mcmsStore.branding.investigationReportDistrictAmharic ||
            '',
          reportRefNo:
            readStr(payload?.reportRefNo, 80) ||
            existingInv?.reportRefNo ||
            `INV-${claim.claimNumber || claim.referenceNumber}`,
          reportDate,
          reportDateFormat,
          claimFileNo:
            readStr(payload?.claimFileNo, 80) ||
            existingInv?.claimFileNo ||
            claim.claimNumber ||
            claim.referenceNumber,
          plateNumber:
            readStr(payload?.plateNumber, 60) ||
            existingInv?.plateNumber ||
            claim.form.plateNumber,
          insuredName:
            readStr(payload?.insuredName, 140) ||
            existingInv?.insuredName ||
            claim.form.insuredName,
          driverName:
            payload?.driverName !== undefined
              ? readStr(payload.driverName, 140)
              : existingInv?.driverName || claim.form.driverName || '',
          vehicleType:
            payload?.vehicleType !== undefined
              ? readStr(payload.vehicleType, 140)
              : existingInv?.vehicleType ||
                [claim.form.vehicleMake, claim.form.vehicleYear]
                  .filter(Boolean)
                  .join(' '),
          accidentDate:
            payload?.accidentDate !== undefined
              ? readStr(payload.accidentDate, 40)
              : existingInv?.accidentDate || claim.form.accidentDate || '',
          accidentLocation:
            payload?.accidentLocation !== undefined
              ? readStr(payload.accidentLocation, 240)
              : existingInv?.accidentLocation ||
                claim.form.accidentPlace ||
                '',
          investigatorName:
            readStr(payload?.investigatorName, 140) ||
            existingInv?.investigatorName ||
            user.fullName,
          investigatorRole:
            readStr(payload?.investigatorRole, 120) ||
            existingInv?.investigatorRole ||
            invRoleLabel,
          investigationFindings,
          liabilityAssessment,
          ...(rawInvAccountableParty
            ? { accountableParty: rawInvAccountableParty }
            : {}),
          ...(rawInvAccountableParty && invTpDamageCheck.value
            ? { thirdPartyDamageDetails: invTpDamageCheck.value }
            : {}),
          recommendation,
          backPageEnabled,
          backPageTitle:
            readStr(payload?.backPageTitle, 160) ||
            existingInv?.backPageTitle ||
            mcmsStore.branding.investigationReportBackSectionTitle ||
            'ክፍል 2 · የሪፖርቱ ጀርባ — ዝርዝር ማረጋገጫና አባሪዎች (Customizable Back Page)',
          backPageIntroNote:
            payload?.backPageIntroNote !== undefined
              ? readStr(payload.backPageIntroNote, 500)
              : existingInv?.backPageIntroNote ??
                mcmsStore.branding.investigationReportBackIntroNote ??
                '',
          backPageItems: sanitizedBackItems,
          backPageSummary,
          reviewedByName:
            payload?.reviewedByName !== undefined
              ? readStr(payload.reviewedByName, 140)
              : existingInv?.reviewedByName || '',
          reviewedAt:
            payload?.reviewedByName &&
            readStr(payload.reviewedByName, 140) !== existingInv?.reviewedByName
              ? timestamp
              : existingInv?.reviewedAt || '',
          photoAttachments,
          reportAttachments,
          preparedByUserId: existingInv?.preparedByUserId || user.id,
          preparedByName: existingInv?.preparedByName || user.fullName,
          preparedByRole: existingInv?.preparedByRole || invRoleLabel,
          preparedAt: existingInv?.preparedAt || timestamp,
          updatedByUserId: user.id,
          updatedByName: user.fullName,
          updatedByRole: invRoleLabel,
          updatedAt: timestamp,
          approvalStatus: 'Pending Approval',
        };

        const derivedSummary =
          investigationFindings ||
          recommendation ||
          backPageSummary ||
          (reportAttachments.length > 0 || photoAttachments.length > 0
            ? `Investigation report saved with ${photoAttachments.length} photo(s) and ${reportAttachments.length} report attachment(s).`
            : claim.investigationSummary || '');
        if (derivedSummary) {
          claim.investigationSummary = derivedSummary;
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const photoSuffix =
          photoAttachments.length > 0
            ? ` · ${photoAttachments.length} photo${photoAttachments.length === 1 ? '' : 's'}`
            : '';
        const reportSuffix =
          reportAttachments.length > 0
            ? ` · ${reportAttachments.length} report file${reportAttachments.length === 1 ? '' : 's'}`
            : '';
        const isOffRoadAsPolice =
          claim.form.drivableStatus === 'drivable' &&
          claim.accidentRoadContext === 'off_road';
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: isOffRoadAsPolice
            ? isUpdating
              ? 'Off-Road Investigator Report Updated — Pending Manager Approval'
              : 'Off-Road Investigator Report Saved — Pending Manager Approval'
            : isUpdating
            ? 'Investigation Report Updated — Pending Manager Approval'
            : 'Investigation Report Saved — Pending Manager Approval',
          message: `Investigation report (${claim.investigationReport.reportRefNo}) ${isUpdating ? 'updated' : 'submitted'} by ${user.fullName} (${invRoleLabel})${
            rawInvAccountableParty ? ` · Accountable: ${rawInvAccountableParty}` : ''
          }${photoSuffix}${reportSuffix}.${
            isOffRoadAsPolice
              ? ' Used in place of the Traffic Police Report — awaiting Manager approval to unlock the Damage Assessment Request.'
              : ' Awaiting Manager approval.'
          }`,
          timestamp,
          status: 'Delivered',
          recipientRoles: ['Claim Adjuster', 'Staff'],
        });
        break;
      }

      case 'approve_investigation_report': {
        const invApproveRoles: StaffRole[] = [
          'Claim Manager',
          'Branch Supervisor',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          isAuditorRole(user.roles) ||
          (!invApproveRoles.some((r) => hasRole(r)) && !isExecutive)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Manager, Branch Supervisor, Underwriting Manager, Director, or Vice Director can approve an Investigation Report.',
          });
        }
        if (!claim.investigationReport) {
          return res.status(400).json({
            error: 'No saved Investigation Report found to approve.',
          });
        }
        const approverRole = resolveMatchedRoleLabel(
          user.roles,
          invApproveRoles,
          user.roles[0] || 'Claim Manager'
        );
        claim.investigationReport.approvalStatus = 'Approved';
        claim.investigationReport.approvedByUserId = user.id;
        claim.investigationReport.approvedByName = user.fullName;
        claim.investigationReport.approvedByRole = approverRole;
        claim.investigationReport.approvedAt = timestamp;
        claim.investigationReport.reviewedByName = user.fullName;
        claim.investigationReport.reviewedAt = timestamp;
        delete claim.investigationReport.returnedByName;
        delete claim.investigationReport.returnedByRole;
        delete claim.investigationReport.returnedAt;
        delete claim.investigationReport.returnReason;
        if (isDrivableOffRoadClaim) {
          claim.policeRequestStatus = 'Received & Verified';
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const assessmentReadyNow =
          isDrivableOffRoadClaim &&
          isPolicyVerified &&
          isDrivingLicenseAccepted &&
          (claim.assessmentRequestStatus === 'None' ||
            claim.assessmentRequestStatus === 'Returned');
        claim.notifications.unshift({
          id: `notif-${Date.now()}-inv-approve`,
          channel: 'In-App',
          eventTitle: isDrivableOffRoadClaim
            ? 'Off-Road Investigation Report Approved (Police Report Equivalent)'
            : 'Investigation Report Approved',
          message: `Investigation report (${claim.investigationReport.reportRefNo}) approved by ${user.fullName} (${approverRole}).${
            assessmentReadyNow
              ? ' All 3 requirements met — Claim Adjuster notified to submit the Damage Assessment Request.'
              : isDrivableOffRoadClaim
              ? ' Accepted in place of the Traffic Police Report for this off-road accident.'
              : ''
          }`,
          timestamp,
          status: 'Delivered',
          recipientRoles: ['Claim Adjuster', 'Staff'],
        });
        break;
      }

      case 'return_investigation_report': {
        const invReturnRoles: StaffRole[] = [
          'Claim Manager',
          'Branch Supervisor',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          isAuditorRole(user.roles) ||
          (!invReturnRoles.some((r) => hasRole(r)) && !isExecutive)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Manager, Branch Supervisor, Underwriting Manager, Director, or Vice Director can return an Investigation Report.',
          });
        }
        if (!claim.investigationReport) {
          return res.status(400).json({
            error: 'No saved Investigation Report found to return.',
          });
        }
        if (claim.investigationReport.approvalStatus === 'Approved' && !isExecutive) {
          return res.status(403).json({
            error:
              'Approved Investigation Reports can only be returned by Director or Vice Director.',
          });
        }
        const returnReason = String(payload?.reason || payload?.note || '')
          .trim()
          .slice(0, 400);
        if (!returnReason) {
          return res.status(400).json({
            error: 'Please enter a reason before returning the Investigation Report.',
          });
        }
        const returnerRole = resolveMatchedRoleLabel(
          user.roles,
          invReturnRoles,
          user.roles[0] || 'Claim Manager'
        );
        claim.investigationReport.approvalStatus = 'Returned';
        claim.investigationReport.returnedByName = user.fullName;
        claim.investigationReport.returnedByRole = returnerRole;
        claim.investigationReport.returnedAt = timestamp;
        claim.investigationReport.returnReason = returnReason;
        claim.investigationReport.reviewedByName = user.fullName;
        claim.investigationReport.reviewedAt = timestamp;
        if (isDrivableOffRoadClaim && !claim.receivedPoliceReportFile) {
          claim.policeRequestStatus = 'Submitted';
        }
        delete claim.investigationReport.approvedByUserId;
        delete claim.investigationReport.approvedByName;
        delete claim.investigationReport.approvedByRole;
        delete claim.investigationReport.approvedAt;
        claim.notifications.unshift({
          id: `notif-${Date.now()}-inv-return`,
          channel: 'In-App',
          eventTitle: 'Investigation Report Returned for Correction',
          message: `Investigation report (${claim.investigationReport.reportRefNo}) returned by ${user.fullName} (${returnerRole}): ${returnReason}`,
          timestamp,
          status: 'Delivered',
          recipientRoles: ['Claim Adjuster', 'Staff'],
        });
        break;
      }

      case 'request_assessment': {
        if (!hasRole('Claim Adjuster') && !isExecutive) {
          return res.status(403).json({ error: 'Only Claim Adjuster prepares Damage Assessment Requests (BR-008).' });
        }
        if (claim.status === 'Closed' && !isExecutive) {
          return res.status(400).json({
            error: 'Closed claims cannot accept new Damage Assessment Requests.',
          });
        }
        const addNewRequest = Boolean(payload?.addNew);
        const editRequestId = String(payload?.requestId || '').trim();
        const existingList = ensureAssessmentRequestsList(claim, timestamp);
        const isCreatingPrimary =
          !addNewRequest &&
          !editRequestId &&
          (claim.assessmentRequestStatus === 'None' ||
            claim.assessmentRequestStatus === 'Returned');

        if (isCreatingPrimary && isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, edits to the primary request can only be done by Director or Vice Director. Use "Add Assessment Request" to create an additional Insured or Third Party assessment request.',
          });
        }
        const partyType = normalizeAssessmentPartyType(
          payload?.partyType,
          addNewRequest ? 'Third Party' : 'Insured'
        );
        const isDrivableOffRoad =
          claim.form.drivableStatus === 'drivable' &&
          claim.accidentRoadContext === 'off_road';
        const isNonDrivableClaim = claim.form.drivableStatus === 'non_drivable';
        if (isDrivableOffRoad) {
          if (claim.investigationReport?.approvalStatus !== 'Approved') {
            return res.status(400).json({
              error:
                'Requirement 1 not satisfied: For an off-road drivable claim, the Investigation Report must be completed and approved by a Manager before submitting a Damage Assessment Request.',
            });
          }
        } else {
          if (
            claim.policeRequestStatus !== 'Received & Verified' ||
            !claim.receivedPoliceReportFile
          ) {
            return res.status(400).json({
              error:
                'Requirement 1 not satisfied: Traffic Police Report must be attached and accepted before submitting a Damage Assessment Request.',
            });
          }
          if (
            isNonDrivableClaim &&
            partyType === 'Insured' &&
            claim.investigationReport?.approvalStatus !== 'Approved'
          ) {
            return res.status(400).json({
              error:
                'Investigation Report required: For a non-drivable claim, the Investigation Report must be completed and approved before submitting an Insured Damage Assessment Request. Third Party assessment requests can be processed after the Police Report is submitted.',
            });
          }
        }
        if (!isDrivingLicenseAccepted) {
          return res.status(400).json({
            error:
              'Requirement 2 not satisfied: Driving Licence must be submitted and accepted before submitting a Damage Assessment Request.',
          });
        }
        if (!claim.underwritingDetails || claim.policyVerificationStatus !== 'Verified') {
          return res.status(400).json({
            error:
              'Requirement 3 not satisfied: Claim Verification must be completed by Underwriter and approved by Underwriting Manager before submitting an Assessment Request.',
          });
        }
        const rawAssessmentType = payload?.assessmentType;
        if (rawAssessmentType !== 'Joint' && rawAssessmentType !== 'Non-Joint') {
          return res.status(400).json({
            error:
              'Select an Assessment Type (Joint or Non-Joint) when submitting a Damage Assessment Request.',
          });
        }
        const jointResolved = resolveJointAssessmentSelection(rawAssessmentType, payload);
        if (!jointResolved.ok) {
          return res.status(400).json({ error: jointResolved.error });
        }
        const rawTpCat = String(payload?.thirdPartyDamageCategory || '').trim();
        const thirdPartyDamageCategory: ThirdPartyDamageCategory | undefined =
          partyType === 'Third Party'
            ? rawTpCat === 'Property'
              ? 'Property'
              : rawTpCat === 'Injury'
              ? 'Injury'
              : rawTpCat === 'Vehicle'
              ? 'Vehicle'
              : undefined
            : undefined;
        const rawTpReq = String(payload?.thirdPartyVehicleRequester || '').trim();
        const thirdPartyVehicleRequester: ThirdPartyVehicleRequester | undefined =
          partyType === 'Third Party' && thirdPartyDamageCategory === 'Vehicle'
            ? rawTpReq === 'Insurance'
              ? 'Insurance'
              : rawTpReq === 'Owner'
              ? 'Owner'
              : undefined
            : undefined;
        if (partyType === 'Third Party' && thirdPartyDamageCategory === 'Vehicle' && !thirdPartyVehicleRequester) {
          return res.status(400).json({
            error:
              'For Third Party Vehicle assessment requests, select who the requester is (Owner or Insurance).',
          });
        }
        const rawLabel = String(payload?.damagedItemLabel || '').trim().slice(0, 140);
        const rawPlate = String(payload?.plateNumber || '').trim().slice(0, 40);
        const rawOwner = String(payload?.ownerOrClaimantName || '').trim().slice(0, 140);
        const rawItemType = String(payload?.vehicleOrPropertyType || '').trim().slice(0, 80);
        const rawSummary = String(
          payload?.damageSummary ?? payload?.investigationSummary ?? ''
        )
          .trim()
          .slice(0, 500);
        const assessmentLabel = formatAssessmentModeLabel(
          rawAssessmentType,
          rawAssessmentType === 'Joint' ? jointResolved.jointAssessmentMode : undefined,
          rawAssessmentType === 'Joint' ? jointResolved.jointDealerName : undefined
        );

        const nextSeq =
          existingList.reduce((max, item) => Math.max(max, item.sequenceNo), 0) + 1;
        const partyCount =
          existingList.filter((item) => item.partyType === partyType).length + 1;
        const defaultLabel =
          partyType === 'Insured'
            ? partyCount === 1
              ? 'Insured Vehicle'
              : `Insured Unit / Vehicle #${partyCount}`
            : `Third Party Vehicle / Property #${partyCount}`;
        const resolvedLabel = rawLabel || defaultLabel;
        const resolvedPlate =
          rawPlate ||
          (partyType === 'Insured' && isCreatingPrimary ? claim.form.plateNumber : '');
        const resolvedOwner =
          rawOwner ||
          (partyType === 'Insured'
            ? resolveInsuredNames(claim.form).bilingual || claim.form.insuredName
            : '');

        const senderBranchObj =
          mcmsStore.branches.find(
            (b) => b.id === (user.branchId || claim.form.branchId)
          ) || mcmsStore.branches.find((b) => b.id === claim.form.branchId);
        const preparedByBranchId =
          senderBranchObj?.id || user.branchId || claim.form.branchId;
        const preparedByBranchName =
          senderBranchObj?.name || claim.branchName || '';
        const preparedByBranchAmharicName =
          senderBranchObj?.amharicName || preparedByBranchName || '';

        let savedRequest: ClaimAssessmentRequestRecord;
        let mirrorToPrimary = false;

        if (editRequestId) {
          const targetIdx = existingList.findIndex((r) => r.id === editRequestId);
          if (targetIdx < 0) {
            return res.status(404).json({
              error: `Assessment request ${editRequestId} was not found.`,
            });
          }
          const existingReq = existingList[targetIdx];
          if (existingReq.status === 'Approved' && !isExecutive) {
            return res.status(400).json({
              error:
                'Approved Assessment Requests cannot be overwritten. Submit a new additional request if another vehicle or property was damaged.',
            });
          }
          savedRequest = {
            ...existingReq,
            partyType,
            ...(thirdPartyDamageCategory ? { thirdPartyDamageCategory } : {}),
            ...(thirdPartyVehicleRequester ? { thirdPartyVehicleRequester } : {}),
            damagedItemLabel: resolvedLabel,
            ...(resolvedPlate ? { plateNumber: resolvedPlate } : {}),
            ...(resolvedOwner ? { ownerOrClaimantName: resolvedOwner } : {}),
            ...(rawItemType ? { vehicleOrPropertyType: rawItemType } : {}),
            ...(rawSummary ? { damageSummary: rawSummary } : {}),
            assessmentType: rawAssessmentType,
            ...(rawAssessmentType === 'Joint' && jointResolved.jointAssessmentMode
              ? { jointAssessmentMode: jointResolved.jointAssessmentMode }
              : { jointAssessmentMode: undefined }),
            ...(rawAssessmentType === 'Joint' &&
            jointResolved.jointDealerId &&
            jointResolved.jointDealerName
              ? {
                  jointDealerId: jointResolved.jointDealerId,
                  jointDealerName: jointResolved.jointDealerName,
                }
              : { jointDealerId: undefined, jointDealerName: undefined }),
            status: 'Pending Approval',
            preparedByUserId: user.id,
            preparedByName: user.fullName,
            ...(preparedByBranchId ? { preparedByBranchId } : {}),
            ...(preparedByBranchName ? { preparedByBranchName } : {}),
            ...(preparedByBranchAmharicName ? { preparedByBranchAmharicName } : {}),
            preparedAt: timestamp,
            returnReason: undefined,
          };
          if (!thirdPartyDamageCategory) delete savedRequest.thirdPartyDamageCategory;
          if (!thirdPartyVehicleRequester) delete savedRequest.thirdPartyVehicleRequester;
          if (!resolvedPlate) delete savedRequest.plateNumber;
          if (!resolvedOwner) delete savedRequest.ownerOrClaimantName;
          if (!rawItemType) delete savedRequest.vehicleOrPropertyType;
          if (!rawSummary) delete savedRequest.damageSummary;
          if (!savedRequest.jointAssessmentMode) delete savedRequest.jointAssessmentMode;
          if (!savedRequest.jointDealerId) {
            delete savedRequest.jointDealerId;
            delete savedRequest.jointDealerName;
          }
          delete savedRequest.returnReason;
          existingList[targetIdx] = savedRequest;
          mirrorToPrimary =
            targetIdx === 0 &&
            !(isNonDrivableClaim && savedRequest.partyType === 'Third Party');
        } else if (
          isCreatingPrimary &&
          existingList.length > 0 &&
          !(isNonDrivableClaim && partyType === 'Third Party') &&
          existingList[0].partyType === partyType
        ) {
          const first = existingList[0];
          savedRequest = {
            ...first,
            partyType,
            ...(thirdPartyDamageCategory ? { thirdPartyDamageCategory } : {}),
            ...(thirdPartyVehicleRequester ? { thirdPartyVehicleRequester } : {}),
            damagedItemLabel: resolvedLabel,
            ...(resolvedPlate ? { plateNumber: resolvedPlate } : {}),
            ...(resolvedOwner ? { ownerOrClaimantName: resolvedOwner } : {}),
            ...(rawItemType ? { vehicleOrPropertyType: rawItemType } : {}),
            ...(rawSummary ? { damageSummary: rawSummary } : {}),
            assessmentType: rawAssessmentType,
            ...(rawAssessmentType === 'Joint' && jointResolved.jointAssessmentMode
              ? { jointAssessmentMode: jointResolved.jointAssessmentMode }
              : {}),
            ...(rawAssessmentType === 'Joint' &&
            jointResolved.jointDealerId &&
            jointResolved.jointDealerName
              ? {
                  jointDealerId: jointResolved.jointDealerId,
                  jointDealerName: jointResolved.jointDealerName,
                }
              : {}),
            status: 'Pending Approval',
            preparedByUserId: user.id,
            preparedByName: user.fullName,
            ...(preparedByBranchId ? { preparedByBranchId } : {}),
            ...(preparedByBranchName ? { preparedByBranchName } : {}),
            ...(preparedByBranchAmharicName ? { preparedByBranchAmharicName } : {}),
            preparedAt: timestamp,
          };
          if (!thirdPartyDamageCategory) delete savedRequest.thirdPartyDamageCategory;
          if (!thirdPartyVehicleRequester) delete savedRequest.thirdPartyVehicleRequester;
          if (rawAssessmentType !== 'Joint') {
            delete savedRequest.jointAssessmentMode;
            delete savedRequest.jointDealerId;
            delete savedRequest.jointDealerName;
          } else if (!jointResolved.jointDealerId) {
            delete savedRequest.jointDealerId;
            delete savedRequest.jointDealerName;
          }
          delete savedRequest.returnReason;
          existingList[0] = savedRequest;
          mirrorToPrimary = true;
        } else {
          savedRequest = {
            id: `AR-${nextSeq}`,
            sequenceNo: nextSeq,
            partyType,
            ...(thirdPartyDamageCategory ? { thirdPartyDamageCategory } : {}),
            ...(thirdPartyVehicleRequester ? { thirdPartyVehicleRequester } : {}),
            damagedItemLabel: resolvedLabel,
            ...(resolvedPlate ? { plateNumber: resolvedPlate } : {}),
            ...(resolvedOwner ? { ownerOrClaimantName: resolvedOwner } : {}),
            ...(rawItemType ? { vehicleOrPropertyType: rawItemType } : {}),
            ...(rawSummary ? { damageSummary: rawSummary } : {}),
            assessmentType: rawAssessmentType,
            ...(rawAssessmentType === 'Joint' && jointResolved.jointAssessmentMode
              ? { jointAssessmentMode: jointResolved.jointAssessmentMode }
              : {}),
            ...(rawAssessmentType === 'Joint' &&
            jointResolved.jointDealerId &&
            jointResolved.jointDealerName
              ? {
                  jointDealerId: jointResolved.jointDealerId,
                  jointDealerName: jointResolved.jointDealerName,
                }
              : {}),
            status: 'Pending Approval',
            preparedByUserId: user.id,
            preparedByName: user.fullName,
            ...(preparedByBranchId ? { preparedByBranchId } : {}),
            ...(preparedByBranchName ? { preparedByBranchName } : {}),
            ...(preparedByBranchAmharicName ? { preparedByBranchAmharicName } : {}),
            preparedAt: timestamp,
            preliminaryReportStatus: 'Not Started',
          };
          existingList.push(savedRequest);
          mirrorToPrimary =
            !(isNonDrivableClaim && partyType === 'Third Party') &&
            (existingList.length === 1 ||
              (partyType === 'Insured' &&
                claim.assessmentRequestStatus === 'None'));
        }
        const isTpVehicleSaved = isThirdPartyVehicleRequestRecord(savedRequest);
        let autoRoutedBranchSup: StoredUser | undefined;
        if (isTpVehicleSaved) {
          autoRoutedBranchSup = resolveBranchSurveySupervisorForClaim(
            claim,
            claim.form.branchId
          );
          if (autoRoutedBranchSup && !savedRequest.assignedSupervisorId) {
            savedRequest.assignedSupervisorId = autoRoutedBranchSup.id;
            savedRequest.assignedSupervisorUsername =
              autoRoutedBranchSup.username;
            savedRequest.assignedSupervisorName = autoRoutedBranchSup.fullName;
            savedRequest.assignedSupervisorAt = timestamp;
            savedRequest.assignedSupervisorBy =
              'Auto-Routed (Branch Survey Supervisor)';
          }
        }
        claim.assessmentRequests = existingList;

        if (mirrorToPrimary) {
          claim.assessmentPartyType = partyType;
          claim.assessmentType = rawAssessmentType;
          if (rawAssessmentType === 'Joint' && jointResolved.jointAssessmentMode) {
            claim.jointAssessmentMode = jointResolved.jointAssessmentMode;
            if (jointResolved.jointDealerId && jointResolved.jointDealerName) {
              claim.jointDealerId = jointResolved.jointDealerId;
              claim.jointDealerName = jointResolved.jointDealerName;
            } else {
              delete claim.jointDealerId;
              delete claim.jointDealerName;
            }
          } else {
            delete claim.jointAssessmentMode;
            delete claim.jointDealerId;
            delete claim.jointDealerName;
          }
          claim.assessmentRequestPreparedBy = user.id;
          claim.assessmentRequestStatus = 'Pending Approval';
          claim.investigationSummary =
            rawSummary || `Investigation & police records verified (${partyType} · ${assessmentLabel}).`;
          claim.status = 'Pending Approval';
        }
        const isAddisRecoveryRoute = isInsuredNonDrivableAddisAbabaCase(
          claim,
          partyType
        );
        const tpBeneficiaryLabel = resolveRequesterLabel(savedRequest);
        const tpRouteHint = isTpVehicleSaved
          ? tpBeneficiaryLabel === 'Insurance'
            ? ` (Third-Party Vehicle · Beneficiary: Insurance — auto-routed to Branch Survey Supervisor${
                autoRoutedBranchSup ? ` ${autoRoutedBranchSup.fullName}` : ''
              } -> Surveyor Evaluation -> Direct Payment; isolated from Recovery Center)`
            : ` (Third-Party Vehicle · Beneficiary: Owner — auto-routed to Branch Survey Supervisor${
                autoRoutedBranchSup ? ` ${autoRoutedBranchSup.fullName}` : ''
              } -> Surveyor Preliminary Report -> 5-Bidder Split -> Direct Payment, No Work Order; isolated from Recovery Center)`
          : '';
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-assess-req`,
            channel: 'In-App',
            eventTitle: 'Assessment Requested',
            message: `Damage assessment requested for ${savedRequest.damagedItemLabel}${savedRequest.plateNumber ? ` (plate ${savedRequest.plateNumber})` : ''} on Claim ${claim.claimNumber || claim.referenceNumber}.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          ...(isTpVehicleSaved
            ? [
                {
                  id: `notif-${Date.now()}-tp-branch-sup`,
                  channel: 'In-App' as const,
                  eventTitle: `Third-Party Vehicle Request Routed to Branch Survey Supervisor (${savedRequest.id})`,
                  message: `Separate Third-Party Vehicle Assessment Request${
                    savedRequest.plateNumber ? ` [Plate: ${savedRequest.plateNumber}]` : ''
                  } (Beneficiary: ${tpBeneficiaryLabel}) automatically routed to ${
                    autoRoutedBranchSup
                      ? `Branch Survey Supervisor ${autoRoutedBranchSup.fullName}`
                      : `the ${claim.branchName || ''} Branch Survey Supervisor`
                  }. Separate from Recovery Center workflow.`,
                  timestamp,
                  status: 'Delivered' as const,
                  recipientRole: 'Staff' as const,
                  recipientRoles: ['Staff' as const],
                },
              ]
            : []),
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: `Damage Assessment Request #${savedRequest.sequenceNo} (${partyType}${thirdPartyDamageCategory ? ` ${thirdPartyDamageCategory}` : ''} · Beneficiary: ${isTpVehicleSaved ? tpBeneficiaryLabel : partyType === 'Third Party' ? 'Owner' : 'Insured'} · ${rawAssessmentType})`,
            message: `${savedRequest.damagedItemLabel}${savedRequest.plateNumber ? ` [${savedRequest.plateNumber}]` : ''} — ${assessmentLabel} requested by ${user.fullName}, awaiting Claim Manager approval${isAddisRecoveryRoute ? ' (routes to Head Surveyor → Recovery Center Supervisor for Addis Ababa non-drivable insured vehicle)' : tpRouteHint}.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
            recipientRoles: ['Staff' as const],
          }
        );
        break;
      }

      case 'approve_assessment':
      case 'return_assessment_request': {
        if (!hasRole('Claim Manager') && !isExecutive) {
          return res.status(403).json({ error: 'Only Claim Manager approves or returns Damage Assessment Requests (BR-009).' });
        }
        const requestList = ensureAssessmentRequestsList(claim, timestamp);
        const requestedId = String(payload?.requestId || '').trim();
        const targetIdx = requestedId
          ? requestList.findIndex((r) => r.id === requestedId)
          : 0;
        const targetReq = targetIdx >= 0 ? requestList[targetIdx] : undefined;
        const isPrimaryTarget =
          (!requestedId || targetIdx === 0) &&
          !(
            claim.form.drivableStatus === 'non_drivable' &&
            targetReq?.partyType === 'Third Party'
          );
        if (requestedId && !targetReq) {
          return res.status(404).json({
            error: `Assessment Request "${requestedId}" was not found on this claim.`,
          });
        }
        if (isPrimaryTarget && isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, edits can only be done by Director or Vice Director.',
          });
        }
        const currentStatus = targetReq
          ? targetReq.status
          : claim.assessmentRequestStatus;
        if (currentStatus !== 'Pending Approval') {
          return res.status(400).json({
            error: 'Assessment Request must be submitted by a Claim Adjuster before approval or return.',
          });
        }
        const decision =
          action === 'return_assessment_request' || payload?.decision === 'Returned'
            ? 'Returned'
            : 'Approved';
        const preparerId = targetReq
          ? targetReq.preparedByUserId
          : claim.assessmentRequestPreparedBy;
        if (decision === 'Approved' && preparerId === user.id) {
          return res.status(403).json({
            error: 'Separation of duties violation: preparer cannot approve their own assessment request (Section 3.4).',
          });
        }
        if (decision === 'Returned') {
          const reason = String(payload?.note || payload?.reason || '')
            .trim()
            .slice(0, 400);
          if (!reason) {
            return res.status(400).json({
              error: 'Please enter a reason when returning an Assessment Request.',
            });
          }
          if (targetReq) {
            targetReq.status = 'Returned';
            targetReq.returnReason = reason;
          }
          if (isPrimaryTarget) {
            claim.assessmentRequestStatus = 'Returned';
            claim.status = 'In Progress';
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: targetReq
              ? `Assessment Request #${targetReq.sequenceNo} Returned (${targetReq.partyType})`
              : 'Damage Assessment Request Returned',
            message: `${targetReq ? `${targetReq.damagedItemLabel} ` : ''}Assessment Request returned by ${user.fullName}: ${reason}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }
        if (targetReq) {
          if (
            payload?.assessmentType === 'Joint' ||
            payload?.assessmentType === 'Non-Joint'
          ) {
            targetReq.assessmentType = payload.assessmentType;
          }
          if (targetReq.assessmentType === 'Non-Joint') {
            delete targetReq.jointAssessmentMode;
            delete targetReq.jointDealerId;
            delete targetReq.jointDealerName;
          } else if (payload?.jointAssessmentMode !== undefined) {
            const jointResolved = resolveJointAssessmentSelection('Joint', payload);
            if (!jointResolved.ok) {
              return res.status(400).json({ error: jointResolved.error });
            }
            targetReq.jointAssessmentMode = jointResolved.jointAssessmentMode;
            if (jointResolved.jointDealerId && jointResolved.jointDealerName) {
              targetReq.jointDealerId = jointResolved.jointDealerId;
              targetReq.jointDealerName = jointResolved.jointDealerName;
            } else {
              delete targetReq.jointDealerId;
              delete targetReq.jointDealerName;
            }
          }
          targetReq.status = 'Approved';
          targetReq.approvedByUserId = user.id;
          targetReq.approvedByName = user.fullName;
          targetReq.approvedAt = timestamp;
          delete targetReq.returnReason;
          if (isThirdPartyVehicleRequestRecord(targetReq)) {
            if (!targetReq.assignedSupervisorId) {
              const autoBranchSup = resolveBranchSurveySupervisorForClaim(
                claim,
                claim.form.branchId
              );
              if (autoBranchSup) {
                targetReq.assignedSupervisorId = autoBranchSup.id;
                targetReq.assignedSupervisorUsername = autoBranchSup.username;
                targetReq.assignedSupervisorName = autoBranchSup.fullName;
                targetReq.assignedSupervisorAt = timestamp;
                targetReq.assignedSupervisorBy =
                  'Auto-Routed (Branch Survey Supervisor)';
              }
            }
            if (targetReq.thirdPartyVehicleRequester === 'Insurance') {
              if (!targetReq.thirdPartyInsuranceEvaluation) {
                targetReq.thirdPartyInsuranceEvaluation = {
                  status: 'Not Started',
                  evaluatedAmountETB: 0,
                  findings: '',
                };
              }
            } else if (!targetReq.thirdPartyOwnerBidding) {
              targetReq.thirdPartyOwnerBidding = {
                quotaStatus: 'Not Set',
                insuranceBiddersStatus: 'Not Started',
                insuranceBidders: [],
                clientBidders: [],
              };
            }
          }
        }
        if (isPrimaryTarget) {
          if (
            payload?.assessmentType === 'Joint' ||
            payload?.assessmentType === 'Non-Joint'
          ) {
            claim.assessmentType = payload.assessmentType;
          } else if (targetReq?.assessmentType) {
            claim.assessmentType = targetReq.assessmentType;
          } else if (!claim.assessmentType) {
            claim.assessmentType = 'Joint';
          }
          if (claim.assessmentType === 'Non-Joint') {
            delete claim.jointAssessmentMode;
            delete claim.jointDealerId;
            delete claim.jointDealerName;
          } else if (payload?.jointAssessmentMode !== undefined) {
            const jointResolved = resolveJointAssessmentSelection('Joint', payload);
            if (!jointResolved.ok) {
              return res.status(400).json({ error: jointResolved.error });
            }
            claim.jointAssessmentMode = jointResolved.jointAssessmentMode;
            if (jointResolved.jointDealerId && jointResolved.jointDealerName) {
              claim.jointDealerId = jointResolved.jointDealerId;
              claim.jointDealerName = jointResolved.jointDealerName;
            } else {
              delete claim.jointDealerId;
              delete claim.jointDealerName;
            }
          }
          claim.assessmentRequestStatus = 'Approved';
          claim.assessmentRequestApprovedBy = user.fullName;
          claim.assessmentRequestApprovedByUserId = user.id;
          claim.assessmentRequestApprovedAt = timestamp;
          claim.assessmentApprovalAcknowledgedByUserIds = [];
          claim.status = 'In Progress';
        }
        const approvedPartyType =
          targetReq?.partyType || claim.assessmentPartyType || 'Insured';
        const isAddisRecoveryApproved = isInsuredNonDrivableAddisAbabaCase(
          claim,
          approvedPartyType
        );
        const tpVehicleRouteNote = isThirdPartyVehicleRequestRecord(targetReq)
          ? targetReq?.thirdPartyVehicleRequester === 'Insurance'
            ? `Auto-routed to Branch Survey Supervisor${
                targetReq?.assignedSupervisorName
                  ? ` (${targetReq.assignedSupervisorName})`
                  : ''
              } to assign a Branch Surveyor for Assessment Evaluation.`
            : `Auto-routed to Branch Survey Supervisor${
                targetReq?.assignedSupervisorName
                  ? ` (${targetReq.assignedSupervisorName})`
                  : ''
              } to assign a Branch Surveyor for Preliminary Report & 5-bidder split settlement (no Work Order).`
          : '';
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: targetReq
            ? `Assessment Request #${targetReq.sequenceNo} Approved (${targetReq.partyType}${targetReq.thirdPartyDamageCategory ? ` ${targetReq.thirdPartyDamageCategory}` : ''} · ${targetReq.assessmentType})${isAddisRecoveryApproved ? ' — Sent to Head Surveyor' : ''}`
            : `Damage Assessment Request Approved (${claim.assessmentType})${isAddisRecoveryApproved ? ' — Sent to Head Surveyor' : ''}`,
          message: `${targetReq ? `${targetReq.damagedItemLabel}${targetReq.plateNumber ? ` [${targetReq.plateNumber}]` : ''} — ` : ''}Damage Assessment Request approved by ${user.fullName}. ${
            isAddisRecoveryApproved
              ? 'Sent to Head Surveyor (Surveyor Head) to assign a Recovery Center Supervisor, who will assign a Recovery Center Surveyor.'
              : tpVehicleRouteNote || 'Technical Team notified for Surveyor assignment and inspection.'
          }`,
          timestamp,
          status: 'Delivered',
          ...(isThirdPartyVehicleRequestRecord(targetReq)
            ? {
                recipientRole: 'Staff' as const,
                recipientRoles: ['Staff'],
              }
            : {}),
        });
        break;
      }

      case 'update_assessment_request_prelim': {
        if (isAuditorRole(user.roles)) {
          return res.status(403).json({ error: 'Auditor accounts have read-only access.' });
        }
        const requestList = ensureAssessmentRequestsList(claim, timestamp);
        const requestedId = String(payload?.requestId || '').trim();
        const targetIdx = requestList.findIndex((r) => r.id === requestedId);
        if (!requestedId || targetIdx < 0) {
          return res.status(400).json({
            error: 'Provide a valid Assessment Request ID.',
          });
        }
        const targetReq = requestList[targetIdx];
        const isTpVehicleReq = isThirdPartyVehicleRequestRecord(targetReq);
        if (targetIdx === 0 && !isTpVehicleReq) {
          return res.status(400).json({
            error: 'Use the standard Preliminary Report form for the primary Insured assessment request, or pass an additional assessment request ID.',
          });
        }
        if (targetReq.status !== 'Approved' && !isExecutive) {
          return res.status(400).json({
            error: 'Assessment Request must be approved before recording Preliminary Report progress.',
          });
        }
        const nextStatus = String(payload?.status || '').trim();
        if (
          nextStatus !== 'Submitted' &&
          nextStatus !== 'Approved' &&
          nextStatus !== 'Rejected'
        ) {
          return res.status(400).json({
            error: 'Preliminary status must be Submitted, Approved, or Rejected.',
          });
        }
        if (nextStatus === 'Submitted') {
          if (
            !hasRole(
              'Surveyor',
              'Surveyor Supervisor',
              'Surveyor Head',
              'Branch Supervisor'
            ) &&
            !isExecutive
          ) {
            return res.status(403).json({
              error: 'Only Technical Survey staff or Supervisor may submit a Preliminary Report.',
            });
          }
          if (isTpVehicleReq && !targetReq.assignedSurveyorId && !hasRole('Surveyor Supervisor', 'Surveyor Head') && !isExecutive) {
            return res.status(400).json({
              error: 'Branch Survey Supervisor must assign a Surveyor before submitting the Preliminary Report.',
            });
          }
          if (
            isTpVehicleReq &&
            targetReq.assignedSurveyorId &&
            targetReq.assignedSurveyorId !== user.id &&
            targetReq.assignedSupervisorId !== user.id &&
            !hasRole('Surveyor Head') &&
            !isExecutive
          ) {
            return res.status(403).json({
              error: `Access denied: only the assigned Surveyor (${targetReq.assignedSurveyorName || 'Surveyor'}) or routed Branch Survey Supervisor may submit this third-party Preliminary Report.`,
            });
          }
        } else {
          if (
            !hasRole('Surveyor Supervisor', 'Branch Supervisor', 'Surveyor Head') &&
            !isExecutive
          ) {
            return res.status(403).json({
              error: 'Only Branch Survey Supervisor or Surveyor Head may approve or reject a Preliminary Report.',
            });
          }
          if (
            isTpVehicleReq &&
            targetReq.assignedSupervisorId &&
            targetReq.assignedSupervisorId !== user.id &&
            !hasRole('Surveyor Head') &&
            !isExecutive
          ) {
            return res.status(403).json({
              error: `Access denied: this third-party request is routed to Branch Survey Supervisor ${targetReq.assignedSupervisorName || ''}.`,
            });
          }
          if (
            nextStatus === 'Approved' &&
            targetReq.preliminaryReport?.preparedById === user.id &&
            !isExecutive
          ) {
            return res.status(403).json({
              error:
                'Separation of duties violation: the Surveyor who prepared the Preliminary Report cannot approve it.',
            });
          }
        }
        const note = String(payload?.note || payload?.findings || '').trim().slice(0, 600);
        if (nextStatus === 'Rejected' && !note) {
          return res.status(400).json({
            error: 'Please enter a reason when rejecting the Preliminary Report.',
          });
        }
        const partsToReplace = Array.isArray(payload?.partsToReplace)
          ? payload.partsToReplace.map((p: unknown) => String(p || '').trim()).filter(Boolean).slice(0, 60)
          : targetReq.preliminaryReport?.partsToReplace || [];
        const partsToRepair = Array.isArray(payload?.partsToRepair)
          ? payload.partsToRepair.map((p: unknown) => String(p || '').trim()).filter(Boolean).slice(0, 60)
          : targetReq.preliminaryReport?.partsToRepair || [];
        const rawEst = payload?.preliminaryEstimateETB;
        const parsedEst =
          rawEst !== undefined && rawEst !== null && String(rawEst).trim() !== ''
            ? Number(rawEst)
            : targetReq.preliminaryReport?.preliminaryEstimateETB;
        if (
          parsedEst !== undefined &&
          (!Number.isFinite(parsedEst) || parsedEst < 0)
        ) {
          return res.status(400).json({
            error: 'Preliminary estimate must be a valid non-negative number.',
          });
        }
        const inspectionDate = String(
          payload?.inspectionDate ||
            targetReq.preliminaryReport?.inspectionDate ||
            new Date().toISOString().slice(0, 10)
        ).trim().slice(0, 40);
        const inspectionLocation = String(
          payload?.inspectionLocation ||
            targetReq.preliminaryReport?.inspectionLocation ||
            claim.form.accidentPlace ||
            ''
        ).trim().slice(0, 180);

        targetReq.preliminaryReportStatus = nextStatus;
        if (note) {
          targetReq.preliminaryReportNote = note;
        }
        targetReq.preliminaryUpdatedByName = user.fullName;
        targetReq.preliminaryUpdatedAt = timestamp;
        if (nextStatus === 'Submitted') {
          targetReq.preliminaryReport = {
            submissionMethod: 'form',
            preparedById: user.id,
            preparedByName: user.fullName,
            preparedByRole: user.roles[0] || 'Surveyor',
            preparedAt: timestamp,
            assessmentType: targetReq.assessmentType,
            branchName: targetReq.preparedByBranchName || claim.branchName,
            inspectionDate,
            ...(inspectionLocation ? { inspectionLocation } : {}),
            thirdPartyPlateNo: targetReq.plateNumber || '',
            vehicleType: targetReq.vehicleOrPropertyType || '',
            partsToReplace,
            partsToRepair,
            findings: note || targetReq.damageSummary || `Preliminary report submitted for ${targetReq.damagedItemLabel}.`,
            ...(parsedEst !== undefined ? { preliminaryEstimateETB: parsedEst } : {}),
            surveyedBy: user.fullName,
            ...(user.fullNameAmharic ? { surveyedByNameAmharic: user.fullNameAmharic } : {}),
            ...(user.titleAmharic ? { surveyedByTitleAmharic: user.titleAmharic } : {}),
            workflowType: 'drivable',
            approvalStatus: 'Pending Branch Supervisor Review',
          };
        } else if (targetReq.preliminaryReport) {
          targetReq.preliminaryReport = {
            ...targetReq.preliminaryReport,
            approvalStatus: nextStatus === 'Approved' ? 'Approved' : 'Rejected',
            ...(nextStatus === 'Approved'
              ? {
                  approvedByUserId: user.id,
                  approvedByName: user.fullName,
                  ...(user.fullNameAmharic ? { approvedByNameAmharic: user.fullNameAmharic } : {}),
                  ...(user.titleAmharic ? { approvedByTitleAmharic: user.titleAmharic } : {}),
                  approvedByRole: resolveMatchedRoleLabel(
                    user.roles,
                    ['Surveyor Supervisor', 'Branch Supervisor', 'Surveyor Head', 'Director', 'Vice Director'],
                    'Surveyor Supervisor'
                  ),
                  approvedAt: timestamp,
                  ...(note ? { approvalNote: note } : {}),
                  checkedBy: user.fullName,
                  ...(user.fullNameAmharic ? { checkedByNameAmharic: user.fullNameAmharic } : {}),
                  ...(user.titleAmharic ? { checkedByTitleAmharic: user.titleAmharic } : {}),
                  approvedBy: user.fullName,
                }
              : {
                  rejectedByUserId: user.id,
                  rejectedByName: user.fullName,
                  rejectedByRole: user.roles[0] || 'Surveyor Supervisor',
                  rejectedAt: timestamp,
                  rejectionReason: note,
                }),
          };
        }
        if (targetIdx === 0 && targetReq.preliminaryReport) {
          claim.preliminaryReport = targetReq.preliminaryReport;
        }
        if (nextStatus === 'Submitted' || nextStatus === 'Approved') {
          upsertClientAssessmentReportDispatch(claim, {
            reportKind: 'request_preliminary',
            assessmentRequestId: targetReq.id,
            partyType: targetReq.partyType,
            damagedItemLabel: targetReq.damagedItemLabel,
            plateNumber: targetReq.plateNumber,
            assessmentType: targetReq.assessmentType,
            jointAssessmentMode: targetReq.jointAssessmentMode,
            reportTitle: `Assessment Report ${targetReq.id} (${targetReq.partyType}) — ${targetReq.damagedItemLabel}`,
            reportStatus: nextStatus === 'Approved' ? 'Approved' : 'Submitted',
            summary:
              note ||
              targetReq.preliminaryReportNote ||
              targetReq.damageSummary ||
              `Preliminary assessment report for ${targetReq.damagedItemLabel} (${targetReq.partyType}) is ${nextStatus.toLowerCase()}.`,
            sentAt: timestamp,
            sentByUserId: user.id,
            sentByName: user.fullName,
            sentByRole: user.roles[0] || 'Staff',
            recipientName: targetReq.ownerOrClaimantName || claim.form.insuredName,
            autoSent: true,
          });
        }
        if (nextStatus === 'Submitted') {
          claim.notifications.unshift({
            id: `notif-${Date.now()}-client-prelim-req`,
            channel: 'In-App',
            eventTitle: 'Amharic Assessment Report Submitted',
            message: `Preliminary Amharic assessment report for ${targetReq.damagedItemLabel}${targetReq.plateNumber ? ` (plate ${targetReq.plateNumber})` : ''} on Claim ${claim.claimNumber || claim.referenceNumber} has been submitted.`,
            timestamp,
            status: 'Delivered',
            actionLabel: 'View Assessment Report',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          });
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Assessment #${targetReq.sequenceNo} Preliminary Report ${nextStatus}`,
          message: `Preliminary report for #${targetReq.sequenceNo} ${targetReq.damagedItemLabel} (${targetReq.partyType}) marked ${nextStatus} by ${user.fullName}${note ? `: ${note}` : '.'}${
            nextStatus === 'Submitted' || nextStatus === 'Approved'
              ? ' Automatically sent to Client Portal.'
              : ''
          }`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Staff',
        });
        break;
      }

      case 'modify_assessment_request': {
        if (!hasRole('Director', 'Vice Director')) {
          return res.status(403).json({
            error:
              'Only Director (or Vice Director) has permission to modify an approved Assessment Request.',
          });
        }
        if (claim.status === 'Closed') {
          return res.status(400).json({
            error: 'Closed claims cannot be modified.',
          });
        }
        if (claim.assessmentRequestStatus !== 'Approved') {
          return res.status(400).json({
            error:
              'Assessment Request must be approved before the Director can modify it.',
          });
        }
        const bidProcessStarted =
          claim.bidInvitationStatus !== 'None' ||
          claim.bids.length > 0 ||
          Boolean(claim.bidCommittee && claim.bidCommittee.status !== 'None') ||
          Boolean(claim.workOrder) ||
          Boolean(claim.jointInvoice);
        if (bidProcessStarted) {
          return res.status(400).json({
            error:
              'Assessment Request cannot be modified after the bid process or repair award has begun.',
          });
        }

        const rawNextType = String(payload?.assessmentType || '').trim();
        if (rawNextType !== 'Joint' && rawNextType !== 'Non-Joint') {
          return res.status(400).json({
            error: 'Select a valid Assessment Type (Joint or Non-Joint).',
          });
        }
        const nextType: 'Joint' | 'Non-Joint' = rawNextType;
        const jointResolved = resolveJointAssessmentSelection(nextType, payload);
        if (!jointResolved.ok) {
          return res.status(400).json({ error: jointResolved.error });
        }
        const remark = String(payload?.remark || '').trim().slice(0, 500);
        if (remark.length < 3) {
          return res.status(400).json({
            error:
              'Provide a modification remark (at least 3 characters) for audit purposes.',
          });
        }
        const nextInvestigationSummary =
          payload?.investigationSummary !== undefined
            ? String(payload.investigationSummary || '').trim().slice(0, 800)
            : claim.investigationSummary || '';

        const fromType: 'Joint' | 'Non-Joint' =
          claim.assessmentType ||
          claim.preliminaryReport?.assessmentType ||
          'Joint';
        const fromJointMode = claim.jointAssessmentMode;
        const fromJointDealerId = claim.jointDealerId;
        const fromJointDealerName = claim.jointDealerName;
        const fromLabel = formatAssessmentModeLabel(
          fromType,
          fromJointMode,
          fromJointDealerName
        );

        claim.assessmentType = nextType;
        if (nextType === 'Joint' && jointResolved.jointAssessmentMode) {
          claim.jointAssessmentMode = jointResolved.jointAssessmentMode;
          if (
            jointResolved.jointAssessmentMode === 'Dealer Joint Assessment' &&
            jointResolved.jointDealerId &&
            jointResolved.jointDealerName
          ) {
            claim.jointDealerId = jointResolved.jointDealerId;
            claim.jointDealerName = jointResolved.jointDealerName;
          } else {
            delete claim.jointDealerId;
            delete claim.jointDealerName;
          }
        } else {
          delete claim.jointAssessmentMode;
          delete claim.jointDealerId;
          delete claim.jointDealerName;
        }
        if (nextInvestigationSummary) {
          claim.investigationSummary = nextInvestigationSummary;
        }

        if (claim.preliminaryReport) {
          const nextPrelim = {
            ...claim.preliminaryReport,
            assessmentType: nextType,
          };
          if (claim.jointAssessmentMode) {
            nextPrelim.jointAssessmentMode = claim.jointAssessmentMode;
          } else {
            delete nextPrelim.jointAssessmentMode;
          }
          if (claim.jointDealerId && claim.jointDealerName) {
            nextPrelim.jointDealerId = claim.jointDealerId;
            nextPrelim.jointDealerName = claim.jointDealerName;
          } else {
            delete nextPrelim.jointDealerId;
            delete nextPrelim.jointDealerName;
          }
          if (claim.form.drivableStatus === 'non_drivable') {
            nextPrelim.workflowType =
              nextType === 'Non-Joint'
                ? 'non_drivable_non_joint'
                : 'non_drivable_joint';
          }
          claim.preliminaryReport = nextPrelim;
        }

        const roleLabel = resolveMatchedRoleLabel(
          user.roles,
          ['Director', 'Vice Director'],
          'Director'
        );
        claim.assessmentRequestModifiedBy = `${user.fullName} (${roleLabel})`;
        claim.assessmentRequestModifiedAt = timestamp;
        claim.assessmentRequestModificationRemark = remark;

        const changeRecord = {
          status: 'Approved' as const,
          fromType,
          toType: nextType,
          ...(fromJointMode ? { fromJointAssessmentMode: fromJointMode } : {}),
          ...(fromJointDealerId ? { fromJointDealerId } : {}),
          ...(fromJointDealerName ? { fromJointDealerName } : {}),
          ...(claim.jointAssessmentMode
            ? { toJointAssessmentMode: claim.jointAssessmentMode }
            : {}),
          ...(claim.jointDealerId
            ? { toJointDealerId: claim.jointDealerId }
            : {}),
          ...(claim.jointDealerName
            ? { toJointDealerName: claim.jointDealerName }
            : {}),
          remark,
          requestedByUserId: user.id,
          requestedByName: user.fullName,
          requestedByRole: roleLabel,
          requestedAt: timestamp,
          approvedByUserId: user.id,
          approvedByName: `${user.fullName} (${roleLabel})`,
          approvedAt: timestamp,
        };
        claim.assessmentTypeChangeRequest = changeRecord;
        claim.assessmentTypeChangeHistory = [
          ...(claim.assessmentTypeChangeHistory || []),
          changeRecord,
        ];

        const toLabel = formatAssessmentModeLabel(
          nextType,
          claim.jointAssessmentMode,
          claim.jointDealerName
        );
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Approved Assessment Request Modified by Director',
          message: `${roleLabel} ${user.fullName} modified the approved Assessment Request (${fromLabel} → ${toLabel}). Remark: ${remark}`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.addAudit(
          user.username,
          user.roles.join(', '),
          claim.form.branchId,
          'DIRECTOR_MODIFIED_ASSESSMENT_REQUEST',
          claim.referenceNumber,
          `${roleLabel} modified approved Assessment Request (${fromLabel} → ${toLabel}). Remark: ${remark}`
        );
        break;
      }

      case 'request_assessment_type_change': {
        const requesterRoles: StaffRole[] = [
          'Claim Adjuster',
          'Surveyor',
          'Surveyor Supervisor',
          'Surveyor Head',
          'Director',
          'Vice Director',
        ];
        if (!hasRole(...requesterRoles) && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Technical Surveyor, Director, or Vice Director may update Assessment Type.',
          });
        }
        if (isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Assessment Type edits can only be done by Director or Vice Director.',
          });
        }
        if (claim.status === 'Closed' && !isExecutive) {
          return res.status(400).json({
            error: 'Closed claims cannot be modified.',
          });
        }
        if (
          claim.bidInvitationStatus !== 'None' ||
          claim.bids.length > 0 ||
          Boolean(claim.bidCommittee && claim.bidCommittee.status !== 'None') ||
          Boolean(claim.workOrder) ||
          Boolean(claim.jointInvoice)
        ) {
          return res.status(400).json({
            error:
              'Assessment Request type cannot be modified after the bid process or repair award has begun.',
          });
        }
        if (
          claim.assessmentRequestStatus === 'None' &&
          !claim.preliminaryReport &&
          !claim.surveyorReportSummary
        ) {
          return res.status(400).json({
            error:
              'Submit an initial Damage Assessment Request before requesting an Assessment Type change.',
          });
        }
        const rawToType = payload?.assessmentType;
        if (rawToType !== 'Joint' && rawToType !== 'Non-Joint') {
          return res.status(400).json({
            error: 'Select a valid Assessment Type (Joint or Non-Joint).',
          });
        }
        const toType: 'Joint' | 'Non-Joint' = rawToType;
        const fromType: 'Joint' | 'Non-Joint' =
          claim.assessmentType ||
          claim.preliminaryReport?.assessmentType ||
          'Joint';
        const jointResolved = resolveJointAssessmentSelection(toType, payload);
        if (!jointResolved.ok) {
          return res.status(400).json({ error: jointResolved.error });
        }
        const sameType = toType === fromType;
        const sameJointDetails =
          toType === 'Non-Joint' ||
          (claim.jointAssessmentMode === jointResolved.jointAssessmentMode &&
            (claim.jointDealerId || '') === (jointResolved.jointDealerId || ''));
        if (sameType && sameJointDetails) {
          return res.status(400).json({
            error:
              fromType === 'Joint'
                ? 'Select a different Assessment Type, Joint Assessment option, or Dealer to request a change.'
                : 'Assessment Type is already set to Non-Joint. Select Joint Assessment to request a change.',
          });
        }
        const remark = String(payload?.remark || '').trim().slice(0, 500);
        if (remark.length < 3) {
          return res.status(400).json({
            error:
              'Provide a remark (at least 3 characters) explaining why the Assessment Type should be changed.',
          });
        }
        const requestedByRole = resolveMatchedRoleLabel(
          user.roles,
          requesterRoles,
          'Staff'
        );
        const fromLabel = formatAssessmentModeLabel(
          fromType,
          claim.jointAssessmentMode,
          claim.jointDealerName
        );
        const toLabel = formatAssessmentModeLabel(
          toType,
          jointResolved.jointAssessmentMode,
          jointResolved.jointDealerName
        );
        const applyDirectExecutiveUpdate =
          isExecutive && payload?.directUpdate === true;
        if (applyDirectExecutiveUpdate) {
          const directRecord = {
            status: 'Approved' as const,
            fromType,
            toType,
            ...(claim.jointAssessmentMode
              ? { fromJointAssessmentMode: claim.jointAssessmentMode }
              : {}),
            ...(claim.jointDealerId ? { fromJointDealerId: claim.jointDealerId } : {}),
            ...(claim.jointDealerName ? { fromJointDealerName: claim.jointDealerName } : {}),
            ...(jointResolved.jointAssessmentMode
              ? { toJointAssessmentMode: jointResolved.jointAssessmentMode }
              : {}),
            ...(jointResolved.jointDealerId
              ? { toJointDealerId: jointResolved.jointDealerId }
              : {}),
            ...(jointResolved.jointDealerName
              ? { toJointDealerName: jointResolved.jointDealerName }
              : {}),
            remark,
            requestedByUserId: user.id,
            requestedByName: user.fullName,
            requestedByRole,
            requestedAt: timestamp,
            approvedByUserId: user.id,
            approvedByName: `${user.fullName} (${requestedByRole})`,
            approvedAt: timestamp,
          };
          claim.assessmentTypeChangeRequest = directRecord;
          claim.assessmentTypeChangeHistory = [
            ...(claim.assessmentTypeChangeHistory || []),
            directRecord,
          ];
          claim.assessmentType = toType;
          if (toType === 'Joint') {
            if (jointResolved.jointAssessmentMode) {
              claim.jointAssessmentMode = jointResolved.jointAssessmentMode;
            }
            if (
              jointResolved.jointAssessmentMode === 'Dealer Joint Assessment' &&
              jointResolved.jointDealerId &&
              jointResolved.jointDealerName
            ) {
              claim.jointDealerId = jointResolved.jointDealerId;
              claim.jointDealerName = jointResolved.jointDealerName;
            } else {
              delete claim.jointDealerId;
              delete claim.jointDealerName;
            }
          } else {
            delete claim.jointAssessmentMode;
            delete claim.jointDealerId;
            delete claim.jointDealerName;
          }
          if (claim.preliminaryReport) {
            const nextPrelim = {
              ...claim.preliminaryReport,
              assessmentType: toType,
            };
            if (claim.jointAssessmentMode) {
              nextPrelim.jointAssessmentMode = claim.jointAssessmentMode;
            } else {
              delete nextPrelim.jointAssessmentMode;
            }
            if (claim.jointDealerId && claim.jointDealerName) {
              nextPrelim.jointDealerId = claim.jointDealerId;
              nextPrelim.jointDealerName = claim.jointDealerName;
            } else {
              delete nextPrelim.jointDealerId;
              delete nextPrelim.jointDealerName;
            }
            claim.preliminaryReport = nextPrelim;
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: `Assessment Type Updated (${toType})`,
            message: `${user.fullName} (${requestedByRole}) updated Assessment Type from ${fromLabel} to ${toLabel}. Remark: ${remark}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }
        claim.assessmentTypeChangeRequest = {
          status: 'Pending Approval',
          fromType,
          toType,
          ...(claim.jointAssessmentMode
            ? { fromJointAssessmentMode: claim.jointAssessmentMode }
            : {}),
          ...(claim.jointDealerId ? { fromJointDealerId: claim.jointDealerId } : {}),
          ...(claim.jointDealerName ? { fromJointDealerName: claim.jointDealerName } : {}),
          ...(jointResolved.jointAssessmentMode
            ? { toJointAssessmentMode: jointResolved.jointAssessmentMode }
            : {}),
          ...(jointResolved.jointDealerId
            ? { toJointDealerId: jointResolved.jointDealerId }
            : {}),
          ...(jointResolved.jointDealerName
            ? { toJointDealerName: jointResolved.jointDealerName }
            : {}),
          remark,
          requestedByUserId: user.id,
          requestedByName: user.fullName,
          requestedByRole,
          requestedAt: timestamp,
        };
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Assessment Type Change Requested',
          message: `${user.fullName} (${requestedByRole}) requested changing Assessment Type from ${fromLabel} to ${toLabel}. Remark: ${remark}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'approve_assessment_type_change': {
        if (!hasRole('Claim Manager') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Claim Manager, Director, or Vice Director may approve or return an Assessment Type change request.',
          });
        }
        if (isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Assessment Type edits can only be done by Director or Vice Director.',
          });
        }
        const changeReq = claim.assessmentTypeChangeRequest;
        if (!changeReq || changeReq.status !== 'Pending Approval') {
          return res.status(400).json({
            error:
              'No pending Assessment Type change request exists for this claim.',
          });
        }
        if (changeReq.requestedByUserId === user.id) {
          return res.status(403).json({
            error:
              'Separation of duties violation: requester cannot approve their own Assessment Type change request (Section 3.4).',
          });
        }

        const decision =
          payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        if (decision === 'Rejected') {
          const rejectionNote = String(
            payload?.note ||
              'Assessment Type change request returned by Claim Manager.'
          )
            .trim()
            .slice(0, 400);
          const rejectedRecord = {
            ...changeReq,
            status: 'Rejected' as const,
            approvedByUserId: user.id,
            approvedByName: user.fullName,
            approvedAt: timestamp,
            rejectionNote,
          };
          claim.assessmentTypeChangeRequest = rejectedRecord;
          claim.assessmentTypeChangeHistory = [
            ...(claim.assessmentTypeChangeHistory || []),
            rejectedRecord,
          ];
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Assessment Type Change Returned',
            message: `Claim Manager ${user.fullName} returned the request to change Assessment Type to ${changeReq.toType}: ${rejectionNote}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }

        const approvedRecord = {
          ...changeReq,
          status: 'Approved' as const,
          approvedByUserId: user.id,
          approvedByName: user.fullName,
          approvedAt: timestamp,
        };
        claim.assessmentTypeChangeRequest = approvedRecord;
        claim.assessmentTypeChangeHistory = [
          ...(claim.assessmentTypeChangeHistory || []),
          approvedRecord,
        ];
        claim.assessmentType = changeReq.toType;
        if (changeReq.toType === 'Joint') {
          if (changeReq.toJointAssessmentMode) {
            claim.jointAssessmentMode = changeReq.toJointAssessmentMode;
          }
          if (
            changeReq.toJointAssessmentMode === 'Dealer Joint Assessment' &&
            changeReq.toJointDealerId &&
            changeReq.toJointDealerName
          ) {
            claim.jointDealerId = changeReq.toJointDealerId;
            claim.jointDealerName = changeReq.toJointDealerName;
          } else {
            delete claim.jointDealerId;
            delete claim.jointDealerName;
          }
        } else {
          delete claim.jointAssessmentMode;
          delete claim.jointDealerId;
          delete claim.jointDealerName;
        }
        if (claim.preliminaryReport) {
          const nextPrelim = {
            ...claim.preliminaryReport,
            assessmentType: changeReq.toType,
          };
          if (claim.jointAssessmentMode) {
            nextPrelim.jointAssessmentMode = claim.jointAssessmentMode;
          } else {
            delete nextPrelim.jointAssessmentMode;
          }
          if (claim.jointDealerId && claim.jointDealerName) {
            nextPrelim.jointDealerId = claim.jointDealerId;
            nextPrelim.jointDealerName = claim.jointDealerName;
          } else {
            delete nextPrelim.jointDealerId;
            delete nextPrelim.jointDealerName;
          }
          if (claim.form.drivableStatus === 'non_drivable') {
            nextPrelim.workflowType =
              changeReq.toType === 'Non-Joint'
                ? 'non_drivable_non_joint'
                : 'non_drivable_joint';
          }
          claim.preliminaryReport = nextPrelim;
        }
        const approvedToLabel = formatAssessmentModeLabel(
          changeReq.toType,
          claim.jointAssessmentMode,
          claim.jointDealerName
        );
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Assessment Type Updated (${changeReq.toType})`,
          message: `Claim Manager ${user.fullName} approved changing Assessment Type to ${approvedToLabel} (Requested by ${changeReq.requestedByName}; Remark: ${changeReq.remark}).`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'assign_supervisor': {
        if (!hasRole('Surveyor Head') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Head Surveyor (Surveyor Head), Director, or Vice Director may assign a Recovery Center Supervisor.',
          });
        }
        if (!isExecutive && !mcmsStore.canAssignSurveyorForClaim(user, claim.form.branchId)) {
          return res.status(403).json({
            error:
              'Access denied: Head Surveyor can only assign supervisors for claims within authorized branch scope.',
          });
        }
        const supRequestList = ensureAssessmentRequestsList(claim, timestamp);
        const supReqId = String(payload?.requestId || '').trim();
        const supTargetIdx = supReqId
          ? supRequestList.findIndex((r) => r.id === supReqId)
          : 0;
        const supTargetReq =
          supTargetIdx >= 0 ? supRequestList[supTargetIdx] : undefined;
        const isPrimarySupAssign = !supReqId || supTargetIdx === 0;
        if (supReqId && !supTargetReq) {
          return res.status(404).json({
            error: `Assessment Request "${supReqId}" was not found on this claim.`,
          });
        }
        if (isPrimarySupAssign && isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Supervisor reassignment can only be done by Director or Vice Director.',
          });
        }
        const supStatus = supTargetReq
          ? supTargetReq.status
          : claim.assessmentRequestStatus;
        if (supStatus !== 'Approved' && !isExecutive) {
          return res.status(400).json({
            error:
              'Assessment Request must be approved by a Claim Manager before assigning a Recovery Center Supervisor.',
          });
        }
        const supPartyType =
          supTargetReq?.partyType || claim.assessmentPartyType || 'Insured';
        if (!isInsuredNonDrivableAddisAbabaCase(claim, supPartyType)) {
          return res.status(400).json({
            error:
              'Recovery Center Supervisor assignment applies only to Insured Non-Drivable vehicles with Towing Destination Addis Ababa.',
          });
        }
        const supervisorUserId = String(payload?.supervisorUserId || '').trim();
        if (!supervisorUserId) {
          return res.status(400).json({
            error: 'Select a Recovery Center Supervisor account to assign.',
          });
        }
        const targetSupervisor = mcmsStore.users.find(
          (u) =>
            u.id === supervisorUserId &&
            u.portalType === 'staff' &&
            u.status === 'Active' &&
            isRecoveryCenterSupervisorCandidate(u, mcmsStore.branches)
        );
        if (!targetSupervisor) {
          return res.status(400).json({
            error:
              'Selected Supervisor must be an active Surveyor Supervisor assigned to Recovery Center.',
          });
        }
        if (supTargetReq) {
          supTargetReq.assignedSupervisorId = targetSupervisor.id;
          supTargetReq.assignedSupervisorUsername = targetSupervisor.username;
          supTargetReq.assignedSupervisorName = targetSupervisor.fullName;
          supTargetReq.assignedSupervisorAt = timestamp;
          supTargetReq.assignedSupervisorBy = user.fullName;
        }
        if (isPrimarySupAssign) {
          claim.assignedSupervisorId = targetSupervisor.id;
          claim.assignedSupervisorUsername = targetSupervisor.username;
          claim.assignedSupervisorName = targetSupervisor.fullName;
          claim.assignedSupervisorAt = timestamp;
          claim.assignedSupervisorBy = user.fullName;
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: supTargetReq
            ? `Recovery Center Supervisor Assigned — Request #${supTargetReq.sequenceNo} (${supTargetReq.partyType})`
            : 'Recovery Center Supervisor Assigned',
          message: `Recovery Center Supervisor ${targetSupervisor.fullName} (${targetSupervisor.username}) assigned${supTargetReq ? ` to #${supTargetReq.sequenceNo} ${supTargetReq.damagedItemLabel}` : ''} by Head Surveyor ${user.fullName}. Ready to assign a Recovery Center Surveyor.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'assign_surveyor': {
        if (!hasRole('Surveyor Head', 'Surveyor Supervisor') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Surveyor Head, Surveyor Supervisor, Director, or Vice Director may assign a Surveyor.',
          });
        }
        if (!isExecutive && !mcmsStore.canAssignSurveyorForClaim(user, claim.form.branchId)) {
          return res.status(403).json({
            error:
              'Access denied: Surveyor Head / Supervisor can only assign surveyors for claims within their authorized branch and sub-branch scope.',
          });
        }
        const assignRequestList = ensureAssessmentRequestsList(claim, timestamp);
        const assignReqId = String(payload?.requestId || '').trim();
        const assignTargetIdx = assignReqId
          ? assignRequestList.findIndex((r) => r.id === assignReqId)
          : 0;
        const assignTargetReq =
          assignTargetIdx >= 0 ? assignRequestList[assignTargetIdx] : undefined;
        const isPrimaryAssign =
          (!assignReqId || assignTargetIdx === 0) &&
          !(
            claim.form.drivableStatus === 'non_drivable' &&
            assignTargetReq?.partyType === 'Third Party'
          );
        if (assignReqId && !assignTargetReq) {
          return res.status(404).json({
            error: `Assessment Request "${assignReqId}" was not found on this claim.`,
          });
        }
        if (isPrimaryAssign && isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Surveyor reassignment can only be done by Director or Vice Director.',
          });
        }
        const assignStatus = assignTargetReq
          ? assignTargetReq.status
          : claim.assessmentRequestStatus;
        if (assignStatus !== 'Approved' && !isExecutive) {
          return res.status(400).json({
            error: 'Assessment Request must be approved by a Claim Manager before assigning a Surveyor.',
          });
        }
        const assignPartyType =
          assignTargetReq?.partyType || claim.assessmentPartyType || 'Insured';
        const isAddisRecoveryFlow = isInsuredNonDrivableAddisAbabaCase(
          claim,
          assignPartyType
        );
        const assignedSupervisorIdForReq = assignTargetReq
          ? assignTargetReq.assignedSupervisorId ||
            (isPrimaryAssign ? claim.assignedSupervisorId : undefined)
          : claim.assignedSupervisorId;

        if (isAddisRecoveryFlow && !isExecutive) {
          if (!assignedSupervisorIdForReq) {
            return res.status(400).json({
              error:
                'Head Surveyor must assign a Recovery Center Supervisor before a Recovery Center Surveyor can be assigned.',
            });
          }
          if (
            !hasRole('Surveyor Supervisor') ||
            !mcmsStore.isRecoveryCenterBranch(user.branchId) ||
            user.id !== assignedSupervisorIdForReq
          ) {
            return res.status(403).json({
              error:
                'For Insured Non-Drivable (Addis Ababa) assessments, only the Recovery Center Supervisor assigned by Head Surveyor may assign a Recovery Center Surveyor.',
            });
          }
        }

        const surveyorUserId = String(payload?.surveyorUserId || '').trim();
        if (!surveyorUserId) {
          return res.status(400).json({ error: 'Select a Surveyor account to assign.' });
        }
        const isDrivableClaimForAssign = claim.form.drivableStatus === 'drivable';
        const targetSurveyor = mcmsStore.users.find(
          (u) =>
            u.id === surveyorUserId &&
            u.portalType === 'staff' &&
            u.status === 'Active' &&
            (isAddisRecoveryFlow
              ? isRecoveryCenterSurveyorCandidate(u, mcmsStore.branches)
              : u.roles.includes('Surveyor') ||
                u.roles.includes('Surveyor Supervisor') ||
                u.roles.includes('Surveyor Head') ||
                (isDrivableClaimForAssign && u.roles.includes('Branch Supervisor')))
        );
        if (!targetSurveyor) {
          return res.status(400).json({
            error: isAddisRecoveryFlow
              ? 'For Insured Non-Drivable (Addis Ababa) assessments, only active Surveyors from Recovery Center may be assigned.'
              : 'Selected active Surveyor account was not found.',
          });
        }
        const targetVisibilityMode =
          mcmsStore.getStaffClaimVisibilityMode(targetSurveyor);
        if (
          (targetVisibilityMode === 'recovery_center_technical_insured' ||
            mcmsStore.isRecoveryCenterBranch(targetSurveyor.branchId)) &&
          assignPartyType !== 'Insured'
        ) {
          return res.status(400).json({
            error:
              'Recovery Center staff cannot be assigned to third-party assessment requests.',
          });
        }
        if (
          isThirdPartyVehicleRequestRecord(assignTargetReq) &&
          assignTargetReq?.assignedSupervisorId &&
          assignTargetReq.assignedSupervisorId !== user.id &&
          !hasRole('Surveyor Head') &&
          !isExecutive
        ) {
          return res.status(403).json({
            error: `Access denied: this third-party vehicle assessment request is routed to Branch Survey Supervisor ${assignTargetReq.assignedSupervisorName || ''}.`,
          });
        }
        if (
          targetVisibilityMode === 'technic_center_technical_towing' &&
          assignStatus === 'Approved' &&
          !mcmsStore.canStaffUserAccessClaimLifecycle(targetSurveyor, claim).allowed
        ) {
          return res.status(400).json({
            error:
              'Technical staff in Technic Center can only be assigned once towing has been requested for this claim.',
          });
        }
        if (
          !isExecutive &&
          (hasRole('Surveyor Head') || hasRole('Surveyor Supervisor')) &&
          (!user.branchId || targetSurveyor.branchId !== user.branchId)
        ) {
          return res.status(403).json({
            error:
              'Surveyor Head and Surveyor Supervisor can only assign surveyors under their own branch.',
          });
        }
        const actorHasHeadOfficeScope =
          isExecutive || mcmsStore.hasHeadOfficeSurveyScope(user);
        if (
          !isExecutive &&
          !targetSurveyor.crossBranchAccess &&
          !mcmsStore.isAdminUser(targetSurveyor) &&
          !mcmsStore.hasBranchScopeAccess(targetSurveyor, claim.form.branchId) &&
          !(actorHasHeadOfficeScope && mcmsStore.isHeadOfficeBranch(targetSurveyor.branchId))
        ) {
          return res.status(400).json({
            error:
              'Selected Surveyor belongs to another branch and does not have sub-branch, cross-branch, or Head Office assignment access.',
          });
        }
        if (assignTargetReq) {
          if (
            isThirdPartyVehicleRequestRecord(assignTargetReq) &&
            !assignTargetReq.assignedSupervisorId &&
            hasRole('Surveyor Supervisor', 'Surveyor Head')
          ) {
            assignTargetReq.assignedSupervisorId = user.id;
            assignTargetReq.assignedSupervisorUsername = user.username;
            assignTargetReq.assignedSupervisorName = user.fullName;
            assignTargetReq.assignedSupervisorAt = timestamp;
            assignTargetReq.assignedSupervisorBy = user.fullName;
          }
          assignTargetReq.assignedSurveyorId = targetSurveyor.id;
          assignTargetReq.assignedSurveyorUsername = targetSurveyor.username;
          assignTargetReq.assignedSurveyorName = targetSurveyor.fullName;
          assignTargetReq.assignedSurveyorAt = timestamp;
          assignTargetReq.assignedSurveyorBy = user.fullName;
        }
        if (isPrimaryAssign) {
          claim.assignedSurveyorId = targetSurveyor.id;
          claim.assignedSurveyorUsername = targetSurveyor.username;
          claim.assignedSurveyorName = targetSurveyor.fullName;
          claim.assignedSurveyorAt = timestamp;
          claim.assignedSurveyorBy = user.fullName;
        }
        if (Array.isArray(claim.assessmentApprovalAcknowledgedByUserIds)) {
          claim.assessmentApprovalAcknowledgedByUserIds =
            claim.assessmentApprovalAcknowledgedByUserIds.filter(
              (id) => id !== targetSurveyor.id
            );
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: assignTargetReq
            ? `Surveyor Assigned — Request #${assignTargetReq.sequenceNo} (${assignTargetReq.partyType})`
            : 'Surveyor Assigned',
          message: `Surveyor ${targetSurveyor.fullName} (${targetSurveyor.username}) assigned${assignTargetReq ? ` to #${assignTargetReq.sequenceNo} ${assignTargetReq.damagedItemLabel}` : ''} by ${user.fullName}. Technical assessment ready.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'acknowledge_assessment_notification': {
        const isTechTeamMember =
          user.userGroup === 'Technical' ||
          hasRole(
            'Surveyor Head',
            'Surveyor Supervisor',
            'Surveyor',
            'Garage Supervisor'
          );
        if (!isTechTeamMember && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Technical Team members may acknowledge approved assessment notifications.',
          });
        }
        if (claim.assessmentRequestStatus !== 'Approved') {
          return res.status(400).json({
            error: 'Assessment Request has not been approved on this claim yet.',
          });
        }
        const ackSet = new Set(
          claim.assessmentApprovalAcknowledgedByUserIds || []
        );
        ackSet.add(user.id);
        claim.assessmentApprovalAcknowledgedByUserIds = Array.from(ackSet);
        break;
      }

      case 'submit_preliminary_report': {
        const isDrivableVehicle = claim.form.drivableStatus === 'drivable';
        const canConductAsBranchSupervisor =
          isDrivableVehicle && hasRole('Branch Supervisor');
        if (
          !hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head') &&
          !canConductAsBranchSupervisor &&
          !isExecutive
        ) {
          return res.status(403).json({
            error: isDrivableVehicle
              ? 'Requires Technical Survey, Branch Supervisor, Director, or Vice Director role.'
              : 'Requires Technical Survey, Director, or Vice Director role.',
          });
        }
        if (isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Preliminary Survey Report edits can only be done by Director or Vice Director.',
          });
        }
        const supervisorSelfConductDrivable =
          isDrivableVehicle &&
          claim.assessmentRequestStatus === 'Approved' &&
          isDrivableAssessmentSupervisorRole(user.roles);
        if (
          !claim.assignedSurveyorId &&
          !supervisorSelfConductDrivable &&
          !isExecutive
        ) {
          return res.status(400).json({
            error: 'A Surveyor must be assigned before preparing a preliminary survey report.',
          });
        }
        if (!claim.assignedSurveyorId && supervisorSelfConductDrivable) {
          claim.assignedSurveyorId = user.id;
          claim.assignedSurveyorUsername = user.username;
          claim.assignedSurveyorName = user.fullName;
          claim.assignedSurveyorAt = claim.assignedSurveyorAt || timestamp;
          claim.assignedSurveyorBy = claim.assignedSurveyorBy || user.fullName;
        }
        const submissionMethod = payload?.submissionMethod === 'pdf' ? 'pdf' : 'form';
        const assessmentType =
          claim.assessmentType ||
          (payload?.assessmentType === 'Non-Joint' ? 'Non-Joint' : 'Joint');
        const sanitizePartsList = (raw: unknown): string[] =>
          Array.isArray(raw)
            ? raw
                .map((item) => String(item || '').trim())
                .filter(Boolean)
                .slice(0, 60)
            : [];
        const partsToReplace = sanitizePartsList(payload?.partsToReplace);
        const partsToRepair = sanitizePartsList(payload?.partsToRepair);
        const branchName = String(payload?.branchName || '').trim().slice(0, 160);
        if (branchName.length < 2) {
          return res.status(400).json({
            error: 'Branch Name is required when preparing the Preliminary Assessment Report.',
          });
        }
        const districtLabel =
          String(payload?.districtLabel || '').trim().slice(0, 160) || branchName;
        const insuredPlateNo = String(
          payload?.insuredPlateNo || claim.form.plateNumber || ''
        ).trim();
        const vehicleType = String(
          payload?.vehicleType || claim.form.vehicleMake || ''
        ).trim();
        const thirdPartyPlateNo = String(payload?.thirdPartyPlateNo || '').trim();
        const chassisNo = String(
          payload?.chassisNo || claim.underwritingDetails?.chassisNo || ''
        ).trim();
        const claimFileNo = String(
          payload?.claimFileNo || claim.claimNumber || claim.referenceNumber || ''
        ).trim();
        const yearOfManufacture = String(
          payload?.yearOfManufacture || claim.form.vehicleYear || ''
        ).trim();
        const surveyedBy = String(payload?.surveyedBy || user.fullName).trim();
        const surveyedByNameAmharic = String(
          payload?.surveyedByNameAmharic || user.fullNameAmharic || ''
        ).trim();
        const surveyedByTitleAmharic = String(
          payload?.surveyedByTitleAmharic || user.titleAmharic || ''
        ).trim();
        const surveyedBySignature = String(payload?.surveyedBySignature || '').trim();
        const checkedBy = String(payload?.checkedBy || '').trim();
        const checkedByNameAmharic = String(payload?.checkedByNameAmharic || '').trim();
        const checkedByTitleAmharic = String(payload?.checkedByTitleAmharic || '').trim();
        const checkedBySignature = String(payload?.checkedBySignature || '').trim();
        const approvedBy = String(payload?.approvedBy || '').trim();
        const approvedByNameAmharic = String(payload?.approvedByNameAmharic || '').trim();
        const approvedByTitleAmharic = String(payload?.approvedByTitleAmharic || '').trim();
        const approvedBySignature = String(payload?.approvedBySignature || '').trim();

        const preparedByIsSupervisor = isDrivableAssessmentSupervisorRole(user.roles);
        const preparedByRole = resolveMatchedRoleLabel(
          user.roles,
          [
            'Branch Supervisor',
            'Surveyor Supervisor',
            'Surveyor Head',
            'Surveyor',
            'Director',
            'Vice Director',
          ],
          user.roles[0] || 'Surveyor'
        );
        const prelimWorkflowType = isDrivableVehicle
          ? ('drivable' as const)
          : assessmentType === 'Non-Joint'
          ? ('non_drivable_non_joint' as const)
          : ('non_drivable_joint' as const);
        const initialApprovalStatus = isDrivableVehicle
          ? ('Pending Branch Supervisor Review' as const)
          : ('Pending Surveyor Supervisor Verification' as const);

        let findings = String(payload?.findings || '').trim();
        const recommendedScope = String(payload?.recommendedScope || '').trim();
        const inspectionDate = String(payload?.inspectionDate || '').trim();
        const inspectionLocation = String(payload?.inspectionLocation || '').trim();
        const rawEst = payload?.preliminaryEstimateETB;
        const hasEstimate =
          rawEst !== undefined && rawEst !== null && String(rawEst).trim() !== '';
        const parsedEstimate = hasEstimate ? Number(rawEst) : undefined;
        if (
          hasEstimate &&
          (parsedEstimate === undefined || !Number.isFinite(parsedEstimate) || parsedEstimate < 0)
        ) {
          return res.status(400).json({
            error: 'Preliminary estimate must be a valid non-negative number.',
          });
        }

        const sheetHeaderFields = {
          branchName,
          ...(districtLabel ? { districtLabel } : {}),
          ...(insuredPlateNo ? { insuredPlateNo } : {}),
          ...(vehicleType ? { vehicleType } : {}),
          ...(thirdPartyPlateNo ? { thirdPartyPlateNo } : {}),
          ...(chassisNo ? { chassisNo } : {}),
          ...(claimFileNo ? { claimFileNo } : {}),
          ...(yearOfManufacture ? { yearOfManufacture } : {}),
          ...(partsToReplace.length > 0 ? { partsToReplace } : {}),
          ...(partsToRepair.length > 0 ? { partsToRepair } : {}),
          ...(surveyedBy ? { surveyedBy } : {}),
          ...(surveyedByNameAmharic ? { surveyedByNameAmharic } : {}),
          ...(surveyedByTitleAmharic ? { surveyedByTitleAmharic } : {}),
          ...(surveyedBySignature ? { surveyedBySignature } : {}),
          ...(checkedBy ? { checkedBy } : {}),
          ...(checkedByNameAmharic ? { checkedByNameAmharic } : {}),
          ...(checkedByTitleAmharic ? { checkedByTitleAmharic } : {}),
          ...(checkedBySignature ? { checkedBySignature } : {}),
          ...(approvedBy ? { approvedBy } : {}),
          ...(approvedByNameAmharic ? { approvedByNameAmharic } : {}),
          ...(approvedByTitleAmharic ? { approvedByTitleAmharic } : {}),
          ...(approvedBySignature ? { approvedBySignature } : {}),
        };

        if (submissionMethod === 'pdf') {
          const pdfRaw = payload?.pdfFile as
            | { name?: unknown; size?: unknown; dataUrl?: unknown }
            | undefined;
          const pdfName = String(pdfRaw?.name || '').trim();
          const pdfSize = Number(pdfRaw?.size || 0);
          const pdfDataUrl = String(pdfRaw?.dataUrl || '').trim();
          if (
            !pdfName ||
            !pdfName.toLowerCase().endsWith('.pdf') ||
            !pdfDataUrl.startsWith('data:application/pdf;base64,')
          ) {
            return res.status(400).json({
              error: 'Attach a valid PDF preliminary report file (.pdf).',
            });
          }
          if (!Number.isFinite(pdfSize) || pdfSize <= 0 || pdfSize > 5 * 1024 * 1024) {
            return res.status(400).json({
              error: 'Attached PDF preliminary report must be 5 MB or smaller.',
            });
          }
          claim.preliminaryReport = {
            submissionMethod: 'pdf',
            preparedById: user.id,
            preparedByName: user.fullName,
            preparedByRole,
            preparedByIsSupervisor,
            preparedAt: timestamp,
            assessmentType,
            workflowType: prelimWorkflowType,
            approvalStatus: initialApprovalStatus,
            ...(assessmentType === 'Joint' && claim.jointAssessmentMode
              ? { jointAssessmentMode: claim.jointAssessmentMode }
              : {}),
            ...(assessmentType === 'Joint' &&
            claim.jointAssessmentMode === 'Dealer Joint Assessment' &&
            claim.jointDealerId &&
            claim.jointDealerName
              ? {
                  jointDealerId: claim.jointDealerId,
                  jointDealerName: claim.jointDealerName,
                }
              : {}),
            ...(inspectionDate ? { inspectionDate } : {}),
            ...(inspectionLocation ? { inspectionLocation } : {}),
            ...sheetHeaderFields,
            ...(findings ? { findings } : {}),
            ...(recommendedScope ? { recommendedScope } : {}),
            ...(parsedEstimate !== undefined ? { preliminaryEstimateETB: parsedEstimate } : {}),
            pdfFile: {
              name: pdfName,
              size: pdfSize,
              dataUrl: pdfDataUrl,
            },
          };
        } else {
          if (partsToReplace.length === 0 && partsToRepair.length === 0 && findings.length < 3) {
            return res.status(400).json({
              error:
                'Add at least one item under Parts to be Replaced / Repaired or enter preliminary findings.',
            });
          }
          if (!findings) {
            findings = `Parts to replace (${partsToReplace.length}); parts to repair (${partsToRepair.length}).`;
          }
          claim.preliminaryReport = {
            submissionMethod: 'form',
            preparedById: user.id,
            preparedByName: user.fullName,
            preparedByRole,
            preparedByIsSupervisor,
            preparedAt: timestamp,
            assessmentType,
            workflowType: prelimWorkflowType,
            approvalStatus: initialApprovalStatus,
            ...(assessmentType === 'Joint' && claim.jointAssessmentMode
              ? { jointAssessmentMode: claim.jointAssessmentMode }
              : {}),
            ...(assessmentType === 'Joint' &&
            claim.jointAssessmentMode === 'Dealer Joint Assessment' &&
            claim.jointDealerId &&
            claim.jointDealerName
              ? {
                  jointDealerId: claim.jointDealerId,
                  jointDealerName: claim.jointDealerName,
                }
              : {}),
            inspectionDate: inspectionDate || new Date().toISOString().slice(0, 10),
            inspectionLocation:
              inspectionLocation ||
              (claim.readyForAssessment
                ? claim.readyForAssessment.locationType === 'Other'
                  ? claim.readyForAssessment.locationDetail
                  : claim.readyForAssessment.locationDetail
                  ? `Inside Garage (${claim.readyForAssessment.locationDetail})`
                  : 'Inside Garage'
                : undefined) ||
              claim.handoverDetails?.storageLocation ||
              claim.form.accidentPlace,
            ...sheetHeaderFields,
            findings,
            ...(recommendedScope ? { recommendedScope } : {}),
            ...(parsedEstimate !== undefined ? { preliminaryEstimateETB: parsedEstimate } : {}),
          };
        }

        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const isThreeStepAddisNonJointPrelim = isNonDrivableNonJointAddisAbabaCase({
          form: claim.form,
          assessmentType,
          preliminaryReport: claim.preliminaryReport,
        });
        const prelimNextActorText = isDrivableVehicle
          ? preparedByIsSupervisor
            ? 'Conducted by Supervisor — authorized for Supervisor approval.'
            : 'Routed to Branch Supervisor for review and approval.'
          : isThreeStepAddisNonJointPrelim
          ? 'Routed to Surveyor Supervisor for checking, then Surveyor Head for final approval.'
          : 'Routed to Surveyor Supervisor / Survey Head for approval.';
        const primaryReqForPrelim = claim.assessmentRequests?.[0];
        if (primaryReqForPrelim) {
          primaryReqForPrelim.preliminaryReportStatus = 'Submitted';
          primaryReqForPrelim.preliminaryUpdatedByName = user.fullName;
          primaryReqForPrelim.preliminaryUpdatedAt = timestamp;
        }
        upsertClientAssessmentReportDispatch(claim, {
          reportKind: 'preliminary',
          assessmentRequestId: primaryReqForPrelim?.id || 'AR-1',
          partyType:
            primaryReqForPrelim?.partyType || claim.assessmentPartyType || 'Insured',
          damagedItemLabel:
            primaryReqForPrelim?.damagedItemLabel || 'Insured Vehicle',
          plateNumber: primaryReqForPrelim?.plateNumber || claim.form.plateNumber,
          assessmentType,
          jointAssessmentMode: claim.jointAssessmentMode,
          reportTitle: formatPreliminaryReportDispatchTitle(claim, mcmsStore.branches),
          reportStatus: initialApprovalStatus,
          summary:
            submissionMethod === 'pdf'
              ? `Attached Preliminary Survey Report PDF (${claim.preliminaryReport.pdfFile?.name || 'report.pdf'}).`
              : claim.preliminaryReport.findings ||
                'Preliminary motor vehicle damage assessment submitted.',
          hasPreliminaryPdf: submissionMethod === 'pdf',
          hasPreliminaryForm: submissionMethod === 'form',
          sentAt: timestamp,
          sentByUserId: user.id,
          sentByName: user.fullName,
          sentByRole: preparedByRole,
          recipientName:
            primaryReqForPrelim?.ownerOrClaimantName || claim.form.insuredName,
          autoSent: true,
        });
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-prelim`,
            channel: 'In-App',
            eventTitle: 'Amharic Assessment Report Submitted',
            message: `Preliminary Amharic assessment report for Claim ${claim.claimNumber || claim.referenceNumber} (plate ${insuredPlateNo || claim.form.plateNumber}) has been submitted and is available to view in your Client Tracker.`,
            timestamp,
            status: 'Delivered',
            actionLabel: 'View Assessment Report',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Preliminary Assessment Report Submitted & Sent to Client',
            message:
              submissionMethod === 'pdf'
                ? `Preliminary survey PDF (${claim.preliminaryReport.pdfFile?.name}) for Branch "${branchName}" prepared by ${user.fullName} and sent to the Client Portal. ${prelimNextActorText}`
                : `Preliminary survey form for Branch "${branchName}" prepared by ${user.fullName} and sent to the Client Portal. ${prelimNextActorText}`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'verify_preliminary_report': {
        if (!claim.preliminaryReport) {
          return res.status(400).json({
            error: 'No Preliminary Assessment Report has been submitted yet.',
          });
        }
        if (isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Preliminary Survey Report edits can only be done by Director or Vice Director.',
          });
        }
        if (!hasRole('Surveyor Supervisor', 'Surveyor Head') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Surveyor Supervisor or Surveyor Head (or Director / Vice Director) may review and approve a non-drivable Preliminary Assessment Report.',
          });
        }
        const prelim = claim.preliminaryReport;
        const isNonDrivablePrelim =
          claim.form.drivableStatus === 'non_drivable' ||
          prelim.workflowType === 'non_drivable_non_joint' ||
          prelim.workflowType === 'non_drivable_joint';
        if (!isNonDrivablePrelim) {
          return res.status(400).json({
            error:
              'Surveyor Supervisor approval applies to non-drivable vehicle Preliminary Assessment Reports.',
          });
        }
        const requiresThreeStepAddisApproval = isNonDrivableNonJointAddisAbabaCase({
          form: claim.form,
          assessmentType: prelim.assessmentType || claim.assessmentType,
          preliminaryReport: prelim,
        });
        if (requiresThreeStepAddisApproval) {
          if (!hasRole('Surveyor Supervisor') && !isExecutive) {
            return res.status(403).json({
              error:
                'For Non-Drivable Non-Joint claims at Addis Ababa holding yard, the Preliminary Report must be checked by a Surveyor Supervisor before Surveyor Head approval.',
            });
          }
          if (prelim.approvalStatus !== 'Pending Surveyor Supervisor Verification') {
            return res.status(400).json({
              error:
                prelim.approvalStatus === 'Pending Technical Head Approval'
                  ? 'This Preliminary Report has already been checked by a Surveyor Supervisor and is awaiting Surveyor Head approval.'
                  : `Preliminary report is currently "${prelim.approvalStatus}" and cannot be checked now.`,
            });
          }
          if (prelim.preparedById === user.id && !isExecutive) {
            return res.status(403).json({
              error:
                'Separation of duties violation: preparer cannot check their own Preliminary Assessment Report.',
            });
          }
          const verificationNote = String(payload?.note || '').trim().slice(0, 500);
          const checkerSig = String(payload?.signature || '').trim().slice(0, 120);
          const matchedRoleForCheck = resolveMatchedRoleLabel(
            user.roles,
            ['Surveyor Supervisor', 'Director', 'Vice Director'],
            'Surveyor Supervisor'
          );
          claim.preliminaryReport = {
            ...prelim,
            workflowType: 'non_drivable_non_joint',
            approvalStatus: 'Pending Technical Head Approval',
            verifiedByUserId: user.id,
            verifiedByName: user.fullName,
            verifiedByRole: matchedRoleForCheck,
            verifiedAt: timestamp,
            ...(verificationNote ? { verificationNote } : {}),
            checkedBy: prelim.checkedBy || user.fullName,
            ...(user.fullNameAmharic
              ? {
                  checkedByNameAmharic:
                    prelim.checkedByNameAmharic || user.fullNameAmharic,
                }
              : {}),
            ...(user.titleAmharic
              ? {
                  checkedByTitleAmharic:
                    prelim.checkedByTitleAmharic || user.titleAmharic,
                }
              : {}),
            ...(checkerSig ? { checkedBySignature: checkerSig } : {}),
          };
          if (claim.assessmentRequests && claim.assessmentRequests.length > 0) {
            claim.assessmentRequests[0].preliminaryReportStatus = 'Submitted';
            claim.assessmentRequests[0].preliminaryUpdatedByName = user.fullName;
            claim.assessmentRequests[0].preliminaryUpdatedAt = timestamp;
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Preliminary Report Checked — Sent to Surveyor Head',
            message: `Non-Drivable Non-Joint (Addis Ababa) Preliminary Report for Branch "${prelim.branchName || claim.branchName}" checked by Surveyor Supervisor ${user.fullName} and routed to Surveyor Head for final approval.${verificationNote ? ` Remark: "${verificationNote}"` : ''}`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          });
          break;
        }
        if (
          prelim.approvalStatus &&
          prelim.approvalStatus !== 'Pending Surveyor Supervisor Verification' &&
          prelim.approvalStatus !== 'Pending Technical Head Approval'
        ) {
          return res.status(400).json({
            error: `Preliminary report is currently "${prelim.approvalStatus}" and cannot be approved now.`,
          });
        }
        if (prelim.preparedById === user.id && !isExecutive) {
          return res.status(403).json({
            error:
              'Separation of duties violation: preparer cannot approve their own Preliminary Assessment Report.',
          });
        }
        const verificationNote = String(payload?.note || '').trim().slice(0, 500);
        const checkerSig = String(payload?.signature || '').trim().slice(0, 120);
        const resolvedWorkflowType =
          prelim.workflowType === 'non_drivable_non_joint' ||
          prelim.workflowType === 'non_drivable_joint'
            ? prelim.workflowType
            : prelim.assessmentType === 'Non-Joint'
            ? ('non_drivable_non_joint' as const)
            : ('non_drivable_joint' as const);
        const matchedRoleForApprove = resolveMatchedRoleLabel(
          user.roles,
          ['Surveyor Supervisor', 'Surveyor Head', 'Director', 'Vice Director'],
          'Surveyor Supervisor'
        );
        claim.preliminaryReport = {
          ...prelim,
          workflowType: resolvedWorkflowType,
          approvalStatus: 'Approved',
          verifiedByUserId: user.id,
          verifiedByName: user.fullName,
          verifiedByRole: matchedRoleForApprove,
          verifiedAt: timestamp,
          approvedByUserId: user.id,
          approvedByName: user.fullName,
          approvedByRole: matchedRoleForApprove,
          approvedAt: timestamp,
          ...(verificationNote
            ? { verificationNote, approvalNote: verificationNote }
            : {}),
          checkedBy: prelim.checkedBy || user.fullName,
          ...(user.fullNameAmharic
            ? {
                checkedByNameAmharic:
                  prelim.checkedByNameAmharic || user.fullNameAmharic,
                approvedByNameAmharic:
                  prelim.approvedByNameAmharic || user.fullNameAmharic,
              }
            : {}),
          ...(user.titleAmharic
            ? {
                checkedByTitleAmharic:
                  prelim.checkedByTitleAmharic || user.titleAmharic,
                approvedByTitleAmharic:
                  prelim.approvedByTitleAmharic || user.titleAmharic,
              }
            : {}),
          approvedBy: prelim.approvedBy || user.fullName,
          ...(checkerSig ? { checkedBySignature: checkerSig } : {}),
        };
        if (claim.assessmentRequests && claim.assessmentRequests.length > 0) {
          claim.assessmentRequests[0].preliminaryReportStatus = 'Approved';
          claim.assessmentRequests[0].preliminaryUpdatedByName = user.fullName;
          claim.assessmentRequests[0].preliminaryUpdatedAt = timestamp;
        }
        if (!claim.surveyorReportSummary) {
          claim.surveyorReportSummary =
            prelim.findings ||
            (prelim.submissionMethod === 'pdf'
              ? `Approved Preliminary Survey Report PDF (${prelim.pdfFile?.name || 'report.pdf'}).`
              : 'Preliminary damage assessment approved.');
        }
        if (
          prelim.preliminaryEstimateETB !== undefined &&
          prelim.preliminaryEstimateETB > 0 &&
          !claim.assessmentAmountETB
        ) {
          claim.assessmentAmountETB = prelim.preliminaryEstimateETB;
        }
        const isVerifiedPrelimJoint = prelim.assessmentType === 'Joint';
        if (isVerifiedPrelimJoint) {
          claim.clientApprovalPending = false;
          if (claim.status === 'Pending Client Action' || claim.status === 'Open') {
            claim.status = 'In Progress';
          }
        } else if (claim.clientFeedbackStatus !== 'Approved') {
          claim.clientApprovalPending = true;
          claim.status = 'Pending Client Action';
        }
        const primaryReqVerified = claim.assessmentRequests?.[0];
        upsertClientAssessmentReportDispatch(claim, {
          reportKind: 'preliminary',
          assessmentRequestId: primaryReqVerified?.id || 'AR-1',
          partyType:
            primaryReqVerified?.partyType || claim.assessmentPartyType || 'Insured',
          damagedItemLabel:
            primaryReqVerified?.damagedItemLabel || 'Insured Vehicle',
          plateNumber: primaryReqVerified?.plateNumber || claim.form.plateNumber,
          assessmentType: claim.preliminaryReport.assessmentType,
          jointAssessmentMode:
            claim.preliminaryReport.jointAssessmentMode || claim.jointAssessmentMode,
          reportTitle: formatPreliminaryReportDispatchTitle(claim, mcmsStore.branches, {
            approved: true,
          }),
          reportStatus: isVerifiedPrelimJoint ? 'Approved (Notification Only)' : 'Approved',
          summary:
            claim.preliminaryReport.submissionMethod === 'pdf'
              ? `Approved Preliminary Survey Report PDF (${claim.preliminaryReport.pdfFile?.name || 'report.pdf'}).`
              : claim.preliminaryReport.findings ||
                'Approved preliminary motor vehicle damage assessment report.',
          hasPreliminaryPdf: claim.preliminaryReport.submissionMethod === 'pdf',
          hasPreliminaryForm: claim.preliminaryReport.submissionMethod === 'form',
          sentAt: timestamp,
          sentByUserId: user.id,
          sentByName: user.fullName,
          sentByRole: matchedRoleForApprove,
          recipientName:
            primaryReqVerified?.ownerOrClaimantName || claim.form.insuredName,
          ...(verificationNote ? { note: verificationNote } : {}),
          autoSent: true,
          ...(isVerifiedPrelimJoint ? { notificationOnly: true } : {}),
        });
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: isVerifiedPrelimJoint
            ? 'Preliminary Assessment Report Approved — Client Notified (No Approval Needed)'
            : 'Preliminary Assessment Report Approved & Sent to Client',
          message: isVerifiedPrelimJoint
            ? `Preliminary Assessment Report (Joint Assessment, Branch: ${prelim.branchName || claim.branchName}) approved by ${user.fullName}. Client notified for information only — no client approval required.`
            : `Preliminary Assessment Report (Branch: ${prelim.branchName || claim.branchName}) approved by ${user.fullName} and dispatched to the Client Portal.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'approve_preliminary_report': {
        if (!claim.preliminaryReport) {
          return res.status(400).json({
            error: 'No Preliminary Assessment Report has been submitted yet.',
          });
        }
        if (isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Preliminary Survey Report edits can only be done by Director or Vice Director.',
          });
        }
        const prelim = claim.preliminaryReport;
        if (prelim.approvalStatus === 'Approved') {
          return res.status(400).json({
            error: 'Preliminary Assessment Report is already approved.',
          });
        }
        if (prelim.approvalStatus === 'Rejected') {
          return res.status(400).json({
            error:
              'Preliminary Assessment Report was rejected. Surveyor must revise and resubmit it first.',
          });
        }
        const isPrimaryTpVehiclePrelim = isThirdPartyVehicleRequestRecord(
          claim.assessmentRequests?.[0]
        );
        const isDrivableReport =
          prelim.workflowType === 'drivable' ||
          claim.form.drivableStatus === 'drivable' ||
          isPrimaryTpVehiclePrelim;
        if (isDrivableReport) {
          const isSelfPrepared = prelim.preparedById === user.id;
          const isSupervisorActor = isDrivableAssessmentSupervisorRole(user.roles);
          if (isSelfPrepared) {
            if ((!isSupervisorActor && !isExecutive) || isPrimaryTpVehiclePrelim) {
              if (!isExecutive) {
                return res.status(403).json({
                  error:
                    'A Surveyor is not permitted to approve their own assessment; it must be reviewed and approved by the Branch Survey Supervisor.',
                });
              }
            }
          } else {
            const allowedDrivableSupervisor = isPrimaryTpVehiclePrelim
              ? hasRole('Surveyor Supervisor', 'Branch Supervisor', 'Surveyor Head') || isExecutive
              : hasRole('Branch Supervisor', 'Surveyor Supervisor', 'Surveyor Head') || isExecutive;
            if (!allowedDrivableSupervisor) {
              return res.status(403).json({
                error: isPrimaryTpVehiclePrelim
                  ? 'Only Branch Survey Supervisor or Surveyor Head (or Director / Vice Director) may review and approve this Third-Party Vehicle Preliminary Assessment Report.'
                  : 'Only Branch Supervisor (or Director / Vice Director) may review and approve another assessor’s drivable vehicle Preliminary Assessment Report.',
              });
            }
          }
        } else {
          const requiresThreeStepAddisApproval =
            isNonDrivableNonJointAddisAbabaCase({
              form: claim.form,
              assessmentType: prelim.assessmentType || claim.assessmentType,
              preliminaryReport: prelim,
            });
          if (requiresThreeStepAddisApproval) {
            if (!hasRole('Surveyor Head') && !isExecutive) {
              return res.status(403).json({
                error:
                  'For Non-Drivable Non-Joint claims at Addis Ababa holding yard, final approval must be granted by the Surveyor Head (after Surveyor Supervisor check).',
              });
            }
            if (
              prelim.approvalStatus !== 'Pending Technical Head Approval' &&
              !isExecutive
            ) {
              return res.status(400).json({
                error:
                  'This Non-Drivable Non-Joint (Addis Ababa) Preliminary Report must be checked by a Surveyor Supervisor before Surveyor Head approval.',
              });
            }
            if (prelim.preparedById === user.id && !isExecutive) {
              return res.status(403).json({
                error:
                  'Separation of duties violation: preparer cannot approve their own Preliminary Assessment Report.',
              });
            }
            if (prelim.verifiedByUserId === user.id && !isExecutive) {
              return res.status(403).json({
                error:
                  'Separation of duties violation: the Surveyor Supervisor who checked the report cannot also grant final Surveyor Head approval.',
              });
            }
          } else {
            if (
              !hasRole('Surveyor Supervisor', 'Surveyor Head') &&
              !isExecutive
            ) {
              return res.status(403).json({
                error:
                  'Only Surveyor Supervisor or Surveyor Head (or Director / Vice Director) may approve this Preliminary Assessment Report.',
              });
            }
            if (prelim.preparedById === user.id && !isExecutive) {
              return res.status(403).json({
                error:
                  'Separation of duties violation: preparer cannot approve their own Preliminary Assessment Report.',
              });
            }
          }
        }
        const approvalNote = String(payload?.note || '').trim().slice(0, 500);
        const approverSig = String(payload?.signature || '').trim().slice(0, 120);
        claim.preliminaryReport = {
          ...prelim,
          approvalStatus: 'Approved',
          approvedByUserId: user.id,
          approvedByName: user.fullName,
          approvedByRole: resolveMatchedRoleLabel(
            user.roles,
            [
              'Branch Supervisor',
              'Surveyor Supervisor',
              'Surveyor Head',
              'Director',
              'Vice Director',
            ],
            isDrivableReport ? 'Branch Supervisor' : 'Surveyor Supervisor'
          ),
          approvedAt: timestamp,
          ...(approvalNote ? { approvalNote } : {}),
          checkedBy: prelim.checkedBy || prelim.verifiedByName || user.fullName,
          ...(user.fullNameAmharic
            ? {
                checkedByNameAmharic:
                  prelim.checkedByNameAmharic || user.fullNameAmharic,
                approvedByNameAmharic:
                  prelim.approvedByNameAmharic || user.fullNameAmharic,
              }
            : {}),
          ...(user.titleAmharic
            ? {
                checkedByTitleAmharic:
                  prelim.checkedByTitleAmharic || user.titleAmharic,
                approvedByTitleAmharic:
                  prelim.approvedByTitleAmharic || user.titleAmharic,
              }
            : {}),
          approvedBy: prelim.approvedBy || user.fullName,
          ...(approverSig ? { approvedBySignature: approverSig } : {}),
        };
        if (claim.assessmentRequests && claim.assessmentRequests.length > 0) {
          claim.assessmentRequests[0].preliminaryReportStatus = 'Approved';
          claim.assessmentRequests[0].preliminaryUpdatedByName = user.fullName;
          claim.assessmentRequests[0].preliminaryUpdatedAt = timestamp;
        }
        if (!claim.surveyorReportSummary) {
          claim.surveyorReportSummary =
            prelim.findings ||
            (prelim.submissionMethod === 'pdf'
              ? `Approved Preliminary Survey Report PDF (${prelim.pdfFile?.name || 'report.pdf'}).`
              : 'Preliminary damage assessment approved.');
        }
        if (
          prelim.preliminaryEstimateETB !== undefined &&
          prelim.preliminaryEstimateETB > 0 &&
          !claim.assessmentAmountETB
        ) {
          claim.assessmentAmountETB = prelim.preliminaryEstimateETB;
        }
        const isApprovedPrelimJoint = prelim.assessmentType === 'Joint';
        if (isApprovedPrelimJoint) {
          claim.clientApprovalPending = false;
          if (claim.status === 'Pending Client Action' || claim.status === 'Open') {
            claim.status = 'In Progress';
          }
        } else if (claim.clientFeedbackStatus !== 'Approved') {
          claim.clientApprovalPending = true;
          claim.status = 'Pending Client Action';
        }
        const primaryReqApprovedPrelim = claim.assessmentRequests?.[0];
        upsertClientAssessmentReportDispatch(claim, {
          reportKind: 'preliminary',
          assessmentRequestId: primaryReqApprovedPrelim?.id || 'AR-1',
          partyType:
            primaryReqApprovedPrelim?.partyType || claim.assessmentPartyType || 'Insured',
          damagedItemLabel:
            primaryReqApprovedPrelim?.damagedItemLabel || 'Insured Vehicle',
          plateNumber:
            primaryReqApprovedPrelim?.plateNumber || claim.form.plateNumber,
          assessmentType: claim.preliminaryReport.assessmentType,
          jointAssessmentMode:
            claim.preliminaryReport.jointAssessmentMode || claim.jointAssessmentMode,
          reportTitle: formatPreliminaryReportDispatchTitle(claim, mcmsStore.branches, {
            approved: true,
          }),
          reportStatus: isApprovedPrelimJoint ? 'Approved (Notification Only)' : 'Approved',
          summary:
            claim.preliminaryReport.submissionMethod === 'pdf'
              ? `Approved Preliminary Survey Report PDF (${claim.preliminaryReport.pdfFile?.name || 'report.pdf'}).`
              : claim.preliminaryReport.findings ||
                'Approved preliminary motor vehicle damage assessment report.',
          hasPreliminaryPdf: claim.preliminaryReport.submissionMethod === 'pdf',
          hasPreliminaryForm: claim.preliminaryReport.submissionMethod === 'form',
          sentAt: timestamp,
          sentByUserId: user.id,
          sentByName: user.fullName,
          sentByRole:
            claim.preliminaryReport.approvedByRole || user.roles[0] || 'Supervisor',
          recipientName:
            primaryReqApprovedPrelim?.ownerOrClaimantName || claim.form.insuredName,
          ...(approvalNote ? { note: approvalNote } : {}),
          autoSent: true,
          ...(isApprovedPrelimJoint ? { notificationOnly: true } : {}),
        });
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: isApprovedPrelimJoint
            ? 'Preliminary Assessment Report Approved — Client Notified (No Approval Needed)'
            : 'Preliminary Assessment Report Approved & Sent to Client',
          message: isApprovedPrelimJoint
            ? `Preliminary Assessment Report (Joint Assessment, Branch: ${prelim.branchName || claim.branchName}) approved by ${user.fullName}. Client notified for information only — no client approval required.`
            : `Preliminary Assessment Report (Branch: ${prelim.branchName || claim.branchName}) approved by ${user.fullName} and dispatched to the Client Portal.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'reject_preliminary_report': {
        if (!claim.preliminaryReport) {
          return res.status(400).json({
            error: 'No Preliminary Assessment Report has been submitted yet.',
          });
        }
        if (isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, Preliminary Survey Report edits can only be done by Director or Vice Director.',
          });
        }
        const prelim = claim.preliminaryReport;
        if (prelim.approvalStatus === 'Approved') {
          return res.status(400).json({
            error: 'Approved Preliminary Assessment Report cannot be rejected.',
          });
        }
        if (prelim.approvalStatus === 'Rejected') {
          return res.status(400).json({
            error: 'Preliminary Assessment Report is already rejected.',
          });
        }
        const reason = String(payload?.reason || '').trim().slice(0, 500);
        if (reason.length < 3) {
          return res.status(400).json({
            error: 'Provide a clear reason (at least 3 characters) when rejecting a Preliminary Assessment Report.',
          });
        }
        const isDrivableReport =
          prelim.workflowType === 'drivable' ||
          claim.form.drivableStatus === 'drivable';
        if (isDrivableReport) {
          if (
            !hasRole('Branch Supervisor', 'Surveyor Supervisor', 'Surveyor Head') &&
            !isExecutive
          ) {
            return res.status(403).json({
              error:
                'Only Branch Supervisor or Survey Supervisor (or Director / Vice Director) may reject a drivable Preliminary Assessment Report.',
            });
          }
        } else {
          if (!hasRole('Surveyor Supervisor', 'Surveyor Head') && !isExecutive) {
            return res.status(403).json({
              error:
                'Only Surveyor Supervisor or Surveyor Head (or Director / Vice Director) may reject this Preliminary Assessment Report.',
            });
          }
        }
        if (prelim.preparedById === user.id && !isExecutive) {
          return res.status(403).json({
            error:
              'Separation of duties violation: preparer cannot reject their own Preliminary Assessment Report.',
          });
        }
        claim.preliminaryReport = {
          ...prelim,
          approvalStatus: 'Rejected',
          rejectedByUserId: user.id,
          rejectedByName: user.fullName,
          rejectedByRole: resolveMatchedRoleLabel(
            user.roles,
            ['Branch Supervisor', 'Surveyor Supervisor', 'Surveyor Head', 'Director', 'Vice Director'],
            'Supervisor'
          ),
          rejectedAt: timestamp,
          rejectionReason: reason,
        };
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Preliminary Assessment Report Rejected',
          message: `Preliminary Assessment Report rejected by ${user.fullName}: "${reason}". Surveyor must revise and resubmit.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'submit_survey_report': {
        const isDrivableSurvey = claim.form.drivableStatus === 'drivable';
        const canSubmitDrivableAsBranchSup =
          isDrivableSurvey && hasRole('Branch Supervisor');
        if (
          !hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head') &&
          !canSubmitDrivableAsBranchSup &&
          !isExecutive
        ) {
          return res.status(403).json({
            error: isDrivableSurvey
              ? 'Requires Technical Survey, Branch Supervisor, Director, or Vice Director role.'
              : 'Requires Technical Survey, Director, or Vice Director role.',
          });
        }
        if (isAssessmentReportConfirmed && !isExecutive) {
          return res.status(403).json({
            error:
              'After Assessment Report confirmation, edits can only be done by Director or Vice Director.',
          });
        }
        const canSelfConductDrivableFinal =
          isDrivableSurvey &&
          claim.assessmentRequestStatus === 'Approved' &&
          isDrivableAssessmentSupervisorRole(user.roles);
        if (
          !claim.assignedSurveyorId &&
          !canSelfConductDrivableFinal &&
          !isExecutive
        ) {
          return res.status(400).json({
            error: 'A Surveyor must be assigned before submitting a technical survey report.',
          });
        }
        if (!claim.preliminaryReport && !isExecutive) {
          return res.status(400).json({
            error:
              'Surveyor must prepare the Preliminary Survey Report (by form or attached PDF) before submitting the final survey report.',
          });
        }
        if (
          claim.preliminaryReport?.approvalStatus &&
          claim.preliminaryReport.approvalStatus !== 'Approved' &&
          !isExecutive
        ) {
          return res.status(400).json({
            error: `Preliminary Assessment Report is currently "${claim.preliminaryReport.approvalStatus}" and must be approved before submitting the final survey report.`,
          });
        }
        const hasEstimate =
          payload?.estimateETB !== undefined &&
          payload?.estimateETB !== null &&
          String(payload.estimateETB).trim() !== '' &&
          Number.isFinite(Number(payload.estimateETB)) &&
          Number(payload.estimateETB) > 0;
        if (!claim.assignedSurveyorId && !isExecutive) {
          claim.assignedSurveyorId = user.id;
          claim.assignedSurveyorUsername = user.username;
          claim.assignedSurveyorName = user.fullName;
        } else if (!isExecutive && mcmsStore.isScopedSurveyorOnly(user)) {
          claim.assignedSurveyorId = user.id;
          claim.assignedSurveyorUsername = user.username;
          claim.assignedSurveyorName = user.fullName;
        }
        claim.assessmentType =
          claim.assessmentType ||
          (payload?.assessmentType === 'Non-Joint' ? 'Non-Joint' : 'Joint');
        claim.surveyorReportSummary = String(
          payload?.summary || 'Technical damage assessment completed and submitted for review.'
        );
        if (hasEstimate) {
          claim.assessmentAmountETB = Number(payload.estimateETB);
        } else {
          delete claim.assessmentAmountETB;
        }
        const preserveClientApproval =
          isExecutive && claim.clientFeedbackStatus === 'Approved';
        if (!preserveClientApproval) {
          claim.clientApprovalPending = true;
          claim.clientFeedbackStatus = null;
          claim.status = 'Pending Client Action';
        }
        const primaryReqForFinal = claim.assessmentRequests?.[0];
        upsertClientAssessmentReportDispatch(claim, {
          reportKind: 'final_survey',
          assessmentRequestId: primaryReqForFinal?.id || 'AR-1',
          partyType:
            primaryReqForFinal?.partyType || claim.assessmentPartyType || 'Insured',
          damagedItemLabel:
            primaryReqForFinal?.damagedItemLabel || 'Insured Vehicle',
          plateNumber: primaryReqForFinal?.plateNumber || claim.form.plateNumber,
          assessmentType: claim.assessmentType || 'Joint',
          jointAssessmentMode: claim.jointAssessmentMode,
          reportTitle: 'Final Technical Assessment Report',
          reportStatus: preserveClientApproval
            ? 'Approved (Updated)'
            : 'Pending Client Approval',
          summary: claim.surveyorReportSummary,
          hasPreliminaryPdf: claim.preliminaryReport?.submissionMethod === 'pdf',
          hasPreliminaryForm: claim.preliminaryReport?.submissionMethod === 'form',
          sentAt: timestamp,
          sentByUserId: user.id,
          sentByName: user.fullName,
          sentByRole: user.roles[0] || 'Surveyor',
          recipientName:
            primaryReqForFinal?.ownerOrClaimantName || claim.form.insuredName,
          autoSent: true,
          preserveExistingClientStatus: preserveClientApproval,
        });
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: preserveClientApproval
            ? 'Assessment Report Updated (Executive)'
            : 'Survey Report Ready for Client Approval',
          message: preserveClientApproval
            ? `Confirmed Assessment Report updated by ${user.fullName} (${user.roles.join(', ')}).`
            : claim.assessmentAmountETB
            ? `Approved assessment (${claim.assessmentAmountETB.toLocaleString()} ETB) dispatched to policyholder.`
            : 'Approved technical assessment report dispatched to policyholder.',
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'open_bidding': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or committee formation. Submit the Joint Assessment invoice for Surveyor verification and authorized approval.',
          });
        }
        if (!hasRole('Claim Adjuster')) {
          return res.status(403).json({
            error: 'Only Claim Adjuster selects and submits garage invitations for Claim Manager approval.',
          });
        }
        if (
          !claim.surveyorReportSummary &&
          !isPreliminaryReportApproved(claim.preliminaryReport)
        ) {
          return res.status(400).json({
            error: 'Approved Preliminary Assessment Report is required before selecting garages for invitation.',
          });
        }
        if (claim.clientFeedbackStatus !== 'Approved') {
          return res.status(400).json({
            error: 'Client approval of the assessment report is required before selecting garages for invitation.',
          });
        }
        if (claim.bidInvitationStatus === 'Open for Bids') {
          return res.status(400).json({
            error: 'Garage invitations are already approved and open for bids.',
          });
        }
        if (claim.bidInvitationStatus === 'Awarded') {
          return res.status(400).json({
            error: 'Bidding is already awarded for this claim.',
          });
        }
        let bidReturnMethod: 'Digital Form' | 'Sealed Box' = 'Digital Form';
        if (payload?.bidReturnMethod !== undefined) {
          if (
            payload.bidReturnMethod !== 'Digital Form' &&
            payload.bidReturnMethod !== 'Sealed Box'
          ) {
            return res.status(400).json({
              error: 'Invalid bid return method. Select Digital Form or Sealed Box.',
            });
          }
          bidReturnMethod = payload.bidReturnMethod;
        }
        const activeBidderMap = mcmsStore.getActiveBidderMap(claim);
        let requestedIds = Array.isArray(payload?.garageIds)
          ? Array.from(new Set(payload.garageIds.map(String))).filter((id) =>
              activeBidderMap.has(id)
            )
          : [];
        if (requestedIds.length === 0) {
          return res.status(400).json({
            error: 'Select at least one active registered garage or surveyor to invite for bidding.',
          });
        }
        if (!requestedIds.some((id) => mcmsStore.isSurveyorBidderId(id))) {
          const defaultSurveyorId = mcmsStore.getDefaultSurveyorBidderId(claim);
          if (activeBidderMap.has(defaultSurveyorId)) {
            requestedIds = [defaultSurveyorId, ...requestedIds];
          }
        }

        const rawDurationDays =
          payload?.bidDurationDays !== undefined && payload?.bidDurationDays !== ''
            ? Number(payload.bidDurationDays)
            : 7;
        if (!Number.isFinite(rawDurationDays) || rawDurationDays < 1 || rawDurationDays > 365) {
          return res.status(400).json({
            error: 'Enter a valid bid submission duration in days (1 to 365).',
          });
        }
        const bidDurationDays = Math.round(rawDurationDays);

        const wasPending = claim.bidInvitationStatus === 'Pending Approval';
        claim.bidPreparedBy = user.id;
        claim.bidPreparedByName = user.fullName;
        claim.invitedGarageIds = requestedIds;
        claim.bidReturnMethod = bidReturnMethod;
        claim.bidDurationDays = bidDurationDays;
        claim.bidSubmittedAt = new Date().toISOString();
        claim.bidInvitationStatus = 'Pending Approval';
        delete claim.bidEndDate;
        delete claim.bidEndDateNotified;
        delete claim.bidOpeningApproved;
        delete claim.bidOpeningApprovedAt;
        delete claim.bidApprovedBy;
        delete claim.bidApprovedByName;
        delete claim.bidApprovedAt;
        delete claim.bidRejectionNote;
        if (
          claim.status !== 'Pending Release' &&
          claim.status !== 'Released' &&
          claim.status !== 'Closed'
        ) {
          claim.status = 'Pending Approval';
        }
        const invitedNames = requestedIds
          .map((id) => activeBidderMap.get(id)?.name || id)
          .join(', ');
        const returnLabel =
          bidReturnMethod === 'Sealed Box'
            ? 'Sealed Box (Physical)'
            : 'Digital Filled Form (Garages & Surveyors)';
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: wasPending
            ? 'Bidder Invitation Proposal Updated'
            : 'Bidder Invitation Pending Approval',
          message: `Selected ${requestedIds.length} bidder(s) (${invitedNames}) via ${returnLabel} for ${bidDurationDays} day(s) by ${user.fullName}, awaiting Claim Manager approval.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'approve_garage_invitation': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or committee formation.',
          });
        }
        if (!hasRole('Claim Manager')) {
          return res.status(403).json({
            error: 'Only Claim Manager may approve garage invitations.',
          });
        }
        if (
          claim.bidInvitationStatus !== 'Pending Approval' ||
          claim.invitedGarageIds.length === 0
        ) {
          return res.status(400).json({
            error: 'Garage invitation must be submitted by a Claim Adjuster before approval.',
          });
        }
        if (claim.bidPreparedBy === user.id) {
          return res.status(403).json({
            error:
              'Separation of duties violation: preparer cannot approve their own garage invitation (Section 3.4).',
          });
        }

        const decision = payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        if (decision === 'Rejected') {
          const note = String(
            payload?.note || 'Returned by Claim Manager for garage selection review.'
          ).trim();
          claim.bidInvitationStatus = 'None';
          claim.bidRejectionNote = note;
          if (claim.status === 'Pending Approval') {
            claim.status = 'In Progress';
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Garage Invitation Returned',
            message: `Garage invitation proposal returned by ${user.fullName}: ${note}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }

        let approvedMethod: 'Digital Form' | 'Sealed Box' =
          claim.bidReturnMethod === 'Sealed Box' ? 'Sealed Box' : 'Digital Form';
        if (payload?.bidReturnMethod !== undefined) {
          if (
            payload.bidReturnMethod !== 'Digital Form' &&
            payload.bidReturnMethod !== 'Sealed Box'
          ) {
            return res.status(400).json({
              error: 'Invalid bid return method. Select Digital Form or Sealed Box.',
            });
          }
          approvedMethod = payload.bidReturnMethod;
        }

        if (
          !claim.invitedGarageIds.some((id) => mcmsStore.isSurveyorBidderId(id))
        ) {
          const defaultSurveyorId = mcmsStore.getDefaultSurveyorBidderId(claim);
          claim.invitedGarageIds = [defaultSurveyorId, ...claim.invitedGarageIds];
        }

        const rawApprovedDuration =
          payload?.bidDurationDays !== undefined && payload?.bidDurationDays !== ''
            ? Number(payload.bidDurationDays)
            : Number(claim.bidDurationDays || 7);
        if (
          !Number.isFinite(rawApprovedDuration) ||
          rawApprovedDuration < 1 ||
          rawApprovedDuration > 365
        ) {
          return res.status(400).json({
            error: 'Enter a valid bid submission duration in days (1 to 365).',
          });
        }
        const approvedDurationDays = Math.round(rawApprovedDuration);
        const computedBidEndDate = new Date(
          Date.now() + approvedDurationDays * 86400 * 1000
        ).toISOString();

        const invitedNames = claim.invitedGarageIds
          .map((id) => mcmsStore.resolveBidderName(id, claim))
          .join(', ');

        claim.bidReturnMethod = approvedMethod;
        claim.bidDurationDays = approvedDurationDays;
        claim.bidEndDate = computedBidEndDate;
        claim.bidEndDateNotified = false;
        claim.bidOpeningApproved = false;
        delete claim.bidOpeningApprovedAt;
        claim.bidInvitationStatus = 'Open for Bids';
        claim.bidApprovedBy = user.id;
        claim.bidApprovedByName = user.fullName;
        claim.bidApprovedAt = timestamp;
        delete claim.bidRejectionNote;
        if (approvedMethod === 'Sealed Box') {
          mcmsStore.syncSealedBidReceipts(claim);
        }
        if (
          claim.status !== 'Pending Release' &&
          claim.status !== 'Released' &&
          claim.status !== 'Closed'
        ) {
          claim.status = 'Pending Garage Action';
        }
        const returnLabel =
          approvedMethod === 'Sealed Box'
            ? 'Sealed Box (Physical)'
            : 'Digital Filled Form (Garages & Surveyors)';
        const endDateLabel = formatBidEndDateDisplay(computedBidEndDate);
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Bidder Invitation Approved & Open for Bids',
          message: `Approved ${claim.invitedGarageIds.length} bidder(s) (${returnLabel}) for ${approvedDurationDays} day(s), closing ${endDateLabel}, by ${user.fullName}: ${invitedNames}.`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);
        break;
      }

      case 'update_approved_garage_invitations': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or committee formation.',
          });
        }
        if (!hasRole('Claim Manager')) {
          return res.status(403).json({
            error:
              'Only Claim Manager is authorized to add or remove garage invitations after approval.',
          });
        }
        if (claim.bidInvitationStatus !== 'Open for Bids') {
          return res.status(400).json({
            error:
              'Garage invitations can only be modified by Claim Manager while bidding is approved and open (Open for Bids).',
          });
        }

        const prevMethod: 'Digital Form' | 'Sealed Box' =
          claim.bidReturnMethod === 'Sealed Box' ? 'Sealed Box' : 'Digital Form';
        let nextMethod: 'Digital Form' | 'Sealed Box' = prevMethod;
        if (payload?.bidReturnMethod !== undefined) {
          if (
            payload.bidReturnMethod !== 'Digital Form' &&
            payload.bidReturnMethod !== 'Sealed Box'
          ) {
            return res.status(400).json({
              error: 'Invalid bid return method. Select Digital Form or Sealed Box.',
            });
          }
          nextMethod = payload.bidReturnMethod;
        }

        const activeBidderMap = mcmsStore.getActiveBidderMap(claim);
        const requestedIds = Array.isArray(payload?.garageIds)
          ? Array.from(new Set(payload.garageIds.map(String))).filter((id) =>
              activeBidderMap.has(id)
            )
          : [];
        if (requestedIds.length === 0) {
          return res.status(400).json({
            error: 'Keep at least one active registered bidder invited while bidding is open.',
          });
        }

        const prevIds = claim.invitedGarageIds || [];
        const prevSet = new Set(prevIds);
        const requestedSet = new Set(requestedIds);
        const addedIds = requestedIds.filter((id) => !prevSet.has(id));
        const removedIds = prevIds.filter((id) => !requestedSet.has(id));
        const methodChanged = nextMethod !== prevMethod;

        if (addedIds.length === 0 && removedIds.length === 0 && !methodChanged) {
          return res.status(400).json({
            error: 'No changes detected in the invited bidders list or bid return method.',
          });
        }

        claim.invitedGarageIds = requestedIds;
        claim.bidReturnMethod = nextMethod;
        if (removedIds.length > 0) {
          claim.bids = claim.bids.filter((b) => requestedSet.has(b.garageId));
        }
        if (nextMethod === 'Sealed Box') {
          mcmsStore.syncSealedBidReceipts(claim);
        }

        const changeParts: string[] = [];
        if (addedIds.length > 0) {
          changeParts.push(
            `Added: ${addedIds.map((id) => mcmsStore.resolveBidderName(id, claim)).join(', ')}`
          );
        }
        if (removedIds.length > 0) {
          changeParts.push(
            `Removed: ${removedIds.map((id) => mcmsStore.resolveBidderName(id, claim)).join(', ')}`
          );
        }
        if (methodChanged) {
          changeParts.push(
            `Return Method: ${nextMethod === 'Sealed Box' ? 'Sealed Box (Physical)' : 'Digital Filled Form'}`
          );
        }

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Approved Bidder Invitations Updated',
          message: `Claim Manager ${user.fullName} updated invited bidders (${requestedIds.length} active). ${changeParts.join('; ')}.`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);
        break;
      }

      case 'receive_sealed_box_bid': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require sealed-box bidding or Bid Committee formation.',
          });
        }
        if (!mcmsStore.canAcceptSealedBids(user)) {
          return res.status(403).json({
            error:
              'Access denied: requires Secretary role (or a role granted Accept Sealed Bids privilege in RBAC Permissions).',
          });
        }
        if (claim.bidInvitationStatus !== 'Open for Bids') {
          return res.status(400).json({
            error: 'Sealed-box bid receipts can only be accepted while bidding is Open for Bids.',
          });
        }
        if ((claim.bidReturnMethod || 'Digital Form') !== 'Sealed Box') {
          return res.status(400).json({
            error: 'Sealed bid receipt list is only active when Bid Return Method is Sealed Box.',
          });
        }
        const garageId = String(payload?.garageId || '').trim();
        const isAutoIncludedSurveyor =
          Boolean(garageId) &&
          mcmsStore.isSurveyorBidderId(garageId) &&
          mcmsStore.getActiveBidderMap(claim).has(garageId);
        if (
          !garageId ||
          (!claim.invitedGarageIds.includes(garageId) && !isAutoIncludedSurveyor)
        ) {
          return res.status(400).json({
            error: 'Select an invited garage or surveyor from the sealed bid list.',
          });
        }
        if (!claim.invitedGarageIds.includes(garageId) && isAutoIncludedSurveyor) {
          claim.invitedGarageIds = [garageId, ...claim.invitedGarageIds];
        }
        const received = Boolean(payload?.received);
        const receivedDateRaw = String(payload?.receivedDate || '').trim();
        if (received && !/^\d{4}-\d{2}-\d{2}$/.test(receivedDateRaw)) {
          return res.status(400).json({
            error: 'Valid Received Date (YYYY-MM-DD) is required when marking a sealed bid as received.',
          });
        }
        const sealedEnvelopeRef = String(payload?.sealedEnvelopeRef || '').trim().slice(0, 80);
        const notes = String(payload?.notes || '').trim().slice(0, 300);

        const sealedAttachmentValidation = sanitizeWorkflowAttachments(
          received ? payload?.attachments : [],
          { id: user.id, fullName: user.fullName, role: 'Secretary' },
          timestamp,
          'Sealed Bid Receipt'
        );
        if (sealedAttachmentValidation.error) {
          return res.status(400).json({ error: sealedAttachmentValidation.error });
        }
        const existingReceipt = (claim.sealedBidReceipts || []).find(
          (item) => item.garageId === garageId
        );
        const finalSealedAttachments = !received
          ? []
          : payload?.attachments !== undefined
          ? sealedAttachmentValidation.attachments || []
          : existingReceipt?.attachments || [];

        mcmsStore.syncSealedBidReceipts(claim);
        const garageName = mcmsStore.resolveBidderName(garageId, claim);

        claim.sealedBidReceipts = (claim.sealedBidReceipts || []).map((item) => {
          if (item.garageId !== garageId) return item;
          if (!received) {
            return {
              garageId,
              garageName,
              received: false,
            };
          }
          return {
            garageId,
            garageName,
            received: true,
            receivedDate: receivedDateRaw,
            receivedAt: timestamp,
            acceptedByUserId: user.id,
            acceptedByName: user.fullName,
            sealedEnvelopeRef: sealedEnvelopeRef || undefined,
            notes: notes || undefined,
            ...(finalSealedAttachments.length > 0
              ? { attachments: finalSealedAttachments }
              : {}),
          };
        });

        const sealedAttSuffix =
          finalSealedAttachments.length > 0
            ? `, ${finalSealedAttachments.length} attachment${finalSealedAttachments.length === 1 ? '' : 's'}`
            : '';

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: received ? 'Sealed Bid Accepted into Bid List' : 'Sealed Bid Receipt Cleared',
          message: received
            ? `Secretary ${user.fullName} accepted sealed bid from ${garageName} (Received Date: ${receivedDateRaw}${
                sealedEnvelopeRef ? `, Envelope Ref: ${sealedEnvelopeRef}` : ''
              }${sealedAttSuffix}).`
            : `${user.fullName} cleared received status for ${garageName} on the sealed bid list.`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);
        break;
      }

      case 'record_sealed_box_bid': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require sealed-box bidding or Bid Committee formation.',
          });
        }
        const isClaimAdjuster = hasRole('Claim Adjuster');
        const isBidOfficer = hasRole(
          'Claim Adjuster',
          'Claim Manager',
          'Underwriting Manager'
        );
        const isSurveyorActor = hasRole(
          'Surveyor',
          'Surveyor Supervisor',
          'Surveyor Head'
        );
        const committee = claim.bidCommittee;
        const hasActiveCommittee = Boolean(committee && committee.status !== 'None');
        const isApprovedCommitteeMember = Boolean(
          committee &&
            committee.status === 'Approved' &&
            committee.members.some((m) => m.userId === user.id)
        );
        const isAppointedCommitteeRecorder = Boolean(
          committee &&
            committee.status === 'Approved' &&
            committee.recorderUserId &&
            committee.recorderUserId === user.id
        );

        if (!isBidOfficer && !isSurveyorActor && !isApprovedCommitteeMember) {
          return res.status(403).json({
            error:
              'Requires the appointed Bid Committee recorder, Claim Adjuster, Claim Manager, Underwriting Manager, or Technical Surveyor authorization.',
          });
        }
        if (claim.bidInvitationStatus !== 'Open for Bids') {
          return res.status(400).json({
            error: 'Bidding must be open before submitting or recording sealed-box bids.',
          });
        }
        if (
          (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
          isDigitalBiddingClosed(claim)
        ) {
          const committeeClosedEarly = Boolean(
            claim.bidCommittee?.status === 'Approved' &&
              claim.bidCommittee.recorderUserId &&
              !isBidEndDateReached(claim)
          );
          return res.status(403).json({
            error: committeeClosedEarly
              ? 'Bid Committee is approved and Bid Recorder is appointed — digital bid submissions and edits are now closed (acting like deadline day).'
              : `The digital bidding period ended on ${formatBidEndDateDisplay(claim.bidEndDate)}. Bid submissions and edits are closed.`,
          });
        }
        let garageId = String(payload?.garageId || '').trim();
        if (!garageId && isSurveyorActor && !isApprovedCommitteeMember) {
          garageId = claim.invitedGarageIds.includes(`surveyor:${user.id}`)
            ? `surveyor:${user.id}`
            : claim.invitedGarageIds.includes('bidder-surveyor')
            ? 'bidder-surveyor'
            : `surveyor:${user.id}`;
        }
        if (!garageId) {
          return res.status(400).json({
            error: 'Select an invited bidder from this claim to submit or record its sealed bid.',
          });
        }
        const isSurveyorBidder = mcmsStore.isSurveyorBidderId(garageId);

        if (hasActiveCommittee && committee && !isClaimAdjuster) {
          if (committee.status !== 'Approved') {
            if (!isSurveyorActor || !isSurveyorBidder) {
              return res.status(403).json({
                error:
                  'Bid Committee must be approved by Claim Manager or Director before adding sealed bid results.',
              });
            }
          } else if (!committee.recorderUserId) {
            if (!isSurveyorActor || !isSurveyorBidder) {
              return res.status(403).json({
                error:
                  'Claim Manager or Director must appoint a Bid Committee recorder before sealed bid results can be recorded.',
              });
            }
          } else if (
            !isAppointedCommitteeRecorder &&
            !(isSurveyorActor && isSurveyorBidder)
          ) {
            return res.status(403).json({
              error: `Only the appointed Bid Committee recorder (${
                committee.recorderName || 'selected appointee'
              }) or Claim Adjuster is authorized to record or edit sealed bid results.`,
            });
          }
        }

        if (!isBidOfficer && !isApprovedCommitteeMember) {
          if (!isSurveyorBidder) {
            return res.status(403).json({
              error:
                'Surveyors act as bidders only and cannot submit or edit external garage bids.',
            });
          }
          const ownSurveyorId = `surveyor:${user.id}`;
          const allowedForPlainSurveyor =
            garageId === ownSurveyorId ||
            (garageId === 'bidder-surveyor' &&
              claim.assignedSurveyorId === user.id);
          if (!allowedForPlainSurveyor) {
            return res.status(403).json({
              error:
                'Surveyors act as bidders only and can only submit or update their own Surveyor bid entry.',
            });
          }
        }
        if (!claim.invitedGarageIds.includes(garageId)) {
          if (
            isSurveyorBidder &&
            (isBidOfficer || isApprovedCommitteeMember) &&
            mcmsStore.getActiveBidderMap(claim).has(garageId)
          ) {
            claim.invitedGarageIds = Array.from(
              new Set([garageId, ...claim.invitedGarageIds])
            );
            if ((claim.bidReturnMethod || 'Digital Form') === 'Sealed Box') {
              mcmsStore.syncSealedBidReceipts(claim);
            }
          } else {
            return res.status(403).json({
              error: 'You are not invited as a bidder on this claim. Surveyors cannot modify the invited bidders list.',
            });
          }
        }
        if (
          (claim.bidReturnMethod || 'Digital Form') !== 'Sealed Box' &&
          !isSurveyorBidder
        ) {
          return res.status(400).json({
            error:
              'This invitation uses Digital Filled Form; garages submit bids directly in the Garage Portal.',
          });
        }
        const rawBidEntryMode = String(payload?.bidEntryMode || '').trim();
        const bidEntryMode: 'gross' | 'parts_and_labor' | 'itemized' =
          rawBidEntryMode === 'gross'
            ? 'gross'
            : rawBidEntryMode === 'itemized'
            ? 'itemized'
            : 'parts_and_labor';
        const days = Number(payload?.completionDays ?? 0);
        const surveyListQuotes = sanitizeSurveyListQuotes(payload?.surveyListQuotes);

        let parts = 0;
        let labor = 0;
        let totalAmountETB = 0;
        let savedQuotes: SurveyListBidderQuoteItem[] = [];

        if (bidEntryMode === 'gross') {
          const gross = Number(
            payload?.grossAmountETB ?? payload?.totalAmountETB ?? 0
          );
          if (
            !Number.isFinite(gross) ||
            !Number.isFinite(days) ||
            gross <= 0 ||
            days <= 0
          ) {
            return res.status(400).json({
              error:
                'Valid gross bid amount (> 0) and completion days (> 0) are required.',
            });
          }
          parts = 0;
          labor = 0;
          totalAmountETB = gross;
        } else if (bidEntryMode === 'itemized') {
          if (surveyListQuotes.length === 0) {
            return res.status(400).json({
              error:
                'Enter at least one part or labour cost (> 0) when recording each part cost and each labour cost.',
            });
          }
          const partsSum = surveyListQuotes.reduce((sum, q) => {
            if (q.partAmountETB !== undefined || q.laborAmountETB !== undefined) {
              return sum + (q.partAmountETB || 0);
            }
            return sum + (q.category === 'replace' ? q.amountETB : 0);
          }, 0);
          const laborItemsSum = surveyListQuotes.reduce((sum, q) => {
            if (q.partAmountETB !== undefined || q.laborAmountETB !== undefined) {
              return sum + (q.laborAmountETB || 0);
            }
            return sum + (q.category === 'repair' ? q.amountETB : 0);
          }, 0);
          const extraLabor = Number(payload?.extraLaborCostETB ?? 0);
          if (
            !Number.isFinite(extraLabor) ||
            extraLabor < 0 ||
            !Number.isFinite(days) ||
            days <= 0 ||
            partsSum + laborItemsSum + extraLabor <= 0
          ) {
            return res.status(400).json({
              error:
                'Valid per-item part and labour costs, total > 0, and completion days (> 0) are required.',
            });
          }
          parts = Math.round(partsSum * 100) / 100;
          labor = Math.round((laborItemsSum + extraLabor) * 100) / 100;
          totalAmountETB = Math.round((parts + labor) * 100) / 100;
          savedQuotes = surveyListQuotes;
        } else {
          parts = Number(payload?.partsCostETB ?? 0);
          labor = Number(payload?.laborCostETB ?? 0);
          if (
            !Number.isFinite(parts) ||
            !Number.isFinite(labor) ||
            !Number.isFinite(days) ||
            parts < 0 ||
            labor < 0 ||
            parts + labor <= 0 ||
            days <= 0
          ) {
            return res.status(400).json({
              error:
                'Valid parts cost (>= 0), labor cost (>= 0), total > 0, and completion days (> 0) are required.',
            });
          }
          totalAmountETB = parts + labor;
          savedQuotes = surveyListQuotes;
        }

        const garageName = mcmsStore.resolveBidderName(garageId, claim);
        const sealedEnvelopeRef = String(payload?.sealedEnvelopeRef || '')
          .trim()
          .slice(0, 80);
        const bidNotes = String(payload?.notes || '').trim().slice(0, 500);
        const salvageItemsNote = String(payload?.salvageItemsNote || '')
          .trim()
          .slice(0, 1000);
        const contributionItemsNote = String(payload?.contributionItemsNote || '')
          .trim()
          .slice(0, 1000);
        const existingBid = claim.bids.find((b) => b.garageId === garageId);
        const effectiveChannel: 'Digital Form' | 'Sealed Box' =
          (claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
            ? 'Sealed Box'
            : 'Digital Form';

        const requiresHeadForSurveyorDigital =
          effectiveChannel === 'Digital Form' &&
          isSurveyorBidder &&
          doesSurveyorDigitalBidRequireHeadApproval(claim);

        const sealedBid = {
          id: existingBid?.id || `BID-${Date.now().toString().slice(-6)}`,
          claimRef: claim.referenceNumber,
          garageId,
          garageName,
          partsCostETB: parts,
          laborCostETB: labor,
          totalAmountETB,
          completionDays: Math.round(days),
          notes:
            bidNotes ||
            (isSurveyorBidder
              ? effectiveChannel === 'Digital Form'
                ? 'Surveyor digital technical price bid.'
                : 'Surveyor sealed technical price bid.'
              : 'Opened from physical sealed bid box.'),
          submittedAt: timestamp,
          status: 'Submitted' as const,
          submissionChannel: effectiveChannel,
          bidEntryMode,
          sealedEnvelopeRef: sealedEnvelopeRef || undefined,
          recordedByName: user.fullName,
          ...(savedQuotes.length > 0 ? { surveyListQuotes: savedQuotes } : {}),
          ...(salvageItemsNote ? { salvageItemsNote } : {}),
          ...(contributionItemsNote ? { contributionItemsNote } : {}),
          ...(effectiveChannel === 'Digital Form' && isSurveyorBidder
            ? {
                surveyorBidApprovalStatus: 'Pending Supervisor Check' as const,
                surveyorBidRequiresHeadApproval: requiresHeadForSurveyorDigital,
              }
            : {}),
          ...(existingBid?.surveyorPriceVerdict
            ? { surveyorPriceVerdict: existingBid.surveyorPriceVerdict }
            : {}),
          ...(existingBid?.surveyorPriceComment
            ? { surveyorPriceComment: existingBid.surveyorPriceComment }
            : {}),
          ...(existingBid?.surveyorReviewedByName
            ? { surveyorReviewedByName: existingBid.surveyorReviewedByName }
            : {}),
          ...(existingBid?.surveyorReviewedAt
            ? { surveyorReviewedAt: existingBid.surveyorReviewedAt }
            : {}),
        };

        claim.bids = claim.bids.filter((b) => b.garageId !== garageId);
        claim.bids.push(sealedBid);

        if ((claim.bidReturnMethod || 'Digital Form') === 'Sealed Box') {
          mcmsStore.syncSealedBidReceipts(claim);
        }

        // Automatically manage and maintain bid analysis (adds new bidder entries without modifying existing values)
        mcmsStore.maintainBidAnalysisForClaim(claim, user, timestamp);

        // If sealed bid figures are added/updated after a Sealed Bid Result submission,
        // reset member approvals so each committee member re-approves the updated figures,
        // while preserving existing Tender / Bid Analysis records untouched.
        if (claim.bidCommittee?.status === 'Approved' && claim.sealedBidResult) {
          claim.bidCommittee.members = claim.bidCommittee.members.map((m) => ({
            ...m,
            approvalStatus: 'Pending',
            approvedAt: undefined,
            comment: undefined,
          }));
          claim.sealedBidResult.status = 'Submitted';
          claim.sealedBidResult.unlockedForAnalysis = false;
          if (!isSurveyorActor || isAppointedCommitteeRecorder || isClaimAdjuster) {
            claim.sealedBidResult.submittedByUserId = user.id;
            claim.sealedBidResult.submittedByName = user.fullName;
            claim.sealedBidResult.submittedAt = timestamp;
          }
        }

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            effectiveChannel === 'Digital Form' && isSurveyorBidder
              ? requiresHeadForSurveyorDigital
                ? 'Surveyor Digital Bid Submitted — Pending Supervisor Check'
                : 'Surveyor Digital Bid Submitted — Pending Supervisor Approval'
              : isSurveyorBidder
              ? 'Surveyor Sealed Price Bid Submitted'
              : 'Sealed-Box Bid Recorded',
          message:
            effectiveChannel === 'Digital Form'
              ? isSurveyorBidder
                ? requiresHeadForSurveyorDigital
                  ? `Surveyor digital bid for ${garageName} submitted by ${user.fullName}. Awaiting Surveyor Supervisor check, then Surveyor Head approval (non-drivable insured vehicle). Amount remains hidden until all Bid Committee members approve opening.`
                  : `Surveyor digital bid for ${garageName} submitted by ${user.fullName}. Awaiting Surveyor Supervisor approval (third-party / drivable vehicle). Amount remains hidden until all Bid Committee members approve opening.`
                : `Digital bid recorded by ${user.fullName}. Amount remains hidden until all Bid Committee members approve opening.`
              : `${
                  isSurveyorBidder ? 'Surveyor sealed bid' : 'Physical sealed-box bid'
                } for ${garageName} (${sealedBid.totalAmountETB.toLocaleString()} ETB, ${
                  sealedBid.completionDays
                } days) recorded by ${user.fullName}.`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);
        break;
      }

      case 'review_surveyor_digital_bid': {
        if (isJointClaim) {
          return res.status(400).json({
            error: 'Joint assessments do not use digital bidding.',
          });
        }
        if ((claim.bidReturnMethod || 'Digital Form') !== 'Digital Form') {
          return res.status(400).json({
            error: 'Surveyor bid approval chain applies to Digital Form bidding.',
          });
        }
        const targetGarageId = String(payload?.garageId || '').trim();
        if (!targetGarageId || !mcmsStore.isSurveyorBidderId(targetGarageId)) {
          return res.status(400).json({
            error: 'Select a valid Surveyor digital bid entry to check or approve.',
          });
        }
        const targetBid = claim.bids.find((b) => b.garageId === targetGarageId);
        if (!targetBid) {
          return res.status(404).json({
            error: 'Surveyor digital bid was not found on this claim.',
          });
        }
        const requiresHead = Boolean(
          targetBid.surveyorBidRequiresHeadApproval ??
            doesSurveyorDigitalBidRequireHeadApproval(claim)
        );
        const currentApprovalStatus =
          targetBid.surveyorBidApprovalStatus || 'Pending Supervisor Check';
        const decisionRaw = String(payload?.decision || '').trim();
        const note = String(payload?.note || '').trim().slice(0, 400);

        const isSupervisor = hasRole('Surveyor Supervisor');
        const isHead = hasRole('Surveyor Head');

        if (currentApprovalStatus === 'Pending Supervisor Check') {
          if (!isSupervisor) {
            return res.status(403).json({
              error: 'Only Surveyor Supervisor may check or approve this Surveyor digital bid.',
            });
          }
          if (decisionRaw === 'Rejected') {
            targetBid.surveyorBidApprovalStatus = 'Rejected';
            targetBid.surveyorBidCheckedByUserId = user.id;
            targetBid.surveyorBidCheckedByName = user.fullName;
            targetBid.surveyorBidCheckedAt = timestamp;
            targetBid.surveyorBidApprovalNote =
              note || 'Returned by Surveyor Supervisor for revision.';
            claim.notifications.unshift({
              id: `notif-${Date.now()}`,
              channel: 'In-App',
              eventTitle: 'Surveyor Digital Bid Returned by Supervisor',
              message: `Surveyor Supervisor ${user.fullName} returned ${targetBid.garageName}'s digital bid${note ? `: ${note}` : '.'}`,
              timestamp,
              status: 'Delivered',
            });
          } else if (requiresHead) {
            targetBid.surveyorBidRequiresHeadApproval = true;
            targetBid.surveyorBidApprovalStatus = 'Pending Head Approval';
            targetBid.surveyorBidCheckedByUserId = user.id;
            targetBid.surveyorBidCheckedByName = user.fullName;
            targetBid.surveyorBidCheckedAt = timestamp;
            if (note) targetBid.surveyorBidApprovalNote = note;
            claim.notifications.unshift({
              id: `notif-${Date.now()}`,
              channel: 'In-App',
              eventTitle: 'Surveyor Digital Bid Checked — Pending Surveyor Head Approval',
              message: `Surveyor Supervisor ${user.fullName} checked ${targetBid.garageName}'s digital bid (non-drivable insured vehicle). Routed to Surveyor Head for final approval.`,
              timestamp,
              status: 'Delivered',
            });
          } else {
            targetBid.surveyorBidRequiresHeadApproval = false;
            targetBid.surveyorBidApprovalStatus = 'Approved';
            targetBid.surveyorBidCheckedByUserId = user.id;
            targetBid.surveyorBidCheckedByName = user.fullName;
            targetBid.surveyorBidCheckedAt = timestamp;
            targetBid.surveyorBidApprovedByUserId = user.id;
            targetBid.surveyorBidApprovedByName = user.fullName;
            targetBid.surveyorBidApprovedAt = timestamp;
            if (note) targetBid.surveyorBidApprovalNote = note;
            claim.notifications.unshift({
              id: `notif-${Date.now()}`,
              channel: 'In-App',
              eventTitle: 'Surveyor Digital Bid Approved by Supervisor',
              message: `Surveyor Supervisor ${user.fullName} approved ${targetBid.garageName}'s digital bid (third-party / drivable vehicle).`,
              timestamp,
              status: 'Delivered',
            });
          }
        } else if (currentApprovalStatus === 'Pending Head Approval') {
          if (!isHead) {
            return res.status(403).json({
              error: 'Only Surveyor Head may approve or reject this checked Surveyor digital bid.',
            });
          }
          if (decisionRaw === 'Rejected') {
            targetBid.surveyorBidApprovalStatus = 'Rejected';
            targetBid.surveyorBidApprovedByUserId = user.id;
            targetBid.surveyorBidApprovedByName = user.fullName;
            targetBid.surveyorBidApprovedAt = timestamp;
            targetBid.surveyorBidApprovalNote =
              note || 'Returned by Surveyor Head for revision.';
            claim.notifications.unshift({
              id: `notif-${Date.now()}`,
              channel: 'In-App',
              eventTitle: 'Surveyor Digital Bid Returned by Surveyor Head',
              message: `Surveyor Head ${user.fullName} returned ${targetBid.garageName}'s digital bid${note ? `: ${note}` : '.'}`,
              timestamp,
              status: 'Delivered',
            });
          } else {
            targetBid.surveyorBidApprovalStatus = 'Approved';
            targetBid.surveyorBidApprovedByUserId = user.id;
            targetBid.surveyorBidApprovedByName = user.fullName;
            targetBid.surveyorBidApprovedAt = timestamp;
            if (note) targetBid.surveyorBidApprovalNote = note;
            claim.notifications.unshift({
              id: `notif-${Date.now()}`,
              channel: 'In-App',
              eventTitle: 'Surveyor Digital Bid Approved by Surveyor Head',
              message: `Surveyor Head ${user.fullName} approved ${targetBid.garageName}'s digital bid (non-drivable insured vehicle).`,
              timestamp,
              status: 'Delivered',
            });
          }
        } else {
          return res.status(400).json({
            error: `Surveyor digital bid is currently "${currentApprovalStatus}" and does not await review.`,
          });
        }
        mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);
        break;
      }

      case 'acknowledge_sealed_bids_notification':
      case 'acknowledge_bid_submissions': {
        if (!hasRole('Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director')) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director can acknowledge bidder submissions.',
          });
        }
        if (!mcmsStore.areAllInvitedBidsSubmitted(claim)) {
          return res.status(400).json({
            error:
              'All invited bidders must submit or deliver their bids before submissions can be acknowledged.',
          });
        }
        mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);
        if (claim.allSealedBidsDelivered?.allDelivered) {
          const ackSet = new Set(
            claim.allSealedBidsDelivered.acknowledgedByUserIds || []
          );
          ackSet.add(user.id);
          claim.allSealedBidsDelivered.acknowledgedByUserIds = Array.from(ackSet);
          claim.allSealedBidsDelivered.acknowledgedByName = user.fullName;
          claim.allSealedBidsDelivered.acknowledgedAt = timestamp;
          claim.notifications.unshift({
            id: `notif-${Date.now()}-ack`,
            channel: 'In-App',
            eventTitle: 'Bidder Submissions Acknowledged — Bid Committee Unlocked',
            message: `${user.fullName} acknowledged and confirmed all invited bidder submissions (${claim.allSealedBidsDelivered.deliveredCount}/${claim.allSealedBidsDelivered.totalInvitedCount}). Bid Committee Selection is now available.`,
            timestamp,
            status: 'Delivered',
          });
          mcmsStore.addAudit(
            user.username,
            user.roles.join(', '),
            claim.form.branchId,
            'BIDDER_SUBMISSIONS_ACKNOWLEDGED',
            claim.referenceNumber,
            `Acknowledged and confirmed ${claim.allSealedBidsDelivered.deliveredCount}/${claim.allSealedBidsDelivered.totalInvitedCount} invited bidder submissions.`
          );
        }
        break;
      }

      case 'surveyor_bid_review': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments use direct invoice review and verification instead of competitive price bid review.',
          });
        }
        if (!hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head')) {
          return res.status(403).json({
            error:
              'Requires Surveyor, Surveyor Supervisor, or Surveyor Head role to submit price bid advice.',
          });
        }
        if (!isBidOpenedOrUnlocked(claim)) {
          return res.status(403).json({
            error:
              'Surveyors act as bidders before opening day and cannot review or comment on other bids until bidding is officially opened.',
          });
        }
        if (claim.bids.length === 0) {
          return res.status(400).json({
            error: 'At least one bid must be submitted before adding Surveyor price bid feedback.',
          });
        }
        const validVerdicts: SurveyorBidPriceVerdict[] = [
          'Recommended',
          'Fair / Market Price',
          'Overpriced',
          'Underquoted / Risk',
        ];
        const reviewsInput = Array.isArray(payload?.bidReviews)
          ? (payload.bidReviews as Array<{
              bidId?: string;
              verdict?: string;
              comment?: string;
            }>)
          : [];

        const reviewMap = new Map<
          string,
          { verdict: SurveyorBidPriceVerdict; comment: string }
        >();
        for (const r of reviewsInput) {
          const bidId = String(r?.bidId || '').trim();
          const verdict = String(r?.verdict || '').trim() as SurveyorBidPriceVerdict;
          if (!bidId || !validVerdicts.includes(verdict)) continue;
          reviewMap.set(bidId, {
            verdict,
            comment: String(r?.comment || '').trim().slice(0, 300),
          });
        }

        const recommendedBidId = String(payload?.recommendedBidId || '').trim();
        if (recommendedBidId) {
          const targetBid = claim.bids.find((b) => b.id === recommendedBidId);
          if (!targetBid) {
            return res.status(404).json({
              error: 'Selected recommended garage bid was not found on this claim.',
            });
          }
          if (mcmsStore.isSurveyorBidderId(targetBid.garageId)) {
            return res.status(400).json({
              error:
                'Advisory recommendation for Work Order award must point to an external Garage bid.',
            });
          }
        }

        const overallComment = String(payload?.overallComment || '')
          .trim()
          .slice(0, 600);
        if (reviewMap.size === 0 && !overallComment && !recommendedBidId) {
          return res.status(400).json({
            error: 'Provide at least one price bid verdict, recommendation, or technical comment.',
          });
        }

        claim.bids = claim.bids.map((b) => {
          const rev = reviewMap.get(b.id);
          if (!rev) return b;
          return {
            ...b,
            surveyorPriceVerdict: rev.verdict,
            ...(rev.comment ? { surveyorPriceComment: rev.comment } : {}),
            surveyorReviewedByName: user.fullName,
            surveyorReviewedAt: timestamp,
          };
        });

        claim.surveyorBidOpinion = {
          ...(recommendedBidId ? { recommendedBidId } : {}),
          comment: overallComment,
          reviewedByUserId: user.id,
          reviewedByName: user.fullName,
          reviewedAt: timestamp,
        };

        const recBidName = recommendedBidId
          ? claim.bids.find((b) => b.id === recommendedBidId)?.garageName
          : undefined;

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Surveyor Price Bid Feedback Recorded',
          message: `Surveyor ${user.fullName} evaluated submitted price bids${
            recBidName ? ` (Advisory Pick: ${recBidName})` : ''
          }.${overallComment ? ` "${overallComment}"` : ''}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'propose_bid_committee': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or Bid Committee formation.',
          });
        }
        if (!hasRole('Claim Adjuster')) {
          return res.status(403).json({
            error: 'Only Claim Adjuster may add or propose a Bid Committee for approval.',
          });
        }
        if (
          (!claim.surveyorReportSummary &&
            !isPreliminaryReportApproved(claim.preliminaryReport)) ||
          claim.clientFeedbackStatus !== 'Approved'
        ) {
          return res.status(400).json({
            error:
              'Approved Preliminary Assessment Report and client approval must be completed before forming a Bid Committee.',
          });
        }
        if (claim.bidInvitationStatus !== 'Open for Bids') {
          return res.status(400).json({
            error:
              'Garage invitations must be approved and open for bids before initiating Bid Committee Selection.',
          });
        }
        const isDigitalMethod =
          (claim.bidReturnMethod || 'Digital Form') === 'Digital Form';
        const endDateArrived = isDigitalMethod && isBidEndDateReached(claim);
        const allSubmitted = mcmsStore.areAllInvitedBidsSubmitted(claim);
        if (!allSubmitted && !endDateArrived) {
          return res.status(400).json({
            error:
              'Bid Committee Selection Request becomes available after all invited bidders submit their bids or once the bid end date arrives.',
          });
        }
        if (allSubmitted) {
          mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);
          // For Digital Form, all bidders submitting before deadline directly notifies Claim Adjuster to prepare Bid Committee.
          if (
            !isDigitalMethod &&
            !endDateArrived &&
            (!claim.allSealedBidsDelivered?.allDelivered ||
              (claim.allSealedBidsDelivered.acknowledgedByUserIds || []).length === 0)
          ) {
            return res.status(400).json({
              error:
                'Acknowledge and confirm the invited bidder submissions before initiating Bid Committee Selection.',
            });
          }
        }
        if (claim.bidCommittee?.status === 'Approved') {
          return res.status(400).json({
            error: 'Bid Committee is already approved by Claim Manager.',
          });
        }

        const rawMemberIds = Array.isArray(payload?.memberIds)
          ? Array.from(new Set(payload.memberIds.map(String).filter(Boolean)))
          : [];
        if (rawMemberIds.length === 0) {
          return res.status(400).json({
            error: 'Select at least one active internal staff member for the Bid Committee.',
          });
        }

        const validStaffMap = new Map(
          mcmsStore.users
            .filter((u) => u.portalType === 'staff' && u.status === 'Active')
            .map((u) => [u.id, u])
        );
        const validMemberUsers = rawMemberIds
          .map((id) => validStaffMap.get(id))
          .filter((u): u is NonNullable<typeof u> => Boolean(u));
        if (validMemberUsers.length !== rawMemberIds.length) {
          return res.status(400).json({
            error: 'One or more selected Bid Committee members are not active staff accounts.',
          });
        }
        if (validMemberUsers.some((u) => u.userGroup !== 'Operational')) {
          return res.status(400).json({
            error:
              'Only staff members in the Operational user group may be added to the Bid Committee.',
          });
        }
        if (
          !isExecutive &&
          validMemberUsers.some((u) => !user.branchId || u.branchId !== user.branchId)
        ) {
          return res.status(403).json({
            error:
              'Claim Adjuster can only select Bid Committee members from their own branch.',
          });
        }

        const members: BidCommitteeMemberRecord[] = validMemberUsers.map((u) => ({
          userId: u.id,
          fullName: u.fullName,
          ...(u.title ? { title: u.title } : {}),
          ...(u.titleAmharic ? { titleAmharic: u.titleAmharic } : {}),
          username: u.username,
          employeeId: u.employeeId,
          roles: u.roles,
          isRecorder: false,
          approvalStatus: 'Pending',
          openingApprovalStatus: 'Pending',
        }));

        const wasPending = claim.bidCommittee?.status === 'Pending Approval';
        claim.bidCommittee = {
          status: 'Pending Approval',
          members,
          preparedByUserId: user.id,
          preparedByName: user.fullName,
          preparedAt: timestamp,
        };
        delete claim.sealedBidResult;

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: wasPending
            ? 'Bid Committee Proposal Updated'
            : 'Bid Committee Proposed for Approval',
          message: `Claim Adjuster ${user.fullName} proposed a ${members.length}-member Bid Committee, awaiting Claim Manager approval.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'approve_bid_committee': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or Bid Committee formation.',
          });
        }
        if (!hasRole('Claim Manager', 'Director', 'Vice Director')) {
          return res.status(403).json({
            error:
              'Only Claim Manager, Director, or Vice Director may approve or return the Bid Committee.',
          });
        }
        if (!claim.bidCommittee || claim.bidCommittee.status !== 'Pending Approval') {
          return res.status(400).json({
            error: 'Bid Committee must be proposed by Claim Adjuster before approval.',
          });
        }
        if (claim.bidCommittee.preparedByUserId === user.id) {
          return res.status(403).json({
            error:
              'Separation of duties violation: preparer cannot approve their own Bid Committee proposal (Section 3.4).',
          });
        }

        const decision = payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        if (decision === 'Rejected') {
          const note = String(
            payload?.note || 'Returned for Bid Committee review.'
          )
            .trim()
            .slice(0, 400);
          claim.bidCommittee.status = 'Rejected';
          claim.bidCommittee.rejectionNote = note;
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Bid Committee Proposal Returned',
            message: `Bid Committee returned by ${user.fullName}: ${note}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }

        const recorderUserId = String(payload?.recorderUserId || '').trim();
        const recorderMember = claim.bidCommittee.members.find(
          (m) => m.userId === recorderUserId
        );
        if (!recorderMember) {
          return res.status(400).json({
            error:
              'Appoint a Bid Committee member to register and submit the Sealed Bid Result before approving.',
          });
        }

        claim.bidCommittee.recorderUserId = recorderMember.userId;
        claim.bidCommittee.recorderName = recorderMember.fullName;
        claim.bidCommittee.members = claim.bidCommittee.members.map((m) => ({
          ...m,
          isRecorder: m.userId === recorderMember.userId,
          approvalStatus: 'Pending',
          approvedAt: undefined,
          comment: undefined,
          openingApprovalStatus: 'Pending',
          openingApprovedAt: undefined,
          openingComment: undefined,
        }));
        claim.bidCommittee.status = 'Approved';
        claim.bidCommittee.approvedByUserId = user.id;
        claim.bidCommittee.approvedByName = user.fullName;
        claim.bidCommittee.approvedAt = timestamp;
        delete claim.bidCommittee.rejectionNote;

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Bid Committee Approved & Recorder Appointed',
          message:
            (claim.bidReturnMethod || 'Digital Form') === 'Digital Form'
              ? `${user.fullName} approved the ${claim.bidCommittee.members.length}-member Bid Committee and appointed ${recorderMember.fullName} as Bid Recorder. Bid submissions and edits are now closed (acting like deadline day). ${recorderMember.fullName} may now call the Bid Committee to approve opening — submitted bids stay hidden until all members approve.`
              : `${user.fullName} approved the ${claim.bidCommittee.members.length}-member Bid Committee and appointed ${recorderMember.fullName} to register and submit the Sealed Bid Result.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'appoint_bid_committee_recorder': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or Bid Committee formation.',
          });
        }
        if (!hasRole('Claim Manager', 'Director', 'Vice Director', 'Claim Adjuster')) {
          return res.status(403).json({
            error:
              'Only Claim Manager, Director, Vice Director, or Claim Adjuster may appoint the Sealed Bid Result recorder.',
          });
        }
        if (!claim.bidCommittee || claim.bidCommittee.status !== 'Approved') {
          return res.status(400).json({
            error:
              'Bid Committee must be approved before appointing or changing the recorder.',
          });
        }
        const recorderUserId = String(payload?.recorderUserId || '').trim();
        const recorderMember = claim.bidCommittee.members.find(
          (m) => m.userId === recorderUserId
        );
        if (!recorderMember) {
          return res.status(400).json({
            error: 'Selected recorder must be an approved member of this Bid Committee.',
          });
        }

        claim.bidCommittee.recorderUserId = recorderMember.userId;
        claim.bidCommittee.recorderName = recorderMember.fullName;
        claim.bidCommittee.members = claim.bidCommittee.members.map((m) => ({
          ...m,
          isRecorder: m.userId === recorderMember.userId,
        }));

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Sealed Bid Result Recorder Appointed',
          message: `${user.fullName} appointed Bid Committee member ${recorderMember.fullName} to register and submit the Sealed Bid Result.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'submit_sealed_bid_result': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or Bid Committee formation.',
          });
        }
        if (!claim.bidCommittee || claim.bidCommittee.status !== 'Approved') {
          return res.status(400).json({
            error:
              'Bid Committee must be approved by Claim Manager or Director before submitting the Sealed Bid Result.',
          });
        }
        const isClaimAdjusterSubmitter = hasRole('Claim Adjuster');
        const isAppointedRecorderSubmitter = Boolean(
          claim.bidCommittee.recorderUserId &&
            claim.bidCommittee.recorderUserId === user.id
        );
        if (!isClaimAdjusterSubmitter) {
          if (!claim.bidCommittee.recorderUserId) {
            return res.status(403).json({
              error:
                'Claim Manager or Director must appoint a Bid Committee recorder before the Sealed Bid Result can be submitted.',
            });
          }
          if (!isAppointedRecorderSubmitter) {
            return res.status(403).json({
              error: `Only the appointed Bid Committee recorder (${
                claim.bidCommittee.recorderName || 'selected appointee'
              }) or Claim Adjuster is authorized to submit the Sealed Bid Result.`,
            });
          }
        }
        if (claim.bids.length === 0) {
          return res.status(400).json({
            error:
              'Record at least one opened sealed bid before submitting the Sealed Bid Result for committee member approvals.',
          });
        }

        const openingDate = String(
          payload?.openingDate || new Date().toISOString().slice(0, 10)
        ).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(openingDate)) {
          return res.status(400).json({
            error: 'Valid Bid Opening Date (YYYY-MM-DD) is required.',
          });
        }
        const tenderBoxRef = String(payload?.tenderBoxRef || '').trim().slice(0, 80);
        const summaryNote = String(payload?.summaryNote || '').trim().slice(0, 600);

        claim.bidCommittee.members = claim.bidCommittee.members.map((m) => ({
          ...m,
          approvalStatus: 'Pending',
          approvedAt: undefined,
          comment: undefined,
        }));

        claim.sealedBidResult = {
          status: 'Submitted',
          submittedByUserId: user.id,
          submittedByName: user.fullName,
          submittedAt: timestamp,
          openingDate,
          ...(tenderBoxRef ? { tenderBoxRef } : {}),
          ...(summaryNote ? { summaryNote } : {}),
          unlockedForAnalysis: false,
          memberApprovalsUpdatedAt: timestamp,
        };

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: claim.tenderAnalysis
            ? 'Sealed Bid Result & Bid Analysis Submitted for Committee Approval'
            : 'Sealed Bid Result Submitted for Committee Approval',
          message: `${
            isAppointedRecorderSubmitter
              ? `Appointed recorder ${user.fullName}`
              : `Claim Adjuster ${user.fullName}`
          } registered and submitted the Sealed Bid Result${
            claim.tenderAnalysis
              ? ` and Bid Analysis (${claim.tenderAnalysis.analysisRef})`
              : ''
          } (${claim.bids.length} bid(s), Opening Date: ${openingDate}). Each Bid Committee member must individually approve before awarding the winning bidder.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'approve_sealed_bid_result': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or Bid Committee formation.',
          });
        }
        if (!claim.bidCommittee || claim.bidCommittee.status !== 'Approved') {
          return res.status(400).json({
            error: 'No approved Bid Committee exists on this claim.',
          });
        }
        if (!claim.sealedBidResult || claim.sealedBidResult.status === 'None') {
          return res.status(400).json({
            error:
              'A Bid Committee member must submit the Sealed Bid Result before members can approve it.',
          });
        }
        const memberIndex = claim.bidCommittee.members.findIndex(
          (m) => m.userId === user.id
        );
        if (memberIndex === -1) {
          return res.status(403).json({
            error:
              'Only appointed members of this claim’s Bid Committee may approve or return the Sealed Bid Result.',
          });
        }

        const decision: 'Approved' | 'Rejected' =
          payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        const comment = String(payload?.comment || '').trim().slice(0, 300);

        claim.bidCommittee.members = claim.bidCommittee.members.map((m) =>
          m.userId === user.id
            ? {
                ...m,
                approvalStatus: decision,
                approvedAt: timestamp,
                ...(comment ? { comment } : { comment: undefined }),
              }
            : m
        );

        const approvedCount = claim.bidCommittee.members.filter(
          (m) => m.approvalStatus === 'Approved'
        ).length;
        const anyRejected = claim.bidCommittee.members.some(
          (m) => m.approvalStatus === 'Rejected'
        );
        const allApproved =
          claim.bidCommittee.members.length > 0 &&
          approvedCount === claim.bidCommittee.members.length;

        claim.sealedBidResult.memberApprovalsUpdatedAt = timestamp;
        if (anyRejected) {
          claim.sealedBidResult.status = 'Rejected';
          claim.sealedBidResult.unlockedForAnalysis = false;
        } else if (allApproved) {
          claim.sealedBidResult.status = 'Approved';
          claim.sealedBidResult.unlockedForAnalysis = true;
          mcmsStore.maintainBidAnalysisForClaim(claim, user, timestamp);
        } else {
          claim.sealedBidResult.status = 'Submitted';
          claim.sealedBidResult.unlockedForAnalysis = false;
        }

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: allApproved
            ? 'All Bid Committee Members Approved Sealed Result & Bid Analysis'
            : decision === 'Rejected'
            ? 'Sealed Bid Result Returned by Committee Member'
            : 'Bid Committee Member Approved Sealed Bid Result',
          message: allApproved
            ? `Final committee approval by ${user.fullName} (${approvedCount}/${claim.bidCommittee.members.length}). Award & winning bidder selection are now unlocked.`
            : decision === 'Rejected'
            ? `Committee member ${user.fullName} returned the Sealed Bid Result${
                comment ? `: ${comment}` : '.'
              }`
            : `Committee member ${user.fullName} approved the Sealed Bid Result (${approvedCount}/${claim.bidCommittee.members.length} approved).`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'request_bid_opening': {
        if (isJointClaim) {
          return res.status(400).json({
            error: 'Joint assessments do not require digital bid opening requests.',
          });
        }
        if ((claim.bidReturnMethod || 'Digital Form') !== 'Digital Form') {
          return res.status(400).json({
            error: 'Opening requests apply only to Digital Form bidding.',
          });
        }
        if (!claim.bidCommittee || claim.bidCommittee.status !== 'Approved') {
          return res.status(400).json({
            error: 'An approved Bid Committee is required before requesting bid opening.',
          });
        }
        const isOpener = Boolean(
          claim.bidCommittee.recorderUserId &&
            claim.bidCommittee.recorderUserId === user.id
        );
        if (
          !isOpener &&
          !hasRole('Claim Manager', 'Director', 'Vice Director')
        ) {
          return res.status(403).json({
            error:
              'Only the Claim Manager (or the appointed Bid Committee Opener / Recorder) may submit an opening request to the Bid Committee.',
          });
        }
        const endArrived = isBidEndDateReached(claim);
        const allSubmitted = mcmsStore.areAllInvitedBidsSubmitted(claim);
        if (!endArrived && !allSubmitted) {
          return res.status(400).json({
            error:
              'Before the deadline day, all invited bidders (including approved Surveyor bid) must submit before requesting early opening.',
          });
        }
        const reqNote = String(payload?.note || '').trim().slice(0, 300);
        claim.bidOpeningRequested = true;
        claim.bidOpeningRequestedByUserId = user.id;
        claim.bidOpeningRequestedByName = user.fullName;
        claim.bidOpeningRequestedAt = timestamp;
        if (reqNote) {
          claim.bidOpeningRequestNote = reqNote;
        } else {
          delete claim.bidOpeningRequestNote;
        }
        claim.bidOpeningApproved = false;
        delete claim.bidOpeningApprovedAt;
        claim.bidCommittee.members = claim.bidCommittee.members.map((m) => ({
          ...m,
          openingApprovalStatus: 'Pending',
          openingApprovedAt: undefined,
          openingComment: undefined,
        }));
        claim.notifications.unshift({
          id: `notif-${Date.now()}-open-req`,
          channel: 'In-App',
          eventTitle: endArrived
            ? 'Digital Bid Opening Approval Requested by Opener'
            : 'Early Digital Bid Opening Requested — All Bidders Submitted',
          message: `${user.fullName} requested all ${claim.bidCommittee.members.length} Bid Committee member(s) to approve opening submitted digital bids for analysis${reqNote ? `: "${reqNote}"` : '.'} No one can view submitted bids until every committee member approves.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'approve_bid_opening': {
        if (isJointClaim) {
          return res.status(400).json({
            error: 'Joint assessments do not require digital bid opening approval.',
          });
        }
        if (!claim.bidCommittee || claim.bidCommittee.status !== 'Approved') {
          return res.status(400).json({
            error: 'An approved Bid Committee is required before approving bid opening.',
          });
        }
        const canOpenNow =
          !claim.bidEndDate ||
          isBidEndDateReached(claim) ||
          (Boolean(claim.bidOpeningRequested) &&
            mcmsStore.areAllInvitedBidsSubmitted(claim));
        if (!canOpenNow) {
          return res.status(400).json({
            error: `Digital bids cannot be opened before the bid end date (${formatBidEndDateDisplay(claim.bidEndDate)}) unless all invited bidders have submitted and the Manager / Opener requests early opening.`,
          });
        }
        const memberIdx = claim.bidCommittee.members.findIndex(
          (m) => m.userId === user.id
        );
        if (memberIdx === -1) {
          return res.status(403).json({
            error: 'Only appointed Bid Committee members may approve digital bid opening.',
          });
        }
        const openingDecision: 'Approved' | 'Rejected' =
          payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        const openingComment = String(payload?.comment || '').trim().slice(0, 300);
        claim.bidCommittee.members = claim.bidCommittee.members.map((m) =>
          m.userId === user.id
            ? {
                ...m,
                openingApprovalStatus: openingDecision,
                openingApprovedAt: timestamp,
                ...(openingComment
                  ? { openingComment }
                  : { openingComment: undefined }),
              }
            : m
        );
        const approvedOpenCount = claim.bidCommittee.members.filter(
          (m) => m.openingApprovalStatus === 'Approved'
        ).length;
        const allOpenApproved =
          claim.bidCommittee.members.length > 0 &&
          approvedOpenCount === claim.bidCommittee.members.length;
        if (allOpenApproved) {
          claim.bidOpeningApproved = true;
          claim.bidOpeningApprovedAt = timestamp;
        } else {
          claim.bidOpeningApproved = false;
          delete claim.bidOpeningApprovedAt;
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: allOpenApproved
            ? 'Digital Bids Unlocked — All Bid Committee Members Approved Opening'
            : openingDecision === 'Rejected'
            ? 'Digital Bid Opening Declined by Committee Member'
            : 'Bid Committee Member Approved Digital Bid Opening',
          message: allOpenApproved
            ? `Final opening approval by ${user.fullName} (${approvedOpenCount}/${claim.bidCommittee.members.length}). Submitted digital bids are now visible for viewing and analysis.`
            : openingDecision === 'Rejected'
            ? `Committee member ${user.fullName} declined opening${openingComment ? `: ${openingComment}` : '.'}`
            : `Committee member ${user.fullName} approved digital bid opening (${approvedOpenCount}/${claim.bidCommittee.members.length} approved). Bids remain hidden until all members approve.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'reinitiate_digital_rebid': {
        if (isJointClaim) {
          return res.status(400).json({
            error: 'Joint assessments do not use Digital Form bidding or rebid.',
          });
        }
        if (!hasRole('Claim Manager', 'Director', 'Vice Director')) {
          return res.status(403).json({
            error: 'Only Claim Manager (or Director / Vice Director) may reinitiate a Digital Form rebid.',
          });
        }
        if ((claim.bidReturnMethod || 'Digital Form') !== 'Digital Form') {
          return res.status(400).json({
            error: 'Rebid under the 75% submission rule applies only to Digital Form bidding.',
          });
        }
        if (claim.bidInvitationStatus !== 'Open for Bids') {
          return res.status(400).json({
            error: 'Bidding must be open before reinitiating a rebid.',
          });
        }
        if (!isBidEndDateReached(claim)) {
          return res.status(400).json({
            error: `Rebid can only be reinitiated after the bid deadline (${formatBidEndDateDisplay(claim.bidEndDate)}) has passed.`,
          });
        }
        const stats = getDigitalBidSubmissionStats(claim);
        if (!stats.isBelow75Percent) {
          return res.status(400).json({
            error: `Rebid requires fewer than 75% of invited bidders submitted (currently ${stats.submittedCount}/${stats.totalInvited} · ${stats.percent}%).`,
          });
        }
        const durationDays = Number(
          payload?.durationDays ?? claim.bidDurationDays ?? 7
        );
        if (
          !Number.isInteger(durationDays) ||
          durationDays < 1 ||
          durationDays > 90
        ) {
          return res.status(400).json({
            error: 'Enter a valid rebid duration in days (1–90).',
          });
        }
        const reason = String(payload?.reason || '').trim().slice(0, 400);

        // Preserve Surveyor submitted bid results intact; clear non-surveyor garage bids for the new round.
        const preservedSurveyorBids = (claim.bids || []).filter((b) =>
          mcmsStore.isSurveyorBidderId(b.garageId)
        );
        const clearedGarageBidsCount =
          (claim.bids || []).length - preservedSurveyorBids.length;
        claim.bids = preservedSurveyorBids;

        const nowIso = new Date().toISOString();
        const newEndIso = new Date(
          Date.now() + durationDays * 24 * 60 * 60 * 1000
        ).toISOString();
        claim.bidDurationDays = durationDays;
        claim.bidSubmittedAt = nowIso;
        claim.bidEndDate = newEndIso;
        claim.bidEndDateNotified = false;
        delete claim.bidOpeningRequested;
        delete claim.bidOpeningRequestedByUserId;
        delete claim.bidOpeningRequestedByName;
        delete claim.bidOpeningRequestedAt;
        delete claim.bidOpeningRequestNote;
        delete claim.bidOpeningApproved;
        delete claim.bidOpeningApprovedAt;
        delete claim.bidCommittee;
        delete claim.sealedBidResult;
        delete claim.bidAnalysis;
        delete claim.tenderAnalysis;
        delete claim.allSealedBidsDelivered;

        const nextRebidCount = (claim.rebidCount || 0) + 1;
        claim.rebidCount = nextRebidCount;
        claim.lastRebidAt = timestamp;
        claim.lastRebidByName = user.fullName;
        claim.lastRebidDurationDays = durationDays;
        if (reason) {
          claim.lastRebidReason = reason;
        } else {
          delete claim.lastRebidReason;
        }

        mcmsStore.syncAllSealedBidsDeliveredNotification(claim, user, timestamp);

        claim.notifications.unshift({
          id: `notif-${Date.now()}-rebid`,
          channel: 'In-App',
          eventTitle: `Digital Form Rebid #${nextRebidCount} Reinitiated (${stats.percent}% Submitted < 75%)`,
          message: `${user.fullName} reinitiated Digital Form Rebid #${nextRebidCount} because only ${stats.submittedCount}/${stats.totalInvited} (${stats.percent}%) invited bidders submitted before deadline. New deadline: ${formatBidEndDateDisplay(newEndIso)} (${durationDays} day(s)). Surveyor submitted result(s) preserved (${preservedSurveyorBids.length}); ${clearedGarageBidsCount} previous garage bid(s) cleared.${reason ? ` Reason: ${reason}` : ''}`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Staff',
          recipientRoles: ['Claim Adjuster', 'Surveyor', 'Staff'],
        });
        break;
      }

      case 'prepare_tender_analysis': {
        if (isJointClaim) {
          return res.status(400).json({
            error:
              'Joint assessments do not require bid invitation or Tender Analysis.',
          });
        }
        if (!claim.bidCommittee || claim.bidCommittee.status !== 'Approved') {
          return res.status(400).json({
            error: 'Approved Bid Committee is required before preparing Bid / Tender Analysis.',
          });
        }
        if (
          (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
          (Boolean(claim.bidEndDate) || Boolean(claim.bidOpeningRequested)) &&
          !areDigitalBidsUnlockedForViewing(claim)
        ) {
          return res.status(403).json({
            error:
              'Submitted digital bids remain locked until all Bid Committee members approve the opener request.',
          });
        }
        const isMember = claim.bidCommittee.members.some((m) => m.userId === user.id);
        const isAppointedRecorder = Boolean(
          claim.bidCommittee.recorderUserId &&
            claim.bidCommittee.recorderUserId === user.id
        );
        const isClaimAdjusterActor = hasRole('Claim Adjuster');
        const isAuthorizedEditor =
          isAppointedRecorder ||
          isClaimAdjusterActor ||
          isMember ||
          hasRole('Claim Manager', 'Underwriting Manager', 'Director', 'Vice Director');
        const hasExistingUserAnalysis = Boolean(
          claim.tenderAnalysis && !claim.tenderAnalysis.isAutoGenerated
        );
        if (!isAuthorizedEditor) {
          return res.status(403).json({
            error:
              'Only the appointed Bid Committee recorder, Claim Adjuster, Bid Committee members, Claim Manager, Underwriting Manager, Director, or Vice Director may prepare or modify Bid / Tender Analysis.',
          });
        }
        if (hasExistingUserAnalysis) {
          if (payload?.explicitModifyRequest !== true) {
            return res.status(400).json({
              error:
                'Existing Bid / Tender Analysis records cannot be overwritten automatically. Confirm an explicit modification request with a reason.',
            });
          }
          const changeReason = String(payload?.changeReason || '').trim();
          if (changeReason.length < 3) {
            return res.status(400).json({
              error:
                'Provide a change justification reason (at least 3 characters) to modify existing Bid / Tender Analysis values.',
            });
          }
        }
        if (claim.bids.length === 0) {
          return res.status(400).json({
            error: 'At least one bid must be recorded to prepare Tender Analysis.',
          });
        }

        const evaluationSummary = String(payload?.evaluationSummary || '')
          .trim()
          .slice(0, 1200);
        const committeeDecisionNote = String(payload?.committeeDecisionNote || '')
          .trim()
          .slice(0, 1000);
        if (!evaluationSummary || !committeeDecisionNote) {
          return res.status(400).json({
            error:
              'Evaluation Summary and Committee Decision Note are required to prepare Tender Analysis.',
          });
        }

        const priceComparisonNote = String(payload?.priceComparisonNote || '')
          .trim()
          .slice(0, 800);
        const completionComparisonNote = String(payload?.completionComparisonNote || '')
          .trim()
          .slice(0, 800);

        const recommendedBidId = String(payload?.recommendedBidId || '').trim();
        let recommendedBid = recommendedBidId
          ? claim.bids.find((b) => b.id === recommendedBidId)
          : undefined;
        if (recommendedBidId && !recommendedBid) {
          return res.status(404).json({
            error: 'Selected recommended garage bid was not found on this claim.',
          });
        }
        if (recommendedBid && mcmsStore.isSurveyorBidderId(recommendedBid.garageId)) {
          return res.status(400).json({
            error:
              'Tender Analysis winning recommendation must be an external Garage bidder, not the internal Surveyor benchmark.',
          });
        }

        const externalSorted = [...claim.bids]
          .filter((b) => !mcmsStore.isSurveyorBidderId(b.garageId))
          .sort((a, b) =>
            a.totalAmountETB !== b.totalAmountETB
              ? a.totalAmountETB - b.totalAmountETB
              : a.completionDays - b.completionDays
          );
        const lowestGarageBid = externalSorted[0];
        if (!recommendedBid && lowestGarageBid) {
          recommendedBid = lowestGarageBid;
        }
        const surveyorBenchmarkBid = claim.bids.find((b) =>
          mcmsStore.isSurveyorBidderId(b.garageId)
        );
        const analysisDate = String(
          payload?.analysisDate || new Date().toISOString().slice(0, 10)
        ).trim();
        const analysisRef =
          String(payload?.analysisRef || '').trim().slice(0, 60) ||
          `TA-${claim.claimNumber || claim.referenceNumber}`;

        const prevTenderSnapshot = claim.tenderAnalysis
          ? {
              analysisRef: claim.tenderAnalysis.analysisRef,
              recommendedGarageName: claim.tenderAnalysis.recommendedGarageName,
              evaluationSummary: claim.tenderAnalysis.evaluationSummary,
              priceComparisonNote: claim.tenderAnalysis.priceComparisonNote,
              completionComparisonNote:
                claim.tenderAnalysis.completionComparisonNote,
              committeeDecisionNote: claim.tenderAnalysis.committeeDecisionNote,
            }
          : undefined;

        claim.tenderAnalysis = {
          analysisRef,
          analysisDate,
          preparedByUserId: claim.tenderAnalysis?.preparedByUserId &&
            claim.tenderAnalysis.preparedByUserId !== 'system'
            ? claim.tenderAnalysis.preparedByUserId
            : user.id,
          preparedByName: claim.tenderAnalysis?.preparedByName &&
            claim.tenderAnalysis.preparedByUserId !== 'system'
            ? claim.tenderAnalysis.preparedByName
            : user.fullName,
          preparedAt: claim.tenderAnalysis?.preparedAt || timestamp,
          ...(recommendedBid
            ? {
                recommendedBidId: recommendedBid.id,
                recommendedGarageId: recommendedBid.garageId,
                recommendedGarageName: mcmsStore.resolveBidderName(
                  recommendedBid.garageId,
                  claim
                ),
              }
            : {}),
          ...(lowestGarageBid
            ? {
                lowestBidId: lowestGarageBid.id,
                lowestGarageName: mcmsStore.resolveBidderName(
                  lowestGarageBid.garageId,
                  claim
                ),
                lowestAmountETB: lowestGarageBid.totalAmountETB,
              }
            : {}),
          ...(surveyorBenchmarkBid
            ? {
                surveyorBenchmarkBidId: surveyorBenchmarkBid.id,
                surveyorBenchmarkAmountETB: surveyorBenchmarkBid.totalAmountETB,
              }
            : {}),
          evaluationSummary,
          ...(priceComparisonNote ? { priceComparisonNote } : {}),
          ...(completionComparisonNote ? { completionComparisonNote } : {}),
          committeeDecisionNote,
          status: 'Prepared',
          isAutoGenerated: false,
          lastModifiedByUserId: user.id,
          lastModifiedByName: user.fullName,
          lastModifiedAt: timestamp,
        };

        mcmsStore.maintainBidAnalysisForClaim(claim, user, timestamp);
        if (claim.bidAnalysis) {
          if (recommendedBid) {
            claim.bidAnalysis.recommendedBidId = recommendedBid.id;
            claim.bidAnalysis.recommendedGarageId = recommendedBid.garageId;
            claim.bidAnalysis.recommendedGarageName = mcmsStore.resolveBidderName(
              recommendedBid.garageId,
              claim
            );
          }
          claim.bidAnalysis.evaluationSummary = evaluationSummary;
          if (priceComparisonNote) {
            claim.bidAnalysis.priceComparisonNote = priceComparisonNote;
          }
          if (completionComparisonNote) {
            claim.bidAnalysis.completionComparisonNote = completionComparisonNote;
          }
          claim.bidAnalysis.committeeDecisionNote = committeeDecisionNote;
          claim.bidAnalysis.lastModifiedByUserId = user.id;
          claim.bidAnalysis.lastModifiedByName = user.fullName;
          claim.bidAnalysis.lastModifiedAt = timestamp;
        }

        const changeReason =
          String(payload?.changeReason || '').trim() ||
          (hasExistingUserAnalysis
            ? 'Explicit Tender Analysis update by authorized user.'
            : 'Bid Committee Tender Analysis prepared and confirmed.');
        mcmsStore.appendBidAnalysisHistory(claim, {
          timestamp,
          actionType: 'EXPLICIT_ANALYSIS_MODIFIED',
          actorUserId: user.id,
          actorName: user.fullName,
          actorRole: user.roles.join(', '),
          reason: changeReason,
          targetField: 'tenderAnalysis',
          ...(prevTenderSnapshot ? { previousValues: prevTenderSnapshot } : {}),
          newValues: {
            analysisRef,
            recommendedGarageName: claim.tenderAnalysis.recommendedGarageName,
            evaluationSummary,
            committeeDecisionNote,
          },
        });

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: hasExistingUserAnalysis
            ? 'Tender Analysis Modified (Explicit Request)'
            : 'Tender Analysis Prepared',
          message: `Tender Analysis (${analysisRef}) ${
            hasExistingUserAnalysis ? 'modified' : 'prepared'
          } by ${user.fullName}${
            claim.tenderAnalysis.recommendedGarageName
              ? ` — Recommended Garage: ${claim.tenderAnalysis.recommendedGarageName}`
              : ''
          }.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'modify_bid_analysis': {
        if (isJointClaim) {
          return res.status(400).json({
            error: 'Joint assessments do not use competitive Bid Analysis.',
          });
        }
        const isCommitteeMember = Boolean(
          claim.bidCommittee?.status === 'Approved' &&
            claim.bidCommittee.members.some((m) => m.userId === user.id)
        );
        const canEditBidAnalysis =
          isCommitteeMember ||
          hasRole('Claim Manager', 'Underwriting Manager', 'Director', 'Vice Director');
        if (!canEditBidAnalysis) {
          return res.status(403).json({
            error:
              'Only authorized users (Claim Manager, Underwriting Manager, Director, Vice Director, or appointed Bid Committee member) may modify existing Bid Analysis values.',
          });
        }
        if (payload?.explicitConfirm !== true) {
          return res.status(400).json({
            error:
              'Explicit user request confirmation is required before modifying existing Bid Analysis records.',
          });
        }
        const reason = String(payload?.reason || '').trim().slice(0, 500);
        if (reason.length < 3) {
          return res.status(400).json({
            error:
              'Provide a change justification reason (at least 3 characters) for audit history.',
          });
        }
        mcmsStore.maintainBidAnalysisForClaim(claim, user, timestamp);
        if (!claim.bidAnalysis) {
          return res.status(404).json({
            error: 'No Bid Analysis record exists on this claim yet.',
          });
        }

        const actorRole = user.roles.join(', ');
        const scope = payload?.scope === 'summary' ? 'summary' : 'entry';

        if (scope === 'entry') {
          const entryId = String(payload?.entryId || '').trim();
          const garageId = String(payload?.garageId || '').trim();
          const target = claim.bidAnalysis.entries.find(
            (e) =>
              (entryId && e.id === entryId) ||
              (garageId && e.garageId === garageId)
          );
          if (!target) {
            return res.status(404).json({
              error: 'Target Bid Analysis entry was not found.',
            });
          }

          const latestBid = claim.bids.find((b) => b.garageId === target.garageId);
          const syncFromLatestBid = Boolean(payload?.syncFromLatestBid && latestBid);
          const nextParts = syncFromLatestBid
            ? latestBid!.partsCostETB
            : Number(payload?.partsCostETB ?? target.partsCostETB);
          const nextLabor = syncFromLatestBid
            ? latestBid!.laborCostETB
            : Number(payload?.laborCostETB ?? target.laborCostETB);
          const nextDays = syncFromLatestBid
            ? latestBid!.completionDays
            : Number(payload?.completionDays ?? target.completionDays);

          if (
            !Number.isFinite(nextParts) ||
            !Number.isFinite(nextLabor) ||
            !Number.isFinite(nextDays) ||
            nextParts < 0 ||
            nextLabor < 0 ||
            nextParts + nextLabor <= 0 ||
            nextDays <= 0
          ) {
            return res.status(400).json({
              error:
                'Valid parts cost (>= 0), labor cost (>= 0), total > 0, and completion days (> 0) are required.',
            });
          }

          const prevSnapshot = {
            partsCostETB: target.partsCostETB,
            laborCostETB: target.laborCostETB,
            totalAmountETB: target.totalAmountETB,
            completionDays: target.completionDays,
            status: target.status,
          };

          target.partsCostETB = nextParts;
          target.laborCostETB = nextLabor;
          target.totalAmountETB = nextParts + nextLabor;
          target.completionDays = Math.round(nextDays);
          if (payload?.restore === true) {
            target.status = 'Active';
            delete target.removedByUserId;
            delete target.removedByName;
            delete target.removedByRole;
            delete target.removedAt;
            delete target.removalReason;
          }
          target.lastModifiedByUserId = user.id;
          target.lastModifiedByName = user.fullName;
          target.lastModifiedByRole = actorRole;
          target.lastModifiedAt = timestamp;
          target.modificationReason = reason;

          // Explicitly recalculate active entry rankings/variances upon this explicit user request
          const activeExt = claim.bidAnalysis.entries
            .filter((e) => e.status === 'Active' && !e.isSurveyor)
            .sort((a, b) =>
              a.totalAmountETB !== b.totalAmountETB
                ? a.totalAmountETB - b.totalAmountETB
                : a.completionDays - b.completionDays
            );
          const activeSurv = claim.bidAnalysis.entries.find(
            (e) => e.status === 'Active' && e.isSurveyor
          );
          const lowestExt = activeExt[0];
          const lowestAmt = lowestExt?.totalAmountETB;
          const survAmt = activeSurv?.totalAmountETB;
          const rankMap = new Map<string, number>();
          activeExt.forEach((e, idx) => rankMap.set(e.id, idx + 1));

          for (const e of claim.bidAnalysis.entries) {
            if (e.status !== 'Active') continue;
            e.rank = e.isSurveyor ? undefined : rankMap.get(e.id);
            e.varianceVsLowestETB =
              typeof lowestAmt === 'number' ? e.totalAmountETB - lowestAmt : undefined;
            e.variancePct =
              typeof lowestAmt === 'number' && lowestAmt > 0
                ? Number((((e.totalAmountETB - lowestAmt) / lowestAmt) * 100).toFixed(2))
                : undefined;
            e.varianceVsBenchmarkETB =
              typeof survAmt === 'number' ? e.totalAmountETB - survAmt : undefined;
          }
          if (lowestExt) {
            claim.bidAnalysis.lowestBidId = lowestExt.bidId;
            claim.bidAnalysis.lowestGarageName = lowestExt.garageName;
            claim.bidAnalysis.lowestAmountETB = lowestExt.totalAmountETB;
          }
          if (activeSurv) {
            claim.bidAnalysis.surveyorBenchmarkBidId = activeSurv.bidId;
            claim.bidAnalysis.surveyorBenchmarkAmountETB = activeSurv.totalAmountETB;
          }
          claim.bidAnalysis.lastModifiedByUserId = user.id;
          claim.bidAnalysis.lastModifiedByName = user.fullName;
          claim.bidAnalysis.lastModifiedByRole = actorRole;
          claim.bidAnalysis.lastModifiedAt = timestamp;

          mcmsStore.appendBidAnalysisHistory(claim, {
            timestamp,
            actionType: 'EXPLICIT_ENTRY_MODIFIED',
            actorUserId: user.id,
            actorName: user.fullName,
            actorRole,
            reason,
            targetGarageId: target.garageId,
            targetBidderName: target.garageName,
            previousValues: prevSnapshot,
            newValues: {
              partsCostETB: target.partsCostETB,
              laborCostETB: target.laborCostETB,
              totalAmountETB: target.totalAmountETB,
              completionDays: target.completionDays,
              status: target.status,
            },
          });
          mcmsStore.addAudit(
            user.username,
            actorRole,
            claim.form.branchId,
            'BID_ANALYSIS_MODIFIED',
            claim.referenceNumber,
            `Modified Bid Analysis entry for ${target.garageName} (${prevSnapshot.totalAmountETB.toLocaleString()} → ${target.totalAmountETB.toLocaleString()} ETB). Reason: ${reason}`
          );
          break;
        }

        // scope === 'summary'
        const prevSummary = {
          recommendedGarageName: claim.bidAnalysis.recommendedGarageName,
          evaluationSummary: claim.bidAnalysis.evaluationSummary,
          priceComparisonNote: claim.bidAnalysis.priceComparisonNote,
          completionComparisonNote: claim.bidAnalysis.completionComparisonNote,
          committeeDecisionNote: claim.bidAnalysis.committeeDecisionNote,
          status: claim.bidAnalysis.status,
        };
        if (payload?.restore === true) {
          claim.bidAnalysis.status = 'Active';
          delete claim.bidAnalysis.removedByUserId;
          delete claim.bidAnalysis.removedByName;
          delete claim.bidAnalysis.removedByRole;
          delete claim.bidAnalysis.removedAt;
          delete claim.bidAnalysis.removalReason;
        }
        if (payload?.recommendedBidId !== undefined) {
          const recId = String(payload.recommendedBidId || '').trim();
          if (recId) {
            const matchedEntry = claim.bidAnalysis.entries.find(
              (e) => e.bidId === recId || e.garageId === recId
            );
            if (!matchedEntry || matchedEntry.isSurveyor) {
              return res.status(400).json({
                error:
                  'Select a valid external Garage entry as the recommended bidder.',
              });
            }
            claim.bidAnalysis.recommendedBidId = matchedEntry.bidId;
            claim.bidAnalysis.recommendedGarageId = matchedEntry.garageId;
            claim.bidAnalysis.recommendedGarageName = matchedEntry.garageName;
          }
        }
        if (payload?.evaluationSummary !== undefined) {
          claim.bidAnalysis.evaluationSummary = String(
            payload.evaluationSummary || ''
          )
            .trim()
            .slice(0, 1200);
        }
        if (payload?.priceComparisonNote !== undefined) {
          claim.bidAnalysis.priceComparisonNote = String(
            payload.priceComparisonNote || ''
          )
            .trim()
            .slice(0, 800);
        }
        if (payload?.completionComparisonNote !== undefined) {
          claim.bidAnalysis.completionComparisonNote = String(
            payload.completionComparisonNote || ''
          )
            .trim()
            .slice(0, 800);
        }
        if (payload?.committeeDecisionNote !== undefined) {
          claim.bidAnalysis.committeeDecisionNote = String(
            payload.committeeDecisionNote || ''
          )
            .trim()
            .slice(0, 1000);
        }
        claim.bidAnalysis.lastModifiedByUserId = user.id;
        claim.bidAnalysis.lastModifiedByName = user.fullName;
        claim.bidAnalysis.lastModifiedByRole = actorRole;
        claim.bidAnalysis.lastModifiedAt = timestamp;

        if (claim.tenderAnalysis) {
          claim.tenderAnalysis.recommendedBidId = claim.bidAnalysis.recommendedBidId;
          claim.tenderAnalysis.recommendedGarageId =
            claim.bidAnalysis.recommendedGarageId;
          claim.tenderAnalysis.recommendedGarageName =
            claim.bidAnalysis.recommendedGarageName;
          if (claim.bidAnalysis.evaluationSummary) {
            claim.tenderAnalysis.evaluationSummary =
              claim.bidAnalysis.evaluationSummary;
          }
          claim.tenderAnalysis.priceComparisonNote =
            claim.bidAnalysis.priceComparisonNote;
          claim.tenderAnalysis.completionComparisonNote =
            claim.bidAnalysis.completionComparisonNote;
          if (claim.bidAnalysis.committeeDecisionNote) {
            claim.tenderAnalysis.committeeDecisionNote =
              claim.bidAnalysis.committeeDecisionNote;
          }
          claim.tenderAnalysis.isAutoGenerated = false;
          claim.tenderAnalysis.lastModifiedByUserId = user.id;
          claim.tenderAnalysis.lastModifiedByName = user.fullName;
          claim.tenderAnalysis.lastModifiedAt = timestamp;
        }

        mcmsStore.appendBidAnalysisHistory(claim, {
          timestamp,
          actionType: 'EXPLICIT_ANALYSIS_MODIFIED',
          actorUserId: user.id,
          actorName: user.fullName,
          actorRole,
          reason,
          targetField: 'summary',
          previousValues: prevSummary,
          newValues: {
            recommendedGarageName: claim.bidAnalysis.recommendedGarageName,
            evaluationSummary: claim.bidAnalysis.evaluationSummary,
            priceComparisonNote: claim.bidAnalysis.priceComparisonNote,
            completionComparisonNote: claim.bidAnalysis.completionComparisonNote,
            committeeDecisionNote: claim.bidAnalysis.committeeDecisionNote,
            status: claim.bidAnalysis.status,
          },
        });
        mcmsStore.addAudit(
          user.username,
          actorRole,
          claim.form.branchId,
          'BID_ANALYSIS_MODIFIED',
          claim.referenceNumber,
          `Explicitly updated Bid Analysis summary by ${user.fullName}. Reason: ${reason}`
        );
        break;
      }

      case 'remove_bid_analysis_entry': {
        if (isJointClaim) {
          return res.status(400).json({
            error: 'Joint assessments do not use competitive Bid Analysis.',
          });
        }
        const isCommitteeMember = Boolean(
          claim.bidCommittee?.status === 'Approved' &&
            claim.bidCommittee.members.some((m) => m.userId === user.id)
        );
        const canRemoveBidAnalysis =
          isCommitteeMember ||
          hasRole('Claim Manager', 'Underwriting Manager', 'Director', 'Vice Director');
        if (!canRemoveBidAnalysis) {
          return res.status(403).json({
            error:
              'Only authorized users (Claim Manager, Underwriting Manager, Director, Vice Director, or appointed Bid Committee member) may remove Bid Analysis values or entries.',
          });
        }
        if (payload?.explicitConfirm !== true) {
          return res.status(400).json({
            error:
              'Explicit user request confirmation is required before removing Bid Analysis records.',
          });
        }
        const reason = String(payload?.reason || '').trim().slice(0, 500);
        if (reason.length < 3) {
          return res.status(400).json({
            error:
              'Provide a removal reason (at least 3 characters) for audit history.',
          });
        }
        if (!claim.bidAnalysis) {
          return res.status(404).json({
            error: 'No Bid Analysis record exists on this claim.',
          });
        }
        const actorRole = user.roles.join(', ');
        const scope =
          payload?.scope === 'entire_analysis' ? 'entire_analysis' : 'entry';

        if (scope === 'entire_analysis') {
          const prevStatus = claim.bidAnalysis.status;
          claim.bidAnalysis.status = 'Removed';
          claim.bidAnalysis.removedByUserId = user.id;
          claim.bidAnalysis.removedByName = user.fullName;
          claim.bidAnalysis.removedByRole = actorRole;
          claim.bidAnalysis.removedAt = timestamp;
          claim.bidAnalysis.removalReason = reason;
          if (claim.tenderAnalysis) {
            claim.tenderAnalysis.removed = true;
            claim.tenderAnalysis.removedByUserId = user.id;
            claim.tenderAnalysis.removedByName = user.fullName;
            claim.tenderAnalysis.removedAt = timestamp;
            claim.tenderAnalysis.removalReason = reason;
          }
          mcmsStore.appendBidAnalysisHistory(claim, {
            timestamp,
            actionType: 'EXPLICIT_ANALYSIS_REMOVED',
            actorUserId: user.id,
            actorName: user.fullName,
            actorRole,
            reason,
            targetField: 'bidAnalysis',
            previousValues: { status: prevStatus },
            newValues: { status: 'Removed' },
          });
          mcmsStore.addAudit(
            user.username,
            actorRole,
            claim.form.branchId,
            'BID_ANALYSIS_REMOVED',
            claim.referenceNumber,
            `Bid Analysis marked Removed by ${user.fullName}. Reason: ${reason}`
          );
          break;
        }

        const entryId = String(payload?.entryId || '').trim();
        const garageId = String(payload?.garageId || '').trim();
        const target = claim.bidAnalysis.entries.find(
          (e) =>
            (entryId && e.id === entryId) ||
            (garageId && e.garageId === garageId)
        );
        if (!target) {
          return res.status(404).json({
            error: 'Target Bid Analysis entry was not found.',
          });
        }
        const prevEntry = {
          partsCostETB: target.partsCostETB,
          laborCostETB: target.laborCostETB,
          totalAmountETB: target.totalAmountETB,
          completionDays: target.completionDays,
          status: target.status,
        };
        target.status = 'Removed';
        target.removedByUserId = user.id;
        target.removedByName = user.fullName;
        target.removedByRole = actorRole;
        target.removedAt = timestamp;
        target.removalReason = reason;

        mcmsStore.appendBidAnalysisHistory(claim, {
          timestamp,
          actionType: 'EXPLICIT_ENTRY_REMOVED',
          actorUserId: user.id,
          actorName: user.fullName,
          actorRole,
          reason,
          targetGarageId: target.garageId,
          targetBidderName: target.garageName,
          previousValues: prevEntry,
          newValues: { status: 'Removed' },
        });
        mcmsStore.addAudit(
          user.username,
          actorRole,
          claim.form.branchId,
          'BID_ANALYSIS_ENTRY_REMOVED',
          claim.referenceNumber,
          `Removed Bid Analysis entry for ${target.garageName} by ${user.fullName}. Reason: ${reason}`
        );
        break;
      }

      case 'prepare_work_order':
      case 'select_winning_bid': {
        if (!hasRole('Claim Adjuster')) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster selects the garage/bidder and prepares the Work Order for Claim Manager approval.',
          });
        }
        const woRequestList = ensureAssessmentRequestsList(claim, timestamp);
        const woAssessmentReqId = String(payload?.assessmentRequestId || '').trim();
        const woTargetIdx = woAssessmentReqId
          ? woRequestList.findIndex((r) => r.id === woAssessmentReqId)
          : 0;
        const woTargetReq = woTargetIdx >= 0 ? woRequestList[woTargetIdx] : undefined;
        const isPrimaryWo = !woAssessmentReqId || woTargetIdx === 0;
        if (woAssessmentReqId && !woTargetReq) {
          return res.status(404).json({
            error: `Assessment Request "${woAssessmentReqId}" was not found on this claim.`,
          });
        }
        if (
          isThirdPartyVehicleRequestRecord(woTargetReq) ||
          (isPrimaryWo && isThirdPartyVehicleRequestRecord(woRequestList[0]))
        ) {
          return res.status(400).json({
            error:
              'Third-party vehicle assessment requests settle via direct payment after bid analysis or evaluation — no Work Order is issued.',
          });
        }
        const existingTargetWo = isPrimaryWo
          ? claim.workOrder
          : (claim.workOrders || []).find(
              (w) =>
                w.assessmentRequestId === woTargetReq?.id ||
                (woTargetReq?.workOrderId && w.id === woTargetReq.workOrderId)
            );
        if (existingTargetWo && existingTargetWo.status !== 'Pending Approval') {
          return res.status(400).json({
            error: `Work Order ${existingTargetWo.id} is already ${existingTargetWo.status} and cannot be overwritten.`,
          });
        }
        if (claim.postBidOutcome?.outcome === 'Total Loss') {
          return res.status(400).json({
            error:
              'Cannot prepare a repair Work Order because the Post-Bid Analysis outcome is declared as Total Loss.',
          });
        }
        const woPartyType: AssessmentPartyType =
          woTargetReq?.partyType || claim.assessmentPartyType || 'Insured';
        const woIsJoint =
          (woTargetReq?.assessmentType ||
            claim.assessmentType ||
            claim.preliminaryReport?.assessmentType) === 'Joint';
        const woJointMode = woIsJoint
          ? woTargetReq?.jointAssessmentMode ||
            claim.jointAssessmentMode ||
            claim.preliminaryReport?.jointAssessmentMode
          : undefined;
        const woTargetInvoice = isPrimaryWo
          ? claim.jointInvoice || woTargetReq?.jointInvoice
          : woTargetReq?.jointInvoice;
        const woTargetSelection = isPrimaryWo
          ? claim.jointInvoiceGarageSelection ||
            woTargetReq?.jointInvoiceGarageSelection
          : woTargetReq?.jointInvoiceGarageSelection;
        if (
          woPartyType === 'Insured' &&
          woIsJoint &&
          (woJointMode === 'Invoice Assessment' ||
            woJointMode === 'Dealer Joint Assessment')
        ) {
          if (woJointMode === 'Invoice Assessment' && !woTargetSelection?.claimantApproved) {
            return res.status(400).json({
              error:
                'For Insured Joint Invoice Assessment, record Claimant approval and Dealer / Registered Garage selection first.',
            });
          }
          if (!woTargetInvoice || woTargetInvoice.status !== 'Approved') {
            return res.status(400).json({
              error:
                'For Insured Joint Assessment, the attached invoice must be verified by the Surveyor and approved by the Branch Supervisor before preparing the Work Order.',
            });
          }
        }

        const rawSource = String(payload?.garageSource || '').trim();
        const garageSource: 'bidder' | 'registered' | 'custom' =
          rawSource === 'registered' || rawSource === 'custom'
            ? rawSource
            : 'bidder';
        const selectedByClient =
          Boolean(payload?.selectedByClient) ||
          Boolean(woTargetSelection?.claimantApproved);

        let targetGarageId = '';
        let targetGarageName = '';
        let targetGarageLocation = '';
        let targetGaragePhone = '';
        let targetIsDealer = false;
        let authorizedAmountETB = 0;
        let defaultCompletionDays = 10;

        if (garageSource === 'bidder') {
          if (isJointClaim) {
            return res.status(400).json({
              error:
                'Joint assessments do not require competitive bidding. Select from Registered Garages / Custom Garage or verify the Joint Assessment invoice.',
            });
          }
          if (
            claim.bidCommittee &&
            claim.bidCommittee.status !== 'None' &&
            (claim.sealedBidResult?.status !== 'Approved' || !claim.tenderAnalysis)
          ) {
            return res.status(400).json({
              error:
                'Complete Bid / Tender Analysis and obtain approval from all Bid Committee members before selecting the winning bidder and preparing the Work Order.',
            });
          }
          const bidId = String(payload?.bidId || '');
          const winningBid = claim.bids.find((b) => b.id === bidId);
          if (!winningBid) {
            return res.status(404).json({ error: 'Selected bid not found.' });
          }
          if (mcmsStore.isSurveyorBidderId(winningBid.garageId)) {
            return res.status(400).json({
              error:
                'Internal Surveyor benchmark entries cannot be awarded a repair Work Order. Select an invited Garage bid as the winner.',
            });
          }
          if (claim.tenderAnalysis) {
            claim.tenderAnalysis.status = 'Finalized';
          }
          if (claim.bidAnalysis && claim.bidAnalysis.status !== 'Removed') {
            claim.bidAnalysis.status = 'Finalized';
          }
          claim.bids = claim.bids.map((b) => ({
            ...b,
            status: b.id === bidId ? 'Selected Winner' : 'Not Selected',
          }));
          const winningGarage = mcmsStore.findGarageById(winningBid.garageId);
          targetGarageId = winningBid.garageId;
          targetGarageName = winningBid.garageName;
          targetGarageLocation =
            winningGarage?.garageLocation || winningGarage?.garageAddress || '';
          targetGaragePhone = winningGarage?.phone || '';
          targetIsDealer = Boolean(winningGarage?.isDealer);
          authorizedAmountETB = winningBid.totalAmountETB;
          defaultCompletionDays = winningBid.completionDays;
          claim.bidInvitationStatus = 'Awarded';
        } else if (garageSource === 'registered') {
          const requestedGarageId = String(payload?.garageId || '').trim();
          const selectedGarage = mcmsStore.findGarageById(requestedGarageId);
          if (!selectedGarage || !requestedGarageId) {
            return res.status(404).json({
              error: 'Selected registered garage was not found.',
            });
          }
          const matchedBid = claim.bids.find(
            (b) => b.garageId === requestedGarageId
          );
          const rawAmount = Number(payload?.authorizedAmountETB);
          authorizedAmountETB =
            Number.isFinite(rawAmount) && rawAmount > 0
              ? Math.round(rawAmount * 100) / 100
              : matchedBid
              ? matchedBid.totalAmountETB
              : 0;
          if (!Number.isFinite(authorizedAmountETB) || authorizedAmountETB <= 0) {
            return res.status(400).json({
              error:
                'Enter a valid Authorized Amount (ETB) greater than 0 for the selected garage.',
            });
          }
          targetGarageId = requestedGarageId;
          targetGarageName =
            selectedGarage.garageName || selectedGarage.fullName;
          targetGarageLocation =
            selectedGarage.garageLocation ||
            selectedGarage.garageAddress ||
            '';
          targetGaragePhone = selectedGarage.phone || '';
          targetIsDealer = Boolean(selectedGarage.isDealer);
          defaultCompletionDays = matchedBid?.completionDays || 10;
          if (claim.bids.length > 0) {
            claim.bids = claim.bids.map((b) => ({
              ...b,
              status:
                b.garageId === requestedGarageId
                  ? 'Selected Winner'
                  : 'Not Selected',
            }));
          }
          if (claim.bidInvitationStatus === 'Open for Bids') {
            claim.bidInvitationStatus = 'Awarded';
          }
        } else {
          const customGarageName = String(payload?.customGarageName || '')
            .trim()
            .slice(0, 160);
          if (customGarageName.length < 2) {
            return res.status(400).json({
              error:
                'Write the garage name (at least 2 characters) in the text box before saving.',
            });
          }
          const rawAmount = Number(payload?.authorizedAmountETB);
          if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
            return res.status(400).json({
              error: 'Enter a valid Authorized Amount (ETB) greater than 0.',
            });
          }
          authorizedAmountETB = Math.round(rawAmount * 100) / 100;
          targetGarageId = `custom:${claim.referenceNumber}`;
          targetGarageName = customGarageName;
          targetGarageLocation = String(payload?.customGarageLocation || '')
            .trim()
            .slice(0, 200);
          targetGaragePhone = String(payload?.customGaragePhone || '')
            .trim()
            .slice(0, 40);
          targetIsDealer = Boolean(payload?.isDealer);
          if (claim.bids.length > 0) {
            claim.bids = claim.bids.map((b) => ({
              ...b,
              status: 'Not Selected',
            }));
          }
          if (claim.bidInvitationStatus === 'Open for Bids') {
            claim.bidInvitationStatus = 'Awarded';
          }
        }

        const customDays = Number(payload?.expectedCompletionDays);
        const expectedCompletionDays =
          Number.isFinite(customDays) && customDays > 0
            ? Math.min(3650, Math.round(customDays))
            : defaultCompletionDays;
        const rawCommencement = String(payload?.commencementDate || '').trim();
        const commencementDate = /^\d{4}-\d{2}-\d{2}$/.test(rawCommencement)
          ? rawCommencement
          : new Date().toISOString().slice(0, 10);
        const customNotes = String(payload?.repairNotes || '').trim().slice(0, 600);
        const woPreparerBranch = user.branchId
          ? mcmsStore.branches.find((b) => b.id === user.branchId)
          : undefined;
        const preparedWo: WorkOrderRecord = {
          id:
            existingTargetWo?.id ||
            `WO-${Date.now().toString().slice(-5)}${isPrimaryWo ? '' : `-${woTargetReq?.sequenceNo || 2}`}`,
          claimRef: claim.referenceNumber,
          ...(woTargetReq ? { assessmentRequestId: woTargetReq.id } : {}),
          assessmentPartyType: woPartyType,
          ...(woTargetReq?.plateNumber
            ? { targetPlateNumber: woTargetReq.plateNumber }
            : {}),
          ...(woTargetReq?.damagedItemLabel
            ? { damagedItemLabel: woTargetReq.damagedItemLabel }
            : {}),
          garageId: targetGarageId,
          garageName: targetGarageName,
          ...(targetGarageLocation ? { garageLocation: targetGarageLocation } : {}),
          ...(targetGaragePhone ? { garagePhone: targetGaragePhone } : {}),
          garageSource,
          selectedByClient,
          isDealer: targetIsDealer,
          authorizedAmountETB,
          preparedByUserId: user.id,
          preparedByName: user.fullName,
          ...(user.titleAmharic ? { preparedByTitleAmharic: user.titleAmharic } : {}),
          ...(user.branchId ? { preparedByBranchId: user.branchId } : {}),
          ...(woPreparerBranch?.name
            ? { preparedByBranchName: woPreparerBranch.name }
            : {}),
          ...(woPreparerBranch?.amharicName
            ? { preparedByBranchAmharicName: woPreparerBranch.amharicName }
            : {}),
          commencementDate,
          expectedCompletionDays,
          repairProgressPct: 0,
          repairNotes:
            customNotes ||
            (woTargetInvoice?.status === 'Approved'
              ? `Work order prepared from Supervisor-approved Invoice ${woTargetInvoice.invoiceNumber} (${targetGarageName}).`
              : selectedByClient
              ? 'Work order prepared by Claim Adjuster for client-selected garage, awaiting Claim Manager approval.'
              : 'Work order prepared by Claim Adjuster, awaiting Claim Manager approval.'),
          completionAnnounced: false,
          status: 'Pending Approval',
        };
        if (isPrimaryWo) {
          claim.winningGarageId = targetGarageId;
        }
        if (woTargetReq) {
          woTargetReq.workOrderId = preparedWo.id;
        }
        upsertClaimWorkOrder(claim, preparedWo, isPrimaryWo);
        claim.status = 'Pending Approval';
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: woTargetReq
            ? `Work Order Pending Approval — #${woTargetReq.sequenceNo} (${woPartyType})`
            : 'Work Order Pending Approval',
          message: `Work Order ${preparedWo.id}${woTargetReq ? ` for #${woTargetReq.sequenceNo} ${woTargetReq.damagedItemLabel}` : ''} at ${targetGarageName} (${authorizedAmountETB.toLocaleString()} ETB${
            selectedByClient ? ', Claimant Selected' : ''
          }) prepared by Claim Adjuster ${user.fullName}, awaiting Claim Manager approval.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'approve_work_order': {
        if (!hasRole('Claim Manager')) {
          return res.status(403).json({ error: 'Only Claim Manager approves Work Orders (5.10).' });
        }
        const requestedWoId = String(payload?.workOrderId || '').trim();
        const allClaimWorkOrders = Array.isArray(claim.workOrders)
          ? claim.workOrders
          : claim.workOrder
          ? [claim.workOrder]
          : [];
        const targetWo = requestedWoId
          ? allClaimWorkOrders.find((w) => w.id === requestedWoId)
          : claim.workOrder;
        const isPrimaryWoApproval =
          !requestedWoId || (claim.workOrder && targetWo?.id === claim.workOrder.id);
        if (!targetWo) {
          return res.status(400).json({ error: 'No matching work order exists for this claim.' });
        }
        if (targetWo.status !== 'Pending Approval') {
          return res.status(400).json({
            error: `Work Order ${targetWo.id} is already ${targetWo.status}.`,
          });
        }
        if (targetWo.preparedByUserId === user.id) {
          return res.status(403).json({
            error: 'Separation of duties violation: preparer cannot approve their own work order (Section 3.4).',
          });
        }
        const woDecision = payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        if (woDecision === 'Rejected') {
          const woId = targetWo.id;
          const reason = String(payload?.note || '').trim().slice(0, 500);
          if (Array.isArray(claim.workOrders)) {
            claim.workOrders = claim.workOrders.filter((w) => w.id !== woId);
          }
          if (Array.isArray(claim.assessmentRequests)) {
            for (const reqItem of claim.assessmentRequests) {
              if (reqItem.workOrderId === woId) {
                delete reqItem.workOrderId;
              }
            }
          }
          if (isPrimaryWoApproval) {
            delete claim.workOrder;
            delete claim.winningGarageId;
            if (claim.invitedGarageIds.length > 0 && claim.bidInvitationStatus === 'Awarded') {
              claim.bidInvitationStatus = 'Open for Bids';
            }
            claim.bids = claim.bids.map((b) => ({
              ...b,
              status: 'Submitted',
            }));
            if (claim.tenderAnalysis && claim.tenderAnalysis.status === 'Finalized') {
              claim.tenderAnalysis.status = 'Prepared';
            }
            if (claim.bidAnalysis && claim.bidAnalysis.status === 'Finalized') {
              claim.bidAnalysis.status = 'Active';
            }
            claim.status = 'Pending Approval';
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Work Order Returned to Claim Adjuster',
            message: `Work Order ${woId} returned by Claim Manager ${user.fullName} for Claim Adjuster revision${reason ? `: ${reason}` : '.'}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }
        targetWo.approvedByUserId = user.id;
        targetWo.approvedByName = user.fullName;
        if (user.titleAmharic) {
          targetWo.approvedByTitleAmharic = user.titleAmharic;
        }
        targetWo.status = 'Approved';
        if (isPrimaryWoApproval && claim.workOrder) {
          claim.workOrder = targetWo;
          claim.status = 'Pending Garage Action';
        }
        if (Array.isArray(claim.workOrders)) {
          claim.workOrders = claim.workOrders.map((w) =>
            w.id === targetWo.id ? targetWo : w
          );
        }
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-wo`,
            channel: 'In-App',
            eventTitle: `Work Order Finished ("${targetWo.garageName}")`,
            message: `Work order ${targetWo.id} is finished and assigned to "${targetWo.garageName}" for Claim ${claim.claimNumber || claim.referenceNumber} (plate ${targetWo.targetPlateNumber || claim.form.plateNumber}).`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Work Order Approved',
            message: `Work Order ${targetWo.id} for ${targetWo.garageName} (${targetWo.authorizedAmountETB.toLocaleString()} ETB) approved by ${user.fullName} and dispatched to garage.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'review_additional_repair': {
        if (!hasRole('Claim Adjuster', 'Claim Manager', 'Surveyor', 'Surveyor Head')) {
          return res.status(403).json({ error: 'Unauthorized for additional repair review.' });
        }
        const repairId = String(payload?.repairId || '');
        const decision = payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        const item = claim.additionalRepairs.find((r) => r.id === repairId);
        if (!item) return res.status(404).json({ error: 'Additional repair item not found.' });
        if (hasRole('Claim Adjuster')) item.adjusterReviewed = true;
        if (hasRole('Claim Manager')) item.managerApproved = decision === 'Approved';
        if (hasRole('Surveyor', 'Surveyor Head')) item.surveyorAccepted = decision === 'Approved';
        if (decision === 'Rejected') {
          item.status = 'Rejected';
        } else if (item.managerApproved && item.surveyorAccepted) {
          item.status = 'Approved';
          if (claim.workOrder) {
            claim.workOrder.authorizedAmountETB += item.estimatedCostETB;
          }
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            item.status === 'Approved'
              ? 'Additional Repair Approved'
              : item.status === 'Rejected'
              ? 'Additional Repair Rejected'
              : 'Additional Repair Reviewed',
          message: `${user.fullName} marked "${item.description}" (${item.estimatedCostETB.toLocaleString()} ETB) as ${decision} (Status: ${item.status}).`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'final_inspection': {
        if (!hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head')) {
          return res.status(403).json({ error: 'Only Technical Surveyor roles perform final inspection (5.12).' });
        }
        if (!claim.workOrder) {
          return res.status(400).json({ error: 'No active work order.' });
        }
        if (!claim.workOrder.completionAnnounced) {
          return res.status(400).json({
            error: 'Garage must announce repair completion before final repair inspection.',
          });
        }
        const passed = payload?.result !== 'Rejected';
        const noteText = String(
          payload?.note ||
            (passed
              ? 'Repairs match approved specifications.'
              : 'Corrections required.')
        )
          .trim()
          .slice(0, 1200);
        claim.workOrder.finalInspectionResult = passed ? 'Accepted' : 'Rejected';
        claim.workOrder.finalInspectionNote = noteText;
        claim.workOrder.status = passed ? 'Final Inspection Passed' : 'In Repair';
        claim.status = passed ? 'Pending Client Action' : 'Pending Garage Action';
        if (!claim.postRepairAssessment) {
          const matchedSurveyorRole = resolveMatchedRoleLabel(
            user.roles,
            ['Surveyor', 'Surveyor Supervisor', 'Surveyor Head', 'Director', 'Vice Director'],
            user.roles[0] || 'Surveyor'
          );
          claim.postRepairAssessment = {
            assessmentDate: new Date().toISOString().slice(0, 10),
            assessmentDateFormat:
              mcmsStore.branding.postRepairAssessmentDateFormat || 'ec',
            workOrderRef: claim.workOrder.id,
            garageName: claim.workOrder.garageName,
            plateNumber: claim.form.plateNumber || '',
            insuredName:
              resolveInsuredNames(claim.form).amharicFirst ||
              claim.form.insuredName ||
              '',
            vehicleType: claim.form.vehicleMake || '',
            replacedPartsVerified: passed,
            oldPartsReturned: passed,
            paintAndBodyQuality: passed ? 'Good' : 'Unsatisfactory',
            mechanicalAndRoadTest: passed ? 'Passed' : 'Issues Found',
            overallResult: passed ? 'Accepted' : 'Rejected',
            findings: noteText,
            ...(passed ? {} : { correctionNote: noteText }),
            assessedByUserId: user.id,
            assessedByName: user.fullName,
            assessedByRole: matchedSurveyorRole,
            ...(user.titleAmharic ? { assessedByTitleAmharic: user.titleAmharic } : {}),
            assessedAt: timestamp,
          };
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: passed
            ? 'Post-Repair Assessment Passed — Client Satisfaction Form Ready'
            : 'Post-Repair Assessment Returned for Correction',
          message: passed
            ? `Surveyor ${user.fullName} completed Post-Repair Assessment for ${claim.workOrder.garageName}. Client may now fill the Satisfaction Form.`
            : `Surveyor ${user.fullName} returned vehicle repair to ${claim.workOrder.garageName}: ${noteText}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'set_post_bid_outcome': {
        if (
          !hasRole(
            'Claim Adjuster',
            'Claim Manager',
            'Surveyor',
            'Surveyor Supervisor',
            'Surveyor Head',
            'Director',
            'Vice Director'
          ) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only authorized Claim or Technical roles may record the Post-Bid Analysis outcome (Repairable / Total Loss).',
          });
        }
        const primaryPartyPostBid =
          claim.assessmentRequests?.[0]?.partyType ||
          claim.assessmentPartyType ||
          'Insured';
        if (isJointClaim || primaryPartyPostBid !== 'Insured') {
          return res.status(400).json({
            error:
              'Post-Bid Repairable vs. Total Loss routing applies to Non-Joint Insured vehicles.',
          });
        }
        const outcomeRaw = String(payload?.outcome || '').trim();
        if (outcomeRaw !== 'Repairable' && outcomeRaw !== 'Total Loss') {
          return res.status(400).json({
            error: 'Post-bid outcome must be either Repairable or Total Loss.',
          });
        }
        if (
          outcomeRaw === 'Total Loss' &&
          claim.workOrder &&
          claim.workOrder.status !== 'Pending Approval'
        ) {
          return res.status(400).json({
            error: `Cannot switch to Total Loss because Work Order ${claim.workOrder.id} is already ${claim.workOrder.status}.`,
          });
        }

        const totalLossReason = String(payload?.totalLossReason || '')
          .trim()
          .slice(0, 600);
        const notes = String(payload?.notes || '').trim().slice(0, 800);
        if (outcomeRaw === 'Total Loss' && totalLossReason.length < 3) {
          return res.status(400).json({
            error:
              'Please provide a brief Total Loss justification reason (at least 3 characters).',
          });
        }

        const parseOptionalEtb = (val: unknown, label: string): number | undefined => {
          if (val === undefined || val === null || val === '') return undefined;
          const n = Number(val);
          if (!Number.isFinite(n) || n < 0 || n > 500_000_000) {
            throw new Error(`${label} must be a valid non-negative amount in ETB.`);
          }
          return Math.round(n * 100) / 100;
        };

        let preAccidentValueETB: number | undefined;
        let salvageValueETB: number | undefined;
        let settlementAmountETB: number | undefined;
        try {
          preAccidentValueETB = parseOptionalEtb(
            payload?.preAccidentValueETB,
            'Pre-accident market value'
          );
          salvageValueETB = parseOptionalEtb(
            payload?.salvageValueETB,
            'Salvage value'
          );
          settlementAmountETB = parseOptionalEtb(
            payload?.settlementAmountETB,
            'Total loss settlement estimate'
          );
        } catch (err) {
          return res.status(400).json({
            error: err instanceof Error ? err.message : 'Invalid Total Loss numeric value.',
          });
        }

        const lowestExtBid = [...claim.bids]
          .filter((b) => !mcmsStore.isSurveyorBidderId(b.garageId))
          .sort((a, b) => a.totalAmountETB - b.totalAmountETB)[0];

        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          [
            'Claim Adjuster',
            'Claim Manager',
            'Surveyor',
            'Surveyor Supervisor',
            'Surveyor Head',
            'Director',
            'Vice Director',
          ],
          user.roles[0] || 'Claim Staff'
        );
        const managerDirectApprove =
          outcomeRaw === 'Total Loss' &&
          (hasRole('Claim Manager') || isExecutive);

        claim.postBidOutcome = {
          outcome: outcomeRaw,
          decidedByUserId: user.id,
          decidedByName: user.fullName,
          decidedByRole: matchedRole,
          decidedAt: timestamp,
          ...(claim.tenderAnalysis?.recommendedGarageName ||
          claim.bidAnalysis?.recommendedGarageName ||
          lowestExtBid?.garageName
            ? {
                recommendedGarageName:
                  claim.tenderAnalysis?.recommendedGarageName ||
                  claim.bidAnalysis?.recommendedGarageName ||
                  lowestExtBid?.garageName,
              }
            : {}),
          ...(lowestExtBid ? { lowestBidAmountETB: lowestExtBid.totalAmountETB } : {}),
          ...(preAccidentValueETB !== undefined ? { preAccidentValueETB } : {}),
          ...(salvageValueETB !== undefined ? { salvageValueETB } : {}),
          ...(settlementAmountETB !== undefined ? { settlementAmountETB } : {}),
          ...(totalLossReason ? { totalLossReason } : {}),
          ...(notes ? { notes } : {}),
          approvalStatus:
            outcomeRaw === 'Repairable'
              ? 'Recorded'
              : managerDirectApprove
              ? 'Approved'
              : 'Pending Manager Approval',
          ...(managerDirectApprove
            ? {
                approvedByUserId: user.id,
                approvedByName: user.fullName,
                approvedByRole: matchedRole,
                approvedAt: timestamp,
              }
            : {}),
        };

        if (outcomeRaw === 'Total Loss') {
          claim.status = managerDirectApprove
            ? 'Pending Release'
            : 'Pending Approval';
        }
        const isNonDrivable = claim.form.drivableStatus === 'non_drivable';
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            outcomeRaw === 'Total Loss'
              ? 'Post-Bid Outcome: Total Loss Recorded'
              : 'Post-Bid Outcome: Repairable Confirmed',
          message:
            outcomeRaw === 'Total Loss'
              ? `Post-bid evaluation classified ${claim.form.plateNumber} as Total Loss (${totalLossReason})${
                  managerDirectApprove
                    ? ` and approved by ${user.fullName}.`
                    : ' — awaiting Claim Manager approval.'
                }`
              : `Post-bid evaluation classified ${claim.form.plateNumber} as Repairable. ${
                  isNonDrivable
                    ? 'Prepare Release from Recovery Form and issue Work Order.'
                    : 'Prepare Work Order for winning garage.'
                }`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.addAudit(
          user.username,
          matchedRole,
          claim.form.branchId,
          'POST_BID_OUTCOME_RECORDED',
          claim.referenceNumber,
          `${outcomeRaw}${totalLossReason ? ` · ${totalLossReason}` : ''}`
        );
        break;
      }

      case 'approve_post_bid_outcome': {
        if (
          (!hasRole('Claim Manager') && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Manager, Director, or Vice Director may approve or return a Total Loss determination.',
          });
        }
        if (!claim.postBidOutcome) {
          return res.status(400).json({
            error: 'No Post-Bid Analysis outcome has been recorded yet.',
          });
        }
        if (
          claim.postBidOutcome.decidedByUserId === user.id &&
          !isExecutive
        ) {
          return res.status(403).json({
            error:
              'Separation of duties violation: preparer cannot approve their own Total Loss determination.',
          });
        }
        const decision = payload?.decision === 'Returned' ? 'Returned' : 'Approved';
        const note = String(payload?.note || '').trim().slice(0, 500);
        if (decision === 'Returned' && note.length < 3) {
          return res.status(400).json({
            error: 'Provide a short reason when returning the Total Loss decision.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          ['Claim Manager', 'Director', 'Vice Director'],
          user.roles[0] || 'Claim Manager'
        );
        if (decision === 'Returned') {
          claim.postBidOutcome.approvalStatus = 'Returned';
          claim.postBidOutcome.returnReason = note;
          claim.status = 'Pending Approval';
        } else {
          claim.postBidOutcome.approvalStatus = 'Approved';
          claim.postBidOutcome.approvedByUserId = user.id;
          claim.postBidOutcome.approvedByName = user.fullName;
          claim.postBidOutcome.approvedByRole = matchedRole;
          claim.postBidOutcome.approvedAt = timestamp;
          if (note) claim.postBidOutcome.approvalNote = note;
          claim.status = 'Pending Release';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            decision === 'Approved'
              ? 'Total Loss Determination Approved'
              : 'Total Loss Determination Returned',
          message:
            decision === 'Approved'
              ? `Claim Manager ${user.fullName} approved Total Loss outcome for ${claim.form.plateNumber}.`
              : `Total Loss determination returned by ${user.fullName}: ${note}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'issue_recovery_release_request': {
        const recReleaseAllowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Handover Officer',
          'Recovery Director',
          'Director',
          'Vice Director',
        ];
        if (
          (!hasRole(...recReleaseAllowedRoles) && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only authorized Claim Adjuster, Claim Manager, Handover Officer, or Recovery Director may prepare the Release from Recovery Form.',
          });
        }
        if (claim.form.drivableStatus !== 'non_drivable') {
          return res.status(400).json({
            error:
              'Release from Recovery Form is only required for non-drivable vehicles stored at a Recovery Center.',
          });
        }
        if (claim.postBidOutcome?.outcome === 'Total Loss') {
          return res.status(400).json({
            error:
              'Cannot prepare repair Release from Recovery Form for a Total Loss vehicle.',
          });
        }
        const branchInfoRec = mcmsStore.branches.find(
          (b) => b.id === claim.form.branchId
        );
        const organizationAmharicName = String(
          payload?.organizationAmharicName ??
            mcmsStore.branding.recoveryReleaseHeaderAmharic ??
            mcmsStore.branding.organizationNameAmharic ??
            ''
        )
          .trim()
          .slice(0, 160);
        const districtAmharicName = String(
          payload?.districtAmharicName ??
            claim.recoveryReleaseRequest?.districtAmharicName ??
            mcmsStore.branding.recoveryReleaseDistrictAmharic ??
            branchInfoRec?.amharicName ??
            claim.branchName ??
            ''
        )
          .trim()
          .slice(0, 160);
        const claimFileNo = String(
          payload?.claimFileNo ??
            claim.recoveryReleaseRequest?.claimFileNo ??
            claim.claimNumber ??
            claim.referenceNumber
        )
          .trim()
          .slice(0, 80);
        const requestDate = String(
          payload?.requestDate ||
            claim.recoveryReleaseRequest?.requestDate ||
            new Date().toISOString().slice(0, 10)
        )
          .trim()
          .slice(0, 40);
        const requestDateFormat = normalizeCalendarDateFormat(
          payload?.requestDateFormat,
          claim.recoveryReleaseRequest?.requestDateFormat ||
            mcmsStore.branding.recoveryReleaseDateFormat ||
            'ec'
        );
        const recoveryLocation = String(
          payload?.recoveryLocation ??
            claim.recoveryReleaseRequest?.recoveryLocation ??
            claim.handoverDetails?.storageLocation ??
            mcmsStore.branding.recoveryReleaseDefaultLocation ??
            'Central Recovery Yard'
        )
          .trim()
          .slice(0, 140);
        const garageName = String(
          payload?.garageName ??
            claim.recoveryReleaseRequest?.garageName ??
            claim.workOrder?.garageName ??
            claim.tenderAnalysis?.recommendedGarageName ??
            claim.bidAnalysis?.recommendedGarageName ??
            ''
        )
          .trim()
          .slice(0, 160);
        const defaultCity =
          mcmsStore.branding.recoveryReleaseDefaultCity || 'አዲስ አበባ';
        const cityLocation =
          String(
            payload?.cityLocation ??
              claim.recoveryReleaseRequest?.cityLocation ??
              defaultCity
          )
            .trim()
            .slice(0, 100) || defaultCity;
        const plateNumber = String(
          payload?.plateNumber ??
            claim.recoveryReleaseRequest?.plateNumber ??
            claim.form.plateNumber ??
            ''
        )
          .trim()
          .slice(0, 40);
        const insuredName = String(
          payload?.insuredName ??
            claim.recoveryReleaseRequest?.insuredName ??
            resolveInsuredNames(claim.form).amharicFirst ??
            claim.form.insuredName ??
            ''
        )
          .trim()
          .slice(0, 160);
        const vehicleType = String(
          payload?.vehicleType ??
            claim.recoveryReleaseRequest?.vehicleType ??
            claim.form.vehicleMake ??
            ''
        )
          .trim()
          .slice(0, 120);
        const workOrderRef = String(
          payload?.workOrderRef ??
            claim.recoveryReleaseRequest?.workOrderRef ??
            claim.workOrder?.id ??
            ''
        )
          .trim()
          .slice(0, 80);
        const notes = String(payload?.notes ?? '').trim().slice(0, 500);

        if (!claimFileNo || !garageName || !plateNumber || !insuredName || !recoveryLocation) {
          return res.status(400).json({
            error:
              'Claim file number, recovery yard location, destination garage, plate number, and insured name are required.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          recReleaseAllowedRoles,
          user.roles[0] || 'Claim Adjuster'
        );
        claim.recoveryReleaseRequest = {
          ...(organizationAmharicName ? { organizationAmharicName } : {}),
          ...(districtAmharicName ? { districtAmharicName } : {}),
          claimFileNo,
          requestDate,
          requestDateFormat,
          recoveryLocation,
          garageName,
          cityLocation,
          plateNumber,
          insuredName,
          ...(vehicleType ? { vehicleType } : {}),
          ...(workOrderRef ? { workOrderRef } : {}),
          ...(notes ? { notes } : {}),
          preparedByUserId: user.id,
          preparedByName: user.fullName,
          preparedByRole: matchedRole,
          ...(user.titleAmharic ? { preparedByTitleAmharic: user.titleAmharic } : {}),
          preparedAt: timestamp,
          approvalStatus: 'Approved',
        };
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Release from Recovery Form Prepared',
          message: `Release from Recovery Form prepared by ${user.fullName} (${matchedRole}) releasing ${plateNumber} from ${recoveryLocation} to ${garageName}.`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.addAudit(
          user.username,
          matchedRole,
          claim.form.branchId,
          'RECOVERY_RELEASE_REQUEST_PREPARED',
          claim.referenceNumber,
          `${plateNumber}: ${recoveryLocation} -> ${garageName}`
        );
        break;
      }

      case 'submit_post_repair_assessment': {
        if (
          (!hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head') &&
            !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Technical Surveyor roles may submit the Post-Repair Assessment Form.',
          });
        }
        if (!claim.workOrder) {
          return res.status(400).json({ error: 'No active Work Order found.' });
        }
        if (!claim.workOrder.completionAnnounced) {
          return res.status(400).json({
            error:
              'Garage must notify repair completion before completing the Post-Repair Assessment Form.',
          });
        }
        const overallResult =
          payload?.overallResult === 'Rejected' ? 'Rejected' : 'Accepted';
        const findings = String(payload?.findings || '').trim().slice(0, 1200);
        const correctionNote = String(payload?.correctionNote || '')
          .trim()
          .slice(0, 600);
        if (findings.length < 3) {
          return res.status(400).json({
            error:
              'Enter surveyor post-repair assessment findings (at least 3 characters).',
          });
        }
        if (overallResult === 'Rejected' && correctionNote.length < 3) {
          return res.status(400).json({
            error:
              'Specify required repair corrections when marking the assessment as Corrections Required.',
          });
        }
        const validPaint = ['Excellent', 'Good', 'Fair', 'Unsatisfactory'];
        const paintAndBodyQuality = validPaint.includes(
          String(payload?.paintAndBodyQuality || '')
        )
          ? (String(payload?.paintAndBodyQuality) as
              | 'Excellent'
              | 'Good'
              | 'Fair'
              | 'Unsatisfactory')
          : overallResult === 'Accepted'
          ? 'Good'
          : 'Unsatisfactory';
        const validRoad = ['Passed', 'Issues Found', 'N/A'];
        const mechanicalAndRoadTest = validRoad.includes(
          String(payload?.mechanicalAndRoadTest || '')
        )
          ? (String(payload?.mechanicalAndRoadTest) as
              | 'Passed'
              | 'Issues Found'
              | 'N/A')
          : overallResult === 'Accepted'
          ? 'Passed'
          : 'Issues Found';
        const validChecklistStatuses = ['Satisfactory', 'Needs Correction', 'N/A'];
        const checklistItems: PostRepairAssessmentChecklistItem[] = Array.isArray(
          payload?.checklistItems
        )
          ? payload.checklistItems
              .slice(0, 25)
              .map((entry: unknown, idx: number) => {
                const item = (entry || {}) as Record<string, unknown>;
                const st = String(item.status || 'Satisfactory');
                const remarks = String(item.remarks || '').trim().slice(0, 250);
                return {
                  id: String(item.id || `pr-${idx + 1}`).slice(0, 40),
                  label: String(item.label || '').trim().slice(0, 220),
                  status: (validChecklistStatuses.includes(st)
                    ? st
                    : 'Satisfactory') as PostRepairAssessmentChecklistItem['status'],
                  ...(remarks ? { remarks } : {}),
                };
              })
              .filter((it: PostRepairAssessmentChecklistItem) => Boolean(it.label))
          : [];
        const assessmentDateRaw = String(payload?.assessmentDate || '').trim();
        const assessmentDate = /^\d{4}-\d{2}-\d{2}$/.test(assessmentDateRaw)
          ? assessmentDateRaw
          : new Date().toISOString().slice(0, 10);
        const assessmentDateFormat = normalizeCalendarDateFormat(
          payload?.assessmentDateFormat,
          mcmsStore.branding.postRepairAssessmentDateFormat || 'ec'
        );
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          [
            'Surveyor',
            'Surveyor Supervisor',
            'Surveyor Head',
            'Director',
            'Vice Director',
          ],
          user.roles[0] || 'Surveyor'
        );
        const requestHeaderSubtitle = String(
          payload?.requestHeaderSubtitle ||
            mcmsStore.branding.postRepairAssessmentRequestTitle ||
            'DAMAGE VEHICLE INSURANCE REQUEST FORM'
        )
          .trim()
          .slice(0, 160);
        const toRecipient = String(
          payload?.toRecipient ||
            mcmsStore.branding.postRepairAssessmentToLabel ||
            'PRINCIPAL/SENIOR SURVEYOR'
        )
          .trim()
          .slice(0, 160);
        const fromDepartment = String(
          payload?.fromDepartment ||
            mcmsStore.branding.postRepairAssessmentFromLabel ||
            'CLAIM ADMINISTRATION DEPARTMENT'
        )
          .trim()
          .slice(0, 160);
        const accidentCauseDescription = String(
          payload?.accidentCauseDescription ||
            claim.form.accidentDescription ||
            'Collision'
        )
          .trim()
          .slice(0, 300);
        const reportRequiredForPlate = String(
          payload?.reportRequiredForPlate ||
            payload?.plateNumber ||
            claim.form.plateNumber ||
            ''
        )
          .trim()
          .slice(0, 40);
        const kindOfSurveyRequested = String(
          payload?.kindOfSurveyRequested ||
            mcmsStore.branding.postRepairAssessmentKindLabel ||
            'Post-Repair Technical Assessment'
        )
          .trim()
          .slice(0, 160);
        const requestedByName = String(
          payload?.requestedByName ||
            claim.assessmentRequestPreparedBy ||
            claim.assignedAdjuster ||
            user.fullName ||
            ''
        )
          .trim()
          .slice(0, 140);
        const placeOfInspection = String(
          payload?.placeOfInspection ||
            claim.workOrder.garageName ||
            claim.form.accidentPlace ||
            ''
        )
          .trim()
          .slice(0, 200);
        claim.postRepairAssessment = {
          assessmentDate,
          assessmentDateFormat,
          workOrderRef: claim.workOrder.id,
          garageName: String(
            payload?.garageName || claim.workOrder.garageName || ''
          )
            .trim()
            .slice(0, 160),
          plateNumber: String(
            payload?.plateNumber || claim.form.plateNumber || ''
          )
            .trim()
            .slice(0, 40),
          insuredName: String(
            payload?.insuredName ||
              resolveInsuredNames(claim.form).amharicFirst ||
              claim.form.insuredName ||
              ''
          )
            .trim()
            .slice(0, 160),
          vehicleType: String(
            payload?.vehicleType || claim.form.vehicleMake || ''
          )
            .trim()
            .slice(0, 120),
          requestHeaderSubtitle,
          toRecipient,
          fromDepartment,
          accidentCauseDescription,
          reportRequiredForPlate,
          kindOfSurveyRequested,
          requestedByName,
          placeOfInspection,
          replacedPartsVerified: payload?.replacedPartsVerified !== false,
          oldPartsReturned: payload?.oldPartsReturned !== false,
          paintAndBodyQuality,
          mechanicalAndRoadTest,
          overallResult,
          ...(checklistItems.length > 0 ? { checklistItems } : {}),
          findings,
          ...(correctionNote ? { correctionNote } : {}),
          assessedByUserId: user.id,
          assessedByName: user.fullName,
          assessedByRole: matchedRole,
          ...(user.titleAmharic ? { assessedByTitleAmharic: user.titleAmharic } : {}),
          assessedAt: timestamp,
        };
        claim.workOrder.finalInspectionResult = overallResult;
        claim.workOrder.finalInspectionNote =
          overallResult === 'Accepted'
            ? findings
            : correctionNote || findings;
        claim.workOrder.status =
          overallResult === 'Accepted' ? 'Final Inspection Passed' : 'In Repair';
        claim.status =
          overallResult === 'Accepted'
            ? 'Pending Client Action'
            : 'Pending Garage Action';
        if (overallResult === 'Accepted') {
          claim.notifications.unshift({
            id: `notif-${Date.now()}-client-fill-sat`,
            channel: 'In-App',
            eventTitle: 'Fill Satisfaction',
            message: `Post-repair technical inspection passed for repairs completed by "${claim.workOrder.garageName}". Please fill and submit the Client Post-Repair Satisfaction Form.`,
            timestamp,
            status: 'Delivered',
            actionLabel: 'Fill Satisfaction Form',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          });
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            overallResult === 'Accepted'
              ? 'Post-Repair Assessment Form Completed — Client Satisfaction Form Ready'
              : 'Post-Repair Assessment Returned Corrections to Garage',
          message:
            overallResult === 'Accepted'
              ? `Surveyor ${user.fullName} completed Post-Repair Assessment (${paintAndBodyQuality} finish, Road Test: ${mechanicalAndRoadTest}). Client may now fill the Satisfaction Form.`
              : `Surveyor ${user.fullName} returned repair corrections to ${claim.workOrder.garageName}: ${correctionNote || findings}`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Staff',
        });
        mcmsStore.addAudit(
          user.username,
          matchedRole,
          claim.form.branchId,
          'POST_REPAIR_ASSESSMENT_SUBMITTED',
          claim.referenceNumber,
          `${overallResult} · ${findings}`
        );
        break;
      }

      case 'record_client_satisfaction': {
        if (
          (!hasRole(
            'Claim Adjuster',
            'Claim Manager',
            'Branch Supervisor',
            'Secretary',
            'Director',
            'Vice Director'
          ) &&
            !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only authorized Claim or Branch staff may record a signed Client Satisfaction Form.',
          });
        }
        const postRepairReady =
          claim.workOrder?.status === 'Final Inspection Passed' ||
          claim.workOrder?.status === 'Release Authorized' ||
          claim.workOrder?.status === 'Vehicle Released' ||
          claim.workOrder?.finalInspectionResult === 'Accepted' ||
          claim.postRepairAssessment?.overallResult === 'Accepted' ||
          Boolean(claim.satisfactionFormSentAt);
        if (!postRepairReady) {
          return res.status(400).json({
            error:
              'Send the Satisfaction Form to the Client (or complete Surveyor Post-Repair Assessment) before recording the Client Satisfaction Form.',
          });
        }
        const validRatings: SatisfactionRating[] = [
          'Very Satisfied',
          'Satisfied',
          'Neutral',
          'Dissatisfied',
        ];
        const normSat = (v: unknown): SatisfactionRating => {
          const s = String(v || '').trim() as SatisfactionRating;
          return validRatings.includes(s) ? s : 'Satisfied';
        };
        const signatureName = String(
          payload?.signatureName || claim.form.insuredName || ''
        )
          .trim()
          .slice(0, 140);
        if (signatureName.length < 2) {
          return res.status(400).json({
            error: 'Client confirmation name/signature is required.',
          });
        }
        const satisfiedConfirmed = payload?.satisfiedConfirmed !== false;
        const comments = String(payload?.comments || '').trim().slice(0, 1000);
        const subDateRaw = String(payload?.submissionDate || '').trim();
        const submissionDate = /^\d{4}-\d{2}-\d{2}$/.test(subDateRaw)
          ? subDateRaw
          : new Date().toISOString().slice(0, 10);
        const submissionDateFormat = normalizeCalendarDateFormat(
          payload?.submissionDateFormat,
          mcmsStore.branding.satisfactionFormDateFormat || 'ec'
        );
        const cleanUnchangedParts = String(payload?.unchangedDamagedParts || '')
          .trim()
          .slice(0, 1200);
        const cleanReceiverName = String(payload?.receiverName || signatureName)
          .trim()
          .slice(0, 140);
        claim.clientSatisfactionForm = {
          submittedAt: timestamp,
          submissionDate,
          submissionDateFormat,
          clientName: String(
            payload?.clientName || claim.form.insuredName || signatureName
          )
            .trim()
            .slice(0, 140),
          ...(claim.form.insuredPhone ? { clientPhone: claim.form.insuredPhone } : {}),
          plateNumber: claim.form.plateNumber || '',
          claimFileNo: claim.claimNumber || claim.referenceNumber,
          garageName: claim.workOrder?.garageName || claim.jointDealerName || '',
          ...(claim.form.accidentDate ? { accidentDate: claim.form.accidentDate } : {}),
          ...(cleanUnchangedParts
            ? { unchangedDamagedParts: cleanUnchangedParts }
            : {}),
          ...(cleanReceiverName ? { receiverName: cleanReceiverName } : {}),
          overallSatisfaction: normSat(payload?.overallSatisfaction),
          repairQualityRating: normSat(payload?.repairQualityRating),
          timelinessRating: normSat(payload?.timelinessRating),
          serviceCommunicationRating: normSat(
            payload?.serviceCommunicationRating
          ),
          vehicleCleanAndComplete: payload?.vehicleCleanAndComplete !== false,
          satisfiedConfirmed,
          ...(comments ? { comments } : {}),
          signatureName,
          submittedVia: 'Staff Portal',
          recordedByUserId: user.id,
          recordedByName: user.fullName,
        };
        claim.clientFeedbackStatus = satisfiedConfirmed
          ? 'Approved'
          : 'Reassessment Requested';
        claim.clientFeedbackNote =
          comments ||
          `Client Satisfaction Form recorded (${claim.clientSatisfactionForm.overallSatisfaction}).`;
        if (satisfiedConfirmed && claim.workOrder) {
          claim.status =
            claim.workOrder.status === 'Vehicle Released'
              ? 'Released'
              : 'Pending Release';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Client Satisfaction Form Recorded',
          message: `Client Satisfaction Form (${claim.clientSatisfactionForm.overallSatisfaction}) recorded by ${user.fullName}. Claim Adjuster may now prepare Release Request.`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Client',
          recipientRoles: ['Client', 'Claim Adjuster'],
        });
        break;
      }

      case 'attach_satisfaction_document': {
        if (
          (!hasRole('Claim Adjuster', 'Claim Manager') && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may attach a Satisfaction Document.',
          });
        }
        const satReady =
          claim.workOrder?.status === 'Final Inspection Passed' ||
          claim.workOrder?.status === 'Release Authorized' ||
          claim.workOrder?.status === 'Vehicle Released' ||
          claim.workOrder?.finalInspectionResult === 'Accepted' ||
          claim.postRepairAssessment?.overallResult === 'Accepted' ||
          Boolean(claim.satisfactionFormSentAt) ||
          Boolean(claim.clientSatisfactionForm);
        if (!satReady && !isExecutive) {
          return res.status(400).json({
            error:
              'Send the Satisfaction Form to the Client (or complete Surveyor Post-Repair Assessment) before attaching a signed Satisfaction Document.',
          });
        }
        const fileRaw = payload?.documentFile as
          | { name?: unknown; size?: unknown; mimeType?: unknown; dataUrl?: unknown }
          | undefined;
        const fileName = String(fileRaw?.name || '').trim().slice(0, 180);
        const fileSize = Number(fileRaw?.size || 0);
        const fileDataUrl = String(fileRaw?.dataUrl || '').trim();
        const allowedPrefixes = [
          'data:application/pdf;base64,',
          'data:image/png;base64,',
          'data:image/jpeg;base64,',
          'data:image/webp;base64,',
        ];
        const matchedPrefix = allowedPrefixes.find((prefix) =>
          fileDataUrl.startsWith(prefix)
        );
        if (!fileName || !matchedPrefix) {
          return res.status(400).json({
            error:
              'Attach a valid Satisfaction Document file (PDF, PNG, JPG, or WEBP).',
          });
        }
        const base64Body = fileDataUrl.slice(matchedPrefix.length);
        if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
          return res.status(400).json({
            error: 'Attached Satisfaction Document contains invalid file encoding.',
          });
        }
        if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 5 * 1024 * 1024) {
          return res.status(400).json({
            error: 'Attached Satisfaction Document must be 5 MB or smaller.',
          });
        }
        const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
        const docNotes = String(payload?.notes || '').trim().slice(0, 600);
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          ['Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director'],
          'Claim Adjuster'
        );
        const satisfactionAttachment: SatisfactionDocumentAttachment = {
          name: fileName,
          size: fileSize,
          mimeType,
          dataUrl: fileDataUrl,
          ...(docNotes ? { notes: docNotes } : {}),
          uploadedByUserId: user.id,
          uploadedByName: user.fullName,
          uploadedByRole: matchedRole,
          uploadedAt: timestamp,
        };
        claim.satisfactionDocument = satisfactionAttachment;
        if (claim.clientSatisfactionForm) {
          claim.clientSatisfactionForm = {
            ...claim.clientSatisfactionForm,
            satisfactionDocument: satisfactionAttachment,
          };
        }
        if (
          claim.workOrder &&
          claim.workOrder.status !== 'Vehicle Released' &&
          (claim.status === 'Pending Client Action' ||
            claim.status === 'In Progress' ||
            claim.status === 'Pending Garage Action')
        ) {
          claim.status = 'Pending Release';
        }
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-satdoc`,
            channel: 'In-App',
            eventTitle: 'Satisfaction Document Attached',
            message: `Signed Client Satisfaction Document (${fileName}) has been attached to Claim ${claim.claimNumber || claim.referenceNumber} by ${user.fullName} (${matchedRole}).`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Satisfaction Document Attached by Adjuster',
            message: `${user.fullName} (${matchedRole}) attached signed Satisfaction Document "${fileName}"${docNotes ? ` (${docNotes})` : ''}.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        mcmsStore.addAudit(
          user.username,
          matchedRole,
          claim.form.branchId,
          'SATISFACTION_DOCUMENT_ATTACHED',
          claim.referenceNumber,
          `Attached satisfaction document "${fileName}" (${Math.round(fileSize / 1024)} KB).`
        );
        break;
      }

      case 'authorize_release': {
        if (!hasRole('Claim Manager', 'Non-Technical Manager')) {
          return res.status(403).json({ error: 'Requires Claim Manager or Non-Technical Manager release authorization (5.13).' });
        }
        if (!claim.workOrder) {
          return res.status(400).json({ error: 'No work order on claim.' });
        }
        if (claim.workOrder.status !== 'Final Inspection Passed') {
          return res.status(400).json({
            error: 'Final Repair Inspection must pass before vehicle release can be authorized.',
          });
        }
        if (hasRole('Claim Manager')) claim.workOrder.releaseClaimManagerApprovedBy = user.fullName;
        if (hasRole('Non-Technical Manager')) claim.workOrder.releaseNonTechAuthorizedBy = user.fullName;
        if (claim.workOrder.releaseClaimManagerApprovedBy && claim.workOrder.releaseNonTechAuthorizedBy) {
          claim.workOrder.status = 'Release Authorized';
          claim.status = 'Pending Release';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            claim.workOrder.status === 'Release Authorized'
              ? 'Vehicle Release Authorized'
              : 'Partial Vehicle Release Approval Recorded',
          message:
            claim.workOrder.status === 'Release Authorized'
              ? `Final vehicle release authorized by ${claim.workOrder.releaseClaimManagerApprovedBy} and ${claim.workOrder.releaseNonTechAuthorizedBy}.`
              : `${user.fullName} approved vehicle release step; awaiting remaining authorization.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'record_garage_payment': {
        if (
          !hasRole(
            'Claim Adjuster',
            'Claim Manager',
            'Recovery Collector',
            'Director',
            'Vice Director'
          ) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only authorized Claim, Recovery, or Operational roles may record garage payment.',
          });
        }
        const targetWoId =
          typeof payload?.workOrderId === 'string' ? payload.workOrderId.trim() : '';
        const allWos = Array.isArray(claim.workOrders) ? claim.workOrders : [];
        const targetWo = targetWoId
          ? allWos.find((w) => w.id === targetWoId) ||
            (claim.workOrder?.id === targetWoId ? claim.workOrder : undefined)
          : claim.workOrder || allWos[0];
        if (!targetWo) {
          return res.status(400).json({ error: 'No work order found for this claim.' });
        }
        const isReleased =
          targetWo.status === 'Vehicle Released' ||
          Boolean(targetWo.vehicleReleasedAt) ||
          claim.status === 'Released' ||
          claim.status === 'Closed';
        if (!isReleased) {
          return res.status(400).json({
            error: 'Vehicle must be released by the garage before marking repair payment as Paid.',
          });
        }
        if (targetWo.paymentStatus === 'Paid') {
          return res.status(409).json({
            error: 'Garage repair payment has already been recorded as Paid for this work order.',
          });
        }
        const rawRef =
          typeof payload?.paymentRef === 'string' ? payload.paymentRef.trim() : '';
        if (rawRef.length > 80) {
          return res.status(400).json({
            error: 'Payment reference must be 80 characters or fewer.',
          });
        }
        let paidAmount = targetWo.authorizedAmountETB;
        if (
          payload?.paidAmountETB !== undefined &&
          payload?.paidAmountETB !== null &&
          payload?.paidAmountETB !== ''
        ) {
          const parsedAmt = Number(payload.paidAmountETB);
          if (!Number.isFinite(parsedAmt) || parsedAmt <= 0 || parsedAmt > 100000000) {
            return res.status(400).json({
              error: 'Paid amount must be a valid positive number in ETB.',
            });
          }
          paidAmount = Math.round(parsedAmt * 100) / 100;
        }
        targetWo.paymentStatus = 'Paid';
        targetWo.paymentRequestStatus = 'Paid';
        targetWo.paidAt = timestamp;
        targetWo.paidByUserId = user.id;
        targetWo.paidByName = user.fullName;
        targetWo.paidAmountETB = paidAmount;
        if (rawRef) {
          targetWo.paymentRef = rawRef;
        }
        if (claim.workOrder && claim.workOrder.id === targetWo.id) {
          claim.workOrder = { ...targetWo };
        }
        const woIdx = allWos.findIndex((w) => w.id === targetWo.id);
        if (woIdx >= 0 && claim.workOrders) {
          claim.workOrders[woIdx] = { ...targetWo };
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Garage Payment Recorded (Paid)',
          message: `${user.fullName} recorded garage payment (${paidAmount.toLocaleString()} ETB) for ${targetWo.garageName} on ${targetWo.id}${rawRef ? ` · Ref: ${rawRef}` : ''}.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'issue_release_request': {
        const releaseAllowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Non-Technical Manager',
          'Handover Officer',
          'Secretary',
          'Underwriter',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if (
          (!hasRole(...releaseAllowedRoles) && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only authorized Claim, Handover, or Operational staff may issue a Vehicle Release Request.',
          });
        }
        const branchInfo = mcmsStore.branches.find(
          (b) => b.id === claim.form.branchId
        );
        const organizationAmharicName = String(
          payload?.organizationAmharicName ??
            mcmsStore.branding.releaseRequestHeaderAmharic ??
            mcmsStore.branding.organizationNameAmharic ??
            mcmsStore.branding.policeReportHeaderAmharic ??
            ''
        )
          .trim()
          .slice(0, 160);
        const districtAmharicName = String(
          payload?.districtAmharicName ??
            claim.releaseRequest?.districtAmharicName ??
            mcmsStore.branding.releaseRequestDistrictAmharic ??
            branchInfo?.amharicName ??
            claim.branchName ??
            ''
        )
          .trim()
          .slice(0, 160);
        const claimFileNo = String(
          payload?.claimFileNo ??
            claim.releaseRequest?.claimFileNo ??
            claim.claimNumber ??
            claim.referenceNumber
        )
          .trim()
          .slice(0, 80);
        const requestDate = String(
          payload?.requestDate ||
            claim.releaseRequest?.requestDate ||
            new Date().toISOString().slice(0, 10)
        )
          .trim()
          .slice(0, 40);
        const requestDateFormat = normalizeCalendarDateFormat(
          payload?.requestDateFormat,
          claim.releaseRequest?.requestDateFormat ||
            mcmsStore.branding.releaseRequestDateFormat ||
            'ec'
        );
        const garageName = String(
          payload?.garageName ??
            claim.releaseRequest?.garageName ??
            claim.workOrder?.garageName ??
            claim.jointDealerName ??
            ''
        )
          .trim()
          .slice(0, 160);
        const defaultCity =
          mcmsStore.branding.releaseRequestDefaultCity || 'አዲስ አበባ';
        const cityLocation =
          String(
            payload?.cityLocation ??
              claim.releaseRequest?.cityLocation ??
              defaultCity
          )
            .trim()
            .slice(0, 100) || defaultCity;
        const plateNumber = String(
          payload?.plateNumber ??
            claim.releaseRequest?.plateNumber ??
            claim.form.plateNumber ??
            ''
        )
          .trim()
          .slice(0, 40);
        const insuredName = String(
          payload?.insuredName ??
            claim.releaseRequest?.insuredName ??
            claim.form.insuredName ??
            ''
        )
          .trim()
          .slice(0, 160);
        const workOrderRef = String(
          payload?.workOrderRef ??
            claim.releaseRequest?.workOrderRef ??
            claim.workOrder?.id ??
            ''
        )
          .trim()
          .slice(0, 80);
        const notes = String(payload?.notes ?? '').trim().slice(0, 400);

        if (!claimFileNo) {
          return res.status(400).json({
            error: 'Claim file number (የካሣ ማ.ቁጥር) is required.',
          });
        }
        if (!requestDate) {
          return res.status(400).json({
            error: 'Release request date is required.',
          });
        }
        if (!garageName) {
          return res.status(400).json({
            error: 'Addressee garage / repairer name is required.',
          });
        }
        if (!plateNumber) {
          return res.status(400).json({
            error: 'Vehicle plate number is required.',
          });
        }
        if (!insuredName) {
          return res.status(400).json({
            error: 'Insured owner name is required.',
          });
        }

        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          releaseAllowedRoles,
          user.roles[0] || 'Operational Staff'
        );

        claim.releaseRequest = {
          ...(organizationAmharicName ? { organizationAmharicName } : {}),
          ...(districtAmharicName ? { districtAmharicName } : {}),
          claimFileNo,
          requestDate,
          requestDateFormat,
          garageName,
          cityLocation,
          plateNumber,
          insuredName,
          ...(workOrderRef ? { workOrderRef } : {}),
          ...(notes ? { notes } : {}),
          preparedByUserId: user.id,
          preparedByName: user.fullName,
          preparedByRole: matchedRole,
          ...(user.titleAmharic ? { preparedByTitleAmharic: user.titleAmharic } : {}),
          preparedAt: timestamp,
          approvalStatus: 'Pending Claim Manager Approval',
        };
        if (claim.workOrder) {
          claim.workOrder.releasePreparedByUserId = user.id;
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Vehicle Release Request Prepared — Awaiting Claim Manager Approval',
          message: `Vehicle Release Request (${claimFileNo}) for ${garageName} (${cityLocation}) — plate ${plateNumber}, prepared by ${user.fullName} (${matchedRole}), awaiting Claim Manager approval.`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.addAudit(
          user.username,
          matchedRole,
          claim.form.branchId,
          'RELEASE_REQUEST_PREPARED',
          claim.referenceNumber,
          `Release request prepared for ${garageName} (${plateNumber}) — Pending Claim Manager Approval`
        );
        break;
      }

      case 'approve_release_request': {
        if (
          (!hasRole('Claim Manager') && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Manager (or Executive Director/Vice Director) may approve or return the Vehicle Release Request.',
          });
        }
        if (!claim.releaseRequest) {
          return res.status(400).json({
            error:
              'Claim Adjuster must prepare the Vehicle Release Request before Claim Manager approval.',
          });
        }
        if (
          claim.releaseRequest.preparedByUserId === user.id &&
          !isExecutive
        ) {
          return res.status(403).json({
            error:
              'Separation of duties violation: preparer cannot approve their own Release Request.',
          });
        }
        const decision = payload?.decision === 'Returned' ? 'Returned' : 'Approved';
        const note = String(payload?.note || '').trim().slice(0, 500);
        if (decision === 'Returned' && note.length < 3) {
          return res.status(400).json({
            error:
              'Provide a brief return reason (at least 3 characters) when returning the Release Request.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          ['Claim Manager', 'Director', 'Vice Director'],
          user.roles[0] || 'Claim Manager'
        );
        if (decision === 'Returned') {
          claim.releaseRequest.approvalStatus = 'Returned';
          claim.releaseRequest.returnedByUserId = user.id;
          claim.releaseRequest.returnedByName = user.fullName;
          claim.releaseRequest.returnedAt = timestamp;
          claim.releaseRequest.returnReason = note;
          delete claim.releaseRequest.approvedByUserId;
          delete claim.releaseRequest.approvedByName;
          delete claim.releaseRequest.approvedByRole;
          delete claim.releaseRequest.approvedByTitleAmharic;
          delete claim.releaseRequest.approvedAt;
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Vehicle Release Request Returned to Claim Adjuster',
            message: `Claim Manager ${user.fullName} returned the Vehicle Release Request for revision: ${note}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }
        claim.releaseRequest.approvalStatus = 'Approved';
        claim.releaseRequest.approvedByUserId = user.id;
        claim.releaseRequest.approvedByName = user.fullName;
        claim.releaseRequest.approvedByRole = matchedRole;
        if (user.titleAmharic) {
          claim.releaseRequest.approvedByTitleAmharic = user.titleAmharic;
        }
        claim.releaseRequest.approvedAt = timestamp;
        if (note) {
          claim.releaseRequest.approvalNote = note;
        }
        delete claim.releaseRequest.returnedByUserId;
        delete claim.releaseRequest.returnedByName;
        delete claim.releaseRequest.returnedAt;
        delete claim.releaseRequest.returnReason;
        if (claim.workOrder) {
          claim.workOrder.releaseClaimManagerApprovedBy = user.fullName;
          if (claim.workOrder.status !== 'Vehicle Released') {
            claim.workOrder.status = 'Release Authorized';
            claim.status = 'Pending Release';
          }
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Vehicle Release Request Approved by Claim Manager',
          message: `Claim Manager ${user.fullName} approved the Vehicle Release Request for ${claim.releaseRequest.garageName} (${claim.releaseRequest.plateNumber}).`,
          timestamp,
          status: 'Delivered',
        });
        mcmsStore.addAudit(
          user.username,
          matchedRole,
          claim.form.branchId,
          'RELEASE_REQUEST_APPROVED',
          claim.referenceNumber,
          `Approved Release Request for ${claim.releaseRequest.garageName}`
        );
        break;
      }

      case 'send_excess_contribution_collection': {
        if (
          (!hasRole('Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director') &&
            !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may send Excess & Contribution Collection to the client.',
          });
        }
        const excessAmountETB = Math.max(0, Number(payload?.excessAmountETB || 0));
        const contributionAmountETB = Math.max(0, Number(payload?.contributionAmountETB || 0));
        if (!Number.isFinite(excessAmountETB) || !Number.isFinite(contributionAmountETB)) {
          return res.status(400).json({
            error: 'Enter valid numeric values for Excess and Contribution amounts.',
          });
        }
        const totalDueETB = Math.round((excessAmountETB + contributionAmountETB) * 100) / 100;
        const bankAccountInfo = String(payload?.bankAccountInfo || '').trim().slice(0, 400);
        const notes = String(payload?.notes || '').trim().slice(0, 600);
        const existing = claim.excessContributionCollection;
        claim.excessContributionCollection = {
          excessAmountETB: Math.round(excessAmountETB * 100) / 100,
          contributionAmountETB: Math.round(contributionAmountETB * 100) / 100,
          totalDueETB,
          ...(bankAccountInfo ? { bankAccountInfo } : {}),
          ...(notes ? { notes } : {}),
          sentAt: timestamp,
          sentByUserId: user.id,
          sentByName: user.fullName,
          status:
            existing?.status === 'Verified'
              ? 'Verified'
              : existing?.status === 'Payment Submitted'
              ? 'Payment Submitted'
              : 'Sent to Client',
          ...(existing?.paymentReference ? { paymentReference: existing.paymentReference } : {}),
          ...(existing?.paymentDate ? { paymentDate: existing.paymentDate } : {}),
          ...(typeof existing?.paidAmountETB === 'number' ? { paidAmountETB: existing.paidAmountETB } : {}),
          ...(existing?.clientNote ? { clientNote: existing.clientNote } : {}),
          ...(existing?.bankInvoiceAttachment
            ? { bankInvoiceAttachment: existing.bankInvoiceAttachment }
            : {}),
          ...(existing?.submittedAt ? { submittedAt: existing.submittedAt } : {}),
          ...(existing?.verifiedAt ? { verifiedAt: existing.verifiedAt } : {}),
          ...(existing?.verifiedByUserId ? { verifiedByUserId: existing.verifiedByUserId } : {}),
          ...(existing?.verifiedByName ? { verifiedByName: existing.verifiedByName } : {}),
        };
        const claimLabel = claim.claimNumber || claim.referenceNumber;
        claim.notifications.unshift({
          id: `notif-${Date.now()}-excess-sent`,
          channel: 'In-App',
          eventTitle: 'Excess & Contribution Collection Sent',
          message: `Please pay your Excess (${Math.round(excessAmountETB * 100) / 100} ETB) and Contribution (${Math.round(contributionAmountETB * 100) / 100} ETB) totaling ${totalDueETB.toLocaleString()} ETB for Claim ${claimLabel}, then attach your bank invoice in the Client Tracker.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'Submit Payment & Invoice',
          recipientRole: 'Client',
          recipientRoles: ['Client'],
        });
        mcmsStore.addAudit(
          user.username,
          resolveMatchedRoleLabel(
            user.roles,
            ['Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director'],
            'Claim Adjuster'
          ),
          claim.form.branchId,
          'EXCESS_CONTRIBUTION_SENT',
          claim.referenceNumber,
          `Sent Excess & Contribution Collection (${totalDueETB.toLocaleString()} ETB) to client`
        );
        break;
      }

      case 'verify_excess_contribution_payment': {
        if (
          (!hasRole('Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director') &&
            !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may verify Excess & Contribution payment.',
          });
        }
        if (!claim.excessContributionCollection) {
          return res.status(400).json({
            error: 'No Excess & Contribution Collection record exists on this claim.',
          });
        }
        if (!claim.excessContributionCollection.bankInvoiceAttachment) {
          return res.status(400).json({
            error: 'Client must submit payment and attach a bank invoice before verification.',
          });
        }
        claim.excessContributionCollection = {
          ...claim.excessContributionCollection,
          status: 'Verified',
          verifiedAt: timestamp,
          verifiedByUserId: user.id,
          verifiedByName: user.fullName,
        };
        claim.notifications.unshift({
          id: `notif-${Date.now()}-excess-verified`,
          channel: 'In-App',
          eventTitle: 'Excess & Contribution Payment Verified',
          message: `Your Excess & Contribution payment (Ref: ${claim.excessContributionCollection.paymentReference || 'N/A'}) has been verified by ${user.fullName}.`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Client',
          recipientRoles: ['Client'],
        });
        mcmsStore.addAudit(
          user.username,
          resolveMatchedRoleLabel(
            user.roles,
            ['Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director'],
            'Claim Adjuster'
          ),
          claim.form.branchId,
          'EXCESS_CONTRIBUTION_VERIFIED',
          claim.referenceNumber,
          `Verified client excess & contribution payment ref ${claim.excessContributionCollection.paymentReference || ''}`
        );
        break;
      }

      case 'send_satisfaction_form_to_client': {
        if (
          (!hasRole('Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director') &&
            !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may send the Satisfaction Form to the client.',
          });
        }
        const note = String(payload?.note || '').trim().slice(0, 500);
        claim.satisfactionFormSentAt = timestamp;
        claim.satisfactionFormSentByName = user.fullName;
        if (note) {
          claim.satisfactionFormSentNote = note;
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}-sat-sent`,
          channel: 'In-App',
          eventTitle: 'Client Satisfaction Form Ready',
          message: `${user.fullName} sent you the Post-Repair Satisfaction Form${note ? ` (${note})` : ''}. Please review your vehicle repair and submit the form in your Client Tracker.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'Fill Satisfaction Form',
          recipientRole: 'Client',
          recipientRoles: ['Client'],
        });
        mcmsStore.addAudit(
          user.username,
          resolveMatchedRoleLabel(
            user.roles,
            ['Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director'],
            'Claim Adjuster'
          ),
          claim.form.branchId,
          'SATISFACTION_FORM_SENT_TO_CLIENT',
          claim.referenceNumber,
          `Sent Post-Repair Satisfaction Form to client`
        );
        break;
      }

      case 'request_post_repair_assessment': {
        if (
          (!hasRole('Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director') &&
            !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may request Post-Repair Assessment.',
          });
        }
        const note = String(payload?.note || '').trim().slice(0, 500);
        claim.postRepairAssessmentRequest = {
          requestedAt: timestamp,
          requestedByUserId: user.id,
          requestedByName: user.fullName,
          ...(note ? { note } : {}),
        };
        const claimLabel = claim.claimNumber || claim.referenceNumber;
        const plateLabel = claim.workOrder?.targetPlateNumber || claim.form.plateNumber;
        claim.notifications.unshift({
          id: `notif-${Date.now()}-post-repair-req`,
          channel: 'In-App',
          eventTitle: 'Post-Repair Assessment Requested by Claim Adjuster',
          message: `${user.fullName} requested Technical Post-Repair Assessment for Claim ${claimLabel} (plate ${plateLabel})${note ? ` — ${note}` : ''}. Surveyors please inspect and submit the Post-Repair Assessment Form.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'Fill Post-Repair Assessment',
          recipientRole: 'Surveyor',
          recipientRoles: ['Surveyor'],
        });
        mcmsStore.addAudit(
          user.username,
          resolveMatchedRoleLabel(
            user.roles,
            ['Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director'],
            'Claim Adjuster'
          ),
          claim.form.branchId,
          'POST_REPAIR_ASSESSMENT_REQUESTED',
          claim.referenceNumber,
          `Requested Post-Repair Assessment from Surveyors`
        );
        break;
      }

      case 'issue_towing_request': {
        if (claim.form.drivableStatus === 'drivable') {
          return res.status(400).json({
            error: 'Towing requests are not available for drivable vehicles.',
          });
        }
        const towingAllowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Tower Supervisor',
        ];
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before a Towing Request can be saved or assigned.',
          });
        }
        const canEditRequesterPart = canRequestTowingSection(user);
        const canEditRecoveryPart = canEditTowingRecoverySection(user);
        if (!canEditRequesterPart && !canEditRecoveryPart) {
          return res.status(403).json({
            error:
              'Only a Claim Adjuster may save a Towing Request (Part I), and only a Tower Supervisor may assign towing (Part II) after Claim Manager approval.',
          });
        }
        const existingTowing = claim.towingRequest;
        if (!existingTowing && !canEditRequesterPart) {
          return res.status(403).json({
            error:
              'A Towing Request must first be saved by a Claim Adjuster and approved by a Claim Manager before a Tower Supervisor can assign towing.',
          });
        }
        if (
          canEditRecoveryPart &&
          !canEditRequesterPart &&
          !isTowingRequestApproved(existingTowing)
        ) {
          return res.status(400).json({
            error:
              'Towing Request must be approved by a Claim Manager before a Tower Supervisor can assign cranes or dispatch towing.',
          });
        }
        let requesterFieldsChanged = !existingTowing;
        if (payload && typeof payload === 'object') {
          const payloadObj = payload as Record<string, unknown>;
          const existingObj = existingTowing as
            | Record<string, unknown>
            | undefined;
          if (existingTowing && canEditRequesterPart) {
            for (const field of TOWING_REQUESTER_PART_FIELDS) {
              if (
                Object.prototype.hasOwnProperty.call(payloadObj, field) &&
                payloadObj[field] !== undefined
              ) {
                const incoming = String(payloadObj[field] ?? '').trim();
                const savedVal = String(existingObj?.[field] ?? '').trim();
                if (incoming !== savedVal) {
                  requesterFieldsChanged = true;
                  break;
                }
              }
            }
          }
          if (!canEditRequesterPart) {
            for (const field of TOWING_REQUESTER_PART_FIELDS) {
              if (
                Object.prototype.hasOwnProperty.call(payloadObj, field) &&
                payloadObj[field] !== undefined
              ) {
                const incoming = String(payloadObj[field] ?? '').trim();
                const savedVal = String(existingObj?.[field] ?? '').trim();
                if (incoming !== savedVal) {
                  return res.status(403).json({
                    error:
                      'Only a Claim Adjuster may create or edit Part I (በጠያቂው የሚሞላ).',
                  });
                }
              }
            }
          }
          if (!canEditRecoveryPart) {
            for (const field of TOWING_RECOVERY_PART_FIELDS) {
              if (
                Object.prototype.hasOwnProperty.call(payloadObj, field) &&
                payloadObj[field] !== undefined
              ) {
                if (field === 'assignedCranes') {
                  const incomingCranes = JSON.stringify(
                    getEffectiveAssignedCranes(payloadObj as Record<string, unknown>)
                  );
                  const savedCranes = JSON.stringify(
                    getEffectiveAssignedCranes(existingObj as Record<string, unknown>)
                  );
                  if (incomingCranes !== savedCranes) {
                    return res.status(403).json({
                      error:
                        'Only a Tower Supervisor may edit Part II (በሪከቨሪ ዋና ክፍል የሚሞላ).',
                    });
                  }
                  continue;
                }
                const incoming = String(payloadObj[field] ?? '').trim();
                const savedVal = String(existingObj?.[field] ?? '').trim();
                const legacyMatches =
                  field === 'craneOwnershipDetail' &&
                  !savedVal &&
                  incoming ===
                    String(
                      existingTowing?.towingProvider ??
                        claim.towingProvider ??
                        ''
                    ).trim();
                if (incoming !== savedVal && !legacyMatches) {
                  return res.status(403).json({
                    error:
                      'Only a Tower Supervisor may edit Part II (በሪከቨሪ ዋና ክፍል የሚሞላ).',
                  });
                }
              }
            }
          }
        }
        const requesterBranchId = canEditRequesterPart
          ? user.branchId || existingTowing?.requestedByBranchId || claim.form.branchId
          : existingTowing?.requestedByBranchId || user.branchId || claim.form.branchId;
        const branchInfo =
          mcmsStore.branches.find((b) => b.id === requesterBranchId) ||
          mcmsStore.branches.find((b) => b.id === claim.form.branchId);
        const requestedByBranchName =
          (!canEditRequesterPart ? existingTowing?.requestedByBranchName : undefined) ||
          branchInfo?.name ||
          claim.branchName ||
          '';
        const requestedByBranchAmharicName =
          (!canEditRequesterPart
            ? existingTowing?.requestedByBranchAmharicName
            : undefined) ||
          branchInfo?.amharicName ||
          requestedByBranchName ||
          '';
        const readStr = (key: string, maxLen: number, fallback = ''): string =>
          String(payload?.[key] ?? fallback).trim().slice(0, maxLen);
        const readRequesterStr = (
          key: (typeof TOWING_REQUESTER_PART_FIELDS)[number],
          maxLen: number,
          fallback = ''
        ): string => {
          const savedVal = String(
            (existingTowing as Record<string, unknown> | undefined)?.[key] ??
              fallback
          )
            .trim()
            .slice(0, maxLen);
          if (!canEditRequesterPart) return savedVal;
          return readStr(key, maxLen, fallback);
        };
        const organizationAmharicName = readRequesterStr(
          'organizationAmharicName',
          160,
          existingTowing?.organizationAmharicName ||
            mcmsStore.branding.towingRequestHeaderAmharic ||
            mcmsStore.branding.organizationNameAmharic ||
            mcmsStore.branding.policeReportHeaderAmharic ||
            'የኢትዮጵያ መድን ድርጅት'
        );
        const districtAmharicName =
          readRequesterStr(
            'districtAmharicName',
            160,
            existingTowing?.districtAmharicName ||
              requestedByBranchAmharicName ||
              mcmsStore.branding.towingRequestDistrictAmharic ||
              ''
          ) || requestedByBranchAmharicName;
        const recoveryFaxNumber = readRequesterStr(
          'recoveryFaxNumber',
          80,
          existingTowing?.recoveryFaxNumber ??
            mcmsStore.branding.towingRequestFaxNumber ??
            '0114- 39 25 43'
        );
        const mainBranchName =
          readRequesterStr(
            'mainBranchName',
            160,
            existingTowing?.mainBranchName ||
              requestedByBranchAmharicName ||
              requestedByBranchName ||
              ''
          ) ||
          requestedByBranchAmharicName ||
          requestedByBranchName;
        const claimFileNo = readRequesterStr(
          'claimFileNo',
          80,
          existingTowing?.claimFileNo ??
            claim.claimNumber ??
            claim.referenceNumber
        );
        const requestDate = readRequesterStr(
          'requestDate',
          40,
          existingTowing?.requestDate || new Date().toISOString().slice(0, 10)
        );
        const requestDateFormat = normalizeCalendarDateFormat(
          canEditRequesterPart
            ? payload?.requestDateFormat
            : existingTowing?.requestDateFormat,
          existingTowing?.requestDateFormat ||
            mcmsStore.branding.towingRequestDateFormat ||
            'ec'
        );
        const plateNumber = readRequesterStr(
          'plateNumber',
          40,
          existingTowing?.plateNumber ?? claim.form.plateNumber ?? ''
        );
        const insuredName = readRequesterStr(
          'insuredName',
          160,
          existingTowing?.insuredName ??
            (resolveInsuredNames(claim.form).amharicFirst || claim.form.insuredName || '')
        );
        const rawVehicleCategory = String(
          canEditRequesterPart
            ? (payload?.vehicleCategory ?? existingTowing?.vehicleCategory ?? '')
            : (existingTowing?.vehicleCategory ?? '')
        ).trim();
        const vehicleCategory =
          rawVehicleCategory === 'dry_cargo' ||
          rawVehicleCategory === 'liquid' ||
          rawVehicleCategory === 'bus' ||
          rawVehicleCategory === 'other'
            ? rawVehicleCategory
            : '';
        const defaultVehicleType = [
          claim.form.vehicleMake,
          claim.form.vehicleYear,
        ]
          .filter(Boolean)
          .join(' ');
        const vehicleCategoryOther = readRequesterStr(
          'vehicleCategoryOther',
          140,
          existingTowing?.vehicleCategoryOther ??
            existingTowing?.vehicleType ??
            ''
        );
        const vehicleType = readRequesterStr(
          'vehicleType',
          140,
          vehicleCategoryOther || existingTowing?.vehicleType || defaultVehicleType
        );
        const mainVehicleAxleCount = readRequesterStr(
          'mainVehicleAxleCount',
          24,
          existingTowing?.mainVehicleAxleCount ?? ''
        );
        const mainVehicleTireCount = readRequesterStr(
          'mainVehicleTireCount',
          24,
          existingTowing?.mainVehicleTireCount ?? ''
        );
        const rawTrailerType = String(
          canEditRequesterPart
            ? (payload?.trailerType ?? existingTowing?.trailerType ?? '')
            : (existingTowing?.trailerType ?? '')
        ).trim();
        const trailerType =
          rawTrailerType === 'standard' || rawTrailerType === 'lowbed'
            ? rawTrailerType
            : '';
        const trailerAxleCount = readRequesterStr(
          'trailerAxleCount',
          24,
          existingTowing?.trailerAxleCount ?? ''
        );
        const trailerTireCount = readRequesterStr(
          'trailerTireCount',
          24,
          existingTowing?.trailerTireCount ?? ''
        );
        const rawAccidentType = String(
          canEditRequesterPart
            ? (payload?.accidentType ?? existingTowing?.accidentType ?? '')
            : (existingTowing?.accidentType ?? '')
        ).trim();
        const accidentType =
          rawAccidentType === 'collision' ||
          rawAccidentType === 'overturn' ||
          rawAccidentType === 'fire'
            ? rawAccidentType
            : '';
        const accidentDate = readRequesterStr(
          'accidentDate',
          40,
          existingTowing?.accidentDate ?? claim.form.accidentDate ?? ''
        );
        const pickupLocation = readRequesterStr(
          'pickupLocation',
          200,
          existingTowing?.pickupLocation ?? claim.form.accidentPlace ?? ''
        );
        const destinationLocation = readRequesterStr(
          'destinationLocation',
          200,
          existingTowing?.destinationLocation ??
            claim.form.towingDestination ??
            ''
        );
        const distanceFromAddisKm = readRequesterStr(
          'distanceFromAddisKm',
          60,
          existingTowing?.distanceFromAddisKm ?? ''
        );
        const siteTerrainCondition = readRequesterStr(
          'siteTerrainCondition',
          200,
          existingTowing?.siteTerrainCondition ?? ''
        );
        const tiresPresentAndCondition = readRequesterStr(
          'tiresPresentAndCondition',
          240,
          existingTowing?.tiresPresentAndCondition ?? ''
        );
        const forkliftRequired = readRequesterStr(
          'forkliftRequired',
          180,
          existingTowing?.forkliftRequired ?? ''
        );
        const cargoUnloadedStatus = readRequesterStr(
          'cargoUnloadedStatus',
          180,
          existingTowing?.cargoUnloadedStatus ?? ''
        );
        const policeTechnicalInspectionStatus = readRequesterStr(
          'policeTechnicalInspectionStatus',
          180,
          existingTowing?.policeTechnicalInspectionStatus ?? ''
        );
        const guardFeePaidStatus = readRequesterStr(
          'guardFeePaidStatus',
          180,
          existingTowing?.guardFeePaidStatus ?? ''
        );
        const handoverRepresentativeName = readRequesterStr(
          'handoverRepresentativeName',
          140,
          existingTowing?.handoverRepresentativeName ??
            claim.form.driverName ??
            ''
        );
        const handoverWoreda = readRequesterStr(
          'handoverWoreda',
          60,
          existingTowing?.handoverWoreda ?? ''
        );
        const handoverKebele = readRequesterStr(
          'handoverKebele',
          60,
          existingTowing?.handoverKebele ?? ''
        );
        const handoverHouseNo = readRequesterStr(
          'handoverHouseNo',
          60,
          existingTowing?.handoverHouseNo ?? ''
        );
        const handoverPhone = readRequesterStr(
          'handoverPhone',
          40,
          existingTowing?.handoverPhone ??
            existingTowing?.contactPhone ??
            claim.form.driverPhone ??
            claim.form.insuredPhone ??
            ''
        );
        const investigatorName = readRequesterStr(
          'investigatorName',
          140,
          existingTowing?.investigatorName ?? ''
        );
        const investigatorDistrictBranch = readRequesterStr(
          'investigatorDistrictBranch',
          140,
          existingTowing?.investigatorDistrictBranch ?? mainBranchName
        );
        const requesterNameAndTitle = readRequesterStr(
          'requesterNameAndTitle',
          140,
          existingTowing?.requesterNameAndTitle ?? user.fullName
        );
        const leadClaimsTeamName = readRequesterStr(
          'leadClaimsTeamName',
          140,
          existingTowing?.leadClaimsTeamName ?? ''
        );
        const readRecoveryStr = (
          key: (typeof TOWING_RECOVERY_PART_FIELDS)[number],
          maxLen: number
        ): string => {
          const savedVal = String(existingTowing?.[key] ?? '')
            .trim()
            .slice(0, maxLen);
          if (!canEditRecoveryPart) return savedVal;
          return readStr(key, maxLen, savedVal);
        };
        const sanitizeAssignedCranesInput = (
          rawList: unknown
        ): TowingAssignedCraneRecord[] => {
          if (!Array.isArray(rawList)) return [];
          return rawList
            .slice(0, 6)
            .map((entry, idx): TowingAssignedCraneRecord | null => {
              if (!entry || typeof entry !== 'object') return null;
              const rec = entry as Record<string, unknown>;
              const clamp = (v: unknown, max: number) =>
                typeof v === 'string' ? v.trim().slice(0, max) : '';
              const ownershipRaw = clamp(rec.craneOwnership, 20);
              const ownership =
                ownershipRaw === 'rented' || ownershipRaw === 'company'
                  ? ownershipRaw
                  : '';
              return {
                id: clamp(rec.id, 64) || `crane-${idx + 1}`,
                plateNumber: clamp(rec.plateNumber, 40),
                assignedDate: clamp(rec.assignedDate, 40) || undefined,
                craneOwnership: ownership,
                craneOwnershipDetail:
                  clamp(rec.craneOwnershipDetail, 160) || undefined,
                driverName: clamp(rec.driverName, 140) || undefined,
                driverDate: clamp(rec.driverDate, 40) || undefined,
                driverPhone: clamp(rec.driverPhone, 40) || undefined,
                driverSignatureDate:
                  clamp(rec.driverSignatureDate, 40) || undefined,
                driverSignatureTime:
                  clamp(rec.driverSignatureTime, 40) || undefined,
                roleNote: clamp(rec.roleNote, 160) || undefined,
              };
            })
            .filter((item): item is TowingAssignedCraneRecord => Boolean(item));
        };
        const incomingSanitizedCranes = canEditRecoveryPart
          ? Array.isArray(payload?.assignedCranes)
            ? sanitizeAssignedCranesInput(payload?.assignedCranes)
            : getEffectiveAssignedCranes(existingTowing)
          : getEffectiveAssignedCranes(existingTowing);
        const firstSanitizedCrane = incomingSanitizedCranes[0];

        const rawRecoveryReceivedDate = readRecoveryStr(
          'recoveryReceivedDate',
          40
        );
        const recoveryReceivedDate =
          !rawRecoveryReceivedDate ||
          (canEditRequesterPart &&
            existingTowing?.requestDate &&
            rawRecoveryReceivedDate === existingTowing.requestDate &&
            requestDate !== existingTowing.requestDate)
            ? requestDate
            : rawRecoveryReceivedDate;
        const recoveryRegisterNo = readRecoveryStr('recoveryRegisterNo', 80);
        const assignedCranePlateNo =
          readRecoveryStr('assignedCranePlateNo', 40) ||
          firstSanitizedCrane?.plateNumber ||
          '';
        const assignedCraneDate =
          readRecoveryStr('assignedCraneDate', 40) ||
          firstSanitizedCrane?.assignedDate ||
          '';
        const rawCraneOwnership = String(
          canEditRecoveryPart
            ? (payload?.craneOwnership ??
                existingTowing?.craneOwnership ??
                firstSanitizedCrane?.craneOwnership ??
                '')
            : (existingTowing?.craneOwnership ??
                firstSanitizedCrane?.craneOwnership ??
                '')
        ).trim();
        const craneOwnership =
          rawCraneOwnership === 'rented' || rawCraneOwnership === 'company'
            ? rawCraneOwnership
            : firstSanitizedCrane?.craneOwnership || '';
        const craneOwnershipDetail =
          readRecoveryStr('craneOwnershipDetail', 160) ||
          firstSanitizedCrane?.craneOwnershipDetail ||
          '';
        const driverName =
          readRecoveryStr('driverName', 140) ||
          firstSanitizedCrane?.driverName ||
          '';
        const driverDate =
          readRecoveryStr('driverDate', 40) ||
          firstSanitizedCrane?.driverDate ||
          '';
        const driverPhone =
          readRecoveryStr('driverPhone', 40) ||
          firstSanitizedCrane?.driverPhone ||
          '';
        const driverSignatureDate =
          readRecoveryStr('driverSignatureDate', 40) ||
          firstSanitizedCrane?.driverSignatureDate ||
          '';
        const driverSignatureTime =
          readRecoveryStr('driverSignatureTime', 40) ||
          firstSanitizedCrane?.driverSignatureTime ||
          '';
        const hasPrimaryCraneData = Boolean(
          assignedCranePlateNo ||
            assignedCraneDate ||
            craneOwnership ||
            craneOwnershipDetail ||
            driverName ||
            driverDate ||
            driverPhone ||
            driverSignatureDate ||
            driverSignatureTime ||
            firstSanitizedCrane?.roleNote
        );
        const primarySyncedCrane: TowingAssignedCraneRecord | null =
          hasPrimaryCraneData
            ? {
                id: firstSanitizedCrane?.id || 'crane-1',
                plateNumber: assignedCranePlateNo,
                ...(assignedCraneDate ? { assignedDate: assignedCraneDate } : {}),
                ...(craneOwnership ? { craneOwnership } : {}),
                ...(craneOwnershipDetail
                  ? { craneOwnershipDetail }
                  : {}),
                ...(driverName ? { driverName } : {}),
                ...(driverDate ? { driverDate } : {}),
                ...(driverPhone ? { driverPhone } : {}),
                ...(driverSignatureDate
                  ? { driverSignatureDate }
                  : {}),
                ...(driverSignatureTime
                  ? { driverSignatureTime }
                  : {}),
                ...(firstSanitizedCrane?.roleNote
                  ? { roleNote: firstSanitizedCrane.roleNote }
                  : {}),
              }
            : null;
        const extraSanitizedCranes = incomingSanitizedCranes
          .slice(1)
          .filter((entry) =>
            Boolean(
              entry.plateNumber ||
                entry.assignedDate ||
                entry.craneOwnership ||
                entry.craneOwnershipDetail ||
                entry.driverName ||
                entry.driverPhone ||
                entry.roleNote
            )
          );
        const finalAssignedCranes: TowingAssignedCraneRecord[] = [
          ...(primarySyncedCrane ? [primarySyncedCrane] : []),
          ...extraSanitizedCranes,
        ];
        const allCranePlates = getAssignedCranePlates({
          assignedCranePlateNo,
          assignedCranes: finalAssignedCranes,
        });
        const rawRecoverySupervisorName = readRecoveryStr(
          'recoverySupervisorName',
          140
        );
        const recoverySupervisorName =
          rawRecoverySupervisorName ||
          (existingTowing?.preparedByNameAmharic ||
            existingTowing?.preparedByName ||
            requesterNameAndTitle ||
            (canEditRequesterPart
              ? user.fullNameAmharic || user.fullName
              : '')).slice(0, 140);
        const towingProvider = canEditRecoveryPart
          ? readStr(
              'towingProvider',
              160,
              craneOwnershipDetail ||
                allCranePlates.join(', ') ||
                assignedCranePlateNo ||
                existingTowing?.towingProvider ||
                claim.towingProvider ||
                ''
            )
          : String(
              existingTowing?.towingProvider || claim.towingProvider || ''
            )
              .trim()
              .slice(0, 160);
        const defaultCity =
          mcmsStore.branding.towingRequestDefaultCity || 'አዲስ አበባ';
        const cityLocation =
          readRequesterStr(
            'cityLocation',
            100,
            existingTowing?.cityLocation ?? defaultCity
          ) || defaultCity;
        const contactPhone = readRequesterStr(
          'contactPhone',
          40,
          handoverPhone || existingTowing?.contactPhone || ''
        );
        const rawCost = canEditRequesterPart
          ? payload?.estimatedCostETB
          : existingTowing?.estimatedCostETB;
        let estimatedCostETB: number | undefined;
        if (
          rawCost !== undefined &&
          rawCost !== null &&
          String(rawCost).trim() !== ''
        ) {
          const parsedCost = Number(rawCost);
          if (
            !Number.isFinite(parsedCost) ||
            parsedCost < 0 ||
            parsedCost > 50_000_000
          ) {
            return res.status(400).json({
              error:
                'Estimated towing cost must be a valid non-negative amount.',
            });
          }
          estimatedCostETB = Math.round(parsedCost * 100) / 100;
        }
        const notes = readRequesterStr(
          'notes',
          400,
          existingTowing?.notes ?? ''
        );

        if (!claimFileNo) {
          return res.status(400).json({
            error: 'Claim file number (የካሣ ማህደር ቁጥር) is required.',
          });
        }
        if (!requestDate) {
          return res.status(400).json({
            error: 'Towing request date (ቀን) is required.',
          });
        }
        if (!plateNumber) {
          return res.status(400).json({
            error: 'Vehicle plate number (የሠሌዳ ቁጥር) is required.',
          });
        }
        if (!insuredName) {
          return res.status(400).json({
            error: 'Insured owner name (የባለንብረቱ ሙሉ ስም) is required.',
          });
        }

        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          towingAllowedRoles,
          user.roles[0] || 'Operational Staff'
        );

        const shouldResetToPendingManagerApproval =
          canEditRequesterPart &&
          (!existingTowing ||
            existingTowing.approvalStatus === 'Pending Manager Approval' ||
            existingTowing.approvalStatus === 'Returned' ||
            requesterFieldsChanged);
        const nextTowingApprovalStatus = shouldResetToPendingManagerApproval
          ? ('Pending Manager Approval' as const)
          : existingTowing?.approvalStatus;

        claim.towingRequest = {
          ...(organizationAmharicName ? { organizationAmharicName } : {}),
          ...(districtAmharicName ? { districtAmharicName } : {}),
          ...(recoveryFaxNumber ? { recoveryFaxNumber } : {}),
          ...(mainBranchName ? { mainBranchName } : {}),
          claimFileNo,
          requestDate,
          requestDateFormat,
          towingProvider,
          cityLocation,
          plateNumber,
          ...(vehicleType ? { vehicleType } : {}),
          ...(vehicleCategory ? { vehicleCategory } : {}),
          ...(vehicleCategoryOther ? { vehicleCategoryOther } : {}),
          ...(mainVehicleAxleCount ? { mainVehicleAxleCount } : {}),
          ...(mainVehicleTireCount ? { mainVehicleTireCount } : {}),
          ...(trailerType ? { trailerType } : {}),
          ...(trailerAxleCount ? { trailerAxleCount } : {}),
          ...(trailerTireCount ? { trailerTireCount } : {}),
          ...(accidentType ? { accidentType } : {}),
          insuredName,
          ...(accidentDate ? { accidentDate } : {}),
          pickupLocation,
          destinationLocation,
          ...(distanceFromAddisKm ? { distanceFromAddisKm } : {}),
          ...(siteTerrainCondition ? { siteTerrainCondition } : {}),
          ...(tiresPresentAndCondition ? { tiresPresentAndCondition } : {}),
          ...(forkliftRequired ? { forkliftRequired } : {}),
          ...(cargoUnloadedStatus ? { cargoUnloadedStatus } : {}),
          ...(policeTechnicalInspectionStatus
            ? { policeTechnicalInspectionStatus }
            : {}),
          ...(guardFeePaidStatus ? { guardFeePaidStatus } : {}),
          ...(handoverRepresentativeName ? { handoverRepresentativeName } : {}),
          ...(handoverWoreda ? { handoverWoreda } : {}),
          ...(handoverKebele ? { handoverKebele } : {}),
          ...(handoverHouseNo ? { handoverHouseNo } : {}),
          ...(handoverPhone ? { handoverPhone } : {}),
          ...(investigatorName ? { investigatorName } : {}),
          ...(investigatorDistrictBranch ? { investigatorDistrictBranch } : {}),
          ...(requesterNameAndTitle ? { requesterNameAndTitle } : {}),
          ...(leadClaimsTeamName ? { leadClaimsTeamName } : {}),
          ...(recoveryReceivedDate ? { recoveryReceivedDate } : {}),
          ...(recoveryRegisterNo ? { recoveryRegisterNo } : {}),
          ...(assignedCranePlateNo ? { assignedCranePlateNo } : {}),
          ...(assignedCraneDate ? { assignedCraneDate } : {}),
          ...(craneOwnership ? { craneOwnership } : {}),
          ...(craneOwnershipDetail ? { craneOwnershipDetail } : {}),
          ...(driverName ? { driverName } : {}),
          ...(driverDate ? { driverDate } : {}),
          ...(driverPhone ? { driverPhone } : {}),
          ...(driverSignatureDate ? { driverSignatureDate } : {}),
          ...(driverSignatureTime ? { driverSignatureTime } : {}),
          ...(finalAssignedCranes.length > 0
            ? { assignedCranes: finalAssignedCranes }
            : {}),
          ...(recoverySupervisorName ? { recoverySupervisorName } : {}),
          ...(contactPhone ? { contactPhone } : {}),
          ...(estimatedCostETB !== undefined ? { estimatedCostETB } : {}),
          ...(notes ? { notes } : {}),
          preparedByUserId:
            !canEditRequesterPart && existingTowing
              ? existingTowing.preparedByUserId
              : user.id,
          preparedByName:
            !canEditRequesterPart && existingTowing
              ? existingTowing.preparedByName
              : user.fullName,
          ...(!canEditRequesterPart && existingTowing
            ? existingTowing.preparedByNameAmharic
              ? {
                  preparedByNameAmharic: existingTowing.preparedByNameAmharic,
                }
              : {}
            : user.fullNameAmharic
            ? { preparedByNameAmharic: user.fullNameAmharic }
            : {}),
          preparedByRole:
            !canEditRequesterPart && existingTowing
              ? existingTowing.preparedByRole
              : matchedRole,
          ...(!canEditRequesterPart && existingTowing
            ? existingTowing.preparedByTitleAmharic
              ? {
                  preparedByTitleAmharic: existingTowing.preparedByTitleAmharic,
                }
              : {}
            : user.titleAmharic
            ? { preparedByTitleAmharic: user.titleAmharic }
            : {}),
          ...(requesterBranchId ? { requestedByBranchId: requesterBranchId } : {}),
          ...(requestedByBranchName ? { requestedByBranchName } : {}),
          ...(requestedByBranchAmharicName
            ? { requestedByBranchAmharicName }
            : {}),
          preparedAt:
            !canEditRequesterPart && existingTowing
              ? existingTowing.preparedAt
              : timestamp,
          ...(nextTowingApprovalStatus
            ? { approvalStatus: nextTowingApprovalStatus }
            : {}),
          ...(!shouldResetToPendingManagerApproval && existingTowing
            ? {
                ...(existingTowing.approvedByUserId
                  ? { approvedByUserId: existingTowing.approvedByUserId }
                  : {}),
                ...(existingTowing.approvedByName
                  ? { approvedByName: existingTowing.approvedByName }
                  : {}),
                ...(existingTowing.approvedByRole
                  ? { approvedByRole: existingTowing.approvedByRole }
                  : {}),
                ...(existingTowing.approvedAt
                  ? { approvedAt: existingTowing.approvedAt }
                  : {}),
                ...(existingTowing.approvalNote
                  ? { approvalNote: existingTowing.approvalNote }
                  : {}),
              }
            : {}),
        };
        const multiCraneSummary =
          allCranePlates.length > 1
            ? `${allCranePlates.length} Cranes (${allCranePlates.join(', ')})`
            : '';
        const dispatchLabel = multiCraneSummary
          ? towingProvider && !allCranePlates.includes(towingProvider)
            ? `${towingProvider} · ${multiCraneSummary}`
            : multiCraneSummary
          : towingProvider || assignedCranePlateNo;
        if (
          canEditRecoveryPart &&
          dispatchLabel &&
          isTowingRequestApproved(claim.towingRequest) &&
          (payload?.syncDispatch === true || !claim.towingProvider)
        ) {
          claim.towingProvider = dispatchLabel;
        }
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        const isTowerAssignmentOnly =
          canEditRecoveryPart && !canEditRequesterPart;
        const craneNotifSegment =
          allCranePlates.length > 1
            ? ` · Cranes (${allCranePlates.length}): ${allCranePlates.join(', ')}`
            : assignedCranePlateNo
            ? ` · Crane ${assignedCranePlateNo}`
            : finalAssignedCranes.length > 1
            ? ` · ${finalAssignedCranes.length} Cranes Assigned`
            : '';
        const craneContactSummaries = finalAssignedCranes
          .filter((c) => c.plateNumber || c.driverName || c.driverPhone)
          .map((c) =>
            [
              c.plateNumber ? `Plate No: ${c.plateNumber}` : null,
              c.driverName ? `Tower Driver: ${c.driverName}` : null,
              c.driverPhone ? `Phone: ${c.driverPhone}` : null,
            ]
              .filter(Boolean)
              .join(', ')
          );
        const fallbackTowerSummary = [
          assignedCranePlateNo ? `Plate No: ${assignedCranePlateNo}` : null,
          driverName ? `Tower Driver: ${driverName}` : null,
          driverPhone ? `Phone: ${driverPhone}` : null,
        ]
          .filter(Boolean)
          .join(', ');
        const towerDetailsForClient =
          craneContactSummaries.length > 0
            ? craneContactSummaries.join(' | ')
            : fallbackTowerSummary;
        if (canEditRequesterPart && (!existingTowing || shouldResetToPendingManagerApproval)) {
          claim.notifications.unshift({
            id: `notif-${Date.now()}-client-towreq`,
            channel: 'In-App',
            eventTitle: 'Towing Requested',
            message: `Towing requested for Claim ${claimFileNo} (plate ${plateNumber})${pickupLocation ? ` at ${pickupLocation}` : ''}.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          });
        }
        if (canEditRecoveryPart && towerDetailsForClient) {
          claim.notifications.unshift({
            id: `notif-${Date.now()}-client-tower`,
            channel: 'In-App',
            eventTitle: 'Tower Assigned',
            message: `Tower assigned for Claim ${claimFileNo} (vehicle plate ${plateNumber}): ${towerDetailsForClient}.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          });
        }
        let simultaneousInvestigator: StoredUser | undefined;
        let simultaneousInvestigatorNote = '';
        if (
          canEditRequesterPart &&
          payload &&
          Object.prototype.hasOwnProperty.call(payload, 'investigatorUserId')
        ) {
          const rawInvId = String(payload.investigatorUserId ?? '').trim();
          if (rawInvId) {
            const foundInv = mcmsStore.users.find(
              (u) => u.id === rawInvId && u.portalType === 'staff' && u.status === 'Active'
            );
            if (!foundInv) {
              return res.status(404).json({
                error:
                  'Selected investigator is not an active internal staff member.',
              });
            }
            if (!(foundInv.roles || []).includes('Investigator')) {
              return res.status(400).json({
                error:
                  'Select an employee who holds the Investigator role for non-drivable investigation assignment.',
              });
            }
            simultaneousInvestigator = foundInv;
            simultaneousInvestigatorNote = String(
              payload.investigatorNote ?? payload.note ?? ''
            )
              .trim()
              .slice(0, 500);
          }
        }
        let invAssignResult:
          | {
              changed: boolean;
              needsBranchApproval: boolean;
              approvalStatus: 'Not Required' | 'Pending Approval' | 'Approved' | 'Declined';
            }
          | undefined;
        if (simultaneousInvestigator) {
          if (claim.towingRequest && !claim.towingRequest.investigatorName) {
            claim.towingRequest.investigatorName = simultaneousInvestigator.fullName;
          }
          if (
            claim.towingRequest &&
            !claim.towingRequest.investigatorDistrictBranch &&
            simultaneousInvestigator.branchId
          ) {
            const invBranch = mcmsStore.branches.find(
              (b) => b.id === simultaneousInvestigator!.branchId
            );
            if (invBranch) {
              claim.towingRequest.investigatorDistrictBranch = invBranch.name;
            }
          }
          invAssignResult = assignInvestigatorToClaimRecord(
            claim,
            simultaneousInvestigator,
            user,
            timestamp,
            simultaneousInvestigatorNote,
            matchedRole,
            'Non-Drivable · Assigned with Towing Request'
          );
        }
        const isHeldForBranchInvApproval =
          claim.assignedInvestigatorApprovalStatus === 'Pending Approval' ||
          claim.assignedInvestigatorApprovalStatus === 'Declined';
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: isTowerAssignmentOnly
            ? 'Towing Dispatch Assigned'
            : shouldResetToPendingManagerApproval
            ? isHeldForBranchInvApproval
              ? 'Towing Request On Hold — Pending Branch Investigator Approval'
              : existingTowing?.approvalStatus === 'Returned'
              ? 'Towing Request Resubmitted — Pending Manager Approval'
              : 'Towing Request Saved — Pending Manager Approval'
            : 'Towing Request Updated',
          message: isTowerAssignmentOnly
            ? `Towing dispatch assigned for file ${claimFileNo} (plate ${plateNumber})${craneNotifSegment}${
                towerDetailsForClient ? ` · ${towerDetailsForClient}` : ''
              }${towingProvider ? ` · ${towingProvider}` : ''} by ${user.fullName} (Tower Supervisor).`
            : shouldResetToPendingManagerApproval
            ? `Towing & Lifting Service Request (${claimFileNo}) saved for plate ${plateNumber}${
                pickupLocation ? ` at ${pickupLocation}` : ''
              }${
                simultaneousInvestigator
                  ? ` · Investigator ${simultaneousInvestigator.fullName}${
                      invAssignResult?.needsBranchApproval
                        ? ` (${claim.assignedInvestigatorBranchName || 'other branch'} — ON HOLD until branch/district manager approves)`
                        : ' (same branch — no extra approval needed)'
                    }`
                  : ''
              } by ${user.fullName} (${matchedRole}). ${
                isHeldForBranchInvApproval
                  ? 'Towing approval is held until the selected branch/district manager approves the investigator request.'
                  : 'Claim Manager notified to review and approve before Tower Supervisor assignment.'
              }`
            : `Towing & Lifting Service Request (${claimFileNo}) updated for plate ${plateNumber}${
                pickupLocation ? ` at ${pickupLocation}` : ''
              }${craneNotifSegment}${
                simultaneousInvestigator
                  ? ` · Investigator ${simultaneousInvestigator.fullName}`
                  : ''
              } by ${user.fullName} (${matchedRole}).`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Staff',
        });
        break;
      }

      case 'approve_towing_request':
      case 'return_towing_request': {
        if (claim.form.drivableStatus === 'drivable') {
          return res.status(400).json({
            error: 'Towing requests are not available for drivable vehicles.',
          });
        }
        if (!canApproveTowingRequestSection(user)) {
          return res.status(403).json({
            error:
              'Only a Claim Manager (or Director / Vice Director) may approve or return a Towing Request.',
          });
        }
        if (!isPolicyVerified) {
          return res.status(400).json({
            error:
              'Claim Verification must be approved (Verified) before a Towing Request can be reviewed.',
          });
        }
        const existingTowing = claim.towingRequest;
        if (!existingTowing) {
          return res.status(400).json({
            error: 'A Towing Request must be saved by a Claim Adjuster first.',
          });
        }
        if (existingTowing.approvalStatus === 'Approved') {
          return res.status(400).json({
            error: 'This Towing Request is already approved.',
          });
        }
        if (existingTowing.approvalStatus === 'Returned') {
          return res.status(400).json({
            error:
              'This Towing Request was returned to the Claim Adjuster and must be revised and saved before review.',
          });
        }
        const decision =
          action === 'return_towing_request' || payload?.decision === 'Returned'
            ? 'Returned'
            : 'Approved';
        if (
          decision === 'Approved' &&
          claim.assignedInvestigatorId &&
          (claim.assignedInvestigatorApprovalStatus === 'Pending Approval' ||
            claim.assignedInvestigatorApprovalStatus === 'Declined')
        ) {
          return res.status(400).json({
            error:
              claim.assignedInvestigatorApprovalStatus === 'Declined'
                ? `Towing Request is on hold because the investigator request for ${claim.assignedInvestigatorName || 'the assigned investigator'} was declined by the branch/district manager. Please change the assigned investigator to proceed.`
                : `Towing Request is on hold until the ${claim.assignedInvestigatorBranchName || 'selected'} branch/district manager approves the investigator request for ${claim.assignedInvestigatorName || 'the assigned investigator'}.`,
          });
        }
        if (
          decision === 'Approved' &&
          existingTowing.preparedByUserId === user.id
        ) {
          return res.status(403).json({
            error:
              'Separation of duties violation: the Claim Adjuster who saved the Towing Request cannot approve their own request.',
          });
        }
        const matchedApproverRole = resolveMatchedRoleLabel(
          user.roles,
          ['Claim Manager', 'Director', 'Vice Director'],
          user.roles[0] || 'Claim Manager'
        );
        const note = String(payload?.note || payload?.reason || '')
          .trim()
          .slice(0, 400);
        if (decision === 'Returned') {
          if (!note) {
            return res.status(400).json({
              error:
                'Please enter a reason when returning a Towing Request to the Claim Adjuster.',
            });
          }
          const nextReturnedTowing = {
            ...existingTowing,
            approvalStatus: 'Returned' as const,
            returnedByUserId: user.id,
            returnedByName: user.fullName,
            returnedByRole: matchedApproverRole,
            returnedAt: timestamp,
            returnReason: note,
          };
          delete nextReturnedTowing.approvedByUserId;
          delete nextReturnedTowing.approvedByName;
          delete nextReturnedTowing.approvedByRole;
          delete nextReturnedTowing.approvedAt;
          delete nextReturnedTowing.approvalNote;
          claim.towingRequest = nextReturnedTowing;
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Towing Request Returned for Correction',
            message: `Towing Request (${existingTowing.claimFileNo}, plate ${existingTowing.plateNumber}) returned to Claim Adjuster by ${user.fullName} (${matchedApproverRole}): ${note}`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }
        const nextApprovedTowing = {
          ...existingTowing,
          approvalStatus: 'Approved' as const,
          approvedByUserId: user.id,
          approvedByName: user.fullName,
          approvedByRole: matchedApproverRole,
          approvedAt: timestamp,
          ...(note ? { approvalNote: note } : {}),
        };
        delete nextApprovedTowing.returnedByUserId;
        delete nextApprovedTowing.returnedByName;
        delete nextApprovedTowing.returnedByRole;
        delete nextApprovedTowing.returnedAt;
        delete nextApprovedTowing.returnReason;
        claim.towingRequest = nextApprovedTowing;
        if (claim.status === 'Open') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-client-towapp`,
            channel: 'In-App',
            eventTitle: 'Towing Request Approved',
            message: `Towing request for Claim ${existingTowing.claimFileNo} (plate ${existingTowing.plateNumber}) has been approved and sent for tower dispatch.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: 'Towing Request Approved — Tower Supervisor Notified',
            message: `Towing Request (${existingTowing.claimFileNo}, plate ${existingTowing.plateNumber}) approved by ${user.fullName} (${matchedApproverRole}). Tower Supervisor notified to assign crane(s) and dispatch towing.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Staff',
          }
        );
        break;
      }

      case 'select_joint_invoice_garage': {
        const allowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Director',
          'Vice Director',
        ];
        if ((!hasRole(...allowedRoles) && !isExecutive) || isAuditorRole(user.roles)) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may record claimant approval and Dealer / Registered Garage selection.',
          });
        }
        const ctx = resolveJointInvoiceTargetContext(
          claim,
          payload?.assessmentRequestId,
          timestamp
        );
        if ('error' in ctx) {
          return res.status(404).json({ error: ctx.error });
        }
        if (
          ctx.partyType !== 'Insured' ||
          ctx.assessmentType !== 'Joint' ||
          ctx.jointAssessmentMode !== 'Invoice Assessment'
        ) {
          return res.status(400).json({
            error:
              'Dealer / Registered Garage selection for Invoice Assessment applies only to Insured claims with Assessment Type set to Joint and option set to Invoice Assessment.',
          });
        }
        if (!ctx.isPrelimApproved) {
          return res.status(400).json({
            error:
              'The Preliminary Assessment Report must be submitted and approved before recording claimant approval and selecting a Dealer or Registered Garage.',
          });
        }
        const existingInv = ctx.getInvoice();
        if (existingInv?.status === 'Approved' && !isExecutive) {
          return res.status(403).json({
            error:
              'After Supervisor invoice approval, changing the selected Dealer or Registered Garage requires Director or Vice Director access.',
          });
        }
        const sourceTypeRaw = String(payload?.sourceType || '').trim();
        const sourceType: JointInvoiceGarageSourceType =
          sourceTypeRaw === 'dealer' ? 'dealer' : 'registered';
        const garageId = String(payload?.garageId || '').trim();
        if (!garageId) {
          return res.status(400).json({
            error:
              sourceType === 'dealer'
                ? 'Select an active Authorized Dealer.'
                : 'Select a garage from the Registered Garage List.',
          });
        }
        const garageRecord = mcmsStore.findGarageById(garageId);
        if (!garageRecord || garageRecord.status !== 'Active') {
          return res.status(404).json({
            error: 'Selected garage or dealer was not found among active registered garages.',
          });
        }
        if (sourceType === 'dealer' && !garageRecord.isDealer) {
          return res.status(400).json({
            error:
              'Selected entry is not flagged as an Authorized Dealer. Switch to Registered Garage List or pick a Dealer.',
          });
        }
        if (payload?.claimantApproved !== true) {
          return res.status(400).json({
            error:
              'Confirm that the claimant has approved the preliminary report and selected this dealer or garage.',
          });
        }
        const approvedDate = String(
          payload?.claimantApprovedDate || new Date().toISOString().slice(0, 10)
        ).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(approvedDate)) {
          return res.status(400).json({
            error: 'Provide a valid Claimant Approval Date (YYYY-MM-DD).',
          });
        }
        const claimantName = String(
          payload?.claimantName ||
            ctx.request?.ownerOrClaimantName ||
            claim.form.insuredName ||
            ''
        )
          .trim()
          .slice(0, 140);
        const approvalNote = String(payload?.claimantApprovalNote || '')
          .trim()
          .slice(0, 400);
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          allowedRoles,
          'Claim Adjuster'
        );
        const selectionRecord: JointInvoiceGarageSelectionRecord = {
          sourceType,
          garageId,
          garageName: garageRecord.garageName || garageRecord.fullName,
          ...(garageRecord.garageLocation || garageRecord.garageAddress
            ? {
                garageLocation:
                  garageRecord.garageLocation || garageRecord.garageAddress,
              }
            : {}),
          ...(garageRecord.phone ? { garagePhone: garageRecord.phone } : {}),
          isDealer: Boolean(garageRecord.isDealer || sourceType === 'dealer'),
          claimantApproved: true,
          claimantApprovedDate: approvedDate,
          claimantName: claimantName || claim.form.insuredName,
          ...(approvalNote ? { claimantApprovalNote: approvalNote } : {}),
          recordedByUserId: user.id,
          recordedByName: user.fullName,
          recordedByRole: matchedRole,
          recordedAt: timestamp,
        };
        ctx.setSelection(selectionRecord);
        if (ctx.isPrimary && !claim.clientFeedbackStatus) {
          claim.clientFeedbackStatus = 'Approved';
          claim.clientApprovalPending = false;
          claim.clientFeedbackNote =
            approvalNote ||
            `Claimant approved and selected ${selectionRecord.garageName} (${sourceType === 'dealer' ? 'Authorized Dealer' : 'Registered Garage'}) for Invoice Assessment.`;
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Claimant Approved Dealer / Garage for Invoice Assessment',
          message: `${ctx.label}: Claimant (${selectionRecord.claimantName}) approved and selected ${selectionRecord.garageName} (${sourceType === 'dealer' ? 'Authorized Dealer' : 'Registered Garage'}) on ${approvedDate}. Recorded by ${user.fullName} — Claim Adjuster may now attach the invoice document.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'submit_joint_invoice': {
        const ctx = resolveJointInvoiceTargetContext(
          claim,
          payload?.assessmentRequestId,
          timestamp
        );
        if ('error' in ctx) {
          return res.status(404).json({ error: ctx.error });
        }
        const isInvoiceMode = ctx.jointAssessmentMode === 'Invoice Assessment';
        const submitAllowedRoles: StaffRole[] = isInvoiceMode
          ? ['Claim Adjuster', 'Director', 'Vice Director']
          : [
              'Claim Adjuster',
              'Claim Manager',
              'Surveyor',
              'Surveyor Supervisor',
              'Surveyor Head',
              'Underwriting Manager',
              'Director',
              'Vice Director',
            ];
        if ((!hasRole(...submitAllowedRoles) && !isExecutive) || isAuditorRole(user.roles)) {
          return res.status(403).json({
            error: isInvoiceMode
              ? 'Only Claim Adjuster (or Director / Vice Director) may attach and submit the Invoice Assessment document.'
              : 'Unauthorized to submit a Joint Assessment invoice.',
          });
        }
        if (ctx.assessmentType !== 'Joint') {
          return res.status(400).json({
            error:
              'Joint Assessment invoice submission applies only to assessments with Assessment Type set to Joint.',
          });
        }
        const selection = ctx.getSelection();
        if (isInvoiceMode) {
          if (ctx.partyType !== 'Insured') {
            return res.status(400).json({
              error:
                'Joint Invoice Assessment workflow applies to Insured vehicle assessment requests.',
            });
          }
          if (!ctx.isPrelimApproved) {
            return res.status(400).json({
              error:
                'The Preliminary Assessment Report must be submitted and approved before attaching the invoice document.',
            });
          }
          if (!selection?.claimantApproved || !selection.garageId) {
            return res.status(400).json({
              error:
                'Record Claimant approval and select an Authorized Dealer or Registered Garage before attaching the invoice document.',
            });
          }
        } else if (
          (!claim.surveyorReportSummary &&
            !isPreliminaryReportApproved(claim.preliminaryReport)) ||
          claim.clientFeedbackStatus !== 'Approved'
        ) {
          return res.status(400).json({
            error:
              'Approved Preliminary Assessment Report and policyholder approval must be completed before submitting a Joint Assessment invoice.',
          });
        }
        const existingInvoice = ctx.getInvoice();
        if (existingInvoice?.status === 'Approved' && !isExecutive) {
          return res.status(403).json({
            error:
              'After Joint Assessment invoice approval, edits can only be done by Director or Vice Director.',
          });
        }

        const invoiceNumber = String(payload?.invoiceNumber || '')
          .trim()
          .slice(0, 80);
        const invoiceDate = String(
          payload?.invoiceDate || new Date().toISOString().slice(0, 10)
        ).trim();
        const vendorOrDealerName = isInvoiceMode && selection
          ? selection.garageName
          : String(payload?.vendorOrDealerName || ctx.jointDealerName || '')
              .trim()
              .slice(0, 160);
        const partsCostETB = Number(payload?.partsCostETB ?? 0);
        const laborCostETB = Number(payload?.laborCostETB ?? 0);
        const rawTotal = payload?.totalAmountETB;
        const totalAmountETB =
          rawTotal !== undefined && rawTotal !== null && String(rawTotal).trim() !== ''
            ? Number(rawTotal)
            : partsCostETB + laborCostETB;
        const rawDays = payload?.completionDays;
        const completionDays =
          rawDays !== undefined && rawDays !== null && String(rawDays).trim() !== ''
            ? Math.round(Number(rawDays))
            : 10;
        const notes = String(payload?.notes || '').trim().slice(0, 600);

        if (!invoiceNumber) {
          return res.status(400).json({ error: 'Invoice No. is required.' });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) {
          return res.status(400).json({
            error: 'Valid Invoice Date (YYYY-MM-DD) is required.',
          });
        }
        if (!vendorOrDealerName) {
          return res.status(400).json({
            error: 'Dealer / Workshop / Vendor name is required.',
          });
        }
        if (
          !Number.isFinite(partsCostETB) ||
          !Number.isFinite(laborCostETB) ||
          !Number.isFinite(totalAmountETB) ||
          partsCostETB < 0 ||
          laborCostETB < 0 ||
          totalAmountETB <= 0
        ) {
          return res.status(400).json({
            error:
              'Parts cost (>= 0), labor cost (>= 0), and total invoice amount (> 0 ETB) must be valid numbers.',
          });
        }
        if (
          completionDays !== undefined &&
          (!Number.isFinite(completionDays) || completionDays <= 0 || completionDays > 3650)
        ) {
          return res.status(400).json({
            error: 'Completion days must be between 1 and 3650.',
          });
        }

        const parsedFile = sanitizeJointInvoiceFile(payload?.invoiceFile);
        if (!parsedFile.ok) {
          return res.status(400).json({ error: parsedFile.error });
        }
        const effectiveFile = parsedFile.file || existingInvoice?.invoiceFile;
        if (isInvoiceMode && !effectiveFile) {
          return res.status(400).json({
            error:
              'Please attach the invoice document (PDF, PNG, JPG, or WEBP, max 5 MB) before submitting for Surveyor review.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          submitAllowedRoles,
          user.roles[0] || 'Staff'
        );

        const nextInvoice: JointAssessmentInvoiceRecord = {
          id: existingInvoice?.id || `JINV-${Date.now().toString().slice(-6)}`,
          claimRef: claim.referenceNumber,
          ...(ctx.requestId ? { assessmentRequestId: ctx.requestId } : {}),
          invoiceNumber,
          invoiceDate,
          vendorOrDealerName,
          ...(selection?.garageId
            ? { garageId: selection.garageId }
            : ctx.jointDealerId
            ? { garageId: ctx.jointDealerId }
            : {}),
          ...(selection ? { garageSourceType: selection.sourceType, isDealer: selection.isDealer } : {}),
          partsCostETB,
          laborCostETB,
          totalAmountETB,
          ...(completionDays ? { completionDays } : {}),
          ...(notes ? { notes } : {}),
          ...(effectiveFile ? { invoiceFile: effectiveFile } : {}),
          status: 'Submitted',
          submittedByUserId: user.id,
          submittedByName: user.fullName,
          submittedByRole: matchedRole,
          submittedAt: timestamp,
        };
        ctx.setInvoice(nextInvoice);
        if (claim.status !== 'Released' && claim.status !== 'Closed') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Joint Assessment Invoice Attached & Submitted',
          message: `${ctx.label}: Invoice ${invoiceNumber} (${totalAmountETB.toLocaleString()} ETB from ${vendorOrDealerName}) attached by ${user.fullName} (${matchedRole}). Technical Surveyor notified to accept or reject.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'verify_joint_invoice': {
        const surveyorVerifyRoles: StaffRole[] = [
          'Surveyor',
          'Surveyor Supervisor',
          'Surveyor Head',
          'Director',
          'Vice Director',
        ];
        if (
          (!hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head') && !isExecutive) ||
          isAuditorRole(user.roles)
        ) {
          return res.status(403).json({
            error:
              'Only Technical Surveyor (Surveyor, Surveyor Supervisor, or Surveyor Head) may accept or reject a Joint Assessment invoice.',
          });
        }
        const ctx = resolveJointInvoiceTargetContext(
          claim,
          payload?.assessmentRequestId,
          timestamp
        );
        if ('error' in ctx) {
          return res.status(404).json({ error: ctx.error });
        }
        if (ctx.assessmentType !== 'Joint') {
          return res.status(400).json({
            error:
              'Joint Assessment invoice review applies only to Joint Assessment requests.',
          });
        }
        const targetInvoice = ctx.getInvoice();
        if (!targetInvoice) {
          return res.status(400).json({
            error: 'No Joint Assessment invoice has been attached on this assessment request yet.',
          });
        }
        if (targetInvoice.status === 'Approved' && !isExecutive) {
          return res.status(400).json({
            error: 'Approved Joint Assessment invoice cannot be re-reviewed.',
          });
        }
        const rawDecision = String(payload?.decision || '').trim();
        const decision =
          rawDecision === 'Returned' || rawDecision === 'Rejected'
            ? 'Returned'
            : 'Verified';
        if (
          decision === 'Verified' &&
          targetInvoice.submittedByUserId === user.id &&
          !isExecutive
        ) {
          return res.status(403).json({
            error:
              'Separation of duties: the staff member who attached the invoice cannot perform the Surveyor acceptance.',
          });
        }
        const note = String(
          payload?.note || payload?.surveyorVerificationNote || ''
        )
          .trim()
          .slice(0, 600);
        if (decision === 'Returned' && !note) {
          return res.status(400).json({
            error:
              'Provide a reason explaining why the Joint Assessment invoice is rejected / returned.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          surveyorVerifyRoles,
          user.roles[0] || 'Surveyor'
        );
        const isInvoiceMode = ctx.jointAssessmentMode === 'Invoice Assessment';

        targetInvoice.surveyorVerifiedByUserId = user.id;
        targetInvoice.surveyorVerifiedByName = user.fullName;
        targetInvoice.surveyorVerifiedByRole = matchedRole;
        targetInvoice.surveyorVerifiedAt = timestamp;
        targetInvoice.surveyorVerificationNote =
          note ||
          (decision === 'Verified'
            ? 'Invoice document, prices, and scope reviewed and accepted against the approved assessment.'
            : 'Rejected by Surveyor for invoice correction.');

        if (decision === 'Returned') {
          targetInvoice.status = 'Returned';
          targetInvoice.rejectedReason = targetInvoice.surveyorVerificationNote;
          delete targetInvoice.approvedByUserId;
          delete targetInvoice.approvedByName;
          delete targetInvoice.approvedByRole;
          delete targetInvoice.approvedAt;
          delete targetInvoice.approvalNote;
          ctx.setInvoice(targetInvoice);
          if (claim.status !== 'Released' && claim.status !== 'Closed') {
            claim.status = 'In Progress';
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: isInvoiceMode
              ? 'Invoice Rejected by Surveyor'
              : 'Joint Assessment Invoice Returned by Surveyor',
            message: `${ctx.label}: Surveyor ${user.fullName} rejected Invoice ${targetInvoice.invoiceNumber}: ${targetInvoice.surveyorVerificationNote}. Claim Adjuster may revise and re-attach.`,
            timestamp,
            status: 'Delivered',
          });
        } else {
          targetInvoice.status = 'Surveyor Verified';
          delete targetInvoice.rejectedReason;
          ctx.setInvoice(targetInvoice);
          if (claim.status !== 'Released' && claim.status !== 'Closed') {
            claim.status = 'Pending Approval';
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: isInvoiceMode
              ? 'Invoice Accepted by Surveyor — Awaiting Supervisor Approval'
              : 'Joint Assessment Invoice Verified — Approval Requested',
            message: `${ctx.label}: Surveyor ${user.fullName} accepted Invoice ${targetInvoice.invoiceNumber} (${targetInvoice.totalAmountETB.toLocaleString()} ETB). ${isInvoiceMode ? 'Supervisor' : 'Claim Manager'} notified to approve or reject.`,
            timestamp,
            status: 'Delivered',
          });
        }
        break;
      }

      case 'approve_joint_invoice': {
        const ctx = resolveJointInvoiceTargetContext(
          claim,
          payload?.assessmentRequestId,
          timestamp
        );
        if ('error' in ctx) {
          return res.status(404).json({ error: ctx.error });
        }
        const isInvoiceMode = ctx.jointAssessmentMode === 'Invoice Assessment';
        const approverRoles: StaffRole[] = [
          'Branch Supervisor',
          'Surveyor Supervisor',
          'Surveyor Head',
          'Claim Manager',
          'Director',
          'Vice Director',
        ];
        if ((!hasRole(...approverRoles) && !isExecutive) || isAuditorRole(user.roles)) {
          return res.status(403).json({
            error:
              'Only Branch Supervisor, Surveyor Supervisor, Surveyor Head, Claim Manager, Director, or Vice Director may approve or reject this Joint Assessment invoice.',
          });
        }
        if (ctx.assessmentType !== 'Joint') {
          return res.status(400).json({
            error:
              'Joint Assessment invoice approval applies only to Joint Assessment requests.',
          });
        }
        const targetInvoice = ctx.getInvoice();
        if (!targetInvoice) {
          return res.status(400).json({
            error: 'No Joint Assessment invoice has been attached on this assessment request.',
          });
        }
        const decision = payload?.decision === 'Rejected' ? 'Rejected' : 'Approved';
        if (
          decision === 'Approved' &&
          targetInvoice.status !== 'Surveyor Verified'
        ) {
          return res.status(400).json({
            error:
              'Surveyor must accept the attached invoice before Supervisor approval.',
          });
        }
        if (
          decision === 'Rejected' &&
          targetInvoice.status !== 'Surveyor Verified' &&
          targetInvoice.status !== 'Submitted'
        ) {
          return res.status(400).json({
            error: 'Only a submitted or Surveyor-accepted invoice can be rejected.',
          });
        }
        if (
          targetInvoice.submittedByUserId === user.id ||
          targetInvoice.surveyorVerifiedByUserId === user.id
        ) {
          return res.status(403).json({
            error:
              'Separation of duties violation: the invoice submitter or accepting Surveyor cannot approve or reject the same invoice (Section 3.4).',
          });
        }

        const note = String(payload?.note || '').trim().slice(0, 600);
        if (decision === 'Rejected' && isInvoiceMode && !note) {
          return res.status(400).json({
            error: 'Please enter a reason when rejecting the invoice.',
          });
        }
        const matchedRole = resolveMatchedRoleLabel(
          user.roles,
          approverRoles,
          isInvoiceMode ? 'Surveyor Supervisor' : 'Claim Manager'
        );

        targetInvoice.approvedByUserId = user.id;
        targetInvoice.approvedByName = user.fullName;
        targetInvoice.approvedByRole = matchedRole;
        targetInvoice.approvedAt = timestamp;

        if (decision === 'Rejected') {
          targetInvoice.status = 'Rejected';
          targetInvoice.rejectedReason =
            note || `Rejected by ${matchedRole} for invoice revision.`;
          ctx.setInvoice(targetInvoice);
          if (claim.status !== 'Released' && claim.status !== 'Closed') {
            claim.status = 'In Progress';
          }
          claim.notifications.unshift({
            id: `notif-${Date.now()}`,
            channel: 'In-App',
            eventTitle: isInvoiceMode
              ? 'Invoice Rejected by Supervisor'
              : 'Joint Assessment Invoice Rejected',
            message: `${ctx.label}: ${user.fullName} (${matchedRole}) rejected Invoice ${targetInvoice.invoiceNumber}: ${targetInvoice.rejectedReason}. Claim Adjuster may revise and re-attach.`,
            timestamp,
            status: 'Delivered',
          });
          break;
        }

        targetInvoice.status = 'Approved';
        if (note) {
          targetInvoice.approvalNote = note;
        }
        delete targetInvoice.rejectedReason;
        ctx.setInvoice(targetInvoice);

        // For Joint Assessment (including Dealer Joint Assessment & Invoice Assessment):
        // After Surveyor verifies and Branch Supervisor approves the invoice,
        // Claim Adjuster prepares the Work Order and Claim Manager approves it to the Dealer / Garage.
        if (claim.status !== 'Released' && claim.status !== 'Closed') {
          claim.status = 'In Progress';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Joint Assessment Invoice Approved — Prepare Work Order',
          message: `${ctx.label}: ${user.fullName} (${matchedRole}) approved Invoice ${targetInvoice.invoiceNumber} (${targetInvoice.totalAmountETB.toLocaleString()} ETB · ${targetInvoice.vendorOrDealerName}). Claim Adjuster may now prepare the Work Order for Claim Manager approval.`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'Prepare Work Order',
          recipientRole: 'Claim Adjuster',
          recipientRoles: ['Claim Adjuster', 'Staff'],
        });
        break;
      }

      case 'tp_set_bidder_quota': {
        if (!hasRole('Claim Adjuster') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster (or Director / Vice Director) may set the third-party bidder split ratio.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq)) {
          return res.status(404).json({
            error: 'Third-Party Vehicle assessment request was not found on this claim.',
          });
        }
        if (resolveRequesterLabel(tpReq) !== 'Owner') {
          return res.status(400).json({
            error:
              'Bidder selection split only applies when the Third-Party Vehicle requester is the Owner.',
          });
        }
        if (tpReq.status !== 'Approved' && !isExecutive) {
          return res.status(400).json({
            error: 'Assessment Request must be approved by Claim Manager first.',
          });
        }
        if (tpReq.preliminaryReportStatus !== 'Approved' && !isExecutive) {
          return res.status(400).json({
            error:
              'Branch Survey Supervisor must approve the Surveyor Preliminary Report before bidder split selection.',
          });
        }
        if (tpReq.thirdPartyPayment?.status === 'Paid' && !isExecutive) {
          return res.status(400).json({
            error: 'Direct payment has already been completed for this third-party vehicle.',
          });
        }
        const splitRaw = String(payload?.splitRatio || '').trim();
        if (splitRaw !== '2_3' && splitRaw !== '3_2') {
          return res.status(400).json({
            error:
              'Select either 2 Insurance / 3 Client ("2_3") or 3 Insurance / 2 Client ("3_2").',
          });
        }
        const splitRatio = splitRaw as ThirdPartyBidderSplitRatio;
        const insuranceBidderCount: 2 | 3 = splitRatio === '2_3' ? 2 : 3;
        const clientBidderCount: 2 | 3 = splitRatio === '2_3' ? 3 : 2;
        const prev = tpReq.thirdPartyOwnerBidding;
        let nextInsuranceBidders = prev?.insuranceBidders || [];
        let nextInsuranceStatus = prev?.insuranceBiddersStatus || 'Not Started';

        if (Array.isArray(payload?.insuranceBidders) && payload.insuranceBidders.length > 0) {
          const rawBidders = payload.insuranceBidders as Array<Record<string, unknown>>;
          if (rawBidders.length !== insuranceBidderCount) {
            return res.status(400).json({
              error: `Select exactly ${insuranceBidderCount} Insurance-side bidder(s) for the ${insuranceBidderCount} Insurance / ${clientBidderCount} Client split.`,
            });
          }
          const seenNames = new Set<string>();
          const sanitizedIns: ThirdPartyOwnerInsuranceBidderRecord[] = [];
          for (let i = 0; i < rawBidders.length; i += 1) {
            const b = rawBidders[i] || {};
            const bidderName = String(b.bidderName || '').trim().slice(0, 140);
            if (!bidderName) {
              return res.status(400).json({
                error: `Insurance-side bidder #${i + 1} requires a garage / bidder name.`,
              });
            }
            const key = bidderName.toLowerCase();
            if (seenNames.has(key)) {
              return res.status(400).json({
                error: `Duplicate Insurance-side bidder "${bidderName}" is not allowed.`,
              });
            }
            seenNames.add(key);
            const garageId = String(b.garageId || '').trim().slice(0, 80);
            const phone = String(b.phone || '').trim().slice(0, 60);
            const location = String(b.location || '').trim().slice(0, 120);
            const notes = String(b.notes || '').trim().slice(0, 300);
            sanitizedIns.push({
              id: String(b.id || `tp-ins-${Date.now()}-${i}`).trim().slice(0, 80),
              ...(garageId ? { garageId } : {}),
              bidderName,
              ...(phone ? { phone } : {}),
              ...(location ? { location } : {}),
              ...(notes ? { notes } : {}),
            });
          }
          nextInsuranceBidders = sanitizedIns;
          nextInsuranceStatus = 'Pending Manager Approval';
        } else if (nextInsuranceBidders.length !== insuranceBidderCount) {
          nextInsuranceBidders = nextInsuranceBidders.slice(0, insuranceBidderCount);
          if (nextInsuranceBidders.length !== insuranceBidderCount) {
            nextInsuranceStatus = 'Not Started';
          }
        }

        tpReq.thirdPartyOwnerBidding = {
          ...(prev || { clientBidders: [] }),
          splitRatio,
          insuranceBidderCount,
          clientBidderCount,
          quotaStatus: 'Pending Manager Approval',
          quotaSetByUserId: user.id,
          quotaSetByName: user.fullName,
          quotaSetAt: timestamp,
          quotaRejectionNote: undefined,
          insuranceBiddersStatus: nextInsuranceStatus,
          insuranceBidders: nextInsuranceBidders,
          ...(nextInsuranceStatus === 'Pending Manager Approval'
            ? {
                insuranceBiddersPreparedByUserId: user.id,
                insuranceBiddersPreparedByName: user.fullName,
                insuranceBiddersPreparedAt: timestamp,
              }
            : {}),
          clientBidders: (prev?.clientBidders || []).slice(0, clientBidderCount),
        };
        delete tpReq.thirdPartyOwnerBidding.quotaRejectionNote;

        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Third-Party Bidder Split (${insuranceBidderCount} Insurance / ${clientBidderCount} Client) Submitted`,
          message: `Claim Adjuster ${user.fullName} set bidder split (${insuranceBidderCount} Insurance / ${clientBidderCount} Client) for ${tpReq.damagedItemLabel}${tpReq.plateNumber ? ` [${tpReq.plateNumber}]` : ''}. Awaiting Claim Manager approval.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'tp_approve_bidder_quota': {
        if (!hasRole('Claim Manager') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Claim Manager (or Director / Vice Director) may approve or return the third-party bidder split.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq) || !tpReq.thirdPartyOwnerBidding) {
          return res.status(404).json({
            error: 'Third-Party Vehicle bidder split record was not found.',
          });
        }
        const bidding = tpReq.thirdPartyOwnerBidding;
        if (!bidding.splitRatio || bidding.quotaStatus !== 'Pending Manager Approval') {
          return res.status(400).json({
            error: 'Bidder split is not pending Claim Manager approval.',
          });
        }
        const decision = payload?.decision === 'Returned' ? 'Returned' : 'Approved';
        if (decision === 'Approved' && bidding.quotaSetByUserId === user.id && !isExecutive) {
          return res.status(403).json({
            error:
              'Separation of duties violation: the Claim Adjuster who set the bidder split cannot approve it.',
          });
        }
        const note = String(payload?.note || '').trim().slice(0, 400);
        if (decision === 'Returned' && !note) {
          return res.status(400).json({
            error: 'Enter a reason when returning the bidder split.',
          });
        }
        if (decision === 'Returned') {
          bidding.quotaStatus = 'Returned';
          bidding.quotaRejectionNote = note;
        } else {
          bidding.quotaStatus = 'Approved';
          bidding.quotaApprovedByUserId = user.id;
          bidding.quotaApprovedByName = user.fullName;
          bidding.quotaApprovedByRole = resolveMatchedRoleLabel(
            user.roles,
            ['Claim Manager', 'Director', 'Vice Director'],
            'Claim Manager'
          );
          bidding.quotaApprovedAt = timestamp;
          delete bidding.quotaRejectionNote;
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Third-Party Bidder Split ${decision}`,
          message: `Bidder split (${bidding.insuranceBidderCount} Insurance / ${bidding.clientBidderCount} Client) for ${tpReq.damagedItemLabel} ${decision.toLowerCase()} by ${user.fullName}${note ? `: ${note}` : '.'}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'tp_prepare_insurance_bidders': {
        if (!hasRole('Claim Adjuster', 'Claim Manager') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may prepare or update Insurance-side bidders.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq)) {
          return res.status(404).json({
            error: 'Third-Party Vehicle assessment request was not found.',
          });
        }
        const bidding = tpReq.thirdPartyOwnerBidding;
        if (!bidding || !bidding.insuranceBidderCount) {
          return res.status(400).json({
            error: 'Set the 2/3 or 3/2 bidder split quota before preparing Insurance-side bidders.',
          });
        }
        if (bidding.bidAnalysis?.status === 'Completed' && !isExecutive) {
          return res.status(400).json({
            error: 'Insurance-side bidders cannot be changed after Bid Analysis is completed.',
          });
        }
        const rawBidders = Array.isArray(payload?.bidders)
          ? (payload.bidders as Array<Record<string, unknown>>)
          : [];
        if (rawBidders.length !== bidding.insuranceBidderCount) {
          return res.status(400).json({
            error: `Exactly ${bidding.insuranceBidderCount} Insurance-side bidder(s) are required under the ${bidding.insuranceBidderCount} Insurance / ${bidding.clientBidderCount} Client split.`,
          });
        }
        const seenNames = new Set<string>();
        const existingMap = new Map(bidding.insuranceBidders.map((b) => [b.id, b]));
        const nextBidders: ThirdPartyOwnerInsuranceBidderRecord[] = [];
        for (let i = 0; i < rawBidders.length; i += 1) {
          const b = rawBidders[i] || {};
          const bidderName = String(b.bidderName || '').trim().slice(0, 140);
          if (!bidderName) {
            return res.status(400).json({
              error: `Insurance-side bidder #${i + 1} requires a garage / bidder name.`,
            });
          }
          const key = bidderName.toLowerCase();
          if (seenNames.has(key)) {
            return res.status(400).json({
              error: `Duplicate Insurance-side bidder "${bidderName}" is not allowed.`,
            });
          }
          seenNames.add(key);
          const id = String(b.id || `tp-ins-${Date.now()}-${i}`).trim().slice(0, 80);
          const prevEntry = existingMap.get(id);
          const garageId = String(b.garageId || '').trim().slice(0, 80);
          const phone = String(b.phone || '').trim().slice(0, 60);
          const location = String(b.location || '').trim().slice(0, 120);
          const notes = String(b.notes || '').trim().slice(0, 300);
          nextBidders.push({
            ...(prevEntry || {}),
            id,
            ...(garageId ? { garageId } : { garageId: undefined }),
            bidderName,
            ...(phone ? { phone } : {}),
            ...(location ? { location } : {}),
            ...(notes ? { notes } : {}),
          });
          if (!garageId) delete nextBidders[nextBidders.length - 1].garageId;
        }
        const note = String(payload?.note || '').trim().slice(0, 400);
        const canManagerUpdateAndApprove =
          (hasRole('Claim Manager') || isExecutive) &&
          Boolean(payload?.approveImmediately);
        bidding.insuranceBidders = nextBidders;
        if (!bidding.insuranceBiddersPreparedByUserId) {
          bidding.insuranceBiddersPreparedByUserId = user.id;
          bidding.insuranceBiddersPreparedByName = user.fullName;
          bidding.insuranceBiddersPreparedAt = timestamp;
        } else {
          bidding.insuranceBiddersUpdatedByUserId = user.id;
          bidding.insuranceBiddersUpdatedByName = user.fullName;
          bidding.insuranceBiddersUpdatedAt = timestamp;
        }
        if (note) bidding.insuranceBiddersNote = note;
        if (canManagerUpdateAndApprove && (bidding.insuranceBiddersPreparedByUserId !== user.id || isExecutive)) {
          bidding.insuranceBiddersStatus = 'Approved';
          bidding.insuranceBiddersApprovedByUserId = user.id;
          bidding.insuranceBiddersApprovedByName = user.fullName;
          bidding.insuranceBiddersApprovedByRole = resolveMatchedRoleLabel(
            user.roles,
            ['Claim Manager', 'Director', 'Vice Director'],
            'Claim Manager'
          );
          bidding.insuranceBiddersApprovedAt = timestamp;
        } else {
          bidding.insuranceBiddersStatus = 'Pending Manager Approval';
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle:
            bidding.insuranceBiddersStatus === 'Approved'
              ? `Insurance-Side Bidders Approved (${nextBidders.length})`
              : `Insurance-Side Bidders Prepared (${nextBidders.length})`,
          message: `${user.fullName} saved ${nextBidders.length} Insurance-side bidder(s) for ${tpReq.damagedItemLabel} (${bidding.insuranceBiddersStatus}).`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'tp_approve_insurance_bidders': {
        if (!hasRole('Claim Manager') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Claim Manager, Director, or Vice Director may update and/or approve Insurance-side bidders.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        const bidding = tpReq?.thirdPartyOwnerBidding;
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq) || !bidding) {
          return res.status(404).json({
            error: 'Third-Party Vehicle bidding record was not found.',
          });
        }
        if (bidding.quotaStatus !== 'Approved' && !isExecutive) {
          return res.status(400).json({
            error: 'Approve the 2/3 or 3/2 bidder split quota before approving Insurance-side bidders.',
          });
        }
        if (Array.isArray(payload?.bidders) && payload.bidders.length > 0) {
          const rawBidders = payload.bidders as Array<Record<string, unknown>>;
          if (rawBidders.length !== bidding.insuranceBidderCount) {
            return res.status(400).json({
              error: `Exactly ${bidding.insuranceBidderCount} Insurance-side bidder(s) are required.`,
            });
          }
          const existingMap = new Map(bidding.insuranceBidders.map((b) => [b.id, b]));
          bidding.insuranceBidders = rawBidders.map((b, idx) => {
            const id = String(b.id || `tp-ins-${Date.now()}-${idx}`).trim().slice(0, 80);
            const prevEntry = existingMap.get(id);
            const bidderName = String(b.bidderName || '').trim().slice(0, 140);
            const garageId = String(b.garageId || '').trim().slice(0, 80);
            const phone = String(b.phone || '').trim().slice(0, 60);
            const location = String(b.location || '').trim().slice(0, 120);
            const notes = String(b.notes || '').trim().slice(0, 300);
            return {
              ...(prevEntry || {}),
              id,
              ...(garageId ? { garageId } : {}),
              bidderName,
              ...(phone ? { phone } : {}),
              ...(location ? { location } : {}),
              ...(notes ? { notes } : {}),
            };
          });
          if (bidding.insuranceBidders.some((b) => !b.bidderName)) {
            return res.status(400).json({
              error: 'Every Insurance-side bidder row must have a garage / bidder name.',
            });
          }
          bidding.insuranceBiddersUpdatedByUserId = user.id;
          bidding.insuranceBiddersUpdatedByName = user.fullName;
          bidding.insuranceBiddersUpdatedAt = timestamp;
        }
        const decision = payload?.decision === 'Returned' ? 'Returned' : 'Approved';
        const note = String(payload?.note || '').trim().slice(0, 400);
        if (decision === 'Returned') {
          if (!note) {
            return res.status(400).json({
              error: 'Enter a reason when returning Insurance-side bidders.',
            });
          }
          bidding.insuranceBiddersStatus = 'Returned';
          bidding.insuranceBiddersNote = note;
        } else {
          if (
            !bidding.insuranceBidderCount ||
            bidding.insuranceBidders.length !== bidding.insuranceBidderCount
          ) {
            return res.status(400).json({
              error: `Prepare all ${bidding.insuranceBidderCount || 2} Insurance-side bidder(s) before approving.`,
            });
          }
          if (
            bidding.insuranceBiddersPreparedByUserId === user.id &&
            !bidding.insuranceBiddersUpdatedByUserId &&
            !isExecutive
          ) {
            return res.status(403).json({
              error:
                'Separation of duties violation: preparer cannot approve their own Insurance-side bidder list without Director / Vice Director review.',
            });
          }
          bidding.insuranceBiddersStatus = 'Approved';
          bidding.insuranceBiddersApprovedByUserId = user.id;
          bidding.insuranceBiddersApprovedByName = user.fullName;
          bidding.insuranceBiddersApprovedByRole = resolveMatchedRoleLabel(
            user.roles,
            ['Claim Manager', 'Director', 'Vice Director'],
            'Claim Manager'
          );
          bidding.insuranceBiddersApprovedAt = timestamp;
          if (note) bidding.insuranceBiddersNote = note;
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Insurance-Side Bidders ${decision}`,
          message: `Insurance-side bidders for ${tpReq.damagedItemLabel} ${decision.toLowerCase()} by ${user.fullName}${decision === 'Approved' ? '. Secretary may now record sealed Client-side bidders and quotes.' : note ? `: ${note}` : '.'}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'tp_record_sealed_bidders': {
        const canSecretaryRecord =
          mcmsStore.canAcceptSealedBids(user) || hasRole('Secretary') || isExecutive;
        if (!canSecretaryRecord) {
          return res.status(403).json({
            error:
              'Only Secretary (or an authorized sealed-bid recipient / Director / Vice Director) may record sealed Client-side bidders and sealed bid amounts.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        const bidding = tpReq?.thirdPartyOwnerBidding;
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq) || !bidding) {
          return res.status(404).json({
            error: 'Third-Party Vehicle bidding record was not found.',
          });
        }
        if (bidding.quotaStatus !== 'Approved' || bidding.insuranceBiddersStatus !== 'Approved') {
          return res.status(400).json({
            error:
              'Both the bidder split quota and Insurance-side bidders must be approved before recording sealed bids.',
          });
        }
        if (bidding.bidAnalysis?.status === 'Completed' && !isExecutive) {
          return res.status(400).json({
            error: 'Sealed bids cannot be altered after Bid Analysis is completed.',
          });
        }

        if (Array.isArray(payload?.insuranceQuotes)) {
          const quotesMap = new Map(
            (payload.insuranceQuotes as Array<Record<string, unknown>>).map((q) => [
              String(q.id || '').trim(),
              q,
            ])
          );
          for (let i = 0; i < bidding.insuranceBidders.length; i += 1) {
            const ins = bidding.insuranceBidders[i];
            const q = quotesMap.get(ins.id);
            if (!q) continue;
            const envRef = String(q.sealedEnvelopeRef || '').trim().slice(0, 80);
            const parts =
              q.partsCostETB !== undefined && String(q.partsCostETB).trim() !== ''
                ? Number(q.partsCostETB)
                : undefined;
            const labor =
              q.laborCostETB !== undefined && String(q.laborCostETB).trim() !== ''
                ? Number(q.laborCostETB)
                : undefined;
            const totalRaw =
              q.totalAmountETB !== undefined && String(q.totalAmountETB).trim() !== ''
                ? Number(q.totalAmountETB)
                : parts !== undefined || labor !== undefined
                ? (parts || 0) + (labor || 0)
                : undefined;
            const daysRaw =
              q.completionDays !== undefined && String(q.completionDays).trim() !== ''
                ? Number(q.completionDays)
                : undefined;
            if (
              totalRaw !== undefined &&
              (!Number.isFinite(totalRaw) || totalRaw < 0)
            ) {
              return res.status(400).json({
                error: `Invalid sealed bid amount for Insurance-side bidder "${ins.bidderName}".`,
              });
            }
            if (envRef) ins.sealedEnvelopeRef = envRef;
            if (parts !== undefined && Number.isFinite(parts) && parts >= 0) {
              ins.partsCostETB = parts;
            }
            if (labor !== undefined && Number.isFinite(labor) && labor >= 0) {
              ins.laborCostETB = labor;
            }
            if (totalRaw !== undefined) {
              ins.totalAmountETB = totalRaw;
              ins.receivedBySecretary = true;
              ins.receivedByName = user.fullName;
              ins.receivedAt = timestamp;
            }
            if (daysRaw !== undefined && Number.isFinite(daysRaw) && daysRaw > 0) {
              ins.completionDays = Math.round(daysRaw);
            }
            const qNotes = String(q.notes || '').trim().slice(0, 300);
            if (qNotes) ins.notes = qNotes;
          }
        }

        if (Array.isArray(payload?.clientBidders)) {
          const rawClient = payload.clientBidders as Array<Record<string, unknown>>;
          const maxClient = bidding.clientBidderCount || 3;
          if (rawClient.length > maxClient) {
            return res.status(400).json({
              error: `Client-side bidders cannot exceed ${maxClient} under the approved ${bidding.insuranceBidderCount} Insurance / ${maxClient} Client split.`,
            });
          }
          const sanitizedClient: ThirdPartyOwnerClientBidderRecord[] = [];
          const seenClient = new Set<string>();
          for (let i = 0; i < rawClient.length; i += 1) {
            const c = rawClient[i] || {};
            const bidderName = String(c.bidderName || '').trim().slice(0, 140);
            if (!bidderName) {
              return res.status(400).json({
                error: `Client-side bidder #${i + 1} requires a bidder / garage name.`,
              });
            }
            const key = bidderName.toLowerCase();
            if (seenClient.has(key)) {
              return res.status(400).json({
                error: `Duplicate Client-side bidder "${bidderName}" is not allowed.`,
              });
            }
            seenClient.add(key);
            const parts =
              c.partsCostETB !== undefined && String(c.partsCostETB).trim() !== ''
                ? Number(c.partsCostETB)
                : undefined;
            const labor =
              c.laborCostETB !== undefined && String(c.laborCostETB).trim() !== ''
                ? Number(c.laborCostETB)
                : undefined;
            const total =
              c.totalAmountETB !== undefined && String(c.totalAmountETB).trim() !== ''
                ? Number(c.totalAmountETB)
                : parts !== undefined || labor !== undefined
                ? (parts || 0) + (labor || 0)
                : undefined;
            if (total !== undefined && (!Number.isFinite(total) || total < 0)) {
              return res.status(400).json({
                error: `Invalid sealed bid amount for Client-side bidder "${bidderName}".`,
              });
            }
            const contactPhone = String(c.contactPhone || '').trim().slice(0, 60);
            const location = String(c.location || '').trim().slice(0, 120);
            const sealedEnvelopeRef = String(c.sealedEnvelopeRef || '').trim().slice(0, 80);
            const completionDays =
              c.completionDays !== undefined && String(c.completionDays).trim() !== ''
                ? Number(c.completionDays)
                : undefined;
            const notes = String(c.notes || '').trim().slice(0, 300);
            sanitizedClient.push({
              id: String(c.id || `tp-cli-${Date.now()}-${i}`).trim().slice(0, 80),
              bidderName,
              ...(contactPhone ? { contactPhone } : {}),
              ...(location ? { location } : {}),
              ...(sealedEnvelopeRef ? { sealedEnvelopeRef } : {}),
              ...(parts !== undefined && Number.isFinite(parts) && parts >= 0 ? { partsCostETB: parts } : {}),
              ...(labor !== undefined && Number.isFinite(labor) && labor >= 0 ? { laborCostETB: labor } : {}),
              ...(total !== undefined ? { totalAmountETB: total } : {}),
              ...(completionDays !== undefined && Number.isFinite(completionDays) && completionDays > 0
                ? { completionDays: Math.round(completionDays) }
                : {}),
              recordedByUserId: user.id,
              recordedByName: user.fullName,
              recordedAt: timestamp,
              ...(notes ? { notes } : {}),
            });
          }
          bidding.clientBidders = sanitizedClient;
          bidding.sealedClientRecordedAt = timestamp;
          bidding.sealedClientRecordedByName = user.fullName;
        }

        const tpInsuranceQuotedCount = bidding.insuranceBidders.filter(
          (b) => typeof b.totalAmountETB === 'number' && b.totalAmountETB > 0
        ).length;
        if (
          bidding.clientBidders.length === bidding.clientBidderCount &&
          tpInsuranceQuotedCount === bidding.insuranceBidderCount
        ) {
          claim.notifications.unshift({
            id: `notif-${Date.now()}-client-tp-allbids`,
            channel: 'In-App',
            eventTitle: 'All Bidders Are Submitted',
            message: `All ${bidding.clientBidderCount + bidding.insuranceBidderCount} bidders have been submitted for ${tpReq.damagedItemLabel}${tpReq.plateNumber ? ` (plate ${tpReq.plateNumber})` : ''} on Claim ${claim.claimNumber || claim.referenceNumber}.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          });
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Sealed Third-Party Bidders Recorded by Secretary',
          message: `Secretary ${user.fullName} recorded sealed bidder entries (${bidding.clientBidders.length}/${bidding.clientBidderCount} Client-side, ${tpInsuranceQuotedCount}/${bidding.insuranceBidderCount} Insurance-side quotes) for ${tpReq.damagedItemLabel}.`,
          timestamp,
          status: 'Delivered',
          recipientRole: 'Staff',
        });
        break;
      }

      case 'tp_perform_bid_analysis': {
        if (!hasRole('Claim Adjuster', 'Claim Manager') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Director, or Vice Director may perform Third-Party Bid Analysis.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        const bidding = tpReq?.thirdPartyOwnerBidding;
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq) || !bidding) {
          return res.status(404).json({
            error: 'Third-Party Vehicle bidding record was not found.',
          });
        }
        if (bidding.quotaStatus !== 'Approved' || bidding.insuranceBiddersStatus !== 'Approved') {
          return res.status(400).json({
            error: 'Quota split and Insurance-side bidders must be approved first.',
          });
        }
        const reqIns = bidding.insuranceBidderCount || 2;
        const reqCli = bidding.clientBidderCount || 3;
        if (bidding.insuranceBidders.length !== reqIns) {
          return res.status(400).json({
            error: `All ${reqIns} Insurance-side bidders must be present before Bid Analysis.`,
          });
        }
        if (bidding.clientBidders.length !== reqCli) {
          return res.status(400).json({
            error: `Secretary must write all ${reqCli} Client-side bidders before Bid Analysis.`,
          });
        }
        const combined = [
          ...bidding.insuranceBidders.map((b) => ({
            side: 'Insurance' as const,
            id: b.id,
            name: b.bidderName,
            total: Number(b.totalAmountETB || 0),
          })),
          ...bidding.clientBidders.map((b) => ({
            side: 'Client' as const,
            id: b.id,
            name: b.bidderName,
            total: Number(b.totalAmountETB || 0),
          })),
        ];
        if (combined.some((entry) => !Number.isFinite(entry.total) || entry.total <= 0)) {
          return res.status(400).json({
            error:
              'All 5 sealed bidder quotes (Insurance-side and Client-side) must have a positive quoted amount (ETB) before performing Bid Analysis.',
          });
        }
        const sorted = [...combined].sort((a, b) => a.total - b.total);
        const lowest = sorted[0];
        const requestedWinnerId = String(payload?.selectedWinnerId || lowest.id).trim();
        const requestedWinner = combined.find((c) => c.id === requestedWinnerId) || lowest;
        const evaluationSummary = String(payload?.evaluationSummary || '').trim().slice(0, 800);
        if (!evaluationSummary) {
          return res.status(400).json({
            error: 'Enter a brief Bid Analysis evaluation summary.',
          });
        }
        if (requestedWinner.id !== lowest.id && evaluationSummary.length < 10) {
          return res.status(400).json({
            error:
              'When selecting a bidder higher than the lowest quote, provide a detailed justification in the evaluation summary.',
          });
        }
        const overrideAmt =
          payload?.recommendedAmountETB !== undefined &&
          String(payload.recommendedAmountETB).trim() !== ''
            ? Number(payload.recommendedAmountETB)
            : requestedWinner.total;
        if (!Number.isFinite(overrideAmt) || overrideAmt <= 0) {
          return res.status(400).json({
            error: 'Recommended settlement amount must be a positive ETB number.',
          });
        }
        const notes = String(payload?.notes || '').trim().slice(0, 400);
        bidding.bidAnalysis = {
          status: 'Completed',
          analyzedByUserId: user.id,
          analyzedByName: user.fullName,
          analyzedByRole: user.roles[0] || 'Claim Adjuster',
          analyzedAt: timestamp,
          lowestBidderSide: lowest.side,
          lowestBidderId: lowest.id,
          lowestBidderName: lowest.name,
          lowestTotalETB: lowest.total,
          selectedWinnerSide: requestedWinner.side,
          selectedWinnerId: requestedWinner.id,
          selectedWinnerName: requestedWinner.name,
          recommendedAmountETB: Math.round(overrideAmt * 100) / 100,
          evaluationSummary,
          ...(notes ? { notes } : {}),
        };
        if (!tpReq.thirdPartyPayment || tpReq.thirdPartyPayment.status !== 'Paid') {
          tpReq.thirdPartyPayment = {
            status: 'Pending Payment',
            payeeName: tpReq.ownerOrClaimantName || requestedWinner.name,
            payeeType: 'Third Party Owner',
            amountETB: bidding.bidAnalysis.recommendedAmountETB,
          };
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Third-Party Vehicle Bid Analysis Completed (Ready for Direct Payment)',
          message: `Bid analysis completed by ${user.fullName} for ${tpReq.damagedItemLabel}: Lowest/Selected "${requestedWinner.name}" (${requestedWinner.side}-side) at ${bidding.bidAnalysis.recommendedAmountETB.toLocaleString()} ETB. Ready for direct payment (No Work Order).`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'tp_submit_insurance_evaluation': {
        if (!hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Technical Survey staff (Surveyor / Branch Survey Supervisor) may submit the Third-Party Assessment Evaluation.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq)) {
          return res.status(404).json({
            error: 'Third-Party Vehicle assessment request was not found.',
          });
        }
        if (resolveRequesterLabel(tpReq) !== 'Insurance') {
          return res.status(400).json({
            error:
              'Assessment Evaluation applies when the Third-Party Vehicle requester is Insurance.',
          });
        }
        if (tpReq.status !== 'Approved' && !isExecutive) {
          return res.status(400).json({
            error: 'Assessment Request must be approved by Claim Manager first.',
          });
        }
        if (
          !tpReq.assignedSurveyorId &&
          !hasRole('Surveyor Supervisor', 'Surveyor Head') &&
          !isExecutive
        ) {
          return res.status(400).json({
            error:
              'Branch Survey Supervisor must assign a Surveyor before submitting the Assessment Evaluation.',
          });
        }
        if (
          tpReq.assignedSurveyorId &&
          tpReq.assignedSurveyorId !== user.id &&
          tpReq.assignedSupervisorId !== user.id &&
          !hasRole('Surveyor Head') &&
          !isExecutive
        ) {
          return res.status(403).json({
            error: `Access denied: only the assigned Surveyor (${tpReq.assignedSurveyorName || 'Surveyor'}) or routed Branch Survey Supervisor may submit this third-party Assessment Evaluation.`,
          });
        }
        if (tpReq.thirdPartyPayment?.status === 'Paid' && !isExecutive) {
          return res.status(400).json({
            error: 'Direct payment has already been completed.',
          });
        }
        const partsCostETB =
          payload?.partsCostETB !== undefined && String(payload.partsCostETB).trim() !== ''
            ? Number(payload.partsCostETB)
            : undefined;
        const laborCostETB =
          payload?.laborCostETB !== undefined && String(payload.laborCostETB).trim() !== ''
            ? Number(payload.laborCostETB)
            : undefined;
        const evaluatedAmountETB =
          payload?.evaluatedAmountETB !== undefined &&
          String(payload.evaluatedAmountETB).trim() !== ''
            ? Number(payload.evaluatedAmountETB)
            : (partsCostETB || 0) + (laborCostETB || 0);
        if (!Number.isFinite(evaluatedAmountETB) || evaluatedAmountETB <= 0) {
          return res.status(400).json({
            error: 'Enter a valid positive Evaluated Amount (ETB).',
          });
        }
        const findings = String(payload?.findings || '').trim().slice(0, 800);
        if (findings.length < 3) {
          return res.status(400).json({
            error: 'Enter surveyor verification findings for the Assessment Evaluation.',
          });
        }
        const recommendation = String(payload?.recommendation || '').trim().slice(0, 400);
        tpReq.thirdPartyInsuranceEvaluation = {
          status: 'Submitted',
          ...(partsCostETB !== undefined && Number.isFinite(partsCostETB) && partsCostETB >= 0
            ? { partsCostETB }
            : {}),
          ...(laborCostETB !== undefined && Number.isFinite(laborCostETB) && laborCostETB >= 0
            ? { laborCostETB }
            : {}),
          evaluatedAmountETB: Math.round(evaluatedAmountETB * 100) / 100,
          findings,
          ...(recommendation ? { recommendation } : {}),
          checkedByUserId: user.id,
          checkedByName: user.fullName,
          checkedByRole: user.roles[0] || 'Surveyor',
          checkedAt: timestamp,
        };
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Third-Party Assessment Evaluation Submitted',
          message: `Surveyor ${user.fullName} checked and submitted Assessment Evaluation (${tpReq.thirdPartyInsuranceEvaluation.evaluatedAmountETB.toLocaleString()} ETB) for ${tpReq.damagedItemLabel}. Awaiting Branch Survey Supervisor approval.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'tp_approve_insurance_evaluation': {
        if (!hasRole('Surveyor Supervisor', 'Surveyor Head') && !isExecutive) {
          return res.status(403).json({
            error:
              'Only Branch Survey Supervisor (or Surveyor Head / Director / Vice Director) may approve or return the Assessment Evaluation.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        const evalRec = tpReq?.thirdPartyInsuranceEvaluation;
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq) || !evalRec) {
          return res.status(404).json({
            error: 'Third-Party Assessment Evaluation was not found.',
          });
        }
        if (evalRec.status !== 'Submitted') {
          return res.status(400).json({
            error: 'Surveyor must submit the Assessment Evaluation before Supervisor approval.',
          });
        }
        if (
          tpReq.assignedSupervisorId &&
          tpReq.assignedSupervisorId !== user.id &&
          !hasRole('Surveyor Head') &&
          !isExecutive
        ) {
          return res.status(403).json({
            error: `Access denied: this third-party Assessment Evaluation is routed to Branch Survey Supervisor ${tpReq.assignedSupervisorName || ''}.`,
          });
        }
        const decision = payload?.decision === 'Returned' ? 'Returned' : 'Approved';
        if (decision === 'Approved' && evalRec.checkedByUserId === user.id && !isExecutive) {
          return res.status(403).json({
            error:
              'Separation of duties violation: the Surveyor who checked the evaluation cannot approve it.',
          });
        }
        const note = String(payload?.note || '').trim().slice(0, 400);
        if (decision === 'Returned') {
          if (!note) {
            return res.status(400).json({
              error: 'Enter a reason when returning the Assessment Evaluation.',
            });
          }
          evalRec.status = 'Returned';
          evalRec.returnedByUserId = user.id;
          evalRec.returnedByName = user.fullName;
          evalRec.returnedAt = timestamp;
          evalRec.returnedReason = note;
        } else {
          evalRec.status = 'Approved';
          evalRec.approvedByUserId = user.id;
          evalRec.approvedByName = user.fullName;
          evalRec.approvedByRole = resolveMatchedRoleLabel(
            user.roles,
            ['Surveyor Supervisor', 'Surveyor Head', 'Director', 'Vice Director'],
            'Surveyor Supervisor'
          );
          evalRec.approvedAt = timestamp;
          if (note) evalRec.approvalNote = note;
          if (!tpReq.thirdPartyPayment || tpReq.thirdPartyPayment.status !== 'Paid') {
            tpReq.thirdPartyPayment = {
              status: 'Pending Payment',
              payeeName: tpReq.ownerOrClaimantName || 'Third Party Vehicle Owner',
              payeeType: 'Third Party Owner',
              amountETB: evalRec.evaluatedAmountETB,
            };
          }
        }
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Third-Party Assessment Evaluation ${decision}`,
          message: `Branch Survey Supervisor ${user.fullName} ${decision.toLowerCase()} the Assessment Evaluation (${evalRec.evaluatedAmountETB.toLocaleString()} ETB) for ${tpReq.damagedItemLabel}${decision === 'Approved' ? '. Ready for direct settlement payment (No Work Order).' : `: ${note}`}`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'tp_record_direct_payment': {
        if (
          !hasRole('Claim Adjuster', 'Claim Manager', 'Recovery Collector') &&
          !isExecutive
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, Recovery Collector, Director, or Vice Director may record direct settlement payment.',
          });
        }
        const tpList = ensureAssessmentRequestsList(claim, timestamp);
        const tpReqId = String(payload?.requestId || '').trim();
        const tpReq = tpList.find((r) => r.id === tpReqId);
        if (!tpReq || !isThirdPartyVehicleRequestRecord(tpReq)) {
          return res.status(404).json({
            error: 'Third-Party Vehicle assessment request was not found.',
          });
        }
        const isInsuranceReq = resolveRequesterLabel(tpReq) === 'Insurance';
        if (isInsuranceReq) {
          if (tpReq.thirdPartyInsuranceEvaluation?.status !== 'Approved') {
            return res.status(400).json({
              error:
                'Branch Survey Supervisor must approve the Assessment Evaluation before direct payment.',
            });
          }
        } else {
          if (tpReq.thirdPartyOwnerBidding?.bidAnalysis?.status !== 'Completed') {
            return res.status(400).json({
              error:
                'Perform Bid Analysis across the sealed bids before recording direct settlement payment (no Work Order).',
            });
          }
        }
        if (tpReq.thirdPartyPayment?.status === 'Paid' && !isExecutive) {
          return res.status(400).json({
            error: 'Direct settlement payment has already been recorded for this request.',
          });
        }
        const payeeName = String(payload?.payeeName || '').trim().slice(0, 140);
        if (!payeeName) {
          return res.status(400).json({ error: 'Payee name is required.' });
        }
        const rawPayeeType = String(payload?.payeeType || '').trim();
        const payeeType =
          rawPayeeType === 'Garage / Workshop'
            ? 'Garage / Workshop'
            : rawPayeeType === 'Other'
            ? 'Other'
            : 'Third Party Owner';
        const amountETB = Number(payload?.amountETB || 0);
        if (!Number.isFinite(amountETB) || amountETB <= 0) {
          return res.status(400).json({
            error: 'Payment amount must be a positive ETB figure.',
          });
        }
        const paymentMethod = String(payload?.paymentMethod || 'Bank Transfer / Cheque')
          .trim()
          .slice(0, 80);
        const paymentRef = String(payload?.paymentRef || '').trim().slice(0, 80);
        if (!paymentRef) {
          return res.status(400).json({
            error: 'Enter a payment / cheque / transfer reference number.',
          });
        }
        const paymentDate = String(
          payload?.paymentDate || new Date().toISOString().slice(0, 10)
        )
          .trim()
          .slice(0, 40);
        const notes = String(payload?.notes || '').trim().slice(0, 400);

        tpReq.thirdPartyPayment = {
          status: 'Paid',
          payeeName,
          payeeType,
          amountETB: Math.round(amountETB * 100) / 100,
          paymentMethod,
          paymentRef,
          paymentDate,
          paidByUserId: user.id,
          paidByName: user.fullName,
          paidByRole: user.roles[0] || 'Staff',
          paidAt: timestamp,
          ...(notes ? { notes } : {}),
        };
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Third-Party Vehicle Direct Payment Completed (${tpReq.id})`,
          message: `Direct settlement payment of ${tpReq.thirdPartyPayment.amountETB.toLocaleString()} ETB to ${payeeName} (${payeeType}, Ref: ${paymentRef}) recorded by ${user.fullName} — settled directly with no Work Order.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'close_claim': {
        if (!hasRole('Claim Manager')) {
          return res.status(403).json({ error: 'Only Claim Manager can formally close claims (14.1).' });
        }
        const invoiceSettledWithoutWorkOrder =
          isJointClaim &&
          (claim.jointAssessmentMode || claim.preliminaryReport?.jointAssessmentMode) !==
            'Invoice Assessment' &&
          claim.jointInvoice?.status === 'Approved' &&
          !claim.workOrder;
        const tpDirectPaymentSettled = Boolean(
          claim.assessmentRequests?.some(
            (ar) =>
              isThirdPartyVehicleRequestRecord(ar) &&
              ar.thirdPartyPayment?.status === 'Paid'
          )
        );
        if (
          claim.status !== 'Released' &&
          !invoiceSettledWithoutWorkOrder &&
          !tpDirectPaymentSettled
        ) {
          return res.status(400).json({
            error:
              'Vehicle release, approved Joint Assessment invoice settlement, or third-party direct settlement payment must be completed before closing the claim.',
          });
        }
        claim.status = 'Closed';
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: 'Claim Formally Closed',
          message: `Claim Manager ${user.fullName} formally closed claim ${claim.claimNumber || claim.referenceNumber}.`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'send_assessment_report_to_client': {
        const sendAllowedRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Surveyor',
          'Surveyor Supervisor',
          'Branch Supervisor',
          'Surveyor Head',
          'Underwriting Manager',
          'Director',
          'Vice Director',
        ];
        if ((!hasRole(...sendAllowedRoles) && !isExecutive) || isAuditorRole(user.roles)) {
          return res.status(403).json({
            error: 'Your role is not authorized to send assessment reports to the client.',
          });
        }
        const rawKind = String(payload?.reportKind || '').trim();
        if (
          rawKind !== 'preliminary' &&
          rawKind !== 'final_survey' &&
          rawKind !== 'request_preliminary'
        ) {
          return res.status(400).json({
            error: 'Invalid assessment report type specified for client delivery.',
          });
        }
        const dispatchNote = String(payload?.note || '').trim().slice(0, 500);
        const senderRole = resolveMatchedRoleLabel(
          user.roles,
          sendAllowedRoles,
          user.roles[0] || 'Staff'
        );
        const primaryReq = claim.assessmentRequests?.[0];
        let sentRecord: ClientAssessmentReportDispatchRecord;

        if (rawKind === 'preliminary') {
          const prelim = claim.preliminaryReport;
          if (!prelim) {
            return res.status(400).json({
              error: 'No Preliminary Assessment Report exists on this claim yet.',
            });
          }
          const isJointPrelimDispatch = prelim.assessmentType === 'Joint';
          sentRecord = upsertClientAssessmentReportDispatch(claim, {
            reportKind: 'preliminary',
            assessmentRequestId: primaryReq?.id || 'AR-1',
            partyType:
              primaryReq?.partyType || claim.assessmentPartyType || 'Insured',
            damagedItemLabel: primaryReq?.damagedItemLabel || 'Insured Vehicle',
            plateNumber: primaryReq?.plateNumber || claim.form.plateNumber,
            assessmentType: prelim.assessmentType,
            jointAssessmentMode:
              prelim.jointAssessmentMode || claim.jointAssessmentMode,
            reportTitle: formatPreliminaryReportDispatchTitle(claim, mcmsStore.branches, {
              approved: prelim.approvalStatus === 'Approved',
            }),
            reportStatus: isJointPrelimDispatch
              ? 'Approved (Notification Only)'
              : prelim.approvalStatus || 'Submitted',
            summary:
              prelim.submissionMethod === 'pdf'
                ? `Preliminary Survey Report PDF (${prelim.pdfFile?.name || 'report.pdf'}).`
                : prelim.findings ||
                  'Preliminary motor vehicle damage assessment report.',
            hasPreliminaryPdf: prelim.submissionMethod === 'pdf',
            hasPreliminaryForm: prelim.submissionMethod === 'form',
            sentAt: timestamp,
            sentByUserId: user.id,
            sentByName: user.fullName,
            sentByRole: senderRole,
            recipientName:
              primaryReq?.ownerOrClaimantName || claim.form.insuredName,
            ...(dispatchNote ? { note: dispatchNote } : {}),
            autoSent: false,
            ...(isJointPrelimDispatch ? { notificationOnly: true } : {}),
          });
        } else if (rawKind === 'final_survey') {
          if (!claim.surveyorReportSummary && !claim.preliminaryReport) {
            return res.status(400).json({
              error: 'Submit a Preliminary or Final Assessment Report before sending to the client.',
            });
          }
          const summaryText =
            claim.surveyorReportSummary ||
            claim.preliminaryReport?.findings ||
            'Technical damage assessment report ready for review.';
          const alreadyApproved =
            claim.clientFeedbackStatus === 'Approved' &&
            payload?.resetClientApproval !== true;
          if (!alreadyApproved) {
            claim.clientApprovalPending = true;
            if (claim.status === 'Open' || claim.status === 'In Progress') {
              claim.status = 'Pending Client Action';
            }
          }
          sentRecord = upsertClientAssessmentReportDispatch(claim, {
            reportKind: 'final_survey',
            assessmentRequestId: primaryReq?.id || 'AR-1',
            partyType:
              primaryReq?.partyType || claim.assessmentPartyType || 'Insured',
            damagedItemLabel: primaryReq?.damagedItemLabel || 'Insured Vehicle',
            plateNumber: primaryReq?.plateNumber || claim.form.plateNumber,
            assessmentType:
              claim.assessmentType ||
              claim.preliminaryReport?.assessmentType ||
              'Joint',
            jointAssessmentMode:
              claim.jointAssessmentMode ||
              claim.preliminaryReport?.jointAssessmentMode,
            reportTitle: 'Final Technical Assessment Report',
            reportStatus: alreadyApproved
              ? 'Approved'
              : 'Pending Client Approval',
            summary: summaryText,
            hasPreliminaryPdf: claim.preliminaryReport?.submissionMethod === 'pdf',
            hasPreliminaryForm: claim.preliminaryReport?.submissionMethod === 'form',
            sentAt: timestamp,
            sentByUserId: user.id,
            sentByName: user.fullName,
            sentByRole: senderRole,
            recipientName:
              primaryReq?.ownerOrClaimantName || claim.form.insuredName,
            ...(dispatchNote ? { note: dispatchNote } : {}),
            autoSent: false,
            preserveExistingClientStatus: alreadyApproved,
          });
        } else {
          const reqId = String(payload?.assessmentRequestId || '').trim();
          const targetReq = (claim.assessmentRequests || []).find(
            (r) => r.id === reqId
          );
          if (!targetReq) {
            return res.status(404).json({
              error: 'Assessment Request not found on this claim.',
            });
          }
          if (
            targetReq.preliminaryReportStatus !== 'Submitted' &&
            targetReq.preliminaryReportStatus !== 'Approved'
          ) {
            return res.status(400).json({
              error:
                'Submit or approve the assessment report for this request before sending it to the client.',
            });
          }
          sentRecord = upsertClientAssessmentReportDispatch(claim, {
            reportKind: 'request_preliminary',
            assessmentRequestId: targetReq.id,
            partyType: targetReq.partyType,
            damagedItemLabel: targetReq.damagedItemLabel,
            plateNumber: targetReq.plateNumber,
            assessmentType: targetReq.assessmentType,
            jointAssessmentMode: targetReq.jointAssessmentMode,
            reportTitle: (() => {
              const senderBranch = resolveAssessmentRequestSenderBranchName(
                claim,
                targetReq,
                mcmsStore.branches
              );
              return `Assessment Report ${targetReq.id} (${targetReq.partyType}) — ${targetReq.damagedItemLabel}${
                targetReq.plateNumber ? ` · ${targetReq.plateNumber}` : ''
              } · ${targetReq.assessmentType} Assessment${
                senderBranch ? ` · Sent by ${senderBranch}` : ''
              }`;
            })(),
            reportStatus: targetReq.preliminaryReportStatus,
            summary:
              targetReq.preliminaryReportNote ||
              targetReq.damageSummary ||
              `Assessment report for ${targetReq.damagedItemLabel} (${targetReq.partyType}).`,
            sentAt: timestamp,
            sentByUserId: user.id,
            sentByName: user.fullName,
            sentByRole: senderRole,
            recipientName:
              targetReq.ownerOrClaimantName || claim.form.insuredName,
            ...(dispatchNote ? { note: dispatchNote } : {}),
            autoSent: false,
          });
        }

        const recipientSummary = [
          sentRecord.recipientName,
          sentRecord.recipientPhone,
          sentRecord.recipientEmail,
        ]
          .filter(Boolean)
          .join(' · ');
        claim.notifications.unshift({
          id: `notif-${Date.now()}`,
          channel: 'In-App',
          eventTitle: `Assessment Report Sent to Client — ${sentRecord.reportTitle}`,
          message: `Dispatched to Client Portal (${recipientSummary}) by ${user.fullName} (${senderRole})${
            dispatchNote ? ` — "${dispatchNote}"` : '.'
          }`,
          timestamp,
          status: 'Delivered',
        });
        break;
      }

      case 'issue_client_key': {
        if (!hasRole('Claim Adjuster', 'Claim Manager')) {
          return res.status(403).json({ error: 'Only Claim Adjuster or Claim Manager may issue Client Access Keys.' });
        }
        const issuedClientKey = mcmsStore.issueClientKeyForClaim(
          claim.referenceNumber,
          user.username
        );
        if (!(await flushPersistence(res))) return;
        return res.json({
          claim: mcmsStore.projectClaimForStaffUser(user, claim),
          issuedClientKey,
        });
      }

      case 'transfer_claim_branch': {
        try {
          const { claim: transferredClaim, pendingTransfer } =
            mcmsStore.transferClaimToBranch(user, claim.referenceNumber, {
              targetBranchId: String(payload?.targetBranchId || ''),
              reason:
                typeof payload?.reason === 'string'
                  ? payload.reason
                  : typeof payload?.note === 'string'
                  ? payload.note
                  : undefined,
            });
          if (!(await flushPersistence(res))) return;
          return res.json({
            claim: mcmsStore.projectClaimForStaffUser(user, transferredClaim),
            pendingTransfer,
          });
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Unable to submit claim file transfer request.';
          const status =
            msg.startsWith('Access denied:') ||
            msg.startsWith('Auditor accounts') ||
            msg.startsWith('Assigned-only Surveyor')
              ? 403
              : msg.includes('not found')
              ? 404
              : 400;
          return res.status(status).json({ error: msg });
        }
      }

      case 'approve_claim_branch_transfer':
      case 'reject_claim_branch_transfer': {
        try {
          const decision =
            action === 'reject_claim_branch_transfer' ||
            payload?.decision === 'reject'
              ? 'reject'
              : 'approve';
          const {
            claim: reviewedClaim,
            transfer,
            pendingTransfer,
          } = mcmsStore.reviewClaimBranchTransfer(user, claim.referenceNumber, {
            decision,
            note:
              typeof payload?.note === 'string'
                ? payload.note
                : typeof payload?.reason === 'string'
                ? payload.reason
                : undefined,
          });
          if (!(await flushPersistence(res))) return;
          return res.json({
            claim: mcmsStore.projectClaimForStaffUser(user, reviewedClaim),
            ...(transfer ? { transfer } : {}),
            ...(pendingTransfer ? { pendingTransfer } : {}),
          });
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Unable to review claim file transfer request.';
          const status =
            msg.startsWith('Access denied:') ||
            msg.startsWith('Auditor accounts')
              ? 403
              : msg.includes('not found')
              ? 404
              : 400;
          return res.status(status).json({ error: msg });
        }
      }

      case 'raise_work_accomplishment_request': {
        const accomplishmentRoles: StaffRole[] = [
          'Claim Adjuster',
          'Claim Manager',
          'Director',
          'Vice Director',
        ];
        if (
          isAuditorRole(user.roles) ||
          !accomplishmentRoles.some((r) => hasRole(r))
        ) {
          return res.status(403).json({
            error:
              'Only Claim Adjuster, Claim Manager, or Executive staff may raise a dealer work accomplishment request.',
          });
        }
        const targetWoId = String(payload?.workOrderId || '').trim();
        const targetWo = targetWoId
          ? (claim.workOrders || []).find((w) => w.id === targetWoId) ||
            (claim.workOrder?.id === targetWoId ? claim.workOrder : undefined)
          : claim.workOrder;
        if (!targetWo) {
          return res.status(400).json({
            error: 'No active Work Order exists for this claim.',
          });
        }
        if (!isDealerWorkOrder(claim, targetWo)) {
          return res.status(403).json({
            error:
              'Only Dealer garage work orders allow the Claim Adjuster to raise a work accomplishment request.',
          });
        }
        if (targetWo.completionAnnounced) {
          return res.status(400).json({
            error: 'Work accomplishment has already been submitted for this Work Order.',
          });
        }
        if (targetWo.status !== 'Approved' && targetWo.status !== 'In Repair') {
          return res.status(400).json({
            error:
              'Work accomplishment can only be raised after the Work Order is approved and repairs are underway.',
          });
        }
        const cleanNote = String(payload?.note || '').trim().slice(0, 600);
        const actorRoleLabel:
          | 'Claim Adjuster'
          | 'Claim Manager'
          | 'Executive' = hasRole('Claim Adjuster')
          ? 'Claim Adjuster'
          : hasRole('Claim Manager')
          ? 'Claim Manager'
          : 'Executive';
        announceWorkOrderCompletion(
          claim,
          targetWo,
          actorRoleLabel,
          user.fullName,
          timestamp,
          cleanNote
        );
        upsertClaimWorkOrder(
          claim,
          targetWo,
          !targetWoId || claim.workOrder?.id === targetWo.id
        );
        break;
      }

      default:
        return res.status(400).json({ error: `Unsupported action: ${action}` });
    }

    reconcileClaimStatusTimestamp(claim, timestamp);

    mcmsStore.addAudit(
      user.username,
      user.roles.join(', '),
      user.branchId || claim.form.branchId,
      `WORKFLOW_${action.toUpperCase()}`,
      claim.referenceNumber,
      `Executed ${action} on claim ${claim.referenceNumber}.`
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.json({
      claim: mcmsStore.projectClaimForStaffUser(user, claim),
    });
  });

  // Garage Bid Submission (BR-007: restricted to invited garage, cannot alter committee decisions)
  app.post('/api/portal/bids', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    const { user } = session;
    if (user.portalType !== 'garage' || !user.garageId) {
      return res.status(403).json({ error: 'Only authenticated registered garages may submit bids.' });
    }

    const {
      claimRef,
      bidEntryMode: rawBidEntryMode,
      grossAmountETB,
      totalAmountETB: rawTotalAmountETB,
      partsCostETB,
      laborCostETB,
      completionDays,
      notes,
      surveyListQuotes: rawQuotes,
    } = req.body as {
      claimRef?: string;
      bidEntryMode?: string;
      grossAmountETB?: number;
      totalAmountETB?: number;
      partsCostETB?: number;
      laborCostETB?: number;
      completionDays?: number;
      notes?: string;
      surveyListQuotes?: unknown;
    };

    const claim = mcmsStore.claims.find((c) => c.referenceNumber === claimRef);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });
    if ((claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint') {
      return res.status(400).json({
        error:
          'Joint assessments do not require competitive bidding. Submit the Joint Assessment invoice instead.',
      });
    }
    if (claim.bidInvitationStatus !== 'Open for Bids') {
      return res.status(403).json({
        error: 'Garage bidding is not open for this claim (Claim Manager approval required).',
      });
    }
    if (!claim.invitedGarageIds.includes(user.garageId)) {
      return res.status(403).json({ error: 'Access denied: your garage was not invited to bid on this claim (BR-007).' });
    }
    if ((claim.bidReturnMethod || 'Digital Form') === 'Sealed Box') {
      return res.status(403).json({
        error:
          'This bid invitation requires physical Sealed Box submission. Digital bid submission is disabled for this claim.',
      });
    }
    if (isDigitalBiddingClosed(claim)) {
      const committeeClosedEarly = Boolean(
        claim.bidCommittee?.status === 'Approved' &&
          claim.bidCommittee.recorderUserId &&
          !isBidEndDateReached(claim)
      );
      return res.status(403).json({
        error: committeeClosedEarly
          ? 'Bid Committee is approved and Bid Recorder is appointed — digital bid submissions and edits are now closed.'
          : `The digital bidding period ended on ${formatBidEndDateDisplay(claim.bidEndDate)}. Late submissions are closed.`,
      });
    }

    const bidEntryMode: 'gross' | 'parts_and_labor' =
      rawBidEntryMode === 'gross' ? 'gross' : 'parts_and_labor';
    const days = Number(completionDays ?? 7);
    let parts = 0;
    let labor = 0;
    let totalAmountETB = 0;
    if (bidEntryMode === 'gross') {
      const gross = Number(grossAmountETB ?? rawTotalAmountETB ?? 0);
      if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(days) || days <= 0) {
        return res.status(400).json({
          error: 'Valid total bid cost (> 0) and completion days (> 0) are required.',
        });
      }
      parts = 0;
      labor = 0;
      totalAmountETB = Math.round(gross * 100) / 100;
    } else {
      parts = Number(partsCostETB ?? 0);
      labor = Number(laborCostETB ?? 0);
      if (
        !Number.isFinite(parts) ||
        !Number.isFinite(labor) ||
        !Number.isFinite(days) ||
        parts < 0 ||
        labor < 0 ||
        parts + labor <= 0 ||
        days <= 0
      ) {
        return res.status(400).json({
          error: 'Valid parts cost (>= 0), labor cost (>= 0), total > 0, and completion days (> 0) are required.',
        });
      }
      totalAmountETB = Math.round((parts + labor) * 100) / 100;
    }

    const surveyListQuotes = sanitizeSurveyListQuotes(rawQuotes);

    const bid = {
      id: `BID-${Date.now().toString().slice(-6)}`,
      claimRef: claim.referenceNumber,
      garageId: user.garageId,
      garageName: user.garageName || user.fullName,
      partsCostETB: parts,
      laborCostETB: labor,
      totalAmountETB,
      completionDays: Math.round(days),
      notes: String(notes || '').trim().slice(0, 500),
      submittedAt: nowEat(),
      status: 'Submitted' as const,
      submissionChannel: 'Digital Form' as const,
      bidEntryMode,
      ...(surveyListQuotes.length > 0 ? { surveyListQuotes } : {}),
    };

    claim.bids = claim.bids.filter((b) => b.garageId !== user.garageId);
    claim.bids.push(bid);
    const bidActor = {
      id: user.id,
      username: user.username,
      fullName: bid.garageName,
      roles: ['Garage Partner'],
    };
    const bidTimestamp = nowEat();
    mcmsStore.maintainBidAnalysisForClaim(claim, bidActor, bidTimestamp);
    mcmsStore.syncAllSealedBidsDeliveredNotification(claim, bidActor, bidTimestamp);
    mcmsStore.addAudit(
      user.username,
      'Garage Partner',
      claim.form.branchId,
      'GARAGE_BID_SUBMITTED',
      claim.referenceNumber,
      `Garage ${bid.garageName} submitted digital bid (${bid.totalAmountETB.toLocaleString()} ETB, ${bid.completionDays} days).`
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.status(201).json({ bid });
  });

  // Garage Repair Progress, Additional Repair Request, Completion & Release
  app.post('/api/portal/repair-progress', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    const { user } = session;
    if (user.portalType !== 'garage' || !user.garageId) {
      return res.status(403).json({ error: 'Only registered garages may update repair progress.' });
    }

    const {
      claimRef,
      action,
      progressPct,
      repairNotes,
      additionalDescription,
      additionalCostETB,
      paymentInvoiceNumber,
      paymentRequestedAmountETB,
      paymentRequestNote,
      paymentRequestAttachment,
    } = req.body as {
      claimRef?: string;
      action?:
        | 'update_progress'
        | 'request_additional'
        | 'announce_completion'
        | 'release_vehicle'
        | 'request_payment';
      progressPct?: number;
      repairNotes?: string;
      additionalDescription?: string;
      additionalCostETB?: number;
      paymentInvoiceNumber?: string;
      paymentRequestedAmountETB?: number;
      paymentRequestNote?: string;
      paymentRequestAttachment?: unknown;
    };

    const claim = mcmsStore.claims.find((c) => c.referenceNumber === claimRef);
    if (!claim || !claim.workOrder || claim.workOrder.garageId !== user.garageId) {
      return res.status(403).json({ error: 'Work order not assigned to your garage.' });
    }

    if (action === 'update_progress') {
      claim.workOrder.repairProgressPct = Math.max(0, Math.min(100, Number(progressPct || 0)));
      claim.workOrder.repairNotes = String(repairNotes || claim.workOrder.repairNotes);
      claim.workOrder.status = 'In Repair';
    } else if (action === 'request_additional') {
      if (!additionalDescription?.trim() || !additionalCostETB || Number(additionalCostETB) <= 0) {
        return res.status(400).json({ error: 'Provide description and estimated cost for additional repairs.' });
      }
      claim.additionalRepairs.push({
        id: `ADD-${Date.now().toString().slice(-5)}`,
        claimRef: claim.referenceNumber,
        garageId: user.garageId,
        garageName: user.garageName || user.fullName,
        description: additionalDescription.trim(),
        estimatedCostETB: Number(additionalCostETB),
        submittedAt: nowEat(),
        adjusterReviewed: false,
        managerApproved: false,
        surveyorAccepted: false,
        status: 'Pending Review',
      });
      claim.notifications.unshift({
        id: `notif-${Date.now()}`,
        channel: 'In-App',
        eventTitle: 'Additional Repair Approval Requested',
        message: `Garage ${user.garageName || user.fullName} requested approval for additional repair (${additionalDescription.trim()} — ${Number(additionalCostETB).toLocaleString()} ETB).`,
        timestamp: nowEat(),
        status: 'Delivered',
      });
    } else if (action === 'announce_completion') {
      const completionTs = nowEat();
      const garageLabel =
        user.garageName || user.fullName || claim.workOrder.garageName || 'Assigned Garage';
      announceWorkOrderCompletion(
        claim,
        claim.workOrder,
        'Garage',
        garageLabel,
        completionTs
      );
      upsertClaimWorkOrder(claim, claim.workOrder, true);
    } else if (action === 'release_vehicle') {
      const releaseAuthorized =
        claim.workOrder.status === 'Release Authorized' ||
        claim.releaseRequest?.approvalStatus === 'Approved';
      if (!releaseAuthorized) {
        return res.status(403).json({
          error: 'Vehicle cannot be released before the Release Request is approved by the Claim Manager.',
        });
      }
      claim.workOrder.status = 'Vehicle Released';
      claim.workOrder.vehicleReleasedAt = nowEat();
      claim.status = 'Released';
      claim.notifications.unshift({
        id: `notif-${Date.now()}`,
        channel: 'In-App',
        eventTitle: 'Vehicle Released by Garage',
        message: `${user.garageName || user.fullName} released repaired vehicle for ${claim.workOrder.id}. The garage may now submit a payment request.`,
        timestamp: nowEat(),
        status: 'Delivered',
      });
    } else if (action === 'request_payment') {
      if (claim.workOrder.status !== 'Vehicle Released') {
        return res.status(400).json({
          error: 'Submit the released vehicle before requesting payment.',
        });
      }
      if (claim.workOrder.paymentStatus === 'Paid') {
        return res.status(409).json({
          error: 'This work order has already been marked as Paid.',
        });
      }
      const cleanInv = String(paymentInvoiceNumber || '').trim().slice(0, 100);
      if (!cleanInv) {
        return res.status(400).json({
          error: 'Enter an invoice number to request payment.',
        });
      }
      const parsedReqAmt = Number(paymentRequestedAmountETB);
      if (!Number.isFinite(parsedReqAmt) || parsedReqAmt <= 0 || parsedReqAmt > 100000000) {
        return res.status(400).json({
          error: 'Enter a valid positive requested payment amount in ETB.',
        });
      }
      const cleanNote = String(paymentRequestNote || '').trim().slice(0, 600);
      const ts = nowEat();
      let attachment: WorkflowAttachmentFile | undefined;
      if (paymentRequestAttachment) {
        const sanitizedAtt = sanitizeWorkflowAttachments(
          [paymentRequestAttachment],
          {
            id: user.id,
            fullName: user.garageName || user.fullName,
            role: 'Garage Partner',
          },
          ts,
          'Garage invoice'
        );
        if (sanitizedAtt.error || !sanitizedAtt.attachments?.[0]) {
          return res.status(400).json({
            error: sanitizedAtt.error || 'Attached invoice must be a valid PDF, PNG, JPG, or WEBP file (max 5 MB).',
          });
        }
        attachment = sanitizedAtt.attachments[0];
      }
      claim.workOrder.paymentRequestStatus = 'Pending';
      claim.workOrder.paymentRequestedAt = ts;
      claim.workOrder.paymentRequestedByName = user.garageName || user.fullName;
      claim.workOrder.paymentInvoiceNumber = cleanInv;
      claim.workOrder.paymentRequestedAmountETB = Math.round(parsedReqAmt * 100) / 100;
      if (cleanNote) {
        claim.workOrder.paymentRequestNote = cleanNote;
      } else {
        delete claim.workOrder.paymentRequestNote;
      }
      if (attachment) {
        claim.workOrder.paymentRequestAttachment = attachment;
      }
      if (Array.isArray(claim.workOrders)) {
        const idx = claim.workOrders.findIndex((w) => w.id === claim.workOrder!.id);
        if (idx >= 0) {
          claim.workOrders[idx] = { ...claim.workOrder };
        }
      }
      const claimLabel = claim.claimNumber || claim.referenceNumber;
      claim.notifications.unshift({
        id: `notif-${Date.now()}-garage-pay-req`,
        channel: 'In-App',
        eventTitle: 'Garage Requested Repair Payment',
        message: `${user.garageName || user.fullName} requested payment of ${Math.round(parsedReqAmt * 100) / 100} ETB (Invoice: ${cleanInv}) for ${claim.workOrder.id} (Claim ${claimLabel}).`,
        timestamp: ts,
        status: 'Delivered',
        actionLabel: 'Review Payment Request',
        recipientRole: 'Claim Adjuster',
        recipientRoles: ['Claim Adjuster', 'Staff'],
      });
    }

    reconcileClaimStatusTimestamp(claim, nowEat());

    mcmsStore.addAudit(
      user.username,
      'Garage Partner',
      claim.form.branchId,
      `GARAGE_${(action || 'UPDATE').toUpperCase()}`,
      claim.referenceNumber,
      `Garage ${user.garageName || user.fullName} updated repair workflow (${action}).`
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.json({ claim });
  });

  // Assigned Dealer Joint Assessment Invoice Submission (Garage Portal)
  app.post('/api/portal/garage/joint-invoice', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    const { user } = session;
    if (user.portalType !== 'garage' || !user.garageId) {
      return res.status(403).json({
        error: 'Only authenticated registered dealer/garage accounts may submit a dealer invoice.',
      });
    }

    const {
      claimRef,
      invoiceNumber: rawInvoiceNo,
      invoiceDate: rawInvoiceDate,
      partsCostETB: rawParts,
      laborCostETB: rawLabor,
      totalAmountETB: rawTotal,
      completionDays: rawDays,
      notes: rawNotes,
      invoiceFile: rawFile,
    } = req.body as {
      claimRef?: string;
      invoiceNumber?: string;
      invoiceDate?: string;
      partsCostETB?: number;
      laborCostETB?: number;
      totalAmountETB?: number;
      completionDays?: number;
      notes?: string;
      invoiceFile?: unknown;
    };

    const claim = mcmsStore.claims.find((c) => c.referenceNumber === claimRef);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });
    const isJointClaim =
      (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';
    if (!isJointClaim || claim.jointDealerId !== user.garageId) {
      return res.status(403).json({
        error:
          'Access denied: this claim is not assigned to your dealer account for Joint Assessment.',
      });
    }
    if (
      (!claim.surveyorReportSummary &&
        !isPreliminaryReportApproved(claim.preliminaryReport)) ||
      claim.clientFeedbackStatus !== 'Approved'
    ) {
      return res.status(400).json({
        error:
          'Approved Preliminary Assessment Report and policyholder approval must be completed before submitting the Joint Invoice.',
      });
    }
    if (claim.jointInvoice?.status === 'Approved') {
      return res.status(400).json({
        error: 'Joint Assessment invoice is already approved.',
      });
    }

    const invoiceNumber = String(rawInvoiceNo || '').trim().slice(0, 80);
    const invoiceDate = String(
      rawInvoiceDate || new Date().toISOString().slice(0, 10)
    ).trim();
    const partsCostETB = Number(rawParts ?? 0);
    const laborCostETB = Number(rawLabor ?? 0);
    const totalAmountETB =
      rawTotal !== undefined && rawTotal !== null && String(rawTotal).trim() !== ''
        ? Number(rawTotal)
        : partsCostETB + laborCostETB;
    const completionDays =
      rawDays !== undefined && rawDays !== null && String(rawDays).trim() !== ''
        ? Math.round(Number(rawDays))
        : 10;
    const notes = String(rawNotes || '').trim().slice(0, 600);

    if (!invoiceNumber) {
      return res.status(400).json({ error: 'Invoice No. is required.' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) {
      return res.status(400).json({ error: 'Valid Invoice Date (YYYY-MM-DD) is required.' });
    }
    if (
      !Number.isFinite(partsCostETB) ||
      !Number.isFinite(laborCostETB) ||
      !Number.isFinite(totalAmountETB) ||
      partsCostETB < 0 ||
      laborCostETB < 0 ||
      totalAmountETB <= 0 ||
      !Number.isFinite(completionDays) ||
      completionDays <= 0
    ) {
      return res.status(400).json({
        error:
          'Parts cost (>= 0), labor cost (>= 0), total (> 0 ETB), and completion days (> 0) must be valid numbers.',
      });
    }

    const parsedFile = sanitizeJointInvoiceFile(rawFile);
    if (!parsedFile.ok) {
      return res.status(400).json({ error: parsedFile.error });
    }
    const effectiveFile = parsedFile.file || claim.jointInvoice?.invoiceFile;
    const dealerName = user.garageName || user.fullName;
    const timestamp = nowEat();

    claim.jointInvoice = {
      id: claim.jointInvoice?.id || `JINV-${Date.now().toString().slice(-6)}`,
      claimRef: claim.referenceNumber,
      invoiceNumber,
      invoiceDate,
      vendorOrDealerName: dealerName,
      garageId: user.garageId,
      partsCostETB,
      laborCostETB,
      totalAmountETB,
      completionDays,
      ...(notes ? { notes } : {}),
      ...(effectiveFile ? { invoiceFile: effectiveFile } : {}),
      status: 'Submitted',
      submittedByUserId: user.id,
      submittedByName: dealerName,
      submittedByRole: user.isDealer ? 'Authorized Dealer' : 'Garage Partner',
      submittedAt: timestamp,
    };
    if (claim.status !== 'Released' && claim.status !== 'Closed') {
      claim.status = 'In Progress';
    }
    claim.notifications.unshift({
      id: `notif-${Date.now()}`,
      channel: 'In-App',
      eventTitle: 'Joint Assessment Invoice Submitted by Dealer',
      message: `${dealerName} submitted Invoice ${invoiceNumber} (${totalAmountETB.toLocaleString()} ETB). Technical Surveyor notified to review and verify.`,
      timestamp,
      status: 'Delivered',
    });

    mcmsStore.addAudit(
      user.username,
      'Authorized Dealer',
      claim.form.branchId,
      'GARAGE_JOINT_INVOICE_SUBMITTED',
      claim.referenceNumber,
      `${dealerName} submitted Joint Assessment invoice ${invoiceNumber} (${totalAmountETB.toLocaleString()} ETB).`
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;

    return res.status(201).json({ claim });
  });

  // Super Admin / System Admin routes (TC-006)
  app.get('/api/admin/overview', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Access denied: Super Admin or System Admin role required (TC-006).' });
    }
    return res.json({
      users: mcmsStore.users.map((u) => mcmsStore.toPublicUser(u)),
      roleMatrix: mcmsStore.roleMatrix,
      branches: mcmsStore.branches,
      auditLogs: mcmsStore.auditLogs,
      loginHistory: mcmsStore.loginHistory,
      branding: mcmsStore.branding,
    });
  });

  app.post('/api/admin/branches', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const branch = mcmsStore.createBranchByAdmin(session.user, req.body as {
        name: string;
        code: string;
        amharicName?: string;
        region: 'Addis Ababa' | 'Regional';
        parentBranchId?: string;
        address: string;
        phone: string;
        fax?: string;
        email: string;
        adjusterDesk?: string;
        hours?: string;
      });
      if (!(await flushPersistence(res))) return;
      return res.status(201).json({ branch, branches: mcmsStore.branches });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create branch.',
      });
    }
  });

  app.post('/api/admin/branches/bulk', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    const body = req.body as { rows?: unknown };
    if (!Array.isArray(body?.rows) || body.rows.length === 0) {
      return res.status(400).json({ error: 'Provide at least one branch row to import.' });
    }
    if (body.rows.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 rows per bulk import batch.' });
    }
    try {
      const summary = mcmsStore.bulkCreateBranchesByAdmin(
        session.user,
        body.rows as Array<Record<string, unknown>>
      );
      if (!(await flushPersistence(res))) return;
      return res.status(200).json({ ...summary, allBranches: mcmsStore.branches });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to bulk import branches.',
      });
    }
  });

  app.patch('/api/admin/branches/:id', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const branch = mcmsStore.updateBranchByAdmin(session.user, req.params.id, req.body as {
        name: string;
        code: string;
        amharicName?: string;
        region: 'Addis Ababa' | 'Regional';
        parentBranchId?: string;
        address: string;
        phone: string;
        fax?: string;
        email: string;
        adjusterDesk?: string;
        hours?: string;
      });
      if (!(await flushPersistence(res))) return;
      return res.json({ branch, branches: mcmsStore.branches });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update branch.';
      return res.status(message === 'Branch not found.' ? 404 : 400).json({ error: message });
    }
  });

  app.post('/api/admin/roles', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const role = mcmsStore.createRoleByAdmin(session.user, req.body as {
        roleName: string;
        userGroup: UserGroup;
        view?: boolean;
        createEdit?: boolean;
        assign?: boolean;
        approve?: boolean;
        acceptSealedBids?: boolean;
      });
      if (!(await flushPersistence(res))) return;
      return res.status(201).json({ role, roleMatrix: mcmsStore.roleMatrix });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create role.',
      });
    }
  });

  app.put('/api/admin/branding', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const updated = mcmsStore.updateBranding(
        session.user,
        req.body as Partial<SiteBrandingSettings>
      );
      if (!(await flushPersistence(res))) return;
      return res.json({ branding: updated });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update dynamic settings.',
      });
    }
  });

  app.post('/api/admin/branding/reset', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    const branding = mcmsStore.resetBranding(session.user);
    if (!(await flushPersistence(res))) return;
    return res.json({ branding });
  });

  app.post('/api/admin/staff', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const created = mcmsStore.createStaffByAdmin(session.user, req.body as {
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
        branchId: string;
        crossBranchAccess: boolean;
        reportingManager: string;
        password: string;
      });
      if (!(await flushPersistence(res))) return;
      return res.status(201).json({ user: created });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to register staff account.',
      });
    }
  });

  app.post('/api/admin/staff/bulk', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    const body = req.body as { rows?: unknown; defaultPassword?: unknown };
    if (!Array.isArray(body?.rows) || body.rows.length === 0) {
      return res.status(400).json({ error: 'Provide at least one staff row to import.' });
    }
    if (body.rows.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 rows per bulk import batch.' });
    }
    const defaultPassword =
      typeof body.defaultPassword === 'string' && body.defaultPassword.trim()
        ? body.defaultPassword
        : undefined;
    try {
      const summary = mcmsStore.bulkCreateStaffByAdmin(
        session.user,
        body.rows as Array<Record<string, unknown>>,
        defaultPassword
      );
      if (!(await flushPersistence(res))) return;
      return res.status(200).json(summary);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to bulk import staff accounts.',
      });
    }
  });

  app.post('/api/admin/garages', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const created = mcmsStore.createGarageByAdmin(session.user, req.body as {
        garageName: string;
        vehicleTypeServiced: VehicleTypeServiced;
        location: string;
        address: string;
        email: string;
        phone: string;
        username: string;
        password: string;
        tradeLicenseNo?: string;
        status?: AccountStatus;
        isDealer?: boolean;
      });
      if (!(await flushPersistence(res))) return;
      return res.status(201).json({ garage: created });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to register garage.',
      });
    }
  });

  app.post('/api/admin/garages/bulk', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    const body = req.body as { rows?: unknown; defaultPassword?: unknown };
    if (!Array.isArray(body?.rows) || body.rows.length === 0) {
      return res.status(400).json({ error: 'Provide at least one garage row to import.' });
    }
    if (body.rows.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 rows per bulk import batch.' });
    }
    const defaultPassword =
      typeof body.defaultPassword === 'string' && body.defaultPassword.trim()
        ? body.defaultPassword
        : undefined;
    try {
      const summary = mcmsStore.bulkCreateGaragesByAdmin(
        session.user,
        body.rows as Array<Record<string, unknown>>,
        defaultPassword
      );
      if (!(await flushPersistence(res))) return;
      return res.status(200).json(summary);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to bulk import garages.',
      });
    }
  });

  app.post('/api/admin/users', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const created = mcmsStore.createUserByAdmin(session.user, req.body as {
        employeeId?: string;
        title?: string;
        titleAmharic?: string;
        fullName?: string;
        fullNameAmharic?: string;
        username: string;
        email: string;
        phone: string;
        department?: string;
        userGroup?: UserGroup;
        roles?: StaffRole[];
        branchId: string;
        crossBranchAccess?: boolean;
        reportingManager?: string;
        portalType: 'staff' | 'garage';
        garageName?: string;
        tradeLicenseNo?: string;
        vehicleTypeServiced?: VehicleTypeServiced;
        location?: string;
        address?: string;
        isDealer?: boolean;
        password: string;
      });
      if (!(await flushPersistence(res))) return;
      return res.status(201).json({ user: created });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create user.',
      });
    }
  });

  app.patch('/api/admin/users/:id', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    try {
      const updated = mcmsStore.updateUserByAdmin(session.user, req.params.id, req.body as {
        status?: AccountStatus;
        title?: string;
        titleAmharic?: string;
        fullName?: string;
        fullNameAmharic?: string;
        branchId?: string;
        userGroup?: UserGroup;
        roles?: StaffRole[];
        crossBranchAccess?: boolean;
        newPassword?: string;
        garageName?: string;
        vehicleTypeServiced?: VehicleTypeServiced;
        garageLocation?: string;
        garageAddress?: string;
        isDealer?: boolean;
        email?: string;
        phone?: string;
      });
      if (!(await flushPersistence(res))) return;
      return res.json({ user: updated });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to update user.',
      });
    }
  });

  app.patch('/api/admin/roles/:role', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (!mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({ error: 'Super Admin or System Admin role required.' });
    }
    const entry = mcmsStore.roleMatrix.find((r) => r.role === req.params.role);
    if (!entry) return res.status(404).json({ error: 'Role not found.' });
    const { view, createEdit, assign, approve, acceptSealedBids } = req.body as Partial<{
      view: boolean;
      createEdit: boolean;
      assign: boolean;
      approve: boolean;
      acceptSealedBids: boolean;
    }>;
    if (typeof view === 'boolean') entry.view = view;
    if (typeof createEdit === 'boolean') entry.createEdit = createEdit;
    if (typeof assign === 'boolean') entry.assign = assign;
    if (
      typeof approve === 'boolean' &&
      entry.role !== 'Super Admin' &&
      entry.role !== 'System Admin'
    ) {
      entry.approve = approve;
    }
    if (
      typeof acceptSealedBids === 'boolean' &&
      entry.role !== 'Super Admin' &&
      entry.role !== 'System Admin' &&
      entry.userGroup !== 'System Administration'
    ) {
      entry.acceptSealedBids = acceptSealedBids;
    }
    mcmsStore.addAudit(
      session.user.username,
      session.user.roles.join(', '),
      session.user.branchId || 'system-wide',
      'ROLE_PERMISSION_UPDATED',
      entry.role,
      `Updated permissions for ${entry.role}.`
    );
    mcmsStore.persist();
    if (!(await flushPersistence(res))) return;
    return res.json({ role: entry });
  });

  // Transfer Claim File Ownership Between Branches (Any Time)
  app.post('/api/portal/claims/:ref/transfer-branch', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Only internal staff members can transfer claim files.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only perform tasks under the System Administrator menu.',
      });
    }
    try {
      const body = (req.body || {}) as {
        targetBranchId?: string;
        reason?: string;
        note?: string;
      };
      const { claim, pendingTransfer } = mcmsStore.transferClaimToBranch(
        session.user,
        req.params.ref,
        {
          targetBranchId: String(body.targetBranchId || ''),
          reason:
            typeof body.reason === 'string'
              ? body.reason
              : typeof body.note === 'string'
              ? body.note
              : undefined,
        }
      );
      if (!(await flushPersistence(res))) return;
      return res.json({
        claim: mcmsStore.projectClaimForStaffUser(session.user, claim),
        pendingTransfer,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to submit claim file transfer request.';
      const status =
        msg.startsWith('Access denied:') ||
        msg.startsWith('Auditor accounts') ||
        msg.startsWith('Assigned-only Surveyor')
          ? 403
          : msg.includes('not found')
          ? 404
          : 400;
      return res.status(status).json({ error: msg });
    }
  });

  // Approve or Reject Pending Claim File Transfer (Claim Manager only)
  app.post('/api/portal/claims/:ref/transfer-branch/decision', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Only internal staff members can review claim file transfers.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only perform tasks under the System Administrator menu.',
      });
    }
    try {
      const body = (req.body || {}) as {
        decision?: string;
        note?: string;
        reason?: string;
      };
      const decision = body.decision === 'reject' ? 'reject' : 'approve';
      const { claim, transfer, pendingTransfer } =
        mcmsStore.reviewClaimBranchTransfer(session.user, req.params.ref, {
          decision,
          note:
            typeof body.note === 'string'
              ? body.note
              : typeof body.reason === 'string'
              ? body.reason
              : undefined,
        });
      if (!(await flushPersistence(res))) return;
      return res.json({
        claim: mcmsStore.projectClaimForStaffUser(session.user, claim),
        ...(transfer ? { transfer } : {}),
        ...(pendingTransfer ? { pendingTransfer } : {}),
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to review claim file transfer request.';
      const status =
        msg.startsWith('Access denied:') ||
        msg.startsWith('Auditor accounts')
          ? 403
          : msg.includes('not found')
          ? 404
          : 400;
      return res.status(status).json({ error: msg });
    }
  });

  // Inter-Branch Document Transfers (Police Report & Driving License)
  app.get('/api/portal/branch-transfers', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({ error: 'Staff portal access required.' });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only access tasks under the System Administrator menu.',
      });
    }
    return res.json({
      transfers: mcmsStore.getBranchTransfersForUser(session.user),
      claimTransfers: mcmsStore.getClaimBranchTransfersForUser(session.user),
      pendingClaimTransfers: mcmsStore.getPendingClaimBranchTransfersForUser(session.user),
    });
  });

  app.post('/api/portal/branch-transfers', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Only internal staff members can send inter-branch files.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only perform tasks under the System Administrator menu.',
      });
    }
    try {
      const body = (req.body || {}) as {
        fromBranchId?: string;
        targetBranchId?: string;
        targetRole?: string;
        claimRef?: string;
        claimNumber?: string;
        plateNumber?: string;
        insuredName?: string;
        driverName?: string;
        notes?: string;
        policeReportFile?: unknown;
        policeReportAccountableParty?: unknown;
        policeReportThirdPartyDamageDetails?: unknown;
        drivingLicenseFile?: unknown;
      };
      const transfer = mcmsStore.createBranchTransfer(session.user, {
        fromBranchId: body.fromBranchId,
        targetBranchId: String(body.targetBranchId || ''),
        targetRole: body.targetRole,
        claimRef: body.claimRef,
        claimNumber: body.claimNumber,
        plateNumber: body.plateNumber,
        insuredName: body.insuredName,
        driverName: body.driverName,
        notes: body.notes,
        policeReportFile: body.policeReportFile,
        policeReportAccountableParty: body.policeReportAccountableParty,
        policeReportThirdPartyDamageDetails: body.policeReportThirdPartyDamageDetails,
        drivingLicenseFile: body.drivingLicenseFile,
      });
      if (!(await flushPersistence(res))) return;
      return res.status(201).json({ transfer });
    } catch (err) {
      return res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to send inter-branch files.',
      });
    }
  });

  app.post('/api/portal/branch-transfers/:id/decision', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Only internal staff members can accept or decline inter-branch files.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only perform tasks under the System Administrator menu.',
      });
    }
    if (isAuditorRole(session.user.roles)) {
      return res.status(403).json({
        error: 'Auditor accounts have read-only access.',
      });
    }
    const {
      decision,
      note,
      claimRef,
      policeReportAccountableParty,
      policeReportThirdPartyDamageDetails,
    } = (req.body || {}) as {
      decision?: string;
      note?: string;
      claimRef?: string;
      policeReportAccountableParty?: unknown;
      policeReportThirdPartyDamageDetails?: unknown;
    };
    if (decision !== 'accept' && decision !== 'reject') {
      return res.status(400).json({
        error: 'Decision must be either "accept" or "reject".',
      });
    }
    try {
      const transfer = mcmsStore.decideBranchTransfer(
        session.user,
        req.params.id,
        decision,
        note,
        claimRef,
        policeReportAccountableParty,
        policeReportThirdPartyDamageDetails
      );
      if (!(await flushPersistence(res))) return;
      return res.json({
        transfer,
        ...(transfer.attachedClaimRef ? { attachedClaimRef: transfer.attachedClaimRef } : {}),
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to record branch transfer decision.';
      const status =
        msg.startsWith('Access denied:') ||
        msg.startsWith('Only authorized staff in the target branch')
          ? 403
          : msg.includes('not found')
          ? 404
          : 400;
      return res.status(status).json({ error: msg });
    }
  });

  app.get('/api/portal/recovery-collection', (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Recovery Collection is available to internal staff accounts only.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only access tasks under the System Administrator menu.',
      });
    }
    const rawStatus =
      req.query.status === 'ready_for_transfer' ||
      req.query.status === 'transferred' ||
      req.query.status === 'in_collection' ||
      req.query.status === 'settled'
        ? req.query.status
        : 'all';
    const rawBranchId =
      typeof req.query.branchId === 'string' ? req.query.branchId : 'All';
    const rawSearch =
      typeof req.query.search === 'string' ? req.query.search : '';

    return res.json(
      mcmsStore.getRecoveryCollectionForUser(session.user, {
        status: rawStatus,
        branchId: rawBranchId,
        search: rawSearch,
      })
    );
  });

  app.post('/api/portal/recovery-collection/:ref/transfer', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Only internal staff accounts can transfer Recovery Collection cases.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only perform tasks under the System Administrator menu.',
      });
    }
    try {
      const body = (req.body || {}) as {
        toBranchId?: string;
        assignedCollectorUserId?: string;
        responsibleParty?: string;
        thirdPartyPlate?: string;
        thirdPartyInsurer?: string;
        amountETB?: number;
        note?: string;
      };
      const claim = mcmsStore.transferRecoveryCollectionClaim(
        session.user,
        req.params.ref,
        {
          toBranchId: String(body.toBranchId || ''),
          assignedCollectorUserId: body.assignedCollectorUserId,
          responsibleParty: body.responsibleParty,
          thirdPartyPlate: body.thirdPartyPlate,
          thirdPartyInsurer: body.thirdPartyInsurer,
          amountETB: body.amountETB,
          note: body.note,
        }
      );
      if (!(await flushPersistence(res))) return;
      return res.json({ claim });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to transfer Recovery Collection case.';
      const status = msg.startsWith('Access denied:')
        ? 403
        : msg.includes('not found')
        ? 404
        : 400;
      return res.status(status).json({ error: msg });
    }
  });

  app.post('/api/portal/recovery-collection/:ref/collect', async (req, res) => {
    const session = requireAuth(req, res);
    if (!session) return;
    if (session.user.portalType !== 'staff') {
      return res.status(403).json({
        error: 'Only internal staff accounts can record Recovery Collection payments.',
      });
    }
    if (mcmsStore.isAdminUser(session.user)) {
      return res.status(403).json({
        error: 'System Administration accounts may only perform tasks under the System Administrator menu.',
      });
    }
    try {
      const body = (req.body || {}) as {
        paymentAmountETB?: number;
        paymentDate?: string;
        receiptRef?: string;
        amountETB?: number;
        responsibleParty?: string;
        thirdPartyPlate?: string;
        thirdPartyInsurer?: string;
        status?: 'Open' | 'In Collection' | 'Settled';
        note?: string;
      };
      const claim = mcmsStore.recordRecoveryCollectionPayment(
        session.user,
        req.params.ref,
        body
      );
      if (!(await flushPersistence(res))) return;
      return res.json({ claim });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to update Recovery Collection record.';
      const status = msg.startsWith('Access denied:')
        ? 403
        : msg.includes('not found')
        ? 404
        : 400;
      return res.status(status).json({ error: msg });
    }
  });

  // Vite dev middleware or static dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MCMS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
