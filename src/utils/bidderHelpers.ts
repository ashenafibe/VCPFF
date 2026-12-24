import {
  ExtendedClaimRecord,
  PortalUserPublic,
  SurveyorOption,
} from '../types/portal';

export const SURVEYOR_BIDDER_PREFIX = 'surveyor:';
export const GENERIC_SURVEYOR_BIDDER_ID = 'bidder-surveyor';

export function isSurveyorBidderId(bidderId: string): boolean {
  return (
    bidderId === GENERIC_SURVEYOR_BIDDER_ID ||
    bidderId.startsWith(SURVEYOR_BIDDER_PREFIX)
  );
}

export function toSurveyorBidderId(userId: string): string {
  return `${SURVEYOR_BIDDER_PREFIX}${userId}`;
}

export function extractSurveyorUserId(bidderId: string): string | null {
  if (!bidderId.startsWith(SURVEYOR_BIDDER_PREFIX)) return null;
  const uid = bidderId.slice(SURVEYOR_BIDDER_PREFIX.length).trim();
  return uid || null;
}

export function getDefaultSurveyorBidderId(
  claim?: Pick<ExtendedClaimRecord, 'assignedSurveyorId'> | null
): string {
  return claim?.assignedSurveyorId
    ? toSurveyorBidderId(claim.assignedSurveyorId)
    : GENERIC_SURVEYOR_BIDDER_ID;
}

export function getEffectiveRosterBidderIds(
  claim: Pick<
    ExtendedClaimRecord,
    'assignedSurveyorId' | 'invitedGarageIds' | 'bids'
  >,
  includeDefaultSurveyor = true
): string[] {
  const baseIds = Array.from(
    new Set([
      ...(claim.invitedGarageIds || []),
      ...(claim.bids || []).map((b) => b.garageId),
    ])
  );
  const hasSurveyor = baseIds.some(isSurveyorBidderId);
  if (includeDefaultSurveyor && !hasSurveyor) {
    baseIds.unshift(getDefaultSurveyorBidderId(claim));
  }
  const surveyorIds = baseIds.filter(isSurveyorBidderId);
  const garageIds = baseIds.filter((id) => !isSurveyorBidderId(id));
  return [...surveyorIds, ...garageIds];
}

export interface ResolvedBidderInfo {
  id: string;
  name: string;
  isSurveyor: boolean;
  subtitle?: string;
  location?: string;
  vehicleTypeServiced?: string;
}

export function resolveBidderDisplay(
  bidderId: string,
  garages: PortalUserPublic[] = [],
  surveyors: SurveyorOption[] = [],
  claim?: ExtendedClaimRecord
): ResolvedBidderInfo {
  const receipt = claim?.sealedBidReceipts?.find((r) => r.garageId === bidderId);
  const bid = claim?.bids.find((b) => b.garageId === bidderId);

  if (isSurveyorBidderId(bidderId)) {
    const uid = extractSurveyorUserId(bidderId);
    const matchedSurveyor = uid
      ? surveyors.find((s) => s.id === uid)
      : undefined;
    const assignedName =
      uid && claim?.assignedSurveyorId === uid
        ? claim.assignedSurveyorName
        : undefined;
    const surveyorFullName = matchedSurveyor?.fullName || assignedName;
    const displayName =
      bidderId === GENERIC_SURVEYOR_BIDDER_ID
        ? 'Surveyor'
        : surveyorFullName
        ? `Surveyor (${surveyorFullName})`
        : bid?.garageName || receipt?.garageName || 'Surveyor';

    const subtitleParts = [
      matchedSurveyor?.employeeId,
      matchedSurveyor?.username,
      !matchedSurveyor && assignedName ? 'Assigned Surveyor' : undefined,
      !matchedSurveyor && !assignedName ? 'Internal Technical Survey' : undefined,
    ].filter(Boolean);

    return {
      id: bidderId,
      name: displayName,
      isSurveyor: true,
      subtitle: subtitleParts.join(' · ') || 'Technical Survey Unit',
    };
  }

  const g = garages.find((item) => item.garageId === bidderId);
  return {
    id: bidderId,
    name:
      bid?.garageName ||
      g?.garageName ||
      g?.fullName ||
      receipt?.garageName ||
      bidderId,
    isSurveyor: false,
    subtitle: [g?.garageLocation, g?.vehicleTypeServiced]
      .filter(Boolean)
      .join(' · '),
    location: g?.garageLocation,
    vehicleTypeServiced: g?.vehicleTypeServiced,
  };
}

export interface SelectableSurveyorBidder {
  id: string;
  name: string;
  subtitle: string;
  isAssigned: boolean;
}

export function getSelectableSurveyorBidders(
  surveyors: SurveyorOption[],
  claim?: ExtendedClaimRecord | null
): SelectableSurveyorBidder[] {
  const list: SelectableSurveyorBidder[] = [];
  const seen = new Set<string>();

  // Put assigned surveyor first if present on the claim
  if (claim?.assignedSurveyorId) {
    const assignedOption = surveyors.find(
      (s) => s.id === claim.assignedSurveyorId
    );
    const bidId = toSurveyorBidderId(claim.assignedSurveyorId);
    seen.add(bidId);
    const fullName =
      assignedOption?.fullName || claim.assignedSurveyorName || 'Assigned Surveyor';
    list.push({
      id: bidId,
      name: `Surveyor (${fullName})`,
      subtitle: [
        'Assigned Surveyor',
        assignedOption?.employeeId,
        assignedOption?.username || claim.assignedSurveyorUsername,
      ]
        .filter(Boolean)
        .join(' · '),
      isAssigned: true,
    });
  }

  for (const s of surveyors) {
    const bidId = toSurveyorBidderId(s.id);
    if (seen.has(bidId)) continue;
    seen.add(bidId);
    list.push({
      id: bidId,
      name: `Surveyor (${s.fullName})`,
      subtitle: [s.roles.join(', '), s.employeeId, s.username]
        .filter(Boolean)
        .join(' · '),
      isAssigned: false,
    });
  }

  // Always allow a general Surveyor entry if no specific surveyor users exist yet,
  // or if it is already part of the claim's invited list
  const hasGenericAlready = (claim?.invitedGarageIds || []).includes(
    GENERIC_SURVEYOR_BIDDER_ID
  );
  if (list.length === 0 || hasGenericAlready) {
    list.push({
      id: GENERIC_SURVEYOR_BIDDER_ID,
      name: 'Surveyor',
      subtitle: claim?.assignedSurveyorName
        ? `Technical Estimate · ${claim.assignedSurveyorName}`
        : 'Internal Technical Survey Estimate',
      isAssigned: false,
    });
  }

  return list;
}

export function sanitizeDecimalAmountInput(raw: string): string {
  const cleaned = raw.replace(/,/g, '').replace(/[^\d.]/g, '');
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx === -1) return cleaned;
  return (
    cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, '')
  );
}

export function sanitizePositiveIntInput(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

export function formatBirrAmount(value?: number | null): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0.00';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseFormattedCurrencyInput(raw: string): number {
  const cleaned = String(raw || '').replace(/,/g, '').trim();
  if (!cleaned) return Number.NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : Number.NaN;
}

export function formatCurrencyForInput(value?: string | number | null): string {
  if (value === undefined || value === null || value === '') return '';
  const num =
    typeof value === 'number' ? value : parseFormattedCurrencyInput(value);
  if (!Number.isFinite(num) || num < 0) return '';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatLiveCurrencyInput(raw: string): string {
  const cleaned = sanitizeDecimalAmountInput(raw);
  if (!cleaned) return '';
  const dotIdx = cleaned.indexOf('.');
  const rawInt = dotIdx === -1 ? cleaned : cleaned.slice(0, dotIdx);
  const trimmedInt = rawInt.replace(/^0+(?=\d)/, '');
  const formattedInt = trimmedInt
    ? Number(trimmedInt).toLocaleString('en-US')
    : '0';
  if (dotIdx === -1) return formattedInt;
  const decPart = cleaned.slice(dotIdx + 1).slice(0, 2);
  return `${formattedInt}.${decPart}`;
}

