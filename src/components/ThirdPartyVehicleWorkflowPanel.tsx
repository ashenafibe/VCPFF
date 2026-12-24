import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Gavel,
  Lock,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  ClaimAssessmentRequestRecord,
  ExtendedClaimRecord,
  PortalUserPublic,
  SurveyorOption,
  ThirdPartyBidderSplitRatio,
  ThirdPartyOwnerClientBidderRecord,
  ThirdPartyOwnerInsuranceBidderRecord,
} from '../types/portal';
import type { BranchInfo } from '../types/claim';
import { isRecoveryCenterBranch } from '../utils/branchHelpers';
import { isAuditorRole, isExecutiveDirectorRole } from '../utils/roleHelpers';

interface ThirdPartyVehicleWorkflowPanelProps {
  claim: ExtendedClaimRecord;
  request: ClaimAssessmentRequestRecord;
  user: PortalUserPublic;
  branches?: BranchInfo[];
  garages: PortalUserPublic[];
  surveyors: SurveyorOption[];
  canAssignSurveyors: boolean;
  canAcceptSealedBids?: boolean;
  onRunAction: (
    action: string,
    payload?: Record<string, unknown>,
    successMessage?: string
  ) => Promise<boolean>;
}

interface EditableInsuranceBidder {
  id: string;
  garageId: string;
  bidderName: string;
  phone: string;
  location: string;
  notes: string;
}

interface EditableSealedInsuranceQuote {
  id: string;
  bidderName: string;
  sealedEnvelopeRef: string;
  partsCostETB: string;
  laborCostETB: string;
  totalAmountETB: string;
  completionDays: string;
  notes: string;
}

interface EditableSealedClientBidder {
  id: string;
  bidderName: string;
  contactPhone: string;
  location: string;
  sealedEnvelopeRef: string;
  partsCostETB: string;
  laborCostETB: string;
  totalAmountETB: string;
  completionDays: string;
  notes: string;
}

function formatEtb(val?: number): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

export const ThirdPartyVehicleWorkflowPanel: React.FC<
  ThirdPartyVehicleWorkflowPanelProps
> = ({
  claim,
  request,
  user,
  branches = [],
  garages,
  surveyors,
  canAssignSurveyors,
  canAcceptSealedBids = false,
  onRunAction,
}) => {
  const isExecutive = isExecutiveDirectorRole(user.roles);
  const isAuditor = isAuditorRole(user.roles);
  const hasRole = (...roles: string[]) =>
    !isAuditor && roles.some((r) => user.roles.includes(r));

  const requester = request.thirdPartyVehicleRequester || 'Owner';
  const isOwnerRoute = requester === 'Owner';
  const isInsuranceRoute = requester === 'Insurance';

  const activeGarages = useMemo(
    () =>
      garages.filter(
        (g) => g.portalType === 'garage' && g.status === 'Active' && g.garageId
      ),
    [garages]
  );

  const branchSurveyors = useMemo(() => {
    const claimBranch = claim.form.branchId;
    const nonRecovery = surveyors.filter(
      (s) => !isRecoveryCenterBranch(s.branchId, branches)
    );
    const filtered = nonRecovery.filter(
      (s) =>
        isExecutive ||
        s.crossBranchAccess ||
        !claimBranch ||
        !s.branchId ||
        s.branchId === claimBranch ||
        s.branchId === user.branchId
    );
    return filtered.length > 0 ? filtered : nonRecovery;
  }, [surveyors, branches, claim.form.branchId, user.branchId, isExecutive]);

  const [selectedSurveyorId, setSelectedSurveyorId] = useState(
    request.assignedSurveyorId || ''
  );
  useEffect(() => {
    setSelectedSurveyorId(request.assignedSurveyorId || '');
  }, [request.assignedSurveyorId, request.id]);

  // Route A: Preliminary Report state
  const [prelimDate, setPrelimDate] = useState(
    request.preliminaryReport?.inspectionDate ||
      new Date().toISOString().slice(0, 10)
  );
  const [prelimLocation, setPrelimLocation] = useState(
    request.preliminaryReport?.inspectionLocation ||
      claim.form.accidentPlace ||
      ''
  );
  const [prelimEstimate, setPrelimEstimate] = useState(
    request.preliminaryReport?.preliminaryEstimateETB !== undefined
      ? String(request.preliminaryReport.preliminaryEstimateETB)
      : ''
  );
  const [prelimFindings, setPrelimFindings] = useState(
    request.preliminaryReport?.findings || ''
  );
  const [prelimReviewNote, setPrelimReviewNote] = useState('');
  const [prelimRejectOpen, setPrelimRejectOpen] = useState(false);

  useEffect(() => {
    setPrelimDate(
      request.preliminaryReport?.inspectionDate ||
        new Date().toISOString().slice(0, 10)
    );
    setPrelimLocation(
      request.preliminaryReport?.inspectionLocation ||
        claim.form.accidentPlace ||
        ''
    );
    setPrelimEstimate(
      request.preliminaryReport?.preliminaryEstimateETB !== undefined
        ? String(request.preliminaryReport.preliminaryEstimateETB)
        : ''
    );
    setPrelimFindings(request.preliminaryReport?.findings || '');
  }, [request.preliminaryReport, claim.form.accidentPlace, request.id]);

  // Route A: Bidder Split & Insurance Bidders state
  const bidding = request.thirdPartyOwnerBidding;
  const [splitRatio, setSplitRatio] = useState<ThirdPartyBidderSplitRatio>(
    bidding?.splitRatio || '2_3'
  );
  const [quotaReturnOpen, setQuotaReturnOpen] = useState(false);
  const [quotaReturnNote, setQuotaReturnNote] = useState('');

  const insCount = bidding?.insuranceBidderCount || (splitRatio === '2_3' ? 2 : 3);
  const cliCount = bidding?.clientBidderCount || (splitRatio === '2_3' ? 3 : 2);

  const buildInsuranceRows = (
    count: number,
    existing?: ThirdPartyOwnerInsuranceBidderRecord[]
  ): EditableInsuranceBidder[] => {
    const rows: EditableInsuranceBidder[] = [];
    for (let i = 0; i < count; i += 1) {
      const item = existing?.[i];
      rows.push({
        id: item?.id || `tp-ins-${request.id}-${i + 1}`,
        garageId: item?.garageId || '',
        bidderName: item?.bidderName || '',
        phone: item?.phone || '',
        location: item?.location || '',
        notes: item?.notes || '',
      });
    }
    return rows;
  };

  const [insBidders, setInsBidders] = useState<EditableInsuranceBidder[]>(() =>
    buildInsuranceRows(insCount, bidding?.insuranceBidders)
  );
  const [insBidderNote, setInsBidderNote] = useState(
    bidding?.insuranceBiddersNote || ''
  );
  const [insReturnOpen, setInsReturnOpen] = useState(false);

  useEffect(() => {
    const targetCount = bidding?.insuranceBidderCount || (splitRatio === '2_3' ? 2 : 3);
    setSplitRatio(bidding?.splitRatio || '2_3');
    setInsBidders(buildInsuranceRows(targetCount, bidding?.insuranceBidders));
    setInsBidderNote(bidding?.insuranceBiddersNote || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bidding?.splitRatio,
    bidding?.insuranceBidderCount,
    bidding?.insuranceBidders,
    request.id,
  ]);

  // Route A: Sealed Bids state (Secretary)
  const buildSealedInsQuotes = (): EditableSealedInsuranceQuote[] =>
    (bidding?.insuranceBidders || []).map((b) => ({
      id: b.id,
      bidderName: b.bidderName,
      sealedEnvelopeRef: b.sealedEnvelopeRef || '',
      partsCostETB: b.partsCostETB !== undefined ? String(b.partsCostETB) : '',
      laborCostETB: b.laborCostETB !== undefined ? String(b.laborCostETB) : '',
      totalAmountETB:
        b.totalAmountETB !== undefined ? String(b.totalAmountETB) : '',
      completionDays:
        b.completionDays !== undefined ? String(b.completionDays) : '10',
      notes: b.notes || '',
    }));

  const buildSealedClientRows = (
    count: number,
    existing?: ThirdPartyOwnerClientBidderRecord[]
  ): EditableSealedClientBidder[] => {
    const rows: EditableSealedClientBidder[] = [];
    for (let i = 0; i < count; i += 1) {
      const c = existing?.[i];
      rows.push({
        id: c?.id || `tp-cli-${request.id}-${i + 1}`,
        bidderName: c?.bidderName || '',
        contactPhone: c?.contactPhone || '',
        location: c?.location || '',
        sealedEnvelopeRef: c?.sealedEnvelopeRef || '',
        partsCostETB:
          c?.partsCostETB !== undefined ? String(c.partsCostETB) : '',
        laborCostETB:
          c?.laborCostETB !== undefined ? String(c.laborCostETB) : '',
        totalAmountETB:
          c?.totalAmountETB !== undefined ? String(c.totalAmountETB) : '',
        completionDays:
          c?.completionDays !== undefined ? String(c.completionDays) : '10',
        notes: c?.notes || '',
      });
    }
    return rows;
  };

  const [sealedInsQuotes, setSealedInsQuotes] = useState<
    EditableSealedInsuranceQuote[]
  >(buildSealedInsQuotes);
  const [sealedClientBidders, setSealedClientBidders] = useState<
    EditableSealedClientBidder[]
  >(() => buildSealedClientRows(cliCount, bidding?.clientBidders));

  useEffect(() => {
    setSealedInsQuotes(buildSealedInsQuotes());
    setSealedClientBidders(
      buildSealedClientRows(
        bidding?.clientBidderCount || 3,
        bidding?.clientBidders
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bidding?.insuranceBidders,
    bidding?.clientBidders,
    bidding?.clientBidderCount,
    request.id,
  ]);

  // Route A: Bid Analysis state
  const combinedSealedBids = useMemo(() => {
    const ins = (bidding?.insuranceBidders || []).map((b) => ({
      side: 'Insurance' as const,
      id: b.id,
      name: b.bidderName,
      envelopeRef: b.sealedEnvelopeRef || '',
      parts: b.partsCostETB,
      labor: b.laborCostETB,
      total: typeof b.totalAmountETB === 'number' ? b.totalAmountETB : 0,
      days: b.completionDays,
    }));
    const cli = (bidding?.clientBidders || []).map((b) => ({
      side: 'Client' as const,
      id: b.id,
      name: b.bidderName,
      envelopeRef: b.sealedEnvelopeRef || '',
      parts: b.partsCostETB,
      labor: b.laborCostETB,
      total: typeof b.totalAmountETB === 'number' ? b.totalAmountETB : 0,
      days: b.completionDays,
    }));
    return [...ins, ...cli].sort((a, b) => {
      if (a.total <= 0 && b.total <= 0) return 0;
      if (a.total <= 0) return 1;
      if (b.total <= 0) return -1;
      return a.total - b.total;
    });
  }, [bidding?.insuranceBidders, bidding?.clientBidders]);

  const lowestValidBid = useMemo(
    () => combinedSealedBids.find((b) => b.total > 0),
    [combinedSealedBids]
  );

  const [selectedWinnerId, setSelectedWinnerId] = useState(
    bidding?.bidAnalysis?.selectedWinnerId || lowestValidBid?.id || ''
  );
  const [analysisAmountETB, setAnalysisAmountETB] = useState(
    bidding?.bidAnalysis?.recommendedAmountETB !== undefined
      ? String(bidding.bidAnalysis.recommendedAmountETB)
      : lowestValidBid
      ? String(lowestValidBid.total)
      : ''
  );
  const [analysisSummary, setAnalysisSummary] = useState(
    bidding?.bidAnalysis?.evaluationSummary || ''
  );

  useEffect(() => {
    if (bidding?.bidAnalysis) {
      setSelectedWinnerId(bidding.bidAnalysis.selectedWinnerId);
      setAnalysisAmountETB(String(bidding.bidAnalysis.recommendedAmountETB));
      setAnalysisSummary(bidding.bidAnalysis.evaluationSummary);
    } else if (lowestValidBid) {
      setSelectedWinnerId((prev) => prev || lowestValidBid.id);
      setAnalysisAmountETB((prev) => prev || String(lowestValidBid.total));
    }
  }, [bidding?.bidAnalysis, lowestValidBid]);

  // Route B: Insurance Assessment Evaluation state
  const evalRec = request.thirdPartyInsuranceEvaluation;
  const [evalParts, setEvalParts] = useState(
    evalRec?.partsCostETB !== undefined ? String(evalRec.partsCostETB) : ''
  );
  const [evalLabor, setEvalLabor] = useState(
    evalRec?.laborCostETB !== undefined ? String(evalRec.laborCostETB) : ''
  );
  const [evalTotal, setEvalTotal] = useState(
    evalRec?.evaluatedAmountETB !== undefined
      ? String(evalRec.evaluatedAmountETB)
      : ''
  );
  const [evalFindings, setEvalFindings] = useState(evalRec?.findings || '');
  const [evalRecommendation, setEvalRecommendation] = useState(
    evalRec?.recommendation || ''
  );
  const [evalReviewNote, setEvalReviewNote] = useState('');
  const [evalReturnOpen, setEvalReturnOpen] = useState(false);

  useEffect(() => {
    setEvalParts(
      evalRec?.partsCostETB !== undefined ? String(evalRec.partsCostETB) : ''
    );
    setEvalLabor(
      evalRec?.laborCostETB !== undefined ? String(evalRec.laborCostETB) : ''
    );
    setEvalTotal(
      evalRec?.evaluatedAmountETB !== undefined
        ? String(evalRec.evaluatedAmountETB)
        : ''
    );
    setEvalFindings(evalRec?.findings || '');
    setEvalRecommendation(evalRec?.recommendation || '');
  }, [evalRec, request.id]);

  // Direct Payment state (Both Routes)
  const payment = request.thirdPartyPayment;
  const defaultSettlementAmount = isInsuranceRoute
    ? evalRec?.status === 'Approved'
      ? evalRec.evaluatedAmountETB
      : undefined
    : bidding?.bidAnalysis?.status === 'Completed'
    ? bidding.bidAnalysis.recommendedAmountETB
    : undefined;

  const [payeeName, setPayeeName] = useState(
    payment?.payeeName ||
      request.ownerOrClaimantName ||
      bidding?.bidAnalysis?.selectedWinnerName ||
      ''
  );
  const [payeeType, setPayeeType] = useState<
    'Third Party Owner' | 'Garage / Workshop' | 'Other'
  >(payment?.payeeType || 'Third Party Owner');
  const [payAmountETB, setPayAmountETB] = useState(
    payment?.amountETB
      ? String(payment.amountETB)
      : defaultSettlementAmount
      ? String(defaultSettlementAmount)
      : ''
  );
  const [payMethod, setPayMethod] = useState(
    payment?.paymentMethod || 'Bank Transfer / Cheque'
  );
  const [payRef, setPayRef] = useState(payment?.paymentRef || '');
  const [payDate, setPayDate] = useState(
    payment?.paymentDate || new Date().toISOString().slice(0, 10)
  );
  const [payNotes, setPayNotes] = useState(payment?.notes || '');

  useEffect(() => {
    if (payment?.payeeName) setPayeeName(payment.payeeName);
    else if (request.ownerOrClaimantName) setPayeeName(request.ownerOrClaimantName);
    if (payment?.payeeType) setPayeeType(payment.payeeType);
    if (payment?.amountETB) setPayAmountETB(String(payment.amountETB));
    else if (defaultSettlementAmount)
      setPayAmountETB(String(defaultSettlementAmount));
  }, [payment, defaultSettlementAmount, request.ownerOrClaimantName]);

  if (request.status !== 'Approved') {
    return (
      <div className="mt-2 rounded border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
        Third-Party Vehicle ({requester} Requester) · Awaiting Claim Manager approval before routing to Branch Survey Supervisor. No Work Order will be issued on this route.
      </div>
    );
  }

  const prelimStatus = request.preliminaryReportStatus || 'Not Started';
  const canEditPrelim = hasRole(
    'Surveyor',
    'Surveyor Supervisor',
    'Surveyor Head',
    'Branch Supervisor'
  ) || isExecutive;
  const canApprovePrelim =
    hasRole('Surveyor Supervisor', 'Branch Supervisor', 'Surveyor Head') ||
    isExecutive;
  const prelimSoD =
    request.preliminaryReport?.preparedById === user.id && !isExecutive;

  const canAdjusterSetQuota = hasRole('Claim Adjuster') || isExecutive;
  const canManagerApproveQuota = hasRole('Claim Manager') || isExecutive;
  const quotaSoD =
    bidding?.quotaSetByUserId === user.id && !isExecutive;

  const canEditInsBidders =
    hasRole('Claim Adjuster', 'Claim Manager') || isExecutive;
  const canApproveInsBidders = hasRole('Claim Manager') || isExecutive;

  const canRecordSealed =
    !isAuditor &&
    (canAcceptSealedBids || hasRole('Secretary') || isExecutive);
  const canAnalyzeBids =
    hasRole('Claim Adjuster', 'Claim Manager') || isExecutive;

  const canSubmitEval =
    hasRole('Surveyor', 'Surveyor Supervisor', 'Surveyor Head') || isExecutive;
  const canApproveEval =
    hasRole('Surveyor Supervisor', 'Surveyor Head') || isExecutive;
  const evalSoD = evalRec?.checkedByUserId === user.id && !isExecutive;

  const canPay =
    hasRole('Claim Adjuster', 'Claim Manager', 'Recovery Collector') ||
    isExecutive;

  const readyForDirectPayment = isInsuranceRoute
    ? evalRec?.status === 'Approved'
    : bidding?.bidAnalysis?.status === 'Completed';

  const all5QuotesValid =
    Boolean(bidding) &&
    bidding!.insuranceBidders.length === insCount &&
    bidding!.clientBidders.length === cliCount &&
    combinedSealedBids.length === insCount + cliCount &&
    combinedSealedBids.every((b) => b.total > 0);

  return (
    <div className="mt-2 rounded-md border border-sky-200 bg-white p-3 space-y-3 text-xs">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-sky-700 shrink-0" />
          <span className="font-semibold text-slate-900">
            Third-Party Vehicle Settlement Track · Beneficiary: {requester}
          </span>
          <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
            {isOwnerRoute
              ? 'Prelim -> 5-Bid Split (2/3 or 3/2) -> Sealed Client/Ins Bids -> Bid Analysis -> Direct Payment'
              : 'Assessment Evaluation -> Surveyor Check -> Supervisor Approve -> Direct Payment'}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 whitespace-nowrap shrink-0">
          <Lock className="h-3 w-3" />
          Direct Payment Only · Isolated from Recovery Center
        </span>
      </div>

      {/* Step 1: Branch Survey Supervisor & Surveyor Assignment */}
      <div className="rounded border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-900">
              1. Branch Survey Supervisor · Assign Surveyor
            </p>
            <p className="text-[11px] text-slate-600">
              {request.assignedSurveyorName
                ? `Assigned Surveyor: ${request.assignedSurveyorName}${
                    request.assignedSupervisorName
                      ? ` (Branch Survey Supervisor: ${request.assignedSupervisorName})`
                      : ''
                  }`
                : request.assignedSupervisorName
                ? `Auto-routed to Branch Survey Supervisor: ${request.assignedSupervisorName} — awaiting Branch Surveyor assignment.`
                : 'Auto-routed to the respective Branch Survey Supervisor to assign a Surveyor under their branch.'}
            </p>
          </div>
          {(canAssignSurveyors ||
            hasRole('Surveyor Supervisor', 'Surveyor Head')) &&
            (!request.assignedSupervisorId ||
              request.assignedSupervisorId === user.id ||
              hasRole('Surveyor Head') ||
              isExecutive) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              <select
                value={selectedSurveyorId}
                onChange={(e) => setSelectedSurveyorId(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
              >
                <option value="">-- Select Surveyor --</option>
                {branchSurveyors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.roles.join(', ')})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={
                  !selectedSurveyorId ||
                  selectedSurveyorId === request.assignedSurveyorId
                }
                onClick={() =>
                  onRunAction(
                    'assign_surveyor',
                    {
                      requestId: request.id,
                      surveyorUserId: selectedSurveyorId,
                    },
                    `Surveyor assigned for ${request.id}.`
                  )
                }
                className="rounded border border-emerald-800 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {request.assignedSurveyorId ? 'Reassign Surveyor' : 'Assign Surveyor'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ROUTE A: REQUESTER = OWNER */}
      {isOwnerRoute && (
        <>
          {/* Step 2: Preliminary Report (Surveyor Prepares -> Branch Survey Supervisor Approves) */}
          <div className="rounded border border-slate-200 bg-white p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-slate-700 shrink-0" />
                <p className="font-semibold text-slate-900">
                  2. Surveyor Preliminary Report &amp; Branch Survey Supervisor Approval
                </p>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                  prelimStatus === 'Approved'
                    ? 'bg-emerald-100 text-emerald-900'
                    : prelimStatus === 'Submitted'
                    ? 'bg-sky-100 text-sky-900'
                    : prelimStatus === 'Rejected'
                    ? 'bg-rose-100 text-rose-900'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {prelimStatus}
              </span>
            </div>

            {request.preliminaryReport && (
              <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-700 space-y-1">
                <p>
                  <strong className="text-slate-900">Findings:</strong>{' '}
                  {request.preliminaryReport.findings}
                </p>
                <p className="tabular-nums">
                  Inspection Date: {request.preliminaryReport.inspectionDate}
                  {request.preliminaryReport.inspectionLocation
                    ? ` · Location: ${request.preliminaryReport.inspectionLocation}`
                    : ''}
                  {request.preliminaryReport.preliminaryEstimateETB !== undefined
                    ? ` · Est: ${formatEtb(request.preliminaryReport.preliminaryEstimateETB)}`
                    : ''}
                  {request.preliminaryReport.preparedByName
                    ? ` · Prepared by: ${request.preliminaryReport.preparedByName}`
                    : ''}
                  {request.preliminaryReport.approvedByName
                    ? ` · Approved by: ${request.preliminaryReport.approvedByName}`
                    : ''}
                </p>
                {request.preliminaryReport.rejectionReason && (
                  <p className="text-rose-700">
                    Rejected reason: {request.preliminaryReport.rejectionReason}
                  </p>
                )}
              </div>
            )}

            {(prelimStatus === 'Not Started' || prelimStatus === 'Rejected') &&
              canEditPrelim && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600">
                        Inspection Date
                      </label>
                      <input
                        type="date"
                        value={prelimDate}
                        onChange={(e) => setPrelimDate(e.target.value)}
                        className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600">
                        Inspection Location
                      </label>
                      <input
                        type="text"
                        value={prelimLocation}
                        onChange={(e) => setPrelimLocation(e.target.value)}
                        placeholder="Garage / Yard / Site"
                        className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-slate-600">
                        Preliminary Estimate (ETB, optional)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={prelimEstimate}
                        onChange={(e) => setPrelimEstimate(e.target.value)}
                        placeholder="0.00"
                        className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px] tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={600}
                      value={prelimFindings}
                      onChange={(e) => setPrelimFindings(e.target.value)}
                      placeholder="Surveyor preliminary inspection findings and damaged parts..."
                      className="min-w-[220px] flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={
                        !prelimFindings.trim() ||
                        (!request.assignedSurveyorId &&
                          !hasRole('Surveyor Supervisor', 'Surveyor Head') &&
                          !isExecutive)
                      }
                      onClick={() =>
                        onRunAction(
                          'update_assessment_request_prelim',
                          {
                            requestId: request.id,
                            status: 'Submitted',
                            inspectionDate: prelimDate,
                            inspectionLocation: prelimLocation.trim(),
                            preliminaryEstimateETB:
                              prelimEstimate.trim() !== ''
                                ? Number(prelimEstimate)
                                : undefined,
                            findings: prelimFindings.trim(),
                            note: prelimFindings.trim(),
                          },
                          `Preliminary Report submitted for ${request.id}.`
                        )
                      }
                      className="rounded bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Submit Preliminary Report
                    </button>
                  </div>
                </div>
              )}

            {prelimStatus === 'Submitted' && canApprovePrelim && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={400}
                  value={prelimReviewNote}
                  onChange={(e) => setPrelimReviewNote(e.target.value)}
                  placeholder="Supervisor approval note (or rejection reason)..."
                  className="min-w-[200px] flex-1 rounded border border-slate-300 px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  disabled={prelimSoD}
                  title={
                    prelimSoD
                      ? 'Separation of duties: preparer cannot approve their own report'
                      : undefined
                  }
                  onClick={() =>
                    onRunAction(
                      'update_assessment_request_prelim',
                      {
                        requestId: request.id,
                        status: 'Approved',
                        note: prelimReviewNote.trim(),
                      },
                      `Preliminary Report approved for ${request.id}.`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Approve Prelim Report
                </button>
                <button
                  type="button"
                  onClick={() => setPrelimRejectOpen((v) => !v)}
                  className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                >
                  Reject
                </button>
                {prelimRejectOpen && (
                  <button
                    type="button"
                    disabled={!prelimReviewNote.trim()}
                    onClick={async () => {
                      const ok = await onRunAction(
                        'update_assessment_request_prelim',
                        {
                          requestId: request.id,
                          status: 'Rejected',
                          note: prelimReviewNote.trim(),
                        },
                        `Preliminary Report rejected for ${request.id}.`
                      );
                      if (ok) setPrelimRejectOpen(false);
                    }}
                    className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Confirm Reject
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Step 3 & 4: 5-Bidder Split (2/3 or 3/2) & Insurance-Side Bidders */}
          {(prelimStatus === 'Approved' || isExecutive) && (
            <div className="rounded border border-slate-200 bg-white p-2.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-slate-700 shrink-0" />
                  <p className="font-semibold text-slate-900">
                    3. Bidder Split Selection (2 / 3 or 3 / 2) &amp; Insurance-Side Bidders
                  </p>
                </div>
                {bidding?.quotaStatus && (
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      bidding.quotaStatus === 'Approved'
                        ? 'bg-emerald-100 text-emerald-900'
                        : bidding.quotaStatus === 'Pending Manager Approval'
                        ? 'bg-amber-100 text-amber-900'
                        : bidding.quotaStatus === 'Returned'
                        ? 'bg-rose-100 text-rose-900'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Split: {bidding.quotaStatus}
                    {bidding.insuranceBidderCount
                      ? ` (${bidding.insuranceBidderCount} Ins / ${bidding.clientBidderCount} Client)`
                      : ''}
                  </span>
                )}
              </div>

              {/* Split Ratio Picker */}
              <div className="rounded border border-slate-200 bg-slate-50 p-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-700">
                      5-Bidder Split Ratio:
                    </span>
                    <button
                      type="button"
                      disabled={
                        !canAdjusterSetQuota || bidding?.quotaStatus === 'Approved'
                      }
                      onClick={() => setSplitRatio('2_3')}
                      className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                        splitRatio === '2_3'
                          ? 'border-emerald-800 bg-emerald-50 text-emerald-900 font-semibold'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      2 Insurance / 3 Client
                    </button>
                    <button
                      type="button"
                      disabled={
                        !canAdjusterSetQuota || bidding?.quotaStatus === 'Approved'
                      }
                      onClick={() => setSplitRatio('3_2')}
                      className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                        splitRatio === '3_2'
                          ? 'border-emerald-800 bg-emerald-50 text-emerald-900 font-semibold'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      3 Insurance / 2 Client
                    </button>
                  </div>

                  {canAdjusterSetQuota && bidding?.quotaStatus !== 'Approved' && (
                    <button
                      type="button"
                      onClick={() =>
                        onRunAction(
                          'tp_set_bidder_quota',
                          {
                            requestId: request.id,
                            splitRatio,
                          },
                          `Bidder split (${splitRatio === '2_3' ? '2 Insurance / 3 Client' : '3 Insurance / 2 Client'}) submitted for Claim Manager approval.`
                        )
                      }
                      className="rounded bg-[var(--mcms-btn-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                    >
                      Set Split &amp; Send to Manager
                    </button>
                  )}
                </div>

                {bidding?.quotaRejectionNote && (
                  <p className="text-[11px] text-rose-700">
                    Returned reason: {bidding.quotaRejectionNote}
                  </p>
                )}

                {bidding?.quotaStatus === 'Pending Manager Approval' &&
                  canManagerApproveQuota && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
                      <button
                        type="button"
                        disabled={quotaSoD}
                        title={
                          quotaSoD
                            ? 'Separation of duties: Claim Adjuster who set the split cannot approve it'
                            : undefined
                        }
                        onClick={() =>
                          onRunAction(
                            'tp_approve_bidder_quota',
                            { requestId: request.id, decision: 'Approved' },
                            'Third-Party bidder split approved by Claim Manager.'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Approve Split
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuotaReturnOpen((v) => !v)}
                        className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Return Split
                      </button>
                      {quotaReturnOpen && (
                        <>
                          <input
                            type="text"
                            maxLength={400}
                            value={quotaReturnNote}
                            onChange={(e) => setQuotaReturnNote(e.target.value)}
                            placeholder="Reason for returning split..."
                            className="min-w-[180px] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            disabled={!quotaReturnNote.trim()}
                            onClick={async () => {
                              const ok = await onRunAction(
                                'tp_approve_bidder_quota',
                                {
                                  requestId: request.id,
                                  decision: 'Returned',
                                  note: quotaReturnNote.trim(),
                                },
                                'Bidder split returned to Claim Adjuster.'
                              );
                              if (ok) {
                                setQuotaReturnOpen(false);
                                setQuotaReturnNote('');
                              }
                            }}
                            className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            Confirm Return
                          </button>
                        </>
                      )}
                    </div>
                  )}
              </div>

              {/* Insurance-Side Bidders List (Adjuster Prepares, Manager/Director Updates & Approves) */}
              {bidding?.splitRatio && (
                <div className="space-y-2 border-t border-slate-200 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-900">
                      Insurance-Side Bidders ({insCount} required) · Status:{' '}
                      <span className="text-emerald-900">
                        {bidding.insuranceBiddersStatus}
                      </span>
                    </p>
                    {bidding.insuranceBiddersApprovedByName && (
                      <span className="text-[10px] text-slate-600">
                        Approved by {bidding.insuranceBiddersApprovedByName} (
                        {bidding.insuranceBiddersApprovedByRole || 'Manager'})
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {insBidders.map((row, idx) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-1 gap-1.5 sm:grid-cols-4 items-center"
                      >
                        <select
                          disabled={
                            !canEditInsBidders ||
                            bidding.bidAnalysis?.status === 'Completed'
                          }
                          value={row.garageId}
                          onChange={(e) => {
                            const gid = e.target.value;
                            const found = activeGarages.find(
                              (g) => g.garageId === gid
                            );
                            const next = [...insBidders];
                            next[idx] = {
                              ...row,
                              garageId: gid,
                              bidderName: found
                                ? found.garageName || found.fullName
                                : row.bidderName,
                              phone: found?.phone || row.phone,
                              location: found?.garageLocation || row.location,
                            };
                            setInsBidders(next);
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                        >
                          <option value="">
                            -- Pick Registered Garage (optional) --
                          </option>
                          {activeGarages.map((g) => (
                            <option key={g.id} value={g.garageId}>
                              {g.garageName || g.fullName}
                              {g.garageLocation ? ` · ${g.garageLocation}` : ''}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          disabled={
                            !canEditInsBidders ||
                            bidding.bidAnalysis?.status === 'Completed'
                          }
                          value={row.bidderName}
                          onChange={(e) => {
                            const next = [...insBidders];
                            next[idx] = { ...row, bidderName: e.target.value };
                            setInsBidders(next);
                          }}
                          placeholder={`Insurance Bidder #${idx + 1} Name *`}
                          className="rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                        />
                        <input
                          type="text"
                          disabled={
                            !canEditInsBidders ||
                            bidding.bidAnalysis?.status === 'Completed'
                          }
                          value={row.phone}
                          onChange={(e) => {
                            const next = [...insBidders];
                            next[idx] = { ...row, phone: e.target.value };
                            setInsBidders(next);
                          }}
                          placeholder="Phone (optional)"
                          className="rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                        />
                        <input
                          type="text"
                          disabled={
                            !canEditInsBidders ||
                            bidding.bidAnalysis?.status === 'Completed'
                          }
                          value={row.location}
                          onChange={(e) => {
                            const next = [...insBidders];
                            next[idx] = { ...row, location: e.target.value };
                            setInsBidders(next);
                          }}
                          placeholder="Location / Notes"
                          className="rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>

                  {canEditInsBidders &&
                    bidding.bidAnalysis?.status !== 'Completed' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          maxLength={400}
                          value={insBidderNote}
                          onChange={(e) => setInsBidderNote(e.target.value)}
                          placeholder="Adjuster / Manager remarks or return reason..."
                          className="min-w-[180px] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                        />
                        {hasRole('Claim Adjuster') && (
                          <button
                            type="button"
                            disabled={insBidders.some((b) => !b.bidderName.trim())}
                            onClick={() =>
                              onRunAction(
                                'tp_prepare_insurance_bidders',
                                {
                                  requestId: request.id,
                                  bidders: insBidders,
                                  note: insBidderNote.trim(),
                                },
                                `Prepared ${insBidders.length} Insurance-side bidder(s) for approval.`
                              )
                            }
                            className="rounded bg-[var(--mcms-btn-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            Save Insurance Bidders
                          </button>
                        )}
                        {canApproveInsBidders &&
                          bidding.quotaStatus === 'Approved' && (
                            <>
                              <button
                                type="button"
                                disabled={insBidders.some(
                                  (b) => !b.bidderName.trim()
                                )}
                                onClick={() =>
                                  onRunAction(
                                    'tp_approve_insurance_bidders',
                                    {
                                      requestId: request.id,
                                      decision: 'Approved',
                                      bidders: insBidders,
                                      note: insBidderNote.trim(),
                                    },
                                    'Insurance-side bidders updated and approved.'
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Update &amp; Approve Bidders
                              </button>
                              <button
                                type="button"
                                onClick={() => setInsReturnOpen((v) => !v)}
                                className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                              >
                                Return
                              </button>
                              {insReturnOpen && (
                                <button
                                  type="button"
                                  disabled={!insBidderNote.trim()}
                                  onClick={async () => {
                                    const ok = await onRunAction(
                                      'tp_approve_insurance_bidders',
                                      {
                                        requestId: request.id,
                                        decision: 'Returned',
                                        note: insBidderNote.trim(),
                                      },
                                      'Insurance-side bidders returned.'
                                    );
                                    if (ok) setInsReturnOpen(false);
                                  }}
                                  className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                                >
                                  Confirm Return
                                </button>
                              )}
                            </>
                          )}
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {/* Step 5: Sealed Bidder Documents (Secretary Writes Client-Side Bidders & Quotes) */}
          {bidding?.quotaStatus === 'Approved' &&
            bidding?.insuranceBiddersStatus === 'Approved' && (
              <div className="rounded border border-slate-200 bg-white p-2.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      4. Sealed Bidder Documents — Secretary Records Client Bidders &amp; Sealed Quotes
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Bidder documents arrive sealed. Secretary records the {cliCount} Client-side bidders and the sealed quote amounts for all {insCount + cliCount} bidders.
                    </p>
                  </div>
                  {bidding.sealedClientRecordedByName && (
                    <span className="text-[10px] text-slate-600">
                      Last recorded by {bidding.sealedClientRecordedByName} (
                      {bidding.sealedClientRecordedAt})
                    </span>
                  )}
                </div>

                {/* Insurance-side sealed quotes */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-800">
                    Insurance-Side Sealed Quotes ({sealedInsQuotes.length})
                  </p>
                  {sealedInsQuotes.map((q, idx) => (
                    <div
                      key={q.id}
                      className="grid grid-cols-1 gap-1.5 sm:grid-cols-6 items-center"
                    >
                      <div className="sm:col-span-2 text-[11px] font-semibold text-slate-900 truncate">
                        {idx + 1}. {q.bidderName}
                      </div>
                      <input
                        type="text"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={q.sealedEnvelopeRef}
                        onChange={(e) => {
                          const next = [...sealedInsQuotes];
                          next[idx] = { ...q, sealedEnvelopeRef: e.target.value };
                          setSealedInsQuotes(next);
                        }}
                        placeholder="Envelope Ref"
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={q.partsCostETB}
                        onChange={(e) => {
                          const next = [...sealedInsQuotes];
                          const p = Number(e.target.value || 0);
                          const l = Number(q.laborCostETB || 0);
                          next[idx] = {
                            ...q,
                            partsCostETB: e.target.value,
                            totalAmountETB:
                              e.target.value || q.laborCostETB
                                ? String(p + l)
                                : q.totalAmountETB,
                          };
                          setSealedInsQuotes(next);
                        }}
                        placeholder="Parts ETB"
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] tabular-nums"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={q.laborCostETB}
                        onChange={(e) => {
                          const next = [...sealedInsQuotes];
                          const p = Number(q.partsCostETB || 0);
                          const l = Number(e.target.value || 0);
                          next[idx] = {
                            ...q,
                            laborCostETB: e.target.value,
                            totalAmountETB:
                              q.partsCostETB || e.target.value
                                ? String(p + l)
                                : q.totalAmountETB,
                          };
                          setSealedInsQuotes(next);
                        }}
                        placeholder="Labor ETB"
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] tabular-nums"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={q.totalAmountETB}
                        onChange={(e) => {
                          const next = [...sealedInsQuotes];
                          next[idx] = { ...q, totalAmountETB: e.target.value };
                          setSealedInsQuotes(next);
                        }}
                        placeholder="Total ETB *"
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold tabular-nums"
                      />
                    </div>
                  ))}
                </div>

                {/* Client-side bidders written by Secretary */}
                <div className="space-y-1.5 border-t border-slate-200 pt-2">
                  <p className="text-[11px] font-semibold text-slate-800">
                    Client-Side Bidders Written by Secretary ({cliCount})
                  </p>
                  {sealedClientBidders.map((c, idx) => (
                    <div
                      key={c.id}
                      className="grid grid-cols-1 gap-1.5 sm:grid-cols-6 items-center"
                    >
                      <input
                        type="text"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={c.bidderName}
                        onChange={(e) => {
                          const next = [...sealedClientBidders];
                          next[idx] = { ...c, bidderName: e.target.value };
                          setSealedClientBidders(next);
                        }}
                        placeholder={`Client Bidder #${idx + 1} Name *`}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      />
                      <input
                        type="text"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={c.contactPhone}
                        onChange={(e) => {
                          const next = [...sealedClientBidders];
                          next[idx] = { ...c, contactPhone: e.target.value };
                          setSealedClientBidders(next);
                        }}
                        placeholder="Phone"
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      />
                      <input
                        type="text"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={c.sealedEnvelopeRef}
                        onChange={(e) => {
                          const next = [...sealedClientBidders];
                          next[idx] = { ...c, sealedEnvelopeRef: e.target.value };
                          setSealedClientBidders(next);
                        }}
                        placeholder="Envelope Ref"
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={c.partsCostETB}
                        onChange={(e) => {
                          const next = [...sealedClientBidders];
                          const p = Number(e.target.value || 0);
                          const l = Number(c.laborCostETB || 0);
                          next[idx] = {
                            ...c,
                            partsCostETB: e.target.value,
                            totalAmountETB:
                              e.target.value || c.laborCostETB
                                ? String(p + l)
                                : c.totalAmountETB,
                          };
                          setSealedClientBidders(next);
                        }}
                        placeholder="Parts ETB"
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] tabular-nums"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={c.laborCostETB}
                        onChange={(e) => {
                          const next = [...sealedClientBidders];
                          const p = Number(c.partsCostETB || 0);
                          const l = Number(e.target.value || 0);
                          next[idx] = {
                            ...c,
                            laborCostETB: e.target.value,
                            totalAmountETB:
                              c.partsCostETB || e.target.value
                                ? String(p + l)
                                : c.totalAmountETB,
                          };
                          setSealedClientBidders(next);
                        }}
                        placeholder="Labor ETB"
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] tabular-nums"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!canRecordSealed || bidding.bidAnalysis?.status === 'Completed'}
                        value={c.totalAmountETB}
                        onChange={(e) => {
                          const next = [...sealedClientBidders];
                          next[idx] = { ...c, totalAmountETB: e.target.value };
                          setSealedClientBidders(next);
                        }}
                        placeholder="Total ETB *"
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold tabular-nums"
                      />
                    </div>
                  ))}
                </div>

                {canRecordSealed &&
                  bidding.bidAnalysis?.status !== 'Completed' && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={sealedClientBidders.some(
                          (c) => !c.bidderName.trim()
                        )}
                        onClick={() =>
                          onRunAction(
                            'tp_record_sealed_bidders',
                            {
                              requestId: request.id,
                              insuranceQuotes: sealedInsQuotes,
                              clientBidders: sealedClientBidders,
                            },
                            `Sealed third-party bidder records saved for ${request.id}.`
                          )
                        }
                        className="rounded bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        Save Sealed Bidders &amp; Quotes
                      </button>
                    </div>
                  )}
              </div>
            )}

          {/* Step 6: Bid Analysis (No Work Order) */}
          {bidding?.quotaStatus === 'Approved' &&
            bidding?.insuranceBiddersStatus === 'Approved' &&
            all5QuotesValid && (
              <div className="rounded border border-slate-200 bg-white p-2.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Gavel className="h-3.5 w-3.5 text-emerald-800 shrink-0" />
                    <p className="font-semibold text-slate-900">
                      5. Third-Party Bid Analysis (5 Sealed Bids · Direct Payment Only, No Work Order)
                    </p>
                  </div>
                  {bidding.bidAnalysis?.status === 'Completed' && (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                      Completed · Winner: {bidding.bidAnalysis.selectedWinnerName} (
                      {bidding.bidAnalysis.selectedWinnerSide})
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="px-2 py-1 font-medium">Rank</th>
                        <th className="px-2 py-1 font-medium">Side</th>
                        <th className="px-2 py-1 font-medium">Bidder / Garage</th>
                        <th className="px-2 py-1 font-medium">Envelope</th>
                        <th className="px-2 py-1 font-medium text-right">Parts</th>
                        <th className="px-2 py-1 font-medium text-right">Labor</th>
                        <th className="px-2 py-1 font-medium text-right">Total Quote</th>
                      </tr>
                    </thead>
                    <tbody>
                      {combinedSealedBids.map((row, idx) => {
                        const isLowest = lowestValidBid?.id === row.id;
                        const isWinner =
                          bidding.bidAnalysis?.selectedWinnerId === row.id;
                        return (
                          <tr
                            key={row.id}
                            className={`border-b border-slate-100 ${
                              isWinner || (idx === 0 && !bidding.bidAnalysis)
                                ? 'bg-emerald-50/70'
                                : ''
                            }`}
                          >
                            <td className="px-2 py-1 font-mono text-slate-600">
                              #{idx + 1}
                            </td>
                            <td className="px-2 py-1">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  row.side === 'Insurance'
                                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                                    : 'bg-sky-50 text-sky-900 border border-sky-200'
                                }`}
                              >
                                {row.side}
                              </span>
                            </td>
                            <td className="px-2 py-1 font-semibold text-slate-900">
                              {row.name}
                              {isLowest && (
                                <span className="ml-1.5 text-[10px] font-semibold text-emerald-800">
                                  (Lowest)
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1 font-mono text-slate-600">
                              {row.envelopeRef || '—'}
                            </td>
                            <td className="px-2 py-1 text-right tabular-nums">
                              {row.parts !== undefined ? row.parts.toLocaleString() : '—'}
                            </td>
                            <td className="px-2 py-1 text-right tabular-nums">
                              {row.labor !== undefined ? row.labor.toLocaleString() : '—'}
                            </td>
                            <td className="px-2 py-1 text-right font-semibold tabular-nums text-slate-900">
                              {formatEtb(row.total)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {bidding.bidAnalysis?.status === 'Completed' ? (
                  <div className="rounded border border-emerald-200 bg-emerald-50/60 px-2.5 py-2 text-[11px] text-emerald-950 space-y-0.5">
                    <p className="tabular-nums">
                      <strong>Recommended Settlement Amount:</strong>{' '}
                      {formatEtb(bidding.bidAnalysis.recommendedAmountETB)} · Selected:{' '}
                      {bidding.bidAnalysis.selectedWinnerName} ({bidding.bidAnalysis.selectedWinnerSide}-side)
                    </p>
                    <p>
                      <strong>Evaluation Summary:</strong>{' '}
                      {bidding.bidAnalysis.evaluationSummary} (Analyzed by{' '}
                      {bidding.bidAnalysis.analyzedByName})
                    </p>
                  </div>
                ) : (
                  canAnalyzeBids && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
                      <div>
                        <label className="block text-[10px] font-medium text-slate-600">
                          Selected Bidder
                        </label>
                        <select
                          value={selectedWinnerId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setSelectedWinnerId(id);
                            const match = combinedSealedBids.find(
                              (b) => b.id === id
                            );
                            if (match) setAnalysisAmountETB(String(match.total));
                          }}
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                        >
                          {combinedSealedBids.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.side}) · {formatEtb(b.total)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-600">
                          Recommended Settlement (ETB)
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          value={analysisAmountETB}
                          onChange={(e) => setAnalysisAmountETB(e.target.value)}
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-600">
                          Evaluation Summary *
                        </label>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={800}
                            value={analysisSummary}
                            onChange={(e) => setAnalysisSummary(e.target.value)}
                            placeholder="Lowest responsive sealed bid..."
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                          />
                          <button
                            type="button"
                            disabled={
                              !analysisSummary.trim() ||
                              Number(analysisAmountETB || 0) <= 0
                            }
                            onClick={() =>
                              onRunAction(
                                'tp_perform_bid_analysis',
                                {
                                  requestId: request.id,
                                  selectedWinnerId,
                                  recommendedAmountETB: Number(analysisAmountETB),
                                  evaluationSummary: analysisSummary.trim(),
                                },
                                `Bid analysis completed for ${request.id}. Ready for direct settlement payment (no Work Order).`
                              )
                            }
                            className="rounded bg-[var(--mcms-btn-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            Complete Analysis
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
        </>
      )}

      {/* ROUTE B: REQUESTER = INSURANCE */}
      {isInsuranceRoute && (
        <div className="rounded border border-slate-200 bg-white p-2.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ClipboardCheck className="h-3.5 w-3.5 text-sky-700 shrink-0" />
              <p className="font-semibold text-slate-900">
                2. Assessment Evaluation (Surveyor Check -&gt; Branch Survey Supervisor Approve)
              </p>
            </div>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                evalRec?.status === 'Approved'
                  ? 'bg-emerald-100 text-emerald-900'
                  : evalRec?.status === 'Submitted'
                  ? 'bg-sky-100 text-sky-900'
                  : evalRec?.status === 'Returned'
                  ? 'bg-rose-100 text-rose-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {evalRec?.status || 'Not Started'}
            </span>
          </div>

          {evalRec && (
            <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-700 space-y-1">
              <p className="tabular-nums">
                <strong>Evaluated Amount:</strong>{' '}
                {formatEtb(evalRec.evaluatedAmountETB)}
                {evalRec.partsCostETB !== undefined
                  ? ` (Parts: ${evalRec.partsCostETB.toLocaleString()}`
                  : ''}
                {evalRec.laborCostETB !== undefined
                  ? ` · Labor: ${evalRec.laborCostETB.toLocaleString()})`
                  : evalRec.partsCostETB !== undefined
                  ? ')'
                  : ''}
              </p>
              <p>
                <strong>Surveyor Verification Findings:</strong> {evalRec.findings}
              </p>
              {evalRec.recommendation && (
                <p>
                  <strong>Recommendation:</strong> {evalRec.recommendation}
                </p>
              )}
              <p className="text-[10px] text-slate-500">
                {evalRec.checkedByName
                  ? `Checked by ${evalRec.checkedByName} (${evalRec.checkedAt || ''})`
                  : ''}
                {evalRec.approvedByName
                  ? ` · Approved by ${evalRec.approvedByName} (${evalRec.approvedByRole || 'Surveyor Supervisor'})`
                  : ''}
              </p>
              {evalRec.returnedReason && (
                <p className="text-rose-700">
                  Returned reason: {evalRec.returnedReason}
                </p>
              )}
            </div>
          )}

          {(!evalRec ||
            evalRec.status === 'Not Started' ||
            evalRec.status === 'Returned') &&
            canSubmitEval && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600">
                      Parts Cost (ETB, optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={evalParts}
                      onChange={(e) => {
                        setEvalParts(e.target.value);
                        const p = Number(e.target.value || 0);
                        const l = Number(evalLabor || 0);
                        if (e.target.value || evalLabor) setEvalTotal(String(p + l));
                      }}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600">
                      Labor Cost (ETB, optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={evalLabor}
                      onChange={(e) => {
                        setEvalLabor(e.target.value);
                        const p = Number(evalParts || 0);
                        const l = Number(e.target.value || 0);
                        if (evalParts || e.target.value) setEvalTotal(String(p + l));
                      }}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600">
                      Evaluated Settlement Total (ETB) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={evalTotal}
                      onChange={(e) => setEvalTotal(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    maxLength={800}
                    value={evalFindings}
                    onChange={(e) => setEvalFindings(e.target.value)}
                    placeholder="Surveyor verification findings *"
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-[11px]"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={400}
                      value={evalRecommendation}
                      onChange={(e) => setEvalRecommendation(e.target.value)}
                      placeholder="Recommendation (optional)"
                      className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={
                        !evalFindings.trim() ||
                        Number(evalTotal || 0) <= 0 ||
                        (!request.assignedSurveyorId &&
                          !hasRole('Surveyor Supervisor', 'Surveyor Head') &&
                          !isExecutive)
                      }
                      onClick={() =>
                        onRunAction(
                          'tp_submit_insurance_evaluation',
                          {
                            requestId: request.id,
                            partsCostETB:
                              evalParts.trim() !== '' ? Number(evalParts) : undefined,
                            laborCostETB:
                              evalLabor.trim() !== '' ? Number(evalLabor) : undefined,
                            evaluatedAmountETB: Number(evalTotal),
                            findings: evalFindings.trim(),
                            recommendation: evalRecommendation.trim(),
                          },
                          `Assessment Evaluation submitted for ${request.id}.`
                        )
                      }
                      className="rounded bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Submit Evaluation
                    </button>
                  </div>
                </div>
              </div>
            )}

          {evalRec?.status === 'Submitted' && canApproveEval && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                maxLength={400}
                value={evalReviewNote}
                onChange={(e) => setEvalReviewNote(e.target.value)}
                placeholder="Supervisor approval note (or return reason)..."
                className="min-w-[200px] flex-1 rounded border border-slate-300 px-2 py-1 text-[11px]"
              />
              <button
                type="button"
                disabled={evalSoD}
                title={
                  evalSoD
                    ? 'Separation of duties: Surveyor who checked evaluation cannot approve it'
                    : undefined
                }
                onClick={() =>
                  onRunAction(
                    'tp_approve_insurance_evaluation',
                    {
                      requestId: request.id,
                      decision: 'Approved',
                      note: evalReviewNote.trim(),
                    },
                    `Assessment Evaluation approved for ${request.id}. Ready for direct payment.`
                  )
                }
                className="inline-flex items-center gap-1 rounded bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="h-3 w-3" />
                Approve Evaluation
              </button>
              <button
                type="button"
                onClick={() => setEvalReturnOpen((v) => !v)}
                className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
              >
                Return
              </button>
              {evalReturnOpen && (
                <button
                  type="button"
                  disabled={!evalReviewNote.trim()}
                  onClick={async () => {
                    const ok = await onRunAction(
                      'tp_approve_insurance_evaluation',
                      {
                        requestId: request.id,
                        decision: 'Returned',
                        note: evalReviewNote.trim(),
                      },
                      `Assessment Evaluation returned for ${request.id}.`
                    );
                    if (ok) setEvalReturnOpen(false);
                  }}
                  className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Confirm Return
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Direct Settlement Payment Card (Both Routes — NO Work Order) */}
      {(readyForDirectPayment || payment?.status === 'Paid') && (
        <div className="rounded border border-emerald-300 bg-emerald-50/60 p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Banknote className="h-4 w-4 text-emerald-800 shrink-0" />
              <p className="font-semibold text-emerald-950">
                {isOwnerRoute ? '6.' : '3.'} Direct Settlement Payment (No Work Order)
              </p>
            </div>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                payment?.status === 'Paid'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {payment?.status === 'Paid' ? 'Paid & Settled' : 'Pending Payment'}
            </span>
          </div>

          {payment?.status === 'Paid' ? (
            <div className="rounded border border-emerald-200 bg-white px-2.5 py-2 text-[11px] text-slate-800 space-y-0.5">
              <p className="tabular-nums">
                <strong>Paid Amount:</strong> {formatEtb(payment.amountETB)} ·{' '}
                <strong>Payee:</strong> {payment.payeeName} ({payment.payeeType})
              </p>
              <p className="font-mono text-[10px] text-slate-600">
                Method: {payment.paymentMethod} · Ref: {payment.paymentRef} · Date:{' '}
                {payment.paymentDate} · Recorded by: {payment.paidByName}
              </p>
              {payment.notes && (
                <p className="text-slate-600">Notes: {payment.notes}</p>
              )}
            </div>
          ) : (
            canPay && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-700">
                      Payee Name *
                    </label>
                    <input
                      type="text"
                      value={payeeName}
                      onChange={(e) => setPayeeName(e.target.value)}
                      placeholder="Third-party owner or workshop"
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-700">
                      Payee Type *
                    </label>
                    <select
                      value={payeeType}
                      onChange={(e) =>
                        setPayeeType(
                          e.target.value as
                            | 'Third Party Owner'
                            | 'Garage / Workshop'
                            | 'Other'
                        )
                      }
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="Third Party Owner">Third Party Owner</option>
                      <option value="Garage / Workshop">Garage / Workshop</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-700">
                      Settlement Amount (ETB) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={payAmountETB}
                      onChange={(e) => setPayAmountETB(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-4 items-end">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-700">
                      Payment Method
                    </label>
                    <input
                      type="text"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-700">
                      Cheque / Transfer Ref *
                    </label>
                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="e.g. CPO-2026-8841"
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-700">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={
                      !payeeName.trim() ||
                      !payRef.trim() ||
                      Number(payAmountETB || 0) <= 0
                    }
                    onClick={() =>
                      onRunAction(
                        'tp_record_direct_payment',
                        {
                          requestId: request.id,
                          payeeName: payeeName.trim(),
                          payeeType,
                          amountETB: Number(payAmountETB),
                          paymentMethod: payMethod.trim(),
                          paymentRef: payRef.trim(),
                          paymentDate: payDate,
                          notes: payNotes.trim(),
                        },
                        `Direct settlement payment recorded for ${request.id}.`
                      )
                    }
                    className="rounded bg-emerald-800 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Complete Direct Payment
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={400}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional disbursement notes..."
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                />
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
