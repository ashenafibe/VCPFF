import { useEffect, useState } from 'react';
import { Bell, Check, Copy, Download, Eye, FileText, KeyRound, Lock, LogOut, Paperclip, Printer } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { BranchInfo, ClaimRecord } from '../types/claim';
import {
  ClientAssessmentReportDispatchRecord,
  ClientAuthSession,
  ExtendedClaimRecord,
  SiteBrandingSettings,
} from '../types/portal';
import { downloadNotificationPdf } from '../utils/notificationPdf';
import { extractNotificationDate } from '../utils/branchHelpers';
import {
  getClaimStatusDuration,
  getClaimStatusHistoryDurations,
  getClaimWorkflowStageDurations,
  getDaysFromNotificationDate,
} from '../utils/claimStatusDuration';
import { formatDualDate } from '../utils/ethiopianCalendar';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import {
  AssessmentReportModal,
  buildAssessmentReportData,
  downloadAssessmentReportPdf,
} from './AssessmentReportModal';
import { NotificationPrintModal } from './NotificationPrintModal';
import {
  buildClientSatisfactionSheetData,
  ClientSatisfactionFormModal,
  ClientSatisfactionInteractiveForm,
  ClientSatisfactionSubmitPayload,
  downloadClientSatisfactionPdf,
} from './ClientSatisfactionFormModal';

interface ClaimTrackerSectionProps {
  branding?: SiteBrandingSettings;
  branches?: BranchInfo[];
  clientSession: ClientAuthSession | null;
  activeClaim: ClaimRecord | ExtendedClaimRecord | null;
  prefillReference?: string;
  prefillKey?: string;
  onClientAuthenticated: (session: ClientAuthSession, claim: ClaimRecord) => void;
  onClientSignOut: () => void;
  onClientDecision: (
    decision: 'Approved' | 'Reassessment Requested' | 'Repair Confirmed',
    note: string,
    dispatchId?: string
  ) => Promise<void>;
  onSubmitSatisfactionForm?: (
    payload: ClientSatisfactionSubmitPayload
  ) => Promise<{ ok: boolean; error?: string }>;
  onSubmitExcessPayment?: (payload: {
    paymentReference: string;
    paymentDate: string;
    paidAmountETB: number;
    clientNote?: string;
    bankInvoiceAttachment: {
      name: string;
      size: number;
      mimeType: string;
      dataUrl: string;
    };
  }) => Promise<{ ok: boolean; error?: string }>;
  onRaiseWorkAccomplishment?: (payload: {
    note?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function ClaimTrackerSection({
  branding,
  branches = [],
  clientSession,
  activeClaim,
  prefillReference = '',
  prefillKey = '',
  onClientAuthenticated,
  onClientSignOut,
  onClientDecision,
  onSubmitSatisfactionForm,
  onSubmitExcessPayment,
  onRaiseWorkAccomplishment,
}: ClaimTrackerSectionProps) {
  const { t, language } = useLanguage();
  const [referenceInput, setReferenceInput] = useState(prefillReference);
  const [accessKeyInput, setAccessKeyInput] = useState(prefillKey);
  const [authError, setAuthError] = useState('');
  const [authenticating, setAuthenticating] = useState(false);

  const [complaintText, setComplaintText] = useState('');
  const [showComplaintBox, setShowComplaintBox] = useState(false);
  const [assessmentReportView, setAssessmentReportView] = useState<'form' | 'pdf' | null>(null);
  const [openComplaintDispatchId, setOpenComplaintDispatchId] = useState<string | null>(null);
  const [dispatchComplaintNotes, setDispatchComplaintNotes] = useState<Record<string, string>>({});
  const [notificationPrintOpen, setNotificationPrintOpen] = useState(false);
  const [satisfactionModalView, setSatisfactionModalView] = useState<'form' | 'pdf' | null>(null);
  const [downloadingSatisfactionPdf, setDownloadingSatisfactionPdf] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingNotificationPdf, setDownloadingNotificationPdf] = useState(false);
  const [excessPayRef, setExcessPayRef] = useState('');
  const [excessPayDate, setExcessPayDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [excessPayAmount, setExcessPayAmount] = useState('');
  const [excessPayNote, setExcessPayNote] = useState('');
  const [excessPayFile, setExcessPayFile] = useState<{
    name: string;
    size: number;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [excessPayError, setExcessPayError] = useState('');
  const [excessPaySuccess, setExcessPaySuccess] = useState('');
  const [excessPaySaving, setExcessPaySaving] = useState(false);
  const [showExcessInvoicePreview, setShowExcessInvoicePreview] = useState(false);
  const [dealerAccomplishmentNote, setDealerAccomplishmentNote] = useState('');
  const [dealerAccomplishmentSaving, setDealerAccomplishmentSaving] = useState(false);
  const [dealerAccomplishmentError, setDealerAccomplishmentError] = useState('');
  const [dealerAccomplishmentSuccess, setDealerAccomplishmentSuccess] = useState('');

  useEffect(() => {
    if (prefillReference) setReferenceInput(prefillReference);
  }, [prefillReference]);

  useEffect(() => {
    if (prefillKey) setAccessKeyInput(prefillKey);
  }, [prefillKey]);

  const excessTotalFromClaim = (activeClaim as ExtendedClaimRecord | null)
    ?.excessContributionCollection?.totalDueETB;
  useEffect(() => {
    if (typeof excessTotalFromClaim === 'number' && excessTotalFromClaim >= 0) {
      setExcessPayAmount(String(excessTotalFromClaim));
    }
  }, [excessTotalFromClaim, activeClaim?.referenceNumber]);

  const handleUnlockClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthenticating(true);
    try {
      const res = await fetch('/api/client/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceNumber: referenceInput,
          accessKey: accessKeyInput,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        expiresAt?: string;
        claim?: ClaimRecord;
        error?: string;
      };
      if (!res.ok || !data.token || !data.expiresAt || !data.claim) {
        setAuthError(data.error || t.tracker.authErrorFallback);
        return;
      }
      onClientAuthenticated(
        {
          token: data.token,
          expiresAt: data.expiresAt,
          referenceNumber: data.claim.referenceNumber,
          accessKey: accessKeyInput.trim().toUpperCase(),
        },
        data.claim
      );
      setAccessKeyInput('');
    } catch {
      setAuthError(t.tracker.networkError);
    } finally {
      setAuthenticating(false);
    }
  };

  const handleApproveReport = async (dispatchId?: string) => {
    await onClientDecision(
      'Approved',
      'Policyholder accepted the approved damage assessment report.',
      dispatchId
    );
    setShowComplaintBox(false);
  };

  const handleSubmitComplaint = async (e: React.FormEvent, dispatchId?: string) => {
    e.preventDefault();
    if (!complaintText.trim()) return;
    await onClientDecision('Reassessment Requested', complaintText.trim(), dispatchId);
    setComplaintText('');
    setShowComplaintBox(false);
  };

  const extendedClaim = activeClaim as ExtendedClaimRecord | null;
  const effectiveAccessKey =
    clientSession?.accessKey ||
    (prefillKey &&
    activeClaim &&
    prefillReference.trim().toUpperCase() === activeClaim.referenceNumber.toUpperCase()
      ? prefillKey.trim().toUpperCase()
      : '');

  return (
    <section
      id="track-claim"
      className="no-print border-b border-slate-200 bg-slate-50 py-16 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-medium text-emerald-800">
              {t.tracker.sectionTag}
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              {t.tracker.sectionTitle}
            </h2>
          </div>

          {clientSession && activeClaim && (
            <button
              type="button"
              onClick={onClientSignOut}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 self-start lg:self-auto"
            >
              <LogOut className="h-3.5 w-3.5 text-[#0d1b2a]" />
              {t.tracker.lockClaimView}
            </button>
          )}
        </div>

        {/* Client Key Gate when not unlocked */}
        {!clientSession || !activeClaim ? (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <KeyRound className="h-4 w-4 text-[#0d1b2a]" />
                {t.tracker.unlockTitle}
              </div>
              <p className="mt-1.5 text-sm text-slate-600">
                {t.tracker.unlockDesc}
              </p>

              {authError && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
                >
                  {authError}
                </div>
              )}

              <form onSubmit={handleUnlockClaim} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.tracker.refOrClaimLabel}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={`e.g. ${branding?.idPrefix || 'EIC-'}MC-2026-48210 or CLM-2026-00142`}
                      value={referenceInput}
                      onChange={(e) => setReferenceInput(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.tracker.accessKeyLabel}
                    </label>
                    <input
                      type="password"
                      required
                      placeholder={`e.g. ${branding?.idPrefix || 'EIC-'}KEY-XXXX-XXXX`}
                      value={accessKeyInput}
                      onChange={(e) => setAccessKeyInput(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authenticating}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  {authenticating ? t.tracker.verifyingBtn : t.tracker.unlockBtn}
                </button>
              </form>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {t.tracker.howTitle}
                </h3>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                  <li>
                    <span className="font-semibold text-slate-900">{t.tracker.how1Title}</span>{' '}
                    {t.tracker.how1Desc}
                  </li>
                  <li>
                    <span className="font-semibold text-slate-900">{t.tracker.how2Title}</span>{' '}
                    {t.tracker.how2Desc}
                  </li>
                  <li>
                    <span className="font-semibold text-slate-900">{t.tracker.how3Title}</span>{' '}
                    {t.tracker.how3Desc}
                  </li>
                </ul>
              </div>
              <a
                href="#notify-form"
                className="mt-6 inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {t.tracker.fileNewBtn}
              </a>
            </div>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {/* Authenticated Client Claim View */}
            <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      {activeClaim.claimNumber && (
                        <>
                          <span className="font-mono font-semibold tabular-nums text-emerald-900">
                            {t.tracker.claimNoPrefix} {activeClaim.claimNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {t.tracker.refPrefix} {activeClaim.referenceNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeClaim.branchName}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeClaim.form.drivableStatus === 'non_drivable'
                          ? t.tracker.nonDrivableRoute
                          : t.tracker.drivableRoute}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-xl font-bold text-slate-900">
                      {activeClaim.form.vehicleMake} —{' '}
                      <span className="font-mono text-base font-semibold tabular-nums">
                        {activeClaim.form.plateNumber}
                      </span>
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {t.tracker.insuredLabel}{' '}
                      {resolveInsuredNames(activeClaim.form).bilingual ||
                        activeClaim.form.insuredName}{' '}
                      · {t.tracker.adjusterLabel} {activeClaim.assignedAdjuster}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2 text-right">
                    <div>
                      <p className="text-xs text-slate-500">{t.tracker.claimStatusLabel}</p>
                      {(() => {
                        const statusDuration = getClaimStatusDuration(activeClaim, language);
                        return (
                          <div className="mt-0.5 flex flex-wrap items-center justify-end gap-1.5">
                            <p className="text-sm font-semibold text-emerald-800">
                              {activeClaim.status}
                            </p>
                            <span
                              title={
                                statusDuration.enteredAt
                                  ? `In "${activeClaim.status}" since ${statusDuration.enteredAt}`
                                  : undefined
                              }
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${statusDuration.toneClass}`}
                            >
                              {statusDuration.label}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setNotificationPrintOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {t.tracker.printForm}
                      </button>
                      <button
                        type="button"
                        disabled={downloadingNotificationPdf}
                        onClick={async () => {
                          if (downloadingNotificationPdf) return;
                          setDownloadingNotificationPdf(true);
                          try {
                            await downloadNotificationPdf(activeClaim, {
                              branding,
                              issuedAccessKey: effectiveAccessKey || undefined,
                            });
                          } finally {
                            setDownloadingNotificationPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        {downloadingNotificationPdf
                          ? t.tracker.generatingPdf
                          : t.tracker.downloadNotification}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="font-medium text-slate-500">
                      {t.tracker.notificationDateLabel}
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                      {formatDualDate(
                        activeClaim.form.notificationDate ||
                          extractNotificationDate(activeClaim.submittedAt),
                        { compact: true }
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-500">
                      Days from Notification Date
                    </p>
                    {(() => {
                      const notifAge = getDaysFromNotificationDate(activeClaim, language);
                      return (
                        <p className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                          {notifAge.label}
                          {notifAge.isClosed ? ' (Closed)' : ''}
                        </p>
                      );
                    })()}
                  </div>
                  <div>
                    <p className="font-medium text-slate-500">
                      {t.tracker.accidentDateLabel}
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                      {activeClaim.form.accidentDate
                        ? formatDualDate(activeClaim.form.accidentDate, { compact: true })
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-500">
                      {t.tracker.licenseExpiryLabel}
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900">
                      {activeClaim.form.licenseExpiryDate
                        ? formatDualDate(activeClaim.form.licenseExpiryDate, { compact: true })
                        : '—'}
                    </p>
                  </div>
                </div>

                {effectiveAccessKey && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-300 bg-amber-50/70 px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                        <KeyRound className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        {t.tracker.credentialsTitle}
                      </div>
                      <p className="mt-1 text-xs text-amber-900">
                        {t.tracker.refPrefix}{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {activeClaim.referenceNumber}
                        </span>{' '}
                        · {t.tracker.accessKeyLabel}:{' '}
                        <span className="font-mono font-bold tracking-wider text-slate-900">
                          {effectiveAccessKey}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(effectiveAccessKey);
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0"
                    >
                      {copiedKey ? <Check className="h-3.5 w-3.5 text-[#0d1b2a]" /> : <Copy className="h-3.5 w-3.5 text-[#0d1b2a]" />}
                      {copiedKey ? t.tracker.copiedKey : t.tracker.copyAccessKey}
                    </button>
                  </div>
                )}

                {/* All Assessment Reports Sent to Client */}
                {(() => {
                  const dispatches = extendedClaim?.clientAssessmentDispatches || [];
                  const finalDispatch = dispatches.find(
                    (d) => d.reportKind === 'final_survey'
                  );
                  const extraDispatches: ClientAssessmentReportDispatchRecord[] =
                    dispatches.filter((d) => d.reportKind === 'request_preliminary');
                  const fallbackExtraReqs = (
                    extendedClaim?.assessmentRequests || []
                  ).filter(
                    (r) =>
                      r.sequenceNo > 1 &&
                      (r.preliminaryReportStatus === 'Submitted' ||
                        r.preliminaryReportStatus === 'Approved') &&
                      !extraDispatches.some((d) => d.assessmentRequestId === r.id)
                  );
                  const renderDispatchFeedbackControls = (
                    dispatch: ClientAssessmentReportDispatchRecord
                  ) => {
                    if (
                      dispatch.notificationOnly ||
                      (dispatch.assessmentType === 'Joint' &&
                        (dispatch.reportKind === 'preliminary' ||
                          dispatch.reportKind === 'request_preliminary'))
                    ) {
                      return (
                        <div className="mt-3 rounded-md border border-emerald-200 bg-white px-3 py-2 text-xs text-emerald-900">
                          <span className="font-semibold">Notification Only:</span>{' '}
                          This Joint Assessment preliminary survey report is shared for your information. No client approval is required.
                        </div>
                      );
                    }
                    if (dispatch.clientStatus !== 'Pending Review') {
                      return (
                        <div
                          className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                            dispatch.clientStatus === 'Approved'
                              ? 'border-emerald-200 bg-white text-emerald-900'
                              : 'border-rose-200 bg-white text-rose-900'
                          }`}
                        >
                          <span className="font-semibold">
                            Your response ({dispatch.clientStatus})
                            {dispatch.clientRespondedAt
                              ? ` · ${dispatch.clientRespondedAt}`
                              : ''}
                            :
                          </span>{' '}
                          {dispatch.clientResponseNote}
                        </div>
                      );
                    }
                    const isOpen = openComplaintDispatchId === dispatch.id;
                    const noteVal = dispatchComplaintNotes[dispatch.id] || '';
                    return (
                      <div className="mt-3 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onClientDecision(
                                'Approved',
                                `Client accepted ${dispatch.reportTitle}.`,
                                dispatch.id
                              )
                            }
                            className="rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                          >
                            Approve Report
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenComplaintDispatchId(isOpen ? null : dispatch.id)
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            Request Reassessment
                          </button>
                        </div>
                        {isOpen && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!noteVal.trim()) return;
                              await onClientDecision(
                                'Reassessment Requested',
                                noteVal.trim(),
                                dispatch.id
                              );
                              setDispatchComplaintNotes((prev) => ({
                                ...prev,
                                [dispatch.id]: '',
                              }));
                              setOpenComplaintDispatchId(null);
                            }}
                            className="space-y-2"
                          >
                            <textarea
                              rows={2}
                              required
                              maxLength={600}
                              placeholder={t.tracker.reassessmentPlaceholder}
                              value={noteVal}
                              onChange={(e) =>
                                setDispatchComplaintNotes((prev) => ({
                                  ...prev,
                                  [dispatch.id]: e.target.value,
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                              {t.tracker.sendComplaintBtn}
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  };

                  return (
                    <>
                      {/* Final Technical Assessment Report Summary & Print/Download */}
                      {activeClaim.surveyorReportSummary && (() => {
                        const isJointReportClientView =
                          extendedClaim?.preliminaryReport?.assessmentType === 'Joint' ||
                          extendedClaim?.assessmentType === 'Joint';
                        const showClientApprovalButtons =
                          Boolean(activeClaim.clientApprovalPending) &&
                          !isJointReportClientView;
                        return (
                        <div
                          className={`mt-5 rounded-lg border p-5 ${
                            showClientApprovalButtons
                              ? 'border-amber-300 bg-amber-50/70'
                              : 'border-emerald-200 bg-emerald-50/50'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p
                                className={`text-xs font-semibold ${
                                  showClientApprovalButtons
                                    ? 'text-amber-900'
                                    : 'text-emerald-900'
                                }`}
                              >
                                {showClientApprovalButtons
                                  ? t.tracker.actionRequiredTag
                                  : isJointReportClientView
                                  ? 'Preliminary Assessment Report — Client Notification (No Approval Required)'
                                  : t.tracker.approvedReportTag}
                              </p>
                              <p className="mt-1 text-sm text-slate-800">
                                {activeClaim.surveyorReportSummary}
                              </p>
                              {finalDispatch && (
                                <p className="mt-1 text-[11px] text-slate-600">
                                  Sent on{' '}
                                  <span className="font-mono">{finalDispatch.sentAt}</span>{' '}
                                  by {finalDispatch.sentByName}
                                  {finalDispatch.note ? ` — “${finalDispatch.note}”` : ''}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setAssessmentReportView('form')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                              >
                                <FileText className="h-3.5 w-3.5 text-[#0d1b2a]" />
                                {t.tracker.viewDetailsForm}
                              </button>
                              <button
                                type="button"
                                onClick={() => setAssessmentReportView('pdf')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                {t.tracker.viewPdf}
                              </button>
                              <button
                                type="button"
                                disabled={downloadingPdf}
                                onClick={async () => {
                                  if (downloadingPdf) return;
                                  setDownloadingPdf(true);
                                  try {
                                    await downloadAssessmentReportPdf(
                                      buildAssessmentReportData(
                                        activeClaim,
                                        branches,
                                        undefined,
                                        branding
                                      )
                                    );
                                  } finally {
                                    setDownloadingPdf(false);
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                                {downloadingPdf
                                  ? t.tracker.generatingPdf
                                  : t.tracker.downloadPdf}
                              </button>
                            </div>
                          </div>

                          {showClientApprovalButtons && (
                            <>
                              <div className="mt-4 flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleApproveReport(finalDispatch?.id)}
                                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                                >
                                  {t.tracker.approveAndProceedBtn}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setShowComplaintBox((prev) => !prev)}
                                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                >
                                  {t.tracker.requestReassessmentBtn}
                                </button>
                              </div>

                              {showComplaintBox && (
                                <form
                                  onSubmit={(e) =>
                                    handleSubmitComplaint(e, finalDispatch?.id)
                                  }
                                  className="mt-4 space-y-3"
                                >
                                  <textarea
                                    rows={3}
                                    required
                                    maxLength={600}
                                    placeholder={t.tracker.reassessmentPlaceholder}
                                    value={complaintText}
                                    onChange={(e) => setComplaintText(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                                  />
                                  <button
                                    type="submit"
                                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                                  >
                                    {t.tracker.sendComplaintBtn}
                                  </button>
                                </form>
                              )}
                            </>
                          )}
                        </div>
                        );
                      })()}

                      {/* Additional Insured / Third Party Assessment Request Reports */}
                      {extraDispatches.map((dispatch) => (
                        <div
                          key={dispatch.id}
                          className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold text-slate-900">
                              {dispatch.reportTitle}
                            </p>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                                dispatch.partyType === 'Insured'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-sky-100 text-sky-900'
                              }`}
                            >
                              {dispatch.partyType}
                            </span>
                            {dispatch.plateNumber && (
                              <span className="font-mono text-[10px] text-slate-600">
                                {dispatch.plateNumber}
                              </span>
                            )}
                            <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                              {dispatch.reportStatus}
                            </span>
                            <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                              {dispatch.assessmentType === 'Joint' &&
                              dispatch.jointAssessmentMode
                                ? `Joint · ${dispatch.jointAssessmentMode}`
                                : `${dispatch.assessmentType} Assessment`}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm text-slate-800">
                            {dispatch.summary}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-600">
                            Sent on{' '}
                            <span className="font-mono">{dispatch.sentAt}</span> by{' '}
                            {dispatch.sentByName}
                            {dispatch.note ? ` — “${dispatch.note}”` : ''}
                          </p>
                          {renderDispatchFeedbackControls(dispatch)}
                        </div>
                      ))}

                      {fallbackExtraReqs.map((req) => (
                        <div
                          key={req.id}
                          className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold text-slate-900">
                              Assessment Report {req.id} ({req.partyType}) —{' '}
                              {req.damagedItemLabel}
                            </p>
                            <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                              {req.preliminaryReportStatus}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm text-slate-800">
                            {req.preliminaryReportNote ||
                              req.damageSummary ||
                              `Assessment report for ${req.damagedItemLabel}.`}
                          </p>
                        </div>
                      ))}
                    </>
                  );
                })()}

                {/* Surveyor Post-Repair Assessment & Client Satisfaction Form */}
                {extendedClaim?.postRepairAssessment && (
                  <div className="mt-5 rounded-lg border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        Surveyor Post-Repair Assessment ({extendedClaim.postRepairAssessment.overallResult})
                      </p>
                      <span className="text-[11px] text-slate-500">
                        Inspected by {extendedClaim.postRepairAssessment.assessedByName} ·{' '}
                        {extendedClaim.postRepairAssessment.assessmentDate}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700">
                      {extendedClaim.postRepairAssessment.findings}
                    </p>
                  </div>
                )}

                {extendedClaim?.excessContributionCollection && (() => {
                  const ecc = extendedClaim.excessContributionCollection;
                  const savedInv = ecc.bankInvoiceAttachment;
                  const isInvPdf = Boolean(
                    savedInv?.dataUrl.startsWith('data:application/pdf;base64,')
                  );
                  const isInvImg = Boolean(
                    savedInv &&
                      (savedInv.dataUrl.startsWith('data:image/png;base64,') ||
                        savedInv.dataUrl.startsWith('data:image/jpeg;base64,') ||
                        savedInv.dataUrl.startsWith('data:image/jpg;base64,') ||
                        savedInv.dataUrl.startsWith('data:image/webp;base64,'))
                  );
                  const isVerified = ecc.status === 'Verified';
                  const handleExcessFileChange = (
                    e: React.ChangeEvent<HTMLInputElement>
                  ) => {
                    setExcessPayError('');
                    const file = e.target.files?.[0];
                    if (!file) {
                      setExcessPayFile(null);
                      return;
                    }
                    const allowed = [
                      'application/pdf',
                      'image/png',
                      'image/jpeg',
                      'image/webp',
                    ];
                    if (!allowed.includes(file.type)) {
                      setExcessPayError(
                        'Upload a PDF, PNG, JPG, or WEBP bank invoice file.'
                      );
                      setExcessPayFile(null);
                      return;
                    }
                    if (file.size > 5 * 1024 * 1024) {
                      setExcessPayError('Bank invoice file must be 5 MB or smaller.');
                      setExcessPayFile(null);
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      const dataUrl = String(reader.result || '');
                      setExcessPayFile({
                        name: file.name,
                        size: file.size,
                        mimeType: file.type,
                        dataUrl,
                      });
                    };
                    reader.onerror = () => {
                      setExcessPayError('Could not read the selected file.');
                      setExcessPayFile(null);
                    };
                    reader.readAsDataURL(file);
                  };

                  return (
                    <div
                      id="client-excess-payment-section"
                      className="mt-5 rounded-lg border border-amber-300 bg-amber-50/50 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-amber-950">
                            Excess &amp; Contribution Collection
                          </p>
                          <p className="mt-0.5 text-xs text-slate-700">
                            Please settle your Excess &amp; Contribution payment and attach your bank payment invoice / deposit slip below.
                          </p>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                            isVerified
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                              : ecc.status === 'Payment Submitted'
                              ? 'border-sky-300 bg-sky-50 text-sky-900'
                              : 'border-amber-300 bg-white text-amber-900'
                          }`}
                        >
                          {ecc.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-amber-200 bg-white p-3.5 text-xs">
                        <div>
                          <p className="text-[11px] text-slate-500">Excess Amount</p>
                          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                            {ecc.excessAmountETB.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            ETB
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Contribution Amount</p>
                          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                            {ecc.contributionAmountETB.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            ETB
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Total Due</p>
                          <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-emerald-900">
                            {ecc.totalDueETB.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            ETB
                          </p>
                        </div>
                      </div>

                      {(ecc.bankAccountInfo || ecc.notes) && (
                        <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 space-y-1">
                          {ecc.bankAccountInfo && (
                            <p>
                              <strong className="text-slate-900">Bank Account / Instructions:</strong>{' '}
                              {ecc.bankAccountInfo}
                            </p>
                          )}
                          {ecc.notes && (
                            <p>
                              <strong className="text-slate-900">Adjuster Note:</strong>{' '}
                              {ecc.notes}
                            </p>
                          )}
                        </div>
                      )}

                      {savedInv && (
                        <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs text-slate-700 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-slate-900">
                                Submitted Payment: Ref{' '}
                                <span className="font-mono">{ecc.paymentReference || '—'}</span> ·{' '}
                                {typeof ecc.paidAmountETB === 'number'
                                  ? `${ecc.paidAmountETB.toLocaleString(undefined, {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })} ETB`
                                  : '—'}{' '}
                                · {ecc.paymentDate || ''}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Bank Invoice: {savedInv.name} ({Math.max(1, Math.round(savedInv.size / 1024))} KB)
                                {ecc.verifiedByName
                                  ? ` · Verified by ${ecc.verifiedByName} (${ecc.verifiedAt})`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(isInvPdf || isInvImg) && (
                                <button
                                  type="button"
                                  onClick={() => setShowExcessInvoicePreview((v) => !v)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
                                >
                                  <Eye className="h-3 w-3" />
                                  {showExcessInvoicePreview ? 'Hide Preview' : 'Preview'}
                                </button>
                              )}
                              <a
                                href={savedInv.dataUrl}
                                download={savedInv.name}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
                              >
                                <Download className="h-3 w-3" />
                                Download
                              </a>
                            </div>
                          </div>
                          {showExcessInvoicePreview && isInvPdf && (
                            <iframe
                              title="Submitted Bank Invoice PDF"
                              src={savedInv.dataUrl}
                              className="h-72 w-full rounded border border-slate-200 bg-white"
                            />
                          )}
                          {showExcessInvoicePreview && isInvImg && (
                            <img
                              src={savedInv.dataUrl}
                              alt={savedInv.name}
                              className="max-h-80 w-auto rounded border border-slate-200 object-contain"
                            />
                          )}
                        </div>
                      )}

                      {onSubmitExcessPayment && !isVerified && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setExcessPayError('');
                            setExcessPaySuccess('');
                            if (!excessPayRef.trim()) {
                              setExcessPayError('Enter the bank payment reference number.');
                              return;
                            }
                            if (!excessPayFile) {
                              setExcessPayError('Attach your bank payment invoice / deposit slip.');
                              return;
                            }
                            const amt = Number(excessPayAmount);
                            if (!Number.isFinite(amt) || amt < 0) {
                              setExcessPayError('Enter a valid paid amount in ETB.');
                              return;
                            }
                            setExcessPaySaving(true);
                            try {
                              const res = await onSubmitExcessPayment({
                                paymentReference: excessPayRef.trim(),
                                paymentDate: excessPayDate,
                                paidAmountETB: amt,
                                clientNote: excessPayNote.trim() || undefined,
                                bankInvoiceAttachment: excessPayFile,
                              });
                              if (!res.ok) {
                                setExcessPayError(res.error || 'Could not submit payment.');
                                return;
                              }
                              setExcessPaySuccess(
                                'Payment and bank invoice submitted to the Claim Adjuster.'
                              );
                              setExcessPayFile(null);
                              setExcessPayNote('');
                              setShowExcessInvoicePreview(true);
                            } finally {
                              setExcessPaySaving(false);
                            }
                          }}
                          className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
                        >
                          <p className="text-xs font-semibold text-slate-900">
                            {savedInv ? 'Update Payment & Bank Invoice' : 'Submit Payment & Attach Bank Invoice'}
                          </p>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700">
                                Bank Reference / Receipt No. *
                              </label>
                              <input
                                type="text"
                                required
                                value={excessPayRef}
                                onChange={(e) => setExcessPayRef(e.target.value)}
                                placeholder="e.g. FT26352..."
                                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700">
                                Payment Date *
                              </label>
                              <input
                                type="date"
                                required
                                value={excessPayDate}
                                onChange={(e) => setExcessPayDate(e.target.value)}
                                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700">
                                Paid Amount (ETB) *
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={excessPayAmount}
                                onChange={(e) => setExcessPayAmount(e.target.value)}
                                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-emerald-800 focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700">
                                Attach Bank Invoice / Deposit Slip (PDF, PNG, JPG, WEBP, max 5 MB) *
                              </label>
                              <input
                                type="file"
                                accept="application/pdf,image/png,image/jpeg,image/webp"
                                onChange={handleExcessFileChange}
                                className="mt-1 block w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-slate-800"
                              />
                              {excessPayFile && (
                                <p className="mt-1 text-[11px] text-emerald-800">
                                  Ready: {excessPayFile.name} ({Math.max(1, Math.round(excessPayFile.size / 1024))} KB)
                                </p>
                              )}
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-700">
                                Payment Note (Optional)
                              </label>
                              <input
                                type="text"
                                value={excessPayNote}
                                onChange={(e) => setExcessPayNote(e.target.value)}
                                placeholder="e.g. Paid via CBE mobile transfer"
                                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                              />
                            </div>
                          </div>
                          {excessPayError && (
                            <p className="text-xs font-medium text-rose-700">{excessPayError}</p>
                          )}
                          {excessPaySuccess && (
                            <p className="text-xs font-medium text-emerald-800">{excessPaySuccess}</p>
                          )}
                          <button
                            type="submit"
                            disabled={excessPaySaving || !excessPayRef.trim() || !excessPayFile}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            {excessPaySaving ? 'Submitting...' : 'Submit Payment & Bank Invoice'}
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })()}

                {extendedClaim?.workOrder && (() => {
                  const wo = extendedClaim.workOrder;
                  const linkedReq = wo.assessmentRequestId
                    ? (extendedClaim.assessmentRequests || []).find(
                        (ar) => ar.id === wo.assessmentRequestId
                      )
                    : undefined;
                  const isDealerWo = Boolean(
                    wo.isDealer ||
                      linkedReq?.jointAssessmentMode === 'Dealer Joint Assessment' ||
                      (linkedReq?.jointDealerId && linkedReq.jointDealerId === wo.garageId) ||
                      (!linkedReq && extendedClaim.jointAssessmentMode === 'Dealer Joint Assessment') ||
                      (!linkedReq && extendedClaim.jointDealerId && extendedClaim.jointDealerId === wo.garageId)
                  );
                  if (!isDealerWo) return null;
                  if (wo.completionAnnounced) {
                    return (
                      <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 text-xs text-slate-700">
                        <p className="font-semibold text-emerald-950">
                          Dealer&apos;s Garage Work Accomplishment Submitted
                        </p>
                        <p className="mt-0.5 text-[11px]">
                          Garage: <strong className="text-slate-900">{wo.garageName}</strong> · Raised by{' '}
                          <strong className="text-slate-900">
                            {wo.completionRequestedByRole || 'Garage'}
                            {wo.completionRequestedByName ? ` (${wo.completionRequestedByName})` : ''}
                          </strong>
                          {wo.completionAnnouncedAt ? ` on ${wo.completionAnnouncedAt}` : ''}
                          {wo.completionRequestNote ? ` — "${wo.completionRequestNote}"` : ''}
                        </p>
                      </div>
                    );
                  }
                  if (wo.status !== 'Approved' && wo.status !== 'In Repair') return null;
                  return (
                    <div className="mt-5 rounded-lg border border-sky-300 bg-sky-50/60 p-5 space-y-3">
                      <div>
                        <p className="text-xs font-semibold text-sky-950">
                          Dealer&apos;s Garage — Work Accomplishment Request
                        </p>
                        <p className="mt-1 text-xs text-slate-700">
                          Work Order <span className="font-mono font-semibold">{wo.id}</span> at dealer garage{' '}
                          <strong className="text-slate-900">{wo.garageName}</strong> is currently{' '}
                          <strong className="text-slate-900">{wo.status}</strong>. Once repairs are finished, you may raise the work accomplishment request here to trigger post-repair assessment and Excess &amp; Contribution preparation.
                        </p>
                      </div>
                      {dealerAccomplishmentError && (
                        <p className="rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
                          {dealerAccomplishmentError}
                        </p>
                      )}
                      {dealerAccomplishmentSuccess && (
                        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
                          {dealerAccomplishmentSuccess}
                        </p>
                      )}
                      {onRaiseWorkAccomplishment && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            maxLength={600}
                            value={dealerAccomplishmentNote}
                            onChange={(e) => setDealerAccomplishmentNote(e.target.value)}
                            placeholder="Optional note about completed dealer repairs..."
                            className="min-w-[220px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={dealerAccomplishmentSaving}
                            onClick={async () => {
                              setDealerAccomplishmentError('');
                              setDealerAccomplishmentSuccess('');
                              setDealerAccomplishmentSaving(true);
                              try {
                                const res = await onRaiseWorkAccomplishment({
                                  note: dealerAccomplishmentNote.trim() || undefined,
                                });
                                if (!res.ok) {
                                  setDealerAccomplishmentError(
                                    res.error || 'Could not raise work accomplishment request.'
                                  );
                                } else {
                                  setDealerAccomplishmentSuccess(
                                    'Work accomplishment request submitted. The Surveyor and Claim Adjuster have been notified.'
                                  );
                                  setDealerAccomplishmentNote('');
                                }
                              } finally {
                                setDealerAccomplishmentSaving(false);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {dealerAccomplishmentSaving
                              ? 'Submitting...'
                              : 'Raise Work Accomplishment Request'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {extendedClaim?.workOrder &&
                  (Boolean(extendedClaim.satisfactionFormSentAt) ||
                    extendedClaim.workOrder.status === 'Final Inspection Passed' ||
                    extendedClaim.postRepairAssessment?.overallResult === 'Accepted') &&
                  !extendedClaim.clientSatisfactionForm && (
                    <div
                      id="client-satisfaction-section"
                      className="mt-5 rounded-lg border border-emerald-300 bg-emerald-50/50 p-5"
                    >
                      <p className="text-xs font-semibold text-emerald-900">
                        {extendedClaim.satisfactionFormSentAt
                          ? 'Client Post-Repair Satisfaction Form Ready'
                          : t.tracker.finalInspectionPassedTag}
                      </p>
                      <p className="mt-1 mb-4 text-sm text-slate-700">
                        {extendedClaim.satisfactionFormSentAt
                          ? `Sent by ${extendedClaim.satisfactionFormSentByName || 'Claim Adjuster'} on ${extendedClaim.satisfactionFormSentAt}${extendedClaim.satisfactionFormSentNote ? ` (${extendedClaim.satisfactionFormSentNote})` : ''}. Please complete the Client Satisfaction Form below to proceed with vehicle release.`
                          : `${t.tracker.finalInspectionDescPrefix} ${extendedClaim.workOrder.garageName}. Please complete the Client Satisfaction Form below to authorize Release Request preparation.`}
                      </p>
                      {onSubmitSatisfactionForm ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-4">
                          <ClientSatisfactionInteractiveForm
                            branding={branding}
                            plateNumber={activeClaim.form.plateNumber}
                            garageName={extendedClaim.workOrder.garageName}
                            insuredName={
                              resolveInsuredNames(activeClaim.form).amharicFirst ||
                              activeClaim.form.insuredName ||
                              ''
                            }
                            accidentDate={activeClaim.form.accidentDate}
                            defaultSignatureName={
                              resolveInsuredNames(activeClaim.form).amharicFirst ||
                              activeClaim.form.insuredName ||
                              ''
                            }
                            onSubmit={onSubmitSatisfactionForm}
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onClientDecision(
                              'Repair Confirmed',
                              'Client confirmed satisfactory completion of vehicle repairs.'
                            )
                          }
                          className="mt-3 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90"
                        >
                          {t.tracker.confirmCompletedRepairBtn}
                        </button>
                      )}
                    </div>
                  )}

                {extendedClaim?.clientSatisfactionForm && (
                  <div className="mt-5 rounded-lg border border-emerald-300 bg-emerald-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-emerald-950">
                          Client Post-Repair Satisfaction Form Submitted (
                          {extendedClaim.clientSatisfactionForm.overallSatisfaction})
                        </p>
                        <p className="mt-0.5 text-xs text-slate-700">
                          Signed by {extendedClaim.clientSatisfactionForm.signatureName} · Quality:{' '}
                          {extendedClaim.clientSatisfactionForm.repairQualityRating} · Timeliness:{' '}
                          {extendedClaim.clientSatisfactionForm.timelinessRating}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSatisfactionModalView('form')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          View / Print Form
                        </button>
                        <button
                          type="button"
                          disabled={downloadingSatisfactionPdf}
                          onClick={async () => {
                            if (!extendedClaim || downloadingSatisfactionPdf) return;
                            setDownloadingSatisfactionPdf(true);
                            try {
                              await downloadClientSatisfactionPdf(
                                buildClientSatisfactionSheetData(extendedClaim, branches, branding)
                              );
                            } finally {
                              setDownloadingSatisfactionPdf(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingSatisfactionPdf ? 'Generating PDF...' : 'Download PDF'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {(() => {
                  const attachedSatDoc =
                    extendedClaim?.satisfactionDocument ||
                    extendedClaim?.clientSatisfactionForm?.satisfactionDocument;
                  if (!attachedSatDoc) return null;
                  const isPdf = attachedSatDoc.dataUrl.startsWith(
                    'data:application/pdf;base64,'
                  );
                  const isImg =
                    attachedSatDoc.dataUrl.startsWith('data:image/png;base64,') ||
                    attachedSatDoc.dataUrl.startsWith('data:image/jpeg;base64,') ||
                    attachedSatDoc.dataUrl.startsWith('data:image/webp;base64,');
                  return (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Paperclip className="h-4 w-4 text-emerald-800" />
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              Attached Signed Satisfaction Document
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {attachedSatDoc.name} · Uploaded by {attachedSatDoc.uploadedByName} ({attachedSatDoc.uploadedByRole}) at {attachedSatDoc.uploadedAt}
                              {attachedSatDoc.notes ? ` · ${attachedSatDoc.notes}` : ''}
                            </p>
                          </div>
                        </div>
                        {(isPdf || isImg) && (
                          <a
                            href={attachedSatDoc.dataUrl}
                            download={attachedSatDoc.name}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                          >
                            <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                            Download Document
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {(activeClaim.notifications || []).length > 0 && (
                  <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Bell className="h-4 w-4 text-[#0d1b2a]" />
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-900">
                          Claim Notifications &amp; Step Updates
                        </p>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-slate-500">
                        {(activeClaim.notifications || []).length} Updates
                      </span>
                    </div>
                    <div className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/50">
                      {(activeClaim.notifications || []).map((notif) => (
                        <div key={notif.id} className="px-3.5 py-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {notif.eventTitle}
                            </span>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500">
                              <span>{notif.channel}</span>
                              <span className="font-mono tabular-nums">
                                {notif.timestamp}
                              </span>
                            </div>
                          </div>
                          <p className="mt-0.5 leading-relaxed text-slate-700">
                            {notif.message}
                          </p>
                          {notif.actionLabel === 'Fill Satisfaction Form' &&
                            !extendedClaim?.clientSatisfactionForm && (
                              <a
                                href="#client-satisfaction-section"
                                className="mt-1.5 inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                              >
                                Fill Satisfaction Form
                              </a>
                            )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeClaim.clientFeedbackStatus && (
                  <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-slate-800">
                    <span className="font-semibold text-emerald-900">
                      {t.tracker.clientResponseRecorded} ({activeClaim.clientFeedbackStatus}):
                    </span>{' '}
                    {activeClaim.clientFeedbackNote}
                  </div>
                )}

                {(() => {
                  const stageDurations = getClaimWorkflowStageDurations(
                    extendedClaim || (activeClaim as ExtendedClaimRecord),
                    language
                  );
                  const statusHistoryDurations = getClaimStatusHistoryDurations(
                    activeClaim,
                    language
                  );
                  return (
                    <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                          Days in Each Workflow Stage &amp; Status
                        </p>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                          From Notification:{' '}
                          {getDaysFromNotificationDate(activeClaim, language).label}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                        {stageDurations.map((stage) => (
                          <div
                            key={stage.id}
                            className={`rounded-md border px-2.5 py-2 text-xs ${
                              stage.state === 'active'
                                ? 'border-emerald-300 bg-emerald-50/70'
                                : stage.state === 'completed'
                                ? 'border-slate-200 bg-white'
                                : 'border-slate-200/70 bg-slate-100/60 text-slate-400'
                            }`}
                          >
                            <p className="truncate font-medium text-slate-700">
                              {stage.label}
                            </p>
                            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                              {stage.labelDays}
                            </p>
                          </div>
                        ))}
                      </div>
                      {statusHistoryDurations.length > 0 && (
                        <div className="mt-3 border-t border-slate-200 pt-2.5">
                          <p className="text-[11px] font-medium text-slate-500">
                            Claim Status Transitions
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {statusHistoryDurations.map((entry, idx) => (
                              <span
                                key={`${entry.status}-${idx}`}
                                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-mono tabular-nums ${
                                  entry.isCurrent
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold'
                                    : 'border-slate-200 bg-white text-slate-700'
                                }`}
                              >
                                <span className="font-sans">{entry.status}:</span>
                                <span>{entry.label}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Workflow Milestones List */}
                <div className="mt-6 space-y-3">
                  {activeClaim.milestones.map((m) => (
                    <div
                      key={m.step}
                      className={`flex items-start justify-between gap-4 rounded-lg border p-4 ${
                        m.state === 'active'
                          ? 'border-emerald-800 bg-emerald-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums ${
                            m.state === 'completed'
                              ? 'bg-emerald-800 text-white'
                              : m.state === 'active'
                              ? 'border border-emerald-800 text-emerald-900'
                              : 'border border-slate-200 text-slate-400'
                          }`}
                        >
                          {m.state === 'completed' ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            m.step
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {m.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {m.description}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {t.tracker.responsibleLabel} {m.responsibleRole}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          m.state === 'completed'
                            ? 'text-emerald-800'
                            : m.state === 'active'
                            ? 'text-slate-900'
                            : 'text-slate-400'
                        }`}
                      >
                        {m.state === 'completed'
                          ? t.tracker.completedLabel
                          : m.state === 'active'
                          ? t.tracker.inProgressLabel
                          : t.tracker.pendingLabel}
                      </span>
                    </div>
                  ))}
                </div>
            </div>
          </div>
        )}
      </div>

      {activeClaim && assessmentReportView !== null && (
        <AssessmentReportModal
          open={true}
          data={buildAssessmentReportData(activeClaim, branches, undefined, branding)}
          initialViewMode={assessmentReportView}
          onClose={() => setAssessmentReportView(null)}
        />
      )}

      {activeClaim && notificationPrintOpen && (
        <NotificationPrintModal
          open={true}
          record={activeClaim}
          branding={branding}
          issuedAccessKey={effectiveAccessKey || undefined}
          initialViewMode="form"
          onClose={() => setNotificationPrintOpen(false)}
        />
      )}

      {extendedClaim?.clientSatisfactionForm && satisfactionModalView !== null && (
        <ClientSatisfactionFormModal
          open={true}
          data={buildClientSatisfactionSheetData(extendedClaim, branches, branding)}
          initialViewMode={satisfactionModalView}
          onClose={() => setSatisfactionModalView(null)}
        />
      )}
    </section>
  );
}
