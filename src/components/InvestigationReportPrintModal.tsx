import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  InvestigationReportBackItem,
  PortalUserPublic,
  SiteBrandingSettings,
  WorkflowAttachmentFile,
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
import { DualCalendarDateInput } from './DualCalendarDateInput';

export const DEFAULT_INVESTIGATION_ORG_AMHARIC = 'የኢትዮጵያ መድን ድርጅት';
export const DEFAULT_INVESTIGATION_TITLE_AMHARIC = 'የአደጋ ምርመራ ሪፖርት';
export const DEFAULT_INVESTIGATION_TITLE_ENGLISH =
  'ACCIDENT & CLAIM INVESTIGATION REPORT';
export const DEFAULT_INVESTIGATION_FRONT_SECTION_TITLE =
  'ክፍል 1 · የአደጋና የተሽከርካሪ ምርመራ መግለጫ (Front Report)';
export const DEFAULT_INVESTIGATION_BACK_SECTION_TITLE =
  'ክፍል 2 · የሪፖርቱ ጀርባ — ዝርዝር ማረጋገጫና አባሪዎች (Customizable Back Page)';
export const DEFAULT_INVESTIGATION_BACK_INTRO_NOTE =
  'ከዚህ በታች የተዘረዘሩት የምርመራ ነጥቦች በድርጅቱ/በቅርንጫፉ ፍላጎት መሠረት በቅንብር ወይም በሪፖርት ጊዜ ሊስተካከሉ ይችላሉ።';
export const DEFAULT_INVESTIGATION_BACK_CUSTOM_ITEMS: string[] = [
  'የአሽከርካሪው መንጃ ፈቃድ ትክክለኛነትና ቀን ተረጋግጧል (Driver license validity verified)',
  'የአደጋው ቦታና የተሽከርካሪው ጉዳት ከሪፖርቱ ጋር ይጣጣማል (Scene & damage consistency)',
  'የምስክሮችና የፖሊስ መረጃ ተገናዝቧል (Witness & police statements cross-checked)',
  'የሦስተኛ ወገን ተጠያቂነት/ክፍያ መነሻ አለ? (Third-party recovery potential)',
  'ማጭበርበር ወይም አጠራጣሪ ሁኔታ ታይቷል? (Fraud / red-flag indicators)',
  'ተጨማሪ ማስረጃ ወይም ሰነድ ያስፈልጋል? (Additional documents required)',
];
export const DEFAULT_INVESTIGATION_RECOMMENDATION_LABEL =
  'የመርማሪው ማጠቃለያ እና የውሳኔ ሐሳብ (Findings Recommendation)';
export const DEFAULT_INVESTIGATION_INVESTIGATOR_LABEL =
  'የመርማሪው ስምና ፊርማ (Investigator)';
export const DEFAULT_INVESTIGATION_REVIEWER_LABEL =
  'የክሌምስ / ዲስትሪክት ኃላፊ ማረጋገጫ (Reviewer / Manager)';
export const DEFAULT_INVESTIGATION_TERMS_NOTE =
  'ማሳሰቢያ፡- ይህ የምርመራ ሪፖርት እና ተያያዥ ፎቶ/ሰነድ አባሪዎች ለካሣ ግምገማና ውሳኔ አሰጣጥ በሚስጥር የሚያዙ ናቸው። / This investigation report and any optional photo or report attachments are confidential and prepared for claim evaluation.';

export type InvestigationReportSectionTab = 'all' | 'front' | 'back';
export type InvestigationPreviewPage = 'both' | 'front' | 'back';

export interface InvestigationReportFillValues {
  organizationAmharicName: string;
  districtAmharicName: string;
  reportRefNo: string;
  reportDate: string;
  reportDateFormat: CalendarDateFormat;
  claimFileNo: string;
  plateNumber: string;
  insuredName: string;
  driverName: string;
  vehicleType: string;
  accidentDate: string;
  accidentLocation: string;
  investigatorName: string;
  investigatorRole: string;
  investigationFindings: string;
  liabilityAssessment: string;
  recommendation: string;
  backPageEnabled: boolean;
  backPageTitle: string;
  backPageIntroNote: string;
  backPageItems: InvestigationReportBackItem[];
  backPageSummary: string;
  reviewedByName: string;
  photoAttachments: WorkflowAttachmentFile[];
  reportAttachments: WorkflowAttachmentFile[];
}

export interface InvestigationReportSheetData
  extends InvestigationReportFillValues {
  organizationEnglishName: string;
  organizationShortName: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  showLogos: boolean;
  showPhotoGallery: boolean;
  titleAmharic: string;
  titleEnglish: string;
  frontSectionTitle: string;
  recommendationLabel: string;
  investigatorLabel: string;
  reviewerLabel: string;
  termsNote: string;
  branchName: string;
  claimRef: string;
  preparedAt?: string;
  isOffRoadAsPoliceReport?: boolean;
  accountableParty?: string;
  approvalStatus?: 'Pending Approval' | 'Approved' | 'Returned';
  approvedByName?: string;
  approvedByRole?: string;
  approvedAt?: string;
}

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ALLOWED_PHOTO_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const ALLOWED_ATTACHMENT_PREFIXES = [
  'data:application/pdf;base64,',
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
];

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

export function resolveInvestigationLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
    branding?.investigationReportLogoDataUrl,
    branding?.handoverFormLogoDataUrl,
    branding?.towingRequestLogoDataUrl,
    branding?.releaseRequestLogoDataUrl,
    branding?.policeReportLogoDataUrl,
    branding?.logoDataUrl,
  ];
  for (const url of candidates) {
    const trimmed = url?.trim();
    if (isSafeImageSource(trimmed)) return trimmed;
  }
  return undefined;
}

export function resolveInvestigationRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
    branding?.investigationReportRightLogoDataUrl,
    branding?.handoverFormRightLogoDataUrl,
    branding?.towingRequestRightLogoDataUrl,
    branding?.releaseRequestRightLogoDataUrl,
  ];
  for (const url of candidates) {
    const trimmed = url?.trim();
    if (isSafeImageSource(trimmed)) return trimmed;
  }
  return undefined;
}

export function formatInvestigationDateDisplay(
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

function buildDefaultBackItemsFromBranding(
  branding?: SiteBrandingSettings
): InvestigationReportBackItem[] {
  const configured =
    branding?.investigationReportBackCustomItems !== undefined
      ? branding.investigationReportBackCustomItems
      : DEFAULT_INVESTIGATION_BACK_CUSTOM_ITEMS;
  return configured
    .map((label) => String(label || '').trim())
    .filter(Boolean)
    .slice(0, 25)
    .map((label, idx) => ({
      id: `inv-back-${idx + 1}`,
      label,
      answer: '',
      remarks: '',
    }));
}

export function createInitialInvestigationFillValues(
  claim: ExtendedClaimRecord | null | undefined,
  user: PortalUserPublic,
  branches: BranchInfo[],
  branding?: SiteBrandingSettings
): InvestigationReportFillValues {
  const saved = claim?.investigationReport;
  const branch = branches.find((b) => b.id === claim?.form.branchId);
  const branchLabel = (
    branch?.amharicName?.trim() ||
    claim?.branchName ||
    ''
  ).trim();
  const defaultVehicleType = [claim?.form.vehicleMake, claim?.form.vehicleYear]
    .filter(Boolean)
    .join(' ')
    .trim();

  const savedBackItems = Array.isArray(saved?.backPageItems)
    ? saved.backPageItems.map((item, idx) => ({
        id: item.id || `inv-back-${idx + 1}`,
        label: item.label || '',
        answer: item.answer || '',
        remarks: item.remarks || '',
      }))
    : undefined;

  return {
    organizationAmharicName:
      (
        saved?.organizationAmharicName ??
        branding?.investigationReportHeaderAmharic?.trim() ??
        branding?.organizationNameAmharic?.trim() ??
        DEFAULT_INVESTIGATION_ORG_AMHARIC
      ).trim() || DEFAULT_INVESTIGATION_ORG_AMHARIC,
    districtAmharicName: (
      saved?.districtAmharicName ??
      branding?.investigationReportDistrictAmharic?.trim() ??
      branchLabel
    ).trim(),
    reportRefNo: (
      saved?.reportRefNo ??
      `INV-${claim?.claimNumber || claim?.referenceNumber || 'DRAFT'}`
    ).trim(),
    reportDate: (
      saved?.reportDate ?? new Date().toISOString().slice(0, 10)
    ).trim(),
    reportDateFormat: normalizeCalendarDateFormat(
      saved?.reportDateFormat ?? branding?.investigationReportDateFormat,
      'ec'
    ),
    claimFileNo: (
      saved?.claimFileNo ??
      claim?.claimNumber ??
      claim?.referenceNumber ??
      ''
    ).trim(),
    plateNumber: (saved?.plateNumber ?? claim?.form.plateNumber ?? '').trim(),
    insuredName: (
      saved?.insuredName ??
      (resolveInsuredNames(claim?.form).amharicFirst ||
        claim?.form.insuredName ||
        '')
    ).trim(),
    driverName: (saved?.driverName ?? claim?.form.driverName ?? '').trim(),
    vehicleType: (saved?.vehicleType ?? defaultVehicleType).trim(),
    accidentDate: (
      saved?.accidentDate ?? claim?.form.accidentDate ?? ''
    ).trim(),
    accidentLocation: (
      saved?.accidentLocation ?? claim?.form.accidentPlace ?? ''
    ).trim(),
    investigatorName: (saved?.investigatorName ?? user.fullName).trim(),
    investigatorRole: (
      saved?.investigatorRole ??
      user.roles?.[0] ??
      'Claim Adjuster'
    ).trim(),
    investigationFindings: (
      saved?.investigationFindings ??
      claim?.investigationSummary ??
      ''
    ).trim(),
    liabilityAssessment: (saved?.liabilityAssessment ?? '').trim(),
    recommendation: (saved?.recommendation ?? '').trim(),
    backPageEnabled:
      saved?.backPageEnabled ??
      branding?.investigationReportIncludeBackPage !== false,
    backPageTitle:
      (
        saved?.backPageTitle ??
        branding?.investigationReportBackSectionTitle ??
        DEFAULT_INVESTIGATION_BACK_SECTION_TITLE
      ).trim() || DEFAULT_INVESTIGATION_BACK_SECTION_TITLE,
    backPageIntroNote: (
      saved?.backPageIntroNote ??
      branding?.investigationReportBackIntroNote ??
      DEFAULT_INVESTIGATION_BACK_INTRO_NOTE
    ).trim(),
    backPageItems:
      savedBackItems && savedBackItems.length > 0
        ? savedBackItems
        : buildDefaultBackItemsFromBranding(branding),
    backPageSummary: (saved?.backPageSummary ?? '').trim(),
    reviewedByName: (saved?.reviewedByName ?? '').trim(),
    photoAttachments: Array.isArray(saved?.photoAttachments)
      ? [...saved.photoAttachments]
      : [],
    reportAttachments: Array.isArray(saved?.reportAttachments)
      ? [...saved.reportAttachments]
      : [],
  };
}

export function buildInvestigationReportSheetData(
  claim: ExtendedClaimRecord,
  user: PortalUserPublic,
  branches: BranchInfo[],
  branding?: SiteBrandingSettings,
  overrides?: Partial<InvestigationReportFillValues>
): InvestigationReportSheetData {
  const base = createInitialInvestigationFillValues(
    claim,
    user,
    branches,
    branding
  );
  const merged: InvestigationReportFillValues = {
    ...base,
    ...(overrides || {}),
    backPageItems: overrides?.backPageItems ?? base.backPageItems,
    photoAttachments: overrides?.photoAttachments ?? base.photoAttachments,
    reportAttachments: overrides?.reportAttachments ?? base.reportAttachments,
  };
  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    branding?.investigationReportLogoLayout === 'banner'
      ? 'banner'
      : branding?.investigationReportLogoLayout === 'centered'
      ? 'centered'
      : 'standard';

  return {
    ...merged,
    organizationAmharicName:
      merged.organizationAmharicName.trim() || DEFAULT_INVESTIGATION_ORG_AMHARIC,
    organizationEnglishName:
      branding?.organizationName?.trim() || 'Ethiopian Insurance Corporation',
    organizationShortName: branding?.organizationShortName?.trim() || 'MCS',
    headerLogoLayout,
    safeLogoUrl: resolveInvestigationLeftLogoUrl(branding),
    safeRightLogoUrl: resolveInvestigationRightLogoUrl(branding),
    showLogos: branding?.investigationReportShowLogos !== false,
    showPhotoGallery: branding?.investigationReportShowPhotoGallery !== false,
    titleAmharic:
      branding?.investigationReportTitleAmharic?.trim() ||
      DEFAULT_INVESTIGATION_TITLE_AMHARIC,
    titleEnglish:
      branding?.investigationReportTitleEnglish?.trim() ||
      DEFAULT_INVESTIGATION_TITLE_ENGLISH,
    frontSectionTitle:
      branding?.investigationReportFrontSectionTitle?.trim() ||
      DEFAULT_INVESTIGATION_FRONT_SECTION_TITLE,
    recommendationLabel:
      branding?.investigationReportRecommendationLabel?.trim() ||
      DEFAULT_INVESTIGATION_RECOMMENDATION_LABEL,
    investigatorLabel:
      branding?.investigationReportInvestigatorLabel?.trim() ||
      DEFAULT_INVESTIGATION_INVESTIGATOR_LABEL,
    reviewerLabel:
      branding?.investigationReportReviewerLabel?.trim() ||
      DEFAULT_INVESTIGATION_REVIEWER_LABEL,
    termsNote:
      branding?.investigationReportTermsNote?.trim() ||
      DEFAULT_INVESTIGATION_TERMS_NOTE,
    branchName: claim.branchName,
    claimRef: claim.referenceNumber,
    preparedAt: claim.investigationReport?.preparedAt,
    isOffRoadAsPoliceReport:
      claim.form?.drivableStatus === 'drivable' &&
      claim.accidentRoadContext === 'off_road',
    accountableParty: claim.investigationReport?.accountableParty || '',
    approvalStatus: claim.investigationReport?.approvalStatus,
    approvedByName: claim.investigationReport?.approvedByName,
    approvedByRole: claim.investigationReport?.approvedByRole,
    approvedAt: claim.investigationReport?.approvedAt,
  };
}

function DefaultSealSvg({
  orgAmharic,
  orgEnglish,
  size = 66,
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
  size = 64
): string {
  const initials = escapePdfHtml(
    (orgEnglish || 'EIC')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'EIC'
  );
  const label = escapePdfHtml(
    (orgAmharic || DEFAULT_INVESTIGATION_ORG_AMHARIC).slice(0, 18)
  );
  return `<svg width="${size}" height="${size}" viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
    <circle cx="55" cy="55" r="50" fill="#ffffff" stroke="#0f172a" stroke-width="2.5" />
    <circle cx="55" cy="55" r="39" fill="none" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="2 2" />
    <circle cx="55" cy="55" r="28" fill="#f8fafc" stroke="#0f172a" stroke-width="1.4" />
    <text x="55" y="59" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a" font-family="Plus Jakarta Sans, sans-serif">${initials}</text>
    <text x="55" y="96" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="Noto Sans Ethiopic, sans-serif">${label}</text>
  </svg>`;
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
        compact
          ? 'px-1 min-h-[12px] text-[8.5px]'
          : 'px-1.5 min-h-[17px] text-[11.5px]'
      } ${align === 'center' ? 'text-center' : 'text-left'} ${className}`}
    >
      {display || '\u00A0'}
    </span>
  );
}

function SheetTextBox({
  value,
  placeholderLines = 3,
  compact = false,
}: {
  value?: string;
  placeholderLines?: number;
  compact?: boolean;
}) {
  const display = (value || '').trim();
  const minHeightClass = compact
    ? placeholderLines >= 4
      ? 'min-h-[42px]'
      : 'min-h-[28px]'
    : placeholderLines >= 4
    ? 'min-h-[78px]'
    : 'min-h-[52px]';
  return (
    <div
      className={`w-full rounded border border-slate-400 bg-slate-50/40 whitespace-pre-wrap text-slate-950 ${minHeightClass} ${
        compact ? 'px-2 py-1 text-[8px] leading-snug' : 'px-3 py-2 text-[11px] leading-relaxed'
      }`}
    >
      {display || (
        <span className="text-slate-400 italic">
          ________________________________________________________________
        </span>
      )}
    </div>
  );
}

export function InvestigationReportDocumentSheet({
  data,
  compact = false,
  previewPage = 'both',
}: {
  data: InvestigationReportSheetData;
  compact?: boolean;
  previewPage?: InvestigationPreviewPage;
}) {
  const leftUrl = isSafeImageSource(data.safeLogoUrl)
    ? data.safeLogoUrl
    : undefined;
  const rightUrl = isSafeImageSource(data.safeRightLogoUrl)
    ? data.safeRightLogoUrl
    : undefined;
  const logoSize = compact ? 42 : 66;
  const logoSizeClass = compact ? 'h-[42px] w-[42px]' : 'h-[66px] w-[66px]';
  const rightHeightClass = compact ? 'max-h-[34px]' : 'max-h-[54px]';
  const reportDateText = formatInvestigationDateDisplay(
    data.reportDate,
    data.reportDateFormat
  );
  const accidentDateText = formatInvestigationDateDisplay(
    data.accidentDate,
    data.reportDateFormat
  );

  const textSize = compact
    ? 'text-[8.5px] leading-[1.45]'
    : 'text-[11.5px] leading-[1.55]';
  const titleAmSize = compact ? 'text-[10.5px]' : 'text-[15px]';
  const titleEnSize = compact ? 'text-[8px]' : 'text-[10.5px]';
  const sectionSize = compact ? 'text-[9.5px]' : 'text-[12.5px]';

  const showFront = previewPage === 'both' || previewPage === 'front';
  const showBack =
    (previewPage === 'both' || previewPage === 'back') &&
    (data.backPageEnabled || previewPage === 'back');

  const imagePhotos = data.photoAttachments.filter((att) =>
    att.mimeType.startsWith('image/')
  );

  return (
    <div
      className={`w-full bg-white text-slate-950 [font-family:'Noto_Sans_Ethiopic','DM_Sans',sans-serif] ${textSize} ${
        compact ? 'p-3.5' : 'px-10 py-8'
      }`}
    >
      {/* PAGE 1: FRONT */}
      {showFront && (
        <div>
          {/* Header */}
          {data.headerLogoLayout === 'banner' ? (
            <div className="space-y-1 text-center">
              {data.showLogos && (leftUrl || rightUrl) && (
                <div className="flex items-center justify-center gap-3">
                  {leftUrl && (
                    <img
                      src={leftUrl}
                      alt={data.organizationAmharicName}
                      className={
                        compact
                          ? 'max-h-11 w-auto object-contain'
                          : 'max-h-16 w-auto object-contain'
                      }
                    />
                  )}
                  {rightUrl && (
                    <img
                      src={rightUrl}
                      alt="Secondary emblem"
                      className={
                        compact
                          ? 'max-h-9 w-auto object-contain'
                          : 'max-h-14 w-auto object-contain'
                      }
                    />
                  )}
                </div>
              )}
              <h1
                className={`font-bold text-slate-950 leading-tight ${
                  compact ? 'text-[12.5px]' : 'text-[18px]'
                }`}
              >
                {data.organizationAmharicName}
              </h1>
              {data.districtAmharicName && (
                <p
                  className={`font-semibold text-slate-800 ${
                    compact ? 'text-[9px]' : 'text-[12px]'
                  }`}
                >
                  {data.districtAmharicName}
                </p>
              )}
            </div>
          ) : data.headerLogoLayout === 'centered' ? (
            <div className="flex flex-col items-center text-center space-y-1">
              {data.showLogos && (
                <div className="flex items-center justify-center gap-3">
                  {leftUrl ? (
                    <img
                      src={leftUrl}
                      alt={data.organizationAmharicName}
                      className={`${logoSizeClass} object-contain`}
                    />
                  ) : (
                    <DefaultSealSvg
                      orgAmharic={data.organizationAmharicName}
                      orgEnglish={data.organizationEnglishName}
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
                  compact ? 'text-[12.5px]' : 'text-[18px]'
                }`}
              >
                {data.organizationAmharicName}
              </h1>
              {data.districtAmharicName && (
                <p
                  className={`font-semibold text-slate-800 ${
                    compact ? 'text-[9px]' : 'text-[12px]'
                  }`}
                >
                  {data.districtAmharicName}
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
              <div className="flex items-center justify-start">
                {data.showLogos &&
                  (leftUrl ? (
                    <img
                      src={leftUrl}
                      alt={data.organizationAmharicName}
                      className={`${logoSizeClass} object-contain`}
                    />
                  ) : (
                    <DefaultSealSvg
                      orgAmharic={data.organizationAmharicName}
                      orgEnglish={data.organizationEnglishName}
                      size={logoSize}
                    />
                  ))}
              </div>
              <div className="text-center space-y-0.5">
                <h1
                  className={`font-bold text-slate-950 leading-tight ${
                    compact ? 'text-[12.5px]' : 'text-[18px]'
                  }`}
                >
                  {data.organizationAmharicName}
                </h1>
                {data.districtAmharicName && (
                  <p
                    className={`font-semibold text-slate-800 ${
                      compact ? 'text-[9px]' : 'text-[12px]'
                    }`}
                  >
                    {data.districtAmharicName}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-end">
                {data.showLogos && rightUrl && (
                  <img
                    src={rightUrl}
                    alt="Secondary emblem"
                    className={`${rightHeightClass} w-auto max-w-[90px] object-contain`}
                  />
                )}
              </div>
            </div>
          )}

          {/* Title */}
          <div
            className={`text-center border-b-2 border-slate-900 pb-2 ${
              compact ? 'mt-2' : 'mt-3'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <h2 className={`font-bold text-slate-950 ${titleAmSize}`}>
                {data.titleAmharic}
              </h2>
            </div>
            {data.titleEnglish && (
              <p
                className={`font-bold tracking-wide text-slate-700 uppercase ${titleEnSize}`}
              >
                {data.titleEnglish}
              </p>
            )}
            {data.isOffRoadAsPoliceReport && (
              <p
                className={`mt-1 font-semibold text-amber-900 ${
                  compact ? 'text-[7px]' : 'text-[10px]'
                }`}
              >
                Off-Road Accident — Used in Place of Traffic Police Report (ከመንገድ ውጭ አደጋ — በፖሊስ ሪፖርት ምትክ)
                {data.accountableParty ? ` · Accountable Party: ${data.accountableParty}` : ''}
              </p>
            )}
            {data.approvalStatus === 'Approved' && (
              <p
                className={`mt-0.5 font-semibold text-emerald-900 ${
                  compact ? 'text-[7px]' : 'text-[10px]'
                }`}
              >
                Approved by {data.approvedByName || 'Manager'} ({data.approvedByRole || 'Manager'})
                {data.approvedAt ? ` · ${data.approvedAt}` : ''}
              </p>
            )}
          </div>

          {/* Meta line */}
          <div
            className={`grid grid-cols-3 gap-2 items-end ${
              compact ? 'mt-2' : 'mt-3'
            }`}
          >
            <div className="flex items-end gap-1 min-w-0">
              <span className="shrink-0 font-semibold">Report Ref:</span>
              <SheetBlankLine value={data.reportRefNo} compact={compact} />
            </div>
            <div className="flex items-end gap-1 min-w-0">
              <span className="shrink-0 font-semibold">Claim File:</span>
              <SheetBlankLine
                value={data.claimFileNo || data.claimRef}
                compact={compact}
              />
            </div>
            <div className="flex items-end gap-1 min-w-0">
              <span className="shrink-0 font-semibold">ቀን (Date):</span>
              <SheetBlankLine
                value={reportDateText}
                compact={compact}
                align="center"
              />
            </div>
          </div>

          {/* Front Section */}
          <div className={compact ? 'mt-2.5' : 'mt-4'}>
            <h3
              className={`font-bold text-slate-950 underline underline-offset-2 ${sectionSize} ${
                compact ? 'mb-1.5' : 'mb-2'
              }`}
            >
              {data.frontSectionTitle}
            </h3>
            <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
              <div className="grid grid-cols-12 items-end gap-x-3">
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">1. የባለንብረቱ ስም (Insured):</span>
                  <SheetBlankLine value={data.insuredName} compact={compact} />
                </div>
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">2. የሠሌዳ ቁጥር (Plate No.):</span>
                  <SheetBlankLine
                    value={data.plateNumber}
                    compact={compact}
                    align="center"
                  />
                </div>
              </div>

              <div className="grid grid-cols-12 items-end gap-x-3">
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">3. የአሽከርካሪው ስም (Driver):</span>
                  <SheetBlankLine value={data.driverName} compact={compact} />
                </div>
                <div className="col-span-6 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">4. የተሽከርካሪው ዓይነት (Vehicle):</span>
                  <SheetBlankLine value={data.vehicleType} compact={compact} />
                </div>
              </div>

              <div className="grid grid-cols-12 items-end gap-x-3">
                <div className="col-span-5 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">5. አደጋ የደረሰበት ቀን:</span>
                  <SheetBlankLine
                    value={accidentDateText}
                    compact={compact}
                    align="center"
                  />
                </div>
                <div className="col-span-7 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">6. የአደጋው ቦታ (Location):</span>
                  <SheetBlankLine
                    value={data.accidentLocation}
                    compact={compact}
                  />
                </div>
              </div>

              <div className="grid grid-cols-12 items-end gap-x-3">
                <div className="col-span-7 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">7. የመርማሪው ስም (Investigator):</span>
                  <SheetBlankLine
                    value={data.investigatorName}
                    compact={compact}
                  />
                </div>
                <div className="col-span-5 flex items-end gap-1.5 min-w-0">
                  <span className="shrink-0">የሥራ ድርሻ (Role):</span>
                  <SheetBlankLine
                    value={data.investigatorRole}
                    compact={compact}
                  />
                </div>
              </div>
            </div>

            {/* Findings & Recommendation Boxes */}
            <div className={compact ? 'mt-2 space-y-1.5' : 'mt-3.5 space-y-2.5'}>
              <div>
                <p className="font-bold text-slate-900 mb-0.5">
                  8. የምርመራ ውጤት እና የቦታው ምልከታ (Investigation Findings &amp; Field Observations):
                </p>
                <SheetTextBox
                  value={data.investigationFindings}
                  placeholderLines={4}
                  compact={compact}
                />
              </div>
              <div>
                <p className="font-bold text-slate-900 mb-0.5">
                  9. የተጠያቂነትና የፖሊሲ ግምገማ (Liability &amp; Policy Consistency):
                </p>
                <SheetTextBox
                  value={data.liabilityAssessment}
                  placeholderLines={2}
                  compact={compact}
                />
              </div>
              <div>
                <p className="font-bold text-slate-900 mb-0.5">
                  10. {data.recommendationLabel}:
                </p>
                <SheetTextBox
                  value={data.recommendation}
                  placeholderLines={2}
                  compact={compact}
                />
              </div>
            </div>

            {/* Front footer summary of optional attachments & Page 1 signature */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 ${
                compact ? 'mt-2 pt-1.5 text-[7.5px]' : 'mt-3 pt-2 text-[10px]'
              } text-slate-600`}
            >
              <span>
                Optional Attachments: {data.photoAttachments.length} Photo(s) ·{' '}
                {data.reportAttachments.length} Report File(s)
              </span>
              <span className="font-semibold text-slate-800">
                Page 1 of {data.backPageEnabled ? '2 (Front)' : '1'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* PAGE 2: CUSTOMIZABLE BACK PAGE */}
      {showBack && (
        <div
          className={
            showFront
              ? `${
                  compact ? 'mt-4 pt-3' : 'mt-8 pt-6'
                } border-t-2 border-dashed border-slate-400`
              : ''
          }
          style={showFront ? { pageBreakBefore: 'always' } : undefined}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-900 pb-1.5">
            <div>
              <h3 className={`font-bold text-slate-950 ${sectionSize}`}>
                {data.backPageTitle || DEFAULT_INVESTIGATION_BACK_SECTION_TITLE}
              </h3>
              {data.backPageIntroNote && (
                <p
                  className={`text-slate-600 ${
                    compact ? 'text-[7.5px] mt-0.5' : 'text-[10px] mt-0.5'
                  }`}
                >
                  {data.backPageIntroNote}
                </p>
              )}
            </div>
            <div
              className={`font-mono font-semibold text-slate-700 ${
                compact ? 'text-[7.5px]' : 'text-[10px]'
              }`}
            >
              {data.reportRefNo} · {data.plateNumber || data.claimFileNo} · Page 2 (Back)
            </div>
          </div>

          {/* Customizable Checklist / Verification Table */}
          <div className={compact ? 'mt-2' : 'mt-3'}>
            <table className="w-full border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th
                    className={`border border-slate-400 text-center font-bold ${
                      compact ? 'w-6 px-1 py-0.5 text-[7.5px]' : 'w-8 px-2 py-1.5 text-[10.5px]'
                    }`}
                  >
                    #
                  </th>
                  <th
                    className={`border border-slate-400 text-left font-bold ${
                      compact ? 'px-1.5 py-0.5 text-[7.5px]' : 'px-2.5 py-1.5 text-[10.5px]'
                    }`}
                  >
                    የምርመራ ማረጋገጫ ነጥብ (Customizable Check / Question)
                  </th>
                  <th
                    className={`border border-slate-400 text-left font-bold ${
                      compact ? 'w-24 px-1.5 py-0.5 text-[7.5px]' : 'w-40 px-2.5 py-1.5 text-[10.5px]'
                    }`}
                  >
                    ውጤት (Finding)
                  </th>
                  <th
                    className={`border border-slate-400 text-left font-bold ${
                      compact ? 'w-28 px-1.5 py-0.5 text-[7.5px]' : 'w-48 px-2.5 py-1.5 text-[10.5px]'
                    }`}
                  >
                    ማብራሪያ (Remarks)
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.backPageItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className={`border border-slate-400 text-center text-slate-500 ${
                        compact ? 'px-2 py-2 text-[8px]' : 'px-3 py-3 text-[11px]'
                      }`}
                    >
                      No custom back-page items configured. Add items in Settings or in the report editor.
                    </td>
                  </tr>
                ) : (
                  data.backPageItems.map((item, idx) => (
                    <tr key={item.id || idx} className="align-top">
                      <td
                        className={`border border-slate-400 text-center font-mono font-semibold ${
                          compact ? 'px-1 py-1 text-[7.5px]' : 'px-2 py-1.5 text-[10.5px]'
                        }`}
                      >
                        {idx + 1}
                      </td>
                      <td
                        className={`border border-slate-400 text-slate-900 ${
                          compact ? 'px-1.5 py-1 text-[8px]' : 'px-2.5 py-1.5 text-[11px]'
                        }`}
                      >
                        {item.label}
                      </td>
                      <td
                        className={`border border-slate-400 font-semibold text-slate-950 ${
                          compact ? 'px-1.5 py-1 text-[8px]' : 'px-2.5 py-1.5 text-[11px]'
                        }`}
                      >
                        {item.answer || '\u00A0'}
                      </td>
                      <td
                        className={`border border-slate-400 text-slate-800 ${
                          compact ? 'px-1.5 py-1 text-[8px]' : 'px-2.5 py-1.5 text-[11px]'
                        }`}
                      >
                        {item.remarks || '\u00A0'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Back Page Summary */}
          <div className={compact ? 'mt-2' : 'mt-3'}>
            <p className="font-bold text-slate-900 mb-0.5">
              የጀርባ ገጽ ተጨማሪ ማብራሪያና ማጠቃለያ (Back Page Custom Notes &amp; Conclusion):
            </p>
            <SheetTextBox
              value={data.backPageSummary}
              placeholderLines={2}
              compact={compact}
            />
          </div>

          {/* Optional Photo Gallery */}
          {data.showPhotoGallery && (
            <div className={compact ? 'mt-2' : 'mt-3'}>
              <p className="font-bold text-slate-900 mb-1">
                ተያያዥ የአደጋና የተሽከርካሪ ፎቶዎች (Optional Photo Evidence — {data.photoAttachments.length}):
              </p>
              {imagePhotos.length > 0 ? (
                <div
                  className={`grid grid-cols-3 ${
                    compact ? 'gap-1.5' : 'gap-2.5'
                  }`}
                >
                  {imagePhotos.slice(0, 6).map((photo, idx) => (
                    <div
                      key={photo.id || idx}
                      className="rounded border border-slate-300 bg-slate-50 p-1 text-center"
                    >
                      <img
                        src={photo.dataUrl}
                        alt={photo.name}
                        className={`w-full object-cover rounded ${
                          compact ? 'h-12' : 'h-24'
                        }`}
                      />
                      <p
                        className={`truncate font-medium text-slate-700 mt-0.5 ${
                          compact ? 'text-[6.5px]' : 'text-[9px]'
                        }`}
                      >
                        {photo.name}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={`rounded border border-dashed border-slate-300 bg-slate-50/50 text-slate-500 ${
                    compact ? 'px-2 py-1 text-[7.5px]' : 'px-3 py-2 text-[10px]'
                  }`}
                >
                  {data.photoAttachments.length > 0
                    ? `${data.photoAttachments.length} photo attachment(s) attached: ${data.photoAttachments
                        .map((p) => p.name)
                        .join(', ')}`
                    : 'No photo attachments included (optional).'}
                </div>
              )}
            </div>
          )}

          {/* Optional Report Documents Index */}
          <div className={compact ? 'mt-2' : 'mt-2.5'}>
            <div className="flex items-end gap-1.5">
              <span className="shrink-0 font-semibold">
                አባሪ የምርመራ ሪፖርት ሰነዶች (Optional Report Files):
              </span>
              <SheetBlankLine
                value={
                  data.reportAttachments.length > 0
                    ? `${data.reportAttachments.length} file(s): ${data.reportAttachments
                        .map((a) => a.name)
                        .join(', ')}`
                    : 'None attached (Optional)'
                }
                compact={compact}
              />
            </div>
          </div>

          {/* Terms */}
          {data.termsNote && (
            <p
              className={`border-t border-slate-200 text-slate-700 ${
                compact
                  ? 'mt-2 pt-1.5 text-[7.5px] leading-snug'
                  : 'mt-3 pt-2 text-[10px] leading-relaxed'
              }`}
            >
              {data.termsNote}
            </p>
          )}

          {/* Signatures */}
          <div
            className={`grid grid-cols-2 gap-4 ${compact ? 'mt-2.5' : 'mt-5'}`}
          >
            <div className="space-y-1">
              <div className="flex items-end gap-1.5">
                <span className="shrink-0 font-medium">
                  {data.investigatorLabel}:
                </span>
                <SheetBlankLine
                  value={data.investigatorName}
                  compact={compact}
                />
              </div>
              <div className="flex items-end gap-1.5">
                <span className="shrink-0">ፊርማ (Signature):</span>
                <SheetBlankLine value="" compact={compact} />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-end gap-1.5">
                <span className="shrink-0 font-medium">
                  {data.reviewerLabel}:
                </span>
                <SheetBlankLine value={data.reviewedByName} compact={compact} />
              </div>
              <div className="flex items-end gap-1.5">
                <span className="shrink-0">ፊርማ (Signature):</span>
                <SheetBlankLine value="" compact={compact} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function buildInvestigationHtmlMarkup(
  data: InvestigationReportSheetData,
  previewPage: InvestigationPreviewPage = 'both'
): string {
  const leftUrl = isSafeImageSource(data.safeLogoUrl)
    ? data.safeLogoUrl
    : undefined;
  const rightUrl = isSafeImageSource(data.safeRightLogoUrl)
    ? data.safeRightLogoUrl
    : undefined;
  const reportDateText = escapePdfHtml(
    formatInvestigationDateDisplay(data.reportDate, data.reportDateFormat) || ''
  );
  const accidentDateText = escapePdfHtml(
    formatInvestigationDateDisplay(data.accidentDate, data.reportDateFormat) || ''
  );

  const blankLine = (
    val?: string,
    widthCss = 'flex:1;min-width:44px;',
    center = false
  ) =>
    `<span style="display:inline-block;${widthCss}border-bottom:1px solid #0f172a;padding:0 4px 1px;min-height:15px;font-weight:700;text-align:${
      center ? 'center' : 'left'
    };">${escapePdfHtml((val || '').trim()) || '&nbsp;'}</span>`;

  const textBox = (val?: string, minHeight = 56) =>
    `<div style="width:100%;border:1px solid #94a3b8;border-radius:4px;background:#f8fafc;padding:7px 10px;min-height:${minHeight}px;white-space:pre-wrap;font-size:11px;line-height:1.5;color:#020617;">${
      val?.trim()
        ? escapePdfHtml(val.trim())
        : '<span style="color:#94a3b8;">&nbsp;</span>'
    }</div>`;

  const leftHtml = data.showLogos
    ? leftUrl
      ? `<img src="${escapePdfHtml(leftUrl)}" alt="${escapePdfHtml(
          data.organizationAmharicName
        )}" style="height:64px;width:64px;object-fit:contain;display:block;" />`
      : buildDefaultSealSvgHtml(
          data.organizationAmharicName,
          data.organizationEnglishName,
          64
        )
    : '';
  const rightHtml =
    data.showLogos && rightUrl
      ? `<img src="${escapePdfHtml(rightUrl)}" alt="Secondary emblem" style="max-height:52px;width:auto;max-width:90px;object-fit:contain;display:block;" />`
      : '';

  const headerHtml =
    data.headerLogoLayout === 'banner' || data.headerLogoLayout === 'centered'
      ? `<div style="text-align:center;">
          ${
            leftHtml || rightHtml
              ? `<div style="display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:4px;">${leftHtml}${rightHtml}</div>`
              : ''
          }
          <div style="font-size:18px;font-weight:800;color:#020617;">${escapePdfHtml(
            data.organizationAmharicName
          )}</div>
          ${
            data.districtAmharicName
              ? `<div style="font-size:12px;font-weight:600;color:#0f172a;margin-top:2px;">${escapePdfHtml(
                  data.districtAmharicName
                )}</div>`
              : ''
          }
        </div>`
      : `<div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;">
          <div style="display:flex;justify-content:flex-start;">${leftHtml}</div>
          <div style="text-align:center;">
            <div style="font-size:18px;font-weight:800;color:#020617;">${escapePdfHtml(
              data.organizationAmharicName
            )}</div>
            ${
              data.districtAmharicName
                ? `<div style="font-size:12px;font-weight:600;color:#0f172a;margin-top:2px;">${escapePdfHtml(
                    data.districtAmharicName
                  )}</div>`
                : ''
            }
          </div>
          <div style="display:flex;justify-content:flex-end;">${rightHtml}</div>
        </div>`;

  const showFront = previewPage === 'both' || previewPage === 'front';
  const showBack =
    (previewPage === 'both' || previewPage === 'back') &&
    (data.backPageEnabled || previewPage === 'back');

  const frontHtml = showFront
    ? `<div>
        ${headerHtml}
        <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-top:10px;">
          <div style="font-size:15px;font-weight:800;">${escapePdfHtml(
            data.titleAmharic
          )}</div>
          ${
            data.titleEnglish
              ? `<div style="font-size:10.5px;font-weight:700;letter-spacing:0.04em;color:#334155;text-transform:uppercase;">${escapePdfHtml(
                  data.titleEnglish
                )}</div>`
              : ''
          }
          ${
            data.isOffRoadAsPoliceReport
              ? `<div style="margin-top:4px;font-size:9.5px;font-weight:700;color:#78350f;">Off-Road Accident — Used in Place of Traffic Police Report (ከመንገድ ውጭ አደጋ — በፖሊስ ሪፖርት ምትክ)${
                  data.accountableParty
                    ? ` · Accountable Party: ${escapePdfHtml(data.accountableParty)}`
                    : ''
                }</div>`
              : ''
          }
          ${
            data.approvalStatus === 'Approved'
              ? `<div style="margin-top:2px;font-size:9.5px;font-weight:700;color:#065f46;">Approved by ${escapePdfHtml(
                  data.approvedByName || 'Manager'
                )} (${escapePdfHtml(data.approvedByRole || 'Manager')})${
                  data.approvedAt ? ` · ${escapePdfHtml(data.approvedAt)}` : ''
                }</div>`
              : ''
          }
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:12px;">
          <div style="display:flex;align-items:flex-end;gap:5px;"><span style="font-weight:600;">Report Ref:</span>${blankLine(
            data.reportRefNo
          )}</div>
          <div style="display:flex;align-items:flex-end;gap:5px;"><span style="font-weight:600;">Claim File:</span>${blankLine(
            data.claimFileNo || data.claimRef
          )}</div>
          <div style="display:flex;align-items:flex-end;gap:5px;"><span style="font-weight:600;">ቀን (Date):</span>${blankLine(
            reportDateText,
            'flex:1;',
            true
          )}</div>
        </div>

        <div style="margin-top:14px;">
          <div style="font-size:12.5px;font-weight:800;text-decoration:underline;margin-bottom:8px;">${escapePdfHtml(
            data.frontSectionTitle
          )}</div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>1. የባለንብረቱ ስም (Insured):</span>${blankLine(
                data.insuredName
              )}</div>
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>2. የሠሌዳ ቁጥር (Plate No.):</span>${blankLine(
                data.plateNumber,
                'flex:1;',
                true
              )}</div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>3. የአሽከርካሪው ስም (Driver):</span>${blankLine(
                data.driverName
              )}</div>
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>4. የተሽከርካሪው ዓይነት (Vehicle):</span>${blankLine(
                data.vehicleType
              )}</div>
            </div>
            <div style="display:grid;grid-template-columns:0.85fr 1.15fr;gap:12px;">
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>5. አደጋ የደረሰበት ቀን:</span>${blankLine(
                accidentDateText,
                'flex:1;',
                true
              )}</div>
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>6. የአደጋው ቦታ (Location):</span>${blankLine(
                data.accidentLocation
              )}</div>
            </div>
            <div style="display:grid;grid-template-columns:1.15fr 0.85fr;gap:12px;">
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>7. የመርማሪው ስም (Investigator):</span>${blankLine(
                data.investigatorName
              )}</div>
              <div style="display:flex;align-items:flex-end;gap:6px;"><span>የሥራ ድርሻ (Role):</span>${blankLine(
                data.investigatorRole
              )}</div>
            </div>
          </div>

          <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
            <div>
              <div style="font-weight:700;margin-bottom:3px;">8. የምርመራ ውጤት እና የቦታው ምልከታ (Investigation Findings &amp; Field Observations):</div>
              ${textBox(data.investigationFindings, 82)}
            </div>
            <div>
              <div style="font-weight:700;margin-bottom:3px;">9. የተጠያቂነትና የፖሊሲ ግምገማ (Liability &amp; Policy Consistency):</div>
              ${textBox(data.liabilityAssessment, 52)}
            </div>
            <div>
              <div style="font-weight:700;margin-bottom:3px;">10. ${escapePdfHtml(
                data.recommendationLabel
              )}:</div>
              ${textBox(data.recommendation, 52)}
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;border-top:1px solid #cbd5e1;margin-top:14px;padding-top:6px;font-size:10px;color:#475569;">
            <span>Optional Attachments: ${data.photoAttachments.length} Photo(s) · ${
        data.reportAttachments.length
      } Report File(s)</span>
            <span style="font-weight:700;color:#0f172a;">Page 1 of ${
              data.backPageEnabled ? '2 (Front)' : '1'
            }</span>
          </div>
        </div>
      </div>`
    : '';

  const imagePhotos = data.photoAttachments.filter(
    (att) =>
      att.mimeType.startsWith('image/') && isSafeImageSource(att.dataUrl)
  );

  const photoGalleryHtml = data.showPhotoGallery
    ? imagePhotos.length > 0
      ? `<div style="margin-top:12px;">
          <div style="font-weight:700;margin-bottom:6px;">ተያያዥ የአደጋና የተሽከርካሪ ፎቶዎች (Optional Photo Evidence — ${
            data.photoAttachments.length
          }):</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
            ${imagePhotos
              .slice(0, 6)
              .map(
                (p) => `<div style="border:1px solid #cbd5e1;border-radius:4px;padding:4px;background:#f8fafc;text-align:center;">
                  <img src="${escapePdfHtml(p.dataUrl)}" alt="${escapePdfHtml(
                  p.name
                )}" style="width:100%;height:96px;object-fit:cover;border-radius:2px;display:block;" />
                  <div style="font-size:9px;color:#334155;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapePdfHtml(
                    p.name
                  )}</div>
                </div>`
              )
              .join('')}
          </div>
        </div>`
      : `<div style="margin-top:12px;">
          <div style="font-weight:700;margin-bottom:4px;">ተያያዥ የአደጋና የተሽከርካሪ ፎቶዎች (Optional Photo Evidence):</div>
          <div style="border:1px dashed #cbd5e1;border-radius:4px;background:#f8fafc;padding:6px 10px;font-size:10px;color:#64748b;">
            ${
              data.photoAttachments.length > 0
                ? escapePdfHtml(
                    `${data.photoAttachments.length} photo file(s): ${data.photoAttachments
                      .map((p) => p.name)
                      .join(', ')}`
                  )
                : 'No photo attachments included (optional).'
            }
          </div>
        </div>`
    : '';

  const backRowsHtml =
    data.backPageItems.length > 0
      ? data.backPageItems
          .map(
            (item, idx) => `<tr>
              <td style="border:1px solid #94a3b8;padding:5px 6px;text-align:center;font-family:monospace;font-weight:700;">${
                idx + 1
              }</td>
              <td style="border:1px solid #94a3b8;padding:5px 8px;">${escapePdfHtml(
                item.label
              )}</td>
              <td style="border:1px solid #94a3b8;padding:5px 8px;font-weight:700;">${
                item.answer?.trim() ? escapePdfHtml(item.answer.trim()) : '&nbsp;'
              }</td>
              <td style="border:1px solid #94a3b8;padding:5px 8px;">${
                item.remarks?.trim() ? escapePdfHtml(item.remarks.trim()) : '&nbsp;'
              }</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="border:1px solid #94a3b8;padding:10px;text-align:center;color:#64748b;">No custom back-page items configured.</td></tr>`;

  const reportAttSummary =
    data.reportAttachments.length > 0
      ? `${data.reportAttachments.length} file(s): ${data.reportAttachments
          .map((a) => a.name)
          .join(', ')}`
      : 'None attached (Optional)';

  const backHtml = showBack
    ? `<div style="${
        showFront
          ? 'page-break-before:always;break-before:page;padding-top:4px;'
          : ''
      }">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f172a;padding-bottom:6px;">
          <div>
            <div style="font-size:13px;font-weight:800;">${escapePdfHtml(
              data.backPageTitle || DEFAULT_INVESTIGATION_BACK_SECTION_TITLE
            )}</div>
            ${
              data.backPageIntroNote
                ? `<div style="font-size:10px;color:#475569;margin-top:2px;">${escapePdfHtml(
                    data.backPageIntroNote
                  )}</div>`
                : ''
            }
          </div>
          <div style="font-size:10px;font-family:monospace;font-weight:700;color:#334155;">${escapePdfHtml(
            data.reportRefNo
          )} · Page 2 (Back)</div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:10.5px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #94a3b8;padding:5px 6px;width:30px;">#</th>
              <th style="border:1px solid #94a3b8;padding:5px 8px;text-align:left;">የምርመራ ማረጋገጫ ነጥብ (Customizable Check / Question)</th>
              <th style="border:1px solid #94a3b8;padding:5px 8px;text-align:left;width:140px;">ውጤት (Finding)</th>
              <th style="border:1px solid #94a3b8;padding:5px 8px;text-align:left;width:160px;">ማብራሪያ (Remarks)</th>
            </tr>
          </thead>
          <tbody>
            ${backRowsHtml}
          </tbody>
        </table>

        <div style="margin-top:12px;">
          <div style="font-weight:700;margin-bottom:3px;">የጀርባ ገጽ ተጨማሪ ማብራሪያና ማጠቃለያ (Back Page Custom Notes &amp; Conclusion):</div>
          ${textBox(data.backPageSummary, 50)}
        </div>

        ${photoGalleryHtml}

        <div style="display:flex;align-items:flex-end;gap:6px;margin-top:10px;">
          <span style="font-weight:600;white-space:nowrap;">አባሪ የምርመራ ሪፖርት ሰነዶች (Optional Report Files):</span>
          ${blankLine(reportAttSummary)}
        </div>

        ${
          data.termsNote
            ? `<div style="border-top:1px solid #e2e8f0;margin-top:12px;padding-top:8px;font-size:10px;color:#334155;line-height:1.5;">${escapePdfHtml(
                data.termsNote
              )}</div>`
            : ''
        }

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:20px;">
          <div>
            <div style="display:flex;align-items:flex-end;gap:6px;margin-bottom:6px;"><span style="font-weight:600;">${escapePdfHtml(
              data.investigatorLabel
            )}:</span>${blankLine(data.investigatorName)}</div>
            <div style="display:flex;align-items:flex-end;gap:6px;"><span>ፊርማ (Signature):</span>${blankLine(
              ''
            )}</div>
          </div>
          <div>
            <div style="display:flex;align-items:flex-end;gap:6px;margin-bottom:6px;"><span style="font-weight:600;">${escapePdfHtml(
              data.reviewerLabel
            )}:</span>${blankLine(data.reviewedByName)}</div>
            <div style="display:flex;align-items:flex-end;gap:6px;"><span>ፊርማ (Signature):</span>${blankLine(
              ''
            )}</div>
          </div>
        </div>
      </div>`
    : '';

  return `<div style="font-family:'Noto Sans Ethiopic','DM Sans',sans-serif;color:#020617;font-size:11.5px;line-height:1.55;padding:30px 36px;">
    ${frontHtml}
    ${backHtml}
  </div>`;
}

export async function downloadInvestigationReportPdf(
  data: InvestigationReportSheetData,
  previewPage: InvestigationPreviewPage = 'both'
) {
  const html = buildInvestigationHtmlMarkup(data, previewPage);
  const safeRef = (data.reportRefNo || data.claimFileNo || data.claimRef || 'investigation')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .slice(0, 48);
  await downloadMarkupAsPdf(html, `investigation-report-${safeRef}.pdf`);
}

const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';

export function InvestigationReportFormFields({
  value,
  onChange,
  disabled = false,
  defaultSection = 'all',
}: {
  value: InvestigationReportFillValues;
  onChange: (next: InvestigationReportFillValues) => void;
  disabled?: boolean;
  defaultSection?: InvestigationReportSectionTab;
}) {
  const [activeSection, setActiveSection] =
    useState<InvestigationReportSectionTab>(defaultSection);
  const [uploadError, setUploadError] = useState('');
  const [previewAttachmentId, setPreviewAttachmentId] = useState<string | null>(
    null
  );
  const [newCustomLabel, setNewCustomLabel] = useState('');

  useEffect(() => {
    setActiveSection(defaultSection);
  }, [defaultSection]);

  const setField = <K extends keyof InvestigationReportFillValues>(
    key: K,
    val: InvestigationReportFillValues[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  const updateBackItem = (
    idx: number,
    patch: Partial<InvestigationReportBackItem>
  ) => {
    const next = value.backPageItems.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    setField('backPageItems', next);
  };

  const addBackItem = () => {
    const label = newCustomLabel.trim();
    if (!label || value.backPageItems.length >= 25) return;
    setField('backPageItems', [
      ...value.backPageItems,
      {
        id: `inv-back-${Date.now()}`,
        label,
        answer: '',
        remarks: '',
      },
    ]);
    setNewCustomLabel('');
  };

  const removeBackItem = (idx: number) => {
    setField(
      'backPageItems',
      value.backPageItems.filter((_, i) => i !== idx)
    );
  };

  const handleMultiUpload = (
    kind: 'photo' | 'report',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    setUploadError('');
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const currentList =
      kind === 'photo' ? value.photoAttachments : value.reportAttachments;
    const labelText =
      kind === 'photo' ? 'photo attachment' : 'report document';
    if (currentList.length + files.length > 6) {
      setUploadError(
        `Maximum 6 optional ${labelText}s allowed per investigation report.`
      );
      e.target.value = '';
      return;
    }

    const allowedSet =
      kind === 'photo' ? ALLOWED_PHOTO_MIMES : ALLOWED_ATTACHMENT_MIMES;
    for (const file of files) {
      const lower = file.name.toLowerCase();
      const validType =
        allowedSet.has(file.type) ||
        lower.endsWith('.pdf') ||
        lower.endsWith('.png') ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.webp');
      if (!validType) {
        setUploadError(
          `Unsupported file "${file.name}". Upload PNG, JPG, WEBP, or PDF files.`
        );
        e.target.value = '';
        return;
      }
      if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
        setUploadError(`File "${file.name}" exceeds the 5 MB limit.`);
        e.target.value = '';
        return;
      }
    }

    Promise.all(
      files.map(
        (file, idx) =>
          new Promise<WorkflowAttachmentFile | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result !== 'string') {
                resolve(null);
                return;
              }
              const lowerUrl = reader.result.toLowerCase();
              const matchedPrefix = ALLOWED_ATTACHMENT_PREFIXES.find((p) =>
                lowerUrl.startsWith(p)
              );
              if (!matchedPrefix) {
                resolve(null);
                return;
              }
              const mimeType = matchedPrefix.slice(
                5,
                matchedPrefix.indexOf(';')
              );
              resolve({
                id: `INV-${kind === 'photo' ? 'PHOTO' : 'DOC'}-${Date.now()}-${idx + 1}`,
                name: file.name,
                size: file.size,
                mimeType,
                dataUrl: reader.result,
              });
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    ).then((loaded) => {
      const valid = loaded.filter(
        (item): item is WorkflowAttachmentFile => Boolean(item)
      );
      if (valid.length === 0) {
        setUploadError('Could not read the selected file(s).');
      } else if (kind === 'photo') {
        setField(
          'photoAttachments',
          [...value.photoAttachments, ...valid].slice(0, 6)
        );
      } else {
        setField(
          'reportAttachments',
          [...value.reportAttachments, ...valid].slice(0, 6)
        );
      }
      e.target.value = '';
    });
  };

  const renderAttachmentRow = (
    att: WorkflowAttachmentFile,
    idx: number,
    kind: 'photo' | 'report'
  ) => {
    const attKey = `${kind}-${att.id || att.name}-${idx}`;
    const isPreviewing = previewAttachmentId === attKey;
    return (
      <div
        key={attKey}
        className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0 flex-1 flex items-center gap-2">
            {att.mimeType.startsWith('image/') && (
              <img
                src={att.dataUrl}
                alt={att.name}
                className="h-9 w-9 rounded border border-slate-200 object-cover shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{att.name}</p>
              <p className="font-mono text-[10px] text-slate-500">
                {att.mimeType} · {Math.max(1, Math.round(att.size / 1024))} KB
                {att.uploadedByName ? ` · Uploaded by ${att.uploadedByName}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPreviewAttachmentId(isPreviewing ? null : attKey)
              }
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-3 w-3" />
              {isPreviewing ? 'Hide' : 'View'}
            </button>
            <a
              href={att.dataUrl}
              download={att.name}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3 w-3" />
              Save
            </a>
            {!disabled && (
              <button
                type="button"
                onClick={() =>
                  kind === 'photo'
                    ? setField(
                        'photoAttachments',
                        value.photoAttachments.filter((_, i) => i !== idx)
                      )
                    : setField(
                        'reportAttachments',
                        value.reportAttachments.filter((_, i) => i !== idx)
                      )
                }
                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3 w-3" />
                Remove
              </button>
            )}
          </div>
        </div>
        {isPreviewing && (
          <div className="overflow-hidden rounded border border-slate-200 bg-slate-50">
            {att.mimeType === 'application/pdf' ? (
              <iframe
                title={att.name}
                src={att.dataUrl}
                className="h-64 w-full bg-white"
              />
            ) : (
              <img
                src={att.dataUrl}
                alt={att.name}
                className="max-h-72 w-full object-contain"
              />
            )}
          </div>
        )}
      </div>
    );
  };

  const showFront = activeSection === 'all' || activeSection === 'front';
  const showBack = activeSection === 'all' || activeSection === 'back';

  return (
    <div className="space-y-4">
      {/* Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
          Investigation Report Side
        </span>
        <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5">
          {(
            [
              { id: 'all', label: 'Both Pages (Front & Back)' },
              { id: 'front', label: 'Page 1 · Front Report' },
              {
                id: 'back',
                label: `Page 2 · Customizable Back & Attachments (${
                  value.photoAttachments.length + value.reportAttachments.length
                })`,
              },
            ] as const
          ).map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {uploadError && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {uploadError}
        </p>
      )}

      {/* PAGE 1: FRONT */}
      {showFront && (
        <fieldset
          disabled={disabled}
          className="rounded-xl border border-emerald-200/80 bg-white p-4 shadow-2xs space-y-4 disabled:opacity-80"
        >
          <div className="border-b border-slate-200 pb-2">
            <h4 className="text-xs font-bold text-slate-900">
              Page 1 · Front Investigation Report
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Record core claim/vehicle details, scene findings, liability assessment, and recommendation.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Report Reference No.
              </label>
              <input
                type="text"
                value={value.reportRefNo}
                onChange={(e) => setField('reportRefNo', e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Claim File No. (የካሣ ማህደር ቁጥር)
              </label>
              <input
                type="text"
                value={value.claimFileNo}
                onChange={(e) => setField('claimFileNo', e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Insured Name (የባለንብረቱ ስም)
              </label>
              <input
                type="text"
                value={value.insuredName}
                onChange={(e) => setField('insuredName', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Plate Number (የሠሌዳ ቁጥር)
              </label>
              <input
                type="text"
                value={value.plateNumber}
                onChange={(e) => setField('plateNumber', e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Driver Name (የአሽከርካሪው ስም)
              </label>
              <input
                type="text"
                value={value.driverName}
                onChange={(e) => setField('driverName', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Vehicle Make / Type
              </label>
              <input
                type="text"
                value={value.vehicleType}
                onChange={(e) => setField('vehicleType', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-medium text-slate-700">
                  Investigation Report Date (የሪፖርት ቀን)
                </label>
                <select
                  aria-label="Investigation Report Date Format"
                  value={value.reportDateFormat}
                  onChange={(e) =>
                    setField(
                      'reportDateFormat',
                      normalizeCalendarDateFormat(e.target.value, 'ec')
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-800"
                >
                  <option value="ec">Ethiopian (EC — ዓ.ም)</option>
                  <option value="both">Both (GC &amp; EC)</option>
                  <option value="gc">Gregorian (GC)</option>
                </select>
              </div>
              <DualCalendarDateInput
                id="investigation-report-date"
                compact
                disabled={disabled}
                value={extractIsoDatePart(value.reportDate)}
                onChange={(iso) => setField('reportDate', iso)}
                ariaLabelPrefix="Investigation Report Date"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Accident Date (አደጋ የደረሰበት ቀን)
              </label>
              <input
                type="date"
                value={extractIsoDatePart(value.accidentDate)}
                onChange={(e) => setField('accidentDate', e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Accident Location (የአደጋው ቦታ)
              </label>
              <input
                type="text"
                value={value.accidentLocation}
                onChange={(e) => setField('accidentLocation', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Investigator Name (የመርማሪው ስም)
              </label>
              <input
                type="text"
                value={value.investigatorName}
                onChange={(e) => setField('investigatorName', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Investigator Role / Title
              </label>
              <input
                type="text"
                value={value.investigatorRole}
                onChange={(e) => setField('investigatorRole', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Investigation Findings &amp; Field Observations (የምርመራ ውጤት)
              </label>
              <textarea
                rows={4}
                value={value.investigationFindings}
                onChange={(e) =>
                  setField('investigationFindings', e.target.value)
                }
                placeholder="Describe accident site findings, witness verification, vehicle damage alignment, and physical evidence..."
                className={INPUT_CLASS}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  Liability &amp; Policy Observations (የተጠያቂነት ግምገማ)
                </label>
                <textarea
                  rows={2}
                  value={value.liabilityAssessment}
                  onChange={(e) =>
                    setField('liabilityAssessment', e.target.value)
                  }
                  placeholder="Insured vs third-party responsibility, policy coverage check..."
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  Findings Recommendation (የውሳኔ ሐሳብ)
                </label>
                <textarea
                  rows={2}
                  value={value.recommendation}
                  onChange={(e) => setField('recommendation', e.target.value)}
                  placeholder="Proceed to assessment / hold for verification / recovery action..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>
        </fieldset>
      )}

      {/* PAGE 2: CUSTOMIZABLE BACK PAGE & OPTIONAL ATTACHMENTS */}
      {showBack && (
        <fieldset
          disabled={disabled}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4 disabled:opacity-80"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Page 2 · Customizable Back Page &amp; Optional Attachments
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Customize the back-page checklist questions/rows for this report and attach optional scene photos or scanned report documents.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800">
              <input
                type="checkbox"
                checked={value.backPageEnabled}
                disabled={disabled}
                onChange={(e) =>
                  setField('backPageEnabled', e.target.checked)
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800"
              />
              Include Back Page (Page 2)
            </label>
          </div>

          {value.backPageEnabled && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Back Page Heading (Customizable)
                  </label>
                  <input
                    type="text"
                    value={value.backPageTitle}
                    onChange={(e) => setField('backPageTitle', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Reviewer / Manager Name (የማረጋገጫ ኃላፊ)
                  </label>
                  <input
                    type="text"
                    value={value.reviewedByName}
                    onChange={(e) => setField('reviewedByName', e.target.value)}
                    placeholder="Optional reviewer / claims manager name"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  Back Page Intro Note (Customizable)
                </label>
                <input
                  type="text"
                  value={value.backPageIntroNote}
                  onChange={(e) =>
                    setField('backPageIntroNote', e.target.value)
                  }
                  className={INPUT_CLASS}
                />
              </div>

              {/* Customizable Checklist Rows */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-800">
                    Customizable Back-Page Verification Rows (
                    {value.backPageItems.length}/25)
                  </p>
                  <span className="text-[10px] text-slate-500">
                    Edit labels, findings, or add/remove rows for this claim
                  </span>
                </div>

                {value.backPageItems.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    No back-page rows yet. Add a custom verification row below.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {value.backPageItems.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-white p-2 sm:grid-cols-12 sm:items-center"
                      >
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-medium text-slate-500">
                            Row #{idx + 1} Question / Field Label
                          </label>
                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) =>
                              updateBackItem(idx, { label: e.target.value })
                            }
                            className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-900"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-medium text-slate-500">
                            Finding / Answer
                          </label>
                          <input
                            type="text"
                            value={item.answer}
                            onChange={(e) =>
                              updateBackItem(idx, { answer: e.target.value })
                            }
                            placeholder="Yes / No / Verified..."
                            className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-900"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-medium text-slate-500">
                            Remarks
                          </label>
                          <input
                            type="text"
                            value={item.remarks || ''}
                            onChange={(e) =>
                              updateBackItem(idx, { remarks: e.target.value })
                            }
                            placeholder="Notes"
                            className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-900"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end sm:pt-4">
                          {!disabled && (
                            <button
                              type="button"
                              onClick={() => removeBackItem(idx)}
                              title="Remove row"
                              className="rounded border border-rose-200 bg-white p-1 text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {!disabled && value.backPageItems.length < 25 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newCustomLabel}
                      onChange={(e) => setNewCustomLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addBackItem();
                        }
                      }}
                      placeholder="Add custom back-page item (e.g. Witness statement signed & attached)..."
                      className="flex-1 min-w-[200px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={addBackItem}
                      disabled={!newCustomLabel.trim()}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-800 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Row
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  Back Page Custom Notes &amp; Conclusion (የጀርባ ገጽ ማጠቃለያ)
                </label>
                <textarea
                  rows={2}
                  value={value.backPageSummary}
                  onChange={(e) => setField('backPageSummary', e.target.value)}
                  placeholder="Optional reverse-side summary, witness follow-up notes, or special remarks..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          )}

          {/* Optional Photo Attachments */}
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Camera className="h-3.5 w-3.5 text-emerald-800" />
                  Optional Scene &amp; Vehicle Photos ({value.photoAttachments.length}/6)
                </p>
                <p className="text-[11px] text-slate-600">
                  Optional — attach accident scene or vehicle damage photos (PNG, JPG, WEBP, or PDF — max 5 MB each).
                </p>
              </div>
              {!disabled && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-800 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 whitespace-nowrap shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  Attach Photos (Optional)
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,.pdf,application/pdf"
                    onChange={(e) => handleMultiUpload('photo', e)}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {value.photoAttachments.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No photos attached (optional). Photos will also appear in the Back Page gallery when enabled.
              </p>
            ) : (
              <div className="space-y-2">
                {value.photoAttachments.map((att, idx) =>
                  renderAttachmentRow(att, idx, 'photo')
                )}
              </div>
            )}
          </div>

          {/* Optional Report Document Attachments */}
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Paperclip className="h-3.5 w-3.5 text-emerald-800" />
                  Optional Scanned / External Report Documents ({value.reportAttachments.length}/6)
                </p>
                <p className="text-[11px] text-slate-600">
                  Optional — attach signed investigation PDFs, witness statements, or external investigation reports (PDF, PNG, JPG, WEBP — max 5 MB each).
                </p>
              </div>
              {!disabled && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  Attach Report (Optional)
                  <input
                    type="file"
                    multiple
                    accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => handleMultiUpload('report', e)}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {value.reportAttachments.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No external report files attached (optional).
              </p>
            ) : (
              <div className="space-y-2">
                {value.reportAttachments.map((att, idx) =>
                  renderAttachmentRow(att, idx, 'report')
                )}
              </div>
            )}
          </div>
        </fieldset>
      )}
    </div>
  );
}

export function InvestigationReportPrintModal({
  open,
  data,
  initialViewMode = 'form',
  initialEditing = false,
  initialSection = 'all',
  canEditFill = false,
  onSaveFill,
  onClose,
}: {
  open: boolean;
  data: InvestigationReportSheetData;
  initialViewMode?: 'form' | 'pdf';
  initialEditing?: boolean;
  initialSection?: InvestigationReportSectionTab;
  canEditFill?: boolean;
  onSaveFill?: (
    values: InvestigationReportFillValues
  ) => Promise<void> | void;
  onClose: () => void;
}) {
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [previewPage, setPreviewPage] =
    useState<InvestigationPreviewPage>('both');
  const [editingFill, setEditingFill] = useState(
    Boolean(initialEditing && canEditFill)
  );
  const [savingFill, setSavingFill] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState('');

  const buildDraftFromData = (
    src: InvestigationReportSheetData
  ): InvestigationReportFillValues => ({
    organizationAmharicName: src.organizationAmharicName,
    districtAmharicName: src.districtAmharicName,
    reportRefNo: src.reportRefNo,
    reportDate: src.reportDate,
    reportDateFormat: src.reportDateFormat,
    claimFileNo: src.claimFileNo,
    plateNumber: src.plateNumber,
    insuredName: src.insuredName,
    driverName: src.driverName,
    vehicleType: src.vehicleType,
    accidentDate: src.accidentDate,
    accidentLocation: src.accidentLocation,
    investigatorName: src.investigatorName,
    investigatorRole: src.investigatorRole,
    investigationFindings: src.investigationFindings,
    liabilityAssessment: src.liabilityAssessment,
    recommendation: src.recommendation,
    backPageEnabled: src.backPageEnabled,
    backPageTitle: src.backPageTitle,
    backPageIntroNote: src.backPageIntroNote,
    backPageItems: src.backPageItems.map((i) => ({ ...i })),
    backPageSummary: src.backPageSummary,
    reviewedByName: src.reviewedByName,
    photoAttachments: [...src.photoAttachments],
    reportAttachments: [...src.reportAttachments],
  });

  const [fillDraft, setFillDraft] = useState<InvestigationReportFillValues>(() =>
    buildDraftFromData(data)
  );

  useEffect(() => {
    if (!open) return;
    setViewMode(initialViewMode);
    setEditingFill(Boolean(initialEditing && canEditFill));
    setFillDraft(buildDraftFromData(data));
  }, [open, data, initialViewMode, initialEditing, canEditFill]);

  const effectiveData: InvestigationReportSheetData = useMemo(
    () =>
      editingFill
        ? {
            ...data,
            ...fillDraft,
          }
        : data,
    [data, editingFill, fillDraft]
  );

  useEffect(() => {
    if (!open || viewMode !== 'pdf') {
      setPdfUrl(null);
      return;
    }
    let cancelled = false;
    let currentUrl: string | null = null;
    setPdfError('');
    createMarkupPdfBlobUrl(
      buildInvestigationHtmlMarkup(effectiveData, previewPage)
    )
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        currentUrl = url;
        setPdfUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPdfError('Unable to generate PDF preview.');
      });
    return () => {
      cancelled = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [open, viewMode, effectiveData, previewPage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const hasAnyContent =
    Boolean(fillDraft.investigationFindings.trim()) ||
    Boolean(fillDraft.backPageSummary.trim()) ||
    Boolean(fillDraft.recommendation.trim()) ||
    fillDraft.backPageItems.some(
      (i) => i.answer.trim() || (i.remarks && i.remarks.trim())
    ) ||
    fillDraft.photoAttachments.length > 0 ||
    fillDraft.reportAttachments.length > 0;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Investigation Report Form"
    >
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-950 px-4 py-3 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <ClipboardList className="h-4 w-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">
              {effectiveData.titleAmharic} ·{' '}
              {effectiveData.plateNumber || effectiveData.claimFileNo}
            </h3>
            <p className="text-[11px] text-slate-300">
              Front &amp; Customizable Back Report ·{' '}
              {effectiveData.photoAttachments.length} photo(s) ·{' '}
              {effectiveData.reportAttachments.length} report file(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
            {(
              [
                { id: 'both', label: 'Both Sides' },
                { id: 'front', label: 'Front' },
                { id: 'back', label: 'Back' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreviewPage(opt.id)}
                className={`rounded px-2 py-1 font-medium ${
                  previewPage === opt.id
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {canEditFill && (
            <button
              type="button"
              onClick={() => setEditingFill((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                editingFill
                  ? 'border-emerald-400 bg-emerald-700 text-white'
                  : 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              {editingFill ? 'Full Sheet View' : 'Edit Report & Attachments'}
            </button>
          )}
          <div className="inline-flex rounded-md border border-slate-700 bg-slate-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('form')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium ${
                viewMode === 'form'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Form Sheet
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pdf')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium ${
                viewMode === 'pdf'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              PDF View
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={async () => {
              if (downloadingPdf) return;
              setDownloadingPdf(true);
              try {
                await downloadInvestigationReportPdf(effectiveData, previewPage);
              } finally {
                setDownloadingPdf(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {downloadingPdf ? 'Generating...' : 'Download PDF'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {editingFill && canEditFill ? (
          <div className="grid h-full grid-cols-1 lg:grid-cols-12">
            <div className="no-print flex flex-col overflow-hidden border-r border-slate-300 bg-slate-50 lg:col-span-6">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                <InvestigationReportFormFields
                  value={fillDraft}
                  onChange={setFillDraft}
                  disabled={!canEditFill || savingFill}
                  defaultSection={initialSection}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={() => setFillDraft(buildDraftFromData(data))}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Reset Edits
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingFill(false)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Close Editor
                  </button>
                  {onSaveFill && (
                    <button
                      type="button"
                      disabled={!hasAnyContent || savingFill}
                      onClick={async () => {
                        setSavingFill(true);
                        try {
                          await onSaveFill(fillDraft);
                        } finally {
                          setSavingFill(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingFill ? 'Saving...' : 'Save Investigation Report'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="overflow-y-auto bg-slate-200/90 p-4 sm:p-6 lg:col-span-6">
              {viewMode === 'pdf' ? (
                pdfError ? (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                    {pdfError}
                  </div>
                ) : pdfUrl ? (
                  <iframe
                    title="Investigation Report PDF"
                    src={pdfUrl}
                    className="h-[78vh] w-full rounded-lg border border-slate-300 bg-white shadow-md"
                  />
                ) : (
                  <div className="flex h-64 items-center justify-center text-xs text-slate-600">
                    Rendering PDF preview...
                  </div>
                )
              ) : (
                <div className="mx-auto max-w-[820px] rounded-lg border border-slate-300 bg-white shadow-lg">
                  <InvestigationReportDocumentSheet
                    data={effectiveData}
                    previewPage={previewPage}
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="h-full overflow-y-auto bg-slate-200/90 p-4 sm:p-8">
            {viewMode === 'pdf' ? (
              pdfError ? (
                <div className="mx-auto max-w-2xl rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                  {pdfError}
                </div>
              ) : pdfUrl ? (
                <iframe
                  title="Investigation Report PDF"
                  src={pdfUrl}
                  className="mx-auto h-[82vh] w-full max-w-4xl rounded-lg border border-slate-300 bg-white shadow-lg"
                />
              ) : (
                <div className="flex h-64 items-center justify-center text-xs text-slate-600">
                  Rendering PDF preview...
                </div>
              )
            ) : (
              <div className="mx-auto max-w-[840px] space-y-4">
                <div className="rounded-lg border border-slate-300 bg-white shadow-lg">
                  <InvestigationReportDocumentSheet
                    data={effectiveData}
                    previewPage={previewPage}
                  />
                </div>
                {(effectiveData.photoAttachments.length > 0 ||
                  effectiveData.reportAttachments.length > 0) && (
                  <div className="no-print rounded-lg border border-slate-300 bg-white p-4 shadow-sm space-y-3">
                    {effectiveData.photoAttachments.length > 0 && (
                      <div className="space-y-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <Camera className="h-3.5 w-3.5 text-emerald-800" />
                          Optional Scene &amp; Vehicle Photos (
                          {effectiveData.photoAttachments.length})
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {effectiveData.photoAttachments.map((att, idx) => (
                            <div
                              key={att.id || idx}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">
                                  {att.name}
                                </p>
                                <p className="font-mono text-[10px] text-slate-500">
                                  {Math.max(1, Math.round(att.size / 1024))} KB
                                </p>
                              </div>
                              <a
                                href={att.dataUrl}
                                download={att.name}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 shrink-0"
                              >
                                <Download className="h-3 w-3" />
                                Download
                              </a>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {effectiveData.reportAttachments.length > 0 && (
                      <div className="space-y-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <Paperclip className="h-3.5 w-3.5 text-emerald-800" />
                          Optional Report Documents (
                          {effectiveData.reportAttachments.length})
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {effectiveData.reportAttachments.map((att, idx) => (
                            <div
                              key={att.id || idx}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">
                                  {att.name}
                                </p>
                                <p className="font-mono text-[10px] text-slate-500">
                                  {Math.max(1, Math.round(att.size / 1024))} KB
                                </p>
                              </div>
                              <a
                                href={att.dataUrl}
                                download={att.name}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 shrink-0"
                              >
                                <Download className="h-3 w-3" />
                                Download
                              </a>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
