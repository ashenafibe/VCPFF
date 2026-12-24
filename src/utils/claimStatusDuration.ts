import type {
  ClaimOverallStatus,
  ClaimRecord,
  ClaimStatusHistoryEntry,
} from '../types/claim.ts';
import type { ExtendedClaimRecord } from '../types/portal.ts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/;

export function parseMcmsTimestampMs(raw?: string | null): number | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  const match = TIMESTAMP_RE.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hasTime = match[4] !== undefined && match[5] !== undefined;
    const hour = hasTime ? Number(match[4]) : 0;
    const minute = hasTime ? Number(match[5]) : 0;
    const second = match[6] ? Number(match[6]) : 0;

    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day) &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31
    ) {
      const utcMs = Date.UTC(year, month - 1, day, hour, minute, second);
      if (!Number.isNaN(utcMs)) {
        return utcMs;
      }
    }
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

function pickLatestTimestamp(
  ...candidates: Array<string | undefined | null>
): string | undefined {
  let bestStr: string | undefined;
  let bestMs = -Infinity;

  for (const candidate of candidates) {
    const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
    if (!trimmed) continue;
    const ms = parseMcmsTimestampMs(trimmed);
    if (ms !== null && ms >= bestMs) {
      bestMs = ms;
      bestStr = trimmed;
    }
  }

  return bestStr;
}

export function inferClaimStatusUpdatedAt(
  claim: Partial<ExtendedClaimRecord> &
    Pick<ClaimRecord, 'status' | 'submittedAt'>
): string {
  const milestoneDates = (claim.milestones || [])
    .filter((m) => m.state === 'completed' || m.state === 'active')
    .map((m) => m.updatedAt);
  const latestMilestoneAt = pickLatestTimestamp(...milestoneDates);
  const latestDispatchAt = pickLatestTimestamp(
    ...(claim.clientAssessmentDispatches || []).map((d) => d.sentAt)
  );
  const latestWorkOrderAt = pickLatestTimestamp(
    ...(claim.workOrders || []).map((w) => w.commencementDate),
    claim.workOrder?.commencementDate
  );

  switch (claim.status) {
    case 'Open':
      return claim.submittedAt;
    case 'In Progress':
      return (
        pickLatestTimestamp(
          claim.claimNumberAssignedAt,
          claim.policyVerifiedAt,
          claim.assignedSurveyorAt,
          claim.towingRequest?.requestDate,
          claim.handoverDetails?.updatedAt,
          latestMilestoneAt
        ) || claim.submittedAt
      );
    case 'Pending Approval':
      return (
        pickLatestTimestamp(
          claim.jointInvoice?.submittedAt,
          claim.workOrder?.commencementDate,
          claim.bidCommittee?.preparedAt,
          claim.preliminaryReport?.preparedAt,
          claim.assessmentRequestModifiedAt,
          claim.underwritingDetails?.updatedAt,
          claim.pendingPoliceReport?.submittedAt,
          claim.drivingLicenseFile?.submittedAt,
          latestMilestoneAt
        ) || claim.submittedAt
      );
    case 'Pending Client Action':
      return (
        pickLatestTimestamp(
          latestDispatchAt,
          claim.preliminaryReport?.approvedAt,
          latestMilestoneAt
        ) || claim.submittedAt
      );
    case 'Pending Garage Action':
      return (
        pickLatestTimestamp(
          latestWorkOrderAt,
          claim.bidApprovedAt,
          claim.jointInvoice?.approvedAt,
          latestMilestoneAt
        ) || claim.submittedAt
      );
    case 'Pending Release':
      return (
        pickLatestTimestamp(
          claim.releaseRequest?.preparedAt,
          claim.releaseRequest?.requestDate,
          latestMilestoneAt
        ) || claim.submittedAt
      );
    case 'Released':
      return (
        pickLatestTimestamp(
          claim.workOrder?.vehicleReleasedAt,
          claim.releaseRequest?.preparedAt,
          latestMilestoneAt
        ) || claim.submittedAt
      );
    case 'Closed':
      return (
        pickLatestTimestamp(
          claim.workOrder?.vehicleReleasedAt,
          claim.releaseRequest?.preparedAt,
          latestMilestoneAt
        ) || claim.submittedAt
      );
    default:
      return claim.submittedAt;
  }
}

export function reconcileClaimStatusTimestamp(
  claim: ExtendedClaimRecord,
  timestamp: string
): boolean {
  let changed = false;

  if (!claim.statusUpdatedAt) {
    const inferred =
      inferClaimStatusUpdatedAt(claim) || claim.submittedAt || timestamp;
    claim.statusUpdatedAt = inferred;
    claim.lastTrackedStatus = claim.status;
    if (!Array.isArray(claim.statusHistory) || claim.statusHistory.length === 0) {
      claim.statusHistory = [
        {
          status: claim.status,
          enteredAt: inferred,
        },
      ];
    }
    return true;
  }

  if (!claim.lastTrackedStatus) {
    claim.lastTrackedStatus = claim.status;
    if (!Array.isArray(claim.statusHistory) || claim.statusHistory.length === 0) {
      claim.statusHistory = [
        {
          status: claim.status,
          enteredAt: claim.statusUpdatedAt,
        },
      ];
    }
    changed = true;
  } else if (claim.lastTrackedStatus !== claim.status) {
    const history: ClaimStatusHistoryEntry[] = Array.isArray(
      claim.statusHistory
    )
      ? claim.statusHistory
      : [
          {
            status: claim.lastTrackedStatus,
            enteredAt: claim.statusUpdatedAt,
          },
        ];

    const lastEntry = history[history.length - 1];
    if (lastEntry && !lastEntry.exitedAt) {
      lastEntry.exitedAt = timestamp;
    }

    history.push({
      status: claim.status,
      enteredAt: timestamp,
    });

    claim.statusHistory = history;
    claim.statusUpdatedAt = timestamp;
    claim.lastTrackedStatus = claim.status;
    changed = true;
  }

  return changed;
}

export function formatStatusDays(
  days: number,
  lang: 'en' | 'am' | 'om' = 'en'
): string {
  const safeDays = Math.max(0, Math.floor(days));
  if (lang === 'am') {
    return `${safeDays} ${safeDays === 1 ? 'ቀን' : 'ቀናት'}`;
  }
  if (lang === 'om') {
    return `guyyaa ${safeDays}`;
  }
  return `${safeDays} ${safeDays === 1 ? 'day' : 'days'}`;
}

export interface ClaimStatusDurationInfo {
  days: number;
  enteredAt: string;
  label: string;
  compactLabel: string;
  toneClass: string;
  isTerminal: boolean;
}

export function getClaimStatusDuration(
  claim: Partial<ExtendedClaimRecord> &
    Pick<ClaimRecord, 'status' | 'submittedAt'>,
  lang: 'en' | 'am' | 'om' = 'en',
  nowMs: number = Date.now()
): ClaimStatusDurationInfo {
  const enteredAt =
    claim.statusUpdatedAt ||
    inferClaimStatusUpdatedAt(claim) ||
    claim.submittedAt ||
    '';
  const enteredMs = parseMcmsTimestampMs(enteredAt);
  const days =
    enteredMs !== null
      ? Math.max(0, Math.floor((nowMs - enteredMs) / MS_PER_DAY))
      : 0;
  const isTerminal =
    claim.status === 'Closed' || claim.status === 'Released';

  const toneClass = isTerminal
    ? 'border-slate-200 bg-slate-100 text-slate-700'
    : days >= 7
    ? 'border-rose-200 bg-rose-50 text-rose-800'
    : days >= 3
    ? 'border-amber-200 bg-amber-50 text-amber-800'
    : 'border-slate-200 bg-slate-100 text-slate-700';

  return {
    days,
    enteredAt,
    label: formatStatusDays(days, lang),
    compactLabel: lang === 'en' ? `${days}d` : formatStatusDays(days, lang),
    toneClass,
    isTerminal,
  };
}

export interface ClaimNotificationAgeInfo {
  days: number;
  notificationDate: string;
  label: string;
  compactLabel: string;
  isClosed: boolean;
}

export function getDaysFromNotificationDate(
  claim: Partial<ExtendedClaimRecord> &
    Pick<ClaimRecord, 'status' | 'submittedAt'>,
  lang: 'en' | 'am' | 'om' = 'en',
  nowMs: number = Date.now()
): ClaimNotificationAgeInfo {
  const rawNotificationDate =
    claim.form?.notificationDate?.trim() || claim.submittedAt || '';
  const startMs =
    parseMcmsTimestampMs(rawNotificationDate) ??
    parseMcmsTimestampMs(claim.submittedAt) ??
    nowMs;

  let endMs = nowMs;
  const isClosed = claim.status === 'Closed';
  if (isClosed) {
    const closedHistoryEntry = Array.isArray(claim.statusHistory)
      ? [...claim.statusHistory].reverse().find((h) => h.status === 'Closed')
      : undefined;
    const closedStr =
      closedHistoryEntry?.enteredAt ||
      claim.statusUpdatedAt ||
      inferClaimStatusUpdatedAt(claim);
    const parsedClosed = parseMcmsTimestampMs(closedStr);
    if (parsedClosed !== null && parsedClosed >= startMs) {
      endMs = parsedClosed;
    }
  }

  const days = Math.max(0, Math.floor((endMs - startMs) / MS_PER_DAY));
  return {
    days,
    notificationDate: rawNotificationDate,
    label: formatStatusDays(days, lang),
    compactLabel: lang === 'en' ? `${days}d` : formatStatusDays(days, lang),
    isClosed,
  };
}

export interface WorkflowStageDurationItem {
  id: string;
  label: string;
  enteredAt?: string;
  days: number;
  labelDays: string;
  compactDays: string;
  state: 'completed' | 'active' | 'pending';
}

export function getClaimWorkflowStageDurations(
  claim: ExtendedClaimRecord,
  lang: 'en' | 'am' | 'om' = 'en',
  nowMs: number = Date.now()
): WorkflowStageDurationItem[] {
  const isNonDrivable = claim.form?.drivableStatus !== 'drivable';
  const isJoint =
    (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';

  const notifAt = claim.form?.notificationDate || claim.submittedAt;
  const regAt = claim.claimNumberAssignedAt;
  const verAt =
    claim.policyVerifiedAt ||
    (claim.policyVerificationStatus === 'Verified'
      ? claim.underwritingDetails?.updatedAt
      : undefined);
  const towingReqAt = claim.towingRequest?.preparedAt || claim.towingRequest?.requestDate;
  const towingAssignedAt =
    claim.towingRequest?.assignedCraneDate ||
    (claim.towingProvider ? claim.towingRequest?.approvedAt : undefined) ||
    claim.towingRequest?.approvedAt;
  const handoverAt = claim.handoverDetails?.updatedAt;
  const policeLicenseAt =
    pickLatestTimestamp(
      claim.receivedPoliceReportFile?.uploadedAt,
      claim.drivingLicenseFile?.submittedAt
    ) ||
    claim.receivedPoliceReportFile?.receivedDate ||
    claim.policeReportRequest?.verifiedAt;
  const assessReqAt =
    claim.assessmentRequestApprovedAt ||
    claim.assessmentRequests?.[0]?.approvedAt ||
    claim.assessmentRequests?.[0]?.preparedAt;
  const prelimAt =
    claim.preliminaryReport?.approvedAt ||
    claim.preliminaryReport?.verifiedAt ||
    claim.preliminaryReport?.preparedAt;
  const bidOrInvoiceAt = isJoint
    ? claim.jointInvoice?.approvedAt || claim.jointInvoice?.submittedAt
    : claim.tenderAnalysis?.preparedAt ||
      claim.bidApprovedAt ||
      claim.sealedBidResult?.submittedAt;
  const workOrderAt =
    claim.workOrder?.commencementDate ||
    claim.workOrder?.vehicleReleasedAt ||
    claim.workOrder?.finalInspectionResult
      ? claim.workOrder?.commencementDate
      : undefined;
  const releaseAt =
    claim.workOrder?.vehicleReleasedAt ||
    claim.releaseRequest?.approvedAt ||
    claim.releaseRequest?.preparedAt;
  const closedAt =
    claim.status === 'Closed'
      ? (claim.statusHistory || [])
          .slice()
          .reverse()
          .find((h) => h.status === 'Closed')?.enteredAt || claim.statusUpdatedAt
      : undefined;

  const rawStages: Array<{ id: string; label: string; at?: string }> = [
    { id: 'notification', label: 'Notification', at: notifAt },
    { id: 'registration', label: 'Registration', at: regAt },
    { id: 'verification', label: 'Verification', at: verAt },
    ...(isNonDrivable
      ? [
          { id: 'towing_req', label: 'Towing Request', at: towingReqAt },
          { id: 'towing_assigned', label: 'Towing Assigned', at: towingAssignedAt },
          { id: 'handover', label: 'Handover', at: handoverAt },
        ]
      : []),
    { id: 'police_license', label: 'Police & Licence', at: policeLicenseAt },
    { id: 'assessment_request', label: 'Assessment Req.', at: assessReqAt },
    { id: 'preliminary', label: 'Preliminary Report', at: prelimAt },
    {
      id: 'bid_or_invoice',
      label: isJoint ? 'Joint Invoice' : 'Bidding & Tender',
      at: bidOrInvoiceAt,
    },
    { id: 'work_order', label: 'Work Order', at: workOrderAt },
    { id: 'release', label: 'Release', at: releaseAt },
    ...(claim.status === 'Closed'
      ? [{ id: 'closed', label: 'Closed', at: closedAt }]
      : []),
  ];

  // For each stage that has started, duration runs until the next started stage's timestamp (or nowMs if active)
  const items: WorkflowStageDurationItem[] = rawStages.map((stage, idx) => {
    const startMs = parseMcmsTimestampMs(stage.at);
    if (startMs === null) {
      return {
        id: stage.id,
        label: stage.label,
        days: 0,
        labelDays: '—',
        compactDays: '—',
        state: 'pending',
      };
    }

    let nextStartedMs: number | null = null;
    for (let j = idx + 1; j < rawStages.length; j += 1) {
      const candidateMs = parseMcmsTimestampMs(rawStages[j].at);
      if (candidateMs !== null) {
        nextStartedMs = candidateMs;
        break;
      }
    }

    const isLatestStarted = nextStartedMs === null;
    const endMs = isLatestStarted
      ? claim.status === 'Closed' && stage.id === 'closed'
        ? startMs
        : nowMs
      : Math.max(startMs, nextStartedMs!);
    const days = Math.max(0, Math.floor((endMs - startMs) / MS_PER_DAY));
    const state: 'completed' | 'active' =
      isLatestStarted && claim.status !== 'Closed' ? 'active' : 'completed';

    return {
      id: stage.id,
      label: stage.label,
      enteredAt: stage.at,
      days,
      labelDays: formatStatusDays(days, lang),
      compactDays: lang === 'en' ? `${days}d` : formatStatusDays(days, lang),
      state,
    };
  });

  return items;
}

export interface ClaimStatusHistoryDurationItem {
  status: ClaimOverallStatus;
  enteredAt: string;
  exitedAt?: string;
  days: number;
  label: string;
  compactLabel: string;
  isCurrent: boolean;
}

export function getClaimStatusHistoryDurations(
  claim: Partial<ExtendedClaimRecord> &
    Pick<ClaimRecord, 'status' | 'submittedAt'>,
  lang: 'en' | 'am' | 'om' = 'en',
  nowMs: number = Date.now()
): ClaimStatusHistoryDurationItem[] {
  const history: ClaimStatusHistoryEntry[] =
    Array.isArray(claim.statusHistory) && claim.statusHistory.length > 0
      ? claim.statusHistory
      : [
          {
            status: claim.status,
            enteredAt:
              claim.statusUpdatedAt ||
              inferClaimStatusUpdatedAt(claim) ||
              claim.submittedAt,
          },
        ];

  return history.map((entry, idx) => {
    const startMs = parseMcmsTimestampMs(entry.enteredAt) ?? nowMs;
    const isLast = idx === history.length - 1;
    const nextEntry = !isLast ? history[idx + 1] : undefined;
    const endStr = entry.exitedAt || nextEntry?.enteredAt;
    const endMs = endStr
      ? parseMcmsTimestampMs(endStr) ?? nowMs
      : isLast && claim.status === 'Closed'
      ? startMs
      : nowMs;
    const days = Math.max(0, Math.floor((Math.max(startMs, endMs) - startMs) / MS_PER_DAY));
    return {
      status: entry.status,
      enteredAt: entry.enteredAt,
      exitedAt: entry.exitedAt,
      days,
      label: formatStatusDays(days, lang),
      compactLabel: lang === 'en' ? `${days}d` : formatStatusDays(days, lang),
      isCurrent: isLast && !entry.exitedAt,
    };
  });
}

export interface VehicleGarageDurationInfo {
  days: number;
  startDate: string;
  endDate?: string;
  label: string;
  compactLabel: string;
  isOngoing: boolean;
}

export function getVehicleDaysInGarage(
  startDate?: string,
  releasedOrDoneDate?: string,
  isStillInGarage: boolean = true,
  lang: 'en' | 'am' | 'om' = 'en',
  nowMs: number = Date.now()
): VehicleGarageDurationInfo {
  const cleanStart = String(startDate || '').trim();
  const startMs = parseMcmsTimestampMs(cleanStart);
  if (startMs === null) {
    return {
      days: 0,
      startDate: cleanStart,
      endDate: releasedOrDoneDate,
      label: '—',
      compactLabel: '—',
      isOngoing: isStillInGarage,
    };
  }
  const cleanEnd = String(releasedOrDoneDate || '').trim();
  const endMs =
    !isStillInGarage && cleanEnd
      ? parseMcmsTimestampMs(cleanEnd) ?? nowMs
      : nowMs;
  const days = Math.max(0, Math.floor((Math.max(startMs, endMs) - startMs) / MS_PER_DAY));
  return {
    days,
    startDate: cleanStart,
    endDate: cleanEnd || undefined,
    label: formatStatusDays(days, lang),
    compactLabel: lang === 'en' ? `${days}d` : formatStatusDays(days, lang),
    isOngoing: isStillInGarage,
  };
}

