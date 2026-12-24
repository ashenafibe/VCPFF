import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, FileText, Pencil, Printer, Save, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  PoliceReportAttachmentFile,
  PortalUserPublic,
  SiteBrandingSettings,
} from '../types/portal';
import {
  createMarkupPdfBlobUrl,
  createMarkupWithAttachmentPdfBlobUrl,
  downloadMarkupAsPdf,
  downloadMarkupWithAttachmentAsPdf,
  escapePdfHtml,
} from '../utils/pdfExport';
import { resolveMatchedRoleLabel } from '../utils/roleHelpers';
import {
  CalendarDateFormat,
  extractIsoDatePart,
  formatDateByPreference,
  normalizeCalendarDateFormat,
} from '../utils/ethiopianCalendar';
import { DualCalendarDateInput } from './DualCalendarDateInput';

export interface PoliceReportRequestSheetData {
  organizationAmharicName: string;
  organizationEnglishName: string;
  organizationShortName?: string;
  documentTitleAmharic?: string;
  subjectAmharic?: string;
  bodyParagraph1?: string;
  bodyParagraph2?: string;
  closingText?: string;
  attachmentNote?: string;
  investigationFormTitleAmharic?: string;
  includeInvestigationForm?: boolean;
  attachmentSource?: 'builtin_form' | 'uploaded_file';
  attachmentFile?: PoliceReportAttachmentFile;
  headerSubtitle?: string;
  headerLogoLayout?: 'standard' | 'banner';
  referenceNo: string;
  requestDate: string;
  requestDateFormat?: CalendarDateFormat;
  policeDepartment: string;
  cityLocation: string;
  plateNumber: string;
  accidentDate: string;
  accidentDateFormat?: CalendarDateFormat;
  notes?: string;
  requestedByName: string;
  requestedByNameAmharic?: string;
  requestedByRole: string;
  requestedByTitleAmharic?: string;
  requestedAt?: string;
  branchName: string;
  branchAmharicName?: string;
  claimRef: string;
  safeLogoUrl?: string;
}

export const DEFAULT_POLICE_TITLE_AMHARIC = 'የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ';
export const DEFAULT_POLICE_SUBJECT_AMHARIC = 'የትራፊክ ፖሊስ ሪፖርት ስለመጠየቅ';
export const DEFAULT_POLICE_BODY_1 =
  'በድርጅታችን የመድን ዋስትና ያለው የሠሌዳ ቁጥሩ {{plateNumber}} የሆነ ተሽከርካሪ {{accidentDate}} የግጭት አደጋ እንዳጋጠመው በደንበኛችን ተገልፆልናል፡፡';
export const DEFAULT_POLICE_BODY_2 =
  'ስለዚህም የደረሰውን አደጋ ከመድን ውላችን ጋር አገናዝበን አስፈላጊውን ሁሉ በወቅቱ ለመፈጸም ይረዳን ዘንድ ከዚህ ደብዳቤ ጋር አባሪ በሆነው ቅጽ ለተጠቀሱት ጥያቄዎች ምላሽ እንዲሰጠን እየጠየቅን ለሚደረግልን የሥራ ትብብር ሁሉ በቅድሚያ እናመሰግናለን፡፡';
export const DEFAULT_POLICE_CLOSING = 'ከሠላምታ ጋር';
export const DEFAULT_POLICE_ATTACHMENT_NOTE =
  'አባሪ፡ 2 ገጽ ጉዳዩን በያዘ ትራፊክ የሚሞላ ቅጽ';
export const DEFAULT_POLICE_FORM_TITLE_AMHARIC = 'የትራፊክ አደጋ ምርመራ ሪፖርት';

const POLICE_REQUEST_ROLES = new Set([
  'Claim Adjuster',
  'Underwriter',
  'Claim Manager',
  'Underwriting Manager',
]);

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

function getSafeLogoUrl(branding?: SiteBrandingSettings): string | undefined {
  const policeLogo = branding?.policeReportLogoDataUrl?.trim();
  if (isSafeImageSource(policeLogo)) {
    return policeLogo;
  }
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) {
    return siteLogo;
  }
  return undefined;
}

export function buildPoliceReportRequestData(
  claim: ExtendedClaimRecord,
  user: PortalUserPublic,
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  overrides?: Partial<PoliceReportRequestSheetData>
): PoliceReportRequestSheetData {
  const saved = claim.policeReportRequest;
  const requesterBranchId =
    saved?.requestedByBranchId ||
    (!saved ? user.branchId : undefined) ||
    claim.form.branchId;
  const branch =
    branches.find((b) => b.id === requesterBranchId) ||
    branches.find((b) => b.id === user.branchId) ||
    branches.find((b) => b.id === claim.form.branchId);
  const userRole = resolveMatchedRoleLabel(
    user.roles,
    Array.from(POLICE_REQUEST_ROLES),
    'Authorized Officer'
  );

  const companyName = branding?.organizationName || 'MCS';
  const companyShort = branding?.organizationShortName || companyName || 'MCS';
  const headerEnglish =
    overrides?.organizationEnglishName ||
    branding?.policeReportHeaderTitle?.trim() ||
    companyName;
  const headerAmharic =
    overrides?.organizationAmharicName !== undefined
      ? overrides.organizationAmharicName
      : saved?.organizationAmharicName !== undefined
      ? saved.organizationAmharicName
      : branding?.policeReportHeaderAmharic?.trim() ||
        branding?.organizationNameAmharic?.trim() ||
        '';
  const headerSubtitle =
    overrides?.headerSubtitle !== undefined
      ? overrides.headerSubtitle
      : branding?.policeReportHeaderSubtitle?.trim() || '';
  const headerLogoLayout: 'standard' | 'banner' =
    overrides?.headerLogoLayout === 'banner'
      ? 'banner'
      : overrides?.headerLogoLayout === 'standard'
      ? 'standard'
      : branding?.policeReportLogoLayout === 'banner'
      ? 'banner'
      : 'standard';

  const documentTitleAmharic =
    overrides?.documentTitleAmharic !== undefined
      ? overrides.documentTitleAmharic
      : branding?.policeReportTitleAmharic?.trim() ||
        DEFAULT_POLICE_TITLE_AMHARIC;
  const subjectAmharic =
    overrides?.subjectAmharic !== undefined
      ? overrides.subjectAmharic
      : branding?.policeReportSubjectAmharic?.trim() ||
        DEFAULT_POLICE_SUBJECT_AMHARIC;
  const bodyParagraph1 =
    overrides?.bodyParagraph1 !== undefined
      ? overrides.bodyParagraph1
      : branding?.policeReportBodyParagraph1?.trim() || DEFAULT_POLICE_BODY_1;
  const bodyParagraph2 =
    overrides?.bodyParagraph2 !== undefined
      ? overrides.bodyParagraph2
      : branding?.policeReportBodyParagraph2?.trim() || DEFAULT_POLICE_BODY_2;
  const closingText =
    overrides?.closingText !== undefined
      ? overrides.closingText
      : branding?.policeReportClosingText?.trim() || DEFAULT_POLICE_CLOSING;
  const attachmentNote =
    overrides?.attachmentNote !== undefined
      ? overrides.attachmentNote
      : branding?.policeReportAttachmentNote !== undefined
      ? branding.policeReportAttachmentNote.trim()
      : DEFAULT_POLICE_ATTACHMENT_NOTE;
  const investigationFormTitleAmharic =
    overrides?.investigationFormTitleAmharic !== undefined
      ? overrides.investigationFormTitleAmharic
      : branding?.policeReportFormTitleAmharic?.trim() ||
        DEFAULT_POLICE_FORM_TITLE_AMHARIC;
  const includeInvestigationForm =
    overrides?.includeInvestigationForm !== undefined
      ? overrides.includeInvestigationForm
      : branding?.includePoliceInvestigationForm !== false;
  const attachmentSource: 'builtin_form' | 'uploaded_file' =
    overrides?.attachmentSource === 'uploaded_file'
      ? 'uploaded_file'
      : overrides?.attachmentSource === 'builtin_form'
      ? 'builtin_form'
      : branding?.policeReportAttachmentSource === 'uploaded_file'
      ? 'uploaded_file'
      : 'builtin_form';
  const attachmentFile =
    overrides?.attachmentFile !== undefined
      ? overrides.attachmentFile
      : branding?.policeReportAttachmentFile;

  return {
    organizationAmharicName: headerAmharic,
    organizationEnglishName: headerEnglish,
    organizationShortName:
      overrides?.organizationShortName || companyShort,
    documentTitleAmharic,
    subjectAmharic,
    bodyParagraph1,
    bodyParagraph2,
    closingText,
    attachmentNote,
    investigationFormTitleAmharic,
    includeInvestigationForm,
    attachmentSource,
    attachmentFile,
    headerSubtitle,
    headerLogoLayout,
    referenceNo:
      overrides?.referenceNo ||
      saved?.referenceNo ||
      claim.claimNumber ||
      claim.referenceNumber,
    requestDate:
      overrides?.requestDate ||
      saved?.requestDate ||
      new Date().toISOString().slice(0, 10),
    requestDateFormat: normalizeCalendarDateFormat(
      overrides?.requestDateFormat ??
        saved?.requestDateFormat ??
        branding?.policeReportRequestDateFormat,
      'both'
    ),
    policeDepartment:
      overrides?.policeDepartment ||
      saved?.policeDepartment ||
      claim.form.policeStation ||
      branding?.policeReportDefaultDepartment?.trim() ||
      'ቦሌ ክ/ከተማ ፖሊስ መምሪያ',
    cityLocation:
      overrides?.cityLocation ||
      saved?.cityLocation ||
      branding?.policeReportDefaultCity?.trim() ||
      'አዲስ አበባ',
    plateNumber:
      overrides?.plateNumber ||
      saved?.plateNumber ||
      claim.form.plateNumber ||
      '',
    accidentDate:
      overrides?.accidentDate ||
      saved?.accidentDate ||
      claim.form.accidentDate ||
      '',
    accidentDateFormat: normalizeCalendarDateFormat(
      overrides?.accidentDateFormat ??
        saved?.accidentDateFormat ??
        branding?.policeReportAccidentDateFormat,
      'both'
    ),
    notes:
      overrides?.notes !== undefined ? overrides.notes : saved?.notes || '',
    requestedByName:
      overrides?.requestedByName ||
      saved?.requestedByName ||
      user.fullName,
    requestedByNameAmharic:
      overrides?.requestedByNameAmharic !== undefined
        ? overrides.requestedByNameAmharic
        : saved?.requestedByNameAmharic ||
          (!saved || saved.requestedByUserId === user.id
            ? user.fullNameAmharic || ''
            : ''),
    requestedByRole:
      overrides?.requestedByRole ||
      saved?.requestedByRole ||
      userRole,
    requestedByTitleAmharic:
      overrides?.requestedByTitleAmharic !== undefined
        ? overrides.requestedByTitleAmharic
        : saved?.requestedByTitleAmharic ||
          (!saved || saved.requestedByUserId === user.id
            ? user.titleAmharic || ''
            : ''),
    requestedAt: overrides?.requestedAt || saved?.requestedAt,
    branchName:
      overrides?.branchName ||
      saved?.requestedByBranchName ||
      branch?.name ||
      claim.branchName,
    branchAmharicName:
      overrides?.branchAmharicName !== undefined
        ? overrides.branchAmharicName
        : saved?.branchAmharicName !== undefined
        ? saved.branchAmharicName
        : branding?.policeReportDistrictAmharic?.trim() ||
          saved?.requestedByBranchAmharicName ||
          branch?.amharicName ||
          branch?.name ||
          '',
    claimRef: overrides?.claimRef || claim.referenceNumber,
    safeLogoUrl: overrides?.safeLogoUrl ?? getSafeLogoUrl(branding),
  };
}

function renderPoliceBodyParagraphHtml(
  template: string,
  plateNumber: string,
  accidentDate: string,
  accidentDateFormat: CalendarDateFormat = 'both'
): string {
  const source = template.trim() || DEFAULT_POLICE_BODY_1;
  const formattedDate = formatDateByPreference(accidentDate, accidentDateFormat, {
    compact: true,
    amharicEc: true,
  });
  return source
    .split(/(\{\{plateNumber\}\}|\{\{accidentDate\}\})/g)
    .map((part) => {
      if (part === '{{plateNumber}}') {
        return `<span style="font-weight:700;border-bottom:1.5px solid #0f172a;padding:0 6px 1px;font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(
          plateNumber
        )}</span>`;
      }
      if (part === '{{accidentDate}}') {
        return `<span style="font-weight:700;border-bottom:1.5px solid #0f172a;padding:0 6px 1px;font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(
          formattedDate
        )}</span>`;
      }
      return escapePdfHtml(part);
    })
    .join('');
}

function renderPoliceBodyParagraphJsx(
  template: string,
  plateNumber: string,
  accidentDate: string,
  accidentDateFormat: CalendarDateFormat = 'both'
) {
  const source = template.trim() || DEFAULT_POLICE_BODY_1;
  const formattedDate = formatDateByPreference(accidentDate, accidentDateFormat, {
    compact: true,
    amharicEc: true,
  });
  return source
    .split(/(\{\{plateNumber\}\}|\{\{accidentDate\}\})/g)
    .map((part, idx) => {
      if (part === '{{plateNumber}}') {
        return (
          <span
            key={`plate-${idx}`}
            className="border-b border-slate-900 px-1.5 font-mono font-bold"
          >
            {plateNumber}
          </span>
        );
      }
      if (part === '{{accidentDate}}') {
        return (
          <span
            key={`date-${idx}`}
            className="border-b border-slate-900 px-1.5 font-mono font-bold"
          >
            {formattedDate}
          </span>
        );
      }
      return part;
    });
}

function buildSealSvgMarkup(
  opacity = 1,
  sizePx = 88,
  shortName = 'MCS',
  fullName = 'MCS'
): string {
  const safeShort = escapePdfHtml((shortName || 'MCS').slice(0, 10));
  const safeFull = escapePdfHtml((fullName || 'MCS').toUpperCase().slice(0, 28));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${sizePx}" height="${sizePx}" style="display:block;opacity:${opacity};">
    <circle cx="60" cy="60" r="56" fill="none" stroke="#1e293b" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="43" fill="none" stroke="#1e293b" stroke-width="1.4"/>
    <circle cx="60" cy="60" r="30" fill="none" stroke="#1e293b" stroke-width="1.2"/>
    <path d="M40 72 L40 50 Q60 36 80 50 L80 72 Q60 84 40 72 Z" fill="none" stroke="#1e293b" stroke-width="2"/>
    <text x="60" y="63" text-anchor="middle" font-size="13" font-weight="700" fill="#1e293b" font-family="serif">${safeShort}</text>
    <text x="60" y="21" text-anchor="middle" font-size="7" font-weight="700" fill="#1e293b" font-family="sans-serif">${safeFull}</text>
    <text x="60" y="106" text-anchor="middle" font-size="6.4" font-weight="700" fill="#1e293b" font-family="serif">MOTOR CLAIM SYSTEM</text>
  </svg>`;
}

const PDF_DOT = '<span style="flex:1;min-width:44px;border-bottom:1.4px dotted #0f172a;height:14px;display:inline-block;"></span>';
const PDF_FULL_DOT_LINE =
  '<div style="height:22px;border-bottom:1.4px dotted #0f172a;width:100%;"></div>';

function buildInvestigationFormPage2Html(
  data: PoliceReportRequestSheetData
): string {
  const orgName = data.organizationEnglishName || 'MCS';
  const orgShort = data.organizationShortName || orgName;
  const logoHtml = data.safeLogoUrl
    ? `<img src="${escapePdfHtml(data.safeLogoUrl)}" alt="${escapePdfHtml(
        orgName
      )} Logo" style="width:70px;height:70px;object-fit:contain;display:block;" />`
    : buildSealSvgMarkup(0.95, 72, orgShort, orgName);
  const orgDisplayAmharic = data.organizationAmharicName?.trim() || orgName;
  const branchDisplay = data.branchAmharicName?.trim() || data.branchName;
  const formTitle =
    data.investigationFormTitleAmharic?.trim() || DEFAULT_POLICE_FORM_TITLE_AMHARIC;
  const formHeaderDualDate = data.requestDate
    ? formatDateByPreference(data.requestDate, data.requestDateFormat || 'both', {
        compact: true,
        amharicEc: true,
      })
    : data.accidentDate
    ? formatDateByPreference(
        data.accidentDate,
        data.accidentDateFormat || 'both',
        { compact: true, amharicEc: true }
      )
    : '';

  return `
    <div data-pdf-page="2" style="color:#0f172a;background:#ffffff;padding:8px 12px 20px;min-height:980px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;font-size:12.5px;line-height:1.55;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
        <div>
          <div style="margin-bottom:6px;">${logoHtml}</div>
          <div style="font-size:12.5px;font-weight:700;color:#0f172a;">${escapePdfHtml(orgDisplayAmharic)}</div>
          <div style="font-size:12px;font-weight:600;color:#1e293b;margin-top:2px;">${escapePdfHtml(branchDisplay)}</div>
          <div style="margin-top:4px;font-size:12px;font-weight:700;">
            <span style="border-bottom:1.4px solid #0f172a;padding-bottom:1px;">${escapePdfHtml(
              data.cityLocation
            )}</span>
          </div>
        </div>
        <div style="text-align:right;font-size:12.5px;font-weight:700;padding-top:20px;">
          <div>ቁጥር :- <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(
            data.referenceNo
          )}</span></div>
          <div style="margin-top:6px;">ቀን :- <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(
            formHeaderDualDate
          )}</span></div>
        </div>
      </div>

      <div style="margin-top:14px;margin-bottom:16px;text-align:center;">
        <span style="border-bottom:2px solid #0f172a;padding:0 8px 2px;font-size:16px;font-weight:700;">
          ${escapePdfHtml(formTitle)}
        </span>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;">1. የደንበኛችሁ ተሽከርካሪ የሠሌዳ ቁጥር</span>
          ${PDF_DOT}
        </div>
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;">2. የአደጋው ቦታ</span>
          ${PDF_DOT}
        </div>
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;">3. የአደጋው ቀንና ሰዓት</span>
          ${PDF_DOT}
          <span style="width:12px;"></span>
          ${PDF_DOT}
        </div>
        <div>
          <div style="display:flex;align-items:flex-end;gap:8px;">
            <span style="white-space:nowrap;">4. የደንበኛችሁ ተሽከርካሪ ሹፌር ስም</span>
            ${PDF_DOT}
          </div>
          <div style="padding-left:24px;margin-top:6px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">4.1 አድራሻ</span>${PDF_DOT}
              <span style="white-space:nowrap;">ቀበሌ</span>${PDF_DOT}
              <span style="white-space:nowrap;">ስልክ ቁጥር</span>${PDF_DOT}
            </div>
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">4.2 የመንጃ ፈቃድ ቁጥር</span>${PDF_DOT}
              <span style="white-space:nowrap;">የመንጃ ፈቃድ ደረጃው</span>${PDF_DOT}
            </div>
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">4.3 የመንጃ ፈቃዱ እስከመቼ እንደታደሰ</span>${PDF_DOT}
            </div>
          </div>
        </div>

        <div>
          <div style="display:flex;align-items:flex-end;gap:8px;">
            <span style="white-space:nowrap;">5. አደጋው ሊደርስ የቻለበት ዋና ምክንያት (መንስኤ)</span>
            ${PDF_DOT}
          </div>
          ${PDF_FULL_DOT_LINE}
          ${PDF_FULL_DOT_LINE}
        </div>

        <div>
          <div>6. አደጋው ተሽከርካሪ ለተሽከርካሪ ግጭት ከሆነ በአደጋው ጊዜ ከደንበኛችሁ ተሽከርካሪ ጋር የተጋጨው</div>
          <div style="padding-left:24px;margin-top:6px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">6.1 የተሽከርካሪ ሠሌዳ ቁጥር</span>${PDF_DOT}
            </div>
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">6.2 የተሽከርካሪው ባለቤት ስም</span>${PDF_DOT}
            </div>
            <div style="padding-left:20px;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">6.2.1 አድራሻ</span>${PDF_DOT}
              <span style="white-space:nowrap;">ቀበሌ</span>${PDF_DOT}
              <span style="white-space:nowrap;">ስልክ ቁጥር</span>${PDF_DOT}
            </div>
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">6.3 መኪናውን ሲያሽከረክር የነበረው ሹፌር ስም</span>${PDF_DOT}
            </div>
            <div style="padding-left:20px;display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;align-items:flex-end;gap:6px;">
                <span style="white-space:nowrap;">6.3.1 አድራሻ</span>${PDF_DOT}
                <span style="white-space:nowrap;">ቀበሌ</span>${PDF_DOT}
                <span style="white-space:nowrap;">ስልክ ቁጥር</span>${PDF_DOT}
              </div>
              <div style="display:flex;align-items:flex-end;gap:6px;">
                <span style="white-space:nowrap;">6.3.2 የመንጃ ፈቃድ ቁጥር</span>${PDF_DOT}
                <span style="white-space:nowrap;">የመንጃ ፈቃድ ደረጃው</span>${PDF_DOT}
              </div>
            </div>
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">6.4 የመድን ዋስትና የገዛበት ኢንሹራንስ ድርጅት ስም</span>${PDF_DOT}
            </div>
            <div style="padding-left:20px;display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">6.4.1 የሦስተኛ ወገን የሰርቲፊኬት ቁጥር</span>${PDF_DOT}
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;">7. የደንበኛችሁ ተሽከርካሪ በአደጋው ጊዜ አሳፍሮት የነበረው የሰው ብዛት</span>
          ${PDF_DOT}
        </div>

        <div>
          <div style="display:flex;align-items:flex-end;gap:8px;">
            <span style="white-space:nowrap;">8. የደንበኛችሁ ተሽከርካሪ በአደጋው ጊዜ የነበረው የጭነት ዓይነት እና መጠን</span>
            ${PDF_DOT}
          </div>
          ${PDF_FULL_DOT_LINE}
        </div>
      </div>
    </div>
  `;
}

function buildInvestigationFormPage3Html(): string {
  const row9 = `
    <div style="padding-left:24px;display:flex;align-items:flex-end;gap:8px;">
      <span style="white-space:nowrap;">ስም</span>${PDF_DOT}
      <span style="white-space:nowrap;">አድራሻ</span>${PDF_DOT}
    </div>
  `;
  const row10 = `
    <div style="padding-left:24px;display:flex;align-items:flex-end;gap:8px;">
      <span style="white-space:nowrap;">ስም</span>${PDF_DOT}
      <span style="white-space:nowrap;">አድራሻ</span>${PDF_DOT}
      <span style="white-space:nowrap;">ዕድሜ</span>
      <span style="width:70px;border-bottom:1.4px dotted #0f172a;height:14px;display:inline-block;"></span>
    </div>
  `;

  return `
    <div data-pdf-page="3" style="color:#0f172a;background:#ffffff;padding:12px 12px 24px;min-height:980px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;font-size:12.5px;line-height:1.55;">
      <div style="display:flex;flex-direction:column;gap:11px;">
        <div>
          <div>9. በግጭቱ ምክንያት የሞተ ሰው ካለ:-</div>
          <div style="margin-top:6px;display:flex;flex-direction:column;gap:7px;">
            ${row9}${row9}${row9}${row9}${row9}
          </div>
        </div>

        <div>
          <div>10. በአደጋው ምክንያት የአካል ጉዳት የደረሰባቸው ሰዎች ካሉ:-</div>
          <div style="margin-top:6px;display:flex;flex-direction:column;gap:7px;">
            ${row10}${row10}${row10}${row10}${row10}
          </div>
        </div>

        <div>
          <div>11. በዚህ አደጋ በንብረት ላይ የደረሰ ጉዳት ካለ:-</div>
          <div style="padding-left:24px;margin-top:6px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">11.1 የጉዳቱ ሁኔታ በዝርዝር</span>${PDF_DOT}
            </div>
            ${PDF_FULL_DOT_LINE}
            ${PDF_FULL_DOT_LINE}
            <div style="display:flex;align-items:flex-end;gap:6px;">
              <span style="white-space:nowrap;">11.2 የተጎዳው ንብረት ባለቤት</span>${PDF_DOT}
            </div>
          </div>
        </div>

        <div>
          <div style="display:flex;align-items:flex-end;gap:6px;">
            <span>12. የትራፊክ ፖሊስ አደጋው ቦታ ደርሶ የወሰደው የቴክኒክ ምርመራ ውጤት (የተሽከርካሪው የቴክኒክ ብቃት)</span>
            ${PDF_DOT}
          </div>
          ${PDF_FULL_DOT_LINE}
        </div>

        <div>
          <div style="display:flex;align-items:flex-end;gap:6px;">
            <span style="white-space:nowrap;">13. በደረሰው አደጋ በጥፋተኝነት የተመዘገበው ማን እንደሆነ እና ስለመቀጣታቸው</span>
            ${PDF_DOT}
          </div>
          ${PDF_FULL_DOT_LINE}
        </div>

        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;">14. ጉዳዩ የሚገኝበት ደረጃ</span>
          ${PDF_DOT}
        </div>

        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;">15. ምርመራን የያዘው መርማሪ ስምና አድራሻ</span>
          ${PDF_DOT}
        </div>

        <div>
          <div style="display:flex;align-items:flex-end;gap:8px;">
            <span style="white-space:nowrap;">16. ተጨማሪ ማብራሪያ (መረጃ) ካለ</span>
            ${PDF_DOT}
          </div>
          ${PDF_FULL_DOT_LINE}
          ${PDF_FULL_DOT_LINE}
        </div>
      </div>
    </div>
  `;
}

function hasUploadedPoliceAttachment(
  data: PoliceReportRequestSheetData
): boolean {
  return (
    data.includeInvestigationForm !== false &&
    data.attachmentSource === 'uploaded_file' &&
    Boolean(data.attachmentFile?.dataUrl)
  );
}

export function buildPoliceReportRequestPdfHtml(
  data: PoliceReportRequestSheetData
): string {
  // ... unchanged below ...
  const orgName = data.organizationEnglishName || 'MCS';
  const orgShort = data.organizationShortName || orgName;
  const orgAmharicDisplay = data.organizationAmharicName?.trim() || orgName;
  const branchDisplay = data.branchAmharicName?.trim() || data.branchName;
  const subtitleHtml = data.headerSubtitle?.trim()
    ? `<div style="margin-top:3px;font-size:11px;color:#475569;font-weight:500;">${escapePdfHtml(
        data.headerSubtitle.trim()
      )}</div>`
    : '';

  const topHeaderHtml =
    data.headerLogoLayout === 'banner' && data.safeLogoUrl
      ? `<div style="text-align:center;padding-bottom:10px;">
          <img src="${escapePdfHtml(data.safeLogoUrl)}" alt="${escapePdfHtml(
          orgName
        )} Header" style="width:100%;max-height:110px;object-fit:contain;display:block;margin:0 auto;" />
          <div style="margin-top:6px;font-size:15px;font-weight:700;color:#0f172a;">${escapePdfHtml(
            orgAmharicDisplay
          )}</div>
          <div style="font-size:14px;font-weight:600;color:#1e293b;">${escapePdfHtml(
            branchDisplay
          )}</div>
          ${subtitleHtml}
        </div>`
      : `<div style="text-align:center;">
          <div style="display:flex;justify-content:center;margin-bottom:8px;">
            ${
              data.safeLogoUrl
                ? `<img src="${escapePdfHtml(data.safeLogoUrl)}" alt="${escapePdfHtml(
                    orgName
                  )} Emblem" style="width:86px;height:86px;object-fit:contain;display:block;" />`
                : buildSealSvgMarkup(0.95, 88, orgShort, orgName)
            }
          </div>
          <div style="font-size:16px;font-weight:700;color:#0f172a;">${escapePdfHtml(
            orgAmharicDisplay
          )}</div>
          ${
            data.organizationAmharicName?.trim() &&
            data.organizationAmharicName.trim() !== orgName
              ? `<div style="font-size:13px;font-weight:600;color:#475569;margin-top:2px;">${escapePdfHtml(
                  orgName
                )}</div>`
              : ''
          }
          <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:2px;">${escapePdfHtml(
            branchDisplay
          )}</div>
          ${subtitleHtml}
        </div>`;

  const notesHtml = data.notes?.trim()
    ? `<div style="margin-top:18px;padding:9px 12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;line-height:1.55;color:#1e293b;">
        <span style="font-weight:700;">ማሳሰቢያ / Note:</span> ${escapePdfHtml(
          data.notes.trim()
        )}
      </div>`
    : '';

  const attachmentLineHtml =
    data.attachmentNote?.trim() || data.includeInvestigationForm !== false
      ? `<div style="margin-top:44px;font-size:13.5px;color:#0f172a;">
          <span style="border-bottom:1.5px solid #0f172a;padding-bottom:1px;font-weight:700;">አባሪ፡</span>
          <span> ${escapePdfHtml(
            (data.attachmentNote?.trim() || DEFAULT_POLICE_ATTACHMENT_NOTE).replace(
              /^አባሪ[:፡\s]*/,
              ''
            )
          )}</span>
        </div>`
      : '';

  const subjectHtml = data.subjectAmharic?.trim()
    ? `<div style="margin-top:20px;text-align:center;font-size:15px;font-weight:700;color:#0f172a;">
        <span>ጉዳዩ፡- </span>
        <span style="border-bottom:1.5px solid #0f172a;padding:0 4px 2px;">
          ${escapePdfHtml(data.subjectAmharic.trim())}
        </span>
      </div>`
    : '';

  const documentTitleHtml = data.documentTitleAmharic?.trim()
    ? `<div style="margin-top:10px;text-align:center;">
        <span style="display:inline-block;border-bottom:1.5px solid #0f172a;padding:1px 10px 2px;font-size:15px;font-weight:700;color:#0f172a;">
          ${escapePdfHtml(data.documentTitleAmharic.trim())}
        </span>
      </div>`
    : '';

  const page1Html = `
    <div data-pdf-page="1" style="position:relative;color:#0f172a;background:#ffffff;padding:8px 14px 24px;min-height:980px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;">
      ${topHeaderHtml}
      ${documentTitleHtml}

      <div style="margin-top:26px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font-size:14px;font-weight:700;color:#0f172a;">
        <div>
          <span>ቀን </span>
          <span style="font-family:'IBM Plex Mono',monospace;margin-left:4px;">${escapePdfHtml(
            formatDateByPreference(
              data.requestDate,
              data.requestDateFormat || 'both',
              { compact: true, amharicEc: true }
            )
          )}</span>
        </div>
        <div>
          <span>ቁጥር :- </span>
          <span style="font-family:'IBM Plex Mono',monospace;margin-left:4px;">${escapePdfHtml(
            data.referenceNo
          )}</span>
        </div>
      </div>

      <div style="margin-top:26px;font-size:15px;font-weight:700;line-height:2;color:#0f172a;">
        <div style="display:flex;align-items:flex-end;gap:8px;max-width:380px;">
          <span>ለ</span>
          <span style="flex:1;border-bottom:1.5px solid #0f172a;padding-bottom:2px;">
            ${escapePdfHtml(data.policeDepartment)}
          </span>
        </div>
        <div style="margin-top:6px;">
          <span style="border-bottom:1.5px solid #0f172a;padding-bottom:2px;">
            ${escapePdfHtml(data.cityLocation)}
          </span>
        </div>
      </div>

      ${subjectHtml}

      <div style="margin-top:26px;font-size:14.5px;line-height:2.05;color:#0f172a;text-align:justify;">
        <p style="margin:0 0 18px 0;">
          ${renderPoliceBodyParagraphHtml(
            data.bodyParagraph1 || DEFAULT_POLICE_BODY_1,
            data.plateNumber,
            data.accidentDate,
            data.accidentDateFormat || 'both'
          )}
        </p>
        <p style="margin:0;">
          ${escapePdfHtml(data.bodyParagraph2?.trim() || DEFAULT_POLICE_BODY_2)}
        </p>
      </div>

      ${notesHtml}

      <div style="margin-top:34px;display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <p style="margin:0;font-size:14.5px;font-weight:600;">${escapePdfHtml(
            data.closingText?.trim() || DEFAULT_POLICE_CLOSING
          )}</p>
        </div>
        <div style="min-width:240px;font-size:12.5px;color:#0f172a;text-align:left;">
          <div style="border-top:1px solid #334155;padding-top:6px;margin-top:26px;">
            ${
              data.requestedByNameAmharic?.trim()
                ? `<div style="font-weight:700;">${escapePdfHtml(data.requestedByNameAmharic.trim())}</div>`
                : ''
            }
            <div style="font-weight:700;${data.requestedByNameAmharic?.trim() ? 'font-size:11.5px;color:#334155;margin-top:1px;' : ''}">${escapePdfHtml(data.requestedByName)}</div>
            ${
              data.requestedByTitleAmharic?.trim()
                ? `<div style="font-size:12px;font-weight:600;color:#1e293b;margin-top:2px;">${escapePdfHtml(
                    data.requestedByTitleAmharic.trim()
                  )}</div>`
                : ''
            }
            <div style="font-size:11.5px;color:#475569;margin-top:2px;">
              ${escapePdfHtml(data.requestedByRole)} · ${escapePdfHtml(data.branchName)}
            </div>
            <div style="font-size:10.5px;color:#64748b;margin-top:2px;font-family:'IBM Plex Mono',monospace;">
              Claim Ref: ${escapePdfHtml(data.claimRef)}
            </div>
          </div>
        </div>
      </div>

      ${attachmentLineHtml}
    </div>
  `;

  if (data.includeInvestigationForm === false || hasUploadedPoliceAttachment(data)) {
    return page1Html;
  }

  return `${page1Html}${buildInvestigationFormPage2Html(data)}${buildInvestigationFormPage3Html()}`;
}

export async function downloadPoliceReportRequestPdf(
  data: PoliceReportRequestSheetData
): Promise<void> {
  const html = buildPoliceReportRequestPdfHtml(data);
  const fileSlug = (data.referenceNo || data.claimRef || 'Police_Report_Request').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug =
    (data.organizationShortName || data.organizationEnglishName || 'MCS')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'MCS';
  const fileName = `${orgSlug}_Traffic_Police_Request_${fileSlug}.pdf`;
  if (hasUploadedPoliceAttachment(data)) {
    await downloadMarkupWithAttachmentAsPdf(html, fileName, data.attachmentFile);
    return;
  }
  await downloadMarkupAsPdf(html, fileName);
}

export interface PoliceReportHeaderFillValues {
  organizationAmharicName: string;
  branchAmharicName: string;
  cityLocation: string;
  referenceNo: string;
  requestDate: string;
  requestDateFormat: CalendarDateFormat;
  accidentDate: string;
  accidentDateFormat: CalendarDateFormat;
}

interface PoliceReportRequestModalProps {
  open: boolean;
  data: PoliceReportRequestSheetData;
  initialViewMode?: 'form' | 'pdf';
  canEditFill?: boolean;
  onSaveFill?: (fill: PoliceReportHeaderFillValues) => Promise<boolean | void> | void;
  onClose: () => void;
}

export function PoliceReportRequestModal({
  open,
  data,
  initialViewMode = 'form',
  canEditFill = false,
  onSaveFill,
  onClose,
}: PoliceReportRequestModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [editingFill, setEditingFill] = useState(false);
  const [savingFill, setSavingFill] = useState(false);
  const [fillOrgAmharic, setFillOrgAmharic] = useState(
    data.organizationAmharicName || ''
  );
  const [fillBranchAmharic, setFillBranchAmharic] = useState(
    data.branchAmharicName || data.branchName || ''
  );
  const [fillCityLocation, setFillCityLocation] = useState(
    data.cityLocation || ''
  );
  const [fillReferenceNo, setFillReferenceNo] = useState(data.referenceNo || '');
  const [fillRequestDate, setFillRequestDate] = useState(data.requestDate || '');
  const [fillRequestDateFormat, setFillRequestDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(data.requestDateFormat, 'both')
    );
  const [fillAccidentDate, setFillAccidentDate] = useState(data.accidentDate || '');
  const [fillAccidentDateFormat, setFillAccidentDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(data.accidentDateFormat, 'both')
    );
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    if (open) {
      setViewMode(initialViewMode);
      setEditingFill(false);
      setFillOrgAmharic(data.organizationAmharicName || '');
      setFillBranchAmharic(data.branchAmharicName || data.branchName || '');
      setFillCityLocation(data.cityLocation || '');
      setFillReferenceNo(data.referenceNo || '');
      setFillRequestDate(data.requestDate || '');
      setFillRequestDateFormat(
        normalizeCalendarDateFormat(data.requestDateFormat, 'both')
      );
      setFillAccidentDate(data.accidentDate || '');
      setFillAccidentDateFormat(
        normalizeCalendarDateFormat(data.accidentDateFormat, 'both')
      );
    }
  }, [
    open,
    initialViewMode,
    data.organizationAmharicName,
    data.branchAmharicName,
    data.branchName,
    data.cityLocation,
    data.referenceNo,
    data.requestDate,
    data.requestDateFormat,
    data.accidentDate,
    data.accidentDateFormat,
  ]);

  const effectiveData: PoliceReportRequestSheetData = canEditFill
    ? {
        ...data,
        organizationAmharicName: fillOrgAmharic.trim(),
        branchAmharicName: fillBranchAmharic.trim(),
        cityLocation: fillCityLocation.trim() || data.cityLocation,
        referenceNo: fillReferenceNo.trim() || data.referenceNo,
        requestDate: fillRequestDate.trim() || data.requestDate,
        requestDateFormat: fillRequestDateFormat,
        accidentDate: fillAccidentDate.trim() || data.accidentDate,
        accidentDateFormat: fillAccidentDateFormat,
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

    const html = buildPoliceReportRequestPdfHtml(effectiveData);
    const previewPromise = hasUploadedPoliceAttachment(effectiveData)
      ? createMarkupWithAttachmentPdfBlobUrl(html, effectiveData.attachmentFile)
      : createMarkupPdfBlobUrl(html);

    previewPromise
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
    effectiveData.branchAmharicName,
    effectiveData.cityLocation,
    effectiveData.referenceNo,
    effectiveData.requestDate,
    effectiveData.requestDateFormat,
    effectiveData.policeDepartment,
    effectiveData.plateNumber,
    effectiveData.accidentDate,
    effectiveData.accidentDateFormat,
    effectiveData.notes,
    effectiveData.includeInvestigationForm,
    effectiveData.attachmentSource,
    effectiveData.attachmentFile?.name,
    effectiveData.attachmentFile?.dataUrl,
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
      await downloadPoliceReportRequestPdf(effectiveData);
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveHeaderFill = async () => {
    if (!onSaveFill || savingFill) return;
    setSavingFill(true);
    try {
      await onSaveFill({
        organizationAmharicName: fillOrgAmharic.trim(),
        branchAmharicName: fillBranchAmharic.trim(),
        cityLocation: fillCityLocation.trim() || data.cityLocation,
        referenceNo: fillReferenceNo.trim() || data.referenceNo,
        requestDate: fillRequestDate.trim() || data.requestDate,
        requestDateFormat: fillRequestDateFormat,
        accidentDate: fillAccidentDate.trim() || data.accidentDate,
        accidentDateFormat: fillAccidentDateFormat,
      });
      setEditingFill(false);
    } finally {
      setSavingFill(false);
    }
  };

  const orgName = effectiveData.organizationEnglishName || 'MCS';
  const orgAmharicDisplay =
    effectiveData.organizationAmharicName?.trim() || orgName;
  const branchDisplay =
    effectiveData.branchAmharicName?.trim() || effectiveData.branchName;
  const includeInvestigationForm = effectiveData.includeInvestigationForm !== false;
  const usingUploadedAttachment = hasUploadedPoliceAttachment(effectiveData);
  const formHeaderDualDate = effectiveData.requestDate
    ? formatDateByPreference(
        effectiveData.requestDate,
        effectiveData.requestDateFormat || 'both',
        { compact: true, amharicEc: true }
      )
    : effectiveData.accidentDate
    ? formatDateByPreference(
        effectiveData.accidentDate,
        effectiveData.accidentDateFormat || 'both',
        { compact: true, amharicEc: true }
      )
    : '';

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Traffic Police Report Request Letter"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[850px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 space-y-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Traffic Police Report Request{' '}
                {!includeInvestigationForm
                  ? 'Letter'
                  : usingUploadedAttachment
                  ? '(Cover Letter + Attached File)'
                  : '(Full 3-Page Packet)'}
              </p>
              <p className="text-[11px] text-slate-600">
                Official {orgName} cover letter
                {!includeInvestigationForm
                  ? ' · Print or download as A4 PDF.'
                  : usingUploadedAttachment
                  ? ` + uploaded attachment (${effectiveData.attachmentFile?.name || 'Template'}) · Print or download merged A4 PDF.`
                  : ' + 2-page 16-item investigation form · Print or download as A4 PDF.'}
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
                  {editingFill ? 'Hide Header Fill' : 'Edit Header Fill'}
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                Print {includeInvestigationForm ? 'Full Packet' : 'Letter'}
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
            <div className="rounded-lg border border-emerald-200 bg-white p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  Editable Header &amp; Page 2 Fill (Operational User Group)
                </p>
                {onSaveFill && (
                  <button
                    type="button"
                    disabled={
                      savingFill ||
                      !fillReferenceNo.trim() ||
                      !fillRequestDate.trim()
                    }
                    onClick={handleSaveHeaderFill}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingFill ? 'Saving...' : 'Save Header Fill'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-700">
                    Organization Title (Amharic)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={fillOrgAmharic}
                    onChange={(e) => setFillOrgAmharic(e.target.value)}
                    placeholder="በኢትዮጵያ መድን ድርጅት"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-700">
                    District / Branch Header (Amharic)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={fillBranchAmharic}
                    onChange={(e) => setFillBranchAmharic(e.target.value)}
                    placeholder="ምስራቅ አዲስ ዲስትሪክት"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    City / Location
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={fillCityLocation}
                    onChange={(e) => setFillCityLocation(e.target.value)}
                    placeholder="አዲስ አበባ"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-700">
                    Reference No. (ቁጥር :-)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={fillReferenceNo}
                    onChange={(e) => setFillReferenceNo(e.target.value)}
                    placeholder="ኢኤን/ኤምቲ/0584/22"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-[11px] font-medium text-slate-700">
                      Request / Form Date (ቀን :-)
                    </label>
                    <select
                      aria-label="Modal Request Date Format"
                      value={fillRequestDateFormat}
                      onChange={(e) =>
                        setFillRequestDateFormat(
                          normalizeCalendarDateFormat(e.target.value, 'both')
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-800 focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="both">Both (GC &amp; EC) — Default</option>
                      <option value="ec">EC Only</option>
                      <option value="gc">GC Only</option>
                    </select>
                  </div>
                  {fillRequestDate.trim() && !extractIsoDatePart(fillRequestDate) ? (
                    <div className="mt-1 space-y-1">
                      <input
                        type="text"
                        maxLength={40}
                        value={fillRequestDate}
                        onChange={(e) => setFillRequestDate(e.target.value)}
                        placeholder="YYYY-MM-DD or መጋቢት 19 ቀን 2014 ዓ.ም."
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFillRequestDate(new Date().toISOString().slice(0, 10))
                        }
                        className="text-[10px] font-medium text-emerald-800 underline hover:text-emerald-950"
                      >
                        Switch to EC / GC calendar picker
                      </button>
                    </div>
                  ) : (
                    <DualCalendarDateInput
                      compact
                      value={extractIsoDatePart(fillRequestDate)}
                      onChange={setFillRequestDate}
                      ariaLabelPrefix="Modal Request Date"
                      className="mt-1"
                    />
                  )}
                  <p className="mt-1 font-mono text-[10px] text-slate-500">
                    Formatted:{' '}
                    {formatDateByPreference(fillRequestDate, fillRequestDateFormat, {
                      compact: true,
                      amharicEc: true,
                    })}
                  </p>
                </div>

                <div className="sm:col-span-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-[11px] font-medium text-slate-700">
                      Accident Date (የአደጋው ቀን in Letter Body)
                    </label>
                    <select
                      aria-label="Modal Accident Date Format"
                      value={fillAccidentDateFormat}
                      onChange={(e) =>
                        setFillAccidentDateFormat(
                          normalizeCalendarDateFormat(e.target.value, 'both')
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-800 focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="both">Both (GC &amp; EC) — Default</option>
                      <option value="ec">EC Only</option>
                      <option value="gc">GC Only</option>
                    </select>
                  </div>
                  <DualCalendarDateInput
                    compact
                    value={extractIsoDatePart(fillAccidentDate)}
                    onChange={setFillAccidentDate}
                    ariaLabelPrefix="Modal Accident Date"
                    className="mt-1"
                  />
                  <p className="mt-1 font-mono text-[10px] text-slate-500">
                    Formatted:{' '}
                    {formatDateByPreference(
                      fillAccidentDate,
                      fillAccidentDateFormat,
                      { compact: true, amharicEc: true }
                    )}
                  </p>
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
                title="Traffic Police Report Request Letter PDF Preview"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <div
          className={`space-y-8 print:space-y-0 ${
            viewMode === 'pdf' ? 'hidden print:block' : ''
          }`}
        >
          {/* PAGE 1: COVER REQUEST LETTER */}
          <article className="relative bg-white text-slate-900">
            {effectiveData.headerLogoLayout === 'banner' && effectiveData.safeLogoUrl ? (
              <header className="pb-3 text-center">
                <img
                  src={effectiveData.safeLogoUrl}
                  alt={`${orgName} Header`}
                  className="mx-auto max-h-28 w-full object-contain"
                />
                <h1 className="mt-2 text-base font-bold text-slate-900">
                  {orgAmharicDisplay}
                </h1>
                <p className="text-sm font-semibold text-slate-800">
                  {branchDisplay}
                </p>
                {effectiveData.headerSubtitle?.trim() && (
                  <p className="mt-1 text-xs font-medium text-slate-600">
                    {effectiveData.headerSubtitle.trim()}
                  </p>
                )}
              </header>
            ) : (
              <header className="text-center">
                <div className="mb-2 flex justify-center">
                  {effectiveData.safeLogoUrl ? (
                    <img
                      src={effectiveData.safeLogoUrl}
                      alt={`${orgName} Emblem`}
                      className="h-20 w-20 object-contain"
                    />
                  ) : (
                    <OrganizationCircularSeal
                      size={84}
                      opacity={0.95}
                      shortName={effectiveData.organizationShortName || orgName}
                      fullName={orgName}
                    />
                  )}
                </div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  {orgAmharicDisplay}
                </h1>
                {effectiveData.organizationAmharicName?.trim() &&
                  effectiveData.organizationAmharicName.trim() !== orgName && (
                    <p className="mt-0.5 text-xs font-semibold text-slate-600">
                      {orgName}
                    </p>
                  )}
                <p className="mt-0.5 text-base font-bold text-slate-900">
                  {branchDisplay}
                </p>
                {effectiveData.headerSubtitle?.trim() && (
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {effectiveData.headerSubtitle.trim()}
                  </p>
                )}
              </header>
            )}

            {effectiveData.documentTitleAmharic?.trim() && (
              <div className="mt-3 text-center">
                <h2 className="inline-block border-b-2 border-slate-900 px-3 pb-0.5 text-base font-bold text-slate-900">
                  {effectiveData.documentTitleAmharic.trim()}
                </h2>
              </div>
            )}

            <div className="mt-6 flex flex-col items-end gap-1.5 text-sm font-bold text-slate-900">
              <div>
                <span>ቀን </span>
                <span className="ml-1 font-mono">
                  {formatDateByPreference(
                    effectiveData.requestDate,
                    effectiveData.requestDateFormat || 'both',
                    { compact: true, amharicEc: true }
                  )}
                </span>
              </div>
              <div>
                <span>ቁጥር :- </span>
                <span className="ml-1 font-mono">{effectiveData.referenceNo}</span>
              </div>
            </div>

            <div className="mt-7 space-y-1.5 text-base font-bold text-slate-900">
              <div className="flex max-w-sm items-end gap-2">
                <span>ለ</span>
                <span className="flex-1 border-b border-slate-900 pb-0.5">
                  {effectiveData.policeDepartment}
                </span>
              </div>
              <div>
                <span className="border-b border-slate-900 pb-0.5">
                  {effectiveData.cityLocation}
                </span>
              </div>
            </div>

            {effectiveData.subjectAmharic?.trim() && (
              <div className="mt-5 text-center text-base font-bold text-slate-900">
                <span>ጉዳዩ፡- </span>
                <span className="border-b border-slate-900 px-1 pb-0.5">
                  {effectiveData.subjectAmharic.trim()}
                </span>
              </div>
            )}

            <div className="mt-6 space-y-5 text-[15px] leading-8 text-slate-900 text-justify">
              <p>
                {renderPoliceBodyParagraphJsx(
                  effectiveData.bodyParagraph1 || DEFAULT_POLICE_BODY_1,
                  effectiveData.plateNumber,
                  effectiveData.accidentDate,
                  effectiveData.accidentDateFormat || 'both'
                )}
              </p>
              <p>{effectiveData.bodyParagraph2?.trim() || DEFAULT_POLICE_BODY_2}</p>
            </div>

            {effectiveData.notes?.trim() && (
              <div className="mt-5 rounded border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800">
                <span className="font-semibold">ማሳሰቢያ / Note: </span>
                <span>{effectiveData.notes.trim()}</span>
              </div>
            )}

            <div className="mt-9 flex flex-wrap items-start justify-between gap-6">
              <p className="text-sm font-semibold text-slate-900">
                {effectiveData.closingText?.trim() || DEFAULT_POLICE_CLOSING}
              </p>
              <div className="min-w-[240px] pt-6 text-xs text-slate-900">
                <div className="border-t border-slate-400 pt-2">
                  {effectiveData.requestedByNameAmharic?.trim() && (
                    <p className="font-bold text-slate-900">
                      {effectiveData.requestedByNameAmharic.trim()}
                    </p>
                  )}
                  <p className={effectiveData.requestedByNameAmharic?.trim() ? 'text-[11.5px] font-semibold text-slate-700' : 'font-bold text-slate-900'}>
                    {effectiveData.requestedByName}
                  </p>
                  {effectiveData.requestedByTitleAmharic?.trim() && (
                    <p className="text-xs font-semibold text-slate-800">
                      {effectiveData.requestedByTitleAmharic.trim()}
                    </p>
                  )}
                  <p className="text-slate-600">
                    {effectiveData.requestedByRole} · {effectiveData.branchName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    Claim Ref: {effectiveData.claimRef}
                  </p>
                </div>
              </div>
            </div>

            {(effectiveData.attachmentNote?.trim() || includeInvestigationForm) && (
              <div className="mt-10 text-sm text-slate-900">
                <span className="border-b border-slate-900 pb-0.5 font-bold">
                  አባሪ፡
                </span>{' '}
                <span>
                  {(
                    effectiveData.attachmentNote?.trim() ||
                    DEFAULT_POLICE_ATTACHMENT_NOTE
                  ).replace(/^አባሪ[:፡\s]*/, '')}
                </span>
              </div>
            )}
          </article>

          {/* PAGE 2+: ATTACHED UPLOADED TEMPLATE OR BUILT-IN 2-PAGE INVESTIGATION FORM */}
          {usingUploadedAttachment && effectiveData.attachmentFile ? (
            <>
              <div className="no-print border-t-2 border-dashed border-slate-300 pt-2 text-center text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Pages 2+ · Uploaded Attachment ({effectiveData.attachmentFile.name})
              </div>
              <section className="print-page-break space-y-3 bg-white">
                <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                  <span className="font-semibold text-slate-800 truncate">
                    Attached Template: {effectiveData.attachmentFile.name} (
                    {(effectiveData.attachmentFile.size / 1024).toFixed(1)} KB)
                  </span>
                  <a
                    href={effectiveData.attachmentFile.dataUrl}
                    download={effectiveData.attachmentFile.name}
                    className="font-medium text-emerald-800 underline hover:text-emerald-950 whitespace-nowrap shrink-0"
                  >
                    Download Attachment File
                  </a>
                </div>
                {effectiveData.attachmentFile.mimeType === 'application/pdf' ||
                effectiveData.attachmentFile.dataUrl.startsWith(
                  'data:application/pdf'
                ) ? (
                  <iframe
                    title={`Attached Police Report Template - ${effectiveData.attachmentFile.name}`}
                    src={effectiveData.attachmentFile.dataUrl}
                    className="h-[72vh] w-full rounded border border-slate-300 bg-white print:h-[960px] print:border-0"
                  />
                ) : (
                  <img
                    src={effectiveData.attachmentFile.dataUrl}
                    alt={effectiveData.attachmentFile.name}
                    className="mx-auto max-h-[82vh] w-full rounded border border-slate-200 bg-white object-contain print:max-h-none print:border-0"
                  />
                )}
              </section>
            </>
          ) : includeInvestigationForm && (
            <>
              <div className="no-print border-t-2 border-dashed border-slate-300 pt-2 text-center text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Page 2 · Attached Police Investigation Form (Items 1–8)
              </div>

              <section className="print-page-break bg-white text-[13px] leading-relaxed text-slate-900">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="mb-1.5">
                      {effectiveData.safeLogoUrl ? (
                        <img
                          src={effectiveData.safeLogoUrl}
                          alt={`${orgName} Logo`}
                          className="h-16 w-16 object-contain"
                        />
                      ) : (
                        <OrganizationCircularSeal
                          size={68}
                          opacity={0.95}
                          shortName={effectiveData.organizationShortName || orgName}
                          fullName={orgName}
                        />
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-900">
                      {orgAmharicDisplay}
                    </p>
                    <p className="text-xs font-semibold text-slate-800">
                      {branchDisplay}
                    </p>
                    <p className="mt-1 text-xs font-bold text-slate-900">
                      <span className="border-b border-slate-900 pb-0.5">
                        {effectiveData.cityLocation}
                      </span>
                    </p>
                  </div>

                  <div className="pt-4 text-right text-xs font-bold text-slate-900">
                    <p>
                      ቁጥር :-{' '}
                      <span className="font-mono">{effectiveData.referenceNo}</span>
                    </p>
                    <p className="mt-1.5">
                      ቀን :-{' '}
                      <span className="font-mono">{formHeaderDualDate}</span>
                    </p>
                  </div>
                </div>

                <div className="my-4 text-center">
                  <h3 className="inline-block border-b-2 border-slate-900 px-3 pb-0.5 text-base font-bold text-slate-900">
                    {effectiveData.investigationFormTitleAmharic?.trim() ||
                      DEFAULT_POLICE_FORM_TITLE_AMHARIC}
                  </h3>
                </div>

                <div className="space-y-2.5 text-[13px] text-slate-900">
                  <FormDottedRow label="1. የደንበኛችሁ ተሽከርካሪ የሠሌዳ ቁጥር" />
                  <FormDottedRow label="2. የአደጋው ቦታ" />
                  <div className="flex items-end gap-2">
                    <span className="shrink-0">3. የአደጋው ቀንና ሰዓት</span>
                    <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                    <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                  </div>

                  <div>
                    <FormDottedRow label="4. የደንበኛችሁ ተሽከርካሪ ሹፌር ስም" />
                    <div className="mt-1.5 space-y-1.5 pl-6">
                      <div className="flex items-end gap-2">
                        <span className="shrink-0">4.1 አድራሻ</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">ቀበሌ</span>
                        <span className="h-4 w-24 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">ስልክ ቁጥር</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                      </div>
                      <div className="flex items-end gap-2">
                        <span className="shrink-0">4.2 የመንጃ ፈቃድ ቁጥር</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">የመንጃ ፈቃድ ደረጃው</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                      </div>
                      <FormDottedRow label="4.3 የመንጃ ፈቃዱ እስከመቼ እንደታደሰ" />
                    </div>
                  </div>

                  <div>
                    <FormDottedRow label="5. አደጋው ሊደርስ የቻለበት ዋና ምክንያት (መንስኤ)" />
                    <div className="h-6 w-full border-b border-dotted border-slate-800" />
                    <div className="h-6 w-full border-b border-dotted border-slate-800" />
                  </div>

                  <div>
                    <p>
                      6. አደጋው ተሽከርካሪ ለተሽከርካሪ ግጭት ከሆነ በአደጋው ጊዜ ከደንበኛችሁ ተሽከርካሪ ጋር የተጋጨው
                    </p>
                    <div className="mt-1.5 space-y-1.5 pl-6">
                      <FormDottedRow label="6.1 የተሽከርካሪ ሠሌዳ ቁጥር" />
                      <FormDottedRow label="6.2 የተሽከርካሪው ባለቤት ስም" />
                      <div className="flex items-end gap-2 pl-5">
                        <span className="shrink-0">6.2.1 አድራሻ</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">ቀበሌ</span>
                        <span className="h-4 w-24 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">ስልክ ቁጥር</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                      </div>
                      <FormDottedRow label="6.3 መኪናውን ሲያሽከረክር የነበረው ሹፌር ስም" />
                      <div className="space-y-1.5 pl-5">
                        <div className="flex items-end gap-2">
                          <span className="shrink-0">6.3.1 አድራሻ</span>
                          <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                          <span className="shrink-0">ቀበሌ</span>
                          <span className="h-4 w-24 border-b border-dotted border-slate-800" />
                          <span className="shrink-0">ስልክ ቁጥር</span>
                          <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        </div>
                        <div className="flex items-end gap-2">
                          <span className="shrink-0">6.3.2 የመንጃ ፈቃድ ቁጥር</span>
                          <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                          <span className="shrink-0">የመንጃ ፈቃድ ደረጃው</span>
                          <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        </div>
                      </div>
                      <FormDottedRow label="6.4 የመድን ዋስትና የገዛበት ኢንሹራንስ ድርጅት ስም" />
                      <div className="pl-5">
                        <FormDottedRow label="6.4.1 የሦስተኛ ወገን የሰርቲፊኬት ቁጥር" />
                      </div>
                    </div>
                  </div>

                  <FormDottedRow label="7. የደንበኛችሁ ተሽከርካሪ በአደጋው ጊዜ አሳፍሮት የነበረው የሰው ብዛት" />

                  <div>
                    <FormDottedRow label="8. የደንበኛችሁ ተሽከርካሪ በአደጋው ጊዜ የነበረው የጭነት ዓይነት እና መጠን" />
                    <div className="h-6 w-full border-b border-dotted border-slate-800" />
                  </div>
                </div>
              </section>

              <div className="no-print border-t-2 border-dashed border-slate-300 pt-2 text-center text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Page 3 · Attached Police Investigation Form (Items 9–16)
              </div>

              <section className="print-page-break space-y-3 bg-white text-[13px] leading-relaxed text-slate-900">
                <div>
                  <p>9. በግጭቱ ምክንያት የሞተ ሰው ካለ:-</p>
                  <div className="mt-1.5 space-y-2 pl-6">
                    {[0, 1, 2, 3, 4].map((row) => (
                      <div key={row} className="flex items-end gap-2">
                        <span className="shrink-0">ስም</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">አድራሻ</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p>10. በአደጋው ምክንያት የአካል ጉዳት የደረሰባቸው ሰዎች ካሉ:-</p>
                  <div className="mt-1.5 space-y-2 pl-6">
                    {[0, 1, 2, 3, 4].map((row) => (
                      <div key={row} className="flex items-end gap-2">
                        <span className="shrink-0">ስም</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">አድራሻ</span>
                        <span className="h-4 flex-1 border-b border-dotted border-slate-800" />
                        <span className="shrink-0">ዕድሜ</span>
                        <span className="h-4 w-16 border-b border-dotted border-slate-800" />
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <p>11. በዚህ አደጋ በንብረት ላይ የደረሰ ጉዳት ካለ:-</p>
                  <div className="mt-1.5 space-y-1.5 pl-6">
                    <FormDottedRow label="11.1 የጉዳቱ ሁኔታ በዝርዝር" />
                    <div className="h-6 w-full border-b border-dotted border-slate-800" />
                    <div className="h-6 w-full border-b border-dotted border-slate-800" />
                    <FormDottedRow label="11.2 የተጎዳው ንብረት ባለቤት" />
                  </div>
                </div>

                <div>
                  <div className="flex items-end gap-2">
                    <span>
                      12. የትራፊክ ፖሊስ አደጋው ቦታ ደርሶ የወሰደው የቴክኒክ ምርመራ ውጤት (የተሽከርካሪው የቴክኒክ ብቃት)
                    </span>
                    <span className="h-4 min-w-[60px] flex-1 border-b border-dotted border-slate-800" />
                  </div>
                  <div className="h-6 w-full border-b border-dotted border-slate-800" />
                </div>

                <div>
                  <FormDottedRow label="13. በደረሰው አደጋ በጥፋተኝነት የተመዘገበው ማን እንደሆነ እና ስለመቀጣታቸው" />
                  <div className="h-6 w-full border-b border-dotted border-slate-800" />
                </div>

                <FormDottedRow label="14. ጉዳዩ የሚገኝበት ደረጃ" />
                <FormDottedRow label="15. ምርመራን የያዘው መርማሪ ስምና አድራሻ" />

                <div>
                  <FormDottedRow label="16. ተጨማሪ ማብራሪያ (መረጃ) ካለ" />
                  <div className="h-6 w-full border-b border-dotted border-slate-800" />
                  <div className="h-6 w-full border-b border-dotted border-slate-800" />
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function FormDottedRow({ label }: { label: string }) {
  return (
    <div className="flex items-end gap-2">
      <span className="shrink-0">{label}</span>
      <span className="h-4 min-w-[48px] flex-1 border-b border-dotted border-slate-800" />
    </div>
  );
}

function OrganizationCircularSeal({
  size = 76,
  opacity = 1,
  shortName = 'MCS',
  fullName = 'MCS',
}: {
  size?: number;
  opacity?: number;
  shortName?: string;
  fullName?: string;
}) {
  const safeShort = (shortName || 'MCS').slice(0, 10);
  const safeFull = (fullName || 'MCS').toUpperCase().slice(0, 28);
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
        stroke="#1e293b"
        strokeWidth="2.2"
      />
      <circle
        cx="60"
        cy="60"
        r="43"
        fill="none"
        stroke="#1e293b"
        strokeWidth="1.4"
      />
      <circle
        cx="60"
        cy="60"
        r="30"
        fill="none"
        stroke="#1e293b"
        strokeWidth="1.2"
      />
      <path
        d="M40 72 L40 50 Q60 36 80 50 L80 72 Q60 84 40 72 Z"
        fill="none"
        stroke="#1e293b"
        strokeWidth="2"
      />
      <text
        x="60"
        y="63"
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fill="#1e293b"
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
        fill="#1e293b"
      >
        {safeFull}
      </text>
      <text
        x="60"
        y="106"
        textAnchor="middle"
        fontSize="6.4"
        fontWeight="700"
        fill="#1e293b"
        fontFamily="serif"
      >
        MOTOR CLAIM SYSTEM
      </text>
    </svg>
  );
}
