import type { BranchInfo } from '../types/claim.ts';
import type {
  ClaimAssessmentRequestRecord,
  ExtendedClaimRecord,
} from '../types/portal.ts';

export interface PreliminaryAssessmentTitleContext {
  hasSentRequest: boolean;
  requestId?: string;
  partyType?: 'Insured' | 'Third Party';
  damagedItemLabel?: string;
  plateNumber?: string;
  assessmentType?: 'Joint' | 'Non-Joint';
  senderBranchName?: string;
  preparedByName?: string;
  contextLabel?: string;
}

function getPrimarySentAssessmentRequest(
  claim: ExtendedClaimRecord
): ClaimAssessmentRequestRecord | undefined {
  if (Array.isArray(claim.assessmentRequests) && claim.assessmentRequests.length > 0) {
    return claim.assessmentRequests[0];
  }
  return undefined;
}

function findOwningBranchAtTimestamp(
  claim: ExtendedClaimRecord,
  isoOrEatTimestamp: string | undefined,
  branches: BranchInfo[]
): string | undefined {
  const history = claim.branchTransferHistory;
  if (!Array.isArray(history) || history.length === 0 || !isoOrEatTimestamp) {
    return undefined;
  }
  const targetMs = Date.parse(isoOrEatTimestamp);
  if (!Number.isFinite(targetMs)) return undefined;

  // History entries are newest-first or arbitrary order; sort chronologically ascending.
  const sorted = [...history].sort(
    (a, b) => (Date.parse(a.transferredAt) || 0) - (Date.parse(b.transferredAt) || 0)
  );
  for (const entry of sorted) {
    const tMs = Date.parse(entry.transferredAt);
    if (Number.isFinite(tMs) && tMs >= targetMs) {
      return entry.fromBranchName;
    }
  }
  const latest = sorted[sorted.length - 1];
  return latest?.toBranchName || branches.find((b) => b.id === claim.form.branchId)?.name;
}

export function resolveAssessmentRequestSenderBranchName(
  claim: ExtendedClaimRecord,
  request: ClaimAssessmentRequestRecord | undefined,
  branches: BranchInfo[] = []
): string {
  if (request?.preparedByBranchName?.trim()) {
    return request.preparedByBranchName.trim();
  }
  if (request?.preparedByBranchId?.trim()) {
    const matched = branches.find((b) => b.id === request.preparedByBranchId);
    if (matched?.name) return matched.name;
  }
  const historicalBranch = findOwningBranchAtTimestamp(
    claim,
    request?.preparedAt || claim.assessmentRequestApprovedAt,
    branches
  );
  if (historicalBranch) return historicalBranch;
  return (
    branches.find((b) => b.id === claim.form.branchId)?.name ||
    claim.branchName ||
    ''
  );
}

export function getPreliminaryAssessmentTitleContext(
  claim: ExtendedClaimRecord,
  branches: BranchInfo[] = []
): PreliminaryAssessmentTitleContext {
  const req = getPrimarySentAssessmentRequest(claim);
  const hasSentRequest = Boolean(
    req || (claim.assessmentRequestStatus && claim.assessmentRequestStatus !== 'None')
  );
  if (!hasSentRequest) {
    return { hasSentRequest: false };
  }

  const partyType = req?.partyType || claim.assessmentPartyType || 'Insured';
  const damagedItemLabel =
    req?.damagedItemLabel?.trim() ||
    (partyType === 'Third Party' ? 'Third Party Vehicle / Property' : 'Insured Vehicle');
  const plateNumber =
    req?.plateNumber?.trim() ||
    (partyType === 'Insured' ? claim.form.plateNumber?.trim() : undefined);
  const assessmentType =
    req?.assessmentType ||
    claim.assessmentType ||
    claim.preliminaryReport?.assessmentType;
  const senderBranchName = resolveAssessmentRequestSenderBranchName(
    claim,
    req,
    branches
  );
  const preparedByName = req?.preparedByName?.trim();

  const subjectPart = damagedItemLabel;
  const typePart = assessmentType ? `${assessmentType} Assessment` : undefined;
  const originPart = senderBranchName
    ? `Sent by ${senderBranchName}`
    : preparedByName
    ? `Sent by ${preparedByName}`
    : undefined;

  const detailSegments = [
    subjectPart,
    plateNumber && !subjectPart.includes(plateNumber) ? plateNumber : undefined,
    typePart,
    originPart,
  ].filter(Boolean);

  return {
    hasSentRequest: true,
    requestId: req?.id || 'AR-1',
    partyType,
    damagedItemLabel,
    plateNumber,
    assessmentType,
    senderBranchName: senderBranchName || undefined,
    preparedByName,
    contextLabel: detailSegments.join(' · '),
  };
}

export function formatPreliminarySurveyTitleEnglish(
  baseTitle: string,
  claim: ExtendedClaimRecord,
  branches: BranchInfo[] = []
): string {
  const cleanBase = baseTitle.trim();
  if (!cleanBase) return '';
  const ctx = getPreliminaryAssessmentTitleContext(claim, branches);
  if (!ctx.hasSentRequest || !ctx.contextLabel) {
    return cleanBase;
  }
  return `${cleanBase} — ${ctx.contextLabel}`;
}

export function formatPreliminaryReportDispatchTitle(
  claim: ExtendedClaimRecord,
  branches: BranchInfo[] = [],
  options?: { approved?: boolean }
): string {
  const base = options?.approved
    ? 'Preliminary Assessment Report (Approved)'
    : 'Preliminary Assessment Report';
  const ctx = getPreliminaryAssessmentTitleContext(claim, branches);
  if (!ctx.hasSentRequest || !ctx.contextLabel) {
    return base;
  }
  return `${base} — ${ctx.contextLabel}`;
}
