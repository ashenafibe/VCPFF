import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, FileText, Printer, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  PortalUserPublic,
  SiteBrandingSettings,
  WorkOrderGarageSource,
} from '../types/portal';
import { formatDateByPreference } from '../utils/ethiopianCalendar';
import {
  createMarkupPdfBlobUrl,
  downloadMarkupAsPdf,
  escapePdfHtml,
} from '../utils/pdfExport';

export const DEFAULT_WORK_ORDER_TITLE_AMHARIC =
  'የተሽከርካሪ ጥገና የስራ ትእዛዝ (ዲለር ላልሆነ ጋራዥ)';
export const DEFAULT_WORK_ORDER_TITLE_ENGLISH =
  'Vehicle Repair Work Order (Non-Dealer Garage)';
export const DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC =
  'የተሽከርካሪ ጥገና የስራ ትእዛዝ (ለተፈቀደ ዲለር)';
export const DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH =
  'Vehicle Repair Work Order (Authorized Dealer)';
export const DEFAULT_WORK_ORDER_SUBJECT_AMHARIC =
  'የተሽከርካሪ ጥገና የስራ ትእዛዝ ስለመስጠት';
export const DEFAULT_WORK_ORDER_SUBJECT_ENGLISH =
  'Vehicle Repair Work Order Authorization';
export const DEFAULT_WORK_ORDER_BODY_AMHARIC =
  'በቀን {{ecDate}} በተሰጠው የስራ ትእዛዝ መሠረት፣ በድርጅታችን የመድን ዋስትና የተሸፈነው የሰሌዳ ቁጥሩ {{plateNumber}} የሆነ ተሽከርካሪ ({{vehicleMake}}) ላይ የደረሰውን ጉዳት በጸደቀው የጥገና ዝርዝር መሠረት በጋራዥዎ ({{garageName}}) በ {{amountETB}} ብር በ {{days}} ቀናት ውስጥ ጥገናው እንዲከናወን ይህ የስራ ትእዛዝ ተሰጥቷል።';
export const DEFAULT_WORK_ORDER_BODY_ENGLISH =
  'Dated {{gcDate}}, this Work Order authorizes {{garageName}} to carry out repairs on insured vehicle plate {{plateNumber}} ({{vehicleMake}}) in accordance with the approved repair scope for an authorized amount of {{amountETB}} ETB within {{days}} day(s).';
export const DEFAULT_WORK_ORDER_TERMS_NOTE =
  'ማሳሰቢያ፡- የተለወጡ አሮጌ ዕቃዎች ለድርጅታችን ተመላሽ መሆን አለባቸው፤ ክፍያ የሚፈጸመው የመጨረሻ የቴክኒክ ምርመራ ሲጸድቅ እና ሕጋዊ ደረሰኝ ሲቀርብ ነው። / Salvage parts must be returned upon inspection; payment is processed after final repair inspection and original invoice submission.';
export const DEFAULT_WORK_ORDER_BORDER_COLOR = '#065f46';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeWorkOrderAccentColor(color?: string): string {
  const trimmed = color?.trim() || '';
  return HEX_COLOR_RE.test(trimmed)
    ? trimmed.toLowerCase()
    : DEFAULT_WORK_ORDER_BORDER_COLOR;
}

export interface WorkOrderSheetData {
  workOrderId: string;
  claimNumber: string;
  referenceNumber: string;
  organizationAmharicName: string;
  organizationEnglishName: string;
  organizationShortName: string;
  headerSubtitle?: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  headerBorderColor: string;
  headerBorderStyle: 'solid' | 'double' | 'none';
  showSealInHeader: boolean;
  showPartsTable: boolean;
  safeLogoUrl?: string;
  isDealerGarage: boolean;
  garageSource?: WorkOrderGarageSource;
  selectedByClient?: boolean;
  workOrderTitleAmharic: string;
  workOrderSubtitleEnglish: string;
  subjectAmharic: string;
  subjectEnglish: string;
  bodyTemplateAmharic: string;
  bodyTemplateEnglish: string;
  termsNote: string;
  garageName: string;
  garageLocation?: string;
  garagePhone?: string;
  branchName: string;
  commencementDate: string;
  expectedCompletionDays: number;
  authorizedAmountETB: number;
  partsCostETB?: number;
  laborCostETB?: number;
  status: string;
  insuredName: string;
  plateNumber: string;
  vehicleMake: string;
  vehicleYear: string;
  chassisNo: string;
  repairNotes: string;
  partsToReplace: string[];
  partsToRepair: string[];
  preparedByName: string;
  preparedByTitleAmharic?: string;
  approvedByName?: string;
  approvedByTitleAmharic?: string;
}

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

export function resolveWorkOrderLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const workOrderLogo = branding?.workOrderLogoDataUrl?.trim();
  if (isSafeImageSource(workOrderLogo)) {
    return workOrderLogo;
  }
  const headerLogo = branding?.policeReportLogoDataUrl?.trim();
  if (isSafeImageSource(headerLogo)) {
    return headerLogo;
  }
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) {
    return siteLogo;
  }
  return undefined;
}

export function renderWorkOrderTemplateText(
  template: string,
  tokens: {
    ecDate: string;
    gcDate: string;
    plateNumber: string;
    vehicleMake: string;
    garageName: string;
    amountETB: string;
    days: string;
    claimNumber: string;
    insuredName: string;
  }
): string {
  return template
    .replace(/\{\{ecDate\}\}/g, tokens.ecDate)
    .replace(/\{\{gcDate\}\}/g, tokens.gcDate)
    .replace(/\{\{plateNumber\}\}/g, tokens.plateNumber)
    .replace(/\{\{vehicleMake\}\}/g, tokens.vehicleMake)
    .replace(/\{\{garageName\}\}/g, tokens.garageName)
    .replace(/\{\{amountETB\}\}/g, tokens.amountETB)
    .replace(/\{\{days\}\}/g, tokens.days)
    .replace(/\{\{claimNumber\}\}/g, tokens.claimNumber)
    .replace(/\{\{insuredName\}\}/g, tokens.insuredName);
}

export function buildWorkOrderSheetData(
  claim: ExtendedClaimRecord,
  garages: PortalUserPublic[] = [],
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  currentGarageUser?: PortalUserPublic
): WorkOrderSheetData | null {
  const wo = claim.workOrder;
  if (!wo) return null;

  const matchedGarage =
    garages.find((g) => g.garageId === wo.garageId) ||
    (currentGarageUser?.garageId === wo.garageId ? currentGarageUser : undefined);
  const isDealerGarage =
    typeof wo.isDealer === 'boolean'
      ? wo.isDealer
      : Boolean(matchedGarage?.isDealer);

  const preparerBranch = wo.preparedByBranchId
    ? branches.find((b) => b.id === wo.preparedByBranchId)
    : undefined;
  const branch =
    preparerBranch || branches.find((b) => b.id === claim.form.branchId);
  const companyName = branding?.organizationName || 'MCS';
  const companyShort = branding?.organizationShortName || companyName || 'MCS';
  const headerEnglish =
    branding?.workOrderHeaderTitle?.trim() ||
    branding?.policeReportHeaderTitle?.trim() ||
    companyName;
  const headerAmharic =
    branding?.workOrderHeaderAmharic?.trim() ||
    branding?.organizationNameAmharic?.trim() ||
    branding?.policeReportHeaderAmharic?.trim() ||
    '';
  const headerSubtitle =
    branding?.workOrderHeaderSubtitle?.trim() ||
    branding?.policeReportHeaderSubtitle?.trim() ||
    '';
  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    branding?.workOrderLogoLayout === 'banner' ||
    branding?.workOrderLogoLayout === 'centered' ||
    branding?.workOrderLogoLayout === 'standard'
      ? branding.workOrderLogoLayout
      : branding?.policeReportLogoLayout === 'banner'
      ? 'banner'
      : 'standard';

  const nonDealerTitleAmharic =
    branding?.workOrderTitleAmharic?.trim() || DEFAULT_WORK_ORDER_TITLE_AMHARIC;
  const nonDealerTitleEnglish =
    branding?.workOrderTitleEnglish?.trim() || DEFAULT_WORK_ORDER_TITLE_ENGLISH;
  const dealerTitleAmharic =
    branding?.workOrderDealerTitleAmharic?.trim() ||
    DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC;
  const dealerTitleEnglish =
    branding?.workOrderDealerTitleEnglish?.trim() ||
    DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH;

  const winningBid = claim.bids.find(
    (b) => b.garageId === wo.garageId && b.status === 'Selected Winner'
  );

  return {
    workOrderId: wo.id,
    claimNumber: claim.claimNumber || claim.referenceNumber,
    referenceNumber: claim.referenceNumber,
    organizationAmharicName: headerAmharic,
    organizationEnglishName: headerEnglish,
    organizationShortName: companyShort,
    headerSubtitle,
    headerLogoLayout,
    headerBorderColor: sanitizeWorkOrderAccentColor(
      branding?.workOrderHeaderBorderColor
    ),
    headerBorderStyle:
      branding?.workOrderHeaderBorderStyle === 'solid' ||
      branding?.workOrderHeaderBorderStyle === 'none'
        ? branding.workOrderHeaderBorderStyle
        : 'double',
    showSealInHeader: branding?.workOrderShowSeal !== false,
    showPartsTable: branding?.workOrderShowPartsTable !== false,
    safeLogoUrl: resolveWorkOrderLogoUrl(branding),
    isDealerGarage,
    garageSource: wo.garageSource,
    selectedByClient: Boolean(wo.selectedByClient),
    workOrderTitleAmharic: isDealerGarage
      ? dealerTitleAmharic
      : nonDealerTitleAmharic,
    workOrderSubtitleEnglish: isDealerGarage
      ? dealerTitleEnglish
      : nonDealerTitleEnglish,
    subjectAmharic:
      branding?.workOrderSubjectAmharic?.trim() ||
      DEFAULT_WORK_ORDER_SUBJECT_AMHARIC,
    subjectEnglish:
      branding?.workOrderSubjectEnglish?.trim() ||
      DEFAULT_WORK_ORDER_SUBJECT_ENGLISH,
    bodyTemplateAmharic:
      branding?.workOrderBodyAmharic?.trim() ||
      DEFAULT_WORK_ORDER_BODY_AMHARIC,
    bodyTemplateEnglish:
      branding?.workOrderBodyEnglish?.trim() ||
      DEFAULT_WORK_ORDER_BODY_ENGLISH,
    termsNote:
      branding?.workOrderTermsNote !== undefined
        ? branding.workOrderTermsNote.trim()
        : DEFAULT_WORK_ORDER_TERMS_NOTE,
    garageName: matchedGarage?.garageName || wo.garageName,
    garageLocation:
      wo.garageLocation ||
      matchedGarage?.garageLocation ||
      matchedGarage?.garageAddress ||
      '',
    garagePhone: wo.garagePhone || matchedGarage?.phone || '',
    branchName:
      wo.preparedByBranchName ||
      preparerBranch?.name ||
      branch?.name ||
      claim.branchName,
    commencementDate: wo.commencementDate,
    expectedCompletionDays: wo.expectedCompletionDays,
    authorizedAmountETB: wo.authorizedAmountETB,
    partsCostETB: winningBid?.partsCostETB,
    laborCostETB: winningBid?.laborCostETB,
    status: wo.status,
    insuredName: claim.form.insuredName,
    plateNumber: claim.form.plateNumber,
    vehicleMake: claim.form.vehicleMake,
    vehicleYear: claim.form.vehicleYear || '',
    chassisNo:
      claim.preliminaryReport?.chassisNo ||
      claim.underwritingDetails?.chassisNo ||
      '',
    repairNotes: wo.repairNotes || '',
    partsToReplace: (claim.preliminaryReport?.partsToReplace || []).filter((p) =>
      p.trim()
    ),
    partsToRepair: (claim.preliminaryReport?.partsToRepair || []).filter((p) =>
      p.trim()
    ),
    preparedByName: wo.preparedByName,
    preparedByTitleAmharic: wo.preparedByTitleAmharic || '',
    approvedByName: wo.approvedByName,
    approvedByTitleAmharic: wo.approvedByTitleAmharic || '',
  };
}

function buildSealSvgMarkup(
  opacity = 1,
  sizePx = 88,
  shortName = 'MCS',
  fullName = 'MCS',
  accentColor = '#065f46'
): string {
  const safeShort = escapePdfHtml((shortName || 'MCS').slice(0, 10));
  const safeFull = escapePdfHtml((fullName || 'MCS').toUpperCase().slice(0, 28));
  const safeColor = sanitizeWorkOrderAccentColor(accentColor);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${sizePx}" height="${sizePx}" style="display:block;opacity:${opacity};">
    <circle cx="60" cy="60" r="56" fill="none" stroke="${safeColor}" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="43" fill="none" stroke="${safeColor}" stroke-width="1.4"/>
    <circle cx="60" cy="60" r="30" fill="none" stroke="${safeColor}" stroke-width="1.2"/>
    <path d="M40 72 L40 50 Q60 36 80 50 L80 72 Q60 84 40 72 Z" fill="none" stroke="${safeColor}" stroke-width="2"/>
    <text x="60" y="63" text-anchor="middle" font-size="13" font-weight="700" fill="${safeColor}" font-family="serif">${safeShort}</text>
    <text x="60" y="21" text-anchor="middle" font-size="7" font-weight="700" fill="${safeColor}" font-family="sans-serif">${safeFull}</text>
    <text x="60" y="106" text-anchor="middle" font-size="6.4" font-weight="700" fill="${safeColor}" font-family="serif">WORK ORDER</text>
  </svg>`;
}

export function buildWorkOrderPdfHtml(data: WorkOrderSheetData): string {
  const esc = escapePdfHtml;
  const orgName = data.organizationEnglishName || 'MCS';
  const orgShort = data.organizationShortName || orgName;
  const accentColor = sanitizeWorkOrderAccentColor(data.headerBorderColor);
  const borderCss =
    data.headerBorderStyle === 'none'
      ? 'none'
      : data.headerBorderStyle === 'solid'
      ? `2px solid ${accentColor}`
      : `3px double ${accentColor}`;
  const ecDateAmharic = formatDateByPreference(data.commencementDate, 'ec', {
    amharicEc: true,
    fallback: data.commencementDate || '—',
  });
  const gcDateEnglish = formatDateByPreference(data.commencementDate, 'gc', {
    fallback: data.commencementDate || '—',
  });
  const tokens = {
    ecDate: `${ecDateAmharic} (EC)`,
    gcDate: gcDateEnglish,
    plateNumber: data.plateNumber,
    vehicleMake: data.vehicleMake,
    garageName: data.garageName,
    amountETB: data.authorizedAmountETB.toLocaleString(),
    days: String(data.expectedCompletionDays),
    claimNumber: data.claimNumber,
    insuredName: data.insuredName,
  };
  const renderedBodyAmharic = renderWorkOrderTemplateText(
    data.bodyTemplateAmharic || DEFAULT_WORK_ORDER_BODY_AMHARIC,
    tokens
  );
  const renderedBodyEnglish = renderWorkOrderTemplateText(
    data.bodyTemplateEnglish || DEFAULT_WORK_ORDER_BODY_ENGLISH,
    tokens
  );
  const garageSelectionAm =
    data.selectedByClient
      ? 'በደንበኛ የተመረጠ ጋራዥ'
      : data.garageSource === 'custom'
      ? 'በጽሑፍ የገባ ጋራዥ'
      : data.garageSource === 'registered'
      ? 'ከተመዘገቡ ጋራዦች ዝርዝር'
      : 'ከጨረታ አሸናፊ';
  const garageSelectionEn =
    data.selectedByClient
      ? 'Client-Selected Garage'
      : data.garageSource === 'custom'
      ? 'Manual Garage Entry'
      : data.garageSource === 'registered'
      ? 'Registered Garage List'
      : 'Winning Bidder';

  const logoHtml = data.safeLogoUrl
    ? `<img src="${esc(data.safeLogoUrl)}" alt="${esc(orgName)} Logo" style="width:76px;height:76px;object-fit:contain;display:block;" />`
    : data.showSealInHeader
    ? buildSealSvgMarkup(0.9, 78, orgShort, orgName, accentColor)
    : '';

  const subtitleHtml = data.headerSubtitle?.trim()
    ? `<div style="margin-top:4px;font-size:11px;color:#475569;font-weight:500;">${esc(data.headerSubtitle.trim())}</div>`
    : '';

  const sealRightHtml = data.showSealInHeader
    ? buildSealSvgMarkup(0.85, 74, orgShort, orgName, accentColor)
    : '';

  const letterheadHtml =
    data.headerLogoLayout === 'banner' && data.safeLogoUrl
      ? `<div style="padding-bottom:12px;border-bottom:${borderCss};text-align:center;">
          <img src="${esc(data.safeLogoUrl)}" alt="${esc(orgName)} Header" style="width:100%;max-height:112px;object-fit:contain;display:block;margin:0 auto;" />
          ${subtitleHtml}
        </div>`
      : data.headerLogoLayout === 'centered'
      ? `<div style="padding-bottom:12px;border-bottom:${borderCss};text-align:center;">
          <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:6px;">
            ${logoHtml ? `<div>${logoHtml}</div>` : ''}
            ${sealRightHtml && data.safeLogoUrl ? `<div>${sealRightHtml}</div>` : ''}
          </div>
          ${
            data.organizationAmharicName &&
            data.organizationAmharicName !== data.organizationEnglishName
              ? `<div style="font-size:21px;font-weight:700;color:#1e293b;">${esc(data.organizationAmharicName)}</div>`
              : ''
          }
          <div style="margin-top:3px;font-size:19px;font-weight:700;color:${accentColor};font-family:Georgia,'Times New Roman',serif;">
            ${esc(orgName)}
          </div>
          ${subtitleHtml}
        </div>`
      : `<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:12px;border-bottom:${borderCss};">
          <div style="width:84px;flex-shrink:0;display:flex;align-items:center;justify-content:flex-start;">
            ${logoHtml}
          </div>
          <div style="flex:1;text-align:center;">
            ${
              data.organizationAmharicName &&
              data.organizationAmharicName !== data.organizationEnglishName
                ? `<div style="font-size:21px;font-weight:700;color:#1e293b;letter-spacing:0.2px;">${esc(data.organizationAmharicName)}</div>`
                : ''
            }
            <div style="margin-top:4px;font-size:19px;font-weight:700;color:${accentColor};font-family:Georgia,'Times New Roman',serif;">
              ${esc(orgName)}
            </div>
            ${subtitleHtml}
          </div>
          <div style="width:84px;flex-shrink:0;display:flex;align-items:center;justify-content:flex-end;">
            ${sealRightHtml}
          </div>
        </div>`;

  const documentTitleHtml = `<div style="margin-top:14px;text-align:center;">
      <div style="display:inline-block;border-bottom:2px solid ${accentColor};padding:2px 14px 4px;font-size:17px;font-weight:700;color:#0f172a;">
        ${esc(data.workOrderTitleAmharic)}
      </div>
      <div style="margin-top:4px;font-size:12px;font-weight:700;color:${accentColor};text-transform:uppercase;letter-spacing:0.04em;">
        ${esc(data.workOrderSubtitleEnglish)}
      </div>
    </div>`;

  const partsRowCount = data.showPartsTable
    ? Math.max(data.partsToReplace.length, data.partsToRepair.length)
    : 0;
  const partsHtml =
    partsRowCount > 0
      ? `<div style="margin-top:14px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;color:#0f172a;">
            የሚለወጡ እና የሚስተካከሉ ዕቃዎች ዝርዝር / Approved Repair Scope
          </div>
          <table style="width:100%;border-collapse:collapse;border:1px solid #0f172a;font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #0f172a;">
                <th style="width:36px;border-right:1px solid #94a3b8;padding:5px;text-align:center;">ተ.ቁ</th>
                <th style="width:45%;border-right:2px solid #0f172a;padding:5px 8px;text-align:left;">የሚለወጡ ዕቃዎች (Parts to Replace)</th>
                <th style="width:36px;border-right:1px solid #94a3b8;padding:5px;text-align:center;">No.</th>
                <th style="width:45%;padding:5px 8px;text-align:left;">የሚስተካከሉ ዕቃዎች (Parts to Repair)</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from({ length: partsRowCount }, (_, idx) => {
                const rep = data.partsToReplace[idx] || '';
                const fix = data.partsToRepair[idx] || '';
                return `<tr style="border-bottom:1px solid #cbd5e1;">
                  <td style="border-right:1px solid #cbd5e1;padding:4px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;">${rep ? idx + 1 : ''}</td>
                  <td style="border-right:2px solid #0f172a;padding:4px 8px;">${esc(rep)}</td>
                  <td style="border-right:1px solid #cbd5e1;padding:4px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;">${fix ? idx + 1 : ''}</td>
                  <td style="padding:4px 8px;">${esc(fix)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`
      : '';

  return `
    <div style="position:relative;color:#0f172a;background:#ffffff;padding:8px 10px 24px;min-height:940px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;">
      ${letterheadHtml}
      ${documentTitleHtml}

      <div style="position:relative;margin-top:16px;">
        ${
          data.showSealInHeader
            ? `<div style="position:absolute;left:50%;top:140px;transform:translateX(-50%);pointer-events:none;z-index:0;">
                ${buildSealSvgMarkup(0.08, 340, orgShort, orgName, accentColor)}
              </div>`
            : ''
        }

        <div style="position:relative;z-index:1;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:10px 12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;">
            <div style="line-height:1.75;border-right:1px solid #cbd5e1;padding-right:10px;">
              <div><strong>ለ፡</strong> <span style="border-bottom:1px solid #0f172a;padding-bottom:1px;font-weight:700;">${esc(data.garageName)}</span></div>
              ${
                data.garageLocation
                  ? `<div style="font-size:11px;color:#334155;">አድራሻ፡ ${esc(data.garageLocation)}${
                      data.garagePhone ? ` · ስልክ፡ ${esc(data.garagePhone)}` : ''
                    }</div>`
                  : ''
              }
              <div><strong>የስራ ትእዛዝ ቁጥር፡-</strong> <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(data.workOrderId)}</span></div>
              <div><strong>ቀን (EC)፡-</strong> <span style="font-weight:700;color:${accentColor};">${esc(ecDateAmharic)} (EC)</span></div>
            </div>
            <div style="line-height:1.75;padding-left:4px;">
              <div><strong>To:</strong> <span style="border-bottom:1px solid #0f172a;padding-bottom:1px;font-weight:700;">${esc(data.garageName)}</span></div>
              ${
                data.garageLocation
                  ? `<div style="font-size:11px;color:#334155;">Location: ${esc(data.garageLocation)}${
                      data.garagePhone ? ` · Tel: ${esc(data.garagePhone)}` : ''
                    }</div>`
                  : ''
              }
              <div><strong>Work Order No.:</strong> <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(data.workOrderId)}</span></div>
              <div><strong>Date (GC):</strong> <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;color:${accentColor};">${esc(gcDateEnglish)}</span></div>
            </div>
          </div>

          <div style="margin-top:14px;display:grid;grid-template-columns:1fr;gap:10px;">
            <div style="border:1px solid #cbd5e1;padding:10px 12px;background:#ffffff;">
              <div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:4px;">
                ጉዳዩ፡- <span style="border-bottom:1px solid #0f172a;padding-bottom:1px;">${esc(data.subjectAmharic)}</span>
              </div>
              <p style="margin:0;font-size:13px;line-height:1.85;color:#0f172a;text-align:justify;">
                ${esc(renderedBodyAmharic)}
              </p>
            </div>

            <div style="border:1px solid #cbd5e1;padding:10px 12px;background:#ffffff;">
              <div style="font-size:12.5px;font-weight:700;color:#0f172a;margin-bottom:4px;">
                Subject: <span style="border-bottom:1px solid #0f172a;padding-bottom:1px;">${esc(data.subjectEnglish)}</span>
              </div>
              <p style="margin:0;font-size:12px;line-height:1.65;color:#0f172a;text-align:justify;">
                ${esc(renderedBodyEnglish)}
              </p>
            </div>
          </div>

          <table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:11px;border:1px solid #cbd5e1;">
            <tbody>
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;width:24%;font-weight:600;">የካሳ ቁጥር / Claim No.</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;width:26%;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(data.claimNumber)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;width:24%;font-weight:600;">ሁኔታ / Status</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;width:26%;font-weight:700;color:${accentColor};">${esc(data.status)}</td>
              </tr>
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">የደንበኛ ስም / Insured</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(data.insuredName)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">ቅርንጫፍ / Branch</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(data.branchName)}</td>
              </tr>
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">የሰሌዳ ቁጥር / Plate No.</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(data.plateNumber)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">ተሽከርካሪ / Vehicle</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(data.vehicleMake)}${
                  data.vehicleYear ? ` (${esc(data.vehicleYear)})` : ''
                }${data.chassisNo ? ` · ${esc(data.chassisNo)}` : ''}</td>
              </tr>
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">የተፈቀደ ዋጋ / Amount</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-family:'IBM Plex Mono',monospace;font-weight:700;">${data.authorizedAmountETB.toLocaleString()} ETB${
                  typeof data.partsCostETB === 'number' &&
                  typeof data.laborCostETB === 'number'
                    ? ` (Parts ${data.partsCostETB.toLocaleString()} + Labor ${data.laborCostETB.toLocaleString()})`
                    : ''
                }</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">የጥገና ጊዜ / Duration</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;font-family:'IBM Plex Mono',monospace;font-weight:700;">${data.expectedCompletionDays} ቀናት / ${data.expectedCompletionDays} Days</td>
              </tr>
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">ቀን (EC / GC) / Date</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(ecDateAmharic)} (EC) | <span style="font-family:'IBM Plex Mono',monospace;">${esc(gcDateEnglish)}</span></td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;font-weight:600;">የጋራዥ ምንጭ / Selection</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(garageSelectionAm)} / ${esc(garageSelectionEn)}</td>
              </tr>
            </tbody>
          </table>

          ${partsHtml}

          ${
            data.repairNotes.trim()
              ? `<div style="margin-top:12px;padding:8px 12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:11.5px;line-height:1.5;">
                  <strong>ማሳሰቢያ / Notes &amp; Remarks:</strong> ${esc(data.repairNotes.trim())}
                </div>`
              : ''
          }

          ${
            data.termsNote.trim()
              ? `<div style="margin-top:10px;padding:8px 12px;border:1px dashed #94a3b8;background:#ffffff;font-size:10.5px;line-height:1.55;color:#334155;">
                  ${esc(data.termsNote.trim())}
                </div>`
              : ''
          }

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:28px;font-size:12px;">
            <div style="border-top:1px solid #334155;padding-top:8px;">
              <div style="font-weight:700;">ያዘጋጀው / Prepared By (Claim Adjuster)</div>
              <div style="margin-top:4px;">${esc(data.preparedByName)}</div>
              ${
                data.preparedByTitleAmharic?.trim()
                  ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${esc(
                      data.preparedByTitleAmharic.trim()
                    )}</div>`
                  : ''
              }
            </div>
            <div style="border-top:1px solid #334155;padding-top:8px;">
              <div style="font-weight:700;">ያጸደቀው / Approved By (Claim Manager)</div>
              <div style="margin-top:4px;">${esc(
                data.approvedByName || 'Pending Claim Manager Approval / ይሁንታ በመጠባበቅ ላይ'
              )}</div>
              ${
                data.approvedByName && data.approvedByTitleAmharic?.trim()
                  ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${esc(
                      data.approvedByTitleAmharic.trim()
                    )}</div>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function downloadWorkOrderPdf(
  data: WorkOrderSheetData
): Promise<void> {
  const html = buildWorkOrderPdfHtml(data);
  const fileSlug = (data.workOrderId || data.claimNumber || 'WorkOrder').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug =
    (data.organizationShortName || data.organizationEnglishName || 'MCS')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(html, `${orgSlug}_Work_Order_${fileSlug}.pdf`);
}

interface WorkOrderPrintModalProps {
  open: boolean;
  data: WorkOrderSheetData;
  initialViewMode?: 'form' | 'pdf';
  onClose: () => void;
}

export function WorkOrderPrintModal({
  open,
  data,
  initialViewMode = 'form',
  onClose,
}: WorkOrderPrintModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    if (open) {
      setViewMode(initialViewMode);
    }
  }, [open, initialViewMode]);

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

    createMarkupPdfBlobUrl(buildWorkOrderPdfHtml(data))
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
  }, [open, viewMode, data]);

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
      await downloadWorkOrderPdf(data);
    } finally {
      setDownloading(false);
    }
  };

  const partsRowCount = data.showPartsTable
    ? Math.max(data.partsToReplace.length, data.partsToRepair.length)
    : 0;
  const accentColor = sanitizeWorkOrderAccentColor(data.headerBorderColor);

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Vehicle Repair Work Order Letter"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[840px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {data.workOrderTitleAmharic
                ? `${data.workOrderTitleAmharic} · Work Order ${data.workOrderId}`
                : `${data.workOrderSubtitleEnglish} · ${data.workOrderId}`}
            </p>
            <p className="text-[11px] text-slate-600">
              Official {data.organizationEnglishName || 'MCS'} repair work order · Print or download as A4 PDF.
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
                Letter View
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
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Work Order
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
                title="Work Order PDF Preview"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <article
          className={`relative bg-white text-slate-900 ${
            viewMode === 'pdf' ? 'hidden print:block' : ''
          }`}
        >
          <WorkOrderHeaderBlock data={data} />

          {(() => {
            const ecDateAmharic = formatDateByPreference(data.commencementDate, 'ec', {
              amharicEc: true,
              fallback: data.commencementDate || '—',
            });
            const gcDateEnglish = formatDateByPreference(data.commencementDate, 'gc', {
              fallback: data.commencementDate || '—',
            });
            const tokens = {
              ecDate: `${ecDateAmharic} (EC)`,
              gcDate: gcDateEnglish,
              plateNumber: data.plateNumber,
              vehicleMake: data.vehicleMake,
              garageName: data.garageName,
              amountETB: data.authorizedAmountETB.toLocaleString(),
              days: String(data.expectedCompletionDays),
              claimNumber: data.claimNumber,
              insuredName: data.insuredName,
            };
            const renderedBodyAmharic = renderWorkOrderTemplateText(
              data.bodyTemplateAmharic || DEFAULT_WORK_ORDER_BODY_AMHARIC,
              tokens
            );
            const renderedBodyEnglish = renderWorkOrderTemplateText(
              data.bodyTemplateEnglish || DEFAULT_WORK_ORDER_BODY_ENGLISH,
              tokens
            );
            const garageSelectionAm = data.selectedByClient
              ? 'በደንበኛ የተመረጠ ጋራዥ'
              : data.garageSource === 'custom'
              ? 'በጽሑፍ የገባ ጋራዥ'
              : data.garageSource === 'registered'
              ? 'ከተመዘገቡ ጋራዦች ዝርዝር'
              : 'ከጨረታ አሸናፊ';
            const garageSelectionEn = data.selectedByClient
              ? 'Client-Selected Garage'
              : data.garageSource === 'custom'
              ? 'Manual Garage Entry'
              : data.garageSource === 'registered'
              ? 'Registered Garage List'
              : 'Winning Bidder';

            return (
              <div className="relative mt-5 min-h-[540px]">
                {data.showSealInHeader && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-16 flex justify-center"
                  >
                    <OrganizationCircularSeal
                      size={320}
                      opacity={0.08}
                      shortName={data.organizationShortName}
                      fullName={data.organizationEnglishName}
                      accentColor={accentColor}
                    />
                  </div>
                )}

                <div className="relative z-10">
                  <div className="grid grid-cols-1 gap-3 border border-slate-300 bg-slate-50/80 p-3 text-xs sm:grid-cols-2">
                    <div className="space-y-1 sm:border-r sm:border-slate-300 sm:pr-3">
                      <p className="font-bold text-slate-900">
                        <span>ለ፡ </span>
                        <span className="border-b border-slate-900 pb-0.5">
                          {data.garageName}
                        </span>
                      </p>
                      {data.garageLocation && (
                        <p className="text-[11px] font-medium text-slate-600">
                          አድራሻ፡ {data.garageLocation}
                          {data.garagePhone ? ` · ስልክ፡ ${data.garagePhone}` : ''}
                        </p>
                      )}
                      <p className="font-bold text-slate-900">
                        <span>የስራ ትእዛዝ ቁጥር፡- </span>
                        <span className="font-mono">{data.workOrderId}</span>
                      </p>
                      <p className="font-bold text-slate-900">
                        <span>ቀን (EC)፡- </span>
                        <span style={{ color: accentColor }}>{ecDateAmharic} (EC)</span>
                      </p>
                    </div>
                    <div className="space-y-1 sm:pl-1">
                      <p className="font-bold text-slate-900">
                        <span>To: </span>
                        <span className="border-b border-slate-900 pb-0.5">
                          {data.garageName}
                        </span>
                      </p>
                      {data.garageLocation && (
                        <p className="text-[11px] font-medium text-slate-600">
                          Location: {data.garageLocation}
                          {data.garagePhone ? ` · Tel: ${data.garagePhone}` : ''}
                        </p>
                      )}
                      <p className="font-bold text-slate-900">
                        <span>Work Order No.: </span>
                        <span className="font-mono">{data.workOrderId}</span>
                      </p>
                      <p className="font-bold text-slate-900">
                        <span>Date (GC): </span>
                        <span className="font-mono" style={{ color: accentColor }}>
                          {gcDateEnglish}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Amharic Authorization Section (EC Date) */}
                  <div className="mt-4 rounded border border-slate-300 bg-white p-3.5">
                    <div className="text-sm font-bold text-slate-900">
                      <span>ጉዳዩ፡- </span>
                      <span className="border-b border-slate-900 pb-0.5">
                        {data.subjectAmharic}
                      </span>
                    </div>
                    <p className="mt-2 text-[14px] leading-8 text-slate-900 text-justify">
                      {renderedBodyAmharic}
                    </p>
                  </div>

                  {/* English Authorization Section (GC Date) */}
                  <div className="mt-3 rounded border border-slate-300 bg-white p-3.5">
                    <div className="text-sm font-bold text-slate-900">
                      <span>Subject: </span>
                      <span className="border-b border-slate-900 pb-0.5">
                        {data.subjectEnglish}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-6 text-slate-900 text-justify">
                      {renderedBodyEnglish}
                    </p>
                  </div>

                  <table className="mt-4 w-full border-collapse border border-slate-300 text-xs">
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          የካሳ ቁጥር / Claim No.
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-slate-900">
                          {data.claimNumber}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          ሁኔታ / Status
                        </td>
                        <td
                          className="border border-slate-300 px-2.5 py-1.5 font-semibold"
                          style={{ color: accentColor }}
                        >
                          {data.status}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          የደንበኛ ስም / Insured
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-slate-900">
                          {data.insuredName}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          ቅርንጫፍ / Branch
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-slate-900">
                          {data.branchName}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          የሰሌዳ ቁጥር / Plate No.
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-slate-900">
                          {data.plateNumber}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          ተሽከርካሪ / Vehicle
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-slate-900">
                          {data.vehicleMake}
                          {data.vehicleYear ? ` (${data.vehicleYear})` : ''}
                          {data.chassisNo ? ` · ${data.chassisNo}` : ''}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          የተፈቀደ ዋጋ / Amount
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-slate-900">
                          {data.authorizedAmountETB.toLocaleString()} ETB
                          {typeof data.partsCostETB === 'number' &&
                          typeof data.laborCostETB === 'number'
                            ? ` (Parts ${data.partsCostETB.toLocaleString()} + Labor ${data.laborCostETB.toLocaleString()})`
                            : ''}
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          የጥገና ጊዜ / Duration
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-slate-900">
                          {data.expectedCompletionDays} ቀናት / {data.expectedCompletionDays} Days
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          ቀን (EC / GC) / Date
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-slate-900">
                          {ecDateAmharic} (EC) |{' '}
                          <span className="font-mono">{gcDateEnglish}</span>
                        </td>
                        <td className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                          የጋራዥ ምንጭ / Selection
                        </td>
                        <td className="border border-slate-300 px-2.5 py-1.5 text-slate-900">
                          {garageSelectionAm} / {garageSelectionEn}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {partsRowCount > 0 && (
                    <div className="mt-4">
                      <p className="mb-1.5 text-xs font-bold text-slate-900">
                        የሚለወጡ እና የሚስተካከሉ ዕቃዎች ዝርዝር / Approved Repair Scope
                      </p>
                      <table className="w-full border-collapse border border-slate-900 text-xs">
                        <thead>
                          <tr className="border-b-2 border-slate-900 bg-slate-100">
                            <th className="w-10 border-r border-slate-400 px-1.5 py-1.5 text-center font-bold">
                              ተ.ቁ
                            </th>
                            <th className="w-[44%] border-r-2 border-slate-900 px-2 py-1.5 text-left font-bold">
                              የሚለወጡ ዕቃዎች (Parts to Replace)
                            </th>
                            <th className="w-10 border-r border-slate-400 px-1.5 py-1.5 text-center font-bold">
                              No.
                            </th>
                            <th className="w-[44%] px-2 py-1.5 text-left font-bold">
                              የሚስተካከሉ ዕቃዎች (Parts to Repair)
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: partsRowCount }, (_, idx) => {
                            const rep = data.partsToReplace[idx] || '';
                            const fix = data.partsToRepair[idx] || '';
                            return (
                              <tr key={idx} className="border-b border-slate-300">
                                <td className="border-r border-slate-300 px-1.5 py-1 text-center font-mono text-[11px]">
                                  {rep ? idx + 1 : ''}
                                </td>
                                <td className="border-r-2 border-slate-900 px-2 py-1 text-[11px]">
                                  {rep}
                                </td>
                                <td className="border-r border-slate-300 px-1.5 py-1 text-center font-mono text-[11px]">
                                  {fix ? idx + 1 : ''}
                                </td>
                                <td className="px-2 py-1 text-[11px]">{fix}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {data.repairNotes.trim() && (
                    <div className="mt-4 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800">
                      <span className="font-semibold">ማሳሰቢያ / Notes &amp; Remarks: </span>
                      <span>{data.repairNotes.trim()}</span>
                    </div>
                  )}

                  {data.termsNote.trim() && (
                    <div className="mt-3 rounded border border-dashed border-slate-400 bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                      {data.termsNote.trim()}
                    </div>
                  )}

                  <div className="mt-8 grid grid-cols-1 gap-6 text-xs sm:grid-cols-2">
                    <div className="border-t border-slate-400 pt-2">
                      <p className="font-bold text-slate-900">
                        ያዘጋጀው / Prepared By (Claim Adjuster)
                      </p>
                      <p className="mt-1 text-slate-700">{data.preparedByName}</p>
                      {data.preparedByTitleAmharic?.trim() && (
                        <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                          {data.preparedByTitleAmharic.trim()}
                        </p>
                      )}
                    </div>
                    <div className="border-t border-slate-400 pt-2">
                      <p className="font-bold text-slate-900">
                        ያጸደቀው / Approved By (Claim Manager)
                      </p>
                      <p className="mt-1 text-slate-700">
                        {data.approvedByName ||
                          'Pending Claim Manager Approval / ይሁንታ በመጠባበቅ ላይ'}
                      </p>
                      {data.approvedByName && data.approvedByTitleAmharic?.trim() && (
                        <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                          {data.approvedByTitleAmharic.trim()}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </article>
      </div>
    </div>,
    document.body
  );
}

export function WorkOrderHeaderBlock({
  data,
  compact = false,
}: {
  data: Pick<
    WorkOrderSheetData,
    | 'organizationAmharicName'
    | 'organizationEnglishName'
    | 'organizationShortName'
    | 'headerSubtitle'
    | 'headerLogoLayout'
    | 'headerBorderColor'
    | 'headerBorderStyle'
    | 'showSealInHeader'
    | 'safeLogoUrl'
    | 'workOrderTitleAmharic'
    | 'workOrderSubtitleEnglish'
  >;
  compact?: boolean;
}) {
  const accentColor = sanitizeWorkOrderAccentColor(data.headerBorderColor);
  const borderStyle =
    data.headerBorderStyle === 'none'
      ? undefined
      : {
          borderBottom:
            data.headerBorderStyle === 'solid'
              ? `2px solid ${accentColor}`
              : `4px double ${accentColor}`,
        };

  return (
    <div>
      {data.headerLogoLayout === 'banner' && data.safeLogoUrl ? (
        <header style={borderStyle} className="pb-3 text-center">
          <img
            src={data.safeLogoUrl}
            alt={`${data.organizationEnglishName || 'MCS'} Header`}
            className={`mx-auto w-full object-contain ${
              compact ? 'max-h-16' : 'max-h-28'
            }`}
          />
          {data.headerSubtitle?.trim() && (
            <p className="mt-1.5 text-[11px] font-medium text-slate-600">
              {data.headerSubtitle.trim()}
            </p>
          )}
        </header>
      ) : data.headerLogoLayout === 'centered' ? (
        <header style={borderStyle} className="pb-3 text-center">
          <div className="mb-1.5 flex items-center justify-center gap-3">
            {data.safeLogoUrl ? (
              <img
                src={data.safeLogoUrl}
                alt={`${data.organizationEnglishName || 'MCS'} Emblem`}
                className={compact ? 'h-10 w-10 object-contain' : 'h-16 w-16 object-contain'}
              />
            ) : data.showSealInHeader ? (
              <OrganizationCircularSeal
                size={compact ? 44 : 70}
                opacity={0.92}
                shortName={data.organizationShortName}
                fullName={data.organizationEnglishName}
                accentColor={accentColor}
              />
            ) : null}
            {data.showSealInHeader && data.safeLogoUrl && (
              <OrganizationCircularSeal
                size={compact ? 42 : 64}
                opacity={0.85}
                shortName={data.organizationShortName}
                fullName={data.organizationEnglishName}
                accentColor={accentColor}
              />
            )}
          </div>
          {data.organizationAmharicName &&
            data.organizationAmharicName !== data.organizationEnglishName && (
              <h1
                className={`font-bold tracking-tight text-slate-800 ${
                  compact ? 'text-sm' : 'text-xl sm:text-2xl'
                }`}
              >
                {data.organizationAmharicName}
              </h1>
            )}
          <p
            className={`mt-0.5 font-serif font-bold ${
              compact ? 'text-xs' : 'text-lg sm:text-xl'
            }`}
            style={{ color: accentColor }}
          >
            {data.organizationEnglishName}
          </p>
          {data.headerSubtitle?.trim() && (
            <p className="mt-1 text-[11px] font-medium text-slate-500">
              {data.headerSubtitle.trim()}
            </p>
          )}
        </header>
      ) : (
        <header
          style={borderStyle}
          className="flex items-center justify-between gap-3 pb-3"
        >
          <div
            className={`flex shrink-0 items-center justify-start ${
              compact ? 'w-12' : 'w-20'
            }`}
          >
            {data.safeLogoUrl ? (
              <img
                src={data.safeLogoUrl}
                alt={`${data.organizationEnglishName || 'MCS'} Emblem`}
                className={compact ? 'h-11 w-11 object-contain' : 'h-16 w-16 object-contain'}
              />
            ) : data.showSealInHeader ? (
              <OrganizationCircularSeal
                size={compact ? 46 : 74}
                opacity={0.92}
                shortName={data.organizationShortName}
                fullName={data.organizationEnglishName}
                accentColor={accentColor}
              />
            ) : null}
          </div>
          <div className="min-w-0 flex-1 text-center">
            {data.organizationAmharicName &&
              data.organizationAmharicName !== data.organizationEnglishName && (
                <h1
                  className={`font-bold tracking-tight text-slate-800 truncate ${
                    compact ? 'text-sm' : 'text-xl sm:text-2xl'
                  }`}
                >
                  {data.organizationAmharicName}
                </h1>
              )}
            <p
              className={`mt-0.5 font-serif font-bold truncate ${
                compact ? 'text-xs' : 'text-lg sm:text-xl'
              }`}
              style={{ color: accentColor }}
            >
              {data.organizationEnglishName}
            </p>
            {data.headerSubtitle?.trim() && (
              <p className="mt-1 truncate text-[10px] font-medium text-slate-500">
                {data.headerSubtitle.trim()}
              </p>
            )}
          </div>
          <div
            className={`flex shrink-0 items-center justify-end ${
              compact ? 'w-12' : 'w-20'
            }`}
          >
            {data.showSealInHeader && (
              <OrganizationCircularSeal
                size={compact ? 44 : 72}
                opacity={0.85}
                shortName={data.organizationShortName}
                fullName={data.organizationEnglishName}
                accentColor={accentColor}
              />
            )}
          </div>
        </header>
      )}

      <div className={compact ? 'mt-2.5 text-center' : 'mt-4 text-center'}>
        <h2
          className={`inline-block border-b-2 px-3 pb-1 font-bold text-slate-900 ${
            compact ? 'text-xs' : 'text-lg'
          }`}
          style={{ borderColor: accentColor }}
        >
          {data.workOrderTitleAmharic}
        </h2>
        <p
          className={`mt-1 font-bold uppercase tracking-wider ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
          style={{ color: accentColor }}
        >
          {data.workOrderSubtitleEnglish}
        </p>
      </div>
    </div>
  );
}

function OrganizationCircularSeal({
  size = 76,
  opacity = 1,
  shortName = 'MCS',
  fullName = 'MCS',
  accentColor = '#065f46',
}: {
  size?: number;
  opacity?: number;
  shortName?: string;
  fullName?: string;
  accentColor?: string;
}) {
  const safeShort = (shortName || 'MCS').slice(0, 10);
  const safeFull = (fullName || 'MCS').toUpperCase().slice(0, 28);
  const safeColor = sanitizeWorkOrderAccentColor(accentColor);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      style={{ opacity }}
      aria-hidden="true"
    >
      <circle
        cx="60"
        cy="60"
        r="56"
        fill="none"
        stroke={safeColor}
        strokeWidth="2.2"
      />
      <circle
        cx="60"
        cy="60"
        r="43"
        fill="none"
        stroke={safeColor}
        strokeWidth="1.4"
      />
      <circle
        cx="60"
        cy="60"
        r="30"
        fill="none"
        stroke={safeColor}
        strokeWidth="1.2"
      />
      <path
        d="M40 72 L40 50 Q60 36 80 50 L80 72 Q60 84 40 72 Z"
        fill="none"
        stroke={safeColor}
        strokeWidth="2"
      />
      <text
        x="60"
        y="63"
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fill={safeColor}
        fontFamily="serif"
      >
        {safeShort}
      </text>
      <text
        x="60"
        y="21"
        textAnchor="middle"
        fontSize="7"
        fontWeight="700"
        fill={safeColor}
      >
        {safeFull}
      </text>
      <text
        x="60"
        y="106"
        textAnchor="middle"
        fontSize="6.4"
        fontWeight="700"
        fill={safeColor}
        fontFamily="serif"
      >
        WORK ORDER
      </text>
    </svg>
  );
}
