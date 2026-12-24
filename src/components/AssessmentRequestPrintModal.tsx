import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Eye, FileText, Printer, X } from 'lucide-react';
import type { BranchInfo } from '../types/claim';
import type {
  ClaimAssessmentRequestRecord,
  ExtendedClaimRecord,
  SiteBrandingSettings,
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
import { resolveAssessmentRequestSenderBranchName } from '../utils/preliminaryReportTitle';

export const DEFAULT_ASSESSMENT_REQ_ORG_AMHARIC = 'የኢትዮጵያ መድን ድርጅት';
export const DEFAULT_ASSESSMENT_REQ_TITLE_AMHARIC =
  'የተጎዳ ተሽከርካሪ / ንብረት የግምገማ መጠየቂያ ቅጽ';
export const DEFAULT_ASSESSMENT_REQ_TITLE_ENGLISH =
  'DAMAGE ASSESSMENT REQUEST FORM';

export interface AssessmentRequestSheetData {
  organizationAmharicName: string;
  organizationEnglishName: string;
  organizationShortName: string;
  senderBranchName: string;
  senderBranchAmharicName: string;
  safeLogoUrl?: string;
  safeRightLogoUrl?: string;
  dateFormat: CalendarDateFormat;
  claimFileNo: string;
  claimRef: string;
  requestId: string;
  requestStatus: string;
  partyType: string;
  thirdPartyDamageCategory?: string;
  thirdPartyVehicleRequester?: string;
  beneficiaryDisplay?: string;
  assessmentTypeDisplay: string;
  toRecipient: string;
  fromDepartment: string;
  insuredNameDisplay: string;
  insuredPlateNumber: string;
  ownerOrClaimantName: string;
  damagedItemLabel: string;
  plateNumber: string;
  vehicleOrPropertyType: string;
  policyNo: string;
  chassisNo: string;
  engineNo: string;
  sumInsuredETB?: number;
  drivableStatusLabel: string;
  accidentDate: string;
  accidentLocation: string;
  damageSummary: string;
  preliminaryReportStatus: string;
  preparedByName: string;
  preparedAt: string;
  approvedByName: string;
  approvedAt: string;
  assignedSupervisorName?: string;
  assignedSurveyorName?: string;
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

function resolveAssessmentRequestLeftLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
    branding?.releaseRequestLogoDataUrl,
    branding?.preliminarySurveyLogoDataUrl,
    branding?.policyVerificationLogoDataUrl,
    branding?.postRepairAssessmentLogoDataUrl,
    branding?.logoDataUrl,
  ];
  for (const url of candidates) {
    const trimmed = url?.trim();
    if (isSafeImageSource(trimmed)) return trimmed;
  }
  return undefined;
}

function resolveAssessmentRequestRightLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const candidates = [
    branding?.releaseRequestRightLogoDataUrl,
    branding?.policyVerificationRightLogoDataUrl,
    branding?.postRepairAssessmentRightLogoDataUrl,
  ];
  for (const url of candidates) {
    const trimmed = url?.trim();
    if (isSafeImageSource(trimmed)) return trimmed;
  }
  return undefined;
}

export function formatAssessmentRequestDateDisplay(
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

export function buildAssessmentRequestSheetData(
  claim: ExtendedClaimRecord,
  req: ClaimAssessmentRequestRecord,
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings
): AssessmentRequestSheetData {
  const isPrimary = req.sequenceNo === 1;
  const senderBranchName =
    resolveAssessmentRequestSenderBranchName(claim, req, branches) ||
    claim.branchName ||
    '';
  const branchRecord = branches.find(
    (b) => b.id === (req.preparedByBranchId || claim.form.branchId)
  );
  const senderBranchAmharicName =
    req.preparedByBranchAmharicName?.trim() ||
    branchRecord?.amharicName?.trim() ||
    '';

  const companyName = branding?.organizationName || 'MCS';
  const companyShort = branding?.organizationShortName || companyName || 'MCS';
  const orgAmharic =
    branding?.organizationNameAmharic?.trim() ||
    DEFAULT_ASSESSMENT_REQ_ORG_AMHARIC;

  const assessmentType = req.assessmentType || claim.assessmentType || 'Joint';
  const jointMode =
    req.jointAssessmentMode ||
    (isPrimary ? claim.jointAssessmentMode : undefined);
  const jointDealer =
    req.jointDealerName || (isPrimary ? claim.jointDealerName : undefined);
  const assessmentTypeDisplay =
    assessmentType !== 'Joint'
      ? 'Non-Joint Assessment'
      : jointMode === 'Invoice Assessment'
      ? 'Joint Assessment · Invoice Assessment'
      : jointDealer
      ? `Joint Assessment · Dealer: ${jointDealer}`
      : 'Joint Assessment';

  const names = resolveInsuredNames(claim.form);
  const uw = claim.underwritingDetails;
  const defaultVehicleDesc = [claim.form.vehicleMake, claim.form.vehicleYear]
    .filter(Boolean)
    .join(' · ')
    .trim();

  const supervisorName =
    req.assignedSupervisorName ||
    (isPrimary ? claim.assignedSupervisorName : undefined);
  const surveyorName =
    req.assignedSurveyorName ||
    (isPrimary ? claim.assignedSurveyorName : undefined);

  const isThirdPartyVehicleRecipient =
    req.partyType === 'Third Party' &&
    req.thirdPartyDamageCategory !== 'Property' &&
    req.thirdPartyDamageCategory !== 'Injury';
  const toRecipient = isThirdPartyVehicleRecipient
    ? supervisorName
      ? `Branch Survey Supervisor (${supervisorName})`
      : `Branch Survey Supervisor${senderBranchName ? ` · ${senderBranchName}` : ''}`
    : supervisorName
    ? `Surveyor Supervisor / Head Surveyor (${supervisorName})`
    : 'Principal / Senior Surveyor & Survey Supervisor';

  const fromDepartment = senderBranchName
    ? `Claim Administration · ${senderBranchName}`
    : 'Claim Administration Department';

  const isApproved = req.status === 'Approved';
  const approvedByName = isApproved
    ? req.approvedByName ||
      (isPrimary ? claim.assessmentRequestApprovedBy : undefined) ||
      'Claim Manager'
    : req.status === 'Returned'
    ? 'Returned for Revision'
    : req.status === 'Pending Approval'
    ? 'Pending Manager Approval'
    : 'Draft — Not Yet Submitted';
  const approvedAt = isApproved
    ? req.approvedAt ||
      (isPrimary ? claim.assessmentRequestApprovedAt : undefined) ||
      req.preparedAt ||
      '—'
    : '—';

  const sumInsuredETB =
    req.partyType === 'Insured' && uw?.sumInsuredETB !== undefined
      ? Number(uw.sumInsuredETB)
      : undefined;

  const isThirdParty = req.partyType === 'Third Party';
  const isThirdPartyVehicle =
    isThirdParty &&
    req.thirdPartyDamageCategory !== 'Property' &&
    req.thirdPartyDamageCategory !== 'Injury';
  const policeTpVehicles =
    claim.receivedPoliceReportFile?.thirdPartyDamageDetails?.vehicles || [];
  const invTpVehicles =
    claim.investigationReport?.thirdPartyDamageDetails?.vehicles || [];
  const recordedTpVehicles =
    policeTpVehicles.length > 0 ? policeTpVehicles : invTpVehicles;
  const fallbackThirdPartyPlate = (() => {
    if (!isThirdPartyVehicle || recordedTpVehicles.length === 0) return '';
    const claimantNorm = (req.ownerOrClaimantName || '').trim().toLowerCase();
    if (claimantNorm) {
      const matched = recordedTpVehicles.find(
        (v) =>
          v.plateNumber?.trim() &&
          (v.ownerName || '').trim().toLowerCase() === claimantNorm
      );
      if (matched?.plateNumber?.trim()) return matched.plateNumber.trim();
    }
    const uniquePlates = Array.from(
      new Set(
        recordedTpVehicles
          .map((v) => v.plateNumber?.trim() || '')
          .filter(Boolean)
      )
    );
    return uniquePlates.join(', ');
  })();
  const resolvedPlateNumber =
    req.plateNumber?.trim() ||
    (isThirdParty ? fallbackThirdPartyPlate : claim.form.plateNumber || '') ||
    '—';
  const resolvedBeneficiary = isThirdParty
    ? req.thirdPartyVehicleRequester === 'Insurance'
      ? 'Insurance (ኢንሹራንስ)'
      : req.thirdPartyVehicleRequester === 'Owner'
      ? 'Owner (ባለቤት)'
      : req.thirdPartyDamageCategory === 'Vehicle'
      ? 'Owner (ባለቤት)'
      : 'Owner / Claimant (ባለቤት / ጠያቂ)'
    : 'Insured (መድን ገቢ)';

  return {
    organizationAmharicName: orgAmharic,
    organizationEnglishName: companyName,
    organizationShortName: companyShort,
    senderBranchName,
    senderBranchAmharicName,
    safeLogoUrl: resolveAssessmentRequestLeftLogoUrl(branding),
    safeRightLogoUrl: resolveAssessmentRequestRightLogoUrl(branding),
    dateFormat: normalizeCalendarDateFormat(
      branding?.policyVerificationDateFormat ||
        branding?.releaseRequestDateFormat,
      'both'
    ),
    claimFileNo: claim.claimNumber || claim.referenceNumber,
    claimRef: claim.referenceNumber,
    requestId: req.id,
    requestStatus: req.status,
    partyType: req.partyType,
    thirdPartyDamageCategory: req.thirdPartyDamageCategory,
    thirdPartyVehicleRequester: req.thirdPartyVehicleRequester,
    beneficiaryDisplay: resolvedBeneficiary,
    assessmentTypeDisplay,
    toRecipient,
    fromDepartment,
    insuredNameDisplay:
      names.bilingual || claim.form.insuredName || '—',
    insuredPlateNumber: claim.form.plateNumber?.trim() || '—',
    ownerOrClaimantName:
      req.ownerOrClaimantName?.trim() ||
      (req.partyType === 'Insured'
        ? names.bilingual || claim.form.insuredName || '—'
        : '—'),
    damagedItemLabel: req.damagedItemLabel || '—',
    plateNumber: resolvedPlateNumber,
    vehicleOrPropertyType:
      req.vehicleOrPropertyType?.trim() ||
      (req.partyType === 'Insured' ? defaultVehicleDesc : '') ||
      '—',
    policyNo: uw?.policyNo || claim.form.policyNo || '—',
    chassisNo: req.partyType === 'Insured' ? uw?.chassisNo || '—' : '—',
    engineNo: req.partyType === 'Insured' ? uw?.engineNo || '—' : '—',
    sumInsuredETB,
    drivableStatusLabel:
      claim.form.drivableStatus === 'drivable' ? 'Drivable' : 'Non-Drivable',
    accidentDate: claim.form.accidentDate || '',
    accidentLocation: claim.form.accidentPlace || '—',
    damageSummary:
      req.damageSummary?.trim() ||
      claim.investigationSummary?.trim() ||
      claim.form.accidentDescription?.trim() ||
      '—',
    preliminaryReportStatus: req.preliminaryReportStatus || 'Not Started',
    preparedByName: req.preparedByName || 'Claim Adjuster',
    preparedAt: req.preparedAt || '—',
    approvedByName,
    approvedAt,
    assignedSupervisorName: supervisorName,
    assignedSurveyorName: surveyorName,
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
    <text x="60" y="106" text-anchor="middle" font-size="6.4" font-weight="700" fill="#0f172a" font-family="serif">ASSESSMENT</text>
  </svg>`;
}

export function buildAssessmentRequestPdfHtml(
  data: AssessmentRequestSheetData
): string {
  const esc = escapePdfHtml;
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    DEFAULT_ASSESSMENT_REQ_ORG_AMHARIC;
  const branchLine = [data.senderBranchAmharicName, data.senderBranchName]
    .filter(Boolean)
    .join(' · ');
  const formattedApprovedDate = formatAssessmentRequestDateDisplay(
    data.approvedAt,
    data.dateFormat
  );
  const formattedAccidentDate = formatAssessmentRequestDateDisplay(
    data.accidentDate,
    data.dateFormat
  );

  const leftLogoHtml = data.safeLogoUrl
    ? `<img src="${esc(data.safeLogoUrl)}" alt="Organization Logo" style="width:76px;height:76px;object-fit:contain;display:block;" />`
    : buildSealSvgMarkup(data.organizationShortName, data.organizationEnglishName);

  const rightLogoHtml = data.safeRightLogoUrl
    ? `<img src="${esc(data.safeRightLogoUrl)}" alt="Secondary Emblem" style="width:86px;height:72px;object-fit:contain;display:block;" />`
    : '';

  const isThirdParty = data.partyType === 'Third Party';
  const isThirdPartyVehicle =
    isThirdParty &&
    data.thirdPartyDamageCategory !== 'Property' &&
    data.thirdPartyDamageCategory !== 'Injury';
  const partyDetail = [
    data.partyType,
    data.thirdPartyDamageCategory,
    data.thirdPartyVehicleRequester
      ? `Beneficiary: ${data.thirdPartyVehicleRequester}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return `
    <div style="position:relative;color:#0f172a;background:#ffffff;padding:18px 22px 26px;min-height:920px;font-family:'DM Sans','Noto Sans Ethiopic',Georgia,serif;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
        <div style="width:92px;flex-shrink:0;">${leftLogoHtml}</div>
        <div style="flex:1;text-align:center;padding-top:6px;">
          <div style="font-size:17px;font-weight:700;color:#0f172a;">${esc(orgAmharic)}</div>
          <div style="margin-top:2px;font-size:12px;font-weight:700;color:#334155;">${esc(data.organizationEnglishName)}</div>
          ${
            branchLine
              ? `<div style="margin-top:4px;font-size:12.5px;font-weight:700;color:#0f172a;">${esc(branchLine)}</div>`
              : ''
          }
        </div>
        <div style="width:92px;flex-shrink:0;display:flex;justify-content:flex-end;">${rightLogoHtml}</div>
      </div>

      <div style="margin-top:16px;border-top:2px solid #0f172a;border-bottom:2px solid #0f172a;padding:9px 10px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="flex:1;text-align:center;">
          <div style="font-size:15px;font-weight:700;color:#0f172a;">${esc(DEFAULT_ASSESSMENT_REQ_TITLE_AMHARIC)}</div>
          <div style="margin-top:3px;font-size:11.5px;font-weight:700;letter-spacing:0.06em;color:#334155;">${esc(DEFAULT_ASSESSMENT_REQ_TITLE_ENGLISH)}</div>
        </div>
        ${
          data.requestStatus === 'Approved'
            ? `<div style="border:1.5px solid #065f46;color:#065f46;background:#ecfdf5;padding:4px 10px;font-size:10.5px;font-weight:700;border-radius:4px;white-space:nowrap;">APPROVED</div>`
            : data.requestStatus === 'Returned'
            ? `<div style="border:1.5px solid #be123c;color:#9f1239;background:#fff1f2;padding:4px 10px;font-size:10.5px;font-weight:700;border-radius:4px;white-space:nowrap;">RETURNED · PREVIEW</div>`
            : `<div style="border:1.5px solid #b45309;color:#92400e;background:#fffbeb;padding:4px 10px;font-size:10.5px;font-weight:700;border-radius:4px;white-space:nowrap;">${esc(
                data.requestStatus === 'Pending Approval'
                  ? 'PREVIEW · PENDING APPROVAL'
                  : 'DRAFT PREVIEW'
              )}</div>`
        }
      </div>

      <div style="margin-top:14px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:11.5px;color:#0f172a;border:1px solid #cbd5e1;background:#f8fafc;padding:8px 12px;">
        <div><strong>Claim File No.:</strong> <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(data.claimFileNo)}</span></div>
        <div><strong>Notification Ref:</strong> <span style="font-family:'IBM Plex Mono',monospace;">${esc(data.claimRef)}</span></div>
        <div><strong>Request ID:</strong> <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${esc(data.requestId)}</span></div>
        <div><strong>${data.requestStatus === 'Approved' ? 'Approved Date:' : 'Status:'}</strong> <span style="font-family:'IBM Plex Mono','Noto Sans Ethiopic',monospace;">${esc(data.requestStatus === 'Approved' ? formattedApprovedDate : data.requestStatus)}</span></div>
      </div>

      <div style="margin-top:14px;">
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;font-weight:700;color:#0f172a;">
          A. Assessment Request Routing · የግምገማ ጥያቄ መምሪያ መረጃ
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <tbody>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:50%;">
                <div style="font-size:10px;color:#475569;">TO · ለ</div>
                <div style="font-weight:700;margin-top:2px;">${esc(data.toRecipient)}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:50%;">
                <div style="font-size:10px;color:#475569;">FROM · ከ</div>
                <div style="font-weight:700;margin-top:2px;">${esc(data.fromDepartment)}</div>
              </td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Party Category · የግምገማው ወገን</div>
                <div style="font-weight:700;margin-top:2px;">${esc(partyDetail)}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#ecfdf5;">
                <div style="font-size:10px;color:#065f46;font-weight:600;">Kind of Survey Requested · የግምገማ ዓይነት</div>
                <div style="font-weight:700;color:#064e3b;margin-top:2px;">${esc(data.assessmentTypeDisplay)}</div>
              </td>
            </tr>
            ${
              isThirdParty
                ? `<tr>
                    <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f0f9ff;">
                      <div style="font-size:10px;color:#075985;font-weight:600;">${esc(
                        isThirdPartyVehicle
                          ? 'Third Party Vehicle Plate No. · የሶስተኛ ወገን ተሽከርካሪ ሠሌዳ ቁጥር'
                          : 'Third Party Plate No. · ሠሌዳ ቁጥር'
                      )}</div>
                      <div style="font-family:'IBM Plex Mono',monospace;font-size:12.5px;font-weight:700;color:#0c4a6e;margin-top:2px;">${esc(data.plateNumber)}</div>
                    </td>
                    <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#f0f9ff;">
                      <div style="font-size:10px;color:#075985;font-weight:600;">Beneficiary (Owner / Insurance) · ተጠቃሚ (ባለቤት / ኢንሹራንስ)</div>
                      <div style="font-weight:700;color:#0c4a6e;margin-top:2px;">${esc(data.beneficiaryDisplay || '—')}</div>
                    </td>
                  </tr>`
                : `<tr>
                    <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#ecfdf5;">
                      <div style="font-size:10px;color:#065f46;font-weight:600;">Assessment Description · የግምገማው መግለጫ</div>
                      <div style="font-weight:700;color:#064e3b;margin-top:2px;">${esc(data.damagedItemLabel)}</div>
                    </td>
                    <td style="border:1px solid #cbd5e1;padding:6px 8px;background:#ecfdf5;">
                      <div style="font-size:10px;color:#065f46;font-weight:600;">Beneficiary (Insured / Owner / Insurance) · ተጠቃሚ</div>
                      <div style="font-weight:700;color:#064e3b;margin-top:2px;">${esc(data.beneficiaryDisplay || 'Insured (መድን ገቢ)')}</div>
                    </td>
                  </tr>`
            }
          </tbody>
        </table>
      </div>

      <div style="margin-top:14px;">
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;font-weight:700;color:#0f172a;">
          B. Insured, Vehicle / Damaged Item &amp; Policy Particulars · የተጎዳ ንብረትና የመድን ዝርዝር
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <tbody>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:50%;">
                <div style="font-size:10px;color:#475569;">Insured Full Name · የመድን ገቢ ሙሉ ስም</div>
                <div style="font-weight:700;margin-top:2px;">${esc(data.insuredNameDisplay)}</div>
                ${
                  isThirdParty && data.insuredPlateNumber && data.insuredPlateNumber !== '—'
                    ? `<div style="font-size:10px;color:#475569;margin-top:2px;">Insured Plate No.: <span style="font-family:'IBM Plex Mono',monospace;font-weight:600;color:#0f172a;">${esc(data.insuredPlateNumber)}</span></div>`
                    : ''
                }
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;width:50%;">
                <div style="font-size:10px;color:#475569;">Owner / Claimant Name · ባለቤት / ጠያቂ ስም</div>
                <div style="font-weight:700;margin-top:2px;">${esc(data.ownerOrClaimantName)}</div>
              </td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Damaged Item / Target · የተጎዳ ተሽከርካሪ/ንብረት</div>
                <div style="font-weight:700;margin-top:2px;">${esc(data.damagedItemLabel)}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">${esc(
                  isThirdPartyVehicle
                    ? 'Third Party Vehicle Plate No. · የሶስተኛ ወገን ሠሌዳ ቁጥር'
                    : 'Plate No. · ሠሌዳ ቁጥር'
                )}</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(data.plateNumber)}</div>
              </td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Vehicle / Property Type &amp; Year</div>
                <div style="font-weight:600;margin-top:2px;">${esc(data.vehicleOrPropertyType)}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Policy No. · የፖሊሲ ቁጥር</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(data.policyNo)}</div>
              </td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Chassis No. / Engine No.</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:600;margin-top:2px;">${esc(data.chassisNo)} / ${esc(data.engineNo)}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Accident Date &amp; Place · የአደጋ ቀንና ቦታ</div>
                <div style="font-weight:600;margin-top:2px;">${esc(formattedAccidentDate)} · ${esc(data.accidentLocation)}</div>
              </td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">Drivable Condition</div>
                <div style="font-weight:600;margin-top:2px;">${esc(data.drivableStatusLabel)}</div>
              </td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">
                <div style="font-size:10px;color:#475569;">${data.sumInsuredETB !== undefined ? 'Sum Insured · የመድን ዋጋ' : 'Preliminary Survey Status'}</div>
                <div style="font-family:'IBM Plex Mono',monospace;font-weight:700;margin-top:2px;">${esc(
                  data.sumInsuredETB !== undefined
                    ? `${formatBirrAmount(data.sumInsuredETB)} Birr`
                    : data.preliminaryReportStatus
                )}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="margin-top:14px;">
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;font-weight:700;color:#0f172a;">
          C. Description of Accident &amp; Damage Scope · የአደጋውና የጉዳቱ መግለጫ
        </div>
        <div style="border:1px solid #cbd5e1;border-top:0;padding:10px 12px;font-size:11.5px;line-height:1.6;min-height:68px;white-space:pre-wrap;">
          ${esc(data.damageSummary)}
        </div>
      </div>

      ${
        data.assignedSupervisorName || data.assignedSurveyorName
          ? `<div style="margin-top:14px;border:1px solid #cbd5e1;background:#f8fafc;padding:8px 12px;font-size:11.5px;display:flex;flex-wrap:wrap;gap:24px;">
              ${
                data.assignedSupervisorName
                  ? `<div><strong>Assigned Supervisor:</strong> ${esc(data.assignedSupervisorName)}</div>`
                  : ''
              }
              ${
                data.assignedSurveyorName
                  ? `<div><strong>Assigned Surveyor:</strong> ${esc(data.assignedSurveyorName)}</div>`
                  : ''
              }
            </div>`
          : ''
      }

      <div style="margin-top:34px;display:flex;justify-content:space-between;gap:24px;">
        <div style="flex:1;border-top:1px solid #334155;padding-top:6px;font-size:11.5px;color:#0f172a;">
          <div style="font-weight:700;">Prepared By (Claim Adjuster)</div>
          <div style="margin-top:3px;">${esc(data.preparedByName)}</div>
          <div style="font-size:10.5px;color:#475569;margin-top:2px;">${esc(data.preparedAt)}</div>
        </div>
        <div style="flex:1;border-top:1px solid #334155;padding-top:6px;font-size:11.5px;color:#0f172a;">
          <div style="font-weight:700;">Approved By (Claim Manager)</div>
          <div style="margin-top:3px;">${esc(data.approvedByName)}</div>
          <div style="font-size:10.5px;color:#475569;margin-top:2px;">${esc(data.approvedAt)}</div>
        </div>
      </div>
    </div>
  `;
}

export async function downloadAssessmentRequestPdf(
  data: AssessmentRequestSheetData
): Promise<void> {
  const html = buildAssessmentRequestPdfHtml(data);
  const claimSlug = (data.claimFileNo || data.claimRef || 'Assessment').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const reqSlug = (data.requestId || 'AR-1').replace(/[^a-zA-Z0-9_-]/g, '_');
  const orgSlug =
    (data.organizationShortName || data.organizationEnglishName || 'MCS')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(
    html,
    `${orgSlug}_Assessment_Request_${claimSlug}_${reqSlug}.pdf`
  );
}

export function AssessmentRequestDocumentSheet({
  data,
  compact = false,
}: {
  data: AssessmentRequestSheetData;
  compact?: boolean;
}) {
  const orgAmharic =
    data.organizationAmharicName?.trim() ||
    data.organizationEnglishName ||
    DEFAULT_ASSESSMENT_REQ_ORG_AMHARIC;
  const branchLine = [data.senderBranchAmharicName, data.senderBranchName]
    .filter(Boolean)
    .join(' · ');
  const formattedApprovedDate = formatAssessmentRequestDateDisplay(
    data.approvedAt,
    data.dateFormat
  );
  const formattedAccidentDate = formatAssessmentRequestDateDisplay(
    data.accidentDate,
    data.dateFormat
  );
  const isThirdParty = data.partyType === 'Third Party';
  const isThirdPartyVehicle =
    isThirdParty &&
    data.thirdPartyDamageCategory !== 'Property' &&
    data.thirdPartyDamageCategory !== 'Injury';
  const partyDetail = [
    data.partyType,
    data.thirdPartyDamageCategory,
    data.thirdPartyVehicleRequester
      ? `Beneficiary: ${data.thirdPartyVehicleRequester}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className={`text-slate-900 ${compact ? 'text-[10px] space-y-2.5' : 'text-xs space-y-4'}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex w-20 shrink-0 items-start justify-start">
          {data.safeLogoUrl ? (
            <img
              src={data.safeLogoUrl}
              alt="Organization Logo"
              className="h-16 w-16 object-contain"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-800 font-serif text-xs font-bold text-slate-900">
              {(data.organizationShortName || 'MCS').slice(0, 6)}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 pt-1 text-center">
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
            {orgAmharic}
          </h1>
          <p className="text-xs font-bold text-slate-700">
            {data.organizationEnglishName}
          </p>
          {branchLine && (
            <p className="mt-1 text-xs font-bold text-slate-900 sm:text-sm">
              {branchLine}
            </p>
          )}
        </div>
        <div className="flex w-20 shrink-0 items-start justify-end">
          {data.safeRightLogoUrl && (
            <img
              src={data.safeRightLogoUrl}
              alt="Secondary Emblem"
              className="h-16 w-20 object-contain"
            />
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 border-y-2 border-slate-900 px-3 py-2.5">
        <div className="min-w-0 flex-1 text-center">
          <p className="text-base font-bold text-slate-900">
            {DEFAULT_ASSESSMENT_REQ_TITLE_AMHARIC}
          </p>
          <p className="mt-0.5 text-xs font-bold tracking-wider text-slate-700">
            {DEFAULT_ASSESSMENT_REQ_TITLE_ENGLISH}
          </p>
        </div>
        {data.requestStatus === 'Approved' ? (
          <span className="inline-flex items-center gap-1 rounded border border-emerald-700 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-900 whitespace-nowrap">
            <CheckCircle2 className="h-3.5 w-3.5" />
            APPROVED
          </span>
        ) : data.requestStatus === 'Returned' ? (
          <span className="inline-flex items-center gap-1 rounded border border-rose-700 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-900 whitespace-nowrap">
            RETURNED · PREVIEW
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded border border-amber-700 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 whitespace-nowrap">
            {data.requestStatus === 'Pending Approval'
              ? 'PREVIEW · PENDING APPROVAL'
              : 'DRAFT PREVIEW'}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-300 bg-slate-50 px-3 py-2 text-xs">
        <span>
          <strong>Claim File No.:</strong>{' '}
          <span className="font-mono font-bold">{data.claimFileNo}</span>
        </span>
        <span>
          <strong>Notification Ref:</strong>{' '}
          <span className="font-mono">{data.claimRef}</span>
        </span>
        <span>
          <strong>Request ID:</strong>{' '}
          <span className="font-mono font-bold">{data.requestId}</span>
        </span>
        <span>
          <strong>
            {data.requestStatus === 'Approved' ? 'Approved Date:' : 'Status:'}
          </strong>{' '}
          <span className="font-mono tabular-nums">
            {data.requestStatus === 'Approved'
              ? formattedApprovedDate
              : data.requestStatus}
          </span>
        </span>
      </div>

      <div className="border border-slate-300">
        <div className="border-b border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-900">
          A. Assessment Request Routing · የግምገማ ጥያቄ መምሪያ መረጃ
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">TO · ለ</p>
            <p className="mt-0.5 font-bold text-slate-900">{data.toRecipient}</p>
          </div>
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">FROM · ከ</p>
            <p className="mt-0.5 font-bold text-slate-900">{data.fromDepartment}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              Party Category · የግምገማው ወገን
            </p>
            <p className="mt-0.5 font-bold text-slate-900">{partyDetail}</p>
          </div>
          <div className="bg-emerald-50/70 p-2.5">
            <p className="text-[10px] font-semibold text-emerald-900">
              Kind of Survey Requested · የግምገማ ዓይነት
            </p>
            <p className="mt-0.5 font-bold text-emerald-950">
              {data.assessmentTypeDisplay}
            </p>
          </div>
        </div>
        {isThirdParty ? (
          <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 bg-sky-50/70 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="p-2.5">
              <p className="text-[10px] font-semibold text-sky-900">
                {isThirdPartyVehicle
                  ? 'Third Party Vehicle Plate No. · የሶስተኛ ወገን ተሽከርካሪ ሠሌዳ ቁጥር'
                  : 'Third Party Plate No. · ሠሌዳ ቁጥር'}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-sky-950">
                {data.plateNumber}
              </p>
            </div>
            <div className="p-2.5">
              <p className="text-[10px] font-semibold text-sky-900">
                Beneficiary (Owner / Insurance) · ተጠቃሚ (ባለቤት / ኢንሹራንስ)
              </p>
              <p className="mt-0.5 font-bold text-sky-950">
                {data.beneficiaryDisplay || '—'}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 bg-emerald-50/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="p-2.5">
              <p className="text-[10px] font-semibold text-emerald-900">
                Assessment Description · የግምገማው መግለጫ
              </p>
              <p className="mt-0.5 font-bold text-emerald-950">
                {data.damagedItemLabel}
              </p>
            </div>
            <div className="p-2.5">
              <p className="text-[10px] font-semibold text-emerald-900">
                Beneficiary (Insured / Owner / Insurance) · ተጠቃሚ
              </p>
              <p className="mt-0.5 font-bold text-emerald-950">
                {data.beneficiaryDisplay || 'Insured (መድን ገቢ)'}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="border border-slate-300">
        <div className="border-b border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-900">
          B. Insured, Vehicle / Damaged Item &amp; Policy Particulars · የተጎዳ ንብረትና የመድን ዝርዝር
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              Insured Full Name · የመድን ገቢ ሙሉ ስም
            </p>
            <p className="mt-0.5 font-bold text-slate-900">
              {data.insuredNameDisplay}
            </p>
            {isThirdParty &&
              data.insuredPlateNumber &&
              data.insuredPlateNumber !== '—' && (
                <p className="mt-0.5 text-[10px] text-slate-600">
                  Insured Plate No.:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {data.insuredPlateNumber}
                  </span>
                </p>
              )}
          </div>
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              Owner / Claimant Name · ባለቤት / ጠያቂ ስም
            </p>
            <p className="mt-0.5 font-bold text-slate-900">
              {data.ownerOrClaimantName}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              Damaged Item / Target · የተጎዳ ተሽከርካሪ/ንብረት
            </p>
            <p className="mt-0.5 font-bold text-slate-900">
              {data.damagedItemLabel}
            </p>
          </div>
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              {isThirdPartyVehicle
                ? 'Third Party Vehicle Plate No. · የሶስተኛ ወገን ሠሌዳ ቁጥር'
                : 'Plate No. · ሠሌዳ ቁጥር'}
            </p>
            <p className="mt-0.5 font-mono font-bold text-slate-900">
              {data.plateNumber}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              Vehicle / Property Type &amp; Year
            </p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {data.vehicleOrPropertyType}
            </p>
          </div>
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">Policy No. · የፖሊሲ ቁጥር</p>
            <p className="mt-0.5 font-mono font-bold text-slate-900">
              {data.policyNo}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">Chassis No. / Engine No.</p>
            <p className="mt-0.5 font-mono font-semibold text-slate-900">
              {data.chassisNo} / {data.engineNo}
            </p>
          </div>
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              Accident Date &amp; Place · የአደጋ ቀንና ቦታ
            </p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {formattedAccidentDate} · {data.accidentLocation}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">Drivable Condition</p>
            <p className="mt-0.5 font-semibold text-slate-900">
              {data.drivableStatusLabel}
            </p>
          </div>
          <div className="p-2.5">
            <p className="text-[10px] text-slate-500">
              {data.sumInsuredETB !== undefined
                ? 'Sum Insured · የመድን ዋጋ'
                : 'Preliminary Survey Status'}
            </p>
            <p className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
              {data.sumInsuredETB !== undefined
                ? `${formatBirrAmount(data.sumInsuredETB)} Birr`
                : data.preliminaryReportStatus}
            </p>
          </div>
        </div>
      </div>

      <div className="border border-slate-300">
        <div className="border-b border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-900">
          C. Description of Accident &amp; Damage Scope · የአደጋውና የጉዳቱ መግለጫ
        </div>
        <div className="min-h-16 whitespace-pre-wrap p-3 text-xs leading-relaxed text-slate-900">
          {data.damageSummary}
        </div>
      </div>

      {(data.assignedSupervisorName || data.assignedSurveyorName) && (
        <div className="flex flex-wrap gap-6 border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900">
          {data.assignedSupervisorName && (
            <span>
              <strong>Assigned Supervisor:</strong> {data.assignedSupervisorName}
            </span>
          )}
          {data.assignedSurveyorName && (
            <span>
              <strong>Assigned Surveyor:</strong> {data.assignedSurveyorName}
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 pt-6 sm:grid-cols-2">
        <div className="border-t border-slate-700 pt-2">
          <p className="font-bold text-slate-900">Prepared By (Claim Adjuster)</p>
          <p className="mt-0.5 text-slate-800">{data.preparedByName}</p>
          <p className="font-mono text-[10px] text-slate-500">{data.preparedAt}</p>
        </div>
        <div className="border-t border-slate-700 pt-2">
          <p className="font-bold text-slate-900">Approved By (Claim Manager)</p>
          <p className="mt-0.5 text-slate-800">{data.approvedByName}</p>
          <p className="font-mono text-[10px] text-slate-500">{data.approvedAt}</p>
        </div>
      </div>
    </div>
  );
}

interface AssessmentRequestPrintModalProps {
  open: boolean;
  data: AssessmentRequestSheetData;
  initialViewMode?: 'form' | 'pdf';
  onClose: () => void;
}

export function AssessmentRequestPrintModal({
  open,
  data,
  initialViewMode = 'form',
  onClose,
}: AssessmentRequestPrintModalProps) {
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

    createMarkupPdfBlobUrl(buildAssessmentRequestPdfHtml(data))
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
      await downloadAssessmentRequestPdf(data);
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Damage Assessment Request Form"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[840px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {DEFAULT_ASSESSMENT_REQ_TITLE_ENGLISH} ({data.requestId})
            </p>
            <p className="text-[11px] text-slate-600">
              {data.requestStatus === 'Approved'
                ? 'Approved damage assessment request ready for print or PDF export.'
                : data.requestStatus === 'Pending Approval'
                ? 'Print preview before Claim Manager approval — ready to review, print, or export as PDF.'
                : data.requestStatus === 'Returned'
                ? 'Preview of returned assessment request — revise and resubmit for approval.'
                : 'Draft print preview before submission — ready to review, print, or export as PDF.'}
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
                title="Assessment Request PDF Preview"
                src={pdfPreviewUrl}
                className="h-[72vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            )}
          </div>
        ) : (
          <AssessmentRequestDocumentSheet data={data} />
        )}
      </div>
    </div>,
    document.body
  );
}
