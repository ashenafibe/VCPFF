import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  KeyRound,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  BranchInfo,
  ClaimNotificationFormData,
  ClaimRecord,
  DrivableStatus,
  UploadedEvidenceFile,
} from '../types/claim';
import { ClientAuthSession, SiteBrandingSettings } from '../types/portal';
import { downloadNotificationPdf } from '../utils/notificationPdf';
import { extractNotificationDate } from '../utils/branchHelpers';
import {
  normalizeIsoDateOnly,
  validateNotificationAndAccidentDates,
} from '../utils/claimDateValidation';
import { formatDualDate, formatTimestampWithEc } from '../utils/ethiopianCalendar';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import { AccidentSketchPad } from './AccidentSketchPad';
import { DualCalendarDateInput } from './DualCalendarDateInput';

interface ClaimNotificationFormProps {
  branding?: SiteBrandingSettings;
  branches?: BranchInfo[];
  preselectedBranchId?: string;
  preselectedDrivable?: DrivableStatus;
  onClaimSubmitted: (
    record: ClaimRecord,
    clientAccessKey?: string,
    clientSession?: ClientAuthSession
  ) => void;
  onTrackReference: (referenceNumber: string) => void;
}

const createEmptyForm = (
  branchId = 'head-office',
  drivableStatus: DrivableStatus = 'drivable'
): ClaimNotificationFormData => ({
  branchId,
  notificationDate: new Date().toISOString().slice(0, 10),
  policyNo: '',
  renewalDate: '',
  insuredName: '',
  insuredNameEnglish: '',
  insuredNameAmharic: '',
  insuredAddress: '',
  insuredPhone: '',
  insuredEmail: '',
  insuredOccupation: '',
  vehicleMake: '',
  vehicleYear: '',
  plateNumber: '',
  engineCC: '',
  purposeOfUse: 'Private Passenger',
  carryingCapacityAndType: '',
  drivableStatus,
  towingDestination: '',
  driverName: '',
  driverPhone: '',
  driverAddress: '',
  driverOccupation: '',
  driverAge: '',
  licenseNo: '',
  licenseGrade: '',
  licenseExpiryDate: '',
  accidentDate: new Date().toISOString().slice(0, 10),
  accidentTime: '10:30',
  accidentPlace: '',
  vehicleSpeedKmh: '',
  distanceFromNearSide: '',
  hornSounded: 'yes',
  insuredInVehicle: 'yes',
  accidentDescription: '',
  otherPartyOwnerDriver: '',
  responsibleOpinion: '',
  hasOtherInsuredPolicy: 'no',
  otherInsuredPolicyDetails: '',
  hasOtherDriverPolicy: 'no',
  otherDriverPolicyDetails: '',
  policeParticularsTaken: 'yes',
  policeStation: '',
  policeOfficerName: '',
  policeOfficerId: '',
  inVehicleWitnesses: '',
  independentWitnesses: '',
  noWitnessReason: '',
  damageToOwnVehicle: '',
  damageToThirdParty: '',
  injuriesDetails: '',
  sketchDataUrl: '',
  evidenceFiles: [],
  declarationAccepted: false,
  driverSignatureName: '',
  insuredSignatureName: '',
  declarationDate: new Date().toISOString().slice(0, 10),
});

export function ClaimNotificationForm({
  branding,
  branches = [],
  preselectedBranchId,
  preselectedDrivable,
  onClaimSubmitted,
  onTrackReference,
}: ClaimNotificationFormProps) {
  const { t } = useLanguage();
  const [step, setStep] = useState(1);
  const [maxStepReached, setMaxStepReached] = useState(1);
  const [accidentDateEdited, setAccidentDateEdited] = useState(false);
  const [form, setForm] = useState<ClaimNotificationFormData>(() =>
    createEmptyForm(
      preselectedBranchId || branches[0]?.id || '',
      preselectedDrivable || 'drivable'
    )
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedRecord, setSubmittedRecord] = useState<ClaimRecord | null>(null);
  const [issuedAccessKey, setIssuedAccessKey] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    setMaxStepReached((prev) => Math.max(prev, step));
  }, [step]);

  useEffect(() => {
    if (!submittedRecord) return;
    const el = document.getElementById('notify-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [submittedRecord]);

  useEffect(() => {
    if (preselectedBranchId) {
      setForm((prev) => ({ ...prev, branchId: preselectedBranchId }));
    }
  }, [preselectedBranchId]);

  useEffect(() => {
    if (branches.length > 0 && !branches.some((b) => b.id === form.branchId)) {
      setForm((prev) => ({ ...prev, branchId: branches[0].id }));
    }
  }, [branches, form.branchId]);

  useEffect(() => {
    if (preselectedDrivable) {
      setForm((prev) => ({ ...prev, drivableStatus: preselectedDrivable }));
    }
  }, [preselectedDrivable]);

  const updateField = <K extends keyof ClaimNotificationFormData>(
    key: K,
    value: ClaimNotificationFormData[K]
  ) => {
    if (key === 'accidentDate') {
      setAccidentDateEdited(true);
    }
    if (key === 'insuredNameEnglish' || key === 'insuredNameAmharic') {
      setForm((prev) => {
        const next = { ...prev, [key]: value };
        const nextEn = String(
          key === 'insuredNameEnglish' ? value : next.insuredNameEnglish || ''
        ).trim();
        const nextAm = String(
          key === 'insuredNameAmharic' ? value : next.insuredNameAmharic || ''
        ).trim();
        next.insuredName = nextEn || nextAm;
        return next;
      });
      if (errors.insuredName) {
        setErrors((prev) => {
          const next = { ...prev };
          delete next.insuredName;
          return next;
        });
      }
      return;
    }
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'notificationDate' || key === 'accidentDate') {
      setSubmitError('');
      setErrors((prev) => {
        const next = { ...prev };
        delete next.notificationDate;
        delete next.accidentDate;
        return next;
      });
      return;
    }
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const normalizedNotificationDate = normalizeIsoDateOnly(form.notificationDate);
  const normalizedAccidentDate = normalizeIsoDateOnly(form.accidentDate);
  const isNotificationBeforeAccident = Boolean(
    normalizedNotificationDate &&
      normalizedAccidentDate &&
      normalizedNotificationDate < normalizedAccidentDate
  );

  const idPrefix = branding?.idPrefix || 'EIC-';
  const companyName = branding?.organizationName || 'MCS';

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const uploaded: UploadedEvidenceFile = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          size: file.size,
          type: file.type,
          previewUrl: file.type.startsWith('image/') ? String(reader.result) : undefined,
          category: file.type.startsWith('image/') ? 'Accident Photo' : 'Police Report',
        };
        setForm((prev) => ({
          ...prev,
          evidenceFiles: [...prev.evidenceFiles, uploaded],
        }));
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removeEvidenceFile = (id: string) => {
    setForm((prev) => ({
      ...prev,
      evidenceFiles: prev.evidenceFiles.filter((f) => f.id !== id),
    }));
  };

  const updateEvidenceCategory = (
    id: string,
    category: UploadedEvidenceFile['category']
  ) => {
    setForm((prev) => ({
      ...prev,
      evidenceFiles: prev.evidenceFiles.map((f) =>
        f.id === id ? { ...f, category } : f
      ),
    }));
  };

  const validateStep = (currentStep: number): boolean => {
    const nextErrors: Record<string, string> = {};

    if (currentStep === 1) {
      if (!normalizedNotificationDate) {
        nextErrors.notificationDate = t.form.errors.notificationDate;
      } else if (
        (accidentDateEdited || maxStepReached >= 3) &&
        normalizedAccidentDate &&
        normalizedNotificationDate < normalizedAccidentDate
      ) {
        nextErrors.notificationDate = t.form.errors.notificationBeforeAccident;
      }
      if (!form.policyNo.trim()) nextErrors.policyNo = t.form.errors.policyNo;
      if (
        !form.insuredNameEnglish?.trim() &&
        !form.insuredNameAmharic?.trim() &&
        !form.insuredName.trim()
      ) {
        nextErrors.insuredName = t.form.errors.insuredName;
      }
      if (!form.insuredPhone.trim()) nextErrors.insuredPhone = t.form.errors.insuredPhone;
      if (!form.insuredAddress.trim()) nextErrors.insuredAddress = t.form.errors.insuredAddress;
    }

    if (currentStep === 2) {
      if (!form.vehicleMake.trim()) nextErrors.vehicleMake = t.form.errors.vehicleMake;
      if (!form.plateNumber.trim()) nextErrors.plateNumber = t.form.errors.plateNumber;
      if (!form.driverName.trim()) nextErrors.driverName = t.form.errors.driverName;
      if (!form.licenseNo.trim()) nextErrors.licenseNo = t.form.errors.licenseNo;
      if (form.drivableStatus === 'non_drivable' && !form.towingDestination.trim()) {
        nextErrors.towingDestination = `${t.form.errors.towingDestinationPrefix} ${companyName}.`;
      }
    }

    if (currentStep === 3) {
      if (!normalizedAccidentDate) {
        nextErrors.accidentDate = t.form.errors.accidentDate;
      } else if (
        normalizedNotificationDate &&
        normalizedNotificationDate < normalizedAccidentDate
      ) {
        nextErrors.accidentDate = t.form.errors.notificationBeforeAccident;
      }
      if (!form.accidentPlace.trim()) nextErrors.accidentPlace = t.form.errors.accidentPlace;
      if (!form.accidentDescription.trim()) {
        nextErrors.accidentDescription = t.form.errors.accidentDescription;
      }
    }

    if (currentStep === 4) {
      if (!form.damageToOwnVehicle.trim()) {
        nextErrors.damageToOwnVehicle = t.form.errors.damageToOwnVehicle;
      }
      if (!form.declarationAccepted) {
        nextErrors.declarationAccepted = t.form.errors.declarationAccepted;
      }
      if (!form.insuredSignatureName.trim()) {
        nextErrors.insuredSignatureName = t.form.errors.insuredSignatureName;
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((s) => Math.min(4, s + 1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dateValidation = validateNotificationAndAccidentDates(
      form.notificationDate,
      form.accidentDate
    );
    if (!dateValidation.ok) {
      const dateErrorMsg =
        dateValidation.reason === 'notification_before_accident'
          ? t.form.errors.notificationBeforeAccident
          : dateValidation.reason === 'missing_notification_date' ||
            dateValidation.reason === 'invalid_notification_date'
          ? t.form.errors.notificationDate
          : t.form.errors.accidentDate;
      setErrors((prev) => ({
        ...prev,
        ...(dateValidation.reason === 'notification_before_accident'
          ? {
              notificationDate: t.form.errors.notificationBeforeAccident,
              accidentDate: t.form.errors.notificationBeforeAccident,
            }
          : dateValidation.reason === 'missing_notification_date' ||
            dateValidation.reason === 'invalid_notification_date'
          ? { notificationDate: dateErrorMsg }
          : { accidentDate: dateErrorMsg }),
      }));
      setSubmitError(dateErrorMsg);
      return;
    }
    if (!validateStep(4)) return;
    setSubmitError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ form }),
      });
      const data = (await res.json()) as {
        claim?: ClaimRecord;
        clientAccessKey?: string;
        clientToken?: string;
        clientExpiresAt?: string;
        error?: string;
      };
      if (!res.ok || !data.claim) {
        setSubmitError(data.error || t.form.errors.submitFailed);
        return;
      }
      const clientSession =
        data.clientToken && data.clientExpiresAt
          ? {
              token: data.clientToken,
              expiresAt: data.clientExpiresAt,
              referenceNumber: data.claim.referenceNumber,
              accessKey: data.clientAccessKey || undefined,
            }
          : undefined;
      setIssuedAccessKey(data.clientAccessKey || '');
      onClaimSubmitted(data.claim, data.clientAccessKey, clientSession);
      setSubmittedRecord(data.claim);
    } catch {
      setSubmitError(t.form.errors.networkError);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRecord) {
    const f = submittedRecord.form;
    const orgName =
      branding?.organizationName || 'MCS';
    const showValue = (val?: string) => (val && val.trim() ? val : '—');
    const imageEvidence = f.evidenceFiles.filter(
      (file) => Boolean(file.previewUrl) && file.type.startsWith('image/')
    );

    return (
      <section
        id="notify-form"
        className="border-b border-slate-200 bg-white py-12 lg:py-20 print:border-0 print:py-0"
      >
        <div className="mx-auto max-w-5xl px-6 print:max-w-none print:px-0">
          {/* Top Action Bar (hidden when printing) */}
          <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#0d1b2a] shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t.form.submitted.bannerTitle}
                </p>
                <p className="text-xs text-slate-600">
                  {t.form.submitted.bannerDesc}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={async () => {
                  if (downloadingPdf) return;
                  setDownloadingPdf(true);
                  try {
                    await downloadNotificationPdf(submittedRecord, {
                      branding,
                      issuedAccessKey: issuedAccessKey || undefined,
                    });
                  } finally {
                    setDownloadingPdf(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                {downloadingPdf ? t.form.submitted.generatingPdf : t.form.submitted.downloadNotification}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Printer className="h-4 w-4 text-[#0d1b2a]" />
                {t.form.submitted.printForm}
              </button>
              <button
                type="button"
                onClick={() => onTrackReference(submittedRecord.referenceNumber)}
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {t.form.submitted.openMyClaimPortal}
              </button>
            </div>
          </div>

          {/* Complete Printable Official Notification Form */}
          <article className="rounded-xl border border-slate-300 bg-white p-6 sm:p-10 print:rounded-none print:border-slate-400 print:p-6">
            {/* Official Letterhead */}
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
                  <p className="font-display text-lg font-bold text-slate-900">
                    {orgName}
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold tracking-tight text-slate-900">
                    {t.form.submitted.docTitle}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Notification Date:{' '}
                    <span className="font-mono tabular-nums">
                      {formatDualDate(
                        f.notificationDate || extractNotificationDate(submittedRecord.submittedAt),
                        { compact: true }
                      )}
                    </span>{' '}
                    · Submitted:{' '}
                    <span className="font-mono tabular-nums">
                      {formatTimestampWithEc(submittedRecord.submittedAt)}
                    </span>{' '}
                    · Assigned Branch:{' '}
                    <span className="font-semibold text-slate-900">
                      {submittedRecord.branchName} ({submittedRecord.branchCode})
                    </span>
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-right print:bg-white">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {t.form.submitted.notificationRefLabel}
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-900">
                  {submittedRecord.referenceNumber}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {t.form.submitted.claimNoLabel}{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {submittedRecord.claimNumber || t.form.submitted.assignedByAdjuster}
                  </span>
                </p>
              </div>
            </header>

            {issuedAccessKey && (
              <div className="print-avoid-break mt-5 rounded-lg border border-amber-300 bg-amber-50/80 p-4 print:bg-amber-50">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                      <KeyRound className="h-4 w-4 text-[#0d1b2a]" />
                      {t.form.submitted.clientPortalAccessTitle}
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-[11px] font-medium uppercase text-amber-900">
                          {t.form.submitted.refNumberLabel}
                        </p>
                        <p className="mt-0.5 font-mono text-base font-bold text-slate-900">
                          {submittedRecord.referenceNumber}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium uppercase text-amber-900">
                          {t.form.submitted.accessKeyLabel}
                        </p>
                        <p className="mt-0.5 font-mono text-lg font-bold tracking-wider text-slate-900">
                          {issuedAccessKey}
                        </p>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-amber-900">
                      {t.form.submitted.accessKeyHelp}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(issuedAccessKey);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                    className="no-print inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0"
                  >
                    {copiedKey ? <Check className="h-3.5 w-3.5 text-[#0d1b2a]" /> : <Copy className="h-3.5 w-3.5 text-[#0d1b2a]" />}
                    {copiedKey ? t.form.submitted.copiedKey : t.form.submitted.copyKey}
                  </button>
                </div>
              </div>
            )}

            {/* Section 1: Policy & Insured */}
            <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                1. Policy &amp; Insured Particulars · የመድን ውልና የባለንብረት መረጃ
              </h3>
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-slate-500">Assigned {companyName} Branch</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {submittedRecord.branchName} ({submittedRecord.branchCode})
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
                <div className="sm:col-span-3">
                  <dt className="text-slate-500">Notification Date (GC / Ethiopian Calendar)</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                    {formatDualDate(
                      f.notificationDate || extractNotificationDate(submittedRecord.submittedAt)
                    )}
                  </dd>
                </div>
                {(() => {
                  const names = resolveInsuredNames(f);
                  return (
                    <>
                      <div>
                        <dt className="text-slate-500">Insured Full Name (English)</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {showValue(names.english)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">የመድን ገቢ ሙሉ ስም (Amharic)</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {showValue(names.amharic)}
                        </dd>
                      </div>
                    </>
                  );
                })()}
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

            {/* Section 2: Vehicle & Driver */}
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
                  <dd className="mt-0.5 font-mono text-slate-900">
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
                <div className="sm:col-span-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 print:bg-white">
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
                  <dd className="mt-0.5 font-semibold text-slate-900">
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
                <div className="sm:col-span-3">
                  <dt className="text-slate-500">Other Policy Held by Driver</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {f.hasOtherDriverPolicy === 'yes'
                      ? `Yes — ${showValue(f.otherDriverPolicyDetails)}`
                      : 'No'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Section 3: Accident Circumstances & Police */}
            <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                3. Accident Circumstances &amp; Police Report · የአደጋው ሁኔታና የፖሊስ ሪፖርት
              </h3>
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">Date &amp; Time of Accident (GC / EC)</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                    {f.accidentDate
                      ? `${formatDualDate(f.accidentDate)} at ${showValue(f.accidentTime)}`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Exact Place of Accident</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {showValue(f.accidentPlace)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Speed &amp; Distance from Near Side</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {f.vehicleSpeedKmh ? `${f.vehicleSpeedKmh} km/h` : '—'} ·{' '}
                    {showValue(f.distanceFromNearSide)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Horn Sounded / Insured in Vehicle</dt>
                  <dd className="mt-0.5 text-slate-900">
                    Horn: {f.hornSounded === 'yes' ? 'Yes' : 'No'} · Insured Present:{' '}
                    {f.insuredInVehicle === 'yes' ? 'Yes' : 'No'}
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
                  <dt className="text-slate-500">Investigating Officer &amp; ID</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {showValue(f.policeOfficerName)} ({showValue(f.policeOfficerId)})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Other Party Owner / Driver</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {showValue(f.otherPartyOwnerDriver)}
                  </dd>
                </div>
                <div className="sm:col-span-3">
                  <dt className="text-slate-500">Detailed Description of Accident</dt>
                  <dd className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 leading-relaxed text-slate-900 print:bg-white">
                    {showValue(f.accidentDescription)}
                  </dd>
                </div>
                <div className="sm:col-span-3">
                  <dt className="text-slate-500">Opinion on Responsible Party</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {showValue(f.responsibleOpinion)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Section 4: Damages, Witnesses, Sketch & Evidence */}
            <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                4. Damages, Injuries, Witnesses &amp; Evidence · ጉዳቶችና ምስክሮች
              </h3>
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Damage to Insured Vehicle</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-slate-900">
                    {showValue(f.damageToOwnVehicle)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Third-Party Property Damage</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-slate-900">
                    {showValue(f.damageToThirdParty)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">Personal Injuries Details</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-slate-900">
                    {showValue(f.injuriesDetails)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Witnesses in Vehicle</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {showValue(f.inVehicleWitnesses)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Independent Witnesses</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {f.independentWitnesses.trim()
                      ? f.independentWitnesses
                      : f.noWitnessReason.trim()
                      ? `None (${f.noWitnessReason})`
                      : '—'}
                  </dd>
                </div>
              </dl>

              {f.sketchDataUrl && (
                <div className="print-avoid-break mt-4 rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs font-medium text-slate-600">
                    Recorded Sketch of Accident Scene
                  </p>
                  <img
                    src={f.sketchDataUrl}
                    alt="Submitted accident scene sketch"
                    referrerPolicy="no-referrer"
                    className="mt-2 max-h-56 w-full rounded border border-slate-200 object-contain bg-white"
                  />
                </div>
              )}

              {f.evidenceFiles.length > 0 && (
                <div className="print-avoid-break mt-4 rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs font-medium text-slate-600">
                    Attached Evidence Documents &amp; Photos ({f.evidenceFiles.length})
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-slate-800">
                    {f.evidenceFiles.map((file) => (
                      <li key={file.id} className="font-mono">
                        · {file.name} ({file.category}, {Math.max(1, Math.round(file.size / 1024))} KB)
                      </li>
                    ))}
                  </ul>
                  {imageEvidence.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {imageEvidence.map((imgFile) => (
                        <div
                          key={imgFile.id}
                          className="overflow-hidden rounded border border-slate-200 bg-slate-50 p-1.5"
                        >
                          <img
                            src={imgFile.previewUrl}
                            alt={imgFile.name}
                            referrerPolicy="no-referrer"
                            className="h-28 w-full object-cover rounded-sm"
                          />
                          <p className="mt-1 truncate font-mono text-[11px] text-slate-600">
                            {imgFile.name}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Section 5: Declaration & Signatures */}
            <section className="print-avoid-break mt-6 border-t border-slate-200 pt-5">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-slate-900">
                5. Declaration &amp; Signatures · ማረጋገጫና ፊርማ
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                I/We hereby declare that the foregoing particulars and statements regarding the motor accident are true and accurate to the best of my/our knowledge and belief.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <p className="text-slate-500">Driver Name &amp; Signature</p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {showValue(f.driverSignatureName)}
                  </p>
                  <div className="mt-6 border-t border-dashed border-slate-300 pt-1 text-[11px] text-slate-400">
                    Signature
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <p className="text-slate-500">Insured Name &amp; Signature</p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {showValue(f.insuredSignatureName)}
                  </p>
                  <div className="mt-6 border-t border-dashed border-slate-300 pt-1 text-[11px] text-slate-400">
                    Signature
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <p className="text-slate-500">Declaration Date &amp; Assigned Desk</p>
                  <p className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
                    {showValue(f.declarationDate)}
                  </p>
                  <p className="mt-3 text-[11px] text-slate-600">
                    {submittedRecord.assignedAdjuster}
                  </p>
                </div>
              </div>
            </section>
          </article>

          {/* Bottom Print / Reset Actions (hidden when printing) */}
          <div className="no-print mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
            <p className="text-xs text-slate-600">
              {t.form.submitted.reportAnotherPrompt}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={async () => {
                  if (downloadingPdf) return;
                  setDownloadingPdf(true);
                  try {
                    await downloadNotificationPdf(submittedRecord, {
                      branding,
                      issuedAccessKey: issuedAccessKey || undefined,
                    });
                  } finally {
                    setDownloadingPdf(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {downloadingPdf ? t.form.submitted.generatingPdf : t.form.submitted.downloadNotification}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5 text-[#0d1b2a]" />
                {t.form.submitted.printForm}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedRecord(null);
                  setIssuedAccessKey('');
                  setAccidentDateEdited(false);
                  setMaxStepReached(1);
                  setErrors({});
                  setSubmitError('');
                  setForm(
                    createEmptyForm(
                      preselectedBranchId || branches[0]?.id || '',
                      preselectedDrivable || 'drivable'
                    )
                  );
                  setStep(1);
                }}
                className="text-sm font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
              >
                {t.form.submitted.submitAnother}
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="notify-form"
      className="no-print border-b border-slate-200 bg-white py-16 lg:py-24"
    >
      <div className="mx-auto max-w-5xl px-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-emerald-800">
              {t.form.sectionTag}
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              {t.form.sectionTitle}
            </h2>
          </div>
        </div>

        {/* Stepper Bar */}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((stepId, idx) => {
            const isActive = step === stepId;
            const isCompleted = step > stepId;
            return (
              <button
                key={stepId}
                type="button"
                onClick={() => {
                  if (stepId < step || validateStep(step)) {
                    setStep(stepId);
                  }
                }}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  isActive
                    ? 'border-emerald-800 bg-emerald-50/60'
                    : isCompleted
                    ? 'border-slate-300 bg-slate-50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      isActive ? 'text-emerald-800' : 'text-slate-500'
                    }`}
                  >
                    {t.form.stepPrefix}
                    {stepId}
                  </span>
                  {isCompleted && (
                    <span className="text-emerald-800 font-medium">{t.form.doneLabel}</span>
                  )}
                </div>
                <p className="mt-1 font-display text-sm font-semibold text-slate-900 truncate">
                  {t.form.stepTitles[idx]}
                </p>
                <p className="text-xs text-slate-500 truncate">{t.form.stepSubtitles[idx]}</p>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="mt-8 rounded-xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8">
          {/* STEP 1: Branch, Policy & Insured */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {t.form.step1Heading}
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  {t.form.step1DescPrefix} {companyName} {t.form.step1DescSuffix}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.branchLabel}
                  </label>
                  <select
                    value={form.branchId}
                    onChange={(e) => updateField('branchId', e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    {branches.length === 0 ? (
                      <option value="">{t.form.noBranchesOption}</option>
                    ) : (
                      branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name} ({branch.amharicName})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.notificationDateLabel}
                  </label>
                  <DualCalendarDateInput
                    value={form.notificationDate || ''}
                    min={
                      (accidentDateEdited || maxStepReached >= 3) && normalizedAccidentDate
                        ? normalizedAccidentDate
                        : undefined
                    }
                    onChange={(nextGc) => updateField('notificationDate', nextGc)}
                    ariaLabelPrefix={t.form.notificationDateLabel}
                    required={true}
                    className="mt-1.5"
                  />
                  {(errors.notificationDate ||
                    ((accidentDateEdited || maxStepReached >= 3) &&
                      isNotificationBeforeAccident)) && (
                    <p className="mt-1 text-xs text-rose-700">
                      {errors.notificationDate || t.form.errors.notificationBeforeAccident}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.policyNoLabel}
                  </label>
                  <input
                    type="text"
                    placeholder={`e.g. ${idPrefix}${t.form.policyNoPlaceholder}`}
                    value={form.policyNo}
                    onChange={(e) => updateField('policyNo', e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  {errors.policyNo && (
                    <p className="mt-1 text-xs text-rose-700">{errors.policyNo}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.renewalDateLabel}
                  </label>
                  <input
                    type="date"
                    value={form.renewalDate}
                    onChange={(e) => updateField('renewalDate', e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-3.5 sm:grid-cols-2">
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <span className="text-sm font-medium text-slate-800">
                      {t.form.insuredNameGroupLabel}
                    </span>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.insuredNameEnglishLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      placeholder={t.form.insuredNameEnglishPlaceholder}
                      value={form.insuredNameEnglish || ''}
                      onChange={(e) => updateField('insuredNameEnglish', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.insuredNameAmharicLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      placeholder={t.form.insuredNameAmharicPlaceholder}
                      value={form.insuredNameAmharic || ''}
                      onChange={(e) => updateField('insuredNameAmharic', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs text-slate-500">
                      {t.form.insuredNameHint}
                    </p>
                    {errors.insuredName && (
                      <p className="mt-1 text-xs text-rose-700">{errors.insuredName}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.insuredPhoneLabel}
                  </label>
                  <input
                    type="tel"
                    placeholder="+251 91 ..."
                    value={form.insuredPhone}
                    onChange={(e) => updateField('insuredPhone', e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  {errors.insuredPhone && (
                    <p className="mt-1 text-xs text-rose-700">{errors.insuredPhone}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.insuredEmailLabel}
                  </label>
                  <input
                    type="email"
                    placeholder="name@example.et"
                    value={form.insuredEmail}
                    onChange={(e) => updateField('insuredEmail', e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.insuredOccupationLabel}
                  </label>
                  <input
                    type="text"
                    placeholder={t.form.insuredOccupationPlaceholder}
                    value={form.insuredOccupation}
                    onChange={(e) => updateField('insuredOccupation', e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-800">
                    {t.form.insuredAddressLabel}
                  </label>
                  <input
                    type="text"
                    placeholder={t.form.insuredAddressPlaceholder}
                    value={form.insuredAddress}
                    onChange={(e) => updateField('insuredAddress', e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  {errors.insuredAddress && (
                    <p className="mt-1 text-xs text-rose-700">{errors.insuredAddress}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Insured Vehicle & Driver */}
          {step === 2 && (
            <div className="space-y-8">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {t.form.step2VehicleHeading}
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.vehicleMakeLabel}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Toyota Corolla"
                      value={form.vehicleMake}
                      onChange={(e) => updateField('vehicleMake', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.vehicleMake && (
                      <p className="mt-1 text-xs text-rose-700">{errors.vehicleMake}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.vehicleYearLabel}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 2022"
                      value={form.vehicleYear}
                      onChange={(e) => updateField('vehicleYear', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.plateNumberLabel}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. AA 2 B 48120"
                      value={form.plateNumber}
                      onChange={(e) => updateField('plateNumber', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.plateNumber && (
                      <p className="mt-1 text-xs text-rose-700">{errors.plateNumber}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.engineCCLabel}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 1800"
                      value={form.engineCC}
                      onChange={(e) => updateField('engineCC', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.purposeOfUseLabel}
                    </label>
                    <select
                      value={form.purposeOfUse}
                      onChange={(e) => updateField('purposeOfUse', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="Private Passenger">{t.form.purposeOptions.privatePassenger}</option>
                      <option value="Commercial / Business">{t.form.purposeOptions.commercialBusiness}</option>
                      <option value="Public Transport">{t.form.purposeOptions.publicTransport}</option>
                      <option value="Freight / Goods">{t.form.purposeOptions.freightGoods}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.carryingCapacityLabel}
                    </label>
                    <input
                      type="text"
                      placeholder={t.form.carryingCapacityPlaceholder}
                      value={form.carryingCapacityAndType}
                      onChange={(e) =>
                        updateField('carryingCapacityAndType', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Drivable Status Routing Selector */}
                <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
                  <label className="block text-sm font-semibold text-slate-900">
                    {t.form.drivableQuestion}
                  </label>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => updateField('drivableStatus', 'drivable')}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        form.drivableStatus === 'drivable'
                          ? 'border-emerald-800 bg-emerald-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">
                        {t.form.drivableYesTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {t.form.drivableYesDesc}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateField('drivableStatus', 'non_drivable')}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        form.drivableStatus === 'non_drivable'
                          ? 'border-emerald-800 bg-emerald-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">
                        {t.form.drivableNoTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {t.form.drivableNoDesc}
                      </p>
                    </button>
                  </div>

                  {form.drivableStatus === 'non_drivable' && (
                    <div className="mt-4">
                      <label className="block text-sm font-medium text-slate-800">
                        {t.form.towingDestinationLabel}
                      </label>
                      <select
                        value={form.towingDestination}
                        onChange={(e) =>
                          updateField('towingDestination', e.target.value)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                      >
                        <option value="">
                          {t.form.towingDestinationSelectPlaceholder}
                        </option>
                        <option value="Addis Ababa">
                          {t.form.towingDestinationAddisAbabaOption}
                        </option>
                        <option value="Outlying">
                          {t.form.towingDestinationOutlyingOption}
                        </option>
                      </select>
                      {errors.towingDestination && (
                        <p className="mt-1 text-xs text-rose-700">
                          {errors.towingDestination}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-6">
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {t.form.step2DriverHeading}
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.driverNameLabel}
                    </label>
                    <input
                      type="text"
                      value={form.driverName}
                      onChange={(e) => updateField('driverName', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.driverName && (
                      <p className="mt-1 text-xs text-rose-700">{errors.driverName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.driverPhoneLabel}
                    </label>
                    <input
                      type="tel"
                      value={form.driverPhone}
                      onChange={(e) => updateField('driverPhone', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.driverAgeLabel}
                    </label>
                    <input
                      type="number"
                      min={18}
                      max={95}
                      value={form.driverAge}
                      onChange={(e) => updateField('driverAge', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.licenseNoLabel}
                    </label>
                    <input
                      type="text"
                      value={form.licenseNo}
                      onChange={(e) => updateField('licenseNo', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.licenseNo && (
                      <p className="mt-1 text-xs text-rose-700">{errors.licenseNo}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.licenseGradeLabel}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Auto / Hizb 1"
                      value={form.licenseGrade}
                      onChange={(e) => updateField('licenseGrade', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.licenseExpiryLabel}
                    </label>
                    <DualCalendarDateInput
                      value={form.licenseExpiryDate}
                      onChange={(nextGc) => updateField('licenseExpiryDate', nextGc)}
                      ariaLabelPrefix={t.form.licenseExpiryLabel}
                      className="mt-1.5"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Accident Details, Police & Witnesses */}
          {step === 3 && (
            <div className="space-y-8">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {t.form.step3Heading}
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.accidentDateLabel}
                    </label>
                    <DualCalendarDateInput
                      value={form.accidentDate}
                      max={normalizedNotificationDate || undefined}
                      onChange={(nextGc) => updateField('accidentDate', nextGc)}
                      ariaLabelPrefix={t.form.accidentDateLabel}
                      required={true}
                      className="mt-1.5"
                    />
                    {(errors.accidentDate || isNotificationBeforeAccident) && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.accidentDate || t.form.errors.notificationBeforeAccident}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.accidentTimeLabel}
                    </label>
                    <input
                      type="time"
                      value={form.accidentTime}
                      onChange={(e) => updateField('accidentTime', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.speedLabel}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 35 km/h"
                      value={form.vehicleSpeedKmh}
                      onChange={(e) => updateField('vehicleSpeedKmh', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.accidentPlaceLabel}
                    </label>
                    <input
                      type="text"
                      placeholder={t.form.accidentPlacePlaceholder}
                      value={form.accidentPlace}
                      onChange={(e) => updateField('accidentPlace', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.accidentPlace && (
                      <p className="mt-1 text-xs text-rose-700">{errors.accidentPlace}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.distanceNearSideLabel}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 1.5 meters"
                      value={form.distanceFromNearSide}
                      onChange={(e) =>
                        updateField('distanceFromNearSide', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.hornSoundedLabel}
                    </label>
                    <select
                      value={form.hornSounded}
                      onChange={(e) =>
                        updateField('hornSounded', e.target.value as 'yes' | 'no' | 'na')
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="yes">{t.common.yes}</option>
                      <option value="no">{t.common.no}</option>
                      <option value="na">{t.common.notApplicable}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.insuredInVehicleLabel}
                    </label>
                    <select
                      value={form.insuredInVehicle}
                      onChange={(e) =>
                        updateField('insuredInVehicle', e.target.value as 'yes' | 'no')
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="yes">{t.common.yes}</option>
                      <option value="no">{t.common.no}</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.accidentDescLabel}
                    </label>
                    <textarea
                      rows={3}
                      placeholder={t.form.accidentDescPlaceholder}
                      value={form.accidentDescription}
                      onChange={(e) =>
                        updateField('accidentDescription', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.accidentDescription && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.accidentDescription}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-6">
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {t.form.step3OtherHeading}
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.otherPartyLabel}
                    </label>
                    <input
                      type="text"
                      placeholder={t.form.otherPartyPlaceholder}
                      value={form.otherPartyOwnerDriver}
                      onChange={(e) =>
                        updateField('otherPartyOwnerDriver', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.responsibleOpinionLabel}
                    </label>
                    <input
                      type="text"
                      value={form.responsibleOpinion}
                      onChange={(e) =>
                        updateField('responsibleOpinion', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.policeStationLabel}
                    </label>
                    <input
                      type="text"
                      placeholder={t.form.policeStationPlaceholder}
                      value={form.policeStation}
                      onChange={(e) => updateField('policeStation', e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-800">
                        {t.form.officerNameLabel}
                      </label>
                      <input
                        type="text"
                        value={form.policeOfficerName}
                        onChange={(e) =>
                          updateField('policeOfficerName', e.target.value)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-800">
                        {t.form.officerIdLabel}
                      </label>
                      <input
                        type="text"
                        value={form.policeOfficerId}
                        onChange={(e) =>
                          updateField('policeOfficerId', e.target.value)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.inVehicleWitnessesLabel}
                    </label>
                    <input
                      type="text"
                      placeholder={t.form.inVehicleWitnessesPlaceholder}
                      value={form.inVehicleWitnesses}
                      onChange={(e) =>
                        updateField('inVehicleWitnesses', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.independentWitnessesLabel}
                    </label>
                    <input
                      type="text"
                      placeholder={t.form.independentWitnessesPlaceholder}
                      value={form.independentWitnesses}
                      onChange={(e) =>
                        updateField('independentWitnesses', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Damages, Sketch, Evidence & Declaration */}
          {step === 4 && (
            <div className="space-y-8">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {t.form.step4Heading}
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.form.ownVehicleDamageLabel}
                    </label>
                    <textarea
                      rows={2}
                      placeholder={t.form.ownVehicleDamagePlaceholder}
                      value={form.damageToOwnVehicle}
                      onChange={(e) =>
                        updateField('damageToOwnVehicle', e.target.value)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.damageToOwnVehicle && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.damageToOwnVehicle}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-800">
                        {t.form.thirdPartyDamageLabel}
                      </label>
                      <textarea
                        rows={2}
                        placeholder={t.form.thirdPartyDamagePlaceholder}
                        value={form.damageToThirdParty}
                        onChange={(e) =>
                          updateField('damageToThirdParty', e.target.value)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-800">
                        {t.form.injuriesLabel}
                      </label>
                      <textarea
                        rows={2}
                        placeholder={t.form.injuriesPlaceholder}
                        value={form.injuriesDetails}
                        onChange={(e) =>
                          updateField('injuriesDetails', e.target.value)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Interactive Accident Sketch Canvas (Optional) */}
              <AccidentSketchPad
                value={form.sketchDataUrl || ''}
                onChange={(dataUrl) => updateField('sketchDataUrl', dataUrl)}
              />

              {/* Evidence Upload */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {t.form.evidenceTitle}
                    </p>
                    <p className="text-xs text-slate-500">
                      {t.form.evidenceDesc}
                    </p>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-800 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0">
                    <Upload className="h-4 w-4 text-[#0d1b2a]" />
                    {t.form.attachFiles}
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                {form.evidenceFiles.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {form.evidenceFiles.map((file) => (
                      <div
                        key={file.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {file.previewUrl ? (
                            <img
                              src={file.previewUrl}
                              alt={file.name}
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 rounded object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded border border-slate-200 bg-white text-[#0d1b2a]">
                              <FileText className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {file.name}
                            </p>
                            <p className="font-mono text-xs tabular-nums text-slate-500">
                              {(file.size / 1024).toFixed(0)} KB
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={file.category}
                            onChange={(e) =>
                              updateEvidenceCategory(
                                file.id,
                                e.target.value as UploadedEvidenceFile['category']
                              )
                            }
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
                          >
                            <option value="Accident Photo">{t.form.evidenceCategories.accidentPhoto}</option>
                            <option value="Driver License">{t.form.evidenceCategories.driverLicense}</option>
                            <option value="Policy Document">{t.form.evidenceCategories.policyDocument}</option>
                            <option value="Police Report">{t.form.evidenceCategories.policeReport}</option>
                            <option value="Other">{t.form.evidenceCategories.other}</option>
                          </select>
                          <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            onClick={() => removeEvidenceFile(file.id)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-rose-700"
                          >
                            <Trash2 className="h-4 w-4 text-[#0d1b2a]" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">
                    {t.form.noFilesYet}
                  </p>
                )}
              </div>

              {/* Declaration & Signatures */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-sm leading-relaxed text-slate-700">
                  {t.form.declarationText}
                </p>

                <label className="mt-4 flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.declarationAccepted}
                    onChange={(e) =>
                      updateField('declarationAccepted', e.target.checked)
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  <span className="text-sm font-medium text-slate-900">
                    {t.form.declarationCheckbox}
                  </span>
                </label>
                {errors.declarationAccepted && (
                  <p className="mt-1 text-xs text-rose-700">
                    {errors.declarationAccepted}
                  </p>
                )}

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      {t.form.driverSignatureLabel}
                    </label>
                    <input
                      type="text"
                      value={form.driverSignatureName}
                      onChange={(e) =>
                        updateField('driverSignatureName', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      {t.form.insuredSignatureLabel}
                    </label>
                    <input
                      type="text"
                      value={form.insuredSignatureName}
                      onChange={(e) =>
                        updateField('insuredSignatureName', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    {errors.insuredSignatureName && (
                      <p className="mt-1 text-xs text-rose-700">
                        {errors.insuredSignatureName}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      {t.form.declarationDateLabel}
                    </label>
                    <input
                      type="date"
                      value={form.declarationDate}
                      onChange={(e) =>
                        updateField('declarationDate', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              {submitError}
            </div>
          )}

          {/* Form Step Controls */}
          <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-6">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1 || submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {t.form.previousBtn}
            </button>

            <div className="flex items-center gap-3">
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {t.form.stepCountPrefix} {step} {t.form.stepCountOf}
              </span>
              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                >
                  {t.form.continueBtn}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-6 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {submitting ? t.form.submittingBtn : t.form.submitBtn}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
