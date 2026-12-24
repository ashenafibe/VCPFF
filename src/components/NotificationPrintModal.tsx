import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, FileText, KeyRound, Printer, X } from 'lucide-react';
import { ClaimRecord } from '../types/claim';
import { ExtendedClaimRecord, SiteBrandingSettings } from '../types/portal';
import {
  buildNotificationPdfHtml,
  downloadNotificationPdf,
} from '../utils/notificationPdf';
import { createMarkupPdfBlobUrl } from '../utils/pdfExport';
import { extractNotificationDate } from '../utils/branchHelpers';
import { formatDualDate, formatTimestampWithEc } from '../utils/ethiopianCalendar';

interface NotificationPrintModalProps {
  open: boolean;
  record: ClaimRecord | ExtendedClaimRecord;
  branding?: SiteBrandingSettings;
  issuedAccessKey?: string;
  initialViewMode?: 'form' | 'pdf';
  onClose: () => void;
}

export function NotificationPrintModal({
  open,
  record,
  branding,
  issuedAccessKey,
  initialViewMode = 'form',
  onClose,
}: NotificationPrintModalProps) {
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [downloading, setDownloading] = useState(false);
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
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setGeneratingPreview(true);
    setPreviewError('');

    const html = buildNotificationPdfHtml(record, {
      branding,
      issuedAccessKey,
    });
    createMarkupPdfBlobUrl(html)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setPdfPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewError('Unable to generate PDF preview. Use Print or Download PDF.');
        }
      })
      .finally(() => {
        if (!cancelled) setGeneratingPreview(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [open, viewMode, record, branding, issuedAccessKey]);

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

  const f = record.form;
  const orgName =
    branding?.organizationName || 'MCS';
  const orgNameAmharic = branding?.organizationNameAmharic?.trim() || '';
  const showValue = (val?: string) => (val && val.trim() ? val : '—');
  const imageEvidence = (f.evidenceFiles || []).filter(
    (file) => Boolean(file.previewUrl) && file.type.startsWith('image/')
  );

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
      await downloadNotificationPdf(record, {
        branding,
        issuedAccessKey,
      });
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Printable Motor Accident Notification Form"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[860px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Motor Accident Notification Form · የመኪና አደጋ ማስታወቂያ ቅጽ
            </p>
            <p className="text-[11px] text-slate-600">
              Official notification copy {issuedAccessKey ? 'with Client Portal Access Key' : ''}.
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
                <FileText className={`h-3.5 w-3.5 ${viewMode === 'form' ? '' : 'text-[#0d1b2a]'}`} />
                Form View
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
                <Eye className={`h-3.5 w-3.5 ${viewMode === 'pdf' ? '' : 'text-[#0d1b2a]'}`} />
                PDF Format
              </button>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Notification Form
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
              {downloading ? 'Generating PDF...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5 text-[#0d1b2a]" />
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
                title="Motor Accident Notification PDF Preview"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <article
          className={`bg-white text-slate-900 ${
            viewMode === 'pdf' ? 'hidden print:block' : ''
          }`}
        >
          <header className="print-avoid-break flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
            <div className="flex items-start gap-3">
              {branding?.logoDataUrl && (
                <img
                  src={branding.logoDataUrl}
                  alt={branding.logoAlt || orgName}
                  referrerPolicy="no-referrer"
                  className="h-11 w-auto max-w-[140px] object-contain shrink-0"
                />
              )}
              <div>
                {orgNameAmharic && (
                  <p className="text-sm font-bold text-slate-800">
                    {orgNameAmharic}
                  </p>
                )}
                <p className="font-display text-lg font-bold text-slate-900">
                  {orgName}
                </p>
                <h2 className="mt-0.5 font-display text-xl font-bold tracking-tight text-slate-900">
                  Notification of Motor Accident · የመኪና አደጋ ማስታወቂያ ቅጽ
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Notification Date:{' '}
                  <span className="font-mono tabular-nums">
                    {formatDualDate(
                      f.notificationDate || extractNotificationDate(record.submittedAt),
                      { compact: true }
                    )}
                  </span>{' '}
                  · Submitted:{' '}
                  <span className="font-mono tabular-nums">
                    {formatTimestampWithEc(record.submittedAt)}
                  </span>{' '}
                  · Assigned Branch:{' '}
                  <span className="font-semibold text-slate-900">
                    {record.branchName} ({record.branchCode})
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-right print:bg-white">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Notification Reference No.
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-900">
                {record.referenceNumber}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Claim No.:{' '}
                <span className="font-mono font-semibold text-slate-800">
                  {record.claimNumber || 'Assigned by Claim Adjuster'}
                </span>
              </p>
            </div>
          </header>

          {issuedAccessKey && (
            <div className="print-avoid-break mt-5 rounded-lg border border-amber-300 bg-amber-50/80 p-4 print:bg-amber-50">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                <KeyRound className="h-4 w-4 text-[#0d1b2a]" />
                Client Portal Access Details (Keep Safe for Claim Tracking)
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-medium uppercase text-amber-900">
                    Reference Number
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold text-slate-900">
                    {record.referenceNumber}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase text-amber-900">
                    Client Access Key
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold tracking-wider text-slate-900">
                    {issuedAccessKey}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-xs text-amber-900">
                Use your Reference Number and Client Access Key on My Claim Portal to track progress, review assessments, and print updates (BR-006).
              </p>
            </div>
          )}

          {/* Section 1 */}
          <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
              1. Policy &amp; Insured Particulars · የመድን ውልና የባለንብረት መረጃ
            </h3>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">
                  Assigned {branding?.organizationShortName || branding?.organizationName || 'MCS'} Branch
                </dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {record.branchName} ({record.branchCode})
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Policy Number</dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                  {showValue(f.policyNo)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Policy Renewal Date</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                  {showValue(f.renewalDate)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">
                  Notification Date (GC / Ethiopian Calendar)
                </dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                  {formatDualDate(
                    f.notificationDate || extractNotificationDate(record.submittedAt)
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Insured Full Name</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {showValue(f.insuredName)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Insured Telephone</dt>
                <dd className="mt-0.5 font-mono text-slate-900">
                  {showValue(f.insuredPhone)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Insured Email</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.insuredEmail)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Insured Address</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.insuredAddress)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Occupation</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.insuredOccupation)}
                </dd>
              </div>
              <div className="sm:col-span-3">
                <dt className="text-slate-500">Other Policy Held by Insured</dt>
                <dd className="mt-0.5 text-slate-900">
                  {f.hasOtherInsuredPolicy === 'yes'
                    ? `Yes — ${showValue(f.otherInsuredPolicyDetails)}`
                    : 'No'}
                </dd>
              </div>
            </dl>
          </section>

          {/* Section 2 */}
          <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
              2. Vehicle &amp; Driver Particulars · የተሽከርካሪና የአሽከርካሪ መረጃ
            </h3>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Make &amp; Model</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {showValue(f.vehicleMake)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Year of Manufacture</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                  {showValue(f.vehicleYear)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Registration Plate No.</dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                  {showValue(f.plateNumber)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Engine CC</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                  {showValue(f.engineCC)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Purpose of Use</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.purposeOfUse)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Carrying Capacity &amp; Load</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.carryingCapacityAndType)}
                </dd>
              </div>
              <div className="sm:col-span-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 print:bg-white">
                <dt className="text-slate-500">Vehicle Drivability &amp; Workflow Routing</dt>
                <dd className="mt-0.5 font-semibold text-emerald-900">
                  {f.drivableStatus === 'non_drivable'
                    ? `Non-Drivable (Requires Towing) — Destination: ${showValue(
                        f.towingDestination
                      )}`
                    : 'Drivable — Routed for Technical Survey Inspection'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Driver Full Name</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {showValue(f.driverName)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Driver Telephone</dt>
                <dd className="mt-0.5 font-mono text-slate-900">
                  {showValue(f.driverPhone)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Driver Age &amp; Occupation</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.driverAge)} · {showValue(f.driverOccupation)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Driver Address</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.driverAddress)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Driving License No. &amp; Grade</dt>
                <dd className="mt-0.5 font-mono text-slate-900">
                  {showValue(f.licenseNo)} ({showValue(f.licenseGrade)})
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">License Expiry Date (GC / EC)</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                  {f.licenseExpiryDate ? formatDualDate(f.licenseExpiryDate) : '—'}
                </dd>
              </div>
            </dl>
          </section>

          {/* Section 3 */}
          <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
              3. Accident Circumstances &amp; Police Report · የአደጋው ሁኔታና የፖሊስ ሪፖርት
            </h3>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Date &amp; Time of Accident (GC / EC)</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                  {f.accidentDate
                    ? `${formatDualDate(f.accidentDate)} at ${showValue(f.accidentTime)}`
                    : '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Exact Place of Accident</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {showValue(f.accidentPlace)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Police Particulars Taken</dt>
                <dd className="mt-0.5 text-slate-900">
                  {f.policeParticularsTaken === 'yes' ? 'Yes' : 'No'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Police Station</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.policeStation)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Investigating Officer</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.policeOfficerName)} ({showValue(f.policeOfficerId)})
                </dd>
              </div>
              <div className="sm:col-span-3">
                <dt className="text-slate-500">Detailed Description of Accident</dt>
                <dd className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-900 print:bg-white">
                  {showValue(f.accidentDescription)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Section 4 */}
          <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
              4. Damages, Injuries &amp; Evidence · ጉዳቶችና ማስረጃዎች
            </h3>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Damage to Insured Vehicle</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.damageToOwnVehicle)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Third-Party Property Damage</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.damageToThirdParty)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Personal Injuries Details</dt>
                <dd className="mt-0.5 text-slate-900">
                  {showValue(f.injuriesDetails)}
                </dd>
              </div>
            </dl>

            {f.sketchDataUrl && (
              <div className="mt-4 rounded-lg border border-slate-200 p-3">
                <p className="text-xs font-medium text-slate-600">
                  Recorded Sketch of Accident Scene
                </p>
                <img
                  src={f.sketchDataUrl}
                  alt="Accident scene sketch"
                  className="mt-2 max-h-56 w-full rounded border border-slate-200 object-contain"
                />
              </div>
            )}

            {(f.evidenceFiles || []).length > 0 && (
              <div className="mt-4 rounded-lg border border-slate-200 p-3">
                <p className="text-xs font-medium text-slate-600">
                  Attached Evidence ({f.evidenceFiles.length})
                </p>
                {imageEvidence.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {imageEvidence.map((img) => (
                      <div key={img.id} className="rounded border border-slate-200 p-1.5">
                        <img
                          src={img.previewUrl}
                          alt={img.name}
                          className="h-24 w-full rounded object-cover"
                        />
                        <p className="mt-1 truncate font-mono text-[10px] text-slate-500">
                          {img.name}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Section 5 */}
          <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
              5. Declaration &amp; Signatures · ማረጋገጫና ፊርማ
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">Driver Name</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {showValue(f.driverSignatureName)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">Insured Name</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {showValue(f.insuredSignatureName)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-slate-500">Declaration Date &amp; Desk</p>
                <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
                  {showValue(f.declarationDate)}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  {record.assignedAdjuster}
                </p>
              </div>
            </div>
          </section>
        </article>
      </div>
    </div>,
    document.body
  );
}
