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

export const DEFAULT_RELEASE_TITLE_LINE_1 = 'የተጠገኑ ተሽከርካሪዎች ለባለንብረቱ';
export const DEFAULT_RELEASE_TITLE_LINE_2 = 'ማስረከቢያ ቅጽ';
export const DEFAULT_RELEASE_BODY_1 =
  'የሠሌዳ ቁጥር {{plateNumber}} ንብረትነቱ የ {{insuredName}} የሆነ ተሽከርካሪ በ{{districtName}} በካሣ ማ/ቁጥር {{claimNumber}} በተጻፈ የሥራ ትዕዛዝ ተሽከርካሪውን መረከብዎ ይታወሳል፡፡';
export const DEFAULT_RELEASE_BODY_2 =
  'በዚህ መሠረት የጥገና ሥራ የተጠናቀቀ ስለሆነ ደንበኛውን የመልካም ሥራ መተማመኛ አስፈርመው ተሽከርካሪውን ለባለንብረቱ እንዲያስረክቡ እንጠይቃለን፡፡';
export const DEFAULT_RELEASE_CLOSING = 'ከሠላምታ ጋር';
export const DEFAULT_RELEASE_CITY = 'አዲስ አበባ';

export interface ReleaseRequestSheetData {
  organizationAmharicName: string;
  organizationEnglishName: string;
  organizationShortName: string;
  districtAmharicName: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  showLogos: boolean;
  showSignatureLine: boolean;
  titleLine1Amharic: string;
  titleLine2Amharic: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat: CalendarDateFormat;
  garageName: string;
  cityLocation: string;
  plateNumber: string;
  insuredName: string;
  workOrderRef?: string;
  bodyParagraph1: string;
  bodyParagraph2: string;
  closingText: string;
  notes?: string;
  preparedByName: string;
  preparedByRole: string;
  preparedByTitleAmharic?: string;
  approvalStatus?: 'Pending Claim Manager Approval' | 'Approved' | 'Returned';
  approvalLabel?: string;
  approvedByName?: string;
  approvedByRole?: string;
  approvedByTitleAmharic?: string;
  approvedAt?: string;
  returnReason?: string;
  branchName: string;
  claimRef: string;
}

export interface ReleaseRequestFillValues {
  organizationAmharicName: string;
  districtAmharicName: string;
  claimFileNo: string;
  requestDate: string;
  requestDateFormat: CalendarDateFormat;
  garageName: string;
  cityLocation: string;
  plateNumber: string;
  insuredName: string;
}

const RELEASE_REQUEST_ROLES = [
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

export function resolveReleaseLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const releaseLogo = branding?.releaseRequestLogoDataUrl?.trim();
  if (isSafeImageSource(releaseLogo)) return releaseLogo;
  const policeLogo = branding?.policeReportLogoDataUrl?.trim();
  if (isSafeImageSource(policeLogo)) return policeLogo;
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) return siteLogo;
  return undefined;
}

export function resolveReleaseRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const rightLogo = branding?.releaseRequestRightLogoDataUrl?.trim();
  if (isSafeImageSource(rightLogo)) return rightLogo;
  return undefined;
}

export function formatReleaseDateDisplay(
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

export function buildReleaseRequestSheetData(
  claim: ExtendedClaimRecord,
  user: PortalUserPublic,
  garages: PortalUserPublic[] = [],
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  overrides?: Partial<ReleaseRequestSheetData>
): ReleaseRequestSheetData {
  const saved = claim.releaseRequest;
  const branch = branches.find((b) => b.id === claim.form.branchId);
  const wo = claim.workOrder;
  const matchedGarage = wo
    ? garages.find((g) => g.garageId === wo.garageId)
    : undefined;
  const userRole = resolveMatchedRoleLabel(
    user.roles,
    RELEASE_REQUEST_ROLES,
    'Authorized Officer'
  );

  const companyName = branding?.organizationName || 'MCS';
  const companyShort = branding?.organizationShortName || companyName || 'MCS';
  const headerAmharic =
    overrides?.organizationAmharicName !== undefined
      ? overrides.organizationAmharicName
      : saved?.organizationAmharicName !== undefined
      ? saved.organizationAmharicName
      : branding?.releaseRequestHeaderAmharic?.trim() ||
        branding?.organizationNameAmharic?.trim() ||
        branding?.policeReportHeaderAmharic?.trim() ||
        'የኢትዮጵያ መድን ድርጅት';

  const districtAmharic =
    overrides?.districtAmharicName !== undefined
      ? overrides.districtAmharicName
      : saved?.districtAmharicName !== undefined
      ? saved.districtAmharicName
      : branding?.releaseRequestDistrictAmharic?.trim() ||
        branch?.amharicName?.trim() ||
        claim.branchName ||
        '';

  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    overrides?.headerLogoLayout ||
    (branding?.releaseRequestLogoLayout === 'banner'
      ? 'banner'
      : branding?.releaseRequestLogoLayout === 'centered'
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
        : resolveReleaseLeftLogoUrl(branding),
    safeRightLogoUrl:
      overrides?.safeRightLogoUrl !== undefined
        ? overrides.safeRightLogoUrl
        : resolveReleaseRightLogoUrl(branding),
    showLogos:
      overrides?.showLogos !== undefined
        ? overrides.showLogos
        : branding?.releaseRequestShowLogos !== false,
    showSignatureLine:
      overrides?.showSignatureLine !== undefined
        ? overrides.showSignatureLine
        : Boolean(branding?.releaseRequestShowSignatureLine),
    titleLine1Amharic:
      overrides?.titleLine1Amharic !== undefined
        ? overrides.titleLine1Amharic
        : branding?.releaseRequestTitleLine1Amharic?.trim() ||
          DEFAULT_RELEASE_TITLE_LINE_1,
    titleLine2Amharic:
      overrides?.titleLine2Amharic !== undefined
        ? overrides.titleLine2Amharic
        : branding?.releaseRequestTitleLine2Amharic?.trim() ||
          DEFAULT_RELEASE_TITLE_LINE_2,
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
        branding?.releaseRequestDateFormat,
      'ec'
    ),
    garageName:
      overrides?.garageName ||
      saved?.garageName ||
      matchedGarage?.garageName ||
      wo?.garageName ||
      claim.jointDealerName ||
      '',
    cityLocation:
      overrides?.cityLocation ||
      saved?.cityLocation ||
      branding?.releaseRequestDefaultCity?.trim() ||
      DEFAULT_RELEASE_CITY,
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
    workOrderRef: overrides?.workOrderRef || saved?.workOrderRef || wo?.id || '',
    bodyParagraph1:
      overrides?.bodyParagraph1 !== undefined
        ? overrides.bodyParagraph1
        : branding?.releaseRequestBodyParagraph1?.trim() ||
          DEFAULT_RELEASE_BODY_1,
    bodyParagraph2:
      overrides?.bodyParagraph2 !== undefined
        ? overrides.bodyParagraph2
        : branding?.releaseRequestBodyParagraph2?.trim() ||
          DEFAULT_RELEASE_BODY_2,
    closingText:
      overrides?.closingText !== undefined
        ? overrides.closingText
        : branding?.releaseRequestClosingText?.trim() ||
          DEFAULT_RELEASE_CLOSING,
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
    approvalStatus:
      overrides?.approvalStatus !== undefined
        ? overrides.approvalStatus
        : saved?.approvalStatus,
    approvalLabel:
      overrides?.approvalLabel !== undefined
        ? overrides.approvalLabel
        : branding?.releaseRequestApprovalLabel?.trim() ||
          'የካሣ ክፍል ኃላፊ ማረጋገጫ / Claim Manager Approval',
    approvedByName:
      overrides?.approvedByName !== undefined
        ? overrides.approvedByName
        : saved?.approvedByName,
    approvedByRole:
      overrides?.approvedByRole !== undefined
        ? overrides.approvedByRole
        : saved?.approvedByRole,
    approvedByTitleAmharic:
      overrides?.approvedByTitleAmharic !== undefined
        ? overrides.approvedByTitleAmharic
        : saved?.approvedByTitleAmharic,
    approvedAt:
      overrides?.approvedAt !== undefined
        ? overrides.approvedAt
        : saved?.approvedAt,
    returnReason:
      overrides?.returnReason !== undefined
        ? overrides.returnReason
        : saved?.returnReason,
    branchName: overrides?.branchName || branch?.name || claim.branchName,
    claimRef: overrides?.claimRef || claim.referenceNumber,
  };
}

function buildSealSvgMarkup(
  opacity = 0.92,
  sizePx = 82,
  shortName = 'MCS',
  fullName = 'MCS'
): string {
  const safeShort = escapePdfHtml((shortName || 'MCS').slice(0, 10));
  const safeFull = escapePdfHtml((fullName || 'MCS').toUpperCase().slice(0, 28));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${sizePx}" height="${sizePx}" style="display:block;opacity:${opacity};">
    <circle cx="60" cy="60" r="56" fill="none" stroke="#0f172a" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="43" fill="none" stroke="#0f172a" stroke-width="1.4"/>
    <circle cx="60" cy="60" r="30" fill="none" stroke="#0f172a" stroke-width="1.2"/>
    <path d="M40 72 L40 50 Q60 36 80 50 L80 72 Q60 84 40 72 Z" fill="none" stroke="#0f172a" stroke-width="2"/>
    <text x="60" y="63" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a" font-family="serif">${safeShort}</text>
    <text x="60" y="21" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="sans-serif">${safeFull}</text>
    <text x="60" y="106" text-anchor="middle" font-size="6.4" font-weight="700" fill="#0f172a" font-family="serif">MOTOR CLAIM SYSTEM</text>
  </svg>`;
}

const TOKEN_SPLIT_RE =
  /(\{\{plateNumber\}\}|\{\{insuredName\}\}|\{\{districtName\}\}|\{\{claimNumber\}\}|\{\{garageName\}\})/g;

export function renderReleaseBodyParagraph1Html(
  template: string,
  tokens: {
    plateNumber: string;
    insuredName: string;
    districtName: string;
    claimNumber: string;
    garageName: string;
  }
): string {
  const source = template.trim() || DEFAULT_RELEASE_BODY_1;
  return source
    .split(TOKEN_SPLIT_RE)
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
      return escapePdfHtml(part);
    })
    .join('');
}

export function renderReleaseBodyParagraph1Jsx(
  template: string,
  tokens: {
    plateNumber: string;
    insuredName: string;
    districtName: string;
    claimNumber: string;
    garageName: string;
  }
) {
  const source = template.trim() || DEFAULT_RELEASE_BODY_1;
  return source.split(TOKEN_SPLIT_RE).map((part, idx) => {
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
    return part;
  });
}

export function renderPlainReleaseParagraph(
  template: string,
  tokens: {
    plateNumber: string;
    insuredName: string;
    districtName: string;
    claimNumber: string;
    garageName: string;
  }
): string {
  return template
    .replace(/\{\{plateNumber\}\}/g, tokens.plateNumber || '—')
    .replace(/\{\{insuredName\}\}/g, tokens.insuredName || '—')
    .replace(/\{\{districtName\}\}/g, tokens.districtName || '')
    .replace(/\{\{claimNumber\}\}/g, tokens.claimNumber || '—')
    .replace(/\{\{garageName\}\}/g, tokens.garageName || '—');
}

export function buildReleaseRequestPdfHtml(
  data: ReleaseRequestSheetData
): string {
  const esc = escapePdfHtml;
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    'የኢትዮጵያ መድን ድርጅት';
  const districtDisplay = data.districtAmharicName?.trim() || data.branchName;
  const formattedDate = formatReleaseDateDisplay(
    data.requestDate,
    data.requestDateFormat
  );

  const leftLogoHtml = data.showLogos
    ? data.safeLogoUrl
      ? `<img src="${esc(data.safeLogoUrl)}" alt="Organization Logo" style="width:82px;height:82px;object-fit:contain;display:block;" />`
      : buildSealSvgMarkup(
          0.95,
          82,
          data.organizationShortName,
          data.organizationEnglishName
        )
    : '';

  const rightLogoHtml =
    data.showLogos && data.safeRightLogoUrl
      ? `<img src="${esc(data.safeRightLogoUrl)}" alt="Secondary Emblem" style="width:94px;height:78px;object-fit:contain;display:block;" />`
      : '';

  const headerHtml =
    data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos
      ? `<div style="text-align:center;padding-bottom:8px;">
          <img src="${esc(data.safeLogoUrl)}" alt="Header Banner" style="width:100%;max-height:112px;object-fit:contain;display:block;margin:0 auto;" />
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
          <div style="font-size:18px;font-weight:700;color:#0f172a;">${esc(
            orgAmharic
          )}</div>
          ${
            districtDisplay
              ? `<div style="margin-top:6px;font-size:15px;font-weight:700;color:#0f172a;">${esc(
                  districtDisplay
                )}</div>`
              : ''
          }
        </div>`
      : `<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
          <div style="width:105px;flex-shrink:0;display:flex;align-items:flex-start;justify-content:flex-start;">
            ${leftLogoHtml}
          </div>
          <div style="flex:1;text-align:center;padding-top:16px;">
            <div style="font-size:18px;font-weight:700;color:#0f172a;">${esc(
              orgAmharic
            )}</div>
            ${
              districtDisplay
                ? `<div style="margin-top:12px;font-size:15px;font-weight:700;color:#0f172a;">${esc(
                    districtDisplay
                  )}</div>`
                : ''
            }
          </div>
          <div style="width:105px;flex-shrink:0;display:flex;align-items:flex-start;justify-content:flex-end;">
            ${rightLogoHtml}
          </div>
        </div>`;

  const tokens = {
    plateNumber: data.plateNumber,
    insuredName: data.insuredName,
    districtName: districtDisplay,
    claimNumber: data.claimFileNo,
    garageName: data.garageName,
  };

  const renderedBody1 = renderReleaseBodyParagraph1Html(
    data.bodyParagraph1 || DEFAULT_RELEASE_BODY_1,
    tokens
  );
  const renderedBody2 = esc(
    renderPlainReleaseParagraph(
      data.bodyParagraph2 || DEFAULT_RELEASE_BODY_2,
      tokens
    )
  );

  const notesHtml = data.notes?.trim()
    ? `<div style="margin-top:22px;padding:8px 12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;line-height:1.55;color:#1e293b;">
        <strong>ማሳሰቢያ / Note:</strong> ${esc(data.notes.trim())}
      </div>`
    : '';

  const approvalHtml =
    data.approvalStatus === 'Approved' && data.approvedByName
      ? `<div style="min-width:230px;border:1.5px solid #065f46;background:#ecfdf5;padding:8px 12px;font-size:12px;color:#064e3b;">
          <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#065f46;">${esc(
            data.approvalLabel || 'Claim Manager Approval'
          )}</div>
          <div style="margin-top:4px;font-weight:700;color:#0f172a;">${esc(
            data.approvedByName
          )}</div>
          ${
            data.approvedByTitleAmharic?.trim()
              ? `<div style="font-size:11px;color:#334155;">${esc(
                  data.approvedByTitleAmharic.trim()
                )}</div>`
              : ''
          }
          <div style="font-size:10.5px;color:#065f46;margin-top:2px;">Approved · ${esc(
            data.approvedAt || ''
          )}</div>
        </div>`
      : data.approvalStatus === 'Pending Claim Manager Approval'
      ? `<div style="min-width:230px;border:1px dashed #92400e;background:#fffbeb;padding:8px 12px;font-size:11.5px;color:#78350f;">
          <div style="font-weight:700;">${esc(
            data.approvalLabel || 'Claim Manager Approval'
          )}</div>
          <div style="margin-top:3px;">Pending Claim Manager Approval</div>
        </div>`
      : data.approvalStatus === 'Returned'
      ? `<div style="min-width:230px;border:1px solid #9f1239;background:#fff1f2;padding:8px 12px;font-size:11.5px;color:#881337;">
          <div style="font-weight:700;">Returned for Revision</div>
          ${
            data.returnReason
              ? `<div style="margin-top:3px;">${esc(data.returnReason)}</div>`
              : ''
          }
        </div>`
      : '';

  const signatureHtml =
    data.showSignatureLine || approvalHtml
      ? `<div style="margin-top:46px;display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap;">
          ${
            approvalHtml
              ? `<div>${approvalHtml}</div>`
              : '<div></div>'
          }
          ${
            data.showSignatureLine
              ? `<div style="min-width:230px;border-top:1px solid #334155;padding-top:6px;font-size:12.5px;color:#0f172a;">
                  <div style="font-weight:700;">${esc(data.preparedByName)}</div>
                  ${
                    data.preparedByTitleAmharic?.trim()
                      ? `<div style="font-size:11.5px;color:#334155;margin-top:2px;">${esc(
                          data.preparedByTitleAmharic.trim()
                        )}</div>`
                      : ''
                  }
                  <div style="font-size:11px;color:#475569;margin-top:2px;">Prepared by: ${esc(
                    data.preparedByRole
                  )} · ${esc(data.branchName)}</div>
                </div>`
              : ''
          }
        </div>`
      : '';

  return `
    <div style="position:relative;color:#0f172a;background:#ffffff;padding:18px 22px 28px;min-height:940px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;">
      ${headerHtml}

      <div style="margin-top:46px;text-align:center;">
        <div style="font-size:16.5px;font-weight:700;color:#0f172a;">
          ${esc(data.titleLine1Amharic || DEFAULT_RELEASE_TITLE_LINE_1)}
        </div>
        <div style="margin-top:10px;">
          <span style="display:inline-block;border-bottom:1.8px solid #0f172a;padding:0 4px 2px;font-size:16.5px;font-weight:700;color:#0f172a;">
            ${esc(data.titleLine2Amharic || DEFAULT_RELEASE_TITLE_LINE_2)}
          </span>
        </div>
      </div>

      <div style="margin-top:28px;text-align:center;font-size:14.5px;font-weight:700;color:#0f172a;padding-right:60px;">
        <span>ቀን፡ </span>
        <span style="font-family:'IBM Plex Mono','Noto Sans Ethiopic',monospace;">${esc(
          formattedDate
        )}</span>
      </div>

      <div style="margin-top:14px;text-align:right;font-size:14.5px;font-weight:700;color:#0f172a;">
        <span>የካሣ ማ.ቁጥር:- </span>
        <span style="border-bottom:1.5px solid #0f172a;padding:0 3px 2px;font-family:'IBM Plex Mono',monospace;">${esc(
          data.claimFileNo
        )}</span>
      </div>

      <div style="margin-top:34px;font-size:15px;font-weight:700;line-height:2.1;color:#0f172a;">
        <div>
          <span style="border-bottom:1.5px solid #0f172a;padding:0 3px 2px;">ለ ${esc(
            data.garageName || '—'
          )}</span>
        </div>
        <div style="margin-top:6px;">
          ${esc(data.cityLocation || DEFAULT_RELEASE_CITY)}
        </div>
      </div>

      <div style="margin-top:36px;font-size:14.5px;line-height:2.1;color:#0f172a;text-align:left;">
        <p style="margin:0 0 22px 0;">
          ${renderedBody1}
        </p>
        <p style="margin:0;">
          ${renderedBody2}
        </p>
      </div>

      <div style="margin-top:24px;font-size:14.5px;font-weight:500;color:#0f172a;">
        ${esc(data.closingText || DEFAULT_RELEASE_CLOSING)}
      </div>

      ${notesHtml}
      ${signatureHtml}
    </div>
  `;
}

export async function downloadReleaseRequestPdf(
  data: ReleaseRequestSheetData
): Promise<void> {
  const html = buildReleaseRequestPdfHtml(data);
  const fileSlug = (data.claimFileNo || data.claimRef || 'Release_Request').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug =
    (data.organizationShortName || data.organizationEnglishName || 'MCS')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(
    html,
    `${orgSlug}_Vehicle_Release_Request_${fileSlug}.pdf`
  );
}

export function ReleaseRequestHeaderBlock({
  data,
  compact = false,
}: {
  data: ReleaseRequestSheetData;
  compact?: boolean;
}) {
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    'የኢትዮጵያ መድን ድርጅት';
  const districtDisplay = data.districtAmharicName?.trim() || data.branchName;
  const logoSizeClass = compact ? 'h-11 w-11' : 'h-20 w-20';
  const rightLogoClass = compact ? 'h-10 w-14' : 'h-16 w-24';

  return (
    <div>
      {data.headerLogoLayout === 'banner' &&
      data.safeLogoUrl &&
      data.showLogos ? (
        <header className="pb-2 text-center">
          <img
            src={data.safeLogoUrl}
            alt="Organization Header Banner"
            className={`mx-auto w-full object-contain ${
              compact ? 'max-h-14' : 'max-h-28'
            }`}
          />
          {districtDisplay && (
            <p
              className={`mt-2 font-bold text-slate-900 ${
                compact ? 'text-xs' : 'text-base'
              }`}
            >
              {districtDisplay}
            </p>
          )}
        </header>
      ) : data.headerLogoLayout === 'centered' ? (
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
          <h1
            className={`font-bold text-slate-900 ${
              compact ? 'text-sm' : 'text-lg sm:text-xl'
            }`}
          >
            {orgAmharic}
          </h1>
          {districtDisplay && (
            <p
              className={`mt-1.5 font-bold text-slate-900 ${
                compact ? 'text-xs' : 'text-base'
              }`}
            >
              {districtDisplay}
            </p>
          )}
        </header>
      ) : (
        <header className="flex items-start justify-between gap-3">
          <div
            className={`flex shrink-0 items-start justify-start ${
              compact ? 'w-14' : 'w-24'
            }`}
          >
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
            <h1
              className={`font-bold text-slate-900 ${
                compact ? 'text-sm' : 'text-lg sm:text-xl'
              }`}
            >
              {orgAmharic}
            </h1>
            {districtDisplay && (
              <p
                className={`mt-2 font-bold text-slate-900 ${
                  compact ? 'text-xs' : 'text-base'
                }`}
              >
                {districtDisplay}
              </p>
            )}
          </div>
          <div
            className={`flex shrink-0 items-start justify-end ${
              compact ? 'w-14' : 'w-24'
            }`}
          >
            {data.showLogos && data.safeRightLogoUrl && (
              <img
                src={data.safeRightLogoUrl}
                alt="Secondary Emblem"
                className={`${rightLogoClass} object-contain`}
              />
            )}
          </div>
        </header>
      )}
    </div>
  );
}

interface ReleaseRequestPrintModalProps {
  open: boolean;
  data: ReleaseRequestSheetData;
  initialViewMode?: 'form' | 'pdf';
  canEditFill?: boolean;
  onSaveFill?: (fill: ReleaseRequestFillValues) => Promise<boolean | void> | void;
  onClose: () => void;
}

export function ReleaseRequestPrintModal({
  open,
  data,
  initialViewMode = 'form',
  canEditFill = false,
  onSaveFill,
  onClose,
}: ReleaseRequestPrintModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [editingFill, setEditingFill] = useState(false);
  const [savingFill, setSavingFill] = useState(false);

  const [fillOrgAmharic, setFillOrgAmharic] = useState(
    data.organizationAmharicName || ''
  );
  const [fillDistrictAmharic, setFillDistrictAmharic] = useState(
    data.districtAmharicName || ''
  );
  const [fillClaimFileNo, setFillClaimFileNo] = useState(data.claimFileNo || '');
  const [fillRequestDate, setFillRequestDate] = useState(data.requestDate || '');
  const [fillRequestDateFormat, setFillRequestDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(data.requestDateFormat, 'ec')
    );
  const [fillGarageName, setFillGarageName] = useState(data.garageName || '');
  const [fillCityLocation, setFillCityLocation] = useState(
    data.cityLocation || DEFAULT_RELEASE_CITY
  );
  const [fillPlateNumber, setFillPlateNumber] = useState(data.plateNumber || '');
  const [fillInsuredName, setFillInsuredName] = useState(data.insuredName || '');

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
      setFillGarageName(data.garageName || '');
      setFillCityLocation(data.cityLocation || DEFAULT_RELEASE_CITY);
      setFillPlateNumber(data.plateNumber || '');
      setFillInsuredName(data.insuredName || '');
    }
  }, [
    open,
    initialViewMode,
    data.organizationAmharicName,
    data.districtAmharicName,
    data.claimFileNo,
    data.requestDate,
    data.requestDateFormat,
    data.garageName,
    data.cityLocation,
    data.plateNumber,
    data.insuredName,
  ]);

  const effectiveData: ReleaseRequestSheetData = canEditFill
    ? {
        ...data,
        organizationAmharicName: fillOrgAmharic.trim(),
        districtAmharicName: fillDistrictAmharic.trim(),
        claimFileNo: fillClaimFileNo.trim() || data.claimFileNo,
        requestDate: fillRequestDate.trim() || data.requestDate,
        requestDateFormat: fillRequestDateFormat,
        garageName: fillGarageName.trim() || data.garageName,
        cityLocation: fillCityLocation.trim() || data.cityLocation,
        plateNumber: fillPlateNumber.trim() || data.plateNumber,
        insuredName: fillInsuredName.trim() || data.insuredName,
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

    createMarkupPdfBlobUrl(buildReleaseRequestPdfHtml(effectiveData))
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
          setPreviewError(
            'Could not render inline PDF preview. Use Download PDF instead.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setGeneratingPreview(false);
        }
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
    effectiveData.garageName,
    effectiveData.cityLocation,
    effectiveData.plateNumber,
    effectiveData.insuredName,
    effectiveData.notes,
    effectiveData.bodyParagraph1,
    effectiveData.bodyParagraph2,
    effectiveData.closingText,
    effectiveData.titleLine1Amharic,
    effectiveData.titleLine2Amharic,
    effectiveData.showLogos,
    effectiveData.showSignatureLine,
    effectiveData.approvalStatus,
    effectiveData.approvedByName,
    effectiveData.approvedAt,
    effectiveData.approvalLabel,
  ]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-survey-sheet');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      cleanup();
      window.removeEventListener('afterprint', cleanup);
    };
  }, []);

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
      await downloadReleaseRequestPdf(effectiveData);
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
        garageName: fillGarageName.trim() || data.garageName,
        cityLocation: fillCityLocation.trim() || data.cityLocation,
        plateNumber: fillPlateNumber.trim() || data.plateNumber,
        insuredName: fillInsuredName.trim() || data.insuredName,
      });
      setEditingFill(false);
    } finally {
      setSavingFill(false);
    }
  };

  const districtDisplay =
    effectiveData.districtAmharicName?.trim() || effectiveData.branchName;
  const formattedDate = formatReleaseDateDisplay(
    effectiveData.requestDate,
    effectiveData.requestDateFormat
  );
  const tokens = {
    plateNumber: effectiveData.plateNumber,
    insuredName: effectiveData.insuredName,
    districtName: districtDisplay,
    claimNumber: effectiveData.claimFileNo,
    garageName: effectiveData.garageName,
  };

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Vehicle Release Request Letter"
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
                Vehicle Release Request Letter (የተጠገኑ ተሽከርካሪዎች ማስረከቢያ ቅጽ)
              </p>
              <p className="text-[11px] text-slate-600">
                Official {effectiveData.organizationEnglishName || 'MCS'} vehicle release handover letter · Print or download as A4 PDF.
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
                  {editingFill ? 'Hide Fill Form' : 'Edit Letter Fill'}
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Letter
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
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  Edit Release Request Letter Details
                </p>
                {onSaveFill && (
                  <button
                    type="button"
                    disabled={savingFill}
                    onClick={handleSaveFill}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingFill ? 'Saving...' : 'Save Release Request'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Organization Header (Amharic)
                  </label>
                  <input
                    type="text"
                    value={fillOrgAmharic}
                    onChange={(e) => setFillOrgAmharic(e.target.value)}
                    placeholder="የኢትዮጵያ መድን ድርጅት"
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
                    placeholder="ደቡብ ምስራቅ ዲስትሪክት"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Claim File No. (የካሣ ማ.ቁጥር)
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
                    Addressee Garage (ለ ...)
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
                    City (ከተማ)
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
                    Plate Number (የሠሌዳ ቁጥር)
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
                    Insured Owner Name (ንብረትነቱ የ)
                  </label>
                  <input
                    type="text"
                    value={fillInsuredName}
                    onChange={(e) => setFillInsuredName(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-medium text-slate-700">
                      Letter Date (ቀን)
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
                      <option value="ec">Ethiopian Calendar (DD-MM-YYYY ዓ.ም)</option>
                      <option value="both">Both (GC &amp; EC)</option>
                      <option value="gc">Gregorian Only (GC)</option>
                    </select>
                  </div>
                  <div className="mt-1">
                    <DualCalendarDateInput
                      id="release-modal-date"
                      compact
                      value={extractIsoDatePart(fillRequestDate)}
                      onChange={setFillRequestDate}
                      ariaLabelPrefix="Release Request Date"
                    />
                  </div>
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
                title="Vehicle Release Request PDF Preview"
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
          <ReleaseRequestHeaderBlock data={effectiveData} />

          <div className="mt-10 text-center">
            <h2 className="text-[17px] font-bold text-slate-900">
              {effectiveData.titleLine1Amharic || DEFAULT_RELEASE_TITLE_LINE_1}
            </h2>
            <p className="mt-2">
              <span className="inline-block border-b-2 border-slate-900 px-1 pb-0.5 text-[17px] font-bold text-slate-900">
                {effectiveData.titleLine2Amharic || DEFAULT_RELEASE_TITLE_LINE_2}
              </span>
            </p>
          </div>

          <div className="mt-7 pr-8 text-center text-[15px] font-bold text-slate-900 sm:pr-16">
            <span>ቀን፡ </span>
            <span className="font-mono">{formattedDate}</span>
          </div>

          <div className="mt-3 text-right text-[15px] font-bold text-slate-900">
            <span>የካሣ ማ.ቁጥር:- </span>
            <span className="border-b-2 border-slate-900 px-0.5 pb-0.5 font-mono">
              {effectiveData.claimFileNo}
            </span>
          </div>

          <div className="mt-8 space-y-1.5 text-[15px] font-bold leading-relaxed text-slate-900">
            <p>
              <span className="border-b-2 border-slate-900 px-0.5 pb-0.5">
                ለ {effectiveData.garageName || '—'}
              </span>
            </p>
            <p>{effectiveData.cityLocation || DEFAULT_RELEASE_CITY}</p>
          </div>

          <div className="mt-8 space-y-5 text-[15px] leading-8 text-slate-900">
            <p>
              {renderReleaseBodyParagraph1Jsx(
                effectiveData.bodyParagraph1 || DEFAULT_RELEASE_BODY_1,
                tokens
              )}
            </p>
            <p>
              {renderPlainReleaseParagraph(
                effectiveData.bodyParagraph2 || DEFAULT_RELEASE_BODY_2,
                tokens
              )}
            </p>
          </div>

          <div className="mt-6 text-[15px] font-medium text-slate-900">
            {effectiveData.closingText || DEFAULT_RELEASE_CLOSING}
          </div>

          {effectiveData.notes?.trim() && (
            <div className="mt-5 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800">
              <span className="font-bold">ማሳሰቢያ / Note:</span>{' '}
              {effectiveData.notes.trim()}
            </div>
          )}

          {(effectiveData.showSignatureLine || effectiveData.approvalStatus) && (
            <div className="mt-12 flex flex-wrap items-end justify-between gap-6">
              <div>
                {effectiveData.approvalStatus === 'Approved' &&
                effectiveData.approvedByName ? (
                  <div className="min-w-[230px] rounded border-2 border-emerald-800 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                      {effectiveData.approvalLabel || 'Claim Manager Approval'}
                    </p>
                    <p className="mt-1 font-bold text-slate-900">
                      {effectiveData.approvedByName}
                    </p>
                    {effectiveData.approvedByTitleAmharic?.trim() && (
                      <p className="text-[11px] text-slate-700">
                        {effectiveData.approvedByTitleAmharic.trim()}
                      </p>
                    )}
                    <p className="mt-0.5 text-[11px] text-emerald-800">
                      Approved · {effectiveData.approvedAt || ''}
                    </p>
                  </div>
                ) : effectiveData.approvalStatus ===
                  'Pending Claim Manager Approval' ? (
                  <div className="min-w-[230px] rounded border border-dashed border-amber-700 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                    <p className="font-bold">
                      {effectiveData.approvalLabel || 'Claim Manager Approval'}
                    </p>
                    <p className="mt-0.5 text-[11px]">
                      Pending Claim Manager Approval
                    </p>
                  </div>
                ) : effectiveData.approvalStatus === 'Returned' ? (
                  <div className="min-w-[230px] rounded border border-rose-700 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-950">
                    <p className="font-bold">Returned for Revision</p>
                    {effectiveData.returnReason && (
                      <p className="mt-0.5 text-[11px]">
                        {effectiveData.returnReason}
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
              {effectiveData.showSignatureLine && (
                <div className="min-w-[230px] border-t border-slate-700 pt-2 text-xs text-slate-900">
                  <p className="font-bold">{effectiveData.preparedByName}</p>
                  {effectiveData.preparedByTitleAmharic?.trim() && (
                    <p className="mt-0.5 text-[11px] text-slate-700">
                      {effectiveData.preparedByTitleAmharic.trim()}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Prepared by: {effectiveData.preparedByRole} ·{' '}
                    {effectiveData.branchName}
                  </p>
                </div>
              )}
            </div>
          )}
        </article>
      </div>
    </div>,
    document.body
  );
}
