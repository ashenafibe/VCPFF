import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckSquare,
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
  PortalUserPublic,
  SiteBrandingSettings,
  VehicleHandoverChecklist,
  VehicleHandoverCustomChecklistItem,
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

export const DEFAULT_HANDOVER_ORG_AMHARIC = 'የኢትዮጵያ መድን ድርጅት';
export const DEFAULT_HANDOVER_TITLE_AMHARIC = 'የተሽከርካሪ መረከቢያና ቁጥጥር ቅጽ';
export const DEFAULT_HANDOVER_TITLE_ENGLISH =
  'VEHICLE HANDOVER & CUSTODY RECEIPT FORM';
export const DEFAULT_HANDOVER_SECTION_1_TITLE =
  'ክፍል 1 · የተሽከርካሪ እና የሰነድ መረጃ';
export const DEFAULT_HANDOVER_SECTION_2_TITLE =
  'ክፍል 2 · የርክክብ ዝርዝር ሁኔታ እና ቁሳቁስ';
export const DEFAULT_HANDOVER_YARD_LOCATION = 'Central Recovery Yard';
export const DEFAULT_HANDOVER_RECEIVED_BY_LABEL =
  'የተረካቢው ስምና ፊርማ (Handover Officer)';
export const DEFAULT_HANDOVER_DELIVERED_BY_LABEL =
  'ያስረከበው ስምና ፊርማ (Driver / Towing)';
export const DEFAULT_HANDOVER_TERMS_NOTE =
  'ማሳሰቢያ፡- ተሽከርካሪው ከነሙሉ ቁልፎቹና ከላይ በተዘረዘሩት ንብረቶች ሁኔታ ተፈትሾ በሪከቨሪ/ማቆያ ግቢ ውስጥ መረከቡን ያረጋግጣል። / This receipt confirms physical custody verification of the vehicle, keys, and listed items at the recovery yard.';

export const HANDOVER_CHECKLIST_ITEMS: Array<{
  key: Exclude<keyof VehicleHandoverChecklist, 'customItems'>;
  amharic: string;
  english: string;
}> = [
  { key: 'spareTire', amharic: 'ተለዋጭ ጐማ', english: 'Spare Tire' },
  { key: 'jackAndTools', amharic: 'ክሪክና መፍቻዎች', english: 'Jack & Tools' },
  { key: 'battery', amharic: 'ባትሪ', english: 'Battery' },
  { key: 'radioAudio', amharic: 'ሬዲዮ / ቴፕ', english: 'Audio System' },
  { key: 'sideMirrors', amharic: 'የጎን መስተዋቶች', english: 'Side Mirrors' },
  { key: 'windshieldIntact', amharic: 'የፊት መስተዋት ጤነኛ', english: 'Windshield Intact' },
  { key: 'lightsIntact', amharic: 'መብራቶች ጤነኛ', english: 'Lights Intact' },
  { key: 'registrationDocs', amharic: 'ሊብሬ / የመኪና ሰነድ', english: 'Registration Docs' },
];

export type HandoverFormSectionTab = 'all' | 'part1' | 'part2';

export interface HandoverFormFillValues {
  organizationAmharicName: string;
  districtAmharicName: string;
  claimFileNo: string;
  plateNumber: string;
  insuredName: string;
  vehicleType: string;
  receivedDate: string;
  receivedDateFormat: CalendarDateFormat;
  storageLocation: string;
  mileage: string;
  keysCount: string;
  fuelLevel: string;
  towingProvider: string;
  deliveredByName: string;
  deliveredByPhone: string;
  officerName: string;
  exteriorCondition: string;
  notes: string;
  checklist: VehicleHandoverChecklist;
  attachments: WorkflowAttachmentFile[];
}

export interface HandoverFormSheetData extends HandoverFormFillValues {
  organizationEnglishName: string;
  organizationShortName: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  showLogos: boolean;
  showChecklist: boolean;
  titleAmharic: string;
  titleEnglish: string;
  section1Title: string;
  section2Title: string;
  receivedByLabel: string;
  deliveredByLabel: string;
  termsNote: string;
  branchName: string;
  claimRef: string;
  receivedAt?: string;
}

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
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

export function resolveHandoverLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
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

export function resolveHandoverRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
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

export function formatHandoverDateDisplay(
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

export function createInitialHandoverFillValues(
  claim: ExtendedClaimRecord | null | undefined,
  user: PortalUserPublic,
  branches: BranchInfo[],
  branding?: SiteBrandingSettings
): HandoverFormFillValues {
  const saved = claim?.handoverDetails;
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

  return {
    organizationAmharicName:
      (
        saved?.organizationAmharicName ??
        branding?.handoverFormHeaderAmharic?.trim() ??
        branding?.organizationNameAmharic?.trim() ??
        DEFAULT_HANDOVER_ORG_AMHARIC
      ).trim() || DEFAULT_HANDOVER_ORG_AMHARIC,
    districtAmharicName: (
      saved?.districtAmharicName ??
      branding?.handoverFormDistrictAmharic?.trim() ??
      branchLabel
    ).trim(),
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
    vehicleType: (saved?.vehicleType ?? defaultVehicleType).trim(),
    receivedDate: (
      saved?.receivedDate ?? new Date().toISOString().slice(0, 10)
    ).trim(),
    receivedDateFormat: normalizeCalendarDateFormat(
      saved?.receivedDateFormat ?? branding?.handoverFormDateFormat,
      'ec'
    ),
    storageLocation: (
      saved?.storageLocation ??
      claim?.form.towingDestination ??
      branding?.handoverFormDefaultYardLocation?.trim() ??
      DEFAULT_HANDOVER_YARD_LOCATION
    ).trim(),
    mileage: (saved?.mileage ?? '').trim(),
    keysCount: (saved?.keysCount ?? '1 Ignition Key').trim(),
    fuelLevel: (saved?.fuelLevel ?? '').trim(),
    towingProvider: (
      saved?.towingProvider ??
      claim?.towingProvider ??
      claim?.towingRequest?.towingProvider ??
      ''
    ).trim(),
    deliveredByName: (
      saved?.deliveredByName ??
      claim?.towingRequest?.driverName ??
      ''
    ).trim(),
    deliveredByPhone: (
      saved?.deliveredByPhone ??
      claim?.towingRequest?.driverPhone ??
      ''
    ).trim(),
    officerName: (saved?.officerName ?? user.fullName).trim(),
    exteriorCondition: (saved?.exteriorCondition ?? '').trim(),
    notes: (saved?.notes ?? '').trim(),
    checklist: {
      spareTire: Boolean(saved?.checklist?.spareTire),
      jackAndTools: Boolean(saved?.checklist?.jackAndTools),
      battery: Boolean(saved?.checklist?.battery),
      radioAudio: Boolean(saved?.checklist?.radioAudio),
      sideMirrors: Boolean(saved?.checklist?.sideMirrors),
      windshieldIntact: Boolean(saved?.checklist?.windshieldIntact),
      lightsIntact: Boolean(saved?.checklist?.lightsIntact),
      registrationDocs: Boolean(saved?.checklist?.registrationDocs),
      customItems: Array.isArray(saved?.checklist?.customItems)
        ? saved.checklist.customItems
            .filter(
              (item): item is VehicleHandoverCustomChecklistItem =>
                Boolean(item) &&
                typeof item.label === 'string' &&
                item.label.trim().length > 0
            )
            .map((item, idx) => ({
              id: (item.id || `custom-${idx + 1}`).trim(),
              label: item.label.trim(),
              checked: Boolean(item.checked),
            }))
        : [],
    },
    attachments: Array.isArray(saved?.attachments) ? [...saved.attachments] : [],
  };
}

export function buildHandoverFormSheetData(
  claim: ExtendedClaimRecord,
  user: PortalUserPublic,
  branches: BranchInfo[],
  branding?: SiteBrandingSettings,
  overrides?: Partial<HandoverFormFillValues>
): HandoverFormSheetData {
  const base = createInitialHandoverFillValues(claim, user, branches, branding);
  const merged: HandoverFormFillValues = {
    ...base,
    ...(overrides || {}),
    checklist: {
      ...base.checklist,
      ...(overrides?.checklist || {}),
      customItems:
        overrides?.checklist?.customItems !== undefined
          ? overrides.checklist.customItems.map((item) => ({ ...item }))
          : (base.checklist.customItems || []).map((item) => ({ ...item })),
    },
    attachments: overrides?.attachments ?? base.attachments,
  };
  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    branding?.handoverFormLogoLayout === 'banner'
      ? 'banner'
      : branding?.handoverFormLogoLayout === 'centered'
      ? 'centered'
      : 'standard';

  return {
    ...merged,
    organizationAmharicName:
      merged.organizationAmharicName.trim() || DEFAULT_HANDOVER_ORG_AMHARIC,
    organizationEnglishName:
      branding?.organizationName?.trim() || 'Ethiopian Insurance Corporation',
    organizationShortName: branding?.organizationShortName?.trim() || 'MCS',
    headerLogoLayout,
    safeLogoUrl: resolveHandoverLeftLogoUrl(branding),
    safeRightLogoUrl: resolveHandoverRightLogoUrl(branding),
    showLogos: branding?.handoverFormShowLogos !== false,
    showChecklist: branding?.handoverFormShowChecklist !== false,
    titleAmharic:
      branding?.handoverFormTitleAmharic?.trim() ||
      DEFAULT_HANDOVER_TITLE_AMHARIC,
    titleEnglish:
      branding?.handoverFormTitleEnglish?.trim() ||
      DEFAULT_HANDOVER_TITLE_ENGLISH,
    section1Title:
      branding?.handoverFormSection1Title?.trim() ||
      DEFAULT_HANDOVER_SECTION_1_TITLE,
    section2Title:
      branding?.handoverFormSection2Title?.trim() ||
      DEFAULT_HANDOVER_SECTION_2_TITLE,
    receivedByLabel:
      branding?.handoverFormReceivedByLabel?.trim() ||
      DEFAULT_HANDOVER_RECEIVED_BY_LABEL,
    deliveredByLabel:
      branding?.handoverFormDeliveredByLabel?.trim() ||
      DEFAULT_HANDOVER_DELIVERED_BY_LABEL,
    termsNote:
      branding?.handoverFormTermsNote?.trim() || DEFAULT_HANDOVER_TERMS_NOTE,
    branchName: claim.branchName,
    claimRef: claim.referenceNumber,
    receivedAt: claim.handoverDetails?.receivedAt,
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
  size = 68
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
    (orgAmharic || DEFAULT_HANDOVER_ORG_AMHARIC).slice(0, 18)
  );
  return `<svg width="${size}" height="${size}" viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
    <circle cx="55" cy="55" r="50" fill="#ffffff" stroke="#0f172a" stroke-width="2.5" />
    <circle cx="55" cy="55" r="39" fill="none" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="2 2" />
    <circle cx="55" cy="55" r="28" fill="#f8fafc" stroke="#0f172a" stroke-width="1.4" />
    <text x="55" y="59" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a" font-family="Plus Jakarta Sans, sans-serif">${initials}</text>
    <text x="55" y="96" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="Noto Sans Ethiopic, sans-serif">${label}</text>
  </svg>`;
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
        compact
          ? 'px-1 min-h-[12px] text-[8.5px]'
          : 'px-1.5 min-h-[17px] text-[11.5px]'
      } ${align === 'center' ? 'text-center' : 'text-left'} ${className}`}
    >
      {display || '\u00A0'}
    </span>
  );
}

export function HandoverFormDocumentSheet({
  data,
  compact = false,
}: {
  data: HandoverFormSheetData;
  compact?: boolean;
}) {
  const leftUrl = isSafeImageSource(data.safeLogoUrl)
    ? data.safeLogoUrl
    : undefined;
  const rightUrl = isSafeImageSource(data.safeRightLogoUrl)
    ? data.safeRightLogoUrl
    : undefined;
  const logoSize = compact ? 42 : 68;
  const logoSizeClass = compact ? 'h-[42px] w-[42px]' : 'h-[68px] w-[68px]';
  const rightHeightClass = compact ? 'max-h-[34px]' : 'max-h-[54px]';
  const recDateText = formatHandoverDateDisplay(
    data.receivedDate,
    data.receivedDateFormat
  );

  const textSize = compact
    ? 'text-[8.5px] leading-[1.45]'
    : 'text-[11.5px] leading-[1.55]';
  const titleAmSize = compact ? 'text-[10.5px]' : 'text-[15px]';
  const titleEnSize = compact ? 'text-[8px]' : 'text-[10.5px]';
  const sectionSize = compact ? 'text-[9.5px]' : 'text-[12.5px]';

  return (
    <div
      className={`w-full bg-white text-slate-950 [font-family:'Noto_Sans_Ethiopic','DM_Sans',sans-serif] ${textSize} ${
        compact ? 'p-3.5' : 'px-10 py-8'
      }`}
    >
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
        <h2 className={`font-bold text-slate-950 ${titleAmSize}`}>
          {data.titleAmharic}
        </h2>
        {data.titleEnglish && (
          <p
            className={`font-bold tracking-wide text-slate-700 uppercase ${titleEnSize}`}
          >
            {data.titleEnglish}
          </p>
        )}
      </div>

      {/* Date & Claim Ref */}
      <div
        className={`flex flex-wrap items-end justify-between gap-2 ${
          compact ? 'mt-2' : 'mt-3'
        }`}
      >
        <div className="flex items-end gap-1.5">
          <span className="font-semibold">Ref / Claim File:</span>
          <SheetBlankLine
            value={data.claimFileNo || data.claimRef}
            compact={compact}
            className={compact ? 'w-28' : 'w-44'}
          />
        </div>
        <div className="flex items-end gap-1.5">
          <span className="font-semibold">የተረከበበት ቀን (Date):</span>
          <SheetBlankLine
            value={recDateText}
            compact={compact}
            className={compact ? 'w-28' : 'w-44'}
            align="center"
          />
        </div>
      </div>

      {/* Section 1 */}
      <div className={compact ? 'mt-2.5' : 'mt-4'}>
        <h3
          className={`font-bold text-slate-950 underline underline-offset-2 ${sectionSize} ${
            compact ? 'mb-1.5' : 'mb-2'
          }`}
        >
          {data.section1Title}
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
              <span className="shrink-0">3. የተሽከርካሪው ዓይነት (Vehicle):</span>
              <SheetBlankLine value={data.vehicleType} compact={compact} />
            </div>
            <div className="col-span-6 flex items-end gap-1.5 min-w-0">
              <span className="shrink-0">4. ማቆያ ግቢ (Storage Yard):</span>
              <SheetBlankLine value={data.storageLocation} compact={compact} />
            </div>
          </div>

          <div className="grid grid-cols-12 items-end gap-x-3">
            <div className="col-span-4 flex items-end gap-1 min-w-0">
              <span className="shrink-0">5. ኪሎሜትር (Mileage):</span>
              <SheetBlankLine
                value={data.mileage}
                compact={compact}
                align="center"
              />
            </div>
            <div className="col-span-4 flex items-end gap-1 min-w-0">
              <span className="shrink-0">6. ቁልፍ ብዛት (Keys):</span>
              <SheetBlankLine
                value={data.keysCount}
                compact={compact}
                align="center"
              />
            </div>
            <div className="col-span-4 flex items-end gap-1 min-w-0">
              <span className="shrink-0">7. ነዳጅ (Fuel):</span>
              <SheetBlankLine
                value={data.fuelLevel}
                compact={compact}
                align="center"
              />
            </div>
          </div>

          <div className="grid grid-cols-12 items-end gap-x-3">
            <div className="col-span-5 flex items-end gap-1.5 min-w-0">
              <span className="shrink-0">8. ጎታች (Towing):</span>
              <SheetBlankLine value={data.towingProvider} compact={compact} />
            </div>
            <div className="col-span-4 flex items-end gap-1 min-w-0">
              <span className="shrink-0">ያስረከበው (Driver):</span>
              <SheetBlankLine value={data.deliveredByName} compact={compact} />
            </div>
            <div className="col-span-3 flex items-end gap-1 min-w-0">
              <span className="shrink-0">ስልክ:</span>
              <SheetBlankLine value={data.deliveredByPhone} compact={compact} />
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Checklist & Condition */}
      <div
        className={`border-t border-slate-300 ${
          compact ? 'mt-2.5 pt-2' : 'mt-4 pt-3'
        }`}
      >
        <h3
          className={`font-bold text-slate-950 underline underline-offset-2 ${sectionSize} ${
            compact ? 'mb-1.5' : 'mb-2'
          }`}
        >
          {data.section2Title}
        </h3>

        {data.showChecklist && (
          <div
            className={`grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1.5 rounded border border-slate-300 bg-slate-50/60 ${
              compact ? 'p-1.5 mb-1.5' : 'p-2.5 mb-2.5'
            }`}
          >
            {HANDOVER_CHECKLIST_ITEMS.map((item) => (
              <div key={item.key} className="flex items-center gap-1.5 min-w-0">
                <SheetCheckBox
                  checked={Boolean(data.checklist?.[item.key])}
                  compact={compact}
                />
                <span className="truncate">
                  {item.amharic}{' '}
                  <span className="text-slate-600">({item.english})</span>
                </span>
              </div>
            ))}
            {(data.checklist?.customItems || []).map((item) => (
              <div key={item.id} className="flex items-center gap-1.5 min-w-0">
                <SheetCheckBox checked={Boolean(item.checked)} compact={compact} />
                <span className="truncate">{item.label}</span>
              </div>
            ))}
          </div>
        )}

        <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">
              የውጭ አካል ሁኔታ (Exterior &amp; Damage Notes):
            </span>
            <SheetBlankLine value={data.exteriorCondition} compact={compact} />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">ተጨማሪ ማብራሪያ (Remarks):</span>
            <SheetBlankLine value={data.notes} compact={compact} />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">አባሪ ሰነዶች (Attachments):</span>
            <SheetBlankLine
              value={
                data.attachments.length > 0
                  ? `${data.attachments.length} file(s): ${data.attachments
                      .map((a) => a.name)
                      .join(', ')}`
                  : ''
              }
              compact={compact}
            />
          </div>
        </div>
      </div>

      {/* Terms */}
      {data.termsNote && (
        <p
          className={`border-t border-slate-200 text-slate-700 ${
            compact
              ? 'mt-2 pt-1.5 text-[7.5px] leading-snug'
              : 'mt-3.5 pt-2 text-[10px] leading-relaxed'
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
            <span className="shrink-0 font-medium">{data.deliveredByLabel}:</span>
            <SheetBlankLine value={data.deliveredByName} compact={compact} />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">ፊርማ (Signature):</span>
            <SheetBlankLine value="" compact={compact} />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-end gap-1.5">
            <span className="shrink-0 font-medium">{data.receivedByLabel}:</span>
            <SheetBlankLine value={data.officerName} compact={compact} />
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0">ፊርማ (Signature):</span>
            <SheetBlankLine value="" compact={compact} />
          </div>
        </div>
      </div>
    </div>
  );
}

function buildHandoverHtmlMarkup(data: HandoverFormSheetData): string {
  const leftUrl = isSafeImageSource(data.safeLogoUrl)
    ? data.safeLogoUrl
    : undefined;
  const rightUrl = isSafeImageSource(data.safeRightLogoUrl)
    ? data.safeRightLogoUrl
    : undefined;
  const recDateText = escapePdfHtml(
    formatHandoverDateDisplay(data.receivedDate, data.receivedDateFormat) || ''
  );

  const blankLine = (val?: string, widthCss = 'flex:1;min-width:44px;', center = false) =>
    `<span style="display:inline-block;${widthCss}border-bottom:1px solid #0f172a;padding:0 4px 1px;min-height:15px;font-weight:700;text-align:${
      center ? 'center' : 'left'
    };">${escapePdfHtml((val || '').trim()) || '&nbsp;'}</span>`;

  const checkbox = (checked: boolean) =>
    `<span style="display:inline-flex;align-items:center;justify-content:center;width:11px;height:11px;border:1px solid #0f172a;background:#fff;vertical-align:middle;margin-right:4px;font-size:9px;font-weight:700;">${
      checked ? '&#10003;' : '&nbsp;'
    }</span>`;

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
    data.headerLogoLayout === 'banner'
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
      : data.headerLogoLayout === 'centered'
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

  const checklistHtml = data.showChecklist
    ? `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;padding:8px 10px;margin-bottom:10px;font-size:10.5px;">
        ${HANDOVER_CHECKLIST_ITEMS.map(
          (item) =>
            `<div style="display:flex;align-items:center;">${checkbox(
              Boolean(data.checklist?.[item.key])
            )}<span>${escapePdfHtml(item.amharic)} (${escapePdfHtml(
              item.english
            )})</span></div>`
        ).join('')}
        ${(data.checklist?.customItems || [])
          .map(
            (item) =>
              `<div style="display:flex;align-items:center;">${checkbox(
                Boolean(item.checked)
              )}<span>${escapePdfHtml(item.label)}</span></div>`
          )
          .join('')}
      </div>`
    : '';

  const attSummary =
    data.attachments.length > 0
      ? `${data.attachments.length} file(s): ${data.attachments
          .map((a) => a.name)
          .join(', ')}`
      : '';

  return `<div style="font-family:'Noto Sans Ethiopic','DM Sans',sans-serif;color:#020617;font-size:11.5px;line-height:1.6;padding:34px 40px;">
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
    </div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-top:12px;">
      <div style="display:flex;align-items:flex-end;gap:6px;">
        <span style="font-weight:600;">Ref / Claim File:</span>
        ${blankLine(data.claimFileNo || data.claimRef, 'width:170px;')}
      </div>
      <div style="display:flex;align-items:flex-end;gap:6px;">
        <span style="font-weight:600;">የተረከበበት ቀን (Date):</span>
        ${blankLine(recDateText, 'width:170px;', true)}
      </div>
    </div>

    <div style="margin-top:16px;">
      <div style="font-size:12.5px;font-weight:800;text-decoration:underline;margin-bottom:8px;">${escapePdfHtml(
        data.section1Title
      )}</div>
      <div style="display:flex;flex-direction:column;gap:10px;">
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
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>3. የተሽከርካሪው ዓይነት (Vehicle):</span>${blankLine(
            data.vehicleType
          )}</div>
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>4. ማቆያ ግቢ (Storage Yard):</span>${blankLine(
            data.storageLocation
          )}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>5. ኪሎሜትር (Mileage):</span>${blankLine(
            data.mileage,
            'flex:1;',
            true
          )}</div>
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>6. ቁልፍ (Keys):</span>${blankLine(
            data.keysCount,
            'flex:1;',
            true
          )}</div>
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>7. ነዳጅ (Fuel):</span>${blankLine(
            data.fuelLevel,
            'flex:1;',
            true
          )}</div>
        </div>
        <div style="display:grid;grid-template-columns:1.2fr 1fr 0.8fr;gap:12px;">
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>8. ጎታች (Towing):</span>${blankLine(
            data.towingProvider
          )}</div>
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>ያስረከበው (Driver):</span>${blankLine(
            data.deliveredByName
          )}</div>
          <div style="display:flex;align-items:flex-end;gap:6px;"><span>ስልክ:</span>${blankLine(
            data.deliveredByPhone
          )}</div>
        </div>
      </div>
    </div>

    <div style="border-top:1px solid #cbd5e1;margin-top:16px;padding-top:12px;">
      <div style="font-size:12.5px;font-weight:800;text-decoration:underline;margin-bottom:8px;">${escapePdfHtml(
        data.section2Title
      )}</div>
      ${checklistHtml}
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:flex-end;gap:6px;"><span>የውጭ አካል ሁኔታ (Exterior &amp; Damage Notes):</span>${blankLine(
          data.exteriorCondition
        )}</div>
        <div style="display:flex;align-items:flex-end;gap:6px;"><span>ተጨማሪ ማብራሪያ (Remarks):</span>${blankLine(
          data.notes
        )}</div>
        <div style="display:flex;align-items:flex-end;gap:6px;"><span>አባሪ ሰነዶች (Attachments):</span>${blankLine(
          attSummary
        )}</div>
      </div>
    </div>

    ${
      data.termsNote
        ? `<div style="border-top:1px solid #e2e8f0;margin-top:14px;padding-top:8px;font-size:10px;color:#334155;line-height:1.5;">${escapePdfHtml(
            data.termsNote
          )}</div>`
        : ''
    }

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:22px;">
      <div>
        <div style="display:flex;align-items:flex-end;gap:6px;margin-bottom:6px;"><span style="font-weight:600;">${escapePdfHtml(
          data.deliveredByLabel
        )}:</span>${blankLine(data.deliveredByName)}</div>
        <div style="display:flex;align-items:flex-end;gap:6px;"><span>ፊርማ (Signature):</span>${blankLine(
          ''
        )}</div>
      </div>
      <div>
        <div style="display:flex;align-items:flex-end;gap:6px;margin-bottom:6px;"><span style="font-weight:600;">${escapePdfHtml(
          data.receivedByLabel
        )}:</span>${blankLine(data.officerName)}</div>
        <div style="display:flex;align-items:flex-end;gap:6px;"><span>ፊርማ (Signature):</span>${blankLine(
          ''
        )}</div>
      </div>
    </div>
  </div>`;
}

export async function downloadHandoverFormPdf(data: HandoverFormSheetData) {
  const html = buildHandoverHtmlMarkup(data);
  const safeRef = (data.claimFileNo || data.claimRef || 'handover')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .slice(0, 48);
  await downloadMarkupAsPdf(html, `handover-receipt-${safeRef}.pdf`);
}

const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';

export function HandoverFormFormFields({
  value,
  onChange,
  disabled = false,
  defaultSection = 'all',
}: {
  value: HandoverFormFillValues;
  onChange: (next: HandoverFormFillValues) => void;
  disabled?: boolean;
  defaultSection?: HandoverFormSectionTab;
}) {
  const [activeSection, setActiveSection] =
    useState<HandoverFormSectionTab>(defaultSection);
  const [uploadError, setUploadError] = useState('');
  const [previewAttachmentId, setPreviewAttachmentId] = useState<string | null>(
    null
  );

  useEffect(() => {
    setActiveSection(defaultSection);
  }, [defaultSection]);

  const setField = <K extends keyof HandoverFormFillValues>(
    key: K,
    val: HandoverFormFillValues[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  const [newChecklistLabel, setNewChecklistLabel] = useState('');

  const toggleChecklist = (
    key: Exclude<keyof VehicleHandoverChecklist, 'customItems'>
  ) => {
    onChange({
      ...value,
      checklist: {
        ...value.checklist,
        [key]: !value.checklist[key],
      },
    });
  };

  const customChecklistItems = value.checklist.customItems || [];

  const handleAddChecklistRow = () => {
    const trimmed = newChecklistLabel.trim();
    if (!trimmed || disabled || customChecklistItems.length >= 30) return;
    const nextItem: VehicleHandoverCustomChecklistItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label: trimmed.slice(0, 120),
      checked: true,
    };
    onChange({
      ...value,
      checklist: {
        ...value.checklist,
        customItems: [...customChecklistItems, nextItem],
      },
    });
    setNewChecklistLabel('');
  };

  const handleToggleCustomChecklist = (id: string) => {
    if (disabled) return;
    onChange({
      ...value,
      checklist: {
        ...value.checklist,
        customItems: customChecklistItems.map((item) =>
          item.id === id ? { ...item, checked: !item.checked } : item
        ),
      },
    });
  };

  const handleRemoveCustomChecklist = (id: string) => {
    if (disabled) return;
    onChange({
      ...value,
      checklist: {
        ...value.checklist,
        customItems: customChecklistItems.filter((item) => item.id !== id),
      },
    });
  };

  const handleAttachmentUpload = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (value.attachments.length + files.length > 6) {
      setUploadError('Maximum 6 handover attachments allowed per vehicle receipt.');
      e.target.value = '';
      return;
    }

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const validType =
        ALLOWED_ATTACHMENT_MIMES.has(file.type) ||
        lower.endsWith('.pdf') ||
        lower.endsWith('.png') ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.webp');
      if (!validType) {
        setUploadError(
          `Unsupported file "${file.name}". Upload PDF, PNG, JPG, or WEBP files.`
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
                id: `HO-ATT-${Date.now()}-${idx + 1}`,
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
        setUploadError('Could not read the selected attachment file(s).');
      } else {
        onChange({
          ...value,
          attachments: [...value.attachments, ...valid].slice(0, 6),
        });
      }
      e.target.value = '';
    });
  };

  const showPart1 = activeSection === 'all' || activeSection === 'part1';
  const showPart2 = activeSection === 'all' || activeSection === 'part2';

  return (
    <div className="space-y-4">
      {/* Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
          Handover Form Section
        </span>
        <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5">
          {(
            [
              { id: 'all', label: 'Both Sections' },
              { id: 'part1', label: 'Part I · Vehicle & Delivery' },
              {
                id: 'part2',
                label: `Part II · Checklist & Attachments (${value.attachments.length})`,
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

      {/* Part I */}
      {showPart1 && (
        <fieldset
          disabled={disabled}
          className="rounded-xl border border-emerald-200/80 bg-white p-4 shadow-2xs space-y-4 disabled:opacity-80"
        >
          <div className="border-b border-slate-200 pb-2">
            <h4 className="text-xs font-bold text-slate-900">
              {DEFAULT_HANDOVER_SECTION_1_TITLE}
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Record claim &amp; vehicle identifiers, storage yard, odometer mileage, keys count, and towing driver delivery details.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Claim File No. (የካሣ ማህደር ቁጥር) *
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
                Plate Number (የሠሌዳ ቁጥር) *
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
                Insured Owner Name (የባለንብረቱ ስም) *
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
                Vehicle Make / Type (የተሽከርካሪው ዓይነት)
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
                  Vehicle Received Date (የተረከበበት ቀን) *
                </label>
                <select
                  aria-label="Handover Received Date Format"
                  value={value.receivedDateFormat}
                  onChange={(e) =>
                    setField(
                      'receivedDateFormat',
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
                id="handover-received-date"
                compact
                disabled={disabled}
                value={extractIsoDatePart(value.receivedDate)}
                onChange={(iso) => setField('receivedDate', iso)}
                ariaLabelPrefix="Handover Received Date"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Storage Yard / Location (ማቆያ ግቢ) *
              </label>
              <input
                type="text"
                value={value.storageLocation}
                onChange={(e) => setField('storageLocation', e.target.value)}
                placeholder="e.g. Central Recovery Yard"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Odometer Mileage (ኪሎሜትር) *
              </label>
              <input
                type="text"
                value={value.mileage}
                onChange={(e) => setField('mileage', e.target.value)}
                placeholder="e.g. 48,120 km"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Ignition Keys Count (የቁልፍ ብዛት) *
              </label>
              <input
                type="text"
                value={value.keysCount}
                onChange={(e) => setField('keysCount', e.target.value)}
                placeholder="e.g. 1 Ignition Key + Remote"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Fuel Gauge Level (የነዳጅ መጠን)
              </label>
              <input
                type="text"
                value={value.fuelLevel}
                onChange={(e) => setField('fuelLevel', e.target.value)}
                placeholder="e.g. 1/4 Tank"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Towing Provider / Crane (ጎታች መኪና)
              </label>
              <input
                type="text"
                value={value.towingProvider}
                onChange={(e) => setField('towingProvider', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Delivered By (Driver / Rep Name)
              </label>
              <input
                type="text"
                value={value.deliveredByName}
                onChange={(e) => setField('deliveredByName', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Deliverer Phone (የአስረካቢ ስልክ)
              </label>
              <input
                type="text"
                value={value.deliveredByPhone}
                onChange={(e) => setField('deliveredByPhone', e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Handover Officer Name (የተረካቢ ስም)
              </label>
              <input
                type="text"
                value={value.officerName}
                onChange={(e) => setField('officerName', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </fieldset>
      )}

      {/* Part II: Checklist & Attachments */}
      {showPart2 && (
        <fieldset
          disabled={disabled}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4 disabled:opacity-80"
        >
          <div className="border-b border-slate-200 pb-2">
            <h4 className="text-xs font-bold text-slate-900">
              {DEFAULT_HANDOVER_SECTION_2_TITLE}
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Verify vehicle accessories and attach signed handover receipt sheets, odometer photos, or condition evidence.
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-700 mb-2">
              Vehicle Custody Checklist (ተሽከርካሪ ላይ የተገኙ ንብረቶች)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {HANDOVER_CHECKLIST_ITEMS.map((item) => {
                const checked = Boolean(value.checklist[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-2 text-[11px] transition-colors ${
                      checked
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950 font-semibold'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleChecklist(item.key)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="min-w-0 truncate">
                      {item.amharic} · {item.english}
                    </span>
                  </label>
                );
              })}
              {customChecklistItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-[11px] transition-colors ${
                    item.checked
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950 font-semibold'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(item.checked)}
                      disabled={disabled}
                      onChange={() => handleToggleCustomChecklist(item.id)}
                      className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="min-w-0 truncate" title={item.label}>
                      {item.label}
                    </span>
                  </label>
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomChecklist(item.id)}
                      title={`Remove ${item.label}`}
                      className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {!disabled && (
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={newChecklistLabel}
                  onChange={(e) => setNewChecklistLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistRow();
                    }
                  }}
                  maxLength={120}
                  placeholder="Add new checklist item (e.g. የእሳት ማጥፊያ · Fire Extinguisher)"
                  className="w-full flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[11px] text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistRow}
                  disabled={
                    !newChecklistLabel.trim() ||
                    customChecklistItems.length >= 30
                  }
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Exterior &amp; Damage Condition Summary
              </label>
              <input
                type="text"
                value={value.exteriorCondition}
                onChange={(e) => setField('exteriorCondition', e.target.value)}
                placeholder="e.g. Front bumper & hood damaged, all 4 wheels intact"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Additional Remarks (ማሳሰቢያ)
              </label>
              <input
                type="text"
                value={value.notes}
                onChange={(e) => setField('notes', e.target.value)}
                placeholder="Yard slot, security seal, or special note"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Attachments */}
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Paperclip className="h-3.5 w-3.5 text-emerald-800" />
                  Handover Receipt &amp; Vehicle Photos Attachments (
                  {value.attachments.length}/6)
                </p>
                <p className="text-[11px] text-slate-600">
                  Attach signed physical handover receipt PDF or vehicle/odometer photos (PNG, JPG, WEBP, PDF — max 5 MB each).
                </p>
              </div>
              {!disabled && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-800 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 whitespace-nowrap shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  Attach Files
                  <input
                    type="file"
                    multiple
                    accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                    onChange={handleAttachmentUpload}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {uploadError && (
              <p className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">
                {uploadError}
              </p>
            )}

            {value.attachments.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No files attached yet. Attach signed receipt documents or custody photos before clicking Vehicle Received.
              </p>
            ) : (
              <div className="space-y-2">
                {value.attachments.map((att, idx) => {
                  const attKey = att.id || `${att.name}-${idx}`;
                  const isPreviewing = previewAttachmentId === attKey;
                  return (
                    <div
                      key={attKey}
                      className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">
                            {att.name}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500">
                            {att.mimeType} ·{' '}
                            {Math.max(1, Math.round(att.size / 1024))} KB
                            {att.uploadedByName
                              ? ` · Uploaded by ${att.uploadedByName}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewAttachmentId(
                                isPreviewing ? null : attKey
                              )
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
                                onChange({
                                  ...value,
                                  attachments: value.attachments.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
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
                })}
              </div>
            )}
          </div>
        </fieldset>
      )}
    </div>
  );
}

export function HandoverFormPrintModal({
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
  data: HandoverFormSheetData;
  initialViewMode?: 'form' | 'pdf';
  initialEditing?: boolean;
  initialSection?: HandoverFormSectionTab;
  canEditFill?: boolean;
  onSaveFill?: (values: HandoverFormFillValues) => Promise<void> | void;
  onClose: () => void;
}) {
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [editingFill, setEditingFill] = useState(
    Boolean(initialEditing && canEditFill)
  );
  const [savingFill, setSavingFill] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState('');

  const buildDraftFromData = (src: HandoverFormSheetData): HandoverFormFillValues => ({
    organizationAmharicName: src.organizationAmharicName,
    districtAmharicName: src.districtAmharicName,
    claimFileNo: src.claimFileNo,
    plateNumber: src.plateNumber,
    insuredName: src.insuredName,
    vehicleType: src.vehicleType,
    receivedDate: src.receivedDate,
    receivedDateFormat: src.receivedDateFormat,
    storageLocation: src.storageLocation,
    mileage: src.mileage,
    keysCount: src.keysCount,
    fuelLevel: src.fuelLevel,
    towingProvider: src.towingProvider,
    deliveredByName: src.deliveredByName,
    deliveredByPhone: src.deliveredByPhone,
    officerName: src.officerName,
    exteriorCondition: src.exteriorCondition,
    notes: src.notes,
    checklist: {
      ...src.checklist,
      customItems: (src.checklist.customItems || []).map((item) => ({ ...item })),
    },
    attachments: [...src.attachments],
  });

  const [fillDraft, setFillDraft] = useState<HandoverFormFillValues>(() =>
    buildDraftFromData(data)
  );

  useEffect(() => {
    if (!open) return;
    setViewMode(initialViewMode);
    setEditingFill(Boolean(initialEditing && canEditFill));
    setFillDraft(buildDraftFromData(data));
  }, [open, data, initialViewMode, initialEditing, canEditFill]);

  const effectiveData: HandoverFormSheetData = useMemo(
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
    createMarkupPdfBlobUrl(buildHandoverHtmlMarkup(effectiveData))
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
  }, [open, viewMode, effectiveData]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const canSave =
    Boolean(fillDraft.storageLocation.trim()) &&
    Boolean(fillDraft.mileage.trim()) &&
    Boolean(fillDraft.keysCount.trim());

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Vehicle Handover Receipt Form"
    >
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-950 px-4 py-3 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <CheckSquare className="h-4 w-4 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">
              {effectiveData.titleAmharic} · {effectiveData.plateNumber || effectiveData.claimFileNo}
            </h3>
            <p className="text-[11px] text-slate-300">
              Vehicle Handover Receipt &amp; Attachments · {effectiveData.attachments.length} attachment(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              {editingFill ? 'Full Sheet View' : 'Edit & Attach Files'}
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
                await downloadHandoverFormPdf(effectiveData);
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
                <HandoverFormFormFields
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
                      disabled={!canSave || savingFill}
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
                      {savingFill ? 'Saving...' : 'Save Vehicle Received & Handover'}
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
                    title="Vehicle Handover Form PDF"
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
                  <HandoverFormDocumentSheet data={effectiveData} />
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
                  title="Vehicle Handover Form PDF"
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
                  <HandoverFormDocumentSheet data={effectiveData} />
                </div>
                {effectiveData.attachments.length > 0 && (
                  <div className="no-print rounded-lg border border-slate-300 bg-white p-4 shadow-sm space-y-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Paperclip className="h-3.5 w-3.5 text-emerald-800" />
                      Attached Handover Files ({effectiveData.attachments.length})
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {effectiveData.attachments.map((att, idx) => (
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
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
