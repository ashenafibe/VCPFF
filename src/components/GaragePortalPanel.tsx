import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { Bell, Download, Eye, FileText, Printer } from 'lucide-react';
import { getTaskHandoffsForClaim } from '../utils/approvalNotifications';
import {
  sanitizeDecimalAmountInput,
  sanitizePositiveIntInput,
} from '../utils/bidderHelpers';
import {
  formatBidEndDateDisplay,
  isBidEndDateReached,
  isDigitalBiddingClosed,
} from '../utils/roleHelpers';
import {
  BidEntryMode,
  ExtendedClaimRecord,
  PortalUserPublic,
  SiteBrandingSettings,
  SurveyListBidderQuoteItem,
} from '../types/portal';
import {
  AssessmentReportModal,
  buildAssessmentReportData,
  downloadAssessmentReportPdf,
} from './AssessmentReportModal';
import {
  buildWorkOrderSheetData,
  downloadWorkOrderPdf,
  WorkOrderPrintModal,
} from './WorkOrderPrintModal';
import { PaginationControls, usePagination } from './PaginationControls';
import { getClaimStatusDuration } from '../utils/claimStatusDuration';
import { useLanguage } from '../i18n/LanguageContext';

interface GaragePortalPanelProps {
  token: string;
  user: PortalUserPublic;
  claims: ExtendedClaimRecord[];
  branding?: SiteBrandingSettings;
  initialSelectedRef?: string;
  initialSelectedNonce?: number;
  onRefresh: () => Promise<void>;
}

export function GaragePortalPanel({
  token,
  user,
  claims,
  branding,
  initialSelectedRef,
  initialSelectedNonce,
  onRefresh,
}: GaragePortalPanelProps) {
  const { language } = useLanguage();
  const [selectedRef, setSelectedRef] = useState<string>(
    initialSelectedRef || claims[0]?.referenceNumber || ''
  );

  const claimsPagination = usePagination(claims, 10);

  useEffect(() => {
    if (initialSelectedRef) {
      setSelectedRef(initialSelectedRef);
      const targetIndex = claims.findIndex(
        (c) => c.referenceNumber === initialSelectedRef
      );
      if (targetIndex >= 0) {
        claimsPagination.setPage(
          Math.floor(targetIndex / claimsPagination.pageSize) + 1
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSelectedRef, initialSelectedNonce]);
  const [bidEntryMode, setBidEntryMode] = useState<'gross' | 'parts_and_labor'>('parts_and_labor');
  const [grossCost, setGrossCost] = useState('');
  const [partsCost, setPartsCost] = useState('85000');
  const [laborCost, setLaborCost] = useState('32000');
  const [completionDays, setCompletionDays] = useState('10');
  const [bidNotes, setBidNotes] = useState('OEM replacement parts with 12-month workmanship warranty.');

  const [progressPct, setProgressPct] = useState('50');
  const [repairNotes, setRepairNotes] = useState('Bodywork straightening and primer coat completed.');
  const [addDesc, setAddDesc] = useState('');
  const [addCost, setAddCost] = useState('');

  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [assessmentViewMode, setAssessmentViewMode] = useState<'form' | 'pdf' | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [workOrderViewMode, setWorkOrderViewMode] = useState<'form' | 'pdf' | null>(null);
  const [downloadingWorkOrderPdf, setDownloadingWorkOrderPdf] = useState(false);

  const [dealerInvNumber, setDealerInvNumber] = useState('');
  const [dealerInvDate, setDealerInvDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [dealerInvPartsCost, setDealerInvPartsCost] = useState('');
  const [dealerInvLaborCost, setDealerInvLaborCost] = useState('');
  const [dealerInvCompletionDays, setDealerInvCompletionDays] = useState('10');
  const [dealerInvNotes, setDealerInvNotes] = useState('');
  const [dealerInvFile, setDealerInvFile] = useState<{
    name: string;
    size: number;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [dealerInvFileError, setDealerInvFileError] = useState('');

  const [payInvoiceNo, setPayInvoiceNo] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payFile, setPayFile] = useState<{
    name: string;
    size: number;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [payFileError, setPayFileError] = useState('');
  const [showPayInvoicePreview, setShowPayInvoicePreview] = useState(false);

  const activeClaim =
    claims.find((c) => c.referenceNumber === selectedRef) || claims[0] || null;

  const isJointDealerClaim = Boolean(
    activeClaim &&
      (activeClaim.assessmentType || activeClaim.preliminaryReport?.assessmentType) ===
        'Joint' &&
      activeClaim.jointDealerId === user.garageId
  );

  const myBid = activeClaim?.bids.find((b) => b.garageId === user.garageId);
  const myWorkOrder =
    activeClaim?.workOrder && activeClaim.workOrder.garageId === user.garageId
      ? activeClaim.workOrder
      : null;

  const surveyItemsSig = useMemo(() => {
    const pre = activeClaim?.preliminaryReport;
    if (!pre) return '';
    const replaceNames = (pre.partsToReplace || [])
      .map((name) => name.trim())
      .filter(Boolean);
    const repairNames = (pre.partsToRepair || [])
      .map((name) => name.trim())
      .filter(Boolean);
    return `${replaceNames.join('\u0001')}\u0002${repairNames.join('\u0001')}`;
  }, [activeClaim?.referenceNumber, activeClaim?.preliminaryReport]);

  const surveyItems = useMemo(() => {
    const pre = activeClaim?.preliminaryReport;
    if (!pre) return [];
    const replaceItems = (pre.partsToReplace || [])
      .map((name) => name.trim())
      .filter(Boolean)
      .map((itemName, idx) => ({
        key: `replace-${idx + 1}`,
        category: 'replace' as const,
        index: idx + 1,
        itemName,
      }));
    const repairItems = (pre.partsToRepair || [])
      .map((name) => name.trim())
      .filter(Boolean)
      .map((itemName, idx) => ({
        key: `repair-${idx + 1}`,
        category: 'repair' as const,
        index: idx + 1,
        itemName,
      }));
    return [...replaceItems, ...repairItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClaim?.referenceNumber, surveyItemsSig]);

  const [itemQuotesDraft, setItemQuotesDraft] = useState<Record<string, string>>({});

  const myBidSig = myBid
    ? [
        myBid.id,
        myBid.partsCostETB,
        myBid.laborCostETB,
        myBid.completionDays,
        myBid.notes || '',
        myBid.submittedAt,
        (myBid.surveyListQuotes || [])
          .map((q) => `${q.category}:${q.index}:${q.itemName}:${q.amountETB}`)
          .join(','),
      ].join('|')
    : '';

  useEffect(() => {
    if (!activeClaim) return;
    if (myBid) {
      const mode: 'gross' | 'parts_and_labor' =
        myBid.bidEntryMode === 'gross' ? 'gross' : 'parts_and_labor';
      setBidEntryMode(mode);
      setGrossCost(
        mode === 'gross' ? String(myBid.totalAmountETB) : String(myBid.totalAmountETB || '')
      );
      setPartsCost(String(myBid.partsCostETB));
      setLaborCost(String(myBid.laborCostETB));
      setCompletionDays(String(myBid.completionDays));
      setBidNotes(myBid.notes || '');
    } else {
      setBidEntryMode('parts_and_labor');
      setGrossCost('');
      setPartsCost('85000');
      setLaborCost('32000');
      setCompletionDays('10');
      setBidNotes('OEM replacement parts with 12-month workmanship warranty.');
    }
    const nextMap: Record<string, string> = {};
    for (const item of surveyItems) {
      const existing = myBid?.surveyListQuotes?.find(
        (q) =>
          (q.category === item.category && q.index === item.index) ||
          (q.category === item.category &&
            q.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase())
      );
      nextMap[item.key] =
        existing && existing.amountETB > 0 ? String(existing.amountETB) : '';
    }
    setItemQuotesDraft(nextMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClaim?.referenceNumber, myBidSig, surveyItemsSig]);

  useEffect(() => {
    if (!activeClaim) return;
    const ji = activeClaim.jointInvoice;
    setDealerInvNumber(ji?.invoiceNumber || '');
    setDealerInvDate(ji?.invoiceDate || new Date().toISOString().slice(0, 10));
    setDealerInvPartsCost(ji !== undefined ? String(ji.partsCostETB) : '');
    setDealerInvLaborCost(ji !== undefined ? String(ji.laborCostETB) : '');
    setDealerInvCompletionDays(
      ji?.completionDays ? String(ji.completionDays) : '10'
    );
    setDealerInvNotes(ji?.notes || '');
    setDealerInvFile(null);
    setDealerInvFileError('');
    const wo = activeClaim.workOrder;
    setPayInvoiceNo(wo?.paymentInvoiceNumber || '');
    setPayAmount(
      typeof wo?.paymentRequestedAmountETB === 'number'
        ? String(wo.paymentRequestedAmountETB)
        : typeof wo?.authorizedAmountETB === 'number'
        ? String(wo.authorizedAmountETB)
        : ''
    );
    setPayNote(wo?.paymentRequestNote || '');
    setPayFile(null);
    setPayFileError('');
  }, [
    activeClaim?.referenceNumber,
    activeClaim?.jointInvoice?.id,
    activeClaim?.jointInvoice?.status,
    activeClaim?.jointInvoice?.submittedAt,
    activeClaim?.workOrder?.id,
    activeClaim?.workOrder?.authorizedAmountETB,
    activeClaim?.workOrder?.paymentRequestedAt,
  ]);

  const itemizedReplaceTotal = useMemo(
    () =>
      surveyItems
        .filter((i) => i.category === 'replace')
        .reduce((sum, i) => sum + Math.max(0, Number(itemQuotesDraft[i.key] || 0)), 0),
    [surveyItems, itemQuotesDraft]
  );

  const itemizedRepairTotal = useMemo(
    () =>
      surveyItems
        .filter((i) => i.category === 'repair')
        .reduce((sum, i) => sum + Math.max(0, Number(itemQuotesDraft[i.key] || 0)), 0),
    [surveyItems, itemQuotesDraft]
  );

  const handleApplySurveySums = () => {
    if (itemizedReplaceTotal > 0) {
      setPartsCost(String(itemizedReplaceTotal));
    }
    if (itemizedRepairTotal > 0) {
      setLaborCost(String(itemizedRepairTotal));
    }
  };

  const handleSubmitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClaim) return;
    setError('');
    setFeedback('');
    const surveyListQuotes: SurveyListBidderQuoteItem[] = surveyItems
      .map((item) => ({
        category: item.category,
        index: item.index,
        itemName: item.itemName,
        amountETB: Number(itemQuotesDraft[item.key] || 0),
      }))
      .filter((q) => Number.isFinite(q.amountETB) && q.amountETB > 0);

    try {
      const payload =
        bidEntryMode === 'gross'
          ? {
              claimRef: activeClaim.referenceNumber,
              bidEntryMode: 'gross' as BidEntryMode,
              grossAmountETB: Number(grossCost || 0),
              totalAmountETB: Number(grossCost || 0),
              completionDays: Number(completionDays),
              notes: bidNotes,
              ...(surveyListQuotes.length > 0 ? { surveyListQuotes } : {}),
            }
          : {
              claimRef: activeClaim.referenceNumber,
              bidEntryMode: 'parts_and_labor' as BidEntryMode,
              partsCostETB: Number(partsCost || 0),
              laborCostETB: Number(laborCost || 0),
              completionDays: Number(completionDays),
              notes: bidNotes,
              ...(surveyListQuotes.length > 0 ? { surveyListQuotes } : {}),
            };
      const res = await fetch('/api/portal/bids', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to submit bid.');
        return;
      }
      setFeedback('Digital bid submitted and timestamped.');
      await onRefresh();
    } catch {
      setError('Network error submitting bid.');
    }
  };

  const handleDealerInvoiceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setDealerInvFileError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedPrefixes = [
      'data:application/pdf;base64,',
      'data:image/png;base64,',
      'data:image/jpeg;base64,',
      'data:image/webp;base64,',
    ];
    const allowedExts = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
    const lowerName = file.name.toLowerCase();
    const isMimeAllowed =
      file.type === 'application/pdf' ||
      file.type === 'image/png' ||
      file.type === 'image/jpeg' ||
      file.type === 'image/webp' ||
      allowedExts.some((ext) => lowerName.endsWith(ext));
    if (!isMimeAllowed) {
      setDealerInvFileError('Upload the invoice as PDF, PNG, JPG, or WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setDealerInvFileError('Invoice file size must be 5 MB or smaller.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const matchedPrefix = allowedPrefixes.find((prefix) =>
        result.startsWith(prefix)
      );
      if (!matchedPrefix) {
        setDealerInvFileError('Could not read the selected invoice file.');
        return;
      }
      const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
      setDealerInvFile({
        name: file.name,
        size: file.size,
        mimeType,
        dataUrl: result,
      });
    };
    reader.onerror = () => {
      setDealerInvFileError('Failed to read the selected invoice file.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmitJointInvoice = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeClaim) return;
    setError('');
    setFeedback('');
    try {
      const res = await fetch('/api/portal/garage/joint-invoice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          claimRef: activeClaim.referenceNumber,
          invoiceNumber: dealerInvNumber.trim(),
          invoiceDate: dealerInvDate,
          partsCostETB: Number(dealerInvPartsCost || 0),
          laborCostETB: Number(dealerInvLaborCost || 0),
          totalAmountETB:
            Number(dealerInvPartsCost || 0) + Number(dealerInvLaborCost || 0),
          completionDays: Math.max(1, Number(dealerInvCompletionDays || 10)),
          notes: dealerInvNotes.trim(),
          ...(dealerInvFile ? { invoiceFile: dealerInvFile } : {}),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Failed to submit Joint Assessment invoice.');
        return;
      }
      setFeedback(
        'Joint Assessment invoice submitted — Technical Surveyor notified for verification.'
      );
      await onRefresh();
    } catch {
      setError('Network error submitting Joint Assessment invoice.');
    }
  };

  const handleRepairAction = async (
    action:
      | 'update_progress'
      | 'request_additional'
      | 'announce_completion'
      | 'release_vehicle'
      | 'request_payment'
  ) => {
    if (!activeClaim) return;
    setError('');
    setFeedback('');
    if (action === 'request_payment') {
      if (!payInvoiceNo.trim()) {
        setError('Enter your invoice number before requesting payment.');
        return;
      }
      const reqAmt = Number(payAmount);
      if (!Number.isFinite(reqAmt) || reqAmt <= 0) {
        setError('Enter a valid positive requested payment amount in ETB.');
        return;
      }
    }
    try {
      const res = await fetch('/api/portal/repair-progress', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          claimRef: activeClaim.referenceNumber,
          action,
          progressPct: Number(progressPct),
          repairNotes,
          additionalDescription: addDesc,
          additionalCostETB: Number(addCost),
          ...(action === 'request_payment'
            ? {
                paymentInvoiceNumber: payInvoiceNo.trim(),
                paymentRequestedAmountETB: Number(payAmount),
                paymentRequestNote: payNote.trim() || undefined,
                ...(payFile ? { paymentRequestAttachment: payFile } : {}),
              }
            : {}),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Repair update failed.');
        return;
      }
      setAddDesc('');
      setAddCost('');
      if (action === 'request_payment') {
        setPayFile(null);
        setShowPayInvoicePreview(true);
      }
      setFeedback(`Repair workflow updated (${action.replace(/_/g, ' ')}).`);
      await onRefresh();
    } catch {
      setError('Network error updating repair workflow.');
    }
  };

  if (claims.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <h3 className="font-display text-lg font-semibold text-slate-900">
          No Assigned Bid Invitations or Work Orders Yet
        </h3>
        <p className="mt-2 text-sm text-slate-600 max-w-lg mx-auto">
          Your garage portal is active ({user.garageName || user.fullName}). When a Claim Adjuster selects your garage and the Claim Manager approves the invitation, the claim and approved work orders appear here automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Cols: Invited Claims & Work Orders */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5 xl:col-span-4">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-medium text-slate-600">
            Invited &amp; Assigned Claims ({claims.length})
          </div>
          <div className="divide-y divide-slate-200">
            {claimsPagination.paginatedItems.map((claim) => {
              const isSelected = claim.referenceNumber === activeClaim?.referenceNumber;
              const statusDuration = getClaimStatusDuration(claim, language);
              return (
                <button
                  key={claim.referenceNumber}
                  type="button"
                  onClick={() => {
                    setSelectedRef(claim.referenceNumber);
                    setError('');
                    setFeedback('');
                  }}
                  className={`w-full px-4 py-3.5 text-left transition-colors ${
                    isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-xs font-semibold tabular-nums text-emerald-900">
                      {claim.claimNumber
                        ? `${claim.claimNumber} · ${claim.referenceNumber}`
                        : claim.referenceNumber}
                    </p>
                    <span
                      title={
                        statusDuration.enteredAt
                          ? `In "${claim.status}" since ${statusDuration.enteredAt}`
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums whitespace-nowrap ${statusDuration.toneClass}`}
                    >
                      <span>{claim.status}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{statusDuration.label}</span>
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {claim.form.vehicleMake} ({claim.form.plateNumber})
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {(claim.assessmentType || claim.preliminaryReport?.assessmentType) ===
                      'Joint' && claim.jointDealerId === user.garageId
                      ? `Joint Assessment · Invoice: ${claim.jointInvoice?.status || 'Pending Submission'}`
                      : `Bid Status: ${claim.bidInvitationStatus} · ${
                          claim.bidReturnMethod === 'Sealed Box'
                            ? 'Sealed Box (Physical)'
                            : 'Digital Filled Form'
                        }`}
                  </p>
                  {(() => {
                    const handoffs = getTaskHandoffsForClaim(user, claim);
                    if (handoffs.length === 0) return null;
                    return (
                      <p className="mt-1 text-[11px] font-semibold text-sky-900">
                        Next: {handoffs[0].nextTaskLabel}
                      </p>
                    );
                  })()}
                </button>
              );
            })}
          </div>
          <PaginationControls
            currentPage={claimsPagination.currentPage}
            pageSize={claimsPagination.pageSize}
            totalItems={claimsPagination.totalItems}
            onPageChange={claimsPagination.setPage}
            onPageSizeChange={claimsPagination.setPageSize}
            itemLabel="claims"
            className="lg:flex-col lg:items-start"
          />
        </div>

        {/* Right Cols: Bid Submission & Work Order Execution */}
        {activeClaim && (() => {
          const activeStatusDuration = getClaimStatusDuration(activeClaim, language);
          return (
          <div className="space-y-6 lg:col-span-7 xl:col-span-8">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              {(() => {
                const handoffs = getTaskHandoffsForClaim(user, activeClaim);
                if (handoffs.length === 0) return null;
                return (
                  <div
                    role="status"
                    className="mb-4 rounded-lg border border-sky-300 bg-sky-50/80 p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-2 font-semibold text-sky-950">
                      <Bell className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                      Action Required ({handoffs[0].completedStepLabel})
                    </div>
                    <p className="mt-1 font-semibold text-slate-900">
                      {handoffs[0].nextTaskLabel}
                    </p>
                    <p className="mt-0.5 text-slate-700">{handoffs[0].summary}</p>
                  </div>
                );
              })()}
              <div className="border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-semibold tabular-nums text-emerald-800">
                      {activeClaim.claimNumber
                        ? `${activeClaim.claimNumber} · ${activeClaim.referenceNumber}`
                        : activeClaim.referenceNumber}{' '}
                      · {activeClaim.branchName}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                      {activeClaim.form.vehicleMake} — {activeClaim.form.plateNumber}
                    </h3>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Claim Status</p>
                    <div className="mt-0.5 flex items-center justify-end gap-1.5">
                      <span className="text-xs font-semibold text-slate-900">
                        {activeClaim.status}
                      </span>
                      <span
                        title={
                          activeStatusDuration.enteredAt
                            ? `In "${activeClaim.status}" since ${activeStatusDuration.enteredAt}`
                            : undefined
                        }
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums whitespace-nowrap ${activeStatusDuration.toneClass}`}
                      >
                        {activeStatusDuration.label}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Damage Scope: {activeClaim.form.damageToOwnVehicle}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-700">
                  {isJointDealerClaim ? (
                    <>
                      Assessment Workflow:{' '}
                      <span className="font-semibold text-emerald-900">
                        Joint Assessment · Direct Dealer Invoice (No Bidding Required)
                      </span>
                    </>
                  ) : (
                    <>
                      Bid Return Method:{' '}
                      <span className="font-semibold text-emerald-900">
                        {activeClaim.bidReturnMethod === 'Sealed Box'
                          ? 'Sealed Box (Physical Tender Box)'
                          : 'Digital Filled Form (Garage Portal)'}
                      </span>
                    </>
                  )}
                </p>
                {(activeClaim.surveyorReportSummary || activeClaim.preliminaryReport) && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">
                        Technical Survey Report
                      </p>
                      <p className="mt-0.5 text-slate-700">
                        {activeClaim.surveyorReportSummary ||
                          activeClaim.preliminaryReport?.findings ||
                          'Technical damage assessment scope available.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAssessmentViewMode('form')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        View Details Form
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssessmentViewMode('pdf')}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mcms-btn-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View PDF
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
                                [],
                                undefined,
                                branding
                              )
                            );
                          } finally {
                            setDownloadingPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        {downloadingPdf ? 'Generating...' : 'Download PDF'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Joint Assessment Dealer Invoice Section (No Bidding Required) */}
              {isJointDealerClaim && (
                <div className="mt-5 space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-base font-semibold text-slate-900">
                        Joint Assessment Dealer Invoice
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-600">
                        No bid invitation or committee is required. Submit your invoice for Technical Surveyor verification and Claim Manager approval.
                      </p>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        activeClaim.jointInvoice?.status === 'Approved'
                          ? 'bg-emerald-100 text-emerald-900'
                          : activeClaim.jointInvoice?.status === 'Surveyor Verified'
                          ? 'bg-sky-100 text-sky-900'
                          : activeClaim.jointInvoice?.status === 'Submitted'
                          ? 'bg-amber-100 text-amber-900'
                          : activeClaim.jointInvoice?.status === 'Returned' ||
                            activeClaim.jointInvoice?.status === 'Rejected'
                          ? 'bg-rose-100 text-rose-900'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {activeClaim.jointInvoice?.status || 'Not Submitted'}
                    </span>
                  </div>

                  {activeClaim.jointInvoice && (
                    <div className="rounded-md border border-slate-200 bg-white p-3 text-xs space-y-1">
                      <p className="font-semibold text-slate-900">
                        Invoice {activeClaim.jointInvoice.invoiceNumber} ·{' '}
                        <span className="font-mono tabular-nums text-emerald-900">
                          {activeClaim.jointInvoice.totalAmountETB.toLocaleString()} ETB
                        </span>{' '}
                        (Parts {activeClaim.jointInvoice.partsCostETB.toLocaleString()} + Labor{' '}
                        {activeClaim.jointInvoice.laborCostETB.toLocaleString()})
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Submitted {activeClaim.jointInvoice.submittedAt}
                        {activeClaim.jointInvoice.surveyorVerifiedByName
                          ? ` · Surveyor (${activeClaim.jointInvoice.surveyorVerifiedByName}): ${activeClaim.jointInvoice.surveyorVerificationNote || 'Verified'}`
                          : ''}
                        {activeClaim.jointInvoice.approvedByName
                          ? ` · Approver (${activeClaim.jointInvoice.approvedByName}): ${activeClaim.jointInvoice.approvalNote || activeClaim.jointInvoice.rejectedReason || activeClaim.jointInvoice.status}`
                          : ''}
                      </p>
                    </div>
                  )}

                  {!activeClaim.surveyorReportSummary ||
                  activeClaim.clientFeedbackStatus !== 'Approved' ? (
                    <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Invoice submission activates once the Technical Survey Report is completed and confirmed by the policyholder.
                    </p>
                  ) : activeClaim.jointInvoice?.status === 'Approved' ? (
                    <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                      Joint Assessment invoice approved — Work Order is active below for repair execution and completion announcement.
                    </p>
                  ) : (
                    <form onSubmit={handleSubmitJointInvoice} className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Invoice No. *
                          </label>
                          <input
                            type="text"
                            required
                            value={dealerInvNumber}
                            onChange={(e) => setDealerInvNumber(e.target.value)}
                            placeholder="e.g. DLR-2026-014"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Invoice Date *
                          </label>
                          <input
                            type="date"
                            required
                            value={dealerInvDate}
                            onChange={(e) => setDealerInvDate(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Completion Period (Days) *
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={dealerInvCompletionDays}
                            onChange={(e) =>
                              setDealerInvCompletionDays(
                                sanitizePositiveIntInput(e.target.value)
                              )
                            }
                            placeholder="10"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Parts Cost (ETB) *
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            required
                            value={dealerInvPartsCost}
                            onChange={(e) =>
                              setDealerInvPartsCost(
                                sanitizeDecimalAmountInput(e.target.value)
                              )
                            }
                            placeholder="0"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Labor Cost (ETB) *
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            required
                            value={dealerInvLaborCost}
                            onChange={(e) =>
                              setDealerInvLaborCost(
                                sanitizeDecimalAmountInput(e.target.value)
                              )
                            }
                            placeholder="0"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Attach Invoice PDF / Image (Optional)
                          </label>
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            onChange={handleDealerInvoiceFileChange}
                            className="mt-1 block w-full text-xs text-slate-700 file:mr-2 file:rounded file:border file:border-slate-300 file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-slate-800 hover:file:bg-slate-100"
                          />
                          {dealerInvFile && (
                            <p className="mt-1 text-[11px] text-emerald-800">
                              Selected: {dealerInvFile.name}
                            </p>
                          )}
                          {dealerInvFileError && (
                            <p className="mt-1 text-[11px] text-rose-700">
                              {dealerInvFileError}
                            </p>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          Invoice Notes &amp; Scope Details
                        </label>
                        <textarea
                          rows={2}
                          value={dealerInvNotes}
                          onChange={(e) => setDealerInvNotes(e.target.value)}
                          placeholder="Dealer parts & labor breakdown remarks..."
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                          Invoice Total:{' '}
                          {(
                            Number(dealerInvPartsCost || 0) +
                            Number(dealerInvLaborCost || 0)
                          ).toLocaleString()}{' '}
                          ETB
                        </p>
                        <button
                          type="submit"
                          disabled={
                            !dealerInvNumber.trim() ||
                            !dealerInvDate ||
                            Number(dealerInvPartsCost || 0) < 0 ||
                            Number(dealerInvLaborCost || 0) < 0 ||
                            Number(dealerInvPartsCost || 0) +
                              Number(dealerInvLaborCost || 0) <=
                              0 ||
                            !(Number(dealerInvCompletionDays) > 0)
                          }
                          className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {activeClaim.jointInvoice
                            ? 'Update & Resubmit Joint Invoice'
                            : 'Submit Joint Assessment Invoice'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Bid Submission Section (Non-Joint Only) */}
              {!isJointDealerClaim &&
                activeClaim.bidInvitationStatus === 'Open for Bids' &&
                ((activeClaim.bidReturnMethod || 'Digital Form') === 'Sealed Box' ? (
                  <div className="mt-5 space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display text-base font-semibold text-slate-900">
                        Physical Sealed-Box Tender Required (Section 5.8)
                      </h4>
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        Sealed Box Return
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      This invitation requires your quotation to be returned in a signed and stamped physical sealed envelope to the {branding?.organizationName || 'MCS'} Tender Box ({activeClaim.branchName}). Online digital form submission is disabled for this claim.
                    </p>
                    {(() => {
                      const myReceipt = (activeClaim.sealedBidReceipts || []).find(
                        (r) => r.garageId === user.garageId
                      );
                      if (!myReceipt?.received) return null;
                      return (
                        <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                          <p className="font-semibold text-emerald-900">
                            Physical Sealed Envelope Accepted (Received)
                          </p>
                          <p className="mt-0.5 text-[11px] text-emerald-900">
                            Received Date: <span className="font-mono font-semibold">{myReceipt.receivedDate}</span>
                            {myReceipt.acceptedByName ? ` · Accepted by ${myReceipt.acceptedByName}` : ''}
                            {myReceipt.sealedEnvelopeRef ? ` · Envelope Ref: ${myReceipt.sealedEnvelopeRef}` : ''}
                          </p>
                        </div>
                      );
                    })()}
                    {myBid ? (
                      <div className="rounded-md border border-emerald-200 bg-white p-3 text-xs text-emerald-950">
                        <p className="font-semibold text-emerald-900">
                          Sealed-box bid opened &amp; recorded by {branding?.organizationName || 'MCS'} Bid Committee
                        </p>
                        <p className="mt-1 font-mono tabular-nums">
                          Total: {myBid.totalAmountETB.toLocaleString()} ETB (Parts{' '}
                          {myBid.partsCostETB.toLocaleString()} + Labor{' '}
                          {myBid.laborCostETB.toLocaleString()}) · {myBid.completionDays} days
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {myBid.sealedEnvelopeRef ? `Envelope Ref: ${myBid.sealedEnvelopeRef} · ` : ''}
                          Recorded {myBid.submittedAt}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-600">
                        Download or view the Technical Assessment Report above, prepare your stamped quotation, and deposit the sealed envelope in the branch tender box before bid opening.
                      </p>
                    )}
                  </div>
                ) : (
                <form onSubmit={handleSubmitBid} className="mt-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-base font-semibold text-slate-900">
                      Submit Digital Repair Bid (Section 5.8)
                    </h4>
                    <span className="text-xs text-slate-500">
                      Competitor bids are strictly isolated (BR-007)
                    </span>
                  </div>

                  {myBid && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                      Your active digital bid:{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {myBid.totalAmountETB.toLocaleString()} ETB
                      </span>{' '}
                      ({myBid.completionDays} days) · Submitted {myBid.submittedAt}
                    </div>
                  )}

                  {surveyItems.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            Survey List Itemized Quotation ({surveyItems.length} items)
                          </p>
                          <p className="text-[11px] text-slate-600">
                            Enter unit/line prices (ETB) matching the Preliminary Survey List (የሚለወጡ / የሚስተካከሉ ዕቃዎች ዝርዝር).
                          </p>
                        </div>
                        {(itemizedReplaceTotal > 0 || itemizedRepairTotal > 0) && (
                          <button
                            type="button"
                            onClick={handleApplySurveySums}
                            className="rounded-md border border-emerald-800 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50 whitespace-nowrap"
                          >
                            Apply Sums to Parts &amp; Labor
                          </button>
                        )}
                      </div>
                      <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <tr>
                              <th className="w-10 px-2.5 py-2 text-center font-semibold">#</th>
                              <th className="px-3 py-2 font-semibold">Survey Item Description</th>
                              <th className="px-3 py-2 font-semibold">Category</th>
                              <th className="w-40 px-3 py-2 text-right font-semibold">
                                Quoted Amount (ETB)
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {surveyItems.map((item, idx) => (
                              <tr key={item.key}>
                                <td className="px-2.5 py-2 text-center font-mono text-[11px] text-slate-500">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-2 font-medium text-slate-900">
                                  {item.itemName}
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      item.category === 'replace'
                                        ? 'bg-rose-50 text-rose-900'
                                        : 'bg-amber-50 text-amber-900'
                                    }`}
                                  >
                                    {item.category === 'replace'
                                      ? 'Replace (የሚለወጡ)'
                                      : 'Repair (የሚስተካከሉ)'}
                                  </span>
                                </td>
                                <td className="px-3 py-1.5 text-right">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0"
                                    value={itemQuotesDraft[item.key] || ''}
                                    onChange={(e) => {
                                      const nextVal = sanitizeDecimalAmountInput(
                                        e.target.value
                                      );
                                      setItemQuotesDraft((prev) => ({
                                        ...prev,
                                        [item.key]: nextVal,
                                      }));
                                    }}
                                    className="w-32 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs focus:border-emerald-800 focus:outline-none"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {(itemizedReplaceTotal > 0 || itemizedRepairTotal > 0) && (
                        <div className="flex flex-wrap items-center justify-end gap-4 text-[11px] font-mono text-slate-700">
                          <span>Replace Sum: {itemizedReplaceTotal.toLocaleString()} ETB</span>
                          <span>Repair Sum: {itemizedRepairTotal.toLocaleString()} ETB</span>
                          <span className="font-semibold text-slate-900">
                            Itemized Total:{' '}
                            {(itemizedReplaceTotal + itemizedRepairTotal).toLocaleString()} ETB
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {(activeClaim.bidEndDate || isDigitalBiddingClosed(activeClaim)) && (() => {
                    const closed = isDigitalBiddingClosed(activeClaim);
                    const closedEarlyByCommittee = Boolean(
                      closed &&
                        !isBidEndDateReached(activeClaim) &&
                        activeClaim.bidCommittee?.status === 'Approved' &&
                        activeClaim.bidCommittee.recorderUserId
                    );
                    return (
                      <div
                        className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                          closed
                            ? 'border-amber-300 bg-amber-50 text-amber-950'
                            : 'border-sky-200 bg-sky-50 text-sky-950'
                        }`}
                      >
                        <span className="font-semibold">
                          {closedEarlyByCommittee
                            ? 'Bidding Closed (Bid Committee Approved & Recorder Selected):'
                            : closed
                            ? 'Bidding Period Closed:'
                            : 'Submission Deadline:'}
                        </span>{' '}
                        {closedEarlyByCommittee ? (
                          <span>
                            Edits and new submissions are frozen (acting like deadline day).
                          </span>
                        ) : (
                          <>
                            <span className="font-mono">
                              {formatBidEndDateDisplay(activeClaim.bidEndDate)}
                            </span>
                            {activeClaim.bidDurationDays
                              ? ` (${activeClaim.bidDurationDays} day window)`
                              : ''}
                          </>
                        )}
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Completion Period (Days)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        disabled={isDigitalBiddingClosed(activeClaim)}
                        value={completionDays}
                        onChange={(e) =>
                          setCompletionDays(
                            sanitizePositiveIntInput(e.target.value)
                          )
                        }
                        placeholder="10"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none disabled:bg-slate-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700">
                        Parts Breakdown &amp; Warranty Notes
                      </label>
                      <textarea
                        rows={2}
                        disabled={isDigitalBiddingClosed(activeClaim)}
                        value={bidNotes}
                        onChange={(e) => setBidNotes(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  {/* Cost Entry Alternative at Bottom: Total Cost vs Labor and Parts Cost */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        Cost Entry Alternative
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { value: 'gross' as const, label: 'Total Cost' },
                            {
                              value: 'parts_and_labor' as const,
                              label: 'Labor and Parts Cost',
                            },
                          ] as const
                        ).map((opt) => {
                          const active = bidEntryMode === opt.value;
                          return (
                            <label
                              key={opt.value}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? 'border-emerald-800 bg-emerald-50 text-emerald-950'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`garage-bid-entry-mode-${activeClaim.referenceNumber}`}
                                disabled={isDigitalBiddingClosed(activeClaim)}
                                checked={active}
                                onChange={() => setBidEntryMode(opt.value)}
                                className="h-3.5 w-3.5 text-emerald-800 focus:ring-emerald-800"
                              />
                              {opt.label}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {bidEntryMode === 'gross' ? (
                      <div className="max-w-sm">
                        <label className="block text-xs font-medium text-slate-700">
                          Total Cost (ETB) *
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          required
                          disabled={isDigitalBiddingClosed(activeClaim)}
                          value={grossCost}
                          onChange={(e) =>
                            setGrossCost(sanitizeDecimalAmountInput(e.target.value))
                          }
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none disabled:bg-slate-100"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Parts Cost (ETB) *
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            required
                            disabled={isDigitalBiddingClosed(activeClaim)}
                            value={partsCost}
                            onChange={(e) =>
                              setPartsCost(sanitizeDecimalAmountInput(e.target.value))
                            }
                            placeholder="0"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none disabled:bg-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Labor Cost (ETB) *
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            required
                            disabled={isDigitalBiddingClosed(activeClaim)}
                            value={laborCost}
                            onChange={(e) =>
                              setLaborCost(sanitizeDecimalAmountInput(e.target.value))
                            }
                            placeholder="0"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none disabled:bg-slate-100"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      Bid Total:{' '}
                      {(bidEntryMode === 'gross'
                        ? Number(grossCost || 0)
                        : Number(partsCost || 0) + Number(laborCost || 0)
                      ).toLocaleString()}{' '}
                      ETB
                    </p>
                    <button
                      type="submit"
                      disabled={
                        isDigitalBiddingClosed(activeClaim) ||
                        !(Number(completionDays) > 0) ||
                        (bidEntryMode === 'gross'
                          ? !(Number(grossCost || 0) > 0)
                          : Number(partsCost || 0) < 0 ||
                            Number(laborCost || 0) < 0 ||
                            Number(partsCost || 0) + Number(laborCost || 0) <= 0)
                      }
                      className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {myBid ? 'Update Digital Bid' : 'Submit Digital Bid'}
                    </button>
                  </div>
                </form>
                ))}

              {/* Active Work Order Execution */}
              {myWorkOrder && (() => {
                const isWorkOrderReleased = myWorkOrder.status === 'Vehicle Released';
                const canReleaseVehicle =
                  !isWorkOrderReleased &&
                  (myWorkOrder.status === 'Release Authorized' ||
                    activeClaim.releaseRequest?.approvalStatus === 'Approved');
                const isCompletionAnnounced =
                  Boolean(myWorkOrder.completionAnnounced) ||
                  myWorkOrder.status === 'Final Inspection Passed' ||
                  myWorkOrder.status === 'Release Authorized' ||
                  isWorkOrderReleased;
                const canUpdateProgress = !isWorkOrderReleased;
                const canAnnounceCompletion = !isCompletionAnnounced;
                const canRequestAdditional =
                  !isWorkOrderReleased &&
                  Boolean(addDesc.trim()) &&
                  Number(addCost) > 0;
                const isWoDealer =
                  typeof myWorkOrder.isDealer === 'boolean'
                    ? myWorkOrder.isDealer
                    : Boolean(user.isDealer);
                const woAmharicTitle = !isWoDealer
                  ? branding?.workOrderTitleAmharic?.trim() ||
                    'የተሽከርካሪ ጥገና የስራ ትእዛዝ (ዲለር ላልሆነ ጋራዥ)'
                  : '';
                return (
                <div className="mt-6 space-y-5 border-t border-slate-200 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      {!isWoDealer && (
                        <p className="text-xs font-bold text-emerald-950">
                          {branding?.policeReportHeaderAmharic?.trim()
                            ? `${branding.policeReportHeaderAmharic.trim()} — `
                            : ''}
                          {woAmharicTitle}
                        </p>
                      )}
                      <p className="font-mono text-xs font-semibold text-emerald-800">
                        Work Order {myWorkOrder.id} · {myWorkOrder.status}
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                        Authorized Value: {myWorkOrder.authorizedAmountETB.toLocaleString()} ETB
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-700 mr-1">
                        {myWorkOrder.repairProgressPct}% Complete
                      </span>
                      <button
                        type="button"
                        onClick={() => setWorkOrderViewMode('form')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        Print Work Order
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkOrderViewMode('pdf')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        PDF
                      </button>
                      <button
                        type="button"
                        disabled={downloadingWorkOrderPdf}
                        onClick={async () => {
                          if (downloadingWorkOrderPdf) return;
                          const sheet = buildWorkOrderSheetData(
                            activeClaim,
                            [user],
                            [],
                            branding,
                            user
                          );
                          if (!sheet) return;
                          setDownloadingWorkOrderPdf(true);
                          try {
                            await downloadWorkOrderPdf(sheet);
                          } finally {
                            setDownloadingWorkOrderPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        {downloadingWorkOrderPdf ? 'Generating...' : 'Download PDF'}
                      </button>
                    </div>
                  </div>

                  {myWorkOrder.status === 'Pending Approval' ? (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Work order prepared by Bid Committee and awaiting Claim Manager approval before repair work may begin (Section 5.10).
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Progress (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!canUpdateProgress}
                            value={progressPct}
                            onChange={(e) => setProgressPct(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-700">
                            Repair Progress Notes
                          </label>
                          <input
                            type="text"
                            disabled={!canUpdateProgress}
                            value={repairNotes}
                            onChange={(e) => setRepairNotes(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!canUpdateProgress}
                          onClick={() => handleRepairAction('update_progress')}
                          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          Update Repair Progress
                        </button>
                        <button
                          type="button"
                          disabled={!canAnnounceCompletion}
                          onClick={() => handleRepairAction('announce_completion')}
                          className="rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-2 text-xs font-medium text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          Announce Repair Completion
                        </button>
                        {canReleaseVehicle && (
                          <button
                            type="button"
                            onClick={() => handleRepairAction('release_vehicle')}
                            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            Submit Released Vehicle
                          </button>
                        )}
                      </div>
                      {(isCompletionAnnounced || canReleaseVehicle) && !isWorkOrderReleased && (
                        <p className="text-[11px] text-slate-500">
                          {canReleaseVehicle
                            ? 'Release Request approved by Claim Manager — click Submit Released Vehicle once the vehicle is handed over.'
                            : myWorkOrder.status === 'Final Inspection Passed'
                            ? 'Final repair inspection passed — awaiting Claim Manager approval of the Release Request.'
                            : 'Repair completion announced — awaiting Excess & Contribution settlement, Post-Repair Assessment, and Release Request approval.'}
                        </p>
                      )}

                      {/* Additional Repair Request (BR-015 / Section 5.11) */}
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <p className="text-xs font-semibold text-slate-900">
                          Request Additional Repair Authorization (BR-015)
                        </p>
                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <input
                            type="text"
                            disabled={isWorkOrderReleased}
                            placeholder="Hidden damage item description"
                            value={addDesc}
                            onChange={(e) => setAddDesc(e.target.value)}
                            className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={isWorkOrderReleased}
                            placeholder="Est. ETB"
                            value={addCost}
                            onChange={(e) =>
                              setAddCost(sanitizeDecimalAmountInput(e.target.value))
                            }
                            className="rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!canRequestAdditional}
                          onClick={() => handleRepairAction('request_additional')}
                          className="mt-3 rounded-md border border-emerald-800 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Submit Additional Repair Request
                        </button>
                      </div>

                      {isWorkOrderReleased && (() => {
                        const savedAtt = myWorkOrder.paymentRequestAttachment;
                        const isPaid = myWorkOrder.paymentStatus === 'Paid';
                        const isPending = myWorkOrder.paymentRequestStatus === 'Pending' && !isPaid;
                        const isAttPdf = Boolean(
                          savedAtt?.dataUrl.startsWith('data:application/pdf;base64,')
                        );
                        const isAttImg = Boolean(
                          savedAtt &&
                            (savedAtt.dataUrl.startsWith('data:image/png;base64,') ||
                              savedAtt.dataUrl.startsWith('data:image/jpeg;base64,') ||
                              savedAtt.dataUrl.startsWith('data:image/jpg;base64,') ||
                              savedAtt.dataUrl.startsWith('data:image/webp;base64,'))
                        );
                        const handlePayFileChange = (e: ChangeEvent<HTMLInputElement>) => {
                          setPayFileError('');
                          const file = e.target.files?.[0];
                          if (!file) {
                            setPayFile(null);
                            return;
                          }
                          const allowed = [
                            'application/pdf',
                            'image/png',
                            'image/jpeg',
                            'image/webp',
                          ];
                          if (!allowed.includes(file.type)) {
                            setPayFileError('Upload a PDF, PNG, JPG, or WEBP invoice file.');
                            setPayFile(null);
                            return;
                          }
                          if (file.size > 5 * 1024 * 1024) {
                            setPayFileError('Invoice file must be 5 MB or smaller.');
                            setPayFile(null);
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            setPayFile({
                              name: file.name,
                              size: file.size,
                              mimeType: file.type,
                              dataUrl: String(reader.result || ''),
                            });
                          };
                          reader.onerror = () => {
                            setPayFileError('Could not read the selected file.');
                            setPayFile(null);
                          };
                          reader.readAsDataURL(file);
                        };
                        return (
                          <div className="rounded-lg border border-emerald-300 bg-emerald-50/40 p-4 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-xs font-semibold text-emerald-950">
                                  Garage Repair Payment Request
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-600">
                                  Vehicle released on {myWorkOrder.vehicleReleasedAt || '—'}. Submit your invoice details to request repair payment.
                                </p>
                              </div>
                              <span
                                className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                                  isPaid
                                    ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                                    : isPending
                                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                                    : 'border-amber-300 bg-white text-amber-900'
                                }`}
                              >
                                {isPaid ? 'Paid' : isPending ? 'Pending Payment' : 'Ready to Request'}
                              </span>
                            </div>

                            {(isPending || isPaid) && (
                              <div className="rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-700 space-y-1.5">
                                <p>
                                  <strong className="text-slate-900">Invoice No.:</strong>{' '}
                                  <span className="font-mono">{myWorkOrder.paymentInvoiceNumber || '—'}</span> ·{' '}
                                  <strong className="text-slate-900">Requested:</strong>{' '}
                                  <span className="font-mono font-semibold tabular-nums">
                                    {typeof myWorkOrder.paymentRequestedAmountETB === 'number'
                                      ? `${myWorkOrder.paymentRequestedAmountETB.toLocaleString(undefined, {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })} ETB`
                                      : '—'}
                                  </span>
                                </p>
                                {myWorkOrder.paymentRequestedAt && (
                                  <p className="text-[11px] text-slate-500">
                                    Requested on {myWorkOrder.paymentRequestedAt}
                                    {myWorkOrder.paymentRequestNote ? ` · ${myWorkOrder.paymentRequestNote}` : ''}
                                  </p>
                                )}
                                {isPaid && (
                                  <p className="text-[11px] font-semibold text-emerald-800">
                                    Paid: {(myWorkOrder.paidAmountETB || myWorkOrder.authorizedAmountETB).toLocaleString()} ETB
                                    {myWorkOrder.paymentRef ? ` · Ref: ${myWorkOrder.paymentRef}` : ''}
                                    {myWorkOrder.paidAt ? ` (${myWorkOrder.paidAt})` : ''}
                                  </p>
                                )}
                                {savedAtt && (
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <span className="text-[11px] text-slate-600">
                                      Invoice file: {savedAtt.name} ({Math.max(1, Math.round(savedAtt.size / 1024))} KB)
                                    </span>
                                    {(isAttPdf || isAttImg) && (
                                      <button
                                        type="button"
                                        onClick={() => setShowPayInvoicePreview((v) => !v)}
                                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-800 hover:bg-slate-100"
                                      >
                                        <Eye className="h-3 w-3" />
                                        {showPayInvoicePreview ? 'Hide Preview' : 'Preview'}
                                      </button>
                                    )}
                                    <a
                                      href={savedAtt.dataUrl}
                                      download={savedAtt.name}
                                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-800 hover:bg-slate-100"
                                    >
                                      <Download className="h-3 w-3" />
                                      Download
                                    </a>
                                  </div>
                                )}
                                {showPayInvoicePreview && savedAtt && isAttPdf && (
                                  <iframe
                                    title="Garage Payment Invoice PDF"
                                    src={savedAtt.dataUrl}
                                    className="mt-2 h-64 w-full rounded border border-slate-200 bg-white"
                                  />
                                )}
                                {showPayInvoicePreview && savedAtt && isAttImg && (
                                  <img
                                    src={savedAtt.dataUrl}
                                    alt={savedAtt.name}
                                    className="mt-2 max-h-72 w-auto rounded border border-slate-200 object-contain"
                                  />
                                )}
                              </div>
                            )}

                            {!isPaid && (
                              <div className="space-y-3 rounded-md border border-slate-200 bg-white p-3.5">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700">
                                      Invoice Number *
                                    </label>
                                    <input
                                      type="text"
                                      value={payInvoiceNo}
                                      onChange={(e) => setPayInvoiceNo(e.target.value)}
                                      placeholder="e.g. INV-2026-0091"
                                      className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700">
                                      Requested Amount (ETB) *
                                    </label>
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={payAmount}
                                      onChange={(e) =>
                                        setPayAmount(sanitizeDecimalAmountInput(e.target.value))
                                      }
                                      className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-emerald-800 focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700">
                                      Bank / Payment Note (Optional)
                                    </label>
                                    <input
                                      type="text"
                                      value={payNote}
                                      onChange={(e) => setPayNote(e.target.value)}
                                      placeholder="Bank name, account, or note"
                                      className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700">
                                    Attach Invoice PDF / Photo (Optional, max 5 MB)
                                  </label>
                                  <input
                                    type="file"
                                    accept="application/pdf,image/png,image/jpeg,image/webp"
                                    onChange={handlePayFileChange}
                                    className="mt-1 block w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-slate-800"
                                  />
                                  {payFile && (
                                    <p className="mt-1 text-[11px] text-emerald-800">
                                      Selected: {payFile.name} ({Math.max(1, Math.round(payFile.size / 1024))} KB)
                                    </p>
                                  )}
                                  {payFileError && (
                                    <p className="mt-1 text-[11px] font-medium text-rose-700">
                                      {payFileError}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  disabled={!payInvoiceNo.trim() || !(Number(payAmount) > 0)}
                                  onClick={() => handleRepairAction('request_payment')}
                                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {isPending ? 'Update Payment Request' : 'Request Payment'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
                );
              })()}
            </div>
          </div>
          );
        })()}
      </div>

      {activeClaim && assessmentViewMode !== null && (
        <AssessmentReportModal
          open={true}
          data={buildAssessmentReportData(activeClaim, [], undefined, branding)}
          initialViewMode={assessmentViewMode}
          onClose={() => setAssessmentViewMode(null)}
        />
      )}

      {activeClaim && myWorkOrder && workOrderViewMode !== null && (() => {
        const sheet = buildWorkOrderSheetData(
          activeClaim,
          [user],
          [],
          branding,
          user
        );
        if (!sheet) return null;
        return (
          <WorkOrderPrintModal
            open={true}
            data={sheet}
            initialViewMode={workOrderViewMode}
            onClose={() => setWorkOrderViewMode(null)}
          />
        );
      })()}
    </div>
  );
}
