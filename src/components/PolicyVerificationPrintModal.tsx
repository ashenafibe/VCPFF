import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Eye, FileText, Printer, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  SiteBrandingSettings,
  UnderwritingThirdPartyLimits,
} from '../types/portal';
import { formatBirrAmount } from '../utils/bidderHelpers';
import {
  CalendarDateFormat,
  extractIsoDatePart,
  formatDateByPreference,
  formatNumericEcDate,
  normalizeCalendarDateFormat,
} from '../utils/ethiopianCalendar';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import {
  createMarkupPdfBlobUrl,
  downloadMarkupAsPdf,
  escapePdfHtml,
} from '../utils/pdfExport';

export const DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC = 'የኢትዮጵያ መድን ድርጅት';
export const DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC = 'የመድን ውልና የካሣ ማረጋገጫ ቅጽ';
export const DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH =
  'POLICY & CLAIM VERIFICATION FORM';
export const DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE =
  'A. Policy & Vehicle Particulars · የመድን ውልና የተሽከርካሪ መረጃ';
export const DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE =
  'B. Third Party Limits · የሦስተኛ ወገን ኃላፊነት ገደብ';
export const DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE =
  'C–E. Excess, Previous Claim & Remarks · ተቀናሽ፣ ቀዳሚ ካሣና ማስታወሻ';
export const DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL =
  'Verified / Prepared By (Underwriter)';
export const DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL =
  'Approved By (Underwriting Manager)';
export const DEFAULT_POLICY_VERIFICATION_TERMS_NOTE =
  'ማሳሰቢያ፡- ይህ የመድን ውልና የካሣ ማረጋገጫ ቅጽ በአንደርራይቲንግ ክፍል ተረጋግጦ ከጸደቀ በኋላ ለቀጣይ የካሣ ግምገማ ሂደት የሚያገለግል ኦፊሴላዊ ሰነድ ነው። / This verified policy & claim particulars sheet confirms underwriting coverage approval for claim processing.';

export interface PolicyVerificationSheetData {
  organizationAmharicName: string;
  organizationEnglishName: string;
  organizationShortName: string;
  districtAmharicName: string;
  headerLogoLayout: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  showLogos: boolean;
  showThirdPartyLimits: boolean;
  showSignatureLine: boolean;
  titleAmharic: string;
  titleEnglish: string;
  sectionATitle: string;
  sectionBTitle: string;
  sectionCTitle: string;
  preparedByLabel: string;
  approvedByLabel: string;
  termsNote: string;
  dateFormat: CalendarDateFormat;
  claimFileNo: string;
  claimRef: string;
  branchName: string;
  verificationStatus: string;
  verifiedAt: string;
  insuredNameDisplay: string;
  plateNumber: string;
  vehicleMakeYear: string;
  policyNo: string;
  periodOfInsuranceFrom: string;
  periodOfInsuranceTo: string;
  chassisNo: string;
  engineNo: string;
  sumInsuredETB: number;
  thirdPartyLimitETB: number;
  thirdPartyLimits?: UnderwritingThirdPartyLimits;
  excessETB: number;
  previousClaim: string;
  remark: string;
  preparedByName: string;
  preparedAt: string;
  approvedByName: string;
  approvedAt: string;
}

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

export function resolvePolicyVerificationLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
    branding?.policyVerificationLogoDataUrl,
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

export function resolvePolicyVerificationRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
    branding?.policyVerificationRightLogoDataUrl,
    branding?.releaseRequestRightLogoDataUrl,
  ];
  for (const url of candidates) {
    const trimmed = url?.trim();
    if (isSafeImageSource(trimmed)) return trimmed;
  }
  return undefined;
}

export function formatPolicyVerificationDateDisplay(
  rawDate: string | undefined,
  format: CalendarDateFormat = 'both'
): string {
  const trimmed = String(rawDate || '').trim();
  if (!trimmed) return '—';
  const iso = extractIsoDatePart(trimmed);
  if (!iso) return trimmed;
  if (format === 'ec') {
    const ec = formatNumericEcDate(iso);
    return ec ? `${ec.replace(/\//g, '-')} ዓ.ም` : trimmed;
  }
  return formatDateByPreference(iso, format, {
    compact: true,
    amharicEc: true,
    fallback: trimmed,
  });
}

export function buildPolicyVerificationSheetData(
  claim: ExtendedClaimRecord,
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  overrides?: Partial<PolicyVerificationSheetData>
): PolicyVerificationSheetData {
  const uw = claim.underwritingDetails;
  const branch = branches.find((b) => b.id === claim.form.branchId);
  const companyName = branding?.organizationName || 'MCS';
  const companyShort = branding?.organizationShortName || companyName || 'MCS';

  const headerAmharic = (
    overrides?.organizationAmharicName ??
    (branding?.policyVerificationHeaderAmharic?.trim() ||
      branding?.organizationNameAmharic?.trim() ||
      DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC)
  ).trim();

  const districtAmharic = (
    overrides?.districtAmharicName ??
    (branding?.policyVerificationDistrictAmharic?.trim() ||
      branch?.amharicName?.trim() ||
      claim.branchName ||
      '')
  ).trim();

  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    overrides?.headerLogoLayout ||
    (branding?.policyVerificationLogoLayout === 'banner'
      ? 'banner'
      : branding?.policyVerificationLogoLayout === 'centered'
      ? 'centered'
      : 'standard');

  const names = resolveInsuredNames(claim.form);
  const vehicleMakeYear = [claim.form.vehicleMake, claim.form.vehicleYear]
    .filter(Boolean)
    .join(' · ')
    .trim();

  const rawVerifiedAt =
    claim.policyVerifiedAt ||
    uw?.updatedAt ||
    claim.underwritingPreparedAt ||
    new Date().toISOString().slice(0, 10);

  return {
    organizationAmharicName: headerAmharic || DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC,
    organizationEnglishName: overrides?.organizationEnglishName || companyName,
    organizationShortName: overrides?.organizationShortName || companyShort,
    districtAmharicName: districtAmharic,
    headerLogoLayout,
    safeLogoUrl:
      overrides?.safeLogoUrl !== undefined
        ? overrides.safeLogoUrl
        : resolvePolicyVerificationLeftLogoUrl(branding),
    safeRightLogoUrl:
      overrides?.safeRightLogoUrl !== undefined
        ? overrides.safeRightLogoUrl
        : resolvePolicyVerificationRightLogoUrl(branding),
    showLogos:
      overrides?.showLogos !== undefined
        ? overrides.showLogos
        : branding?.policyVerificationShowLogos !== false,
    showThirdPartyLimits:
      overrides?.showThirdPartyLimits !== undefined
        ? overrides.showThirdPartyLimits
        : branding?.policyVerificationShowThirdPartyLimits !== false,
    showSignatureLine:
      overrides?.showSignatureLine !== undefined
        ? overrides.showSignatureLine
        : branding?.policyVerificationShowSignatureLine !== false,
    titleAmharic:
      overrides?.titleAmharic ??
      (branding?.policyVerificationTitleAmharic?.trim() ||
        DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC),
    titleEnglish:
      overrides?.titleEnglish ??
      (branding?.policyVerificationTitleEnglish?.trim() ||
        DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH),
    sectionATitle:
      overrides?.sectionATitle ??
      (branding?.policyVerificationSectionATitle?.trim() ||
        DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE),
    sectionBTitle:
      overrides?.sectionBTitle ??
      (branding?.policyVerificationSectionBTitle?.trim() ||
        DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE),
    sectionCTitle:
      overrides?.sectionCTitle ??
      (branding?.policyVerificationSectionCTitle?.trim() ||
        DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE),
    preparedByLabel:
      overrides?.preparedByLabel ??
      (branding?.policyVerificationPreparedByLabel?.trim() ||
        DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL),
    approvedByLabel:
      overrides?.approvedByLabel ??
      (branding?.policyVerificationApprovedByLabel?.trim() ||
        DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL),
    termsNote:
      overrides?.termsNote ??
      (branding?.policyVerificationTermsNote !== undefined
        ? branding.policyVerificationTermsNote
        : DEFAULT_POLICY_VERIFICATION_TERMS_NOTE),
    dateFormat: normalizeCalendarDateFormat(
      overrides?.dateFormat ?? branding?.policyVerificationDateFormat,
      'both'
    ),
    claimFileNo:
      overrides?.claimFileNo || claim.claimNumber || claim.referenceNumber,
    claimRef: claim.referenceNumber,
    branchName: branch?.name || claim.branchName || '',
    verificationStatus: claim.policyVerificationStatus || 'Verified',
    verifiedAt: rawVerifiedAt,
    insuredNameDisplay:
      overrides?.insuredNameDisplay ||
      names.bilingual ||
      claim.form.insuredName ||
      '—',
    plateNumber: claim.form.plateNumber || '—',
    vehicleMakeYear: vehicleMakeYear || '—',
    policyNo: uw?.policyNo || claim.form.policyNo || '—',
    periodOfInsuranceFrom: uw?.periodOfInsuranceFrom || '',
    periodOfInsuranceTo: uw?.periodOfInsuranceTo || '',
    chassisNo: uw?.chassisNo || '—',
    engineNo: uw?.engineNo || '—',
    sumInsuredETB: Number(uw?.sumInsuredETB ?? 0),
    thirdPartyLimitETB: Number(uw?.thirdPartyLimitETB ?? 0),
    thirdPartyLimits: uw?.thirdPartyLimits,
    excessETB: Number(uw?.excessETB ?? 0),
    previousClaim: uw?.previousClaim?.trim() || 'None',
    remark: uw?.remark?.trim() || '—',
    preparedByName:
      claim.underwritingPreparedByName || uw?.updatedBy || 'Underwriter',
    preparedAt: claim.underwritingPreparedAt || uw?.updatedAt || '—',
    approvedByName: claim.policyVerifiedBy || 'Underwriting Manager',
    approvedAt: claim.policyVerifiedAt || '—',
  };
}

function buildSealSvgMarkup(shortName = 'MCS', fullName = 'MCS'): string {
  const safeShort = escapePdfHtml((shortName || 'MCS').slice(0, 10));
  const safeFull = escapePdfHtml((fullName || 'MCS').toUpperCase().slice(0, 28));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="76" height="76" style="display:block;opacity:0.92;">
    <circle cx="60" cy="60" r="56" fill="none" stroke="#0f172a" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="43" fill="none" stroke="#0f172a" stroke-width="1.4"/>
    <text x="60" y="63" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a" font-family="serif">${safeShort}</text>
    <text x="60" y="21" text-anchor="middle" font-size="7" font-weight="700" fill="#0f172a" font-family="sans-serif">${safeFull}</text>
    <text x="60" y="106" text-anchor="middle" font-size="6.4" font-weight="700" fill="#0f172a" font-family="serif">VERIFICATION</text>
  </svg>`;
}

export function buildPolicyVerificationPdfHtml(
  data: PolicyVerificationSheetData
): string {
  const esc = escapePdfHtml;
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC;
  const districtDisplay = data.districtAmharicName?.trim() || data.branchName;
  const formattedVerifiedDate = formatPolicyVerificationDateDisplay(
    data.verifiedAt,
    data.dateFormat
  );
  const periodFrom = formatPolicyVerificationDateDisplay(
    data.periodOfInsuranceFrom,
    data.dateFormat
  );
  const periodTo = formatPolicyVerificationDateDisplay(
    data.periodOfInsuranceTo,
    data.dateFormat
  );
  const periodText =
    data.periodOfInsuranceFrom && data.periodOfInsuranceTo
      ? `${periodFrom} to ${periodTo}`
      : '—';

  const leftLogoHtml = data.showLogos
    ? data.safeLogoUrl
      ? `<img src="${esc(data.safeLogoUrl)}" alt="Organization Logo" style="width:76px;height:76px;object-fit:contain;display:block;" />`
      : buildSealSvgMarkup(data.organizationShortName, data.organizationEnglishName)
    : '';

  const rightLogoHtml =
    data.showLogos && data.safeRightLogoUrl
      ? `<img src="${esc(data.safeRightLogoUrl)}" alt="Secondary Emblem" style="width:86px;height:72px;object-fit:contain;display:block;" />`
      : '';

  const headerHtml =
    data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos
      ? `<div style="text-align:center;padding-bottom:8px;">
          <img src="${esc(data.safeLogoUrl)}" alt="Header Banner" style="width:100%;max-height:105px;object-fit:contain;display:block;margin:0 auto;" />
          ${
            districtDisplay
              ? `<div style="margin-top:6px;font-size:14px;font-weight:700;color:#0f172a;">${esc(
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
          <div style="font-size:17px;font-weight:700;color:#0f172a;">${esc(orgAmharic)}</div>
          ${
            districtDisplay
              ? `<div style="margin-top:5px;font-size:13.5px;font-weight:700;color:#0f172a;">${esc(
                  districtDisplay
                )}</div>`
              : ''
          }
        </div>`
      : `<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
          <div style="width:92px;flex-shrink:0;">${leftLogoHtml}</div>
          <div style="flex:1;text-align:center;padding-top:8px;">
            <div style="font-size:17px;font-weight:700;color:#0f172a;">${esc(orgAmharic)}</div>
            ${
              districtDisplay
                ? `<div style="margin-top:5px;font-size:13.5px;font-weight:700;color:#0f172a;">${esc(
                    districtDisplay
                  )}</div>`
                : ''
            }
          </div>
          <div style="width:92px;flex-shrink:0;display:flex;justify-content:flex-end;">${rightLogoHtml}</div>
        </div>`;

  const thirdPartySectionHtml = !data.showThirdPartyLimits
    ? ''
    : data.thirdPartyLimits
    ? `<div style="margin-top:16px;">
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;font-weight:700;color:#0f172a;">
          ${esc(data.sectionBTitle)}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:0;">
          <thead>
            <tr style="background:#f8fafc;">
              <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;width:24%;">Category</th>
              <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">Coverage Limit Item</th>
              <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;width:28%;">Limit Amount (Birr)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td rowspan="4" style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;vertical-align:top;">1. VIATPR</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">Bodily injury per person</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
                formatBirrAmount(data.thirdPartyLimits.viatpr.bodilyInjuryPerPersonBirr)
              )} Birr</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">Property Damage</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
                formatBirrAmount(data.thirdPartyLimits.viatpr.propertyDamageBirr)
              )} Birr</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">Death</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
                formatBirrAmount(data.thirdPartyLimits.viatpr.deathBirr)
              )} Birr</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">Emergency Medical Expense</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
                formatBirrAmount(data.thirdPartyLimits.viatpr.emergencyMedicalExpenseBirr)
              )} Birr</td>
            </tr>
            <tr>
              <td rowspan="3" style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;vertical-align:top;">2. Standard</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">Death / bodily injury Per person</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
                formatBirrAmount(data.thirdPartyLimits.standard.deathOrBodilyInjuryPerPersonBirr)
              )} Birr</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">Per event</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
                formatBirrAmount(data.thirdPartyLimits.standard.perEventBirr)
              )} Birr</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">Property Damage per Event</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
                formatBirrAmount(data.thirdPartyLimits.standard.propertyDamagePerEventBirr)
              )} Birr</td>
            </tr>
          </tbody>
        </table>
      </div>`
    : `<div style="margin-top:16px;">
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;font-weight:700;color:#0f172a;">
          ${esc(data.sectionBTitle)}
        </div>
        <div style="border:1px solid #cbd5e1;border-top:0;padding:8px 10px;font-size:12px;">
          <strong>Combined Third Party Limit:</strong>
          <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
            formatBirrAmount(data.thirdPartyLimitETB)
          )} Birr</span>
        </div>
      </div>`;

  const termsHtml = data.termsNote.trim()
    ? `<div style="margin-top:16px;padding:8px 12px;border:1px solid #cbd5e1;background:#f8fafc;font-size:11px;line-height:1.55;color:#1e293b;">
        ${esc(data.termsNote.trim())}
      </div>`
    : '';

  const signatureHtml = data.showSignatureLine
    ? `<div style="margin-top:34px;display:flex;justify-content:space-between;gap:24px;">
        <div style="flex:1;border-top:1px solid #334155;padding-top:6px;font-size:11.5px;color:#0f172a;">
          <div style="font-weight:700;">${esc(data.preparedByLabel)}</div>
          <div style="margin-top:3px;">${esc(data.preparedByName)}</div>
          <div style="font-size:10.5px;color:#475569;margin-top:2px;">${esc(
            data.preparedAt
          )}</div>
        </div>
        <div style="flex:1;border-top:1px solid #334155;padding-top:6px;font-size:11.5px;color:#0f172a;">
          <div style="font-weight:700;">${esc(data.approvedByLabel)}</div>
          <div style="margin-top:3px;">${esc(data.approvedByName)}</div>
          <div style="font-size:10.5px;color:#475569;margin-top:2px;">${esc(
            data.approvedAt
          )}</div>
        </div>
      </div>`
    : '';

  return `
    <div style="position:relative;color:#0f172a;background:#ffffff;padding:18px 22px 26px;min-height:920px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;">
      ${headerHtml}

      <div style="margin-top:18px;border-top:2px solid #0f172a;border-bottom:2px solid #0f172a;padding:9px 10px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="flex:1;text-align:center;">
          <div style="font-size:15.5px;font-weight:700;color:#0f172a;">
            ${esc(data.titleAmharic || DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC)}
          </div>
          <div style="margin-top:3px;font-size:11.5px;font-weight:700;letter-spacing:0.06em;color:#334155;">
            ${esc(data.titleEnglish || DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH)}
          </div>
        </div>
        <div style="border:1.5px solid #065f46;color:#065f46;background:#ecfdf5;padding:4px 10px;font-size:10.5px;font-weight:700;border-radius:4px;white-space:nowrap;">
          VERIFIED / APPROVED
        </div>
      </div>

      <div style="margin-top:14px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:11.5px;color:#0f172a;border:1px solid #cbd5e1;background:#f8fafc;padding:8px 12px;">
        <div><strong>Claim File No.:</strong> <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(
          data.claimFileNo
        )}</span></div>
        <div><strong>Notification Ref:</strong> <span style="font-family:'IBM Plex Mono',monospace;">${esc(
          data.claimRef
        )}</span></div>
        <div><strong>Verified Date:</strong> <span style="font-family:'IBM Plex Mono','Noto Sans Ethiopic',monospace;">${esc(
          formattedVerifiedDate
        )}</span></div>
      </div>

      <div style="margin-top:14px;">
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;font-weight:700;color:#0f172a;">
          ${esc(data.sectionATitle)}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <tbody>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:50%;">
                <div style="font-size:10px;color:#475569;">Insured Full Name · የመድን ገቢ ሙሉ ስም</div>
                <div style="font-weight:700;margin-top:2px;">${esc(data.insuredNameDisplay)}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:25%;">
                <div style="font-size:10px;color:#475569;">Plate No. · ሠሌዳ ቁጥር</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(
                  data.plateNumber
                )}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:25%;">
                <div style="font-size:10px;color:#475569;">Make &amp; Year</div>
                <div style="font-weight:600;margin-top:2px;">${esc(data.vehicleMakeYear)}</div>
              </td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Policy No. · የፖሊሲ ቁጥር</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(
                  data.policyNo
                )}</div>
              </td>
              <td colspan="2" style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Period of Insurance · የመድን ዘመን</div>
                <div style="font-family:'IBM Plex Mono','Noto Sans Ethiopic',monospace;font-weight:700;margin-top:2px;">${esc(
                  periodText
                )}</div>
              </td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Chassis No. · ቻሲ ቁጥር</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(
                  data.chassisNo
                )}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Engine No. · ሞተር ቁጥር</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(
                  data.engineNo
                )}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#ecfdf5;">
                <div style="font-size:10px;color:#065f46;font-weight:600;">Sum Insured · የመድን ዋጋ</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-size:13px;font-weight:700;color:#064e3b;margin-top:2px;">${esc(
                  formatBirrAmount(data.sumInsuredETB)
                )} Birr</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      ${thirdPartySectionHtml}

      <div style="margin-top:16px;">
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;font-weight:700;color:#0f172a;">
          ${esc(data.sectionCTitle)}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <tbody>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:33%;">
                <div style="font-size:10px;color:#475569;">C. Own Damage Excess</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(
                  formatBirrAmount(data.excessETB)
                )} Birr</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:33%;">
                <div style="font-size:10px;color:#475569;">D. Previous Claim</div>
                <div style="font-weight:600;margin-top:2px;">${esc(data.previousClaim || 'None')}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:34%;">
                <div style="font-size:10px;color:#475569;">E. Remarks</div>
                <div style="margin-top:2px;">${esc(data.remark || '—')}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      ${termsHtml}
      ${signatureHtml}
    </div>
  `;
}

export async function downloadPolicyVerificationPdf(
  data: PolicyVerificationSheetData
): Promise<void> {
  const html = buildPolicyVerificationPdfHtml(data);
  const fileSlug = (data.claimFileNo || data.claimRef || 'Policy_Verification').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug =
    (data.organizationShortName || data.organizationEnglishName || 'MCS')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(
    html,
    `${orgSlug}_Policy_Verification_${fileSlug}.pdf`
  );
}

export function PolicyVerificationHeaderBlock({
  data,
  compact = false,
}: {
  data: PolicyVerificationSheetData;
  compact?: boolean;
}) {
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC;
  const districtDisplay = data.districtAmharicName?.trim() || data.branchName;
  const logoSizeClass = compact ? 'h-11 w-11' : 'h-18 w-18';
  const rightLogoClass = compact ? 'h-10 w-14' : 'h-16 w-22';

  if (data.headerLogoLayout === 'banner' && data.safeLogoUrl && data.showLogos) {
    return (
      <header className="pb-2 text-center">
        <img
          src={data.safeLogoUrl}
          alt="Organization Header Banner"
          className={`mx-auto w-full object-contain ${compact ? 'max-h-14' : 'max-h-24'}`}
        />
        {districtDisplay && (
          <p className={`mt-1.5 font-bold text-slate-900 ${compact ? 'text-xs' : 'text-sm'}`}>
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
          <p className={`mt-1 font-bold text-slate-900 ${compact ? 'text-xs' : 'text-sm'}`}>
            {districtDisplay}
          </p>
        )}
      </header>
    );
  }

  return (
    <header className="flex items-start justify-between gap-3">
      <div className={`flex shrink-0 items-start justify-start ${compact ? 'w-14' : 'w-22'}`}>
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
                compact ? 'h-10 w-10 text-[9px]' : 'h-16 w-16 text-xs'
              }`}
            >
              {(data.organizationShortName || 'MCS').slice(0, 6)}
            </div>
          ))}
      </div>
      <div className="min-w-0 flex-1 pt-1 text-center">
        <h1 className={`font-bold text-slate-900 ${compact ? 'text-sm' : 'text-lg sm:text-xl'}`}>
          {orgAmharic}
        </h1>
        {districtDisplay && (
          <p className={`mt-1 font-bold text-slate-900 ${compact ? 'text-xs' : 'text-sm'}`}>
            {districtDisplay}
          </p>
        )}
      </div>
      <div className={`flex shrink-0 items-start justify-end ${compact ? 'w-14' : 'w-22'}`}>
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

export function PolicyVerificationDocumentSheet({
  data,
  compact = false,
}: {
  data: PolicyVerificationSheetData;
  compact?: boolean;
}) {
  const formattedVerifiedDate = formatPolicyVerificationDateDisplay(
    data.verifiedAt,
    data.dateFormat
  );
  const periodFrom = formatPolicyVerificationDateDisplay(
    data.periodOfInsuranceFrom,
    data.dateFormat
  );
  const periodTo = formatPolicyVerificationDateDisplay(
    data.periodOfInsuranceTo,
    data.dateFormat
  );
  const periodText =
    data.periodOfInsuranceFrom && data.periodOfInsuranceTo
      ? `${periodFrom} to ${periodTo}`
      : '—';

  return (
    <div
      className={`text-slate-900 ${compact ? 'text-[10px] space-y-2.5' : 'text-xs space-y-4'}`}
    >
      <PolicyVerificationHeaderBlock data={data} compact={compact} />

      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-y-2 border-slate-900 ${
          compact ? 'py-1.5 px-2' : 'py-2.5 px-3'
        }`}
      >
        <div className="min-w-0 flex-1 text-center">
          <p className={`font-bold text-slate-900 ${compact ? 'text-xs' : 'text-base'}`}>
            {data.titleAmharic || DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC}
          </p>
          <p
            className={`font-bold tracking-wider text-slate-700 ${
              compact ? 'text-[9px]' : 'text-xs mt-0.5'
            }`}
          >
            {data.titleEnglish || DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded border border-emerald-700 bg-emerald-50 font-bold text-emerald-900 whitespace-nowrap ${
            compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[11px]'
          }`}
        >
          <CheckCircle2 className={compact ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'} />
          VERIFIED / APPROVED
        </span>
      </div>

      <div
        className={`flex flex-wrap items-center justify-between gap-2 border border-slate-300 bg-slate-50 ${
          compact ? 'px-2 py-1.5 text-[9.5px]' : 'px-3 py-2 text-xs'
        }`}
      >
        <span>
          <strong>Claim File No.:</strong>{' '}
          <span className="font-mono font-bold">{data.claimFileNo}</span>
        </span>
        <span>
          <strong>Notification Ref:</strong>{' '}
          <span className="font-mono">{data.claimRef}</span>
        </span>
        <span>
          <strong>Verified Date:</strong>{' '}
          <span className="font-mono tabular-nums">{formattedVerifiedDate}</span>
        </span>
      </div>

      {/* Section A */}
      <div className="border border-slate-300">
        <div
          className={`border-b border-slate-300 bg-slate-100 font-bold text-slate-900 ${
            compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          {data.sectionATitle || DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE}
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">
              Insured Full Name · የመድን ገቢ ሙሉ ስም
            </p>
            <p className="mt-0.5 font-bold text-slate-900">
              {data.insuredNameDisplay}
            </p>
          </div>
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">Plate No. · ሠሌዳ ቁጥር</p>
            <p className="mt-0.5 font-mono font-bold text-slate-900">
              {data.plateNumber}
            </p>
          </div>
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">Make &amp; Year</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {data.vehicleMakeYear}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">Policy No. · የፖሊሲ ቁጥር</p>
            <p className="mt-0.5 font-mono font-bold text-slate-900">
              {data.policyNo}
            </p>
          </div>
          <div className={`sm:col-span-2 ${compact ? 'p-1.5' : 'p-2.5'}`}>
            <p className="text-[10px] text-slate-500">
              Period of Insurance · የመድን ዘመን
            </p>
            <p className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
              {periodText}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">Chassis No. · ቻሲ ቁጥር</p>
            <p className="mt-0.5 font-mono font-bold text-slate-900">
              {data.chassisNo}
            </p>
          </div>
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">Engine No. · ሞተር ቁጥር</p>
            <p className="mt-0.5 font-mono font-bold text-slate-900">
              {data.engineNo}
            </p>
          </div>
          <div className={`bg-emerald-50/70 ${compact ? 'p-1.5' : 'p-2.5'}`}>
            <p className="text-[10px] font-semibold text-emerald-900">
              Sum Insured · የመድን ዋጋ
            </p>
            <p
              className={`mt-0.5 font-mono font-bold tabular-nums text-emerald-950 ${
                compact ? 'text-[11px]' : 'text-sm'
              }`}
            >
              {formatBirrAmount(data.sumInsuredETB)} Birr
            </p>
          </div>
        </div>
      </div>

      {/* Section B */}
      {data.showThirdPartyLimits && (
        <div className="border border-slate-300">
          <div
            className={`border-b border-slate-300 bg-slate-100 font-bold text-slate-900 ${
              compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
            }`}
          >
            {data.sectionBTitle || DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE}
          </div>
          {data.thirdPartyLimits ? (
            <table className="w-full border-collapse text-left">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className="border-b border-r border-slate-300 px-2.5 py-1.5 font-semibold w-1/4">
                    Category
                  </th>
                  <th className="border-b border-r border-slate-300 px-2.5 py-1.5 font-semibold">
                    Coverage Limit Item
                  </th>
                  <th className="border-b border-slate-300 px-2.5 py-1.5 text-right font-semibold w-1/3">
                    Limit Amount (Birr)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td
                    rowSpan={4}
                    className="border-r border-slate-300 px-2.5 py-1.5 align-top font-bold text-slate-900"
                  >
                    1. VIATPR
                  </td>
                  <td className="border-r border-slate-200 px-2.5 py-1.5">
                    Bodily injury per person
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums">
                    {formatBirrAmount(
                      data.thirdPartyLimits.viatpr.bodilyInjuryPerPersonBirr
                    )}{' '}
                    Birr
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-200 px-2.5 py-1.5">
                    Property Damage
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums">
                    {formatBirrAmount(
                      data.thirdPartyLimits.viatpr.propertyDamageBirr
                    )}{' '}
                    Birr
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-200 px-2.5 py-1.5">Death</td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums">
                    {formatBirrAmount(data.thirdPartyLimits.viatpr.deathBirr)} Birr
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-200 px-2.5 py-1.5">
                    Emergency Medical Expense
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums">
                    {formatBirrAmount(
                      data.thirdPartyLimits.viatpr.emergencyMedicalExpenseBirr
                    )}{' '}
                    Birr
                  </td>
                </tr>
                <tr className="border-t border-slate-300">
                  <td
                    rowSpan={3}
                    className="border-r border-slate-300 px-2.5 py-1.5 align-top font-bold text-slate-900"
                  >
                    2. Standard
                  </td>
                  <td className="border-r border-slate-200 px-2.5 py-1.5">
                    Death / bodily injury Per person
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums">
                    {formatBirrAmount(
                      data.thirdPartyLimits.standard
                        .deathOrBodilyInjuryPerPersonBirr
                    )}{' '}
                    Birr
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-200 px-2.5 py-1.5">
                    Per event
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums">
                    {formatBirrAmount(data.thirdPartyLimits.standard.perEventBirr)}{' '}
                    Birr
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-200 px-2.5 py-1.5">
                    Property Damage per Event
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-bold tabular-nums">
                    {formatBirrAmount(
                      data.thirdPartyLimits.standard.propertyDamagePerEventBirr
                    )}{' '}
                    Birr
                  </td>
                </tr>
              </tbody>
            </table>
          ) : (
            <div className={compact ? 'p-2' : 'p-3'}>
              <span className="font-semibold">Combined Third Party Limit: </span>
              <span className="font-mono font-bold tabular-nums">
                {formatBirrAmount(data.thirdPartyLimitETB)} Birr
              </span>
            </div>
          )}
        </div>
      )}

      {/* Section C-E */}
      <div className="border border-slate-300">
        <div
          className={`border-b border-slate-300 bg-slate-100 font-bold text-slate-900 ${
            compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          {data.sectionCTitle || DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE}
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">C. Own Damage Excess</p>
            <p className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
              {formatBirrAmount(data.excessETB)} Birr
            </p>
          </div>
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">D. Previous Claim</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {data.previousClaim || 'None'}
            </p>
          </div>
          <div className={compact ? 'p-1.5' : 'p-2.5'}>
            <p className="text-[10px] text-slate-500">E. Remarks</p>
            <p className="mt-0.5 text-slate-900">{data.remark || '—'}</p>
          </div>
        </div>
      </div>

      {data.termsNote.trim() && (
        <div
          className={`border border-slate-300 bg-slate-50 leading-relaxed text-slate-700 ${
            compact ? 'p-2 text-[9px]' : 'p-3 text-[11px]'
          }`}
        >
          {data.termsNote.trim()}
        </div>
      )}

      {data.showSignatureLine && (
        <div
          className={`grid grid-cols-1 gap-6 sm:grid-cols-2 ${
            compact ? 'pt-3' : 'pt-6'
          }`}
        >
          <div className="border-t border-slate-700 pt-2">
            <p className="font-bold text-slate-900">
              {data.preparedByLabel || DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL}
            </p>
            <p className="mt-0.5 text-slate-800">{data.preparedByName}</p>
            <p className="font-mono text-[10px] text-slate-500">{data.preparedAt}</p>
          </div>
          <div className="border-t border-slate-700 pt-2">
            <p className="font-bold text-slate-900">
              {data.approvedByLabel || DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL}
            </p>
            <p className="mt-0.5 text-slate-800">{data.approvedByName}</p>
            <p className="font-mono text-[10px] text-slate-500">{data.approvedAt}</p>
          </div>
        </div>
      )}
    </div>
  );
}

interface PolicyVerificationPrintModalProps {
  open: boolean;
  data: PolicyVerificationSheetData;
  initialViewMode?: 'form' | 'pdf';
  onClose: () => void;
}

export function PolicyVerificationPrintModal({
  open,
  data,
  initialViewMode = 'form',
  onClose,
}: PolicyVerificationPrintModalProps) {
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

    createMarkupPdfBlobUrl(buildPolicyVerificationPdfHtml(data))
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
        if (!cancelled) setGeneratingPreview(false);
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
      await downloadPolicyVerificationPdf(data);
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Policy & Claim Verification Form"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[840px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {data.titleEnglish || DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH} (
              {data.titleAmharic || DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC})
            </p>
            <p className="text-[11px] text-slate-600">
              Approved underwriting verification sheet ready for print or PDF export.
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

        {viewMode === 'pdf' ? (
          <div className="space-y-3">
            {generatingPreview && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-600">
                Rendering PDF document preview...
              </div>
            )}
            {previewError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                {previewError}
              </div>
            )}
            {pdfPreviewUrl && (
              <iframe
                title="Policy Verification PDF Preview"
                src={pdfPreviewUrl}
                className="h-[72vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            )}
          </div>
        ) : (
          <PolicyVerificationDocumentSheet data={data} />
        )}
      </div>
    </div>,
    document.body
  );
}
