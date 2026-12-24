import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Eye, FileText, Printer, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ClientSatisfactionFormRecord,
  ExtendedClaimRecord,
  SatisfactionRating,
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

export const DEFAULT_SATISFACTION_TITLE_AMHARIC = 'የመልካም ሥራ አፈፃፀም መተማመኛ';
export const DEFAULT_SATISFACTION_TITLE_ENGLISH = 'Ethiopian Insurance Corporation';
export const DEFAULT_SATISFACTION_SUBTITLE_LINE1 = 'የመልካም ሥራ አፈፃፀም';
export const DEFAULT_SATISFACTION_SUBTITLE_LINE2 = 'መተማመኛ';
export const DEFAULT_SATISFACTION_INTRO =
  'ከዚህ በታች የተጠቀሰው የሰሌዳ ቁጥር {{plateNumber}} ንብረትነቱ {{insuredName}} የሆነ መኪና በ{{garageName}} ጋራዥ ተጠግኖ የተረከብኩት ስለሆነ የኢትዮጵያ መድን ድርጅትን በዚህ አደጋ ምክንያት ማንኛውንም ካሣ የማልጠይቅና ድርጅቱን ከኃላፊነት ነጻ ማድረጌን በፊርማዬ አረጋግጣለሁ ።';
export const DEFAULT_SATISFACTION_DECLARATION =
  'ከዚህ በላይ የተጠቀሰው ተሽከርካሪዬ በተገቢው ሁኔታ መጠገኑን አረጋግጬ በጥገናው ሥራ መርካቴን በፊርማዬ አረጋግጣለሁ።';
export const DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING =
  'በአደጋው ተጎድተው ያልተቀየሩ ዕቃዎች';
export const DEFAULT_SATISFACTION_ENGLISH_DECLARATION =
  'I, the undersigned, hereby certify having received the car plate No. {{plateNumber}} fully repaired to my entire satisfaction and hereby discharge the Ethiopian Insurance Corporation of all claim in respect of the accident which occurred on {{accidentDate}}.';
export const DEFAULT_SATISFACTION_SIGNATURE_LABEL = 'የተረካቢው ስምና ፊርማ';
export const DEFAULT_SATISFACTION_CITY = 'አዲስ አበባ';

const RATING_OPTIONS: SatisfactionRating[] = [
  'Very Satisfied',
  'Satisfied',
  'Neutral',
  'Dissatisfied',
];

export interface ClientSatisfactionSheetData {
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
  subtitleLine1Amharic: string;
  subtitleLine2Amharic: string;
  unchangedPartsHeading: string;
  englishDeclarationText: string;
  showEnglishSection: boolean;
  introText: string;
  declarationText: string;
  signatureLabel: string;
  cityLocation: string;
  claimFileNo: string;
  workOrderId: string;
  garageName: string;
  plateNumber: string;
  insuredName: string;
  receiverName: string;
  accidentDate: string;
  unchangedDamagedParts: string;
  signedDate: string;
  dateFormat: CalendarDateFormat;
  overallSatisfaction: SatisfactionRating;
  repairQualityRating: SatisfactionRating;
  timelinessRating: SatisfactionRating;
  serviceCommunicationRating: SatisfactionRating;
  vehicleCleanAndComplete: boolean;
  satisfiedConfirmed: boolean;
  comments?: string;
  signatureName: string;
  submittedAt?: string;
  branchName: string;
  claimRef: string;
}

export interface ClientSatisfactionSubmitPayload {
  overallSatisfaction: SatisfactionRating;
  repairQualityRating: SatisfactionRating;
  timelinessRating: SatisfactionRating;
  serviceCommunicationRating: SatisfactionRating;
  vehicleCleanAndComplete: boolean;
  satisfiedConfirmed: boolean;
  comments: string;
  unchangedDamagedParts?: string;
  receiverName?: string;
  signatureName: string;
  submissionDate: string;
  submissionDateFormat: CalendarDateFormat;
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

export function resolveSatisfactionLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const specific = branding?.satisfactionFormLogoDataUrl?.trim();
  if (isSafeImageSource(specific)) return specific;
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) return siteLogo;
  return undefined;
}

export function resolveSatisfactionRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const rightLogo = branding?.satisfactionFormRightLogoDataUrl?.trim();
  if (isSafeImageSource(rightLogo)) return rightLogo;
  return undefined;
}

export function formatSatisfactionDateDisplay(
  dateString?: string,
  format: CalendarDateFormat = 'ec'
): string {
  const raw = String(dateString || '').trim();
  if (!raw || raw === '—') return '—';
  if (format === 'ec') {
    return formatNumericEcDate(raw, { amharicSuffix: true, fallback: raw });
  }
  return formatDateByPreference(raw, format, {
    compact: true,
    amharicEc: true,
    fallback: raw,
  });
}

function interpolateSatisfactionTemplate(
  template: string,
  values: {
    plateNumber: string;
    insuredName: string;
    garageName: string;
    accidentDate: string;
    claimNumber: string;
    districtName: string;
  }
): string {
  return template
    .replace(/\{\{\s*plateNumber\s*\}\}/g, values.plateNumber)
    .replace(/\{\{\s*insuredName\s*\}\}/g, values.insuredName)
    .replace(/\{\{\s*garageName\s*\}\}/g, values.garageName)
    .replace(/\{\{\s*accidentDate\s*\}\}/g, values.accidentDate)
    .replace(/\{\{\s*claimNumber\s*\}\}/g, values.claimNumber)
    .replace(/\{\{\s*districtName\s*\}\}/g, values.districtName);
}

function splitUnchangedPartsLines(rawText: string, lineCount = 5): string[] {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return Array.from({ length: lineCount }, () => '');
  }
  const explicit = trimmed
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lines: string[] = [];
  for (const part of explicit) {
    if (part.length <= 72) {
      lines.push(part);
    } else {
      const words = part.split(/\s+/);
      let current = '';
      for (const word of words) {
        if ((current + ' ' + word).trim().length > 72 && current) {
          lines.push(current.trim());
          current = word;
        } else {
          current = (current + ' ' + word).trim();
        }
      }
      if (current.trim()) lines.push(current.trim());
    }
  }
  while (lines.length < lineCount) {
    lines.push('');
  }
  return lines.slice(0, Math.max(lineCount, lines.length));
}

export function buildClientSatisfactionSheetData(
  claim: ExtendedClaimRecord,
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  overrides?: Partial<ClientSatisfactionSheetData>
): ClientSatisfactionSheetData {
  const saved: ClientSatisfactionFormRecord | undefined = claim.clientSatisfactionForm;
  const branch = branches.find((b) => b.id === claim.form.branchId);
  const companyName = branding?.organizationName || 'Ethiopian Insurance Corporation';
  const companyShort = branding?.organizationShortName || companyName || 'EIC';
  const resolvedInsured =
    resolveInsuredNames(claim.form).amharicFirst || claim.form.insuredName || '—';

  const resolvedTitleAmharic =
    overrides?.titleAmharic !== undefined
      ? overrides.titleAmharic
      : branding?.satisfactionFormTitleAmharic?.trim() ||
        DEFAULT_SATISFACTION_TITLE_AMHARIC;

  const resolvedSub1 =
    overrides?.subtitleLine1Amharic !== undefined
      ? overrides.subtitleLine1Amharic
      : branding?.satisfactionFormSubtitleLine1Amharic?.trim() ||
        DEFAULT_SATISFACTION_SUBTITLE_LINE1;

  const resolvedSub2 =
    overrides?.subtitleLine2Amharic !== undefined
      ? overrides.subtitleLine2Amharic
      : branding?.satisfactionFormSubtitleLine2Amharic?.trim() ||
        DEFAULT_SATISFACTION_SUBTITLE_LINE2;

  return {
    organizationAmharicName:
      overrides?.organizationAmharicName !== undefined
        ? overrides.organizationAmharicName
        : branding?.satisfactionFormHeaderAmharic?.trim() ||
          branding?.organizationNameAmharic?.trim() ||
          'የኢትዮጵያ መድን ድርጅት',
    organizationEnglishName: overrides?.organizationEnglishName || companyName,
    organizationShortName: overrides?.organizationShortName || companyShort,
    districtAmharicName:
      overrides?.districtAmharicName !== undefined
        ? overrides.districtAmharicName
        : branding?.satisfactionFormDistrictAmharic?.trim() ||
          branch?.amharicName?.trim() ||
          '',
    headerLogoLayout:
      overrides?.headerLogoLayout ||
      (branding?.satisfactionFormLogoLayout === 'banner'
        ? 'banner'
        : branding?.satisfactionFormLogoLayout === 'centered'
        ? 'centered'
        : 'standard'),
    safeLogoUrl:
      overrides?.safeLogoUrl !== undefined
        ? overrides.safeLogoUrl
        : resolveSatisfactionLeftLogoUrl(branding),
    safeRightLogoUrl:
      overrides?.safeRightLogoUrl !== undefined
        ? overrides.safeRightLogoUrl
        : resolveSatisfactionRightLogoUrl(branding),
    showLogos:
      overrides?.showLogos !== undefined
        ? overrides.showLogos
        : branding?.satisfactionFormShowLogos !== false,
    showSignatureLine:
      overrides?.showSignatureLine !== undefined
        ? overrides.showSignatureLine
        : branding?.satisfactionFormShowSignatureLine !== false,
    titleAmharic: resolvedTitleAmharic,
    titleEnglish:
      overrides?.titleEnglish !== undefined
        ? overrides.titleEnglish
        : branding?.satisfactionFormTitleEnglish?.trim() ||
          DEFAULT_SATISFACTION_TITLE_ENGLISH,
    subtitleLine1Amharic: resolvedSub1,
    subtitleLine2Amharic: resolvedSub2,
    unchangedPartsHeading:
      overrides?.unchangedPartsHeading !== undefined
        ? overrides.unchangedPartsHeading
        : branding?.satisfactionFormUnchangedPartsHeading?.trim() ||
          DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING,
    englishDeclarationText:
      overrides?.englishDeclarationText !== undefined
        ? overrides.englishDeclarationText
        : branding?.satisfactionFormEnglishDeclarationText?.trim() ||
          DEFAULT_SATISFACTION_ENGLISH_DECLARATION,
    showEnglishSection:
      overrides?.showEnglishSection !== undefined
        ? overrides.showEnglishSection
        : branding?.satisfactionFormShowEnglishSection !== false,
    introText:
      overrides?.introText !== undefined
        ? overrides.introText
        : branding?.satisfactionFormIntroText?.trim() ||
          DEFAULT_SATISFACTION_INTRO,
    declarationText:
      overrides?.declarationText !== undefined
        ? overrides.declarationText
        : branding?.satisfactionFormDeclarationText?.trim() ||
          DEFAULT_SATISFACTION_DECLARATION,
    signatureLabel:
      overrides?.signatureLabel !== undefined
        ? overrides.signatureLabel
        : branding?.satisfactionFormSignatureLabel?.trim() ||
          DEFAULT_SATISFACTION_SIGNATURE_LABEL,
    cityLocation:
      overrides?.cityLocation ||
      branding?.satisfactionFormDefaultCity?.trim() ||
      DEFAULT_SATISFACTION_CITY,
    claimFileNo:
      overrides?.claimFileNo || claim.claimNumber || claim.referenceNumber,
    workOrderId: overrides?.workOrderId || claim.workOrder?.id || '—',
    garageName:
      overrides?.garageName ||
      claim.workOrder?.garageName ||
      claim.jointDealerName ||
      '—',
    plateNumber: overrides?.plateNumber || claim.form.plateNumber || '—',
    insuredName: overrides?.insuredName || resolvedInsured,
    receiverName:
      overrides?.receiverName ||
      saved?.receiverName ||
      saved?.signatureName ||
      resolvedInsured,
    accidentDate:
      overrides?.accidentDate ||
      saved?.accidentDate ||
      claim.form.accidentDate ||
      '',
    unchangedDamagedParts:
      overrides?.unchangedDamagedParts ??
      saved?.unchangedDamagedParts ??
      '',
    signedDate:
      overrides?.signedDate ||
      saved?.submissionDate ||
      saved?.submittedAt?.slice(0, 10) ||
      new Date().toISOString().slice(0, 10),
    dateFormat: normalizeCalendarDateFormat(
      overrides?.dateFormat ??
        saved?.submissionDateFormat ??
        branding?.satisfactionFormDateFormat,
      'ec'
    ),
    overallSatisfaction:
      overrides?.overallSatisfaction || saved?.overallSatisfaction || 'Very Satisfied',
    repairQualityRating:
      overrides?.repairQualityRating || saved?.repairQualityRating || 'Very Satisfied',
    timelinessRating:
      overrides?.timelinessRating || saved?.timelinessRating || 'Satisfied',
    serviceCommunicationRating:
      overrides?.serviceCommunicationRating ||
      saved?.serviceCommunicationRating ||
      'Satisfied',
    vehicleCleanAndComplete:
      overrides?.vehicleCleanAndComplete ?? saved?.vehicleCleanAndComplete ?? true,
    satisfiedConfirmed:
      overrides?.satisfiedConfirmed ?? saved?.satisfiedConfirmed ?? true,
    comments: overrides?.comments ?? saved?.comments ?? '',
    signatureName:
      overrides?.signatureName || saved?.signatureName || resolvedInsured,
    submittedAt: overrides?.submittedAt || saved?.submittedAt,
    branchName: overrides?.branchName || branch?.name || claim.branchName,
    claimRef: overrides?.claimRef || claim.referenceNumber,
  };
}

function renderInterpolatedPdfHtml(
  template: string,
  values: {
    plateNumber: string;
    insuredName: string;
    garageName: string;
    accidentDate: string;
    claimNumber: string;
    districtName: string;
  }
): string {
  const esc = escapePdfHtml;
  const blankSpan = (val: string, minWidthPx = 95) => {
    const clean = String(val || '').trim();
    if (!clean || clean === '—') {
      return `<span style="display:inline-block;min-width:${minWidthPx}px;border-bottom:1px dashed #334155;height:14px;vertical-align:baseline;"></span>`;
    }
    return `<span style="display:inline-block;min-width:${minWidthPx}px;border-bottom:1px solid #0f172a;padding:0 6px;font-weight:700;text-align:center;">${esc(
      clean
    )}</span>`;
  };

  let html = esc(template);
  html = html
    .replace(/\{\{\s*plateNumber\s*\}\}/g, blankSpan(values.plateNumber, 100))
    .replace(/\{\{\s*insuredName\s*\}\}/g, blankSpan(values.insuredName, 150))
    .replace(/\{\{\s*garageName\s*\}\}/g, blankSpan(values.garageName, 130))
    .replace(/\{\{\s*accidentDate\s*\}\}/g, blankSpan(values.accidentDate, 125))
    .replace(/\{\{\s*claimNumber\s*\}\}/g, blankSpan(values.claimNumber, 110))
    .replace(/\{\{\s*districtName\s*\}\}/g, blankSpan(values.districtName, 110));
  return html;
}

export function buildClientSatisfactionPdfHtml(
  data: ClientSatisfactionSheetData
): string {
  const esc = escapePdfHtml;
  const orgAmharic =
    data.organizationAmharicName?.trim() || 'የኢትዮጵያ መድን ድርጅት';
  const orgEnglish =
    data.titleEnglish?.trim() ||
    data.organizationEnglishName?.trim() ||
    'Ethiopian Insurance Corporation';
  const districtDisplay = data.districtAmharicName?.trim() || '';
  const formattedSignedDate = formatSatisfactionDateDisplay(
    data.signedDate,
    data.dateFormat
  );
  const formattedAccidentDate = data.accidentDate
    ? formatSatisfactionDateDisplay(data.accidentDate, data.dateFormat)
    : '';
  const receiverDisplay =
    data.receiverName?.trim() || data.signatureName?.trim() || data.insuredName;

  const leftLogoHtml =
    data.showLogos && data.safeLogoUrl
      ? `<img src="${esc(data.safeLogoUrl)}" alt="Logo" style="width:74px;height:74px;object-fit:contain;display:block;" />`
      : '';
  const rightLogoHtml =
    data.showLogos && data.safeRightLogoUrl
      ? `<img src="${esc(data.safeRightLogoUrl)}" alt="Emblem" style="width:78px;height:70px;object-fit:contain;display:block;" />`
      : '';

  const headerHtml =
    data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos
      ? `<div style="text-align:center;padding-bottom:8px;">
          <img src="${esc(data.safeLogoUrl)}" alt="Banner" style="width:100%;max-height:98px;object-fit:contain;display:block;margin:0 auto;" />
          ${
            districtDisplay
              ? `<div style="margin-top:4px;font-size:12.5px;font-weight:700;color:#334155;">${esc(
                  districtDisplay
                )}</div>`
              : ''
          }
        </div>`
      : `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:10px;">
          <div style="width:88px;">${leftLogoHtml}</div>
          <div style="flex:1;text-align:center;">
            <div style="font-size:16.5px;font-weight:700;color:#0f172a;">${esc(orgAmharic)}</div>
            <div style="margin-top:3px;font-size:15px;font-family:Georgia,'Times New Roman',serif;font-weight:700;color:#0f172a;">${esc(
              orgEnglish
            )}</div>
            ${
              districtDisplay
                ? `<div style="margin-top:3px;font-size:12px;font-weight:600;color:#334155;">${esc(
                    districtDisplay
                  )}</div>`
                : ''
            }
          </div>
          <div style="width:88px;display:flex;justify-content:flex-end;">${rightLogoHtml}</div>
        </div>`;

  const sub1 = data.subtitleLine1Amharic?.trim() || data.titleAmharic || DEFAULT_SATISFACTION_SUBTITLE_LINE1;
  const sub2 = data.subtitleLine2Amharic?.trim() || DEFAULT_SATISFACTION_SUBTITLE_LINE2;

  const amharicBodyHtml = renderInterpolatedPdfHtml(
    data.introText || DEFAULT_SATISFACTION_INTRO,
    {
      plateNumber: data.plateNumber,
      insuredName: data.insuredName,
      garageName: data.garageName,
      accidentDate: formattedAccidentDate,
      claimNumber: data.claimFileNo,
      districtName: districtDisplay || data.branchName,
    }
  );

  const englishBodyHtml = renderInterpolatedPdfHtml(
    data.englishDeclarationText || DEFAULT_SATISFACTION_ENGLISH_DECLARATION,
    {
      plateNumber: data.plateNumber,
      insuredName: data.insuredName,
      garageName: data.garageName,
      accidentDate: formattedAccidentDate,
      claimNumber: data.claimFileNo,
      districtName: districtDisplay || data.branchName,
    }
  );

  const unchangedLines = splitUnchangedPartsLines(data.unchangedDamagedParts, 5);
  const unchangedLinesHtml = unchangedLines
    .map(
      (line) => `
      <div style="border-bottom:1.5px dashed #1e293b;min-height:22px;padding-top:4px;font-size:12.5px;color:#0f172a;">
        ${line ? esc(line) : '&nbsp;'}
      </div>`
    )
    .join('');

  return `
    <div style="color:#0f172a;background:#ffffff;padding:24px 32px 28px;font-family:'DM Sans','Noto Sans Ethiopic',sans-serif;">
      ${headerHtml}
      <div style="border-top:2px solid #0f172a;margin-bottom:18px;"></div>

      <div style="text-align:center;margin-bottom:18px;">
        <div style="font-size:15.5px;font-weight:700;color:#0f172a;">${esc(sub1)}</div>
        ${
          sub2
            ? `<div style="margin-top:3px;font-size:15.5px;font-weight:700;color:#0f172a;text-decoration:underline;text-underline-offset:4px;">${esc(
                sub2
              )}</div>`
            : ''
        }
      </div>

      <div style="font-size:13px;line-height:2.05;color:#0f172a;text-align:justify;">
        ${amharicBodyHtml}
      </div>

      <div style="margin-top:18px;font-size:13px;line-height:2.0;">
        <div style="display:flex;align-items:baseline;gap:8px;">
          <span style="min-width:118px;font-weight:600;">የመድን ገቢው ስም</span>
          <span style="flex:1;max-width:340px;border-bottom:1px dashed #334155;padding:0 6px;font-weight:700;">${esc(
            data.insuredName || ''
          )}</span>
        </div>
        <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px;">
          <span style="min-width:118px;font-weight:600;">የተረካቢው ስም</span>
          <span style="flex:1;max-width:320px;border-bottom:1px dashed #334155;padding:0 6px;font-weight:700;">${esc(
            receiverDisplay || ''
          )}</span>
        </div>
        <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px;padding-left:64px;">
          <span style="min-width:54px;font-weight:600;">ፊርማ</span>
          <span style="flex:1;max-width:210px;border-bottom:1px dashed #334155;padding:0 6px;font-style:italic;color:#334155;">${
            data.submittedAt ? esc(data.signatureName || 'Signed Electronically') : '&nbsp;'
          }</span>
        </div>
        <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px;padding-left:64px;">
          <span style="min-width:54px;font-weight:600;">ቀን</span>
          <span style="flex:1;max-width:190px;border-bottom:1px dashed #334155;padding:0 6px;font-weight:600;">${esc(
            formattedSignedDate
          )}</span>
        </div>
      </div>

      <div style="margin-top:20px;">
        <div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:6px;">
          ${esc(data.unchangedPartsHeading || DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING)}
        </div>
        ${unchangedLinesHtml}
      </div>

      ${
        data.showEnglishSection
          ? `<div style="margin-top:22px;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:13px;line-height:1.95;color:#0f172a;">
              <div>${englishBodyHtml}</div>
              ${
                data.showSignatureLine
                  ? `<div style="margin-top:16px;padding-left:96px;font-size:13px;line-height:1.85;">
                      <div style="display:flex;align-items:baseline;gap:8px;">
                        <span style="min-width:74px;text-align:right;">Name</span>
                        <span style="display:inline-block;min-width:220px;border-bottom:1px solid #1e293b;padding:0 6px;font-style:normal;font-weight:600;">${esc(
                          receiverDisplay || ''
                        )}</span>
                      </div>
                      <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px;">
                        <span style="min-width:74px;text-align:right;">Signature</span>
                        <span style="display:inline-block;min-width:220px;border-bottom:1px solid #1e293b;padding:0 6px;font-size:11.5px;color:#334155;">${
                          data.submittedAt ? esc(data.signatureName || 'Signed') : '&nbsp;'
                        }</span>
                      </div>
                      <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px;">
                        <span style="min-width:74px;text-align:right;">Date</span>
                        <span style="display:inline-block;min-width:190px;border-bottom:1px solid #1e293b;padding:0 6px;font-style:normal;font-weight:600;">${esc(
                          formattedSignedDate
                        )}</span>
                      </div>
                    </div>`
                  : ''
              }
            </div>`
          : ''
      }

      ${
        data.comments?.trim()
          ? `<div style="margin-top:16px;border-top:1px solid #cbd5e1;padding-top:8px;font-size:11.5px;color:#334155;">
              <strong>Remarks / Feedback (${esc(data.overallSatisfaction)}):</strong> ${esc(
              data.comments.trim()
            )}
            </div>`
          : ''
      }
    </div>
  `;
}

export async function downloadClientSatisfactionPdf(
  data: ClientSatisfactionSheetData
): Promise<void> {
  const html = buildClientSatisfactionPdfHtml(data);
  const fileSlug = (data.claimFileNo || data.claimRef || 'Satisfaction').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  await downloadMarkupAsPdf(html, `Client_Satisfaction_Form_${fileSlug}.pdf`);
}

export function ClientSatisfactionHeaderBlock({
  data,
  compact = false,
}: {
  data: ClientSatisfactionSheetData;
  compact?: boolean;
}) {
  const orgAmharic =
    data.organizationAmharicName?.trim() || 'የኢትዮጵያ መድን ድርጅት';
  const orgEnglish =
    data.titleEnglish?.trim() ||
    data.organizationEnglishName?.trim() ||
    'Ethiopian Insurance Corporation';
  const districtDisplay = data.districtAmharicName?.trim() || '';
  const logoSizeClass = compact ? 'h-11 w-11' : 'h-16 w-16';
  const rightLogoClass = compact ? 'h-10 w-12' : 'h-16 w-16';

  if (data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos) {
    return (
      <header className="border-b-2 border-slate-900 pb-2.5 text-center">
        <img
          src={data.safeLogoUrl}
          alt="Banner"
          className={`mx-auto w-full object-contain ${compact ? 'max-h-14' : 'max-h-24'}`}
        />
        {districtDisplay && (
          <p className="mt-1 text-xs font-bold text-slate-700">{districtDisplay}</p>
        )}
      </header>
    );
  }

  return (
    <header className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-3">
      <div className={`flex shrink-0 items-center ${compact ? 'w-12' : 'w-20'}`}>
        {data.showLogos && data.safeLogoUrl && (
          <img
            src={data.safeLogoUrl}
            alt="Organization Logo"
            className={`${logoSizeClass} object-contain`}
          />
        )}
      </div>
      <div className="min-w-0 flex-1 text-center">
        <h1 className={`font-bold text-slate-900 ${compact ? 'text-sm' : 'text-[17px]'}`}>
          {orgAmharic}
        </h1>
        <p
          className={`mt-0.5 font-serif font-bold text-slate-900 ${
            compact ? 'text-xs' : 'text-[15px]'
          }`}
        >
          {orgEnglish}
        </p>
        {districtDisplay && (
          <p className={`mt-0.5 font-semibold text-slate-700 ${compact ? 'text-[10px]' : 'text-xs'}`}>
            {districtDisplay}
          </p>
        )}
      </div>
      <div className={`flex shrink-0 items-center justify-end ${compact ? 'w-12' : 'w-20'}`}>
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

function InterpolatedInlineParagraph({
  template,
  values,
  className = '',
}: {
  template: string;
  values: {
    plateNumber: string;
    insuredName: string;
    garageName: string;
    accidentDate: string;
    claimNumber: string;
    districtName: string;
  };
  className?: string;
}) {
  const tokenRegex = /\{\{\s*(plateNumber|insuredName|garageName|accidentDate|claimNumber|districtName)\s*\}\}/g;
  const parts: Array<{ type: 'text' | 'token'; value: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(template)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: template.slice(lastIndex, match.index) });
    }
    parts.push({ type: 'token', value: match[1] });
    lastIndex = tokenRegex.lastIndex;
  }
  if (lastIndex < template.length) {
    parts.push({ type: 'text', value: template.slice(lastIndex) });
  }

  return (
    <p className={className}>
      {parts.map((part, idx) => {
        if (part.type === 'text') return <span key={idx}>{part.value}</span>;
        const key = part.value as keyof typeof values;
        const raw = String(values[key] || '').trim();
        const isBlank = !raw || raw === '—';
        return (
          <span
            key={idx}
            className={`inline-block min-w-[92px] border-b px-1.5 text-center ${
              isBlank
                ? 'border-dashed border-slate-500 text-transparent select-none'
                : 'border-slate-900 font-bold text-slate-900'
            }`}
          >
            {isBlank ? '__________' : raw}
          </span>
        );
      })}
    </p>
  );
}

export function ClientSatisfactionInteractiveForm({
  branding,
  defaultSignatureName,
  plateNumber,
  garageName,
  insuredName,
  accidentDate,
  onSubmit,
  submitLabel = 'Submit Client Satisfaction Form',
}: {
  branding?: SiteBrandingSettings;
  defaultSignatureName: string;
  plateNumber?: string;
  garageName?: string;
  insuredName?: string;
  accidentDate?: string;
  onSubmit: (payload: ClientSatisfactionSubmitPayload) => Promise<{ ok: boolean; error?: string } | void>;
  submitLabel?: string;
}) {
  const [overallSatisfaction, setOverallSatisfaction] = useState<SatisfactionRating>('Very Satisfied');
  const [repairQualityRating, setRepairQualityRating] = useState<SatisfactionRating>('Very Satisfied');
  const [timelinessRating, setTimelinessRating] = useState<SatisfactionRating>('Satisfied');
  const [communicationRating, setCommunicationRating] = useState<SatisfactionRating>('Satisfied');
  const [vehicleCleanAndComplete, setVehicleCleanAndComplete] = useState(true);
  const [unchangedDamagedParts, setUnchangedDamagedParts] = useState('');
  const [comments, setComments] = useState('');
  const [signatureName, setSignatureName] = useState(defaultSignatureName);
  const [signedDate, setSignedDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const dateFmt = normalizeCalendarDateFormat(branding?.satisfactionFormDateFormat, 'ec');
  const previewText = interpolateSatisfactionTemplate(
    branding?.satisfactionFormIntroText || DEFAULT_SATISFACTION_INTRO,
    {
      plateNumber: plateNumber || '________',
      insuredName: insuredName || defaultSignatureName || '________',
      garageName: garageName || '________',
      accidentDate: accidentDate
        ? formatSatisfactionDateDisplay(accidentDate, dateFmt)
        : '________',
      claimNumber: '',
      districtName: branding?.satisfactionFormDistrictAmharic || '',
    }
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!signatureName.trim()) {
      setErrorMsg('Please enter the receiver full name to sign the Satisfaction Form.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await onSubmit({
        overallSatisfaction,
        repairQualityRating,
        timelinessRating,
        serviceCommunicationRating: communicationRating,
        vehicleCleanAndComplete,
        satisfiedConfirmed: true,
        comments: comments.trim(),
        unchangedDamagedParts: unchangedDamagedParts.trim(),
        receiverName: signatureName.trim(),
        signatureName: signatureName.trim(),
        submissionDate: signedDate,
        submissionDateFormat: dateFmt,
      });
      if (result && result.ok === false) {
        setErrorMsg(result.error || 'Could not submit satisfaction form.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="border-b border-slate-200 pb-3">
        <p className="text-sm font-bold text-slate-900">
          {branding?.satisfactionFormSubtitleLine1Amharic || DEFAULT_SATISFACTION_SUBTITLE_LINE1}{' '}
          {branding?.satisfactionFormSubtitleLine2Amharic || DEFAULT_SATISFACTION_SUBTITLE_LINE2}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-700">{previewText}</p>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
          {errorMsg}
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-800">
          {branding?.satisfactionFormUnchangedPartsHeading ||
            DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING}{' '}
          (Unchanged Accident-Damaged Parts, if any)
        </label>
        <textarea
          rows={3}
          value={unchangedDamagedParts}
          onChange={(e) => setUnchangedDamagedParts(e.target.value)}
          placeholder="List any damaged items from the accident that were not replaced (leave blank if all items were replaced)..."
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(
          [
            ['Overall Repair Satisfaction', overallSatisfaction, setOverallSatisfaction],
            ['Repair & Bodywork Quality', repairQualityRating, setRepairQualityRating],
            ['Completion Timeliness', timelinessRating, setTimelinessRating],
            ['Communication & Service', communicationRating, setCommunicationRating],
          ] as const
        ).map(([label, val, setter]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <label className="block text-xs font-semibold text-slate-800">{label}</label>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {RATING_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setter(opt)}
                  className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    val === opt
                      ? 'border-emerald-800 bg-emerald-800 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800">
        <input
          type="checkbox"
          checked={vehicleCleanAndComplete}
          onChange={(e) => setVehicleCleanAndComplete(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-emerald-800"
        />
        Vehicle inspected clean, complete, and all personal items / accessories intact.
      </label>

      <div>
        <label className="block text-xs font-semibold text-slate-800">
          Additional Feedback or Remarks (Optional)
        </label>
        <textarea
          rows={2}
          value={comments}
          onChange={(e) => setComments(e.target.value)}
          placeholder="Share any comments regarding repair workmanship or garage service..."
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-800">
            የተረካቢው ስም / Receiver Full Name *
          </label>
          <input
            type="text"
            value={signatureName}
            onChange={(e) => setSignatureName(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-800">
            ቀን / Date Signed
          </label>
          <div className="mt-1">
            <DualCalendarDateInput
              id="client-satisfaction-date"
              compact
              value={extractIsoDatePart(signedDate)}
              onChange={setSignedDate}
              ariaLabelPrefix="Satisfaction Form Date"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4" />
          {submitting ? 'Submitting Satisfaction Form...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

interface ClientSatisfactionFormModalProps {
  open: boolean;
  data: ClientSatisfactionSheetData;
  initialViewMode?: 'form' | 'pdf';
  onClose: () => void;
}

export function ClientSatisfactionFormModal({
  open,
  data,
  initialViewMode = 'form',
  onClose,
}: ClientSatisfactionFormModalProps) {
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [downloading, setDownloading] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);

  useEffect(() => {
    if (open) setViewMode(initialViewMode);
  }, [open, initialViewMode]);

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
    createMarkupPdfBlobUrl(buildClientSatisfactionPdfHtml(data))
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
  }, [open, viewMode, data]);

  if (!open) return null;

  const formattedDate = formatSatisfactionDateDisplay(data.signedDate, data.dateFormat);
  const formattedAccidentDate = data.accidentDate
    ? formatSatisfactionDateDisplay(data.accidentDate, data.dateFormat)
    : '';
  const receiverDisplay =
    data.receiverName?.trim() || data.signatureName?.trim() || data.insuredName;
  const unchangedLines = splitUnchangedPartsLines(data.unchangedDamagedParts, 5);
  const sub1 = data.subtitleLine1Amharic?.trim() || data.titleAmharic || DEFAULT_SATISFACTION_SUBTITLE_LINE1;
  const sub2 = data.subtitleLine2Amharic?.trim() || DEFAULT_SATISFACTION_SUBTITLE_LINE2;

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Client Satisfaction Form"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[840px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Client Post-Repair Satisfaction Form ({sub1} {sub2})
            </p>
            <p className="text-[11px] text-slate-600">
              {data.claimFileNo} · {data.plateNumber} · {data.insuredName}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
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
              onClick={() => {
                setViewMode('form');
                document.body.classList.add('printing-survey-sheet');
                setTimeout(() => {
                  window.print();
                  setTimeout(() => {
                    document.body.classList.remove('printing-survey-sheet');
                  }, 400);
                }, 60);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={async () => {
                if (downloading) return;
                setDownloading(true);
                try {
                  await downloadClientSatisfactionPdf(data);
                } finally {
                  setDownloading(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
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
          <div className="no-print">
            {generatingPreview ? (
              <div className="flex h-[70vh] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600">
                Rendering A4 PDF format preview...
              </div>
            ) : pdfPreviewUrl ? (
              <iframe
                title="Client Satisfaction Form PDF Preview"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <article
          className={`bg-white px-4 py-6 text-slate-900 ${
            viewMode === 'pdf' ? 'hidden print:block' : ''
          }`}
        >
          <ClientSatisfactionHeaderBlock data={data} />

          <div className="mt-5 text-center">
            <h2 className="text-[16px] font-bold text-slate-900">{sub1}</h2>
            {sub2 && (
              <p className="mt-0.5 text-[16px] font-bold text-slate-900 underline underline-offset-4">
                {sub2}
              </p>
            )}
          </div>

          <InterpolatedInlineParagraph
            template={data.introText || DEFAULT_SATISFACTION_INTRO}
            values={{
              plateNumber: data.plateNumber,
              insuredName: data.insuredName,
              garageName: data.garageName,
              accidentDate: formattedAccidentDate,
              claimNumber: data.claimFileNo,
              districtName: data.districtAmharicName || data.branchName,
            }}
            className="mt-5 text-[13.5px] leading-[2.05] text-slate-900 text-justify"
          />

          <div className="mt-5 space-y-1.5 text-[13px] leading-relaxed text-slate-900">
            <div className="flex items-baseline gap-2">
              <span className="min-w-[116px] font-semibold">የመድን ገቢው ስም</span>
              <span className="w-full max-w-[340px] border-b border-dashed border-slate-500 px-1.5 font-bold">
                {data.insuredName || ''}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="min-w-[116px] font-semibold">የተረካቢው ስም</span>
              <span className="w-full max-w-[320px] border-b border-dashed border-slate-500 px-1.5 font-bold">
                {receiverDisplay || ''}
              </span>
            </div>
            <div className="flex items-baseline gap-2 pl-16">
              <span className="min-w-[52px] font-semibold">ፊርማ</span>
              <span className="w-full max-w-[210px] border-b border-dashed border-slate-500 px-1.5 italic text-slate-700">
                {data.submittedAt ? data.signatureName || 'Signed' : '\u00A0'}
              </span>
            </div>
            <div className="flex items-baseline gap-2 pl-16">
              <span className="min-w-[52px] font-semibold">ቀን</span>
              <span className="w-full max-w-[190px] border-b border-dashed border-slate-500 px-1.5 font-semibold">
                {formattedDate}
              </span>
            </div>
          </div>

          <div className="mt-6">
            <p className="text-[13.5px] font-bold text-slate-900">
              {data.unchangedPartsHeading || DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING}
            </p>
            <div className="mt-1 space-y-1.5">
              {unchangedLines.map((line, idx) => (
                <div
                  key={idx}
                  className="min-h-[22px] border-b border-dashed border-slate-700 pt-1 text-[13px] text-slate-900"
                >
                  {line || '\u00A0'}
                </div>
              ))}
            </div>
          </div>

          {data.showEnglishSection && (
            <div className="mt-6 font-serif italic text-[13.5px] leading-[1.95] text-slate-900">
              <InterpolatedInlineParagraph
                template={
                  data.englishDeclarationText || DEFAULT_SATISFACTION_ENGLISH_DECLARATION
                }
                values={{
                  plateNumber: data.plateNumber,
                  insuredName: data.insuredName,
                  garageName: data.garageName,
                  accidentDate: formattedAccidentDate,
                  claimNumber: data.claimFileNo,
                  districtName: data.districtAmharicName || data.branchName,
                }}
              />

              {data.showSignatureLine && (
                <div className="mt-4 space-y-1.5 pl-20 sm:pl-28">
                  <div className="flex items-baseline gap-2">
                    <span className="min-w-[74px] text-right">Name</span>
                    <span className="min-w-[230px] border-b border-slate-800 px-1.5 font-sans not-italic text-xs font-semibold">
                      {receiverDisplay || ''}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="min-w-[74px] text-right">Signature</span>
                    <span className="min-w-[230px] border-b border-slate-800 px-1.5 text-xs text-slate-700">
                      {data.submittedAt ? data.signatureName || 'Signed' : '\u00A0'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="min-w-[74px] text-right">Date</span>
                    <span className="min-w-[200px] border-b border-slate-800 px-1.5 font-sans not-italic text-xs font-semibold">
                      {formattedDate}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {data.comments?.trim() && (
            <div className="mt-5 border-t border-slate-300 pt-2.5 text-xs text-slate-700">
              <span className="font-semibold">Remarks ({data.overallSatisfaction}):</span>{' '}
              {data.comments}
            </div>
          )}
        </article>
      </div>
    </div>,
    document.body
  );
}
