import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Printer,
  X,
  XCircle,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  PortalUserPublic,
  PostRepairAssessmentChecklistItem,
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
import { DualCalendarDateInput } from './DualCalendarDateInput';

export const DEFAULT_POST_REPAIR_TITLE_AMHARIC = 'ከጥገና በኋላ የተሽከርካሪ ምርመራ ቅጽ';
export const DEFAULT_POST_REPAIR_TITLE_ENGLISH = 'POST-REPAIR TECHNICAL ASSESSMENT FORM';
export const DEFAULT_POST_REPAIR_REQUEST_TITLE = 'DAMAGE VEHICLE INSURANCE REQUEST FORM';
export const DEFAULT_POST_REPAIR_TO_LABEL = 'PRINCIPAL/SENIOR SURVEYOR';
export const DEFAULT_POST_REPAIR_FROM_LABEL = 'CLAIM ADMINISTRATION DEPARTMENT';
export const DEFAULT_POST_REPAIR_KIND_LABEL = 'Post-Repair Technical Assessment';
export const DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING =
  'SURVEY REPORT FOR THE ABOVE DETAILED ACCIDENT';
export const DEFAULT_POST_REPAIR_INTRO =
  'ይህ ቅጽ ጋራዡ ጥገና መጠናቀቁን ካሳወቀ በኋላ በቴክኒካል ሰርቬየር የሚሞላ የጥገና ጥራት ማረጋገጫ ቅጽ ነው።';
export const DEFAULT_POST_REPAIR_TERMS =
  'ማሳሰቢያ፡- ሁሉም የተስተካከሉ ክፍሎች በሰርቬየር ከተረጋገጡ በኋላ ደንበኛው የእርካታ ቅጽ እንዲሞላ እና የመልቀቂያ ጥያቄ እንዲዘጋጅ ይተላለፋል።';
export const DEFAULT_POST_REPAIR_CHECKLIST_LABELS = [
  '1. Replaced Parts Match Authorized Work Order & Receipts (የተቀየሩ መለዋወጫዎች ከሥራ ትዕዛዙ ጋር መመሳሰላቸው)',
  '2. Old Damaged Parts Returned / Inspected (የተቀየሩ አሮጌ መለዋወጫዎች መመለሳቸው/መታየታቸው)',
  '3. Body Alignment, Panel Gaps & Chassis Finish (የቦዲ አቀማመጥ እና የሻንሲ ጥገና ጥራት)',
  '4. Paint Color Match, Gloss & Surface Finishing (የቀለም ጥራት እና የመጨረሻ ንጽህና)',
  '5. Mechanical, Electrical, Brakes & Road Test Performance (የሞተር፣ ኤሌክትሪክ፣ ፍሬን እና የመንገድ ሙከራ)',
];

export interface PostRepairAssessmentSheetData {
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
  requestHeaderSubtitle: string;
  toRecipient: string;
  fromDepartment: string;
  accidentCauseDescription: string;
  reportRequiredForPlate: string;
  kindOfSurveyRequested: string;
  requestedByName: string;
  placeOfInspection: string;
  surveyReportHeading: string;
  introNote: string;
  termsNote: string;
  claimFileNo: string;
  workOrderId: string;
  garageName: string;
  plateNumber: string;
  insuredName: string;
  vehicleType: string;
  assessmentDate: string;
  assessmentDateFormat: CalendarDateFormat;
  checklistItems: PostRepairAssessmentChecklistItem[];
  replacedPartsVerified: boolean;
  oldPartsReturned: boolean;
  paintAndBodyQuality: 'Excellent' | 'Good' | 'Fair' | 'Unsatisfactory';
  mechanicalAndRoadTest: 'Passed' | 'Issues Found' | 'N/A';
  overallResult: 'Accepted' | 'Rejected';
  findings: string;
  correctionNote?: string;
  assessedByName: string;
  assessedByRole: string;
  branchName: string;
  claimRef: string;
}

export interface PostRepairAssessmentSubmitPayload {
  assessmentDate: string;
  assessmentDateFormat: CalendarDateFormat;
  requestHeaderSubtitle?: string;
  toRecipient?: string;
  fromDepartment?: string;
  accidentCauseDescription?: string;
  reportRequiredForPlate?: string;
  kindOfSurveyRequested?: string;
  requestedByName?: string;
  placeOfInspection?: string;
  vehicleType?: string;
  checklistItems: PostRepairAssessmentChecklistItem[];
  replacedPartsVerified: boolean;
  oldPartsReturned: boolean;
  paintAndBodyQuality: 'Excellent' | 'Good' | 'Fair' | 'Unsatisfactory';
  mechanicalAndRoadTest: 'Passed' | 'Issues Found' | 'N/A';
  overallResult: 'Accepted' | 'Rejected';
  findings: string;
  correctionNote?: string;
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

export function resolvePostRepairLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const specific = branding?.postRepairAssessmentLogoDataUrl?.trim();
  if (isSafeImageSource(specific)) return specific;
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) return siteLogo;
  return undefined;
}

export function resolvePostRepairRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const rightLogo = branding?.postRepairAssessmentRightLogoDataUrl?.trim();
  if (isSafeImageSource(rightLogo)) return rightLogo;
  return undefined;
}

export function formatPostRepairDateDisplay(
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

function splitRuledReportLines(findingsText: string, totalLines = 9): string[] {
  const raw = String(findingsText || '').trim();
  if (!raw) {
    return Array.from({ length: totalLines }, () => '');
  }
  const paragraphs = raw.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) {
      lines.push('');
      continue;
    }
    const words = clean.split(/\s+/);
    let curr = '';
    for (const word of words) {
      if ((curr + ' ' + word).trim().length > 86 && curr) {
        lines.push(curr.trim());
        curr = word;
      } else {
        curr = (curr + ' ' + word).trim();
      }
    }
    if (curr.trim()) lines.push(curr.trim());
  }
  while (lines.length < totalLines) {
    lines.push('');
  }
  return lines;
}

export function buildPostRepairAssessmentSheetData(
  claim: ExtendedClaimRecord,
  user: PortalUserPublic,
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  overrides?: Partial<PostRepairAssessmentSheetData>
): PostRepairAssessmentSheetData {
  const saved = claim.postRepairAssessment;
  const branch = branches.find((b) => b.id === claim.form.branchId);
  const companyName = branding?.organizationName || 'Ethiopian Insurance Corporation';
  const companyShort = branding?.organizationShortName || companyName || 'EIC';

  const defaultLabels =
    branding?.postRepairAssessmentChecklistItems &&
    branding.postRepairAssessmentChecklistItems.length > 0
      ? branding.postRepairAssessmentChecklistItems
      : DEFAULT_POST_REPAIR_CHECKLIST_LABELS;

  const initialChecklist: PostRepairAssessmentChecklistItem[] =
    overrides?.checklistItems ||
    (saved?.checklistItems && saved.checklistItems.length > 0
      ? saved.checklistItems
      : defaultLabels.map((label, idx) => ({
          id: `pr-${idx + 1}`,
          label,
          status: 'Satisfactory' as const,
          remarks: '',
        })));

  const resolvedDistrictHeader =
    overrides?.districtAmharicName !== undefined
      ? overrides.districtAmharicName
      : branding?.postRepairAssessmentDistrictAmharic?.trim() ||
        branch?.name ||
        claim.branchName ||
        '';

  return {
    organizationAmharicName:
      overrides?.organizationAmharicName !== undefined
        ? overrides.organizationAmharicName
        : branding?.postRepairAssessmentHeaderAmharic?.trim() ||
          branding?.organizationNameAmharic?.trim() ||
          'ETHIOPIAN INSURANCE CORPORATION',
    organizationEnglishName: overrides?.organizationEnglishName || companyName,
    organizationShortName: overrides?.organizationShortName || companyShort,
    districtAmharicName: resolvedDistrictHeader,
    headerLogoLayout:
      overrides?.headerLogoLayout ||
      (branding?.postRepairAssessmentLogoLayout === 'banner'
        ? 'banner'
        : branding?.postRepairAssessmentLogoLayout === 'centered'
        ? 'centered'
        : 'standard'),
    safeLogoUrl:
      overrides?.safeLogoUrl !== undefined
        ? overrides.safeLogoUrl
        : resolvePostRepairLeftLogoUrl(branding),
    safeRightLogoUrl:
      overrides?.safeRightLogoUrl !== undefined
        ? overrides.safeRightLogoUrl
        : resolvePostRepairRightLogoUrl(branding),
    showLogos:
      overrides?.showLogos !== undefined
        ? overrides.showLogos
        : branding?.postRepairAssessmentShowLogos !== false,
    showSignatureLine:
      overrides?.showSignatureLine !== undefined
        ? overrides.showSignatureLine
        : branding?.postRepairAssessmentShowSignatureLine !== false,
    titleAmharic:
      overrides?.titleAmharic !== undefined
        ? overrides.titleAmharic
        : branding?.postRepairAssessmentTitleAmharic?.trim() ||
          DEFAULT_POST_REPAIR_TITLE_AMHARIC,
    titleEnglish:
      overrides?.titleEnglish !== undefined
        ? overrides.titleEnglish
        : branding?.postRepairAssessmentTitleEnglish?.trim() ||
          DEFAULT_POST_REPAIR_TITLE_ENGLISH,
    requestHeaderSubtitle:
      overrides?.requestHeaderSubtitle !== undefined
        ? overrides.requestHeaderSubtitle
        : saved?.requestHeaderSubtitle ||
          branding?.postRepairAssessmentRequestTitle?.trim() ||
          DEFAULT_POST_REPAIR_REQUEST_TITLE,
    toRecipient:
      overrides?.toRecipient !== undefined
        ? overrides.toRecipient
        : saved?.toRecipient ||
          branding?.postRepairAssessmentToLabel?.trim() ||
          DEFAULT_POST_REPAIR_TO_LABEL,
    fromDepartment:
      overrides?.fromDepartment !== undefined
        ? overrides.fromDepartment
        : saved?.fromDepartment ||
          branding?.postRepairAssessmentFromLabel?.trim() ||
          DEFAULT_POST_REPAIR_FROM_LABEL,
    accidentCauseDescription:
      overrides?.accidentCauseDescription !== undefined
        ? overrides.accidentCauseDescription
        : saved?.accidentCauseDescription ||
          claim.form.accidentDescription ||
          'Collision',
    reportRequiredForPlate:
      overrides?.reportRequiredForPlate !== undefined
        ? overrides.reportRequiredForPlate
        : saved?.reportRequiredForPlate || claim.form.plateNumber || '—',
    kindOfSurveyRequested:
      overrides?.kindOfSurveyRequested !== undefined
        ? overrides.kindOfSurveyRequested
        : saved?.kindOfSurveyRequested ||
          branding?.postRepairAssessmentKindLabel?.trim() ||
          DEFAULT_POST_REPAIR_KIND_LABEL,
    requestedByName:
      overrides?.requestedByName !== undefined
        ? overrides.requestedByName
        : saved?.requestedByName ||
          claim.assessmentRequestPreparedBy ||
          claim.assignedAdjuster ||
          user.fullName ||
          '—',
    placeOfInspection:
      overrides?.placeOfInspection !== undefined
        ? overrides.placeOfInspection
        : saved?.placeOfInspection ||
          claim.workOrder?.garageName ||
          claim.form.accidentPlace ||
          '—',
    surveyReportHeading:
      overrides?.surveyReportHeading !== undefined
        ? overrides.surveyReportHeading
        : branding?.postRepairAssessmentSurveyReportHeading?.trim() ||
          DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING,
    introNote:
      overrides?.introNote !== undefined
        ? overrides.introNote
        : branding?.postRepairAssessmentIntroNote ?? DEFAULT_POST_REPAIR_INTRO,
    termsNote:
      overrides?.termsNote !== undefined
        ? overrides.termsNote
        : branding?.postRepairAssessmentTermsNote ?? DEFAULT_POST_REPAIR_TERMS,
    claimFileNo:
      overrides?.claimFileNo || claim.claimNumber || claim.referenceNumber,
    workOrderId: overrides?.workOrderId || claim.workOrder?.id || '—',
    garageName:
      overrides?.garageName ||
      claim.workOrder?.garageName ||
      claim.jointDealerName ||
      '—',
    plateNumber: overrides?.plateNumber || claim.form.plateNumber || '—',
    insuredName:
      overrides?.insuredName ||
      resolveInsuredNames(claim.form).englishFirst ||
      claim.form.insuredName ||
      '—',
    vehicleType:
      overrides?.vehicleType || saved?.vehicleType || claim.form.vehicleMake || '—',
    assessmentDate:
      overrides?.assessmentDate ||
      saved?.assessmentDate ||
      new Date().toISOString().slice(0, 10),
    assessmentDateFormat: normalizeCalendarDateFormat(
      overrides?.assessmentDateFormat ??
        saved?.assessmentDateFormat ??
        branding?.postRepairAssessmentDateFormat,
      'ec'
    ),
    checklistItems: initialChecklist,
    replacedPartsVerified:
      overrides?.replacedPartsVerified ?? saved?.replacedPartsVerified ?? true,
    oldPartsReturned:
      overrides?.oldPartsReturned ?? saved?.oldPartsReturned ?? true,
    paintAndBodyQuality:
      overrides?.paintAndBodyQuality ||
      saved?.paintAndBodyQuality ||
      'Good',
    mechanicalAndRoadTest:
      overrides?.mechanicalAndRoadTest ||
      saved?.mechanicalAndRoadTest ||
      'Passed',
    overallResult:
      overrides?.overallResult || saved?.overallResult || 'Accepted',
    findings:
      overrides?.findings ??
      saved?.findings ??
      'All repair items inspected against authorized work order and post-repair technical standards.',
    correctionNote: overrides?.correctionNote ?? saved?.correctionNote ?? '',
    assessedByName: overrides?.assessedByName || saved?.assessedByName || user.fullName,
    assessedByRole: overrides?.assessedByRole || saved?.assessedByRole || 'Surveyor',
    branchName: overrides?.branchName || branch?.name || claim.branchName,
    claimRef: overrides?.claimRef || claim.referenceNumber,
  };
}

export function buildPostRepairAssessmentPdfHtml(
  data: PostRepairAssessmentSheetData
): string {
  const esc = escapePdfHtml;
  const orgPrimary =
    data.organizationEnglishName &&
    data.organizationEnglishName !== 'MCS'
      ? data.organizationEnglishName.toUpperCase()
      : 'ETHIOPIAN INSURANCE CORPORATION';
  const orgAmharic = data.organizationAmharicName?.trim() || '';
  const districtDisplay = (data.districtAmharicName?.trim() || data.branchName || '').toUpperCase();
  const formattedDate = formatPostRepairDateDisplay(
    data.assessmentDate,
    data.assessmentDateFormat
  );

  const leftLogoHtml =
    data.showLogos && data.safeLogoUrl
      ? `<img src="${esc(data.safeLogoUrl)}" alt="Logo" style="width:68px;height:68px;object-fit:contain;display:block;" />`
      : '';
  const rightLogoHtml =
    data.showLogos && data.safeRightLogoUrl
      ? `<img src="${esc(data.safeRightLogoUrl)}" alt="Emblem" style="width:76px;height:68px;object-fit:contain;display:block;" />`
      : '';

  const headerHtml =
    data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos
      ? `<div style="text-align:center;padding-bottom:6px;">
          <img src="${esc(data.safeLogoUrl)}" alt="Banner" style="width:100%;max-height:92px;object-fit:contain;display:block;margin:0 auto;" />
          ${
            districtDisplay
              ? `<div style="margin-top:6px;font-size:13.5px;font-weight:700;letter-spacing:0.04em;color:#0f172a;">${esc(
                  districtDisplay
                )}</div>`
              : ''
          }
          <div style="margin-top:4px;font-size:13.5px;font-weight:700;letter-spacing:0.04em;color:#0f172a;">${esc(
            data.requestHeaderSubtitle || DEFAULT_POST_REPAIR_REQUEST_TITLE
          )}</div>
        </div>`
      : `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="width:82px;">${leftLogoHtml}</div>
          <div style="flex:1;text-align:center;">
            ${
              orgAmharic && orgAmharic.toUpperCase() !== orgPrimary
                ? `<div style="font-size:13.5px;font-weight:700;color:#0f172a;">${esc(
                    orgAmharic
                  )}</div>`
                : ''
            }
            <div style="font-size:15.5px;font-weight:700;letter-spacing:0.04em;color:#0f172a;margin-top:2px;">${esc(
              orgPrimary
            )}</div>
            ${
              districtDisplay
                ? `<div style="margin-top:6px;font-size:13px;font-weight:700;letter-spacing:0.03em;color:#0f172a;">${esc(
                    districtDisplay
                  )}</div>`
                : ''
            }
            <div style="margin-top:6px;font-size:13.5px;font-weight:700;letter-spacing:0.04em;color:#0f172a;">${esc(
              data.requestHeaderSubtitle || DEFAULT_POST_REPAIR_REQUEST_TITLE
            )}</div>
          </div>
          <div style="width:82px;display:flex;justify-content:flex-end;">${rightLogoHtml}</div>
        </div>`;

  const requestRows: Array<[string, string]> = [
    ['TO:-', data.toRecipient || DEFAULT_POST_REPAIR_TO_LABEL],
    ['FROM:-', data.fromDepartment || DEFAULT_POST_REPAIR_FROM_LABEL],
    ['INSURED:-', data.insuredName || '—'],
    ['CLAIM No:-', data.claimFileNo || '—'],
    ['PLATE NO.:-', data.plateNumber || '—'],
    ['DESCRIPTION AND CAUSE OF ACCIDENT:-', data.accidentCauseDescription || '—'],
    ['REPORT REQUIRES FOR (PLATE No.):-', data.reportRequiredForPlate || data.plateNumber || '—'],
    ['KIND OF SURVEY REQUESTED:-', data.kindOfSurveyRequested || DEFAULT_POST_REPAIR_KIND_LABEL],
    ['REQUESTED BY', data.requestedByName || '—'],
    ['PLACE OF INSPECTION', data.placeOfInspection || data.garageName || '—'],
  ];

  const requestRowsHtml = requestRows
    .map(
      ([label, val]) => `
      <tr>
        <td style="padding:4px 10px 4px 0;width:44%;font-weight:700;vertical-align:top;color:#0f172a;font-size:11.5px;">${esc(
          label
        )}</td>
        <td style="padding:4px 0;font-weight:600;color:#0f172a;font-size:12px;">${esc(
          val
        )}</td>
      </tr>`
    )
    .join('');

  const ruledLines = splitRuledReportLines(
    data.overallResult === 'Rejected' && data.correctionNote
      ? `${data.findings}\nRequired Corrections: ${data.correctionNote}`
      : data.findings,
    8
  );
  const ruledLinesHtml = ruledLines
    .map(
      (line) => `
      <div style="border-bottom:1px solid #334155;min-height:20px;padding-top:3px;font-size:11.5px;color:#0f172a;">
        ${line ? esc(line) : '&nbsp;'}
      </div>`
    )
    .join('');

  const rowsHtml = data.checklistItems
    .map(
      (item, idx) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:4px 7px;text-align:center;width:28px;">${
          idx + 1
        }</td>
        <td style="border:1px solid #cbd5e1;padding:4px 7px;">${esc(item.label)}</td>
        <td style="border:1px solid #cbd5e1;padding:4px 7px;font-weight:700;text-align:center;width:118px;color:${
          item.status === 'Satisfactory'
            ? '#065f46'
            : item.status === 'Needs Correction'
            ? '#9f1239'
            : '#475569'
        };">${esc(item.status)}</td>
        <td style="border:1px solid #cbd5e1;padding:4px 7px;width:130px;">${esc(
          item.remarks || '—'
        )}</td>
      </tr>`
    )
    .join('');

  return `
    <div style="color:#0f172a;background:#ffffff;padding:18px 26px 24px;font-family:'DM Sans','Noto Sans Ethiopic',sans-serif;">
      ${headerHtml}

      <div style="margin-top:8px;text-align:center;border-bottom:1.5px solid #0f172a;padding-bottom:6px;">
        <span style="font-size:12px;font-weight:700;color:#334155;">${esc(
          data.titleAmharic || DEFAULT_POST_REPAIR_TITLE_AMHARIC
        )} · ${esc(data.titleEnglish || DEFAULT_POST_REPAIR_TITLE_ENGLISH)}</span>
      </div>

      <div style="margin-top:10px;display:flex;justify-content:flex-end;">
        <div style="min-width:210px;font-size:12px;line-height:1.7;">
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <strong>DATE</strong>
            <span style="font-weight:600;">${esc(formattedDate)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:12px;">
            <strong>REF.NO</strong>
            <span style="font-weight:700;">${esc(data.claimFileNo)}</span>
          </div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:8px;">
        <tbody>${requestRowsHtml}</tbody>
      </table>

      <div style="margin-top:14px;border-top:1.5px solid #0f172a;padding-top:8px;">
        <div style="font-size:12.5px;font-weight:700;letter-spacing:0.03em;color:#0f172a;">
          ${esc(data.surveyReportHeading || DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING)}
        </div>
        <div style="margin-top:6px;display:flex;align-items:baseline;gap:10px;font-size:12px;">
          <strong style="white-space:nowrap;">TYPE OF VEHICLE</strong>
          <span style="flex:1;border-bottom:1px solid #0f172a;padding:0 6px;font-weight:600;">${esc(
            data.vehicleType || '—'
          )}</span>
        </div>
        <div style="margin-top:6px;">${ruledLinesHtml}</div>
      </div>

      <div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;border:1px solid #cbd5e1;background:#f8fafc;padding:7px 10px;font-size:11px;">
        <div><strong>Replaced Parts Verified:</strong> ${
          data.replacedPartsVerified ? 'Yes' : 'No'
        }</div>
        <div><strong>Old Parts Returned:</strong> ${
          data.oldPartsReturned ? 'Yes' : 'No'
        }</div>
        <div><strong>Paint &amp; Body Finish:</strong> ${esc(data.paintAndBodyQuality)}</div>
        <div><strong>Mechanical &amp; Road Test:</strong> ${esc(
          data.mechanicalAndRoadTest
        )}</div>
        <div style="grid-column:1 / -1;"><strong>Overall Decision:</strong> <span style="font-weight:700;color:${
          data.overallResult === 'Accepted' ? '#065f46' : '#9f1239'
        };">${esc(
    data.overallResult === 'Accepted'
      ? 'PASSED / ACCEPTED FOR CLIENT HANDOVER'
      : 'REJECTED — CORRECTIONS REQUIRED'
  )}</span></div>
      </div>

      ${
        data.checklistItems.length > 0
          ? `<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:10.5px;">
              <thead>
                <tr style="background:#f1f5f9;">
                  <th style="border:1px solid #cbd5e1;padding:4px 7px;">#</th>
                  <th style="border:1px solid #cbd5e1;padding:4px 7px;text-align:left;">Verification Checkpoint</th>
                  <th style="border:1px solid #cbd5e1;padding:4px 7px;">Result</th>
                  <th style="border:1px solid #cbd5e1;padding:4px 7px;text-align:left;">Remarks</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>`
          : ''
      }

      ${
        data.termsNote
          ? `<p style="margin-top:8px;font-size:10.5px;color:#475569;line-height:1.4;">${esc(
              data.termsNote
            )}</p>`
          : ''
      }

      ${
        data.showSignatureLine
          ? `<div style="margin-top:26px;display:flex;justify-content:space-between;gap:24px;">
              <div style="min-width:210px;border-top:1px solid #334155;padding-top:5px;font-size:11px;">
                <div style="font-weight:700;">${esc(data.assessedByName)}</div>
                <div style="color:#475569;">${esc(data.assessedByRole)} · ${esc(
              data.branchName
            )}</div>
              </div>
              <div style="min-width:210px;border-top:1px solid #334155;padding-top:5px;font-size:11px;">
                <div style="font-weight:700;">Garage Representative Confirmation</div>
                <div style="color:#475569;">${esc(data.garageName)}</div>
              </div>
            </div>`
          : ''
      }
    </div>
  `;
}

export async function downloadPostRepairAssessmentPdf(
  data: PostRepairAssessmentSheetData
): Promise<void> {
  const html = buildPostRepairAssessmentPdfHtml(data);
  const fileSlug = (data.claimFileNo || data.claimRef || 'Post_Repair').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  await downloadMarkupAsPdf(html, `Post_Repair_Assessment_${fileSlug}.pdf`);
}

export function PostRepairAssessmentHeaderBlock({
  data,
  compact = false,
}: {
  data: PostRepairAssessmentSheetData;
  compact?: boolean;
}) {
  const orgPrimary =
    data.organizationEnglishName &&
    data.organizationEnglishName !== 'MCS'
      ? data.organizationEnglishName.toUpperCase()
      : 'ETHIOPIAN INSURANCE CORPORATION';
  const orgAmharic = data.organizationAmharicName?.trim() || '';
  const districtDisplay = (data.districtAmharicName?.trim() || data.branchName || '').toUpperCase();
  const logoSizeClass = compact ? 'h-10 w-10' : 'h-14 w-14';
  const rightLogoClass = compact ? 'h-9 w-11' : 'h-14 w-16';

  if (data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos) {
    return (
      <header className="pb-2 text-center">
        <img
          src={data.safeLogoUrl}
          alt="Header Banner"
          className={`mx-auto w-full object-contain ${compact ? 'max-h-14' : 'max-h-24'}`}
        />
        {districtDisplay && (
          <p className="mt-1.5 text-sm font-bold tracking-wide text-slate-900">
            {districtDisplay}
          </p>
        )}
        <p className="mt-1 text-xs font-bold tracking-wide text-slate-900">
          {data.requestHeaderSubtitle || DEFAULT_POST_REPAIR_REQUEST_TITLE}
        </p>
      </header>
    );
  }

  return (
    <header className="flex items-center justify-between gap-3">
      <div className={`flex shrink-0 items-center ${compact ? 'w-11' : 'w-16'}`}>
        {data.showLogos && data.safeLogoUrl && (
          <img src={data.safeLogoUrl} alt="Logo" className={`${logoSizeClass} object-contain`} />
        )}
      </div>
      <div className="min-w-0 flex-1 text-center">
        {orgAmharic && orgAmharic.toUpperCase() !== orgPrimary && (
          <p className={`font-bold text-slate-900 ${compact ? 'text-[11px]' : 'text-sm'}`}>
            {orgAmharic}
          </p>
        )}
        <h1
          className={`font-bold tracking-wide text-slate-900 ${
            compact ? 'text-xs' : 'text-[16px]'
          }`}
        >
          {orgPrimary}
        </h1>
        {districtDisplay && (
          <p
            className={`mt-1 font-bold tracking-wide text-slate-900 ${
              compact ? 'text-[11px]' : 'text-sm'
            }`}
          >
            {districtDisplay}
          </p>
        )}
        <p
          className={`mt-1 font-bold tracking-wide text-slate-900 ${
            compact ? 'text-[11px]' : 'text-sm'
          }`}
        >
          {data.requestHeaderSubtitle || DEFAULT_POST_REPAIR_REQUEST_TITLE}
        </p>
      </div>
      <div className={`flex shrink-0 items-center justify-end ${compact ? 'w-11' : 'w-16'}`}>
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

interface PostRepairAssessmentModalProps {
  open: boolean;
  data: PostRepairAssessmentSheetData;
  canFill: boolean;
  initialMode?: 'fill' | 'document' | 'pdf';
  onSubmitAssessment?: (payload: PostRepairAssessmentSubmitPayload) => Promise<boolean | void> | void;
  onClose: () => void;
}

export function PostRepairAssessmentModal({
  open,
  data,
  canFill,
  initialMode = 'fill',
  onSubmitAssessment,
  onClose,
}: PostRepairAssessmentModalProps) {
  const [viewMode, setViewMode] = useState<'fill' | 'document' | 'pdf'>(
    canFill ? initialMode : initialMode === 'fill' ? 'document' : initialMode
  );
  const [assessmentDate, setAssessmentDate] = useState(data.assessmentDate);
  const [assessmentDateFormat, setAssessmentDateFormat] = useState<CalendarDateFormat>(
    data.assessmentDateFormat
  );
  const [toRecipient, setToRecipient] = useState(data.toRecipient);
  const [fromDepartment, setFromDepartment] = useState(data.fromDepartment);
  const [accidentCauseDescription, setAccidentCauseDescription] = useState(
    data.accidentCauseDescription
  );
  const [reportRequiredForPlate, setReportRequiredForPlate] = useState(
    data.reportRequiredForPlate
  );
  const [kindOfSurveyRequested, setKindOfSurveyRequested] = useState(
    data.kindOfSurveyRequested
  );
  const [requestedByName, setRequestedByName] = useState(data.requestedByName);
  const [placeOfInspection, setPlaceOfInspection] = useState(data.placeOfInspection);
  const [vehicleType, setVehicleType] = useState(data.vehicleType);
  const [checklistItems, setChecklistItems] = useState<PostRepairAssessmentChecklistItem[]>(
    data.checklistItems
  );
  const [replacedPartsVerified, setReplacedPartsVerified] = useState(
    data.replacedPartsVerified
  );
  const [oldPartsReturned, setOldPartsReturned] = useState(data.oldPartsReturned);
  const [paintAndBodyQuality, setPaintAndBodyQuality] = useState<
    'Excellent' | 'Good' | 'Fair' | 'Unsatisfactory'
  >(data.paintAndBodyQuality);
  const [mechanicalAndRoadTest, setMechanicalAndRoadTest] = useState<
    'Passed' | 'Issues Found' | 'N/A'
  >(data.mechanicalAndRoadTest);
  const [overallResult, setOverallResult] = useState<'Accepted' | 'Rejected'>(
    data.overallResult
  );
  const [findings, setFindings] = useState(data.findings);
  const [correctionNote, setCorrectionNote] = useState(data.correctionNote || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);

  useEffect(() => {
    if (open) {
      setViewMode(
        canFill ? initialMode : initialMode === 'fill' ? 'document' : initialMode
      );
      setAssessmentDate(data.assessmentDate);
      setAssessmentDateFormat(data.assessmentDateFormat);
      setToRecipient(data.toRecipient);
      setFromDepartment(data.fromDepartment);
      setAccidentCauseDescription(data.accidentCauseDescription);
      setReportRequiredForPlate(data.reportRequiredForPlate);
      setKindOfSurveyRequested(data.kindOfSurveyRequested);
      setRequestedByName(data.requestedByName);
      setPlaceOfInspection(data.placeOfInspection);
      setVehicleType(data.vehicleType);
      setChecklistItems(data.checklistItems);
      setReplacedPartsVerified(data.replacedPartsVerified);
      setOldPartsReturned(data.oldPartsReturned);
      setPaintAndBodyQuality(data.paintAndBodyQuality);
      setMechanicalAndRoadTest(data.mechanicalAndRoadTest);
      setOverallResult(data.overallResult);
      setFindings(data.findings);
      setCorrectionNote(data.correctionNote || '');
      setErrorMsg('');
    }
  }, [open, canFill, initialMode, data]);

  const effectiveData: PostRepairAssessmentSheetData = {
    ...data,
    assessmentDate,
    assessmentDateFormat,
    toRecipient,
    fromDepartment,
    accidentCauseDescription,
    reportRequiredForPlate,
    kindOfSurveyRequested,
    requestedByName,
    placeOfInspection,
    vehicleType,
    checklistItems,
    replacedPartsVerified,
    oldPartsReturned,
    paintAndBodyQuality,
    mechanicalAndRoadTest,
    overallResult,
    findings,
    correctionNote,
  };

  useEffect(() => {
    if (!open || viewMode !== 'pdf') {
      setPdfPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    let cancelled = false;
    let urlRef: string | null = null;
    setGeneratingPreview(true);
    createMarkupPdfBlobUrl(buildPostRepairAssessmentPdfHtml(effectiveData))
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        urlRef = url;
        setPdfPreviewUrl(url);
      })
      .finally(() => {
        if (!cancelled) setGeneratingPreview(false);
      });
    return () => {
      cancelled = true;
      if (urlRef && urlRef.startsWith('blob:')) URL.revokeObjectURL(urlRef);
    };
  }, [
    open,
    viewMode,
    assessmentDate,
    assessmentDateFormat,
    toRecipient,
    fromDepartment,
    accidentCauseDescription,
    reportRequiredForPlate,
    kindOfSurveyRequested,
    requestedByName,
    placeOfInspection,
    vehicleType,
    replacedPartsVerified,
    oldPartsReturned,
    paintAndBodyQuality,
    mechanicalAndRoadTest,
    overallResult,
    findings,
    correctionNote,
    checklistItems,
  ]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!findings.trim()) {
      setErrorMsg('Please enter technical inspection findings before submitting.');
      return;
    }
    if (overallResult === 'Rejected' && !correctionNote.trim()) {
      setErrorMsg('Please specify the required corrections when rejecting post-repair quality.');
      return;
    }
    if (!onSubmitAssessment) return;
    setSubmitting(true);
    try {
      const ok = await onSubmitAssessment({
        assessmentDate,
        assessmentDateFormat,
        requestHeaderSubtitle: data.requestHeaderSubtitle,
        toRecipient: toRecipient.trim(),
        fromDepartment: fromDepartment.trim(),
        accidentCauseDescription: accidentCauseDescription.trim(),
        reportRequiredForPlate: reportRequiredForPlate.trim(),
        kindOfSurveyRequested: kindOfSurveyRequested.trim(),
        requestedByName: requestedByName.trim(),
        placeOfInspection: placeOfInspection.trim(),
        vehicleType: vehicleType.trim(),
        checklistItems,
        replacedPartsVerified,
        oldPartsReturned,
        paintAndBodyQuality,
        mechanicalAndRoadTest,
        overallResult,
        findings: findings.trim(),
        correctionNote: overallResult === 'Rejected' ? correctionNote.trim() : undefined,
      });
      if (ok !== false) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrint = () => {
    setViewMode('document');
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
      await downloadPostRepairAssessmentPdf(effectiveData);
    } finally {
      setDownloading(false);
    }
  };

  const formattedDate = formatPostRepairDateDisplay(
    effectiveData.assessmentDate,
    effectiveData.assessmentDateFormat
  );
  const ruledLines = splitRuledReportLines(
    effectiveData.overallResult === 'Rejected' && effectiveData.correctionNote
      ? `${effectiveData.findings}\nRequired Corrections: ${effectiveData.correctionNote}`
      : effectiveData.findings,
    8
  );

  const requestRows: Array<[string, string]> = [
    ['TO:-', effectiveData.toRecipient || DEFAULT_POST_REPAIR_TO_LABEL],
    ['FROM:-', effectiveData.fromDepartment || DEFAULT_POST_REPAIR_FROM_LABEL],
    ['INSURED:-', effectiveData.insuredName || '—'],
    ['CLAIM No:-', effectiveData.claimFileNo || '—'],
    ['PLATE NO.:-', effectiveData.plateNumber || '—'],
    ['DESCRIPTION AND CAUSE OF ACCIDENT:-', effectiveData.accidentCauseDescription || '—'],
    ['REPORT REQUIRES FOR (PLATE No.):-', effectiveData.reportRequiredForPlate || effectiveData.plateNumber || '—'],
    ['KIND OF SURVEY REQUESTED:-', effectiveData.kindOfSurveyRequested || DEFAULT_POST_REPAIR_KIND_LABEL],
    ['REQUESTED BY', effectiveData.requestedByName || '—'],
    ['PLACE OF INSPECTION', effectiveData.placeOfInspection || effectiveData.garageName || '—'],
  ];

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Post-Repair Technical Assessment Form"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[900px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-emerald-800" />
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Surveyor Post-Repair Assessment Form ({effectiveData.titleAmharic})
              </p>
              <p className="text-[11px] text-slate-600">
                {effectiveData.claimFileNo} · {effectiveData.plateNumber} · {effectiveData.garageName}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
              {canFill && (
                <button
                  type="button"
                  onClick={() => setViewMode('fill')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    viewMode === 'fill'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Surveyor Fill Form
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewMode('document')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  viewMode === 'document'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Document Sheet
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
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
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? 'PDF...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              Close
            </button>
          </div>
        </div>

        {viewMode === 'fill' && canFill && (
          <form onSubmit={handleSubmit} className="no-print space-y-5">
            {errorMsg && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  TO:-
                </label>
                <input
                  type="text"
                  value={toRecipient}
                  onChange={(e) => setToRecipient(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  FROM:-
                </label>
                <input
                  type="text"
                  value={fromDepartment}
                  onChange={(e) => setFromDepartment(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  DESCRIPTION AND CAUSE OF ACCIDENT:-
                </label>
                <input
                  type="text"
                  value={accidentCauseDescription}
                  onChange={(e) => setAccidentCauseDescription(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  REPORT REQUIRES FOR (PLATE No.):-
                </label>
                <input
                  type="text"
                  value={reportRequiredForPlate}
                  onChange={(e) => setReportRequiredForPlate(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  KIND OF SURVEY REQUESTED:-
                </label>
                <input
                  type="text"
                  value={kindOfSurveyRequested}
                  onChange={(e) => setKindOfSurveyRequested(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  REQUESTED BY
                </label>
                <input
                  type="text"
                  value={requestedByName}
                  onChange={(e) => setRequestedByName(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  PLACE OF INSPECTION
                </label>
                <input
                  type="text"
                  value={placeOfInspection}
                  onChange={(e) => setPlaceOfInspection(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  TYPE OF VEHICLE
                </label>
                <input
                  type="text"
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800">
                    Inspection Date
                  </label>
                  <select
                    value={assessmentDateFormat}
                    onChange={(e) =>
                      setAssessmentDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px]"
                  >
                    <option value="ec">Ethiopian Calendar</option>
                    <option value="both">Both (GC &amp; EC)</option>
                    <option value="gc">Gregorian (GC)</option>
                  </select>
                </div>
                <div className="mt-1">
                  <DualCalendarDateInput
                    id="post-repair-date"
                    compact
                    value={extractIsoDatePart(assessmentDate)}
                    onChange={setAssessmentDate}
                    ariaLabelPrefix="Post-Repair Inspection Date"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <label className="flex items-center gap-2 font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={replacedPartsVerified}
                    onChange={(e) => setReplacedPartsVerified(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                  />
                  Replaced Parts Verified
                </label>
                <label className="flex items-center gap-2 font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={oldPartsReturned}
                    onChange={(e) => setOldPartsReturned(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                  />
                  Old Parts Returned
                </label>
                <div>
                  <span className="block text-[11px] font-medium text-slate-600">
                    Paint &amp; Body Quality
                  </span>
                  <select
                    value={paintAndBodyQuality}
                    onChange={(e) =>
                      setPaintAndBodyQuality(
                        e.target.value as 'Excellent' | 'Good' | 'Fair' | 'Unsatisfactory'
                      )
                    }
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="Excellent">Excellent</option>
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                    <option value="Unsatisfactory">Unsatisfactory</option>
                  </select>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-slate-600">
                    Mechanical &amp; Road Test
                  </span>
                  <select
                    value={mechanicalAndRoadTest}
                    onChange={(e) =>
                      setMechanicalAndRoadTest(
                        e.target.value as 'Passed' | 'Issues Found' | 'N/A'
                      )
                    }
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="Passed">Passed</option>
                    <option value="Issues Found">Issues Found</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Technical Inspection Checkpoint</th>
                    <th className="px-3 py-2">Result</th>
                    <th className="px-3 py-2">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {checklistItems.map((item, idx) => (
                    <tr key={`${item.label}-${idx}`}>
                      <td className="px-3 py-2 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2 font-medium text-slate-800">{item.label}</td>
                      <td className="px-3 py-2">
                        <select
                          value={item.status}
                          onChange={(e) => {
                            const val = e.target.value as PostRepairAssessmentChecklistItem['status'];
                            setChecklistItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, status: val } : row))
                            );
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                        >
                          <option value="Satisfactory">Satisfactory</option>
                          <option value="Needs Correction">Needs Correction</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={item.remarks || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setChecklistItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, remarks: val } : row))
                            );
                          }}
                          placeholder="Optional note"
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800">
                Overall Post-Repair Technical Verdict
              </label>
              <div className="mt-1.5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setOverallResult('Accepted')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold ${
                    overallResult === 'Accepted'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  Passed — Forward to Client Satisfaction Form
                </button>
                <button
                  type="button"
                  onClick={() => setOverallResult('Rejected')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold ${
                    overallResult === 'Rejected'
                      ? 'border-rose-700 bg-rose-50 text-rose-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <XCircle className="h-4 w-4 text-rose-700" />
                  Rejected — Return to Garage for Corrections
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800">
                SURVEY REPORT FOR THE ABOVE DETAILED ACCIDENT (Findings Summary) *
              </label>
              <textarea
                rows={3}
                value={findings}
                onChange={(e) => setFindings(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                placeholder="Summarize parts verification, body alignment, paint finish, and road test results..."
              />
            </div>

            {overallResult === 'Rejected' && (
              <div>
                <label className="block text-xs font-semibold text-rose-900">
                  Correction Instructions for Garage *
                </label>
                <textarea
                  rows={2}
                  value={correctionNote}
                  onChange={(e) => setCorrectionNote(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-rose-300 bg-rose-50/40 px-3 py-2 text-xs text-slate-900 focus:border-rose-700 focus:outline-none"
                  placeholder="List specific items the garage must rework before re-inspection..."
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Post-Repair Assessment Form'}
              </button>
            </div>
          </form>
        )}

        {viewMode === 'pdf' && (
          <div className="no-print">
            {generatingPreview ? (
              <div className="flex h-[70vh] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600">
                Rendering A4 PDF format preview...
              </div>
            ) : pdfPreviewUrl ? (
              <iframe
                title="Post-Repair Assessment PDF Preview"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <article
          className={`bg-white px-4 py-5 text-slate-900 ${
            viewMode === 'document' ? 'block' : 'hidden print:block'
          }`}
        >
          <PostRepairAssessmentHeaderBlock data={effectiveData} />

          <div className="mt-2.5 border-b-2 border-slate-900 pb-2 text-center">
            <p className="text-xs font-bold text-slate-700">
              {effectiveData.titleAmharic || DEFAULT_POST_REPAIR_TITLE_AMHARIC} ·{' '}
              {effectiveData.titleEnglish || DEFAULT_POST_REPAIR_TITLE_ENGLISH}
            </p>
          </div>

          <div className="mt-3 flex justify-end">
            <div className="min-w-[210px] space-y-1 text-xs">
              <div className="flex justify-between gap-4">
                <span className="font-bold">DATE</span>
                <span className="font-mono font-semibold tabular-nums">{formattedDate}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="font-bold">REF.NO</span>
                <span className="font-mono font-bold tabular-nums">
                  {effectiveData.claimFileNo}
                </span>
              </div>
            </div>
          </div>

          <table className="mt-2 w-full border-collapse text-xs">
            <tbody>
              {requestRows.map(([label, val]) => (
                <tr key={label}>
                  <td className="w-[44%] py-1.5 pr-3 align-top font-bold text-slate-900">
                    {label}
                  </td>
                  <td className="py-1.5 font-semibold text-slate-900">{val}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 border-t-2 border-slate-900 pt-2.5">
            <h3 className="text-xs font-bold tracking-wide text-slate-900">
              {effectiveData.surveyReportHeading ||
                DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING}
            </h3>
            <div className="mt-2 flex items-baseline gap-2.5 text-xs">
              <span className="font-bold whitespace-nowrap">TYPE OF VEHICLE</span>
              <span className="flex-1 border-b border-slate-900 px-2 font-semibold">
                {effectiveData.vehicleType || '—'}
              </span>
            </div>
            <div className="mt-1.5 space-y-1">
              {ruledLines.map((line, idx) => (
                <div
                  key={idx}
                  className="min-h-[21px] border-b border-slate-700 pt-1 text-xs text-slate-900"
                >
                  {line || '\u00A0'}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded border border-slate-300 bg-slate-50 p-2.5 text-[11px]">
            <p>
              <span className="font-bold">Replaced Parts Verified:</span>{' '}
              {effectiveData.replacedPartsVerified ? 'Yes' : 'No'}
            </p>
            <p>
              <span className="font-bold">Old Parts Returned:</span>{' '}
              {effectiveData.oldPartsReturned ? 'Yes' : 'No'}
            </p>
            <p>
              <span className="font-bold">Paint &amp; Body Finish:</span>{' '}
              {effectiveData.paintAndBodyQuality}
            </p>
            <p>
              <span className="font-bold">Mechanical &amp; Road Test:</span>{' '}
              {effectiveData.mechanicalAndRoadTest}
            </p>
            <p className="col-span-2">
              <span className="font-bold">Overall Decision:</span>{' '}
              <span
                className={`font-bold ${
                  effectiveData.overallResult === 'Accepted'
                    ? 'text-emerald-800'
                    : 'text-rose-800'
                }`}
              >
                {effectiveData.overallResult === 'Accepted'
                  ? 'Accepted / Passed for Client Handover'
                  : 'Rejected — Corrections Required'}
              </span>
            </p>
          </div>

          {effectiveData.checklistItems.length > 0 && (
            <table className="mt-3 w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 px-2 py-1">#</th>
                  <th className="border border-slate-300 px-2 py-1 text-left">
                    Verification Checkpoint
                  </th>
                  <th className="border border-slate-300 px-2 py-1">Status</th>
                  <th className="border border-slate-300 px-2 py-1 text-left">
                    Remarks
                  </th>
                </tr>
              </thead>
              <tbody>
                {effectiveData.checklistItems.map((item, idx) => (
                  <tr key={`sheet-${idx}`}>
                    <td className="border border-slate-300 px-2 py-1 text-center font-mono">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">{item.label}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-semibold">
                      {item.status}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">
                      {item.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {effectiveData.termsNote && (
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600">
              {effectiveData.termsNote}
            </p>
          )}

          {effectiveData.showSignatureLine && (
            <div className="mt-8 flex flex-wrap justify-between gap-6">
              <div className="min-w-[220px] border-t border-slate-700 pt-1.5 text-xs">
                <p className="font-bold">{effectiveData.assessedByName}</p>
                <p className="text-[11px] text-slate-600">
                  {effectiveData.assessedByRole} · {effectiveData.branchName}
                </p>
              </div>
              <div className="min-w-[220px] border-t border-slate-700 pt-1.5 text-xs">
                <p className="font-bold">Garage Representative</p>
                <p className="text-[11px] text-slate-600">{effectiveData.garageName}</p>
              </div>
            </div>
          )}
        </article>
      </div>
    </div>,
    document.body
  );
}
