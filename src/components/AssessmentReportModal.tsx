import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, FileText, Printer, X } from 'lucide-react';
import { BranchInfo, ClaimRecord } from '../types/claim';
import {
  ExtendedClaimRecord,
  JointAssessmentMode,
  SiteBrandingSettings,
} from '../types/portal';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import {
  createMarkupPdfBlobUrl,
  downloadMarkupAsPdf,
  escapePdfHtml,
} from '../utils/pdfExport';

export interface AssessmentReportData {
  organizationAmharicName: string;
  organizationEnglishName: string;
  districtLabel: string;
  branchName: string;
  claimNumber: string;
  referenceNumber: string;
  policyNo: string;
  reportDate: string;
  insuredName: string;
  insuredPhone: string;
  vehicleType: string;
  insuredPlateNo: string;
  yearOfManufacture: string;
  thirdPartyPlateNo: string;
  chassisNo: string;
  engineNo: string;
  inspectionLocation: string;
  assessmentType: 'Joint' | 'Non-Joint';
  jointAssessmentMode?: JointAssessmentMode;
  jointDealerName?: string;
  assessmentSummary: string;
  recommendedScope: string;
  preliminaryFindings: string;
  partsToReplace: string[];
  partsToRepair: string[];
  surveyedBy: string;
  surveyedBySignature: string;
  checkedBy: string;
  checkedBySignature: string;
  approvedBy?: string;
  approvedBySignature?: string;
  isNonDrivable?: boolean;
  clientFeedbackStatus: string;
  reportStage: 'Final Approved Assessment' | 'Preliminary Assessment';
}

export function buildAssessmentReportData(
  claim: ClaimRecord | ExtendedClaimRecord,
  branches: BranchInfo[] = [],
  overrides?: Partial<AssessmentReportData>,
  branding?: SiteBrandingSettings
): AssessmentReportData {
  const ext = claim as ExtendedClaimRecord;
  const pre = ext.preliminaryReport;
  const uw = ext.underwritingDetails;
  const primaryReq = ext.assessmentRequests?.[0];
  const requesterBranchId = primaryReq?.preparedByBranchId || claim.form.branchId;
  const branch =
    branches.find((b) => b.id === requesterBranchId) ||
    branches.find((b) => b.id === claim.form.branchId);
  const companyName = branding?.organizationName || 'MCS';

  return {
    organizationAmharicName:
      overrides?.organizationAmharicName !== undefined
        ? overrides.organizationAmharicName
        : branding?.preliminarySurveyHeaderAmharic?.trim() ||
          branding?.organizationNameAmharic?.trim() ||
          branding?.policeReportHeaderAmharic?.trim() ||
          '',
    organizationEnglishName: overrides?.organizationEnglishName || companyName,
    districtLabel:
      overrides?.districtLabel ||
      pre?.districtLabel ||
      primaryReq?.preparedByBranchAmharicName ||
      branch?.amharicName ||
      primaryReq?.preparedByBranchName ||
      claim.branchName,
    branchName:
      overrides?.branchName ||
      primaryReq?.preparedByBranchName ||
      branch?.name ||
      claim.branchName,
    claimNumber:
      overrides?.claimNumber ||
      claim.claimNumber ||
      pre?.claimFileNo ||
      claim.referenceNumber,
    referenceNumber: claim.referenceNumber,
    policyNo: uw?.policyNo || claim.form.policyNo,
    reportDate:
      overrides?.reportDate ||
      pre?.inspectionDate ||
      new Date().toISOString().slice(0, 10),
    insuredName:
      overrides?.insuredName ||
      resolveInsuredNames(claim.form).bilingual ||
      claim.form.insuredName,
    insuredPhone: claim.form.insuredPhone,
    vehicleType: overrides?.vehicleType || pre?.vehicleType || claim.form.vehicleMake,
    insuredPlateNo:
      overrides?.insuredPlateNo || pre?.insuredPlateNo || claim.form.plateNumber,
    yearOfManufacture:
      overrides?.yearOfManufacture ||
      pre?.yearOfManufacture ||
      claim.form.vehicleYear,
    thirdPartyPlateNo: overrides?.thirdPartyPlateNo || pre?.thirdPartyPlateNo || '',
    chassisNo: overrides?.chassisNo || pre?.chassisNo || uw?.chassisNo || '',
    engineNo: overrides?.engineNo || uw?.engineNo || '',
    inspectionLocation:
      overrides?.inspectionLocation ||
      pre?.inspectionLocation ||
      ext.handoverDetails?.storageLocation ||
      claim.form.accidentPlace,
    assessmentType:
      overrides?.assessmentType || ext.assessmentType || pre?.assessmentType || 'Joint',
    jointAssessmentMode:
      overrides?.jointAssessmentMode ||
      ext.jointAssessmentMode ||
      pre?.jointAssessmentMode,
    jointDealerName:
      overrides?.jointDealerName || ext.jointDealerName || pre?.jointDealerName,
    assessmentSummary:
      overrides?.assessmentSummary ||
      claim.surveyorReportSummary ||
      pre?.findings ||
      claim.form.damageToOwnVehicle,
    recommendedScope:
      overrides?.recommendedScope || pre?.recommendedScope || '',
    preliminaryFindings: overrides?.preliminaryFindings || pre?.findings || '',
    partsToReplace: overrides?.partsToReplace || pre?.partsToReplace || [],
    partsToRepair: overrides?.partsToRepair || pre?.partsToRepair || [],
    surveyedBy:
      overrides?.surveyedBy ||
      pre?.surveyedBy ||
      ext.assignedSurveyorName ||
      pre?.preparedByName ||
      '',
    surveyedBySignature:
      overrides?.surveyedBySignature || pre?.surveyedBySignature || '',
    checkedBy:
      overrides?.checkedBy ||
      pre?.checkedBy ||
      pre?.verifiedByName ||
      (claim.form?.drivableStatus !== 'non_drivable'
        ? ext.assignedSurveyorBy
        : '') ||
      '',
    checkedBySignature:
      overrides?.checkedBySignature || pre?.checkedBySignature || '',
    approvedBy:
      overrides?.approvedBy || pre?.approvedBy || pre?.approvedByName || '',
    approvedBySignature:
      overrides?.approvedBySignature || pre?.approvedBySignature || '',
    isNonDrivable:
      overrides?.isNonDrivable ??
      claim.form?.drivableStatus === 'non_drivable',
    clientFeedbackStatus: claim.clientFeedbackStatus
      ? claim.clientFeedbackStatus
      : claim.clientApprovalPending
      ? 'Pending Client Approval'
      : 'Recorded',
    reportStage:
      overrides?.reportStage ||
      (claim.surveyorReportSummary
        ? 'Final Approved Assessment'
        : 'Preliminary Assessment'),
  };
}

export function buildAssessmentReportPdfHtml(
  data: AssessmentReportData
): string {
  const replaceList = data.partsToReplace.filter((item) => item.trim().length > 0);
  const repairList = data.partsToRepair.filter((item) => item.trim().length > 0);
  const partsRowCount = Math.max(replaceList.length, repairList.length);

  const partsSectionHtml =
    partsRowCount > 0
      ? `<div style="margin-top:18px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;color:#0f172a;">
            Assessed Parts Breakdown (የሚለወጡ እና የሚስተካከሉ ዕቃዎች ዝርዝር)
          </div>
          <table style="width:100%;border-collapse:collapse;border:1px solid #0f172a;font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #0f172a;">
                <th style="width:36px;border-right:1px solid #94a3b8;padding:6px;text-align:center;">ተ.ቁ</th>
                <th style="width:45%;border-right:2px solid #0f172a;padding:6px;text-align:left;">የሚለወጡ ዕቃዎች ዝርዝር (Replace)</th>
                <th style="width:36px;border-right:1px solid #94a3b8;padding:6px;text-align:center;">ተ.ቁ</th>
                <th style="width:45%;padding:6px;text-align:left;">የሚስተካከሉ ዕቃዎች ዝርዝር (Repair)</th>
              </tr>
            </thead>
            <tbody>
              ${Array.from({ length: partsRowCount }, (_, idx) => {
                const rep = replaceList[idx] || '';
                const fix = repairList[idx] || '';
                return `<tr style="border-bottom:1px solid #cbd5e1;">
                  <td style="border-right:1px solid #cbd5e1;padding:5px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;">${rep ? idx + 1 : ''}</td>
                  <td style="border-right:2px solid #0f172a;padding:5px 8px;">${escapePdfHtml(rep)}</td>
                  <td style="border-right:1px solid #cbd5e1;padding:5px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;">${fix ? idx + 1 : ''}</td>
                  <td style="padding:5px 8px;">${escapePdfHtml(fix)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`
      : '';

  const assessmentTypeDisplay =
    data.assessmentType === 'Joint'
      ? data.jointAssessmentMode === 'Invoice Assessment'
        ? 'Joint Assessment (Invoice Assessment)'
        : data.jointAssessmentMode === 'Dealer Joint Assessment'
        ? data.jointDealerName
          ? `Joint Assessment · Dealer: ${data.jointDealerName}`
          : 'Joint Assessment (Dealer)'
        : 'Joint Assessment'
      : 'Non-Joint Assessment';

  const html = `
    <div style="color:#0f172a;background:#ffffff;">
      <div style="text-align:center;border-bottom:2px solid #065f46;padding-bottom:12px;">
        ${
          data.organizationAmharicName &&
          data.organizationAmharicName !== data.organizationEnglishName
            ? `<div style="font-size:18px;font-weight:700;">${escapePdfHtml(data.organizationAmharicName)}</div>`
            : ''
        }
        <div style="font-size:16px;font-weight:700;margin-top:2px;">${escapePdfHtml(data.organizationEnglishName || 'MCS')}</div>
        <div style="font-size:12px;color:#334155;margin-top:4px;">${escapePdfHtml(data.districtLabel)} · ${escapePdfHtml(data.branchName)}</div>
        <div style="font-size:14px;font-weight:700;color:#065f46;margin-top:8px;text-transform:uppercase;letter-spacing:0.03em;">MOTOR CLAIM TECHNICAL ASSESSMENT REPORT</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">${escapePdfHtml(data.reportStage)} · ${escapePdfHtml(assessmentTypeDisplay)} · ${escapePdfHtml(data.clientFeedbackStatus)}</div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 28px;font-size:12px;margin-top:14px;">
        <div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Claim No. (የካሳ ማህደር ቁ.):</span>
            <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${escapePdfHtml(data.claimNumber)}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Notification Ref.:</span>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.referenceNumber)}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Policy No.:</span>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.policyNo)}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Insured Name:</span>
            <span style="font-weight:600;text-align:right;">${escapePdfHtml(data.insuredName)}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Insured Phone:</span>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.insuredPhone)}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Assessment Date (ቀን):</span>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.reportDate)}</span>
          </div>
        </div>
        <div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Plate No. (የሰሌዳ ቁጥር):</span>
            <span style="font-family:'IBM Plex Mono',monospace;font-weight:700;">${escapePdfHtml(data.insuredPlateNo)}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Vehicle Type (ዓይነት):</span>
            <span style="font-weight:600;text-align:right;">${escapePdfHtml(data.vehicleType)}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Year of Mfg. (የስሪት ዘመን):</span>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.yearOfManufacture || '—')}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Chassis No. (የቻሲ ቁጥር):</span>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.chassisNo || '—')}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Third-Party Plate No.:</span>
            <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.thirdPartyPlateNo || '—')}</span>
          </div>
          <div style="border-bottom:1px solid #cbd5e1;padding:4px 0;display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;font-weight:600;">Inspection Location:</span>
            <span style="text-align:right;">${escapePdfHtml(data.inspectionLocation || '—')}</span>
          </div>
        </div>
      </div>

      <div style="margin-top:16px;border:1px solid #cbd5e1;border-radius:6px;padding:12px 14px;background:#f8fafc;font-size:12px;line-height:1.55;">
        <div style="font-weight:700;margin-bottom:4px;color:#0f172a;">Technical Assessment Findings &amp; Scope Summary</div>
        <div>${escapePdfHtml(data.assessmentSummary || '—')}</div>
        ${
          data.recommendedScope
            ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #e2e8f0;"><strong>Recommended Repair Scope:</strong> ${escapePdfHtml(data.recommendedScope)}</div>`
            : ''
        }
        ${
          data.preliminaryFindings &&
          data.preliminaryFindings !== data.assessmentSummary
            ? `<div style="margin-top:6px;color:#334155;"><strong>Preliminary Inspection Notes:</strong> ${escapePdfHtml(data.preliminaryFindings)}</div>`
            : ''
        }
      </div>

      ${partsSectionHtml}

      ${
        data.isNonDrivable
          ? `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:20px;">
              <div style="border:1px solid #0f172a;padding:10px 12px;font-size:11px;border-radius:4px;">
                <div style="font-weight:700;">PREPARED BY (SURVEYOR) :-</div>
                <div style="margin-top:6px;font-size:12px;font-weight:500;">${escapePdfHtml(data.surveyedBy || '—')}</div>
                <div style="margin-top:10px;"><strong>SIGNATURE:</strong> ${escapePdfHtml(data.surveyedBySignature || '_________________')}</div>
              </div>
              <div style="border:1px solid #0f172a;padding:10px 12px;font-size:11px;border-radius:4px;">
                <div style="font-weight:700;">CHECKED BY (SUPERVISOR) :-</div>
                <div style="margin-top:6px;font-size:12px;font-weight:500;">${escapePdfHtml(data.checkedBy || '—')}</div>
                <div style="margin-top:10px;"><strong>SIGNATURE:</strong> ${escapePdfHtml(data.checkedBySignature || '_________________')}</div>
              </div>
              <div style="border:1px solid #0f172a;padding:10px 12px;font-size:11px;border-radius:4px;">
                <div style="font-weight:700;">APPROVED BY (SURVEY HEAD) :-</div>
                <div style="margin-top:6px;font-size:12px;font-weight:500;">${escapePdfHtml(data.approvedBy || '—')}</div>
                <div style="margin-top:10px;"><strong>SIGNATURE:</strong> ${escapePdfHtml(data.approvedBySignature || '_________________')}</div>
              </div>
            </div>`
          : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px;">
              <div style="border:1px solid #0f172a;padding:10px 12px;font-size:11px;border-radius:4px;">
                <div style="font-weight:700;">SURVEYED BY :-</div>
                <div style="margin-top:6px;font-size:12px;font-weight:500;">${escapePdfHtml(data.surveyedBy || '—')}</div>
                <div style="margin-top:10px;"><strong>SIGNATURE:</strong> ${escapePdfHtml(data.surveyedBySignature || '_______________________')}</div>
              </div>
              <div style="border:1px solid #0f172a;padding:10px 12px;font-size:11px;border-radius:4px;">
                <div style="font-weight:700;">CHECKED / VERIFIED BY :-</div>
                <div style="margin-top:6px;font-size:12px;font-weight:500;">${escapePdfHtml(data.checkedBy || '—')}</div>
                <div style="margin-top:10px;"><strong>SIGNATURE:</strong> ${escapePdfHtml(data.checkedBySignature || '_______________________')}</div>
              </div>
            </div>`
      }
    </div>
  `;
  return html;
}

export async function downloadAssessmentReportPdf(
  data: AssessmentReportData
): Promise<void> {
  const html = buildAssessmentReportPdfHtml(data);
  const fileSlug = (data.claimNumber || data.referenceNumber || 'Claim').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug = (data.organizationEnglishName || 'MCS')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(html, `${orgSlug}_Assessment_Report_${fileSlug}.pdf`);
}

interface AssessmentReportModalProps {
  open: boolean;
  data: AssessmentReportData;
  initialViewMode?: 'form' | 'pdf';
  onClose: () => void;
}

export function AssessmentReportModal({
  open,
  data,
  initialViewMode = 'form',
  onClose,
}: AssessmentReportModalProps) {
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

    createMarkupPdfBlobUrl(buildAssessmentReportPdfHtml(data))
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
      await downloadAssessmentReportPdf(data);
    } finally {
      setDownloading(false);
    }
  };

  const replaceList = data.partsToReplace.filter((item) => item.trim().length > 0);
  const repairList = data.partsToRepair.filter((item) => item.trim().length > 0);
  const partsRowCount = Math.max(replaceList.length, repairList.length);

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Printable Technical Assessment Report"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[840px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (hidden when printing) */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Motor Claim Technical Assessment Report
            </p>
            <p className="text-[11px] text-slate-600">
              View as structured Details Form or A4 PDF Format, or print/download.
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
                Details Form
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
              Print Report
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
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
                title="Technical Assessment Report PDF Format"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <article className={`bg-white text-slate-900 ${viewMode === 'pdf' ? 'hidden print:block' : ''}`}>
          {/* Official Header */}
          <header className="border-b-2 border-emerald-800 pb-4 text-center">
            {data.organizationAmharicName &&
              data.organizationAmharicName !== data.organizationEnglishName && (
                <h1 className="text-lg font-bold text-slate-900">
                  {data.organizationAmharicName}
                </h1>
              )}
            <p className="text-base font-bold text-slate-900">
              {data.organizationEnglishName || 'MCS'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {data.districtLabel} · {data.branchName}
            </p>
            <p className="mt-2 font-display text-sm font-bold uppercase tracking-wide text-emerald-900">
              Motor Claim Technical Assessment Report
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {data.reportStage} ·{' '}
              {data.assessmentType === 'Joint'
                ? data.jointAssessmentMode === 'Invoice Assessment'
                  ? 'Joint Assessment (Invoice Assessment)'
                  : data.jointAssessmentMode === 'Dealer Joint Assessment'
                  ? data.jointDealerName
                    ? `Joint Assessment · Dealer: ${data.jointDealerName}`
                    : 'Joint Assessment (Dealer)'
                  : 'Joint Assessment'
                : 'Non-Joint Assessment'}{' '}
              · {data.clientFeedbackStatus}
            </p>
          </header>

          {/* Claim, Policy & Vehicle Particulars */}
          <section className="mt-4 grid grid-cols-1 gap-x-8 gap-y-1.5 text-xs sm:grid-cols-2 print:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">
                  Claim No. (የካሳ ማህደር ቁ.):
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {data.claimNumber}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">Notification Ref.:</span>
                <span className="font-mono text-slate-900">{data.referenceNumber}</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">Policy No.:</span>
                <span className="font-mono text-slate-900">{data.policyNo}</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">Insured Name:</span>
                <span className="font-medium text-slate-900 text-right">
                  {data.insuredName}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">Insured Phone:</span>
                <span className="font-mono text-slate-900">{data.insuredPhone}</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">
                  Assessment Date (ቀን):
                </span>
                <span className="font-mono text-slate-900">{data.reportDate}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">
                  Plate No. (የሰሌዳ ቁጥር):
                </span>
                <span className="font-mono font-semibold text-slate-900">
                  {data.insuredPlateNo}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">
                  Vehicle Type (ዓይነት):
                </span>
                <span className="font-medium text-slate-900 text-right">
                  {data.vehicleType}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">
                  Year of Mfg. (የስሪት ዘመን):
                </span>
                <span className="font-mono text-slate-900">
                  {data.yearOfManufacture || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">
                  Chassis No. (የቻሲ ቁጥር):
                </span>
                <span className="font-mono text-slate-900">{data.chassisNo || '—'}</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">
                  Third-Party Plate No.:
                </span>
                <span className="font-mono text-slate-900">
                  {data.thirdPartyPlateNo || '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-200 pb-1">
                <span className="font-medium text-slate-600">Inspection Location:</span>
                <span className="text-slate-900 text-right">
                  {data.inspectionLocation || '—'}
                </span>
              </div>
            </div>
          </section>

          {/* Assessment Summary & Scope */}
          <section className="print-avoid-break mt-4 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs">
            <p className="font-bold text-slate-900">
              Technical Assessment Findings &amp; Scope Summary
            </p>
            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-800">
              {data.assessmentSummary || '—'}
            </p>
            {data.recommendedScope && (
              <p className="mt-2 border-t border-slate-200 pt-2 text-slate-800">
                <span className="font-semibold">Recommended Repair Scope:</span>{' '}
                {data.recommendedScope}
              </p>
            )}
            {data.preliminaryFindings &&
              data.preliminaryFindings !== data.assessmentSummary && (
                <p className="mt-1.5 text-slate-700">
                  <span className="font-semibold">Preliminary Inspection Notes:</span>{' '}
                  {data.preliminaryFindings}
                </p>
              )}
          </section>

          {/* Assessed Parts Breakdown */}
          {partsRowCount > 0 && (
            <section className="mt-4">
              <p className="mb-1.5 text-xs font-bold text-slate-900">
                Assessed Parts Breakdown (የሚለወጡ እና የሚስተካከሉ ዕቃዎች ዝርዝር)
              </p>
              <table className="w-full border-collapse border border-slate-900 text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-900 bg-slate-100">
                    <th className="w-10 border-r border-slate-400 px-1.5 py-1.5 text-center font-bold">
                      ተ.ቁ
                    </th>
                    <th className="w-[44%] border-r-2 border-slate-900 px-2 py-1.5 text-left font-bold">
                      የሚለወጡ ዕቃዎች ዝርዝር (Replace)
                    </th>
                    <th className="w-10 border-r border-slate-400 px-1.5 py-1.5 text-center font-bold">
                      ተ.ቁ
                    </th>
                    <th className="w-[44%] px-2 py-1.5 text-left font-bold">
                      የሚስተካከሉ ዕቃዎች ዝርዝር (Repair)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: partsRowCount }, (_, idx) => {
                    const repItem = replaceList[idx] || '';
                    const fixItem = repairList[idx] || '';
                    return (
                      <tr key={idx} className="border-b border-slate-300">
                        <td className="border-r border-slate-300 px-1.5 py-1 text-center font-mono text-[11px] text-slate-600">
                          {repItem ? idx + 1 : ''}
                        </td>
                        <td className="border-r-2 border-slate-900 px-2 py-1 text-[11px]">
                          {repItem}
                        </td>
                        <td className="border-r border-slate-300 px-1.5 py-1 text-center font-mono text-[11px] text-slate-600">
                          {fixItem ? idx + 1 : ''}
                        </td>
                        <td className="px-2 py-1 text-[11px]">{fixItem}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}

          {/* Sign-Off Block */}
          {data.isNonDrivable ? (
            <section className="print-avoid-break mt-5 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3 print:grid-cols-3">
              <div className="rounded border border-slate-900 p-3">
                <p className="text-[11px] font-bold">PREPARED BY (SURVEYOR) :-</p>
                <p className="mt-1 min-h-[18px] font-medium text-slate-900">
                  {data.surveyedBy || '—'}
                </p>
                <p className="mt-2 text-[11px] font-bold">
                  SIGNATURE:{' '}
                  <span className="font-normal">
                    {data.surveyedBySignature || '_________________'}
                  </span>
                </p>
              </div>
              <div className="rounded border border-slate-900 p-3">
                <p className="text-[11px] font-bold">CHECKED BY (SUPERVISOR) :-</p>
                <p className="mt-1 min-h-[18px] font-medium text-slate-900">
                  {data.checkedBy || '—'}
                </p>
                <p className="mt-2 text-[11px] font-bold">
                  SIGNATURE:{' '}
                  <span className="font-normal">
                    {data.checkedBySignature || '_________________'}
                  </span>
                </p>
              </div>
              <div className="rounded border border-slate-900 p-3">
                <p className="text-[11px] font-bold">
                  APPROVED BY (SURVEY HEAD) :-
                </p>
                <p className="mt-1 min-h-[18px] font-medium text-slate-900">
                  {data.approvedBy || '—'}
                </p>
                <p className="mt-2 text-[11px] font-bold">
                  SIGNATURE:{' '}
                  <span className="font-normal">
                    {data.approvedBySignature || '_________________'}
                  </span>
                </p>
              </div>
            </section>
          ) : (
            <section className="print-avoid-break mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 print:grid-cols-2">
              <div className="rounded border border-slate-900 p-3">
                <p className="text-[11px] font-bold">SURVEYED BY :-</p>
                <p className="mt-1 min-h-[18px] font-medium text-slate-900">
                  {data.surveyedBy || '—'}
                </p>
                <p className="mt-2 text-[11px] font-bold">
                  SIGNATURE:{' '}
                  <span className="font-normal">
                    {data.surveyedBySignature || '_______________________'}
                  </span>
                </p>
              </div>
              <div className="rounded border border-slate-900 p-3">
                <p className="text-[11px] font-bold">CHECKED / VERIFIED BY :-</p>
                <p className="mt-1 min-h-[18px] font-medium text-slate-900">
                  {data.checkedBy || '—'}
                </p>
                <p className="mt-2 text-[11px] font-bold">
                  SIGNATURE:{' '}
                  <span className="font-normal">
                    {data.checkedBySignature || '_______________________'}
                  </span>
                </p>
              </div>
            </section>
          )}
        </article>
      </div>
    </div>,
    document.body
  );
}
