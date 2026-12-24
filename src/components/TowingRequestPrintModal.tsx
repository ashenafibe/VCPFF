import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Eye,
  FileText,
  Lock,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  PortalUserPublic,
  SiteBrandingSettings,
  TowingAccidentType,
  TowingAssignedCraneRecord,
  TowingCraneOwnership,
  TowingTrailerType,
  TowingVehicleCategory,
} from '../types/portal';
import {
  CalendarDateFormat,
  extractIsoDatePart,
  formatDateByPreference,
  formatNumericEcDate,
  normalizeCalendarDateFormat,
} from '../utils/ethiopianCalendar';
import {
  createMarkupPdfBlobUrl,
  downloadMarkupAsPdf,
  escapePdfHtml,
} from '../utils/pdfExport';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import {
  getEffectiveAssignedCranes,
  resolveMatchedRoleLabel,
} from '../utils/roleHelpers';
import { DualCalendarDateInput } from './DualCalendarDateInput';

export const DEFAULT_TOWING_ORG_AMHARIC = 'የኢትዮጵያ መድን ድርጅት';
export const DEFAULT_TOWING_TITLE_LINE_1 = 'የመጎተቻና ማንሻ አገልግሎት መጠየቂያ ቅጽ';
export const DEFAULT_TOWING_TITLE_LINE_2 = '';
export const DEFAULT_TOWING_FAX_LABEL = 'ሪከቨሪ ዋና ክፍል ፋክስ ቁጥር';
export const DEFAULT_TOWING_FAX_NUMBER = '0114- 39 25 43';
export const DEFAULT_TOWING_REQUESTER_SECTION_TITLE = 'በጠያቂው የሚሞላ';
export const DEFAULT_TOWING_RECOVERY_SECTION_TITLE = 'በሪከቨሪ ዋና ክፍል የሚሞላ';
export const DEFAULT_TOWING_REQUESTER_ROLE_CAPTION = '/ሊድ ክሌምስ ቲም/';
export const DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL =
  'የመጐተቻና ሪከቨሪ ሱፐርቫይዘር ስምና ፊርማ';
export const DEFAULT_TOWING_CITY = 'አዲስ አበባ';

const LEGACY_TOWING_TITLE_1 = 'የተጎዱ ተሽከርካሪዎች ጎታች መኪና';
const LEGACY_TOWING_TITLE_2 = 'መጠየቂያ ቅጽ';

export interface TowingRequestFillValues {
  organizationAmharicName: string;
  districtAmharicName: string;
  recoveryFaxNumber: string;
  mainBranchName: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat: CalendarDateFormat;
  insuredName: string;
  plateNumber: string;
  vehicleCategory: TowingVehicleCategory;
  vehicleCategoryOther: string;
  mainVehicleAxleCount: string;
  mainVehicleTireCount: string;
  trailerType: TowingTrailerType;
  trailerAxleCount: string;
  trailerTireCount: string;
  accidentType: TowingAccidentType;
  accidentDate: string;
  pickupLocation: string;
  destinationLocation: string;
  distanceFromAddisKm: string;
  siteTerrainCondition: string;
  tiresPresentAndCondition: string;
  forkliftRequired: string;
  cargoUnloadedStatus: string;
  policeTechnicalInspectionStatus: string;
  guardFeePaidStatus: string;
  handoverRepresentativeName: string;
  handoverWoreda: string;
  handoverKebele: string;
  handoverHouseNo: string;
  handoverPhone: string;
  investigatorName: string;
  investigatorDistrictBranch: string;
  requesterNameAndTitle: string;
  leadClaimsTeamName: string;
  recoveryReceivedDate: string;
  recoveryRegisterNo: string;
  assignedCranePlateNo: string;
  assignedCraneDate: string;
  craneOwnership: TowingCraneOwnership;
  craneOwnershipDetail: string;
  driverName: string;
  driverDate: string;
  driverPhone: string;
  driverSignatureDate: string;
  driverSignatureTime: string;
  assignedCranes: TowingAssignedCraneRecord[];
  recoverySupervisorName: string;
  towingProvider: string;
  cityLocation: string;
  vehicleType: string;
  contactPhone: string;
  notes: string;
}

export interface TowingRequestSheetData extends TowingRequestFillValues {
  organizationEnglishName: string;
  organizationShortName: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  showLogos: boolean;
  showRecoverySection: boolean;
  titleLine1Amharic: string;
  titleLine2Amharic: string;
  faxLabelAmharic: string;
  requesterSectionTitle: string;
  recoverySectionTitle: string;
  requesterRoleCaption: string;
  recoverySupervisorLabel: string;
  preparedByName: string;
  preparedByNameAmharic?: string;
  preparedByRole: string;
  preparedByTitleAmharic?: string;
  branchName: string;
  claimRef: string;
}

const TOWING_REQUEST_ROLES = [
  'Claim Adjuster',
  'Tower Supervisor',
];

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

function isSafeImageSource(url?: string): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return false;
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveTowingTitles(branding?: SiteBrandingSettings): {
  titleLine1: string;
  titleLine2: string;
} {
  const raw1 = branding?.towingRequestTitleLine1Amharic?.trim() || '';
  const raw2 = branding?.towingRequestTitleLine2Amharic?.trim() || '';
  if (!raw1 || raw1 === LEGACY_TOWING_TITLE_1) {
    return {
      titleLine1: DEFAULT_TOWING_TITLE_LINE_1,
      titleLine2:
        raw1 === LEGACY_TOWING_TITLE_1 && raw2 === LEGACY_TOWING_TITLE_2
          ? ''
          : raw2,
    };
  }
  return { titleLine1: raw1, titleLine2: raw2 };
}

export function resolveTowingLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const towingLogo = branding?.towingRequestLogoDataUrl?.trim();
  if (isSafeImageSource(towingLogo)) return towingLogo;
  const releaseLogo = branding?.releaseRequestLogoDataUrl?.trim();
  if (isSafeImageSource(releaseLogo)) return releaseLogo;
  const policeLogo = branding?.policeReportLogoDataUrl?.trim();
  if (isSafeImageSource(policeLogo)) return policeLogo;
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) return siteLogo;
  return undefined;
}

export function resolveTowingRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const rightLogo = branding?.towingRequestRightLogoDataUrl?.trim();
  if (isSafeImageSource(rightLogo)) return rightLogo;
  const releaseRight = branding?.releaseRequestRightLogoDataUrl?.trim();
  if (isSafeImageSource(releaseRight)) return releaseRight;
  return undefined;
}

export function formatTowingDateDisplay(
  rawDate: string,
  format: CalendarDateFormat
): string {
  const trimmed = (rawDate || '').trim();
  if (!trimmed) return '';
  const iso = extractIsoDatePart(trimmed);
  if (!iso) return trimmed;
  if (format === 'ec') {
    const ec = formatNumericEcDate(iso);
    return ec ? `${ec.replace(/\//g, '-')} ዓ.ም` : trimmed;
  }
  return formatDateByPreference(iso, format);
}

export function createInitialTowingFillValues(
  claim: ExtendedClaimRecord | null | undefined,
  user: PortalUserPublic,
  branches: BranchInfo[],
  branding?: SiteBrandingSettings
): TowingRequestFillValues {
  const saved = claim?.towingRequest;
  const requesterBranchId =
    saved?.requestedByBranchId ||
    (!saved ? user.branchId : undefined) ||
    claim?.form.branchId;
  const branch =
    branches.find((b) => b.id === requesterBranchId) ||
    branches.find((b) => b.id === user.branchId) ||
    branches.find((b) => b.id === claim?.form.branchId);
  const branchLabel = (
    saved?.requestedByBranchAmharicName?.trim() ||
    branch?.amharicName?.trim() ||
    saved?.requestedByBranchName?.trim() ||
    branch?.name?.trim() ||
    claim?.branchName ||
    ''
  ).trim();
  const defaultVehicleType = [claim?.form.vehicleMake, claim?.form.vehicleYear]
    .filter(Boolean)
    .join(' ')
    .trim();
  const rawCategory = saved?.vehicleCategory || '';
  const vehicleCategory: TowingVehicleCategory =
    rawCategory === 'dry_cargo' ||
    rawCategory === 'liquid' ||
    rawCategory === 'bus' ||
    rawCategory === 'other'
      ? rawCategory
      : '';
  const rawTrailer = saved?.trailerType || '';
  const trailerType: TowingTrailerType =
    rawTrailer === 'standard' || rawTrailer === 'lowbed' ? rawTrailer : '';
  const rawAccident = saved?.accidentType || '';
  const accidentType: TowingAccidentType =
    rawAccident === 'collision' ||
    rawAccident === 'overturn' ||
    rawAccident === 'fire'
      ? rawAccident
      : '';
  const rawOwnership = saved?.craneOwnership || '';
  const craneOwnership: TowingCraneOwnership =
    rawOwnership === 'rented' || rawOwnership === 'company' ? rawOwnership : '';

  const contactPhone = (
    saved?.handoverPhone ??
    saved?.contactPhone ??
    claim?.form.driverPhone ??
    claim?.form.insuredPhone ??
    ''
  ).trim();

  const resolvedFax = (
    saved?.recoveryFaxNumber ??
    branding?.towingRequestFaxNumber ??
    DEFAULT_TOWING_FAX_NUMBER
  ).trim();

  const resolvedRequestDate = (
    saved?.requestDate ?? new Date().toISOString().slice(0, 10)
  ).trim();
  const resolvedRequesterNameAndTitle = (
    saved?.requesterNameAndTitle ??
    (saved?.preparedByNameAmharic
      ? `${saved.preparedByNameAmharic}${saved.preparedByTitleAmharic ? ` (${saved.preparedByTitleAmharic})` : ''}`
      : saved?.preparedByName) ??
    (user.fullNameAmharic
      ? `${user.fullNameAmharic}${user.titleAmharic ? ` (${user.titleAmharic})` : ''}`
      : user.fullName)
  ).trim();
  const resolvedRequesterDisplay = (
    saved?.preparedByNameAmharic ||
    saved?.preparedByName ||
    resolvedRequesterNameAndTitle
  ).trim();

  return {
    organizationAmharicName:
      (
        saved?.organizationAmharicName ??
        branding?.towingRequestHeaderAmharic?.trim() ??
        branding?.organizationNameAmharic?.trim() ??
        branding?.policeReportHeaderAmharic?.trim() ??
        DEFAULT_TOWING_ORG_AMHARIC
      ).trim() || DEFAULT_TOWING_ORG_AMHARIC,
    districtAmharicName: (
      saved?.districtAmharicName ??
      (branchLabel || branding?.towingRequestDistrictAmharic?.trim() || '')
    ).trim(),
    recoveryFaxNumber: resolvedFax,
    mainBranchName: (
      saved?.mainBranchName ??
      saved?.districtAmharicName ??
      branchLabel
    ).trim(),
    claimFileNo: (
      saved?.claimFileNo ??
      claim?.claimNumber ??
      claim?.referenceNumber ??
      ''
    ).trim(),
    requestDate: resolvedRequestDate,
    requestDateFormat: normalizeCalendarDateFormat(
      saved?.requestDateFormat ?? branding?.towingRequestDateFormat,
      'ec'
    ),
    insuredName: (
      saved?.insuredName ??
      (resolveInsuredNames(claim?.form).amharicFirst ||
        claim?.form.insuredName ||
        '')
    ).trim(),
    plateNumber: (saved?.plateNumber ?? claim?.form.plateNumber ?? '').trim(),
    vehicleCategory,
    vehicleCategoryOther: (
      saved?.vehicleCategoryOther ??
      saved?.vehicleType ??
      defaultVehicleType
    ).trim(),
    mainVehicleAxleCount: (saved?.mainVehicleAxleCount ?? '').trim(),
    mainVehicleTireCount: (saved?.mainVehicleTireCount ?? '').trim(),
    trailerType,
    trailerAxleCount: (saved?.trailerAxleCount ?? '').trim(),
    trailerTireCount: (saved?.trailerTireCount ?? '').trim(),
    accidentType,
    accidentDate: (
      saved?.accidentDate ??
      claim?.form.accidentDate ??
      ''
    ).trim(),
    pickupLocation: (
      saved?.pickupLocation ??
      claim?.form.accidentPlace ??
      ''
    ).trim(),
    destinationLocation: (
      saved?.destinationLocation ??
      claim?.form.towingDestination ??
      ''
    ).trim(),
    distanceFromAddisKm: (saved?.distanceFromAddisKm ?? '').trim(),
    siteTerrainCondition: (saved?.siteTerrainCondition ?? '').trim(),
    tiresPresentAndCondition: (saved?.tiresPresentAndCondition ?? '').trim(),
    forkliftRequired: (saved?.forkliftRequired ?? '').trim(),
    cargoUnloadedStatus: (saved?.cargoUnloadedStatus ?? '').trim(),
    policeTechnicalInspectionStatus: (
      saved?.policeTechnicalInspectionStatus ?? ''
    ).trim(),
    guardFeePaidStatus: (saved?.guardFeePaidStatus ?? '').trim(),
    handoverRepresentativeName: (
      saved?.handoverRepresentativeName ??
      claim?.form.driverName ??
      ''
    ).trim(),
    handoverWoreda: (saved?.handoverWoreda ?? '').trim(),
    handoverKebele: (saved?.handoverKebele ?? '').trim(),
    handoverHouseNo: (saved?.handoverHouseNo ?? '').trim(),
    handoverPhone: contactPhone,
    investigatorName: (saved?.investigatorName ?? '').trim(),
    investigatorDistrictBranch: (
      saved?.investigatorDistrictBranch ?? branchLabel
    ).trim(),
    requesterNameAndTitle: resolvedRequesterNameAndTitle,
    leadClaimsTeamName: (saved?.leadClaimsTeamName ?? '').trim(),
    recoveryReceivedDate: (
      saved?.recoveryReceivedDate ||
      resolvedRequestDate
    ).trim(),
    recoveryRegisterNo: (saved?.recoveryRegisterNo ?? '').trim(),
    assignedCranePlateNo: (saved?.assignedCranePlateNo ?? '').trim(),
    assignedCraneDate: (saved?.assignedCraneDate ?? '').trim(),
    craneOwnership,
    craneOwnershipDetail: (
      saved?.craneOwnershipDetail ??
      saved?.towingProvider ??
      claim?.towingProvider ??
      ''
    ).trim(),
    driverName: (saved?.driverName ?? '').trim(),
    driverDate: (saved?.driverDate ?? '').trim(),
    driverPhone: (saved?.driverPhone ?? '').trim(),
    driverSignatureDate: (saved?.driverSignatureDate ?? '').trim(),
    driverSignatureTime: (saved?.driverSignatureTime ?? '').trim(),
    assignedCranes: getEffectiveAssignedCranes(saved),
    recoverySupervisorName: (
      saved?.recoverySupervisorName ||
      resolvedRequesterDisplay
    ).trim(),
    towingProvider: (
      saved?.towingProvider ??
      claim?.towingProvider ??
      ''
    ).trim(),
    cityLocation: (
      saved?.cityLocation ??
      branding?.towingRequestDefaultCity?.trim() ??
      DEFAULT_TOWING_CITY
    ).trim(),
    vehicleType: (saved?.vehicleType ?? defaultVehicleType).trim(),
    contactPhone,
    notes: (saved?.notes ?? '').trim(),
  };
}

export function buildTowingRequestSheetData(
  claim: ExtendedClaimRecord,
  user: PortalUserPublic,
  branches: BranchInfo[],
  branding?: SiteBrandingSettings,
  overrides?: Partial<TowingRequestFillValues>
): TowingRequestSheetData {
  const base = createInitialTowingFillValues(claim, user, branches, branding);
  const merged: TowingRequestFillValues = {
    ...base,
    ...(overrides || {}),
  };
  const { titleLine1, titleLine2 } = resolveTowingTitles(branding);
  const matchedRole = resolveMatchedRoleLabel(
    user.roles,
    TOWING_REQUEST_ROLES,
    user.roles[0] || 'Operational Staff'
  );
  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    branding?.towingRequestLogoLayout === 'banner'
      ? 'banner'
      : branding?.towingRequestLogoLayout === 'centered'
      ? 'centered'
      : 'standard';

  return {
    ...merged,
    organizationAmharicName:
      merged.organizationAmharicName.trim() || DEFAULT_TOWING_ORG_AMHARIC,
    organizationEnglishName:
      branding?.organizationName?.trim() || 'Ethiopian Insurance Corporation',
    organizationShortName: branding?.organizationShortName?.trim() || 'MCS',
    headerLogoLayout,
    safeLogoUrl: resolveTowingLeftLogoUrl(branding),
    safeRightLogoUrl: resolveTowingRightLogoUrl(branding),
    showLogos: branding?.towingRequestShowLogos !== false,
    showRecoverySection: branding?.towingRequestShowRecoverySection !== false,
    titleLine1Amharic: titleLine1,
    titleLine2Amharic: titleLine2,
    faxLabelAmharic:
      branding?.towingRequestFaxLabel?.trim() || DEFAULT_TOWING_FAX_LABEL,
    requesterSectionTitle:
      branding?.towingRequestRequesterSectionTitle?.trim() ||
      DEFAULT_TOWING_REQUESTER_SECTION_TITLE,
    recoverySectionTitle:
      branding?.towingRequestRecoverySectionTitle?.trim() ||
      DEFAULT_TOWING_RECOVERY_SECTION_TITLE,
    requesterRoleCaption:
      branding?.towingRequestRequesterRoleCaption?.trim() ||
      DEFAULT_TOWING_REQUESTER_ROLE_CAPTION,
    recoverySupervisorLabel:
      branding?.towingRequestRecoverySupervisorLabel?.trim() ||
      DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL,
    preparedByName: claim.towingRequest?.preparedByName || user.fullName,
    preparedByNameAmharic:
      claim.towingRequest?.preparedByNameAmharic ||
      (!claim.towingRequest || claim.towingRequest.preparedByUserId === user.id
        ? user.fullNameAmharic
        : undefined),
    preparedByRole: claim.towingRequest?.preparedByRole || matchedRole,
    preparedByTitleAmharic:
      claim.towingRequest?.preparedByTitleAmharic ||
      (!claim.towingRequest || claim.towingRequest.preparedByUserId === user.id
        ? user.titleAmharic
        : undefined),
    branchName:
      merged.districtAmharicName ||
      merged.mainBranchName ||
      claim.towingRequest?.requestedByBranchName ||
      claim.branchName,
    claimRef: claim.referenceNumber,
  };
}

function DefaultSealSvg({
  orgAmharic,
  orgEnglish,
  size = 76,
}: {
  orgAmharic: string;
  orgEnglish: string;
  size?: number;
}) {
  const initials = (orgEnglish || 'EIC')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 110 110"
      aria-label={orgAmharic}
      className="shrink-0"
    >
      <circle
        cx="55"
        cy="55"
        r="50"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="2.5"
      />
      <circle
        cx="55"
        cy="55"
        r="39"
        fill="none"
        stroke="#0f172a"
        strokeWidth="1.2"
        strokeDasharray="2 2"
      />
      <circle
        cx="55"
        cy="55"
        r="28"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="1.4"
      />
      <text
        x="55"
        y="59"
        textAnchor="middle"
        fontSize="16"
        fontWeight="800"
        fill="#0f172a"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {initials || 'EIC'}
      </text>
      <text
        x="55"
        y="96"
        textAnchor="middle"
        fontSize="7"
        fontWeight="700"
        fill="#0f172a"
        fontFamily="Noto Sans Ethiopic, sans-serif"
      >
        {orgAmharic.slice(0, 18)}
      </text>
    </svg>
  );
}

function buildDefaultSealSvgHtml(
  orgAmharic: string,
  orgEnglish: string,
  size = 72
): string {
  const initials = escapePdfHtml(
    (orgEnglish || 'EIC')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'EIC'
  );
  const label = escapePdfHtml((orgAmharic || DEFAULT_TOWING_ORG_AMHARIC).slice(0, 18));
  return `<svg width="${size}" height="${size}" viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
    <circle cx="55" cy="55" r="50" fill="#ffffff" stroke="#0f172a" stroke-width="2.5" />
    <circle cx="55" cy="55" r="39" fill="none" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="2 2" />
    <circle cx="55" cy="55" r="28" fill="#f8fafc" stroke="#0f172a" stroke-width="1.4" />
    <text x="55" y="59" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a" font-family="Plus Jakarta Sans, sans-serif">${initials}</text>
    <text x="55" y="96" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="Noto Sans Ethiopic, sans-serif">${label}</text>
  </svg>`;
}

export function TowingRequestHeaderBlock({
  organizationAmharicName,
  organizationEnglishName,
  districtAmharicName,
  headerLogoLayout,
  safeLogoUrl,
  safeRightLogoUrl,
  showLogos,
  compact = false,
}: {
  organizationAmharicName: string;
  organizationEnglishName: string;
  districtAmharicName: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  showLogos: boolean;
  compact?: boolean;
}) {
  const leftUrl = isSafeImageSource(safeLogoUrl) ? safeLogoUrl : undefined;
  const rightUrl = isSafeImageSource(safeRightLogoUrl)
    ? safeRightLogoUrl
    : undefined;
  const logoSize = compact ? 42 : 70;
  const logoSizeClass = compact ? 'h-[42px] w-[42px]' : 'h-[70px] w-[70px]';
  const rightHeightClass = compact ? 'max-h-[34px]' : 'max-h-[56px]';

  if (headerLogoLayout === 'banner') {
    return (
      <div className="space-y-1 text-center">
        {showLogos && (leftUrl || rightUrl) && (
          <div className="flex items-center justify-center gap-3">
            {leftUrl && (
              <img
                src={leftUrl}
                alt={organizationAmharicName}
                className={
                  compact
                    ? 'max-h-11 w-auto max-w-full object-contain'
                    : 'max-h-20 w-auto max-w-full object-contain'
                }
              />
            )}
            {rightUrl && (
              <img
                src={rightUrl}
                alt="Secondary emblem"
                className={
                  compact
                    ? 'max-h-10 w-auto object-contain'
                    : 'max-h-16 w-auto object-contain'
                }
              />
            )}
          </div>
        )}
        <h1
          className={`font-bold text-slate-950 leading-tight ${
            compact ? 'text-[13px]' : 'text-[19px]'
          }`}
        >
          {organizationAmharicName}
        </h1>
        {districtAmharicName && (
          <p
            className={`font-semibold text-slate-900 ${
              compact ? 'text-[9.5px]' : 'text-[13px]'
            }`}
          >
            {districtAmharicName}
          </p>
        )}
      </div>
    );
  }

  if (headerLogoLayout === 'centered') {
    return (
      <div className="flex flex-col items-center text-center space-y-1">
        {showLogos && (
          <div className="flex items-center justify-center gap-3">
            {leftUrl ? (
              <img
                src={leftUrl}
                alt={organizationAmharicName}
                className={`${logoSizeClass} object-contain`}
              />
            ) : (
              <DefaultSealSvg
                orgAmharic={organizationAmharicName}
                orgEnglish={organizationEnglishName}
                size={logoSize}
              />
            )}
            {rightUrl && (
              <img
                src={rightUrl}
                alt="Secondary emblem"
                className={`${rightHeightClass} w-auto object-contain`}
              />
            )}
          </div>
        )}
        <h1
          className={`font-bold text-slate-950 leading-tight ${
            compact ? 'text-[13px]' : 'text-[19px]'
          }`}
        >
          {organizationAmharicName}
        </h1>
        {districtAmharicName && (
          <p
            className={`font-semibold text-slate-900 ${
              compact ? 'text-[9.5px]' : 'text-[13px]'
            }`}
          >
            {districtAmharicName}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
      <div className="flex items-center justify-start">
        {showLogos &&
          (leftUrl ? (
            <img
              src={leftUrl}
              alt={organizationAmharicName}
              className={`${logoSizeClass} object-contain`}
            />
          ) : (
            <DefaultSealSvg
              orgAmharic={organizationAmharicName}
              orgEnglish={organizationEnglishName}
              size={logoSize}
            />
          ))}
      </div>
      <div className="text-center space-y-0.5">
        <h1
          className={`font-bold tracking-tight text-slate-950 leading-tight ${
            compact ? 'text-[13px]' : 'text-[19px]'
          }`}
        >
          {organizationAmharicName}
        </h1>
        {districtAmharicName && (
          <p
            className={`font-semibold text-slate-900 ${
              compact ? 'text-[9.5px]' : 'text-[13px]'
            }`}
          >
            {districtAmharicName}
          </p>
        )}
      </div>
      <div className="flex items-center justify-end">
        {showLogos && rightUrl && (
          <img
            src={rightUrl}
            alt="Secondary emblem"
            className={`${rightHeightClass} w-auto max-w-[96px] object-contain`}
          />
        )}
      </div>
    </div>
  );
}

function SheetCheckBox({
  checked,
  compact = false,
}: {
  checked: boolean;
  compact?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center border border-slate-900 bg-white align-middle shrink-0 ${
        compact ? 'h-[9px] w-[9px]' : 'h-[12px] w-[12px]'
      }`}
    >
      {checked && (
        <svg
          viewBox="0 0 10 10"
          className={compact ? 'h-[7px] w-[7px]' : 'h-[9px] w-[9px]'}
          fill="none"
        >
          <path
            d="M1.6 5.3L4.1 7.8L8.5 2.4"
            stroke="#020617"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}

function SheetBlankLine({
  value,
  compact = false,
  className = 'flex-1 min-w-[44px]',
  align = 'left',
}: {
  value?: string;
  compact?: boolean;
  className?: string;
  align?: 'left' | 'center';
}) {
  const display = (value || '').trim();
  return (
    <span
      className={`inline-block border-b border-slate-900 font-semibold text-slate-950 leading-tight ${
        compact ? 'px-1 min-h-[12px] text-[8.5px]' : 'px-1.5 min-h-[17px] text-[12px]'
      } ${align === 'center' ? 'text-center' : 'text-left'} ${className}`}
    >
      {display || '\u00A0'}
    </span>
  );
}

export function TowingRequestDocumentSheet({
  data,
  compact = false,
}: {
  data: TowingRequestSheetData;
  compact?: boolean;
}) {
  const reqDateText = formatTowingDateDisplay(
    data.requestDate,
    data.requestDateFormat
  );
  const accDateText = formatTowingDateDisplay(
    data.accidentDate,
    data.requestDateFormat
  );
  const recDateText = formatTowingDateDisplay(
    data.recoveryReceivedDate || data.requestDate,
    data.requestDateFormat
  );
  const craneDateText = formatTowingDateDisplay(
    data.assignedCraneDate,
    data.requestDateFormat
  );
  const driverDateText = formatTowingDateDisplay(
    data.driverDate,
    data.requestDateFormat
  );
  const driverSigDateText = formatTowingDateDisplay(
    data.driverSignatureDate,
    data.requestDateFormat
  );
  const textSize = compact ? 'text-[8.5px] leading-[1.45]' : 'text-[12px] leading-[1.6]';
  const rowGap = compact ? 'space-y-[5px]' : 'space-y-[10px]';
  const subGap = compact ? 'space-y-[4px] pl-3' : 'space-y-[7px] pl-5';
  const titleSize = compact ? 'text-[10.5px]' : 'text-[15.5px]';
  const sectionSize = compact ? 'text-[9.5px]' : 'text-[13px]';
  const phoneDisplay = data.handoverPhone || data.contactPhone || '';
  const otherVehicleText = data.vehicleCategoryOther || '';
  const effectiveCranes = getEffectiveAssignedCranes(data);
  const additionalCranes = effectiveCranes.slice(1);
  const primaryCrane = effectiveCranes[0];
  const primaryPlateDisplay =
    data.assignedCranePlateNo || primaryCrane?.plateNumber || '';
  const primaryCraneDateText =
    craneDateText ||
    formatTowingDateDisplay(
      primaryCrane?.assignedDate || '',
      data.requestDateFormat
    );
  const primaryOwnership =
    data.craneOwnership || primaryCrane?.craneOwnership || '';
  const primaryOwnershipDetail =
    data.craneOwnershipDetail || primaryCrane?.craneOwnershipDetail || '';
  const primaryDriverName = data.driverName || primaryCrane?.driverName || '';
  const primaryDriverPhone = data.driverPhone || primaryCrane?.driverPhone || '';
  const primaryDriverDateText =
    driverDateText ||
    formatTowingDateDisplay(
      primaryCrane?.driverDate || '',
      data.requestDateFormat
    );
  const primaryDriverSigDateText =
    driverSigDateText ||
    formatTowingDateDisplay(
      primaryCrane?.driverSignatureDate || '',
      data.requestDateFormat
    );
  const primaryDriverSigTime =
    data.driverSignatureTime || primaryCrane?.driverSignatureTime || '';

  return (
    <div
      className={`w-full bg-white text-slate-950 [font-family:'Noto_Sans_Ethiopic','DM_Sans',sans-serif] ${textSize} ${
        compact ? 'p-3.5' : 'px-11 py-9'
      }`}
    >
      <TowingRequestHeaderBlock
        organizationAmharicName={data.organizationAmharicName}
        organizationEnglishName={data.organizationEnglishName}
        districtAmharicName={data.districtAmharicName}
        headerLogoLayout={data.headerLogoLayout}
        safeLogoUrl={data.safeLogoUrl}
        safeRightLogoUrl={data.safeRightLogoUrl}
        showLogos={data.showLogos}
        compact={compact}
      />

      <div className={`text-center ${compact ? 'mt-1.5' : 'mt-2.5'}`}>
        <h2
          className={`font-bold text-slate-950 underline decoration-[1.25px] underline-offset-[3px] ${titleSize}`}
        >
          {data.titleLine1Amharic}
        </h2>
        {data.titleLine2Amharic && (
          <p className={`mt-0.5 font-bold text-slate-950 ${compact ? 'text-[9.5px]' : 'text-[13.5px]'}`}>
            {data.titleLine2Amharic}
          </p>
        )}
      </div>

      {/* Date and Recovery Fax */}
      <div className={`${compact ? 'mt-2.5 space-y-1' : 'mt-4 space-y-1.5'}`}>
        <div className="flex items-end justify-end gap-1.5">
          <span className="font-semibold shrink-0">ቀን</span>
          <SheetBlankLine
            value={reqDateText}
            compact={compact}
            className={compact ? 'w-28' : 'w-44'}
            align="center"
          />
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold text-slate-950">
            {data.faxLabelAmharic}{' '}
            {data.recoveryFaxNumber && (
              <span className="font-bold tracking-wide underline decoration-1 underline-offset-2">
                {data.recoveryFaxNumber}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Section 1: Filled by Requester */}
      <div className={compact ? 'mt-2' : 'mt-3.5'}>
        <h3
          className={`font-bold text-slate-950 underline decoration-[1.2px] underline-offset-[3px] ${sectionSize} ${
            compact ? 'mb-1.5' : 'mb-2.5'
          }`}
        >
          {data.requesterSectionTitle}
        </h3>

        <div className={rowGap}>
          {/* 1 & 3 */}
          <div className="grid grid-cols-12 items-end gap-x-3">
            <div className="col-span-6 flex items-end gap-1.5 min-w-0">
              <span className="shrink-0">1. የዓብይ ቅርንጫፍ ስም</span>
              <SheetBlankLine value={data.mainBranchName} compact={compact} />
            </div>
            <div className="col-span-6 flex items-end gap-1.5 min-w-0">
              <span className="shrink-0">3. የካሣ ማህደር ቁጥር</span>
              <SheetBlankLine value={data.claimFileNo} compact={compact} />
            </div>
          </div>

          {/* 2 & 4 */}
          <div className="grid grid-cols-12 items-end gap-x-3">
            <div className="col-span-6 flex items-end gap-1.5 min-w-0">
              <span className="shrink-0">2. የባለንብረቱ ሙሉ ስም</span>
              <SheetBlankLine value={data.insuredName} compact={compact} />
            </div>
            <div className="col-span-6 flex items-end gap-1.5 min-w-0">
              <span className="shrink-0">4. የሠሌዳ ቁጥር</span>
              <SheetBlankLine value={data.plateNumber} compact={compact} />
            </div>
          </div>

          {/* 5. Vehicle Type */}
          <div className={compact ? 'space-y-[3px]' : 'space-y-[6px]'}>
            <div className="flex flex-wrap items-end gap-x-2.5 gap-y-1">
              <span className="shrink-0">5. የተሽከርካሪው ዓይነት፡-</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                የደረቅ ጭነት
                <SheetCheckBox
                  checked={data.vehicleCategory === 'dry_cargo'}
                  compact={compact}
                />
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                የፈሳሽ
                <SheetCheckBox
                  checked={data.vehicleCategory === 'liquid'}
                  compact={compact}
                />
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                አውቶቡስ
                <SheetCheckBox
                  checked={data.vehicleCategory === 'bus'}
                  compact={compact}
                />
              </span>
              <span className="inline-flex flex-1 min-w-[110px] items-end gap-1">
                <span className="shrink-0">የዋናው መኪና የአክስል ብዛት</span>
                <SheetBlankLine
                  value={data.mainVehicleAxleCount}
                  compact={compact}
                  className="flex-1 min-w-[20px]"
                  align="center"
                />
              </span>
            </div>

            <div className={`flex flex-wrap items-end gap-x-2.5 gap-y-1 ${compact ? 'pl-3' : 'pl-4'}`}>
              <span className="inline-flex items-end gap-1 shrink-0">
                <span>የጐማ ብዛት</span>
                <SheetBlankLine
                  value={data.mainVehicleTireCount}
                  compact={compact}
                  className={compact ? 'w-10' : 'w-14'}
                  align="center"
                />
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                ሌላ
                <SheetCheckBox
                  checked={
                    data.vehicleCategory === 'other' ||
                    (!data.vehicleCategory && Boolean(otherVehicleText))
                  }
                  compact={compact}
                />
              </span>
              <span className="inline-flex flex-1 min-w-[100px] items-end gap-1">
                <span className="shrink-0">አይነት ቢገለጽ</span>
                <SheetBlankLine value={otherVehicleText} compact={compact} />
              </span>
            </div>

            <div className={`flex flex-wrap items-end gap-x-2.5 gap-y-1 ${compact ? 'pl-3' : 'pl-4'}`}>
              <span className="shrink-0">የተሳቢው ዓይነት፤</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                መደበኛ
                <SheetCheckBox
                  checked={data.trailerType === 'standard'}
                  compact={compact}
                />
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                ሎውቤድ
                <SheetCheckBox
                  checked={data.trailerType === 'lowbed'}
                  compact={compact}
                />
              </span>
              <span className="inline-flex items-end gap-1 shrink-0">
                <span>የአክስል ብዛት</span>
                <SheetBlankLine
                  value={data.trailerAxleCount}
                  compact={compact}
                  className={compact ? 'w-9' : 'w-14'}
                  align="center"
                />
              </span>
              <span className="inline-flex flex-1 min-w-[70px] items-end gap-1">
                <span className="shrink-0">የጐማ ብዛት</span>
                <SheetBlankLine
                  value={data.trailerTireCount}
                  compact={compact}
                  className="flex-1 min-w-[20px]"
                  align="center"
                />
              </span>
            </div>
          </div>

          {/* 6. Accident Type */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="shrink-0">6. የአደጋው ዓይነት፤</span>
            <span className="inline-flex items-center gap-1.5">
              ግጭት
              <SheetCheckBox
                checked={data.accidentType === 'collision'}
                compact={compact}
              />
            </span>
            <span className="inline-flex items-center gap-1.5">
              ግልብጥ
              <SheetCheckBox
                checked={data.accidentType === 'overturn'}
                compact={compact}
              />
            </span>
            <span className="inline-flex items-center gap-1.5">
              ቃጠሎ
              <SheetCheckBox
                checked={data.accidentType === 'fire'}
                compact={compact}
              />
            </span>
          </div>

          {/* 7. Accident Date & Location */}
          <div className={compact ? 'space-y-[3px]' : 'space-y-[6px]'}>
            <div className="grid grid-cols-12 items-end gap-x-3">
              <div className="col-span-5 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">7. አደጋ የደረሰበት ቀን</span>
                <SheetBlankLine
                  value={accDateText}
                  compact={compact}
                  align="center"
                />
              </div>
              <div className="col-span-7 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">ቦታ</span>
                <SheetBlankLine value={data.pickupLocation} compact={compact} />
              </div>
            </div>
            <div className={`grid grid-cols-12 items-end gap-x-3 ${compact ? 'pl-3' : 'pl-4'}`}>
              <div className="col-span-5 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">ከአ.አ. በኪሎ ሜትር</span>
                <SheetBlankLine
                  value={data.distanceFromAddisKm}
                  compact={compact}
                  align="center"
                />
              </div>
              <div className="col-span-7 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">የቦታ አቀማመጥ</span>
                <SheetBlankLine
                  value={data.siteTerrainCondition}
                  compact={compact}
                />
              </div>
            </div>
          </div>

          {/* 8 - 12 */}
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">
              8. አደጋ የደረሰበት ተሽከርካሪ ጐማዎች መኖራቸው፤ ብልሽት እንደሌላቸው ይገለጽ
            </span>
            <SheetBlankLine
              value={data.tiresPresentAndCondition}
              compact={compact}
            />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">9. ካሬሎ ያስፈልግ እንደሆነ ይገለጽ</span>
            <SheetBlankLine value={data.forkliftRequired} compact={compact} />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">10. የተሽከርካሪው ጭነት መራገፉ ይገለጽ</span>
            <SheetBlankLine value={data.cargoUnloadedStatus} compact={compact} />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">
              11. የፖሊስ ቴክኒክ ምርመራ መደረጉ ይገለጽ
            </span>
            <SheetBlankLine
              value={data.policeTechnicalInspectionStatus}
              compact={compact}
            />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">
              12. የተሽከርካሪው ጥበቃ ክፍያ መፈጸሙ ይገለጽ
            </span>
            <SheetBlankLine value={data.guardFeePaidStatus} compact={compact} />
          </div>

          {/* 13. Handover Representative & Investigator */}
          <div className={compact ? 'space-y-[3px]' : 'space-y-[6px]'}>
            <p className="font-medium text-slate-950">
              13. ተሽከርካሪውን በቦታው ላይ በመገኘት የሚያስረክብ ባለንብረት/ወኪል እና ኢንስፔክተር
            </p>
            <div className={subGap}>
              <div className="grid grid-cols-12 items-end gap-x-2.5">
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">የባለንብረት/ወኪል ስም</span>
                  <SheetBlankLine
                    value={data.handoverRepresentativeName}
                    compact={compact}
                  />
                </div>
                <div className="col-span-3 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">ወረዳ</span>
                  <SheetBlankLine
                    value={data.handoverWoreda}
                    compact={compact}
                    className="flex-1 min-w-[20px]"
                    align="center"
                  />
                </div>
                <div className="col-span-3 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">ቀበሌ</span>
                  <SheetBlankLine
                    value={data.handoverKebele}
                    compact={compact}
                    className="flex-1 min-w-[20px]"
                    align="center"
                  />
                </div>
              </div>

              <div className="grid grid-cols-12 items-end gap-x-3">
                <div className="col-span-5 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">የቤት ቁጥር</span>
                  <SheetBlankLine
                    value={data.handoverHouseNo}
                    compact={compact}
                  />
                </div>
                <div className="col-span-7 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">የስልክ ቁጥር</span>
                  <SheetBlankLine value={phoneDisplay} compact={compact} />
                </div>
              </div>

              <div className="grid grid-cols-12 items-end gap-x-3">
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">ኢንቨሲትጌተር ስም</span>
                  <SheetBlankLine
                    value={data.investigatorName}
                    compact={compact}
                  />
                </div>
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">ዲስትሪክት/ቅርንጫፍ</span>
                  <SheetBlankLine
                    value={data.investigatorDistrictBranch}
                    compact={compact}
                  />
                </div>
              </div>

              <div className="grid grid-cols-12 items-end gap-x-3 pt-0.5">
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">የጠያቂው ስምና ፊርማ</span>
                  <SheetBlankLine
                    value={
                      data.requesterNameAndTitle ||
                      [data.preparedByNameAmharic || data.preparedByName, data.preparedByTitleAmharic]
                        .filter(Boolean)
                        .join(' — ')
                    }
                    compact={compact}
                  />
                </div>
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">
                    {data.preparedByTitleAmharic?.trim() || data.requesterRoleCaption}
                  </span>
                  <SheetBlankLine
                    value={data.leadClaimsTeamName}
                    compact={compact}
                  />
                </div>
              </div>
              {(data.preparedByNameAmharic?.trim() || data.preparedByTitleAmharic?.trim()) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 pt-0.5 text-[10.5px] text-slate-700">
                  {data.preparedByNameAmharic?.trim() && (
                    <span>
                      ስም (አማርኛ)፡ <strong>{data.preparedByNameAmharic.trim()}</strong>
                    </span>
                  )}
                  {data.preparedByTitleAmharic?.trim() && (
                    <span>
                      የስራ መደብ፡ <strong>{data.preparedByTitleAmharic.trim()}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Filled by Recovery Main Division */}
      {data.showRecoverySection && (
        <div
          className={`border-t-[1.5px] border-slate-900 ${
            compact ? 'mt-3 pt-2' : 'mt-5 pt-3.5'
          }`}
        >
          <h3
            className={`font-bold text-slate-950 underline decoration-[1.2px] underline-offset-[3px] ${sectionSize} ${
              compact ? 'mb-1.5' : 'mb-2.5'
            }`}
          >
            {data.recoverySectionTitle}
          </h3>

          <div className={rowGap}>
            {/* 1 & 2 */}
            <div className="grid grid-cols-12 items-end gap-x-3">
              <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">1. መጠየቂያ የደረሰበት ቀን</span>
                <SheetBlankLine
                  value={recDateText}
                  compact={compact}
                  align="center"
                />
              </div>
              <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">2. የመዝገብ ቁጥር</span>
                <SheetBlankLine
                  value={data.recoveryRegisterNo}
                  compact={compact}
                />
              </div>
            </div>

            {/* 3 & 4 */}
            <div className="grid grid-cols-12 items-end gap-x-3">
              <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">
                  3. የተመደበው ክሬን ሠሌዳ ቁጥር{additionalCranes.length > 0 ? ' (#1)' : ''}
                </span>
                <SheetBlankLine
                  value={primaryPlateDisplay}
                  compact={compact}
                />
              </div>
              <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                <span className="shrink-0">4. የተመደበበት ቀን</span>
                <SheetBlankLine
                  value={primaryCraneDateText}
                  compact={compact}
                  align="center"
                />
              </div>
            </div>

            {/* 5. Rental vs Company */}
            <div className="flex flex-wrap items-end gap-x-5 gap-y-1">
              <span className="inline-flex items-center gap-1.5 shrink-0">
                5. የተመደበው ክሬን በኪራይ
                <SheetCheckBox
                  checked={primaryOwnership === 'rented'}
                  compact={compact}
                />
              </span>
              <span className="inline-flex flex-1 min-w-[140px] items-end gap-1.5">
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  ከድርጅቱ
                  <SheetCheckBox
                    checked={primaryOwnership === 'company'}
                    compact={compact}
                  />
                </span>
                <SheetBlankLine
                  value={primaryOwnershipDetail}
                  compact={compact}
                />
              </span>
            </div>

            {/* 6. Driver Details */}
            <div className={compact ? 'space-y-[4px]' : 'space-y-[8px]'}>
              <div className="grid grid-cols-12 items-end gap-x-2.5">
                <div className="col-span-5 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">6. የሾፌር ስም</span>
                  <SheetBlankLine value={primaryDriverName} compact={compact} />
                </div>
                <div className="col-span-3 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">ቀን</span>
                  <SheetBlankLine
                    value={primaryDriverDateText}
                    compact={compact}
                    className="flex-1 min-w-[20px]"
                    align="center"
                  />
                </div>
                <div className="col-span-4 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">ስልክ ቁጥር</span>
                  <SheetBlankLine value={primaryDriverPhone} compact={compact} />
                </div>
              </div>

              <div className={`grid grid-cols-12 items-end gap-x-2.5 ${compact ? 'pl-3' : 'pl-4'}`}>
                <div className="col-span-5 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">የሾፌሩ ፊርማ</span>
                  <SheetBlankLine value="" compact={compact} />
                </div>
                <div className="col-span-3 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">ቀን</span>
                  <SheetBlankLine
                    value={primaryDriverSigDateText}
                    compact={compact}
                    className="flex-1 min-w-[20px]"
                    align="center"
                  />
                </div>
                <div className="col-span-4 flex items-end gap-1 min-w-0">
                  <span className="shrink-0">ሰዓት</span>
                  <SheetBlankLine
                    value={primaryDriverSigTime}
                    compact={compact}
                    align="center"
                  />
                </div>
              </div>

              {additionalCranes.length > 0 && (
                <div className={compact ? 'pt-1' : 'pt-2'}>
                  <p
                    className={`font-semibold text-slate-900 ${
                      compact ? 'mb-0.5 text-[7.5px]' : 'mb-1 text-[10.5px]'
                    }`}
                  >
                    ተጨማሪ የተመደቡ ክሬኖች / Additional Assigned Cranes (ጠቅላላ {effectiveCranes.length} ክሬኖች)
                  </p>
                  <table
                    className={`w-full border-collapse border border-slate-900 ${
                      compact ? 'text-[7px]' : 'text-[10px]'
                    }`}
                  >
                    <thead>
                      <tr className="bg-slate-100 text-slate-900">
                        <th className="border border-slate-900 px-1 py-0.5 text-left font-semibold">
                          ክሬን
                        </th>
                        <th className="border border-slate-900 px-1 py-0.5 text-left font-semibold">
                          ሠሌዳ ቁጥር
                        </th>
                        <th className="border border-slate-900 px-1 py-0.5 text-left font-semibold">
                          የተመደበበት ቀን
                        </th>
                        <th className="border border-slate-900 px-1 py-0.5 text-left font-semibold">
                          ባለቤትነት / አቅራቢ
                        </th>
                        <th className="border border-slate-900 px-1 py-0.5 text-left font-semibold">
                          ሾፌር እና ስልክ
                        </th>
                        <th className="border border-slate-900 px-1 py-0.5 text-left font-semibold">
                          ሰዓት / ማስታወሻ
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {additionalCranes.map((crane, idx) => {
                        const cDate = formatTowingDateDisplay(
                          crane.assignedDate || '',
                          data.requestDateFormat
                        );
                        const ownershipLabel =
                          crane.craneOwnership === 'rented'
                            ? 'በኪራይ'
                            : crane.craneOwnership === 'company'
                            ? 'ከድርጅቱ'
                            : '';
                        const ownerDisplay = [
                          ownershipLabel,
                          crane.craneOwnershipDetail,
                        ]
                          .filter(Boolean)
                          .join(' · ');
                        const driverDisplay = [crane.driverName, crane.driverPhone]
                          .filter(Boolean)
                          .join(' / ');
                        const noteDisplay = [
                          crane.driverSignatureTime,
                          crane.roleNote,
                        ]
                          .filter(Boolean)
                          .join(' · ');
                        return (
                          <tr key={crane.id || `extra-${idx}`}>
                            <td className="border border-slate-900 px-1 py-0.5 font-semibold whitespace-nowrap">
                              #{idx + 2}
                            </td>
                            <td className="border border-slate-900 px-1 py-0.5 font-mono font-semibold">
                              {crane.plateNumber || '—'}
                            </td>
                            <td className="border border-slate-900 px-1 py-0.5 whitespace-nowrap">
                              {cDate || '—'}
                            </td>
                            <td className="border border-slate-900 px-1 py-0.5">
                              {ownerDisplay || '—'}
                            </td>
                            <td className="border border-slate-900 px-1 py-0.5">
                              {driverDisplay || '—'}
                            </td>
                            <td className="border border-slate-900 px-1 py-0.5">
                              {noteDisplay || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className={`flex items-end gap-2 pt-0.5 ${compact ? 'pl-3' : 'pl-4'}`}>
                <span className="shrink-0">{data.recoverySupervisorLabel}</span>
                <SheetBlankLine
                  value={
                    data.recoverySupervisorName ||
                    data.preparedByNameAmharic ||
                    data.preparedByName ||
                    data.requesterNameAndTitle ||
                    ''
                  }
                  compact={compact}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function pdfCheck(checked: boolean): string {
  const tick = checked
    ? `<svg width="9" height="9" viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg" style="display:block;"><path d="M1.6 5.3L4.1 7.8L8.5 2.4" fill="none" stroke="#020617" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : '';
  return `<span style="display:inline-flex;align-items:center;justify-content:center;width:11px;height:11px;border:1px solid #0f172a;background:#ffffff;vertical-align:middle;margin-left:4px;box-sizing:border-box;">${tick}</span>`;
}

function pdfLine(
  value: string | undefined,
  extraStyle = 'flex:1;min-width:28px;'
): string {
  const safe = (value || '').trim() ? escapePdfHtml((value || '').trim()) : '&nbsp;';
  return `<span style="display:inline-block;border-bottom:1px solid #0f172a;padding:0 5px 1px 5px;font-weight:600;color:#020617;min-height:16px;line-height:1.25;${extraStyle}">${safe}</span>`;
}

export function buildTowingRequestPdfHtml(
  data: TowingRequestSheetData
): string {
  const leftUrl = isSafeImageSource(data.safeLogoUrl)
    ? escapePdfHtml(data.safeLogoUrl!)
    : '';
  const rightUrl = isSafeImageSource(data.safeRightLogoUrl)
    ? escapePdfHtml(data.safeRightLogoUrl!)
    : '';
  const orgAm = escapePdfHtml(data.organizationAmharicName);
  const districtAm = escapePdfHtml(data.districtAmharicName);
  const title1 = escapePdfHtml(data.titleLine1Amharic);
  const title2 = escapePdfHtml(data.titleLine2Amharic);
  const faxLabel = escapePdfHtml(data.faxLabelAmharic);
  const faxNumber = escapePdfHtml(data.recoveryFaxNumber);
  const reqSection = escapePdfHtml(data.requesterSectionTitle);
  const recSection = escapePdfHtml(data.recoverySectionTitle);
  const roleCaption = escapePdfHtml(data.requesterRoleCaption);
  const supervisorLabel = escapePdfHtml(data.recoverySupervisorLabel);

  const reqDateText = formatTowingDateDisplay(
    data.requestDate,
    data.requestDateFormat
  );
  const accDateText = formatTowingDateDisplay(
    data.accidentDate,
    data.requestDateFormat
  );
  const recDateText = formatTowingDateDisplay(
    data.recoveryReceivedDate || data.requestDate,
    data.requestDateFormat
  );
  const craneDateText = formatTowingDateDisplay(
    data.assignedCraneDate,
    data.requestDateFormat
  );
  const driverDateText = formatTowingDateDisplay(
    data.driverDate,
    data.requestDateFormat
  );
  const driverSigDateText = formatTowingDateDisplay(
    data.driverSignatureDate,
    data.requestDateFormat
  );
  const phoneDisplay = data.handoverPhone || data.contactPhone || '';
  const otherVehicleText = data.vehicleCategoryOther || '';
  const effectiveCranes = getEffectiveAssignedCranes(data);
  const additionalCranes = effectiveCranes.slice(1);
  const primaryCrane = effectiveCranes[0];
  const primaryPlateDisplay =
    data.assignedCranePlateNo || primaryCrane?.plateNumber || '';
  const primaryCraneDateText =
    craneDateText ||
    formatTowingDateDisplay(
      primaryCrane?.assignedDate || '',
      data.requestDateFormat
    );
  const primaryOwnership =
    data.craneOwnership || primaryCrane?.craneOwnership || '';
  const primaryOwnershipDetail =
    data.craneOwnershipDetail || primaryCrane?.craneOwnershipDetail || '';
  const primaryDriverName = data.driverName || primaryCrane?.driverName || '';
  const primaryDriverPhone = data.driverPhone || primaryCrane?.driverPhone || '';
  const primaryDriverDateText =
    driverDateText ||
    formatTowingDateDisplay(
      primaryCrane?.driverDate || '',
      data.requestDateFormat
    );
  const primaryDriverSigDateText =
    driverSigDateText ||
    formatTowingDateDisplay(
      primaryCrane?.driverSignatureDate || '',
      data.requestDateFormat
    );
  const primaryDriverSigTime =
    data.driverSignatureTime || primaryCrane?.driverSignatureTime || '';

  const additionalCranesHtml =
    additionalCranes.length > 0
      ? `<div style="margin-top:6px;">
          <div style="font-size:10.5px;font-weight:700;color:#020617;margin-bottom:4px;">
            ተጨማሪ የተመደቡ ክሬኖች / Additional Assigned Cranes (ጠቅላላ ${effectiveCranes.length} ክሬኖች)
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:10px;color:#020617;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="border:1px solid #0f172a;padding:3px 5px;text-align:left;">ክሬን</th>
                <th style="border:1px solid #0f172a;padding:3px 5px;text-align:left;">ሠሌዳ ቁጥር</th>
                <th style="border:1px solid #0f172a;padding:3px 5px;text-align:left;">የተመደበበት ቀን</th>
                <th style="border:1px solid #0f172a;padding:3px 5px;text-align:left;">ባለቤትነት / አቅራቢ</th>
                <th style="border:1px solid #0f172a;padding:3px 5px;text-align:left;">ሾፌር እና ስልክ</th>
                <th style="border:1px solid #0f172a;padding:3px 5px;text-align:left;">ሰዓት / ማስታወሻ</th>
              </tr>
            </thead>
            <tbody>
              ${additionalCranes
                .map((crane, idx) => {
                  const cDate = formatTowingDateDisplay(
                    crane.assignedDate || '',
                    data.requestDateFormat
                  );
                  const ownershipLabel =
                    crane.craneOwnership === 'rented'
                      ? 'በኪራይ'
                      : crane.craneOwnership === 'company'
                      ? 'ከድርጅቱ'
                      : '';
                  const ownerDisplay = [
                    ownershipLabel,
                    crane.craneOwnershipDetail,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  const driverDisplay = [crane.driverName, crane.driverPhone]
                    .filter(Boolean)
                    .join(' / ');
                  const noteDisplay = [
                    crane.driverSignatureTime,
                    crane.roleNote,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return `<tr>
                    <td style="border:1px solid #0f172a;padding:3px 5px;font-weight:700;white-space:nowrap;">#${idx + 2}</td>
                    <td style="border:1px solid #0f172a;padding:3px 5px;font-family:monospace;font-weight:700;">${escapePdfHtml(crane.plateNumber || '—')}</td>
                    <td style="border:1px solid #0f172a;padding:3px 5px;white-space:nowrap;">${escapePdfHtml(cDate || '—')}</td>
                    <td style="border:1px solid #0f172a;padding:3px 5px;">${escapePdfHtml(ownerDisplay || '—')}</td>
                    <td style="border:1px solid #0f172a;padding:3px 5px;">${escapePdfHtml(driverDisplay || '—')}</td>
                    <td style="border:1px solid #0f172a;padding:3px 5px;">${escapePdfHtml(noteDisplay || '—')}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`
      : '';

  const leftEl = leftUrl
    ? `<img src="${leftUrl}" alt="${orgAm}" style="width:68px;height:68px;object-fit:contain;display:block;" />`
    : buildDefaultSealSvgHtml(
        data.organizationAmharicName,
        data.organizationEnglishName,
        68
      );
  const rightEl = rightUrl
    ? `<img src="${rightUrl}" alt="Emblem" style="max-height:54px;max-width:96px;width:auto;object-fit:contain;display:block;" />`
    : '';

  let headerHtml = '';
  if (data.headerLogoLayout === 'banner') {
    headerHtml = `<div style="text-align:center;">
      ${
        data.showLogos && (leftUrl || rightUrl)
          ? `<div style="display:flex;justify-content:center;align-items:center;gap:14px;margin-bottom:6px;">
              ${leftUrl ? `<img src="${leftUrl}" alt="${orgAm}" style="max-height:70px;max-width:100%;object-fit:contain;" />` : ''}
              ${rightUrl ? `<img src="${rightUrl}" alt="Emblem" style="max-height:58px;object-fit:contain;" />` : ''}
            </div>`
          : ''
      }
      <div style="font-size:19px;font-weight:700;color:#020617;">${orgAm}</div>
      ${districtAm ? `<div style="font-size:13px;font-weight:600;color:#0f172a;margin-top:2px;">${districtAm}</div>` : ''}
    </div>`;
  } else if (data.headerLogoLayout === 'centered') {
    headerHtml = `<div style="text-align:center;">
      ${
        data.showLogos
          ? `<div style="display:flex;justify-content:center;align-items:center;gap:14px;margin-bottom:6px;">
              ${leftEl}
              ${rightEl}
            </div>`
          : ''
      }
      <div style="font-size:19px;font-weight:700;color:#020617;">${orgAm}</div>
      ${districtAm ? `<div style="font-size:13px;font-weight:600;color:#0f172a;margin-top:2px;">${districtAm}</div>` : ''}
    </div>`;
  } else {
    headerHtml = `<table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="width:96px;vertical-align:middle;text-align:left;">${data.showLogos ? leftEl : ''}</td>
        <td style="vertical-align:middle;text-align:center;padding:0 8px;">
          <div style="font-size:19px;font-weight:700;color:#020617;line-height:1.25;">${orgAm}</div>
          ${districtAm ? `<div style="font-size:13px;font-weight:600;color:#0f172a;margin-top:3px;">${districtAm}</div>` : ''}
        </td>
        <td style="width:96px;vertical-align:middle;text-align:right;">
          <div style="display:flex;justify-content:flex-end;">${data.showLogos ? rightEl : ''}</div>
        </td>
      </tr>
    </table>`;
  }

  const recoverySectionHtml = data.showRecoverySection
    ? `<div style="border-top:1.5px solid #0f172a;margin-top:18px;padding-top:12px;">
        <div style="font-size:13px;font-weight:700;color:#020617;text-decoration:underline;text-underline-offset:3px;margin-bottom:10px;">
          ${recSection}
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:16px;align-items:flex-end;">
            <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">1. መጠየቂያ የደረሰበት ቀን</span>
              ${pdfLine(recDateText, 'flex:1;min-width:40px;text-align:center;')}
            </div>
            <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">2. የመዝገብ ቁጥር</span>
              ${pdfLine(data.recoveryRegisterNo)}
            </div>
          </div>

          <div style="display:flex;gap:16px;align-items:flex-end;">
            <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">3. የተመደበው ክሬን ሠሌዳ ቁጥር${additionalCranes.length > 0 ? ' (#1)' : ''}</span>
              ${pdfLine(primaryPlateDisplay)}
            </div>
            <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">4. የተመደበበት ቀን</span>
              ${pdfLine(primaryCraneDateText, 'flex:1;min-width:40px;text-align:center;')}
            </div>
          </div>

          <div style="display:flex;gap:22px;align-items:flex-end;">
            <span style="white-space:nowrap;">5. የተመደበው ክሬን በኪራይ${pdfCheck(primaryOwnership === 'rented')}</span>
            <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">ከድርጅቱ${pdfCheck(primaryOwnership === 'company')}</span>
              ${pdfLine(primaryOwnershipDetail)}
            </div>
          </div>

          <div style="display:flex;gap:12px;align-items:flex-end;">
            <div style="flex:5;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">6. የሾፌር ስም</span>
              ${pdfLine(primaryDriverName)}
            </div>
            <div style="flex:3;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">ቀን</span>
              ${pdfLine(primaryDriverDateText, 'flex:1;min-width:30px;text-align:center;')}
            </div>
            <div style="flex:4;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">ስልክ ቁጥር</span>
              ${pdfLine(primaryDriverPhone)}
            </div>
          </div>

          <div style="display:flex;gap:12px;align-items:flex-end;padding-left:16px;">
            <div style="flex:5;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">የሾፌሩ ፊርማ</span>
              ${pdfLine('')}
            </div>
            <div style="flex:3;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">ቀን</span>
              ${pdfLine(primaryDriverSigDateText, 'flex:1;min-width:30px;text-align:center;')}
            </div>
            <div style="flex:4;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">ሰዓት</span>
              ${pdfLine(primaryDriverSigTime, 'flex:1;min-width:30px;text-align:center;')}
            </div>
          </div>

          ${additionalCranesHtml}

          <div style="display:flex;align-items:flex-end;gap:8px;padding-left:16px;padding-top:4px;">
            <span style="white-space:nowrap;">${supervisorLabel}</span>
            ${pdfLine(
              data.recoverySupervisorName ||
                data.preparedByNameAmharic ||
                data.preparedByName ||
                data.requesterNameAndTitle ||
                ''
            )}
          </div>
        </div>
      </div>`
    : '';

  return `<div style="width:760px;min-height:1020px;background:#ffffff;color:#020617;padding:34px 44px;box-sizing:border-box;font-family:'Noto Sans Ethiopic','DM Sans',sans-serif;font-size:11.6px;line-height:1.5;">
    ${headerHtml}

    <div style="text-align:center;margin-top:10px;">
      <div style="font-size:15px;font-weight:700;color:#020617;text-decoration:underline;text-decoration-thickness:1.3px;text-underline-offset:3px;">
        ${title1}
      </div>
      ${title2 ? `<div style="font-size:13px;font-weight:700;color:#020617;margin-top:3px;">${title2}</div>` : ''}
    </div>

    <div style="margin-top:16px;">
      <div style="display:flex;justify-content:flex-end;align-items:flex-end;gap:6px;">
        <span style="font-weight:600;">ቀን</span>
        ${pdfLine(reqDateText, 'width:170px;text-align:center;')}
      </div>
      <div style="margin-top:6px;font-weight:600;">
        ${faxLabel}${faxNumber ? ` <span style="font-weight:700;text-decoration:underline;text-underline-offset:2px;">${faxNumber}</span>` : ''}
      </div>
    </div>

    <div style="margin-top:14px;">
      <div style="font-size:13px;font-weight:700;color:#020617;text-decoration:underline;text-underline-offset:3px;margin-bottom:10px;">
        ${reqSection}
      </div>

      <div style="display:flex;flex-direction:column;gap:9.5px;">
        <div style="display:flex;gap:16px;align-items:flex-end;">
          <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
            <span style="white-space:nowrap;">1. የዓብይ ቅርንጫፍ ስም</span>
            ${pdfLine(data.mainBranchName)}
          </div>
          <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
            <span style="white-space:nowrap;">3. የካሣ ማህደር ቁጥር</span>
            ${pdfLine(data.claimFileNo)}
          </div>
        </div>

        <div style="display:flex;gap:16px;align-items:flex-end;">
          <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
            <span style="white-space:nowrap;">2. የባለንብረቱ ሙሉ ስም</span>
            ${pdfLine(data.insuredName)}
          </div>
          <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
            <span style="white-space:nowrap;">4. የሠሌዳ ቁጥር</span>
            ${pdfLine(data.plateNumber)}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:7px;">
          <div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px;">
            <span style="white-space:nowrap;">5. የተሽከርካሪው ዓይነት፡-</span>
            <span style="white-space:nowrap;">የደረቅ ጭነት${pdfCheck(data.vehicleCategory === 'dry_cargo')}</span>
            <span style="white-space:nowrap;">የፈሳሽ${pdfCheck(data.vehicleCategory === 'liquid')}</span>
            <span style="white-space:nowrap;">አውቶቡስ${pdfCheck(data.vehicleCategory === 'bus')}</span>
            <div style="flex:1;min-width:165px;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">የዋናው መኪና የአክስል ብዛት</span>
              ${pdfLine(data.mainVehicleAxleCount, 'flex:1;min-width:26px;text-align:center;')}
            </div>
          </div>

          <div style="display:flex;align-items:flex-end;gap:12px;padding-left:16px;">
            <div style="display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">የጐማ ብዛት</span>
              ${pdfLine(data.mainVehicleTireCount, 'width:56px;text-align:center;')}
            </div>
            <span style="white-space:nowrap;">ሌላ${pdfCheck(data.vehicleCategory === 'other' || (!data.vehicleCategory && Boolean(otherVehicleText)))}</span>
            <div style="flex:1;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">አይነት ቢገለጽ</span>
              ${pdfLine(otherVehicleText)}
            </div>
          </div>

          <div style="display:flex;align-items:flex-end;gap:12px;padding-left:16px;">
            <span style="white-space:nowrap;">የተሳቢው ዓይነት፤</span>
            <span style="white-space:nowrap;">መደበኛ${pdfCheck(data.trailerType === 'standard')}</span>
            <span style="white-space:nowrap;">ሎውቤድ${pdfCheck(data.trailerType === 'lowbed')}</span>
            <div style="display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">የአክስል ብዛት</span>
              ${pdfLine(data.trailerAxleCount, 'width:52px;text-align:center;')}
            </div>
            <div style="flex:1;display:flex;align-items:flex-end;gap:5px;">
              <span style="white-space:nowrap;">የጐማ ብዛት</span>
              ${pdfLine(data.trailerTireCount, 'flex:1;min-width:34px;text-align:center;')}
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:22px;">
          <span>6. የአደጋው ዓይነት፤</span>
          <span>ግጭት${pdfCheck(data.accidentType === 'collision')}</span>
          <span>ግልብጥ${pdfCheck(data.accidentType === 'overturn')}</span>
          <span>ቃጠሎ${pdfCheck(data.accidentType === 'fire')}</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:7px;">
          <div style="display:flex;gap:14px;align-items:flex-end;">
            <div style="flex:5;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">7. አደጋ የደረሰበት ቀን</span>
              ${pdfLine(accDateText, 'flex:1;min-width:40px;text-align:center;')}
            </div>
            <div style="flex:7;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">ቦታ</span>
              ${pdfLine(data.pickupLocation)}
            </div>
          </div>
          <div style="display:flex;gap:14px;align-items:flex-end;padding-left:16px;">
            <div style="flex:5;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">ከአ.አ. በኪሎ ሜትር</span>
              ${pdfLine(data.distanceFromAddisKm, 'flex:1;min-width:40px;text-align:center;')}
            </div>
            <div style="flex:7;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">የቦታ አቀማመጥ</span>
              ${pdfLine(data.siteTerrainCondition)}
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:flex-end;gap:6px;">
          <span style="white-space:nowrap;">8. አደጋ የደረሰበት ተሽከርካሪ ጐማዎች መኖራቸው፤ ብልሽት እንደሌላቸው ይገለጽ</span>
          ${pdfLine(data.tiresPresentAndCondition)}
        </div>
        <div style="display:flex;align-items:flex-end;gap:6px;">
          <span style="white-space:nowrap;">9. ካሬሎ ያስፈልግ እንደሆነ ይገለጽ</span>
          ${pdfLine(data.forkliftRequired)}
        </div>
        <div style="display:flex;align-items:flex-end;gap:6px;">
          <span style="white-space:nowrap;">10. የተሽከርካሪው ጭነት መራገፉ ይገለጽ</span>
          ${pdfLine(data.cargoUnloadedStatus)}
        </div>
        <div style="display:flex;align-items:flex-end;gap:6px;">
          <span style="white-space:nowrap;">11. የፖሊስ ቴክኒክ ምርመራ መደረጉ ይገለጽ</span>
          ${pdfLine(data.policeTechnicalInspectionStatus)}
        </div>
        <div style="display:flex;align-items:flex-end;gap:6px;">
          <span style="white-space:nowrap;">12. የተሽከርካሪው ጥበቃ ክፍያ መፈጸሙ ይገለጽ</span>
          ${pdfLine(data.guardFeePaidStatus)}
        </div>

        <div style="display:flex;flex-direction:column;gap:7px;">
          <div style="font-weight:500;">13. ተሽከርካሪውን በቦታው ላይ በመገኘት የሚያስረክብ ባለንብረት/ወኪል እና ኢንስፔክተር</div>
          <div style="display:flex;flex-direction:column;gap:7px;padding-left:18px;">
            <div style="display:flex;gap:12px;align-items:flex-end;">
              <div style="flex:6;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">የባለንብረት/ወኪል ስም</span>
                ${pdfLine(data.handoverRepresentativeName)}
              </div>
              <div style="flex:3;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">ወረዳ</span>
                ${pdfLine(data.handoverWoreda, 'flex:1;min-width:24px;text-align:center;')}
              </div>
              <div style="flex:3;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">ቀበሌ</span>
                ${pdfLine(data.handoverKebele, 'flex:1;min-width:24px;text-align:center;')}
              </div>
            </div>

            <div style="display:flex;gap:14px;align-items:flex-end;">
              <div style="flex:5;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">የቤት ቁጥር</span>
                ${pdfLine(data.handoverHouseNo)}
              </div>
              <div style="flex:7;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">የስልክ ቁጥር</span>
                ${pdfLine(phoneDisplay)}
              </div>
            </div>

            <div style="display:flex;gap:14px;align-items:flex-end;">
              <div style="flex:6;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">ኢንቨሲትጌተር ስም</span>
                ${pdfLine(data.investigatorName)}
              </div>
              <div style="flex:6;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">ዲስትሪክት/ቅርንጫፍ</span>
                ${pdfLine(data.investigatorDistrictBranch)}
              </div>
            </div>

            <div style="display:flex;gap:14px;align-items:flex-end;padding-top:3px;">
              <div style="flex:6;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">የጠያቂው ስምና ፊርማ</span>
                ${pdfLine(
                  data.requesterNameAndTitle ||
                    [data.preparedByNameAmharic || data.preparedByName, data.preparedByTitleAmharic]
                      .filter(Boolean)
                      .join(' — ')
                )}
              </div>
              <div style="flex:6;display:flex;align-items:flex-end;gap:5px;">
                <span style="white-space:nowrap;">${escapePdfHtml(
                  data.preparedByTitleAmharic?.trim() || data.requesterRoleCaption
                )}</span>
                ${pdfLine(data.leadClaimsTeamName)}
              </div>
            </div>
            ${
              data.preparedByNameAmharic?.trim() || data.preparedByTitleAmharic?.trim()
                ? `<div style="display:flex;flex-wrap:wrap;gap:16px;padding-top:2px;font-size:10.5px;color:#334155;">
                    ${
                      data.preparedByNameAmharic?.trim()
                        ? `<span>ስም (አማርኛ)፡ <strong>${escapePdfHtml(data.preparedByNameAmharic.trim())}</strong></span>`
                        : ''
                    }
                    ${
                      data.preparedByTitleAmharic?.trim()
                        ? `<span>የስራ መደብ፡ <strong>${escapePdfHtml(data.preparedByTitleAmharic.trim())}</strong></span>`
                        : ''
                    }
                  </div>`
                : ''
            }
          </div>
        </div>
      </div>
    </div>

    ${recoverySectionHtml}
  </div>`;
}

export async function downloadTowingRequestPdf(
  data: TowingRequestSheetData
): Promise<void> {
  const safeId = (data.claimFileNo || data.claimRef || 'towing-request')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 60);
  await downloadMarkupAsPdf(
    buildTowingRequestPdfHtml(data),
    `Towing_Request_${safeId}.pdf`
  );
}

const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';

export type TowingFormSectionTab = 'all' | 'part1' | 'part2';

export function TowingRequestFormFields({
  value,
  onChange,
  disabled = false,
  canEditRequester = false,
  canEditRecovery = false,
  recoveryLockedReason,
  defaultSection = 'all',
}: {
  value: TowingRequestFillValues;
  onChange: (next: TowingRequestFillValues) => void;
  disabled?: boolean;
  canEditRequester?: boolean;
  canEditRecovery?: boolean;
  recoveryLockedReason?: string;
  defaultSection?: TowingFormSectionTab;
}) {
  const [activeSection, setActiveSection] =
    useState<TowingFormSectionTab>(defaultSection);

  useEffect(() => {
    setActiveSection(defaultSection);
  }, [defaultSection]);

  const requesterDisabled = disabled || !canEditRequester;
  const recoveryDisabled = disabled || !canEditRecovery;
  const patch = (partial: Partial<TowingRequestFillValues>) => {
    if (requesterDisabled) return;
    const next: TowingRequestFillValues = { ...value, ...partial };
    if (
      Object.prototype.hasOwnProperty.call(partial, 'requestDate') &&
      (!value.recoveryReceivedDate.trim() ||
        value.recoveryReceivedDate.trim() === value.requestDate.trim())
    ) {
      next.recoveryReceivedDate = (partial.requestDate ?? '').trim();
    }
    onChange(next);
  };
  const syncPrimaryCraneInList = (
    next: TowingRequestFillValues
  ): TowingAssignedCraneRecord[] => {
    const existing = Array.isArray(next.assignedCranes) ? next.assignedCranes : [];
    const extras = existing.slice(1);
    const primary: TowingAssignedCraneRecord = {
      id: existing[0]?.id || 'crane-1',
      plateNumber: next.assignedCranePlateNo.trim(),
      assignedDate: next.assignedCraneDate.trim() || undefined,
      craneOwnership: next.craneOwnership || '',
      craneOwnershipDetail: next.craneOwnershipDetail.trim() || undefined,
      driverName: next.driverName.trim() || undefined,
      driverDate: next.driverDate.trim() || undefined,
      driverPhone: next.driverPhone.trim() || undefined,
      driverSignatureDate: next.driverSignatureDate.trim() || undefined,
      driverSignatureTime: next.driverSignatureTime.trim() || undefined,
      roleNote: existing[0]?.roleNote,
    };
    const hasPrimary = Boolean(
      primary.plateNumber ||
        primary.assignedDate ||
        primary.craneOwnership ||
        primary.craneOwnershipDetail ||
        primary.driverName ||
        primary.driverPhone ||
        primary.roleNote
    );
    if (!hasPrimary && extras.length === 0) return [];
    return [primary, ...extras];
  };

  const patchRecovery = (partial: Partial<TowingRequestFillValues>) => {
    if (recoveryDisabled) return;
    const merged: TowingRequestFillValues = { ...value, ...partial };
    if (!Object.prototype.hasOwnProperty.call(partial, 'assignedCranes')) {
      merged.assignedCranes = syncPrimaryCraneInList(merged);
    }
    onChange(merged);
  };

  const additionalFormCranes = (value.assignedCranes || []).slice(1);
  const handleAddAdditionalCrane = () => {
    if (recoveryDisabled) return;
    const baseList = syncPrimaryCraneInList(value);
    const currentList: TowingAssignedCraneRecord[] =
      baseList.length > 0
        ? baseList
        : [
            {
              id: 'crane-1',
              plateNumber: value.assignedCranePlateNo.trim(),
              assignedDate: value.assignedCraneDate.trim() || undefined,
              craneOwnership: value.craneOwnership || '',
              craneOwnershipDetail: value.craneOwnershipDetail.trim() || undefined,
              driverName: value.driverName.trim() || undefined,
              driverDate: value.driverDate.trim() || undefined,
              driverPhone: value.driverPhone.trim() || undefined,
              driverSignatureDate: value.driverSignatureDate.trim() || undefined,
              driverSignatureTime: value.driverSignatureTime.trim() || undefined,
            },
          ];
    if (currentList.length >= 6) return;
    const newCrane: TowingAssignedCraneRecord = {
      id: `crane-${Date.now()}-${currentList.length + 1}`,
      plateNumber: '',
      assignedDate: value.assignedCraneDate || value.recoveryReceivedDate || '',
      craneOwnership: value.craneOwnership || '',
      craneOwnershipDetail: '',
      driverName: '',
      driverDate: value.driverDate || '',
      driverPhone: '',
      driverSignatureDate: value.driverSignatureDate || '',
      driverSignatureTime: '',
      roleNote: '',
    };
    patchRecovery({ assignedCranes: [...currentList, newCrane] });
  };

  const handleUpdateAdditionalCrane = (
    extraIdx: number,
    partial: Partial<TowingAssignedCraneRecord>
  ) => {
    if (recoveryDisabled) return;
    const currentList = syncPrimaryCraneInList(value);
    if (currentList.length === 0) return;
    const targetIdx = extraIdx + 1;
    const nextList = currentList.map((entry, idx) =>
      idx === targetIdx ? { ...entry, ...partial } : entry
    );
    patchRecovery({ assignedCranes: nextList });
  };

  const handleRemoveAdditionalCrane = (extraIdx: number) => {
    if (recoveryDisabled) return;
    const currentList = syncPrimaryCraneInList(value);
    const targetIdx = extraIdx + 1;
    const nextList = currentList.filter((_, idx) => idx !== targetIdx);
    const primary = nextList[0];
    const hasPrimary =
      primary &&
      Boolean(
        primary.plateNumber ||
          primary.assignedDate ||
          primary.craneOwnership ||
          primary.craneOwnershipDetail ||
          primary.driverName ||
          primary.driverPhone ||
          primary.roleNote
      );
    patchRecovery({
      assignedCranes: nextList.length === 1 && !hasPrimary ? [] : nextList,
    });
  };

  const showPart1 = activeSection === 'all' || activeSection === 'part1';
  const showPart2 = activeSection === 'all' || activeSection === 'part2';

  return (
    <div className="space-y-4">
      {/* Section View Switcher for Comfortable Editing & Correction */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <span className="text-[11px] font-semibold text-slate-700">
          Form Section View:
        </span>
        <div className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveSection('all')}
            className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
              activeSection === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            Both Sections (Part I &amp; II)
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('part1')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
              activeSection === 'part1'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <span>Part I · በጠያቂው የሚሞላ</span>
            {requesterDisabled && <Lock className="h-3 w-3 opacity-75" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('part2')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
              activeSection === 'part2'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <span>Part II · በሪከቨሪ ዋና ክፍል የሚሞላ</span>
            {recoveryDisabled && <Lock className="h-3 w-3 opacity-75" />}
          </button>
        </div>
      </div>

      {showPart1 && (
      <fieldset
        disabled={requesterDisabled}
        className="space-y-4 disabled:cursor-not-allowed"
      >
      {/* Header metadata */}
      <div
        className={`rounded-lg border border-slate-200 bg-white p-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 ${
          requesterDisabled ? 'opacity-80' : ''
        }`}
      >
        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            ድርጅት (Organization)
          </label>
          <input
            type="text"
            value={value.organizationAmharicName}
            onChange={(e) => patch({ organizationAmharicName: e.target.value })}
            placeholder={DEFAULT_TOWING_ORG_AMHARIC}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            የጠያቂው ቅርንጫፍ / ዲስትሪክት ራስጌ (Requester Header Branch)
          </label>
          <input
            type="text"
            value={value.districtAmharicName}
            onChange={(e) => patch({ districtAmharicName: e.target.value })}
            placeholder="Requester branch name"
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            ሪከቨሪ ዋና ክፍል ፋክስ ቁጥር
          </label>
          <input
            type="text"
            value={value.recoveryFaxNumber}
            onChange={(e) => patch({ recoveryFaxNumber: e.target.value })}
            placeholder={DEFAULT_TOWING_FAX_NUMBER}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            ቀን (Request Date) *
          </label>
          <div className="mt-1">
            <DualCalendarDateInput
              value={value.requestDate}
              onChange={(next) => patch({ requestDate: next })}
              disabled={requesterDisabled}
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-700">
            Calendar Display Format
          </label>
          <select
            value={value.requestDateFormat}
            onChange={(e) =>
              patch({
                requestDateFormat: normalizeCalendarDateFormat(
                  e.target.value,
                  'ec'
                ),
              })
            }
            className={INPUT_CLASS}
          >
            <option value="ec">Ethiopian Calendar (EC — ዓ.ም)</option>
            <option value="gc">Gregorian Calendar (GC)</option>
            <option value="both">Both (EC / GC)</option>
          </select>
        </div>
      </div>

      {/* Part I: Filled by Requester (Claim Adjuster only) */}
      <div
        className={`rounded-lg border p-4 space-y-4 ${
          requesterDisabled
            ? 'border-slate-200 bg-slate-100/80 opacity-85'
            : 'border-emerald-200 bg-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <p className="text-xs font-bold text-slate-900">
            በጠያቂው የሚሞላ (Part I — Filled by Requester)
          </p>
          {canEditRequester && !disabled ? (
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
              Active · Claim Adjuster
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">
              <Lock className="h-3 w-3 shrink-0 text-slate-500" />
              Claim Adjuster Only · በጠያቂው ብቻ የሚሞላ
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              1. የዓብይ ቅርንጫፍ ስም (Main Branch)
            </label>
            <input
              type="text"
              value={value.mainBranchName}
              onChange={(e) => patch({ mainBranchName: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              2. የባለንብረቱ ሙሉ ስም (Insured Name) *
            </label>
            <input
              type="text"
              value={value.insuredName}
              onChange={(e) => patch({ insuredName: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              3. የካሣ ማህደር ቁጥር (Claim File No.) *
            </label>
            <input
              type="text"
              value={value.claimFileNo}
              onChange={(e) => patch({ claimFileNo: e.target.value })}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              4. የሠሌዳ ቁጥር (Plate No.) *
            </label>
            <input
              type="text"
              value={value.plateNumber}
              onChange={(e) => patch({ plateNumber: e.target.value })}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        </div>

        {/* Item 5: Vehicle & Trailer */}
        <div className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[11px] font-semibold text-slate-800">
              5. የተሽከርካሪው ዓይነት፡-
            </span>
            {(
              [
                ['dry_cargo', 'የደረቅ ጭነት'],
                ['liquid', 'የፈሳሽ'],
                ['bus', 'አውቶቡስ'],
                ['other', 'ሌላ'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="inline-flex items-center gap-1.5 text-xs text-slate-800 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={value.vehicleCategory === key}
                  onChange={() =>
                    patch({
                      vehicleCategory: value.vehicleCategory === key ? '' : key,
                    })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-800 focus:ring-emerald-700"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                የዋናው መኪና የአክስል ብዛት (Axles)
              </label>
              <input
                type="text"
                value={value.mainVehicleAxleCount}
                onChange={(e) =>
                  patch({ mainVehicleAxleCount: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                የጐማ ብዛት (Tires)
              </label>
              <input
                type="text"
                value={value.mainVehicleTireCount}
                onChange={(e) =>
                  patch({ mainVehicleTireCount: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                ሌላ አይነት ቢገለጽ (Specify Vehicle)
              </label>
              <input
                type="text"
                value={value.vehicleCategoryOther}
                onChange={(e) =>
                  patch({
                    vehicleCategoryOther: e.target.value,
                    vehicleType: e.target.value,
                  })
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-2">
            <div className="flex flex-wrap items-center gap-3 pb-1.5">
              <span className="text-[11px] font-semibold text-slate-800">
                የተሳቢው ዓይነት፤
              </span>
              {(
                [
                  ['standard', 'መደበኛ'],
                  ['lowbed', 'ሎውቤድ'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={value.trailerType === key}
                    onChange={() =>
                      patch({
                        trailerType: value.trailerType === key ? '' : key,
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-800 focus:ring-emerald-700"
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="w-36">
              <label className="block text-[11px] font-medium text-slate-700">
                የተሳቢ አክስል ብዛት
              </label>
              <input
                type="text"
                value={value.trailerAxleCount}
                onChange={(e) => patch({ trailerAxleCount: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
            <div className="w-36">
              <label className="block text-[11px] font-medium text-slate-700">
                የተሳቢ ጐማ ብዛት
              </label>
              <input
                type="text"
                value={value.trailerTireCount}
                onChange={(e) => patch({ trailerTireCount: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Item 6: Accident Type */}
        <div className="flex flex-wrap items-center gap-4 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
          <span className="text-[11px] font-semibold text-slate-800">
            6. የአደጋው ዓይነት፤
          </span>
          {(
            [
              ['collision', 'ግጭት (Collision)'],
              ['overturn', 'ግልብጥ (Overturn)'],
              ['fire', 'ቃጠሎ (Fire)'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="inline-flex items-center gap-1.5 text-xs text-slate-800 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={value.accidentType === key}
                onChange={() =>
                  patch({
                    accidentType: value.accidentType === key ? '' : key,
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-800 focus:ring-emerald-700"
              />
              {label}
            </label>
          ))}
        </div>

        {/* Item 7: Accident Date & Location */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              7. አደጋ የደረሰበት ቀን
            </label>
            <div className="mt-1">
              <DualCalendarDateInput
                value={value.accidentDate}
                onChange={(next) => patch({ accidentDate: next })}
                disabled={requesterDisabled}
              />
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                ቦታ (Accident Location)
              </label>
              <input
                type="text"
                value={value.pickupLocation}
                onChange={(e) => patch({ pickupLocation: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                ከአ.አ. በኪሎ ሜትር (KM from Addis)
              </label>
              <input
                type="text"
                value={value.distanceFromAddisKm}
                onChange={(e) => patch({ distanceFromAddisKm: e.target.value })}
                placeholder="e.g. 95 ኪ.ሜ"
                className={INPUT_CLASS}
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700">
              የቦታ አቀማመጥ (Terrain / Site)
            </label>
            <input
              type="text"
              value={value.siteTerrainCondition}
              onChange={(e) => patch({ siteTerrainCondition: e.target.value })}
              placeholder="e.g. አስፋልት ዳር / ገደል"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {/* Items 8 - 12 */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-700">
              8. አደጋ የደረሰበት ተሽከርካሪ ጐማዎች መኖራቸው፤ ብልሽት እንደሌላቸው ይገለጽ
            </label>
            <input
              type="text"
              value={value.tiresPresentAndCondition}
              onChange={(e) =>
                patch({ tiresPresentAndCondition: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              9. ካሬሎ ያስፈልግ እንደሆነ ይገለጽ
            </label>
            <input
              type="text"
              value={value.forkliftRequired}
              onChange={(e) => patch({ forkliftRequired: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              10. የተሽከርካሪው ጭነት መራገፉ ይገለጽ
            </label>
            <input
              type="text"
              value={value.cargoUnloadedStatus}
              onChange={(e) => patch({ cargoUnloadedStatus: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              11. የፖሊስ ቴክኒክ ምርመራ መደረጉ ይገለጽ
            </label>
            <input
              type="text"
              value={value.policeTechnicalInspectionStatus}
              onChange={(e) =>
                patch({ policeTechnicalInspectionStatus: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700">
              12. የተሽከርካሪው ጥበቃ ክፍያ መፈጸሙ ይገለጽ
            </label>
            <input
              type="text"
              value={value.guardFeePaidStatus}
              onChange={(e) => patch({ guardFeePaidStatus: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {/* Item 13 */}
        <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-3">
          <p className="text-[11px] font-semibold text-slate-800">
            13. ተሽከርካሪውን በቦታው ላይ በመገኘት የሚያስረክብ ባለንብረት/ወኪል እና ኢንስፔክተር
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                የባለንብረት/ወኪል ስም
              </label>
              <input
                type="text"
                value={value.handoverRepresentativeName}
                onChange={(e) =>
                  patch({ handoverRepresentativeName: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                የስልክ ቁጥር
              </label>
              <input
                type="text"
                value={value.handoverPhone}
                onChange={(e) =>
                  patch({
                    handoverPhone: e.target.value,
                    contactPhone: e.target.value,
                  })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  ወረዳ
                </label>
                <input
                  type="text"
                  value={value.handoverWoreda}
                  onChange={(e) => patch({ handoverWoreda: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  ቀበሌ
                </label>
                <input
                  type="text"
                  value={value.handoverKebele}
                  onChange={(e) => patch({ handoverKebele: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  የቤት ቁጥር
                </label>
                <input
                  type="text"
                  value={value.handoverHouseNo}
                  onChange={(e) => patch({ handoverHouseNo: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                ኢንቨሲትጌተር ስም
              </label>
              <input
                type="text"
                value={value.investigatorName}
                onChange={(e) => patch({ investigatorName: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                ዲስትሪክት/ቅርንጫፍ
              </label>
              <input
                type="text"
                value={value.investigatorDistrictBranch}
                onChange={(e) =>
                  patch({ investigatorDistrictBranch: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                የጠያቂው ስምና ፊርማ
              </label>
              <input
                type="text"
                value={value.requesterNameAndTitle}
                onChange={(e) =>
                  patch({ requesterNameAndTitle: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                /ሊድ ክሌምስ ቲም/
              </label>
              <input
                type="text"
                value={value.leadClaimsTeamName}
                onChange={(e) => patch({ leadClaimsTeamName: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>
      </div>
      </fieldset>
      )}

      {activeSection === 'part2' && (
        <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] text-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">
              Part I Request Context:
            </span>
            <button
              type="button"
              onClick={() => setActiveSection('part1')}
              className="text-[11px] font-medium text-emerald-800 hover:underline"
            >
              View / Check Full Part I
            </button>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
            <span>
              File:{' '}
              <strong className="font-mono text-slate-900">
                {value.claimFileNo || '—'}
              </strong>
            </span>
            <span>
              Plate:{' '}
              <strong className="font-mono text-slate-900">
                {value.plateNumber || '—'}
              </strong>
            </span>
            <span>
              Insured:{' '}
              <strong className="text-slate-900">
                {value.insuredName || '—'}
              </strong>
            </span>
            <span>
              Branch:{' '}
              <strong className="text-slate-900">
                {value.mainBranchName || '—'}
              </strong>
            </span>
            <span>
              Location:{' '}
              <strong className="text-slate-900">
                {value.pickupLocation || '—'}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Part II: Filled by Recovery Main Division (Tower Supervisor only) */}
      {showPart2 && (
      <div
        className={`rounded-lg border p-4 space-y-4 ${
          recoveryDisabled
            ? 'border-slate-200 bg-slate-100/80 opacity-85'
            : 'border-emerald-200 bg-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div>
            <p className="text-xs font-bold text-slate-900">
              በሪከቨሪ ዋና ክፍል የሚሞላ (Part II — Filled by Recovery Main Division)
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Recovery intake registration, crane allocation, driver assignment, and supervisor sign-off.
            </p>
          </div>
          {canEditRecovery && !disabled ? (
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
              Active · Tower Supervisor
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">
              <Lock className="h-3 w-3 shrink-0 text-slate-500" />
              {recoveryLockedReason ||
                'Tower Supervisor Only · በመጐተቻና ሪከቨሪ ሱፐርቫይዘር ብቻ የሚሞላ'}
            </span>
          )}
        </div>

        <fieldset
          disabled={recoveryDisabled}
          className="space-y-4 disabled:cursor-not-allowed"
        >
          {/* Sub-group A: Intake & Crane Assignment (Items 1 - 4) */}
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-3">
            <p className="text-[11px] font-semibold text-slate-800">
              Intake &amp; Crane Allocation (ተራ ቁጥር 1 – 4)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  1. መጠየቂያ የደረሰበት ቀን
                </label>
                <div className="mt-1">
                  <DualCalendarDateInput
                    value={value.recoveryReceivedDate || value.requestDate}
                    onChange={(next) =>
                      patchRecovery({ recoveryReceivedDate: next })
                    }
                    disabled={recoveryDisabled}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  4. የተመደበበት ቀን
                </label>
                <div className="mt-1">
                  <DualCalendarDateInput
                    value={value.assignedCraneDate}
                    onChange={(next) =>
                      patchRecovery({ assignedCraneDate: next })
                    }
                    disabled={recoveryDisabled}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  2. የመዝገብ ቁጥር (Register No.)
                </label>
                <input
                  type="text"
                  value={value.recoveryRegisterNo}
                  onChange={(e) =>
                    patchRecovery({ recoveryRegisterNo: e.target.value })
                  }
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  3. የተመደበው ክሬን ሠሌዳ ቁጥር
                </label>
                <input
                  type="text"
                  value={value.assignedCranePlateNo}
                  onChange={(e) =>
                    patchRecovery({ assignedCranePlateNo: e.target.value })
                  }
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
          </div>

          {/* Sub-group B: Crane Ownership (Item 5) */}
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            <p className="text-[11px] font-semibold text-slate-800">
              5. የተመደበው ክሬን ባለቤትነት (Crane Ownership)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
              <div className="flex flex-wrap items-center gap-3 pb-1">
                <label
                  className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${
                    value.craneOwnership === 'rented'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-slate-300 bg-white text-slate-800'
                  } ${recoveryDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                >
                  <input
                    type="checkbox"
                    checked={value.craneOwnership === 'rented'}
                    onChange={() =>
                      patchRecovery({
                        craneOwnership:
                          value.craneOwnership === 'rented' ? '' : 'rented',
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-800 focus:ring-emerald-700 disabled:cursor-not-allowed"
                  />
                  በኪራይ (Rented)
                </label>
                <label
                  className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium ${
                    value.craneOwnership === 'company'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-slate-300 bg-white text-slate-800'
                  } ${recoveryDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                >
                  <input
                    type="checkbox"
                    checked={value.craneOwnership === 'company'}
                    onChange={() =>
                      patchRecovery({
                        craneOwnership:
                          value.craneOwnership === 'company' ? '' : 'company',
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-800 focus:ring-emerald-700 disabled:cursor-not-allowed"
                  />
                  ከድርጅቱ (Company-Owned)
                </label>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  ዝርዝር / አቅራቢ ስም (Unit or Rental Provider)
                </label>
                <input
                  type="text"
                  value={value.craneOwnershipDetail}
                  onChange={(e) =>
                    patchRecovery({
                      craneOwnershipDetail: e.target.value,
                      towingProvider: e.target.value,
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {/* Sub-group C: Driver & Supervisor Sign-Off (Item 6) */}
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-3">
            <p className="text-[11px] font-semibold text-slate-800">
              6. የሾፌር እና የሪከቨሪ ሱፐርቫይዘር መረጃ (Driver &amp; Supervisor Sign-Off)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  የሾፌር ስም (Driver Name)
                </label>
                <input
                  type="text"
                  value={value.driverName}
                  onChange={(e) => patchRecovery({ driverName: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  ስልክ ቁጥር (Driver Phone)
                </label>
                <input
                  type="text"
                  value={value.driverPhone}
                  onChange={(e) => patchRecovery({ driverPhone: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  ቀን (Driver Date)
                </label>
                <div className="mt-1">
                  <DualCalendarDateInput
                    value={value.driverDate}
                    onChange={(next) => patchRecovery({ driverDate: next })}
                    disabled={recoveryDisabled}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  የሾፌሩ ፊርማ ቀን
                </label>
                <div className="mt-1">
                  <DualCalendarDateInput
                    value={value.driverSignatureDate}
                    onChange={(next) =>
                      patchRecovery({ driverSignatureDate: next })
                    }
                    disabled={recoveryDisabled}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  ሰዓት (Time)
                </label>
                <input
                  type="text"
                  value={value.driverSignatureTime}
                  onChange={(e) =>
                    patchRecovery({ driverSignatureTime: e.target.value })
                  }
                  placeholder="e.g. 4:30 ጠዋት"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  {additionalFormCranes.length > 0
                    ? 'የመጐተቻና ሪከቨሪ ሱፐርቫይዘር ስምና ፊርማ'
                    : 'የመጐተቻና ሪከቨሪ ሱፐርቫይዘር ስምና ፊርማ'}
                </label>
                <input
                  type="text"
                  value={value.recoverySupervisorName}
                  onChange={(e) =>
                    patchRecovery({ recoverySupervisorName: e.target.value })
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {/* Sub-group D: Additional Cranes (when more than one crane is required for towing) */}
          <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-slate-800">
                  Additional Cranes / ተጨማሪ ክሬኖች ({additionalFormCranes.length + 1} Crane
                  {additionalFormCranes.length > 0 ? 's' : ''} Total)
                </p>
                <p className="text-[10.5px] text-slate-500">
                  Add extra recovery cranes when heavy recovery or lifting requires more than one crane.
                </p>
              </div>
              <button
                type="button"
                disabled={recoveryDisabled || additionalFormCranes.length >= 5}
                onClick={handleAddAdditionalCrane}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Additional Crane
              </button>
            </div>

            {additionalFormCranes.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Single primary crane assigned above. Click &ldquo;Add Additional Crane&rdquo; if another crane is needed for this towing job.
              </p>
            ) : (
              <div className="space-y-3">
                {additionalFormCranes.map((crane, extraIdx) => (
                  <div
                    key={crane.id || `extra-crane-${extraIdx}`}
                    className="rounded-md border border-slate-300 bg-white p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-[11px] font-bold text-slate-900">
                        Crane #{extraIdx + 2} (ተጨማሪ ክሬን #{extraIdx + 2})
                      </span>
                      <button
                        type="button"
                        disabled={recoveryDisabled}
                        onClick={() => handleRemoveAdditionalCrane(extraIdx)}
                        className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-medium text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          የክሬን ሠሌዳ ቁጥር (Crane Plate No.)
                        </label>
                        <input
                          type="text"
                          value={crane.plateNumber}
                          onChange={(e) =>
                            handleUpdateAdditionalCrane(extraIdx, {
                              plateNumber: e.target.value,
                            })
                          }
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          የተመደበበት ቀን (Assigned Date)
                        </label>
                        <div className="mt-1">
                          <DualCalendarDateInput
                            value={crane.assignedDate || ''}
                            onChange={(next) =>
                              handleUpdateAdditionalCrane(extraIdx, {
                                assignedDate: next,
                              })
                            }
                            disabled={recoveryDisabled}
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:items-end">
                        <div className="flex flex-wrap items-center gap-2.5 pb-0.5">
                          <label
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                              crane.craneOwnership === 'rented'
                                ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                                : 'border-slate-300 bg-white text-slate-800'
                            } ${recoveryDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                          >
                            <input
                              type="checkbox"
                              checked={crane.craneOwnership === 'rented'}
                              onChange={() =>
                                handleUpdateAdditionalCrane(extraIdx, {
                                  craneOwnership:
                                    crane.craneOwnership === 'rented'
                                      ? ''
                                      : 'rented',
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-800 focus:ring-emerald-700 disabled:cursor-not-allowed"
                            />
                            በኪራይ (Rented)
                          </label>
                          <label
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                              crane.craneOwnership === 'company'
                                ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                                : 'border-slate-300 bg-white text-slate-800'
                            } ${recoveryDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                          >
                            <input
                              type="checkbox"
                              checked={crane.craneOwnership === 'company'}
                              onChange={() =>
                                handleUpdateAdditionalCrane(extraIdx, {
                                  craneOwnership:
                                    crane.craneOwnership === 'company'
                                      ? ''
                                      : 'company',
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-400 text-emerald-800 focus:ring-emerald-700 disabled:cursor-not-allowed"
                            />
                            ከድርጅቱ (Company-Owned)
                          </label>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700">
                            ዝርዝር / አቅራቢ ስም (Unit or Rental Provider)
                          </label>
                          <input
                            type="text"
                            value={crane.craneOwnershipDetail || ''}
                            onChange={(e) =>
                              handleUpdateAdditionalCrane(extraIdx, {
                                craneOwnershipDetail: e.target.value,
                              })
                            }
                            className={INPUT_CLASS}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          የሾፌር ስም (Driver Name)
                        </label>
                        <input
                          type="text"
                          value={crane.driverName || ''}
                          onChange={(e) =>
                            handleUpdateAdditionalCrane(extraIdx, {
                              driverName: e.target.value,
                            })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          ስልክ ቁጥር (Driver Phone)
                        </label>
                        <input
                          type="text"
                          value={crane.driverPhone || ''}
                          onChange={(e) =>
                            handleUpdateAdditionalCrane(extraIdx, {
                              driverPhone: e.target.value,
                            })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          ቀን (Driver Date)
                        </label>
                        <div className="mt-1">
                          <DualCalendarDateInput
                            value={crane.driverDate || ''}
                            onChange={(next) =>
                              handleUpdateAdditionalCrane(extraIdx, {
                                driverDate: next,
                              })
                            }
                            disabled={recoveryDisabled}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          የሾፌሩ ፊርማ ቀን
                        </label>
                        <div className="mt-1">
                          <DualCalendarDateInput
                            value={crane.driverSignatureDate || ''}
                            onChange={(next) =>
                              handleUpdateAdditionalCrane(extraIdx, {
                                driverSignatureDate: next,
                              })
                            }
                            disabled={recoveryDisabled}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          ሰዓት (Time)
                        </label>
                        <input
                          type="text"
                          value={crane.driverSignatureTime || ''}
                          onChange={(e) =>
                            handleUpdateAdditionalCrane(extraIdx, {
                              driverSignatureTime: e.target.value,
                            })
                          }
                          placeholder="e.g. 4:30 ጠዋት"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700">
                          ተልዕኮ / ማስታወሻ (Role / Note)
                        </label>
                        <input
                          type="text"
                          value={crane.roleNote || ''}
                          onChange={(e) =>
                            handleUpdateAdditionalCrane(extraIdx, {
                              roleNote: e.target.value,
                            })
                          }
                          placeholder="e.g. Support lift / trailer crane"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </fieldset>
      </div>
      )}
    </div>
  );
}

function extractFillValues(data: TowingRequestSheetData): TowingRequestFillValues {
  return {
    organizationAmharicName: data.organizationAmharicName,
    districtAmharicName: data.districtAmharicName,
    recoveryFaxNumber: data.recoveryFaxNumber,
    mainBranchName: data.mainBranchName,
    claimFileNo: data.claimFileNo,
    requestDate: data.requestDate,
    requestDateFormat: data.requestDateFormat,
    insuredName: data.insuredName,
    plateNumber: data.plateNumber,
    vehicleCategory: data.vehicleCategory,
    vehicleCategoryOther: data.vehicleCategoryOther,
    mainVehicleAxleCount: data.mainVehicleAxleCount,
    mainVehicleTireCount: data.mainVehicleTireCount,
    trailerType: data.trailerType,
    trailerAxleCount: data.trailerAxleCount,
    trailerTireCount: data.trailerTireCount,
    accidentType: data.accidentType,
    accidentDate: data.accidentDate,
    pickupLocation: data.pickupLocation,
    destinationLocation: data.destinationLocation,
    distanceFromAddisKm: data.distanceFromAddisKm,
    siteTerrainCondition: data.siteTerrainCondition,
    tiresPresentAndCondition: data.tiresPresentAndCondition,
    forkliftRequired: data.forkliftRequired,
    cargoUnloadedStatus: data.cargoUnloadedStatus,
    policeTechnicalInspectionStatus: data.policeTechnicalInspectionStatus,
    guardFeePaidStatus: data.guardFeePaidStatus,
    handoverRepresentativeName: data.handoverRepresentativeName,
    handoverWoreda: data.handoverWoreda,
    handoverKebele: data.handoverKebele,
    handoverHouseNo: data.handoverHouseNo,
    handoverPhone: data.handoverPhone,
    investigatorName: data.investigatorName,
    investigatorDistrictBranch: data.investigatorDistrictBranch,
    requesterNameAndTitle: data.requesterNameAndTitle,
    leadClaimsTeamName: data.leadClaimsTeamName,
    recoveryReceivedDate: data.recoveryReceivedDate,
    recoveryRegisterNo: data.recoveryRegisterNo,
    assignedCranePlateNo: data.assignedCranePlateNo,
    assignedCraneDate: data.assignedCraneDate,
    craneOwnership: data.craneOwnership,
    craneOwnershipDetail: data.craneOwnershipDetail,
    driverName: data.driverName,
    driverDate: data.driverDate,
    driverPhone: data.driverPhone,
    driverSignatureDate: data.driverSignatureDate,
    driverSignatureTime: data.driverSignatureTime,
    assignedCranes: getEffectiveAssignedCranes(data),
    recoverySupervisorName: data.recoverySupervisorName,
    towingProvider: data.towingProvider,
    cityLocation: data.cityLocation,
    vehicleType: data.vehicleType,
    contactPhone: data.contactPhone,
    notes: data.notes,
  };
}

interface TowingRequestPrintModalProps {
  open: boolean;
  data: TowingRequestSheetData;
  initialViewMode?: 'form' | 'pdf';
  initialEditing?: boolean;
  initialSection?: TowingFormSectionTab;
  canEditFill?: boolean;
  canEditRequester?: boolean;
  canEditRecovery?: boolean;
  recoveryLockedReason?: string;
  onSaveFill?: (fill: TowingRequestFillValues) => Promise<void> | void;
  onClose: () => void;
}

export function TowingRequestPrintModal({
  open,
  data,
  initialViewMode = 'form',
  initialEditing = false,
  initialSection = 'all',
  canEditFill = false,
  canEditRequester = false,
  canEditRecovery = false,
  recoveryLockedReason,
  onSaveFill,
  onClose,
}: TowingRequestPrintModalProps) {
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [editing, setEditing] = useState(initialEditing);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [draft, setDraft] = useState<TowingRequestFillValues>(() =>
    extractFillValues(data)
  );

  useEffect(() => {
    setViewMode(initialViewMode);
  }, [initialViewMode, open]);

  useEffect(() => {
    if (open) {
      setEditing(initialEditing);
    }
  }, [initialEditing, open]);

  useEffect(() => {
    setDraft(extractFillValues(data));
  }, [data]);

  const activeData: TowingRequestSheetData = useMemo(
    () => ({
      ...data,
      ...draft,
      organizationAmharicName:
        draft.organizationAmharicName.trim() || data.organizationAmharicName,
    }),
    [data, draft]
  );

  const activeHtml = useMemo(
    () => (open && viewMode === 'pdf' ? buildTowingRequestPdfHtml(activeData) : ''),
    [open, viewMode, activeData]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || viewMode !== 'pdf' || !activeHtml) return;
    let cancelled = false;
    let createdUrl = '';
    setPdfLoading(true);
    setPdfError('');
    createMarkupPdfBlobUrl(activeHtml)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setPdfUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setPdfError(
            'Unable to render the inline PDF preview. Try Download PDF or Document View.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setPdfLoading(false);
      });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [open, viewMode, activeHtml]);

  if (!open) return null;

  const handlePrint = () => {
    document.body.classList.add('printing-survey-sheet');
    const cleanup = () => {
      document.body.classList.remove('printing-survey-sheet');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1200);
  };

  const canOpenEditor =
    Boolean(canEditFill) &&
    Boolean(onSaveFill) &&
    (canEditRequester || canEditRecovery);

  const canSaveFill = canEditRequester
    ? Boolean(draft.claimFileNo.trim()) &&
      Boolean(draft.requestDate.trim()) &&
      Boolean(draft.plateNumber.trim()) &&
      Boolean(draft.insuredName.trim())
    : canEditRecovery;

  const handleSave = async () => {
    if (!onSaveFill || saving || !canSaveFill) return;
    setSaving(true);
    try {
      await onSaveFill(draft);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="survey-sheet-portal fixed inset-0 z-[70] flex flex-col bg-slate-900/75 backdrop-blur-xs">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-900 px-4 py-2.5 text-white">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="h-4 w-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">
              {activeData.titleLine1Amharic} —{' '}
              {activeData.claimFileNo || activeData.claimRef}
            </p>
            <p className="truncate text-[11px] text-slate-300">
              {activeData.mainBranchName
                ? `${activeData.mainBranchName} · `
                : ''}
              {activeData.plateNumber || 'Draft Towing Request'}
              {activeData.recoveryFaxNumber
                ? ` · Fax ${activeData.recoveryFaxNumber}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-md border border-slate-700 bg-slate-800 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('form')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium ${
                viewMode === 'form'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <FileText className="h-3 w-3" />
              Document View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pdf')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium ${
                viewMode === 'pdf'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <Eye className="h-3 w-3" />
              PDF Format
            </button>
          </div>

          {canOpenEditor && (
            <button
              type="button"
              onClick={() => setEditing((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                editing
                  ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                  : 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
              }`}
            >
              <Pencil className="h-3 w-3" />
              {editing
                ? 'Full Sheet View'
                : canEditRecovery && !canEditRequester
                ? 'Correction View · Part II'
                : 'Correction View'}
            </button>
          )}

          {viewMode === 'form' && (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-700"
            >
              <Printer className="h-3 w-3" />
              Print
            </button>
          )}

          <button
            type="button"
            disabled={downloading}
            onClick={async () => {
              if (downloading) return;
              setDownloading(true);
              try {
                await downloadTowingRequestPdf(activeData);
              } finally {
                setDownloading(false);
              }
            }}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-600 disabled:opacity-60"
          >
            <Download className="h-3 w-3" />
            {downloading ? 'Generating...' : 'Download PDF'}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Towing Request preview"
            className="inline-flex items-center justify-center rounded-md border border-slate-600 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {editing && canOpenEditor ? (
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left 6 Cols: Comfortable Two-Section Editor with Sticky Save Footer */}
          <div className="no-print flex h-full flex-col overflow-hidden border-b border-slate-200 bg-slate-100 text-slate-900 lg:col-span-6 lg:border-b-0 lg:border-r">
            <div className="border-b border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Correction &amp; Completion View
                </p>
                <p className="text-[11px] text-slate-500">
                  Changes update the live Amharic A4 sheet on the right in real time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDraft(extractFillValues(data))}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Edits
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <TowingRequestFormFields
                value={draft}
                onChange={setDraft}
                canEditRequester={canEditRequester}
                canEditRecovery={canEditRecovery}
                recoveryLockedReason={recoveryLockedReason}
                defaultSection={initialSection}
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 shrink-0">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close Editor
              </button>
              <button
                type="button"
                disabled={!canSaveFill || saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-800 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving
                  ? 'Saving...'
                  : canEditRecovery && !canEditRequester
                  ? 'Save Dispatch (Part II)'
                  : 'Save Corrections'}
              </button>
            </div>
          </div>

          {/* Right 6 Cols: Live Official Sheet / PDF Preview */}
          <div className="flex-1 overflow-auto p-4 sm:p-6 lg:col-span-6">
            {viewMode === 'form' ? (
              <div className="survey-sheet-page mx-auto w-full max-w-[820px] rounded-sm bg-white shadow-2xl ring-1 ring-slate-200">
                <TowingRequestDocumentSheet data={activeData} />
              </div>
            ) : (
              <div className="mx-auto flex h-full min-h-[70vh] w-full flex-col items-center justify-center rounded-lg bg-slate-800 p-2">
                {pdfLoading ? (
                  <p className="text-xs text-slate-200">Generating PDF preview...</p>
                ) : pdfError ? (
                  <p className="px-4 text-center text-xs text-amber-200">
                    {pdfError}
                  </p>
                ) : pdfUrl ? (
                  <iframe
                    src={pdfUrl}
                    title="Towing Request PDF Preview"
                    className="h-full min-h-[70vh] w-full rounded bg-white"
                  />
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4 sm:p-6">
          {viewMode === 'form' ? (
            <div className="survey-sheet-page mx-auto w-full max-w-[820px] rounded-sm bg-white shadow-2xl ring-1 ring-slate-200">
              <TowingRequestDocumentSheet data={activeData} />
            </div>
          ) : (
            <div className="mx-auto flex h-full min-h-[75vh] w-full max-w-4xl flex-col items-center justify-center rounded-lg bg-slate-800 p-2">
              {pdfLoading ? (
                <p className="text-xs text-slate-200">Generating PDF preview...</p>
              ) : pdfError ? (
                <p className="px-4 text-center text-xs text-amber-200">
                  {pdfError}
                </p>
              ) : pdfUrl ? (
                <iframe
                  src={pdfUrl}
                  title="Towing Request PDF Preview"
                  className="h-full min-h-[75vh] w-full rounded bg-white"
                />
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}
