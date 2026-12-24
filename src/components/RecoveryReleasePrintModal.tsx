import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, FileText, Pencil, Printer, Save, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  PortalUserPublic,
  SiteBrandingSettings,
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
import { resolveMatchedRoleLabel } from '../utils/roleHelpers';
import { DualCalendarDateInput } from './DualCalendarDateInput';

export const DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC = 'ከሪከቨሪ ማዕከል ተሽከርካሪ መልቀቂያ ቅጽ';
export const DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH = 'RECOVERY CENTER VEHICLE RELEASE REQUEST';
export const DEFAULT_RECOVERY_RELEASE_BODY_1 =
  'የሠሌዳ ቁጥር {{plateNumber}} ንብረትነቱ የ {{insuredName}} የሆነ የተጎዳ ተሽከርካሪ በ{{districtName}} በካሣ ማ/ቁጥር {{claimNumber}} በሪከቨሪ ማዕከል ({{recoveryLocation}}) ተቀምጦ የቆየ መሆኑ ይታወቃል፡፡';
export const DEFAULT_RECOVERY_RELEASE_BODY_2 =
  'በተካሄደው የጨረታ ግምገማ መሠረት ተሽከርካሪው ሊጠገን የሚችል (Repairable) መሆኑ ስለተረጋገጠ ተሽከርካሪውን ለአሸናፊው ጋራዥ {{garageName}} ለጥገና እንዲለቀቅ እናስታውቃለን፡፡';
export const DEFAULT_RECOVERY_RELEASE_CLOSING = 'ከሠላምታ ጋር';
export const DEFAULT_RECOVERY_RELEASE_CITY = 'አዲስ አበባ';
export const DEFAULT_RECOVERY_RELEASE_LOCATION = 'ቃሊቲ ሪከቨሪ ማዕከል';

export interface RecoveryReleaseSheetData {
  organizationAmharicName: string;
  organizationEnglishName: string;
  organizationShortName: string;
  districtAmharicName: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  showLogos: boolean;
  showSignatureLine: boolean;
  titleAmharic: string;
  titleEnglish: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat: CalendarDateFormat;
  recoveryLocation: string;
  garageName: string;
  cityLocation: string;
  plateNumber: string;
  insuredName: string;
  vehicleType?: string;
  bodyParagraph1: string;
  bodyParagraph2: string;
  closingText: string;
  notes?: string;
  preparedByName: string;
  preparedByRole: string;
  preparedByTitleAmharic?: string;
  branchName: string;
  claimRef: string;
}

export interface RecoveryReleaseFillValues {
  organizationAmharicName: string;
  districtAmharicName: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat: CalendarDateFormat;
  recoveryLocation: string;
  garageName: string;
  cityLocation: string;
  plateNumber: string;
  insuredName: string;
  vehicleType: string;
  notes: string;
}

const RECOVERY_RELEASE_ROLES = [
  'Claim Adjuster',
  'Claim Manager',
  'Recovery Director',
  'Handover Officer',
  'Director',
  'Vice Director',
];

function isSafeImageSource(url?: string): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export function resolveRecoveryReleaseLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const specific = branding?.recoveryReleaseLogoDataUrl?.trim();
  if (isSafeImageSource(specific)) return specific;
  const releaseLogo = branding?.releaseRequestLogoDataUrl?.trim();
  if (isSafeImageSource(releaseLogo)) return releaseLogo;
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) return siteLogo;
  return undefined;
}

export function resolveRecoveryReleaseRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const rightLogo = branding?.recoveryReleaseRightLogoDataUrl?.trim();
  if (isSafeImageSource(rightLogo)) return rightLogo;
  return undefined;
}

export function formatRecoveryReleaseDateDisplay(
  dateString?: string,
  format: CalendarDateFormat = 'ec'
): string {
  const raw = String(dateString || '').trim();
  if (!raw) return '—';
  if (format === 'ec') {
    return formatNumericEcDate(raw, { amharicSuffix: true, fallback: raw });
  }
  return formatDateByPreference(raw, format, {
    compact: true,
    amharicEc: true,
    fallback: raw,
  });
}

export function buildRecoveryReleaseSheetData(
  claim: ExtendedClaimRecord,
  user: PortalUserPublic,
  garages: PortalUserPublic[] = [],
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  overrides?: Partial<RecoveryReleaseSheetData>
): RecoveryReleaseSheetData {
  const saved = claim.recoveryReleaseRequest;
  const branch = branches.find((b) => b.id === claim.form.branchId);
  const wo = claim.workOrder;
  const matchedBid = claim.tenderAnalysis?.recommendedGarageId
    ? claim.bids.find((b) => b.garageId === claim.tenderAnalysis?.recommendedGarageId)
    : undefined;
  const matchedGarage = wo
    ? garages.find((g) => g.garageId === wo.garageId)
    : matchedBid
    ? garages.find((g) => g.garageId === matchedBid.garageId)
    : undefined;
  const userRole = resolveMatchedRoleLabel(
    user.roles,
    RECOVERY_RELEASE_ROLES,
    'Claim Adjuster'
  );

  const companyName = branding?.organizationName || 'MCS';
  const companyShort = branding?.organizationShortName || companyName || 'MCS';
  const headerAmharic =
    overrides?.organizationAmharicName !== undefined
      ? overrides.organizationAmharicName
      : saved?.organizationAmharicName !== undefined
      ? saved.organizationAmharicName
      : branding?.recoveryReleaseHeaderAmharic?.trim() ||
        branding?.organizationNameAmharic?.trim() ||
        branding?.releaseRequestHeaderAmharic?.trim() ||
        'የኢትዮጵያ መድን ድርጅት';

  const districtAmharic =
    overrides?.districtAmharicName !== undefined
      ? overrides.districtAmharicName
      : saved?.districtAmharicName !== undefined
      ? saved.districtAmharicName
      : branding?.recoveryReleaseDistrictAmharic?.trim() ||
        branch?.amharicName?.trim() ||
        claim.branchName ||
        '';

  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    overrides?.headerLogoLayout ||
    (branding?.recoveryReleaseLogoLayout === 'banner'
      ? 'banner'
      : branding?.recoveryReleaseLogoLayout === 'centered'
      ? 'centered'
      : 'standard');

  return {
    organizationAmharicName: headerAmharic,
    organizationEnglishName: overrides?.organizationEnglishName || companyName,
    organizationShortName: overrides?.organizationShortName || companyShort,
    districtAmharicName: districtAmharic,
    headerLogoLayout,
    safeLogoUrl:
      overrides?.safeLogoUrl !== undefined
        ? overrides.safeLogoUrl
        : resolveRecoveryReleaseLeftLogoUrl(branding),
    safeRightLogoUrl:
      overrides?.safeRightLogoUrl !== undefined
        ? overrides.safeRightLogoUrl
        : resolveRecoveryReleaseRightLogoUrl(branding),
    showLogos:
      overrides?.showLogos !== undefined
        ? overrides.showLogos
        : branding?.recoveryReleaseShowLogos !== false,
    showSignatureLine:
      overrides?.showSignatureLine !== undefined
        ? overrides.showSignatureLine
        : branding?.recoveryReleaseShowSignatureLine !== false,
    titleAmharic:
      overrides?.titleAmharic !== undefined
        ? overrides.titleAmharic
        : branding?.recoveryReleaseTitleAmharic?.trim() ||
          DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC,
    titleEnglish:
      overrides?.titleEnglish !== undefined
        ? overrides.titleEnglish
        : branding?.recoveryReleaseTitleEnglish?.trim() ||
          DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH,
    claimFileNo:
      overrides?.claimFileNo ||
      saved?.claimFileNo ||
      claim.claimNumber ||
      claim.referenceNumber,
    requestDate:
      overrides?.requestDate ||
      saved?.requestDate ||
      new Date().toISOString().slice(0, 10),
    requestDateFormat: normalizeCalendarDateFormat(
      overrides?.requestDateFormat ??
        saved?.requestDateFormat ??
        branding?.recoveryReleaseDateFormat,
      'ec'
    ),
    recoveryLocation:
      overrides?.recoveryLocation ||
      saved?.recoveryLocation ||
      claim.handoverDetails?.storageLocation ||
      branding?.recoveryReleaseDefaultLocation?.trim() ||
      DEFAULT_RECOVERY_RELEASE_LOCATION,
    garageName:
      overrides?.garageName ||
      saved?.garageName ||
      matchedGarage?.garageName ||
      wo?.garageName ||
      matchedBid?.garageName ||
      '',
    cityLocation:
      overrides?.cityLocation ||
      saved?.cityLocation ||
      branding?.recoveryReleaseDefaultCity?.trim() ||
      DEFAULT_RECOVERY_RELEASE_CITY,
    plateNumber:
      overrides?.plateNumber ||
      saved?.plateNumber ||
      claim.form.plateNumber ||
      '',
    insuredName:
      overrides?.insuredName ||
      saved?.insuredName ||
      resolveInsuredNames(claim.form).amharicFirst ||
      claim.form.insuredName ||
      '',
    vehicleType:
      overrides?.vehicleType ||
      saved?.vehicleType ||
      claim.form.vehicleMake ||
      '',
    bodyParagraph1:
      overrides?.bodyParagraph1 !== undefined
        ? overrides.bodyParagraph1
        : branding?.recoveryReleaseBodyParagraph1?.trim() ||
          DEFAULT_RECOVERY_RELEASE_BODY_1,
    bodyParagraph2:
      overrides?.bodyParagraph2 !== undefined
        ? overrides.bodyParagraph2
        : branding?.recoveryReleaseBodyParagraph2?.trim() ||
          DEFAULT_RECOVERY_RELEASE_BODY_2,
    closingText:
      overrides?.closingText !== undefined
        ? overrides.closingText
        : branding?.recoveryReleaseClosingText?.trim() ||
          DEFAULT_RECOVERY_RELEASE_CLOSING,
    notes:
      overrides?.notes !== undefined ? overrides.notes : saved?.notes || '',
    preparedByName:
      overrides?.preparedByName || saved?.preparedByName || user.fullName,
    preparedByRole:
      overrides?.preparedByRole || saved?.preparedByRole || userRole,
    preparedByTitleAmharic:
      overrides?.preparedByTitleAmharic !== undefined
        ? overrides.preparedByTitleAmharic
        : saved?.preparedByTitleAmharic || user.titleAmharic || '',
    branchName: overrides?.branchName || branch?.name || claim.branchName,
    claimRef: overrides?.claimRef || claim.referenceNumber,
  };
}

const RECOVERY_TOKEN_RE =
  /(\{\{plateNumber\}\}|\{\{insuredName\}\}|\{\{districtName\}\}|\{\{claimNumber\}\}|\{\{garageName\}\}|\{\{recoveryLocation\}\})/g;

interface RecoveryTokens {
  plateNumber: string;
  insuredName: string;
  districtName: string;
  claimNumber: string;
  garageName: string;
  recoveryLocation: string;
}

function renderRecoveryParagraphHtml(
  template: string,
  tokens: RecoveryTokens
): string {
  return template
    .split(RECOVERY_TOKEN_RE)
    .map((part) => {
      if (part === '{{plateNumber}}') {
        return `<span style="font-weight:700;text-decoration:underline;text-underline-offset:3px;padding:0 3px;">${escapePdfHtml(
          tokens.plateNumber || '—'
        )}</span>`;
      }
      if (part === '{{insuredName}}') {
        return `<span style="font-weight:700;padding:0 2px;">${escapePdfHtml(
          tokens.insuredName || '—'
        )}</span>`;
      }
      if (part === '{{districtName}}') {
        return escapePdfHtml(tokens.districtName || '');
      }
      if (part === '{{claimNumber}}') {
        return `<span style="font-weight:700;text-decoration:underline;text-underline-offset:3px;padding:0 3px;font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(
          tokens.claimNumber || '—'
        )}</span>`;
      }
      if (part === '{{garageName}}') {
        return `<span style="font-weight:700;text-decoration:underline;text-underline-offset:3px;padding:0 3px;">${escapePdfHtml(
          tokens.garageName || '—'
        )}</span>`;
      }
      if (part === '{{recoveryLocation}}') {
        return `<span style="font-weight:700;padding:0 2px;">${escapePdfHtml(
          tokens.recoveryLocation || '—'
        )}</span>`;
      }
      return escapePdfHtml(part);
    })
    .join('');
}

export function renderRecoveryParagraphJsx(
  template: string,
  tokens: RecoveryTokens
) {
  return template.split(RECOVERY_TOKEN_RE).map((part, idx) => {
    if (part === '{{plateNumber}}') {
      return (
        <span
          key={`plate-${idx}`}
          className="px-1 font-bold underline underline-offset-4"
        >
          {tokens.plateNumber || '—'}
        </span>
      );
    }
    if (part === '{{insuredName}}') {
      return (
        <span key={`insured-${idx}`} className="px-0.5 font-bold">
          {tokens.insuredName || '—'}
        </span>
      );
    }
    if (part === '{{districtName}}') {
      return tokens.districtName || '';
    }
    if (part === '{{claimNumber}}') {
      return (
        <span
          key={`claim-${idx}`}
          className="px-1 font-mono font-bold underline underline-offset-4"
        >
          {tokens.claimNumber || '—'}
        </span>
      );
    }
    if (part === '{{garageName}}') {
      return (
        <span
          key={`garage-${idx}`}
          className="px-1 font-bold underline underline-offset-4"
        >
          {tokens.garageName || '—'}
        </span>
      );
    }
    if (part === '{{recoveryLocation}}') {
      return (
        <span key={`loc-${idx}`} className="px-0.5 font-bold">
          {tokens.recoveryLocation || '—'}
        </span>
      );
    }
    return part;
  });
}

function buildSealSvgMarkup(shortName = 'MCS', fullName = 'MCS'): string {
  const safeShort = escapePdfHtml((shortName || 'MCS').slice(0, 10));
  const safeFull = escapePdfHtml((fullName || 'MCS').toUpperCase().slice(0, 28));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="80" height="80" style="display:block;opacity:0.92;">
    <circle cx="60" cy="60" r="56" fill="none" stroke="#0f172a" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="43" fill="none" stroke="#0f172a" stroke-width="1.4"/>
    <text x="60" y="63" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a" font-family="serif">${safeShort}</text>
    <text x="60" y="21" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="sans-serif">${safeFull}</text>
    <text x="60" y="106" text-anchor="middle" font-size="6.4" font-weight="700" fill="#0f172a" font-family="serif">RECOVERY RELEASE</text>
  </svg>`;
}

export function buildRecoveryReleasePdfHtml(
  data: RecoveryReleaseSheetData
): string {
  const esc = escapePdfHtml;
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    'የኢትዮጵያ መድን ድርጅት';
  const districtDisplay = data.districtAmharicName?.trim() || data.branchName;
  const formattedDate = formatRecoveryReleaseDateDisplay(
    data.requestDate,
    data.requestDateFormat
  );

  const leftLogoHtml = data.showLogos
    ? data.safeLogoUrl
      ? `<img src="${esc(data.safeLogoUrl)}" alt="Organization Logo" style="width:80px;height:80px;object-fit:contain;display:block;" />`
      : buildSealSvgMarkup(data.organizationShortName, data.organizationEnglishName)
    : '';

  const rightLogoHtml =
    data.showLogos && data.safeRightLogoUrl
      ? `<img src="${esc(data.safeRightLogoUrl)}" alt="Secondary Emblem" style="width:90px;height:76px;object-fit:contain;display:block;" />`
      : '';

  const headerHtml =
    data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos
      ? `<div style="text-align:center;padding-bottom:8px;">
          <img src="${esc(data.safeLogoUrl)}" alt="Header Banner" style="width:100%;max-height:110px;object-fit:contain;display:block;margin:0 auto;" />
          ${
            districtDisplay
              ? `<div style="margin-top:8px;font-size:15px;font-weight:700;color:#0f172a;">${esc(
                  districtDisplay
                )}</div>`
              : ''
          }
        </div>`
      : data.headerLogoLayout === 'centered'
      ? `<div style="text-align:center;">
          ${
            data.showLogos
              ? `<div style="display:flex;justify-content:center;align-items:center;gap:16px;margin-bottom:8px;">
                  ${leftLogoHtml ? `<div>${leftLogoHtml}</div>` : ''}
                  ${rightLogoHtml ? `<div>${rightLogoHtml}</div>` : ''}
                </div>`
              : ''
          }
          <div style="font-size:18px;font-weight:700;color:#0f172a;">${esc(orgAmharic)}</div>
          ${
            districtDisplay
              ? `<div style="margin-top:6px;font-size:15px;font-weight:700;color:#0f172a;">${esc(
                  districtDisplay
                )}</div>`
              : ''
          }
        </div>`
      : `<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
          <div style="width:100px;flex-shrink:0;">${leftLogoHtml}</div>
          <div style="flex:1;text-align:center;padding-top:12px;">
            <div style="font-size:18px;font-weight:700;color:#0f172a;">${esc(orgAmharic)}</div>
            ${
              districtDisplay
                ? `<div style="margin-top:8px;font-size:15px;font-weight:700;color:#0f172a;">${esc(
                    districtDisplay
                  )}</div>`
                : ''
            }
          </div>
          <div style="width:100px;flex-shrink:0;display:flex;justify-content:flex-end;">${rightLogoHtml}</div>
        </div>`;

  const tokens: RecoveryTokens = {
    plateNumber: data.plateNumber,
    insuredName: data.insuredName,
    districtName: districtDisplay,
    claimNumber: data.claimFileNo,
    garageName: data.garageName,
    recoveryLocation: data.recoveryLocation,
  };

  const renderedBody1 = renderRecoveryParagraphHtml(
    data.bodyParagraph1 || DEFAULT_RECOVERY_RELEASE_BODY_1,
    tokens
  );
  const renderedBody2 = renderRecoveryParagraphHtml(
    data.bodyParagraph2 || DEFAULT_RECOVERY_RELEASE_BODY_2,
    tokens
  );

  const notesHtml = data.notes?.trim()
    ? `<div style="margin-top:20px;padding:8px 12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;line-height:1.55;color:#1e293b;">
        <strong>ማሳሰቢያ / Note:</strong> ${esc(data.notes.trim())}
      </div>`
    : '';

  const signatureHtml = data.showSignatureLine
    ? `<div style="margin-top:48px;display:flex;justify-content:space-between;gap:24px;">
        <div style="min-width:210px;border-top:1px solid #334155;padding-top:6px;font-size:12px;color:#0f172a;">
          <div style="font-weight:700;">Recovery Center Officer / Yard Custodian</div>
          <div style="font-size:11px;color:#475569;margin-top:2px;">${esc(
            data.recoveryLocation
          )}</div>
        </div>
        <div style="min-width:220px;border-top:1px solid #334155;padding-top:6px;font-size:12px;color:#0f172a;">
          <div style="font-weight:700;">${esc(data.preparedByName)}</div>
          ${
            data.preparedByTitleAmharic?.trim()
              ? `<div style="font-size:11px;color:#334155;margin-top:2px;">${esc(
                  data.preparedByTitleAmharic.trim()
                )}</div>`
              : ''
          }
          <div style="font-size:11px;color:#475569;margin-top:2px;">${esc(
            data.preparedByRole
          )} · ${esc(data.branchName)}</div>
        </div>
      </div>`
    : '';

  return `
    <div style="position:relative;color:#0f172a;background:#ffffff;padding:18px 22px 28px;min-height:920px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;">
      ${headerHtml}

      <div style="margin-top:34px;text-align:center;border-top:2px solid #0f172a;border-bottom:2px solid #0f172a;padding:10px 0;">
        <div style="font-size:16.5px;font-weight:700;color:#0f172a;">
          ${esc(data.titleAmharic || DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC)}
        </div>
        <div style="margin-top:4px;font-size:12px;font-weight:700;letter-spacing:0.06em;color:#334155;">
          ${esc(data.titleEnglish || DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH)}
        </div>
      </div>

      <div style="margin-top:22px;display:flex;justify-content:space-between;font-size:13.5px;font-weight:700;color:#0f172a;">
        <div>ቀን፡ <span style="font-family:'IBM Plex Mono','Noto Sans Ethiopic',monospace;">${esc(
          formattedDate
        )}</span></div>
        <div>የካሣ ማ.ቁጥር:- <span style="border-bottom:1.5px solid #0f172a;padding:0 3px 2px;font-family:'IBM Plex Mono',monospace;">${esc(
          data.claimFileNo
        )}</span></div>
      </div>

      <div style="margin-top:24px;font-size:14.5px;font-weight:700;line-height:1.9;color:#0f172a;">
        <div>ለ ${esc(data.recoveryLocation || DEFAULT_RECOVERY_RELEASE_LOCATION)}</div>
        <div>${esc(data.cityLocation || DEFAULT_RECOVERY_RELEASE_CITY)}</div>
      </div>

      <div style="margin-top:18px;border:1px solid #cbd5e1;padding:10px 14px;background:#f8fafc;font-size:12.5px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div><strong>Plate No:</strong> ${esc(data.plateNumber || '—')}</div>
        <div><strong>Insured:</strong> ${esc(data.insuredName || '—')}</div>
        <div><strong>Receiving Garage:</strong> ${esc(data.garageName || '—')}</div>
        <div><strong>Vehicle Type:</strong> ${esc(data.vehicleType || '—')}</div>
      </div>

      <div style="margin-top:26px;font-size:14.5px;line-height:2.05;color:#0f172a;">
        <p style="margin:0 0 18px 0;">${renderedBody1}</p>
        <p style="margin:0;">${renderedBody2}</p>
      </div>

      <div style="margin-top:22px;font-size:14.5px;font-weight:500;color:#0f172a;">
        ${esc(data.closingText || DEFAULT_RECOVERY_RELEASE_CLOSING)}
      </div>

      ${notesHtml}
      ${signatureHtml}
    </div>
  `;
}

export async function downloadRecoveryReleasePdf(
  data: RecoveryReleaseSheetData
): Promise<void> {
  const html = buildRecoveryReleasePdfHtml(data);
  const fileSlug = (data.claimFileNo || data.claimRef || 'Recovery_Release').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug =
    (data.organizationShortName || data.organizationEnglishName || 'MCS')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(html, `${orgSlug}_Recovery_Release_${fileSlug}.pdf`);
}

export function RecoveryReleaseHeaderBlock({
  data,
  compact = false,
}: {
  data: RecoveryReleaseSheetData;
  compact?: boolean;
}) {
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    'የኢትዮጵያ መድን ድርጅት';
  const districtDisplay = data.districtAmharicName?.trim() || data.branchName;
  const logoSizeClass = compact ? 'h-11 w-11' : 'h-20 w-20';
  const rightLogoClass = compact ? 'h-10 w-14' : 'h-16 w-24';

  if (data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos) {
    return (
      <header className="pb-2 text-center">
        <img
          src={data.safeLogoUrl}
          alt="Organization Header Banner"
          className={`mx-auto w-full object-contain ${compact ? 'max-h-14' : 'max-h-28'}`}
        />
        {districtDisplay && (
          <p className={`mt-2 font-bold text-slate-900 ${compact ? 'text-xs' : 'text-base'}`}>
            {districtDisplay}
          </p>
        )}
      </header>
    );
  }

  if (data.headerLogoLayout === 'centered') {
    return (
      <header className="text-center">
        {data.showLogos && (
          <div className="mb-2 flex items-center justify-center gap-4">
            {data.safeLogoUrl ? (
              <img
                src={data.safeLogoUrl}
                alt="Organization Logo"
                className={`${logoSizeClass} object-contain`}
              />
            ) : (
              <div
                className={`flex items-center justify-center rounded-full border-2 border-slate-800 font-serif font-bold text-slate-900 ${
                  compact ? 'h-10 w-10 text-[9px]' : 'h-16 w-16 text-xs'
                }`}
              >
                {(data.organizationShortName || 'MCS').slice(0, 6)}
              </div>
            )}
            {data.safeRightLogoUrl && (
              <img
                src={data.safeRightLogoUrl}
                alt="Secondary Emblem"
                className={`${rightLogoClass} object-contain`}
              />
            )}
          </div>
        )}
        <h1 className={`font-bold text-slate-900 ${compact ? 'text-sm' : 'text-lg sm:text-xl'}`}>
          {orgAmharic}
        </h1>
        {districtDisplay && (
          <p className={`mt-1.5 font-bold text-slate-900 ${compact ? 'text-xs' : 'text-base'}`}>
            {districtDisplay}
          </p>
        )}
      </header>
    );
  }

  return (
    <header className="flex items-start justify-between gap-3">
      <div className={`flex shrink-0 items-start justify-start ${compact ? 'w-14' : 'w-24'}`}>
        {data.showLogos &&
          (data.safeLogoUrl ? (
            <img
              src={data.safeLogoUrl}
              alt="Organization Logo"
              className={`${logoSizeClass} object-contain`}
            />
          ) : (
            <div
              className={`flex items-center justify-center rounded-full border-2 border-slate-800 font-serif font-bold text-slate-900 ${
                compact ? 'h-10 w-10 text-[9px]' : 'h-18 w-18 text-xs'
              }`}
            >
              {(data.organizationShortName || 'MCS').slice(0, 6)}
            </div>
          ))}
      </div>
      <div className="min-w-0 flex-1 pt-2 text-center">
        <h1 className={`font-bold text-slate-900 ${compact ? 'text-sm' : 'text-lg sm:text-xl'}`}>
          {orgAmharic}
        </h1>
        {districtDisplay && (
          <p className={`mt-1.5 font-bold text-slate-900 ${compact ? 'text-xs' : 'text-base'}`}>
            {districtDisplay}
          </p>
        )}
      </div>
      <div className={`flex shrink-0 items-start justify-end ${compact ? 'w-14' : 'w-24'}`}>
        {data.showLogos && data.safeRightLogoUrl && (
          <img
            src={data.safeRightLogoUrl}
            alt="Secondary Emblem"
            className={`${rightLogoClass} object-contain`}
          />
        )}
      </div>
    </header>
  );
}

interface RecoveryReleasePrintModalProps {
  open: boolean;
  data: RecoveryReleaseSheetData;
  initialViewMode?: 'form' | 'pdf';
  canEditFill?: boolean;
  onSaveFill?: (fill: RecoveryReleaseFillValues) => Promise<boolean | void> | void;
  onClose: () => void;
}

export function RecoveryReleasePrintModal({
  open,
  data,
  initialViewMode = 'form',
  canEditFill = false,
  onSaveFill,
  onClose,
}: RecoveryReleasePrintModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [editingFill, setEditingFill] = useState(false);
  const [savingFill, setSavingFill] = useState(false);

  const [fillOrgAmharic, setFillOrgAmharic] = useState(data.organizationAmharicName || '');
  const [fillDistrictAmharic, setFillDistrictAmharic] = useState(data.districtAmharicName || '');
  const [fillClaimFileNo, setFillClaimFileNo] = useState(data.claimFileNo || '');
  const [fillRequestDate, setFillRequestDate] = useState(data.requestDate || '');
  const [fillRequestDateFormat, setFillRequestDateFormat] = useState<CalendarDateFormat>(
    normalizeCalendarDateFormat(data.requestDateFormat, 'ec')
  );
  const [fillRecoveryLocation, setFillRecoveryLocation] = useState(data.recoveryLocation || '');
  const [fillGarageName, setFillGarageName] = useState(data.garageName || '');
  const [fillCityLocation, setFillCityLocation] = useState(
    data.cityLocation || DEFAULT_RECOVERY_RELEASE_CITY
  );
  const [fillPlateNumber, setFillPlateNumber] = useState(data.plateNumber || '');
  const [fillInsuredName, setFillInsuredName] = useState(data.insuredName || '');
  const [fillVehicleType, setFillVehicleType] = useState(data.vehicleType || '');
  const [fillNotes, setFillNotes] = useState(data.notes || '');

  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    if (open) {
      setViewMode(initialViewMode);
      setEditingFill(false);
      setFillOrgAmharic(data.organizationAmharicName || '');
      setFillDistrictAmharic(data.districtAmharicName || '');
      setFillClaimFileNo(data.claimFileNo || '');
      setFillRequestDate(data.requestDate || '');
      setFillRequestDateFormat(
        normalizeCalendarDateFormat(data.requestDateFormat, 'ec')
      );
      setFillRecoveryLocation(data.recoveryLocation || '');
      setFillGarageName(data.garageName || '');
      setFillCityLocation(data.cityLocation || DEFAULT_RECOVERY_RELEASE_CITY);
      setFillPlateNumber(data.plateNumber || '');
      setFillInsuredName(data.insuredName || '');
      setFillVehicleType(data.vehicleType || '');
      setFillNotes(data.notes || '');
    }
  }, [
    open,
    initialViewMode,
    data.organizationAmharicName,
    data.districtAmharicName,
    data.claimFileNo,
    data.requestDate,
    data.requestDateFormat,
    data.recoveryLocation,
    data.garageName,
    data.cityLocation,
    data.plateNumber,
    data.insuredName,
    data.vehicleType,
    data.notes,
  ]);

  const effectiveData: RecoveryReleaseSheetData = canEditFill
    ? {
        ...data,
        organizationAmharicName: fillOrgAmharic.trim(),
        districtAmharicName: fillDistrictAmharic.trim(),
        claimFileNo: fillClaimFileNo.trim() || data.claimFileNo,
        requestDate: fillRequestDate.trim() || data.requestDate,
        requestDateFormat: fillRequestDateFormat,
        recoveryLocation: fillRecoveryLocation.trim() || data.recoveryLocation,
        garageName: fillGarageName.trim() || data.garageName,
        cityLocation: fillCityLocation.trim() || data.cityLocation,
        plateNumber: fillPlateNumber.trim() || data.plateNumber,
        insuredName: fillInsuredName.trim() || data.insuredName,
        vehicleType: fillVehicleType.trim(),
        notes: fillNotes.trim(),
      }
    : data;

  useEffect(() => {
    if (!open || viewMode !== 'pdf') {
      setPdfPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewError('');
      return;
    }

    let cancelled = false;
    let createdBlobUrl: string | null = null;
    setGeneratingPreview(true);
    setPreviewError('');

    createMarkupPdfBlobUrl(buildRecoveryReleasePdfHtml(effectiveData))
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdBlobUrl = url;
        setPdfPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewError('Could not render inline PDF preview. Use Download PDF instead.');
        }
      })
      .finally(() => {
        if (!cancelled) setGeneratingPreview(false);
      });

    return () => {
      cancelled = true;
      if (createdBlobUrl && createdBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [
    open,
    viewMode,
    effectiveData.organizationAmharicName,
    effectiveData.districtAmharicName,
    effectiveData.claimFileNo,
    effectiveData.requestDate,
    effectiveData.requestDateFormat,
    effectiveData.recoveryLocation,
    effectiveData.garageName,
    effectiveData.cityLocation,
    effectiveData.plateNumber,
    effectiveData.insuredName,
    effectiveData.vehicleType,
    effectiveData.notes,
  ]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handlePrint = () => {
    setViewMode('form');
    document.body.classList.add('printing-survey-sheet');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-survey-sheet');
      }, 400);
    }, 60);
  };

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadRecoveryReleasePdf(effectiveData);
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveFill = async () => {
    if (!onSaveFill || savingFill) return;
    setSavingFill(true);
    try {
      await onSaveFill({
        organizationAmharicName: fillOrgAmharic.trim(),
        districtAmharicName: fillDistrictAmharic.trim(),
        claimFileNo: fillClaimFileNo.trim() || data.claimFileNo,
        requestDate: fillRequestDate.trim() || data.requestDate,
        requestDateFormat: fillRequestDateFormat,
        recoveryLocation: fillRecoveryLocation.trim() || data.recoveryLocation,
        garageName: fillGarageName.trim() || data.garageName,
        cityLocation: fillCityLocation.trim() || data.cityLocation,
        plateNumber: fillPlateNumber.trim() || data.plateNumber,
        insuredName: fillInsuredName.trim() || data.insuredName,
        vehicleType: fillVehicleType.trim(),
        notes: fillNotes.trim(),
      });
      setEditingFill(false);
    } finally {
      setSavingFill(false);
    }
  };

  const districtDisplay =
    effectiveData.districtAmharicName?.trim() || effectiveData.branchName;
  const formattedDate = formatRecoveryReleaseDateDisplay(
    effectiveData.requestDate,
    effectiveData.requestDateFormat
  );
  const tokens: RecoveryTokens = {
    plateNumber: effectiveData.plateNumber,
    insuredName: effectiveData.insuredName,
    districtName: districtDisplay,
    claimNumber: effectiveData.claimFileNo,
    garageName: effectiveData.garageName,
    recoveryLocation: effectiveData.recoveryLocation,
  };

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Release from Recovery Form"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[840px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 space-y-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Release from Recovery Form ({effectiveData.titleAmharic})
              </p>
              <p className="text-[11px] text-slate-600">
                Authorizes moving a repairable non-drivable vehicle from Recovery Center to the winning repair garage.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('form')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'form'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Document View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('pdf')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'pdf'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  PDF Format
                </button>
              </div>
              {canEditFill && (
                <button
                  type="button"
                  onClick={() => setEditingFill((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    editingFill
                      ? 'border-emerald-800 bg-emerald-50 text-emerald-900'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {editingFill ? 'Hide Fill Form' : 'Edit / Save Form'}
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading ? 'Generating PDF...' : 'Download PDF'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>
          </div>

          {canEditFill && editingFill && (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  Edit Release from Recovery Form Details
                </p>
                {onSaveFill && (
                  <button
                    type="button"
                    disabled={savingFill}
                    onClick={handleSaveFill}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingFill ? 'Saving...' : 'Save Release from Recovery'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Organization (Amharic)
                  </label>
                  <input
                    type="text"
                    value={fillOrgAmharic}
                    onChange={(e) => setFillOrgAmharic(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    District / Branch (Amharic)
                  </label>
                  <input
                    type="text"
                    value={fillDistrictAmharic}
                    onChange={(e) => setFillDistrictAmharic(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Claim File No.
                  </label>
                  <input
                    type="text"
                    value={fillClaimFileNo}
                    onChange={(e) => setFillClaimFileNo(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Recovery Center Location
                  </label>
                  <input
                    type="text"
                    value={fillRecoveryLocation}
                    onChange={(e) => setFillRecoveryLocation(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Receiving Winning Garage
                  </label>
                  <input
                    type="text"
                    value={fillGarageName}
                    onChange={(e) => setFillGarageName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    City
                  </label>
                  <input
                    type="text"
                    value={fillCityLocation}
                    onChange={(e) => setFillCityLocation(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Plate Number
                  </label>
                  <input
                    type="text"
                    value={fillPlateNumber}
                    onChange={(e) => setFillPlateNumber(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Insured Name
                  </label>
                  <input
                    type="text"
                    value={fillInsuredName}
                    onChange={(e) => setFillInsuredName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Vehicle Make / Type
                  </label>
                  <input
                    type="text"
                    value={fillVehicleType}
                    onChange={(e) => setFillVehicleType(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-medium text-slate-700">
                      Letter Date
                    </label>
                    <select
                      value={fillRequestDateFormat}
                      onChange={(e) =>
                        setFillRequestDateFormat(
                          normalizeCalendarDateFormat(e.target.value, 'ec')
                        )
                      }
                      className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800"
                    >
                      <option value="ec">Ethiopian Calendar (EC)</option>
                      <option value="both">Both (GC &amp; EC)</option>
                      <option value="gc">Gregorian Only (GC)</option>
                    </select>
                  </div>
                  <div className="mt-1">
                    <DualCalendarDateInput
                      id="recovery-release-date"
                      compact
                      value={extractIsoDatePart(fillRequestDate)}
                      onChange={setFillRequestDate}
                      ariaLabelPrefix="Recovery Release Date"
                    />
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-700">
                    Additional Notes / Handover Instructions
                  </label>
                  <input
                    type="text"
                    value={fillNotes}
                    onChange={(e) => setFillNotes(e.target.value)}
                    placeholder="e.g. Towing crane handover to winning garage representative"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {viewMode === 'pdf' && (
          <div className="no-print space-y-3">
            {generatingPreview ? (
              <div className="flex h-[70vh] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600">
                Rendering A4 PDF format preview...
              </div>
            ) : previewError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                {previewError}
              </div>
            ) : pdfPreviewUrl ? (
              <iframe
                title="Release from Recovery PDF Preview"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <article
          className={`relative bg-white px-3 py-4 text-slate-900 sm:px-6 sm:py-6 ${
            viewMode === 'pdf' ? 'hidden print:block' : ''
          }`}
        >
          <RecoveryReleaseHeaderBlock data={effectiveData} />

          <div className="mt-8 border-y-2 border-slate-900 py-2.5 text-center">
            <h2 className="text-[17px] font-bold text-slate-900">
              {effectiveData.titleAmharic || DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC}
            </h2>
            <p className="mt-0.5 text-xs font-bold tracking-wider text-slate-700">
              {effectiveData.titleEnglish || DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-900">
            <div>
              <span>ቀን፡ </span>
              <span className="font-mono">{formattedDate}</span>
            </div>
            <div>
              <span>የካሣ ማ.ቁጥር:- </span>
              <span className="border-b-2 border-slate-900 px-0.5 pb-0.5 font-mono">
                {effectiveData.claimFileNo}
              </span>
            </div>
          </div>

          <div className="mt-6 space-y-1 text-[15px] font-bold text-slate-900">
            <p>
              ለ {effectiveData.recoveryLocation || DEFAULT_RECOVERY_RELEASE_LOCATION}
            </p>
            <p>{effectiveData.cityLocation || DEFAULT_RECOVERY_RELEASE_CITY}</p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-2 rounded border border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-800 sm:grid-cols-2">
            <p>
              <span className="font-bold">Plate No:</span>{' '}
              <span className="font-mono">{effectiveData.plateNumber || '—'}</span>
            </p>
            <p>
              <span className="font-bold">Insured Name:</span>{' '}
              {effectiveData.insuredName || '—'}
            </p>
            <p>
              <span className="font-bold">Winning Garage:</span>{' '}
              {effectiveData.garageName || '—'}
            </p>
            <p>
              <span className="font-bold">Vehicle Type:</span>{' '}
              {effectiveData.vehicleType || '—'}
            </p>
          </div>

          <div className="mt-6 space-y-4 text-[15px] leading-8 text-slate-900">
            <p>
              {renderRecoveryParagraphJsx(
                effectiveData.bodyParagraph1 || DEFAULT_RECOVERY_RELEASE_BODY_1,
                tokens
              )}
            </p>
            <p>
              {renderRecoveryParagraphJsx(
                effectiveData.bodyParagraph2 || DEFAULT_RECOVERY_RELEASE_BODY_2,
                tokens
              )}
            </p>
          </div>

          <div className="mt-6 text-[15px] font-medium text-slate-900">
            {effectiveData.closingText || DEFAULT_RECOVERY_RELEASE_CLOSING}
          </div>

          {effectiveData.notes?.trim() && (
            <div className="mt-5 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800">
              <span className="font-bold">ማሳሰቢያ / Note:</span>{' '}
              {effectiveData.notes.trim()}
            </div>
          )}

          {effectiveData.showSignatureLine && (
            <div className="mt-12 flex flex-wrap items-end justify-between gap-6">
              <div className="min-w-[220px] border-t border-slate-700 pt-2 text-xs text-slate-900">
                <p className="font-bold">Recovery Center Officer / Yard Custodian</p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {effectiveData.recoveryLocation}
                </p>
              </div>
              <div className="min-w-[220px] border-t border-slate-700 pt-2 text-xs text-slate-900">
                <p className="font-bold">{effectiveData.preparedByName}</p>
                {effectiveData.preparedByTitleAmharic?.trim() && (
                  <p className="mt-0.5 text-[11px] text-slate-700">
                    {effectiveData.preparedByTitleAmharic.trim()}
                  </p>
                )}
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {effectiveData.preparedByRole} · {effectiveData.branchName}
                </p>
              </div>
            </div>
          )}
        </article>
      </div>
    </div>,
    document.body
  );
}
