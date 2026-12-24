import { useEffect, useMemo, useState } from 'react';
import { Award, Download, Eye, FileText, MessageSquare, Receipt } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  GarageBidRecord,
  PortalUserPublic,
  SiteBrandingSettings,
  SurveyListBidderQuoteItem,
  SurveyorBidPriceVerdict,
  SurveyorOption,
} from '../types/portal';
import {
  isSurveyorBidderId,
  sanitizeDecimalAmountInput,
  sanitizePositiveIntInput,
} from '../utils/bidderHelpers';
import { isDigitalBiddingClosed } from '../utils/roleHelpers';
import {
  buildSurveyListBiddersData,
  downloadSurveyListBiddersPdf,
  SurveyListBiddersModal,
} from './SurveyListBiddersModal';

interface SurveyListBiddersSectionProps {
  claim: ExtendedClaimRecord;
  garages: PortalUserPublic[];
  surveyors?: SurveyorOption[];
  branches: BranchInfo[];
  branding?: SiteBrandingSettings;
  currentUser?: PortalUserPublic;
  canSelectWinner: boolean;
  canReviewPriceBids?: boolean;
  canSubmitSurveyorBid?: boolean;
  onSelectWinner?: (bidId: string) => void;
  onSubmitSurveyorReview?: (payload: {
    bidReviews: Array<{
      bidId: string;
      verdict: SurveyorBidPriceVerdict;
      comment?: string;
    }>;
    recommendedBidId?: string;
    overallComment: string;
  }) => Promise<boolean | void> | void;
  onSubmitSurveyorBid?: (payload: {
    garageId: string;
    bidEntryMode?: 'gross' | 'parts_and_labor' | 'itemized';
    grossAmountETB?: number;
    totalAmountETB?: number;
    partsCostETB: number;
    laborCostETB: number;
    completionDays: number;
    sealedEnvelopeRef?: string;
    notes?: string;
    surveyListQuotes?: SurveyListBidderQuoteItem[];
    salvageItemsNote?: string;
    contributionItemsNote?: string;
  }) => Promise<boolean | void> | void;
  onReviewSurveyorBid?: (payload: {
    garageId: string;
    decision: 'Checked' | 'Approved' | 'Rejected';
    note?: string;
  }) => Promise<boolean | void> | void;
}

function getItemQuoteAmount(
  bid: GarageBidRecord | undefined,
  category: 'replace' | 'repair',
  index: number,
  itemName: string
): number | null {
  if (!bid?.surveyListQuotes || bid.surveyListQuotes.length === 0) return null;
  const exact = bid.surveyListQuotes.find(
    (q) => q.category === category && q.index === index
  );
  if (exact) return exact.amountETB;
  const normalized = itemName.trim().toLowerCase();
  const byName = bid.surveyListQuotes.find(
    (q) =>
      q.category === category && q.itemName.trim().toLowerCase() === normalized
  );
  return byName ? byName.amountETB : null;
}

export function SurveyListBiddersSection({
  claim,
  garages,
  surveyors = [],
  branches,
  branding,
  currentUser,
  canSelectWinner,
  canReviewPriceBids = false,
  canSubmitSurveyorBid = false,
  onSelectWinner,
  onSubmitSurveyorReview,
  onSubmitSurveyorBid,
  onReviewSurveyorBid,
}: SurveyListBiddersSectionProps) {
  const [modalViewMode, setModalViewMode] = useState<'form' | 'pdf' | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [survBidApprovalNotes, setSurvBidApprovalNotes] = useState<
    Record<string, string>
  >({});
  const [reviewingSurvBidId, setReviewingSurvBidId] = useState<string | null>(
    null
  );

  // Surveyor Price Review state
  const [showReviewPanel, setShowReviewPanel] = useState(false);
  const [reviewVerdicts, setReviewVerdicts] = useState<
    Record<string, SurveyorBidPriceVerdict | ''>
  >({});
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [recommendedBidId, setRecommendedBidId] = useState('');
  const [overallComment, setOverallComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  // Surveyor Bid Submission state
  const [showSurveyorBidPanel, setShowSurveyorBidPanel] = useState(false);
  const [surveyorBidEntryMode, setSurveyorBidEntryMode] = useState<
    'gross' | 'parts_and_labor'
  >('parts_and_labor');
  const [surveyorGrossCost, setSurveyorGrossCost] = useState('');
  const [surveyorPartsCost, setSurveyorPartsCost] = useState('');
  const [surveyorLaborCost, setSurveyorLaborCost] = useState('');
  const [surveyorCompletionDays, setSurveyorCompletionDays] = useState('10');
  const [surveyorEnvelopeRef, setSurveyorEnvelopeRef] = useState('');
  const [surveyorBidNotes, setSurveyorBidNotes] = useState('');
  const [surveyorItemQuotes, setSurveyorItemQuotes] = useState<
    Record<string, string>
  >({});
  const [surveyorEnglishNames, setSurveyorEnglishNames] = useState<
    Record<string, string>
  >({});
  const [surveyorSalvageItems, setSurveyorSalvageItems] = useState('');
  const [surveyorContributionItems, setSurveyorContributionItems] = useState('');
  const [savingSurveyorBid, setSavingSurveyorBid] = useState(false);

  const sheetData = useMemo(
    () => buildSurveyListBiddersData(claim, garages, branches, surveyors, branding),
    [claim, garages, branches, surveyors, branding]
  );

  const surveyItemsSig = useMemo(
    () =>
      `${sheetData.partsToReplace.join('\u0001')}\u0002${sheetData.partsToRepair.join('\u0001')}`,
    [sheetData.partsToReplace, sheetData.partsToRepair]
  );

  const surveyItems = useMemo(
    () => [
      ...sheetData.partsToReplace.map((itemName, idx) => ({
        key: `replace-${idx + 1}`,
        category: 'replace' as const,
        index: idx + 1,
        itemName,
      })),
      ...sheetData.partsToRepair.map((itemName, idx) => ({
        key: `repair-${idx + 1}`,
        category: 'repair' as const,
        index: idx + 1,
        itemName,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [surveyItemsSig]
  );

  const isRosterHiddenBeforeOpening = Boolean(
    claim.invitedBiddersHiddenBeforeOpening
  );

  const targetSurveyorBidderId = useMemo(() => {
    if (!currentUser) return 'bidder-surveyor';
    const ownId = `surveyor:${currentUser.id}`;
    if (claim.invitedGarageIds.includes(ownId)) return ownId;
    if (
      claim.invitedGarageIds.includes('bidder-surveyor') &&
      claim.assignedSurveyorId === currentUser.id
    ) {
      return 'bidder-surveyor';
    }
    return ownId;
  }, [claim.invitedGarageIds, claim.assignedSurveyorId, currentUser]);

  const isOwnSurveyorEntryInvited = useMemo(() => {
    if (!currentUser) return false;
    return claim.invitedGarageIds.includes(targetSurveyorBidderId);
  }, [claim.invitedGarageIds, targetSurveyorBidderId, currentUser]);

  const isDigitalSubmissionClosed =
    (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
    isDigitalBiddingClosed(claim);

  const effectiveCanSubmitSurveyorBid =
    canSubmitSurveyorBid &&
    !isDigitalSubmissionClosed &&
    (!isRosterHiddenBeforeOpening || isOwnSurveyorEntryInvited);

  const existingSurveyorBid = useMemo(
    () =>
      claim.bids.find(
        (b) =>
          b.garageId === targetSurveyorBidderId ||
          (currentUser && b.garageId === `surveyor:${currentUser.id}`)
      ),
    [claim.bids, targetSurveyorBidderId, currentUser]
  );

  const externalGarageBids = useMemo(
    () => claim.bids.filter((b) => !isSurveyorBidderId(b.garageId)),
    [claim.bids]
  );

  const bidsReviewSig = useMemo(
    () =>
      claim.bids
        .map(
          (b) =>
            `${b.id}:${b.surveyorPriceVerdict || ''}:${b.surveyorPriceComment || ''}`
        )
        .join('|'),
    [claim.bids]
  );

  useEffect(() => {
    const vMap: Record<string, SurveyorBidPriceVerdict | ''> = {};
    const cMap: Record<string, string> = {};
    for (const b of claim.bids) {
      vMap[b.id] = b.surveyorPriceVerdict || '';
      cMap[b.id] = b.surveyorPriceComment || '';
    }
    setReviewVerdicts(vMap);
    setReviewComments(cMap);
    setRecommendedBidId(claim.surveyorBidOpinion?.recommendedBidId || '');
    setOverallComment(claim.surveyorBidOpinion?.comment || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    claim.referenceNumber,
    bidsReviewSig,
    claim.surveyorBidOpinion?.recommendedBidId,
    claim.surveyorBidOpinion?.comment,
  ]);

  const existingSurveyorBidSig = existingSurveyorBid
    ? [
        existingSurveyorBid.id,
        existingSurveyorBid.bidEntryMode || '',
        existingSurveyorBid.partsCostETB,
        existingSurveyorBid.laborCostETB,
        existingSurveyorBid.totalAmountETB,
        existingSurveyorBid.completionDays,
        existingSurveyorBid.sealedEnvelopeRef || '',
        existingSurveyorBid.notes || '',
        existingSurveyorBid.salvageItemsNote || '',
        existingSurveyorBid.contributionItemsNote || '',
        existingSurveyorBid.submittedAt,
        (existingSurveyorBid.surveyListQuotes || [])
          .map(
            (q) =>
              `${q.category}:${q.index}:${q.itemName}:${q.englishName || ''}:${q.amountETB}`
          )
          .join(','),
      ].join('|')
    : '';

  useEffect(() => {
    if (existingSurveyorBid) {
      const mode: 'gross' | 'parts_and_labor' =
        existingSurveyorBid.bidEntryMode === 'gross' ? 'gross' : 'parts_and_labor';
      setSurveyorBidEntryMode(mode);
      setSurveyorGrossCost(
        mode === 'gross'
          ? String(existingSurveyorBid.totalAmountETB)
          : String(existingSurveyorBid.totalAmountETB || '')
      );
      setSurveyorPartsCost(String(existingSurveyorBid.partsCostETB));
      setSurveyorLaborCost(String(existingSurveyorBid.laborCostETB));
      setSurveyorCompletionDays(String(existingSurveyorBid.completionDays));
      setSurveyorEnvelopeRef(existingSurveyorBid.sealedEnvelopeRef || '');
      setSurveyorBidNotes(existingSurveyorBid.notes || '');
      setSurveyorSalvageItems(existingSurveyorBid.salvageItemsNote || '');
      setSurveyorContributionItems(existingSurveyorBid.contributionItemsNote || '');
      const qMap: Record<string, string> = {};
      const enMap: Record<string, string> = {};
      for (const item of surveyItems) {
        const val = getItemQuoteAmount(
          existingSurveyorBid,
          item.category,
          item.index,
          item.itemName
        );
        if (val !== null && val > 0) qMap[item.key] = String(val);
        const match = existingSurveyorBid.surveyListQuotes?.find(
          (q) =>
            (q.category === item.category && q.index === item.index) ||
            (q.category === item.category &&
              q.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase())
        );
        if (match?.englishName) enMap[item.key] = match.englishName;
      }
      setSurveyorItemQuotes(qMap);
      setSurveyorEnglishNames(enMap);
    } else {
      setSurveyorBidEntryMode('parts_and_labor');
      setSurveyorGrossCost('');
      setSurveyorPartsCost('');
      setSurveyorLaborCost('');
      setSurveyorCompletionDays('10');
      setSurveyorEnvelopeRef('');
      setSurveyorBidNotes('');
      setSurveyorSalvageItems('');
      setSurveyorContributionItems('');
      setSurveyorItemQuotes({});
      setSurveyorEnglishNames({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claim.referenceNumber, existingSurveyorBidSig, surveyItemsSig]);

  const submittedCount = sheetData.bidders.filter((b) => Boolean(b.bid)).length;

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadSurveyListBiddersPdf(sheetData);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      {/* Header & Export Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-display text-sm font-bold text-slate-900">
              Survey List &amp; Bidders Comparison
            </h4>
            <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
              {sheetData.bidReturnMethod}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {sheetData.bidInvitationStatus}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {sheetData.partsToReplace.length} Replace ·{' '}
            {sheetData.partsToRepair.length} Repair items
            {isRosterHiddenBeforeOpening
              ? ' · Invited bidders hidden until bid opening day'
              : ` · ${sheetData.bidders.length} Bidder(s) (${submittedCount} Bid${submittedCount === 1 ? '' : 's'} submitted)`}
          </p>
        </div>

        {!isRosterHiddenBeforeOpening && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModalViewMode('form')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5 text-[#0d1b2a]" />
              View Details Form
            </button>
            <button
              type="button"
              onClick={() => setModalViewMode('pdf')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mcms-btn-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
            >
              <Eye className="h-3.5 w-3.5" />
              View PDF
            </button>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
              {downloadingPdf ? 'Generating...' : 'Download PDF'}
            </button>
          </div>
        )}
      </div>

      {/* Invited Bidders & Bid Summary Table */}
      <div>
        <p className="mb-2 text-xs font-semibold text-slate-900">
          {isRosterHiddenBeforeOpening
            ? 'Invited Bidders Roster (Restricted Before Opening Day)'
            : `Invited Bidders Roster (${sheetData.bidders.length})`}
        </p>
        {isRosterHiddenBeforeOpening ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 space-y-1">
            <p className="font-semibold">
              Invited garages list is hidden before bid opening day.
            </p>
            <p className="text-[11px] text-amber-900">
              Only the Claim Adjuster, Claim Manager, and Non-Technical Manager (for non-drivable vehicles) may view the list of invited garages before opening.
              {canSubmitSurveyorBid && !isOwnSurveyorEntryInvited
                ? ' You are not currently invited as a bidder on this claim; Surveyors act as bidders only and have no write access to the bidder list.'
                : canSubmitSurveyorBid && isOwnSurveyorEntryInvited
                ? ' You may submit or update your own Surveyor bid below as a participating bidder (no access to other invited bidders).'
                : ''}
            </p>
          </div>
        ) : sheetData.bidders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs text-slate-600">
            No garages have been invited for this claim yet. Select garages in Bid Preparation &amp; Management to compare bidders here.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold text-center w-10">#</th>
                  <th className="px-3 py-2 font-semibold">Bidder (Garage / Surveyor)</th>
                  <th className="px-3 py-2 font-semibold">Channel &amp; Receipt</th>
                  <th className="px-3 py-2 text-right font-semibold">Parts (ETB)</th>
                  <th className="px-3 py-2 text-right font-semibold">Labor (ETB)</th>
                  <th className="px-3 py-2 text-right font-semibold">Total Bid (ETB)</th>
                  <th className="px-3 py-2 text-center font-semibold">Days</th>
                  <th className="px-3 py-2 font-semibold">Rank &amp; Status</th>
                  {canSelectWinner &&
                    (claim.bidInvitationStatus === 'Open for Bids' ||
                      (claim.bidInvitationStatus === 'Awarded' &&
                        claim.workOrder?.status === 'Pending Approval')) &&
                    onSelectWinner && (
                      <th className="px-3 py-2 text-right font-semibold">Decision</th>
                    )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sheetData.bidders.map((row, idx) => {
                  const bid = row.bid;
                  const isLowest =
                    Boolean(bid) &&
                    sheetData.lowestTotalETB !== undefined &&
                    bid!.totalAmountETB === sheetData.lowestTotalETB;
                  const isWinner = bid?.status === 'Selected Winner';

                  return (
                    <tr
                      key={row.garageId}
                      className={
                        isWinner
                          ? 'bg-emerald-50/70'
                          : isLowest
                          ? 'bg-slate-50/80'
                          : 'bg-white'
                      }
                    >
                      <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">
                          {row.garageName}
                        </p>
                        {row.isSurveyor ? (
                          <p className="text-[11px] text-slate-500">
                            Internal Surveyor Technical Estimate
                          </p>
                        ) : (
                          (row.location || row.vehicleTypeServiced) && (
                            <p className="text-[11px] text-slate-500">
                              {[row.location, row.vehicleTypeServiced]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        <span className="inline-flex rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium">
                          {row.channel === 'Sealed Box'
                            ? 'Sealed Box'
                            : 'Digital Form'}
                        </span>
                        {row.channel === 'Sealed Box' && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {row.sealedReceived
                              ? `Received ${row.sealedReceivedDate || ''}${
                                  row.sealedEnvelopeRef
                                    ? ` · ${row.sealedEnvelopeRef}`
                                    : ''
                                }`
                              : row.sealedEnvelopeRef
                              ? `Ref: ${row.sealedEnvelopeRef}`
                              : 'Pending sealed receipt'}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {bid ? (bid.isMasked ? 'Locked' : bid.partsCostETB.toLocaleString()) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {bid ? (bid.isMasked ? 'Locked' : bid.laborCostETB.toLocaleString()) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                        {bid
                          ? bid.isMasked
                            ? 'Hidden (Awaiting Opening)'
                            : `${bid.totalAmountETB.toLocaleString()} ETB`
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-700">
                        {bid ? `${bid.completionDays}d` : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.rank && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                row.rank === 1
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              #{row.rank}
                              {row.rank === 1 ? ' Lowest' : ''}
                            </span>
                          )}
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              isWinner
                                ? 'bg-emerald-800 text-white'
                                : bid
                                ? 'bg-slate-100 text-slate-800'
                                : row.sealedReceived
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {bid
                              ? bid.status
                              : row.sealedReceived
                              ? 'Sealed Received'
                              : 'Invited · Pending'}
                          </span>
                        </div>
                        {bid?.surveyorPriceVerdict && (
                          <p className="mt-1 text-[11px] font-semibold text-emerald-900">
                            Surveyor: {bid.surveyorPriceVerdict}
                            {bid.surveyorPriceComment
                              ? ` — ${bid.surveyorPriceComment}`
                              : ''}
                          </p>
                        )}
                        {bid?.recordedByName && (
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            Recorded by {bid.recordedByName}
                          </p>
                        )}
                      </td>
                      {canSelectWinner &&
                        (claim.bidInvitationStatus === 'Open for Bids' ||
                          (claim.bidInvitationStatus === 'Awarded' &&
                            claim.workOrder?.status === 'Pending Approval')) &&
                        onSelectWinner && (
                          <td className="px-3 py-2.5 text-right">
                            {row.isSurveyor ? (
                              <span className="text-[11px] font-medium text-slate-500">
                                Surveyor Benchmark
                              </span>
                            ) : bid ? (
                              <button
                                type="button"
                                onClick={() => onSelectWinner(bid.id)}
                                className="inline-flex items-center gap-1 rounded-md bg-[var(--mcms-btn-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap"
                              >
                                <Award className="h-3.5 w-3.5" />
                                {bid.status === 'Selected Winner' &&
                                claim.workOrder?.status === 'Pending Approval'
                                  ? 'Selected for Work Order'
                                  : 'Select Winner & Prepare Work Order'}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Awaiting bid
                              </span>
                            )}
                          </td>
                        )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Saved Surveyor Price Bid Evaluation Summary */}
        {sheetData.surveyorBidOpinion && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-emerald-950">
                Surveyor Say on Price Bids (Advisory Only — Work Order Prepared by Claim Adjuster &amp; Approved by Claim Manager)
              </p>
              <span className="text-[11px] text-slate-600">
                {sheetData.surveyorBidOpinion.reviewedByName} ·{' '}
                {sheetData.surveyorBidOpinion.reviewedAt}
              </span>
            </div>
            <p className="mt-1 text-slate-800">
              {sheetData.surveyorBidOpinion.recommendedBidName && (
                <span className="font-semibold">
                  Advisory Price Pick: {sheetData.surveyorBidOpinion.recommendedBidName}
                  {sheetData.surveyorBidOpinion.comment ? ' · ' : ''}
                </span>
              )}
              {sheetData.surveyorBidOpinion.comment}
            </p>
          </div>
        )}

        {/* Surveyor Action Buttons: Submit Sealed Bid + Say in Price Bids */}
        {((effectiveCanSubmitSurveyorBid &&
          claim.bidInvitationStatus === 'Open for Bids' &&
          onSubmitSurveyorBid) ||
          (canReviewPriceBids &&
            !isRosterHiddenBeforeOpening &&
            claim.bids.length > 0 &&
            onSubmitSurveyorReview)) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {effectiveCanSubmitSurveyorBid &&
              claim.bidInvitationStatus === 'Open for Bids' &&
              onSubmitSurveyorBid && (
                <button
                  type="button"
                  onClick={() => setShowSurveyorBidPanel((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap"
                >
                  <Receipt className="h-3.5 w-3.5" />
                  {showSurveyorBidPanel
                    ? (claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                      ? 'Hide Surveyor Sealed Bid Form'
                      : 'Hide Surveyor Digital Bid Form'
                    : existingSurveyorBid
                    ? (claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                      ? 'Edit Surveyor Sealed Price Bid'
                      : 'Edit Surveyor Digital Price Bid'
                    : (claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                    ? 'Submit Surveyor Sealed Price Bid'
                    : 'Submit Surveyor Digital Price Bid'}
                </button>
              )}
            {canReviewPriceBids &&
              !isRosterHiddenBeforeOpening &&
              claim.bids.length > 0 &&
              onSubmitSurveyorReview && (
                <button
                  type="button"
                  onClick={() => setShowReviewPanel((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-800 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 whitespace-nowrap"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  {showReviewPanel
                    ? 'Hide Price Bid Evaluation'
                    : claim.surveyorBidOpinion
                    ? 'Update Surveyor Say on Price Bids'
                    : 'Give Surveyor Say on Price Bids'}
                </button>
              )}
          </div>
        )}

        {/* Surveyor Digital Bid Approval Workflow (Non-Drivable Insured: Sup Check -> Head Approve; TP / Drivable: Sup Approve) */}
        {(claim.bidReturnMethod || 'Digital Form') === 'Digital Form' && (() => {
          const surveyorBids = claim.bids.filter(
            (b) => isSurveyorBidderId(b.garageId) && !b.isMasked
          );
          if (surveyorBids.length === 0) return null;
          const isSupervisorUser = Boolean(
            currentUser?.roles.includes('Surveyor Supervisor')
          );
          const isHeadUser = Boolean(
            currentUser?.roles.includes('Surveyor Head')
          );
          return (
            <div className="mt-3 space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 text-xs">
              <p className="font-semibold text-indigo-950">
                Surveyor Digital Bid Approval Status
              </p>
              {surveyorBids.map((sb) => {
                const status =
                  sb.surveyorBidApprovalStatus || 'Pending Supervisor Check';
                const reqHead = Boolean(sb.surveyorBidRequiresHeadApproval);
                const canSupAct =
                  status === 'Pending Supervisor Check' &&
                  isSupervisorUser &&
                  Boolean(onReviewSurveyorBid);
                const canHeadAct =
                  status === 'Pending Head Approval' &&
                  isHeadUser &&
                  Boolean(onReviewSurveyorBid);
                const noteVal = survBidApprovalNotes[sb.garageId] || '';
                return (
                  <div
                    key={sb.id}
                    className="rounded-md border border-indigo-200/80 bg-white p-2.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {sb.garageName} ·{' '}
                          <span className="font-mono">
                            {sb.totalAmountETB.toLocaleString()} ETB
                          </span>{' '}
                          ({sb.completionDays}d)
                        </p>
                        <p className="text-[10px] text-slate-600">
                          {reqHead
                            ? 'Non-Drivable Insured: Surveyor Submit → Supervisor Check → Surveyor Head Approve'
                            : 'Third Party / Drivable: Surveyor Submit → Supervisor Approve'}
                        </p>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-900'
                            : status === 'Rejected'
                            ? 'bg-rose-100 text-rose-900'
                            : status === 'Pending Head Approval'
                            ? 'bg-sky-100 text-sky-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                    {(sb.surveyorBidCheckedByName ||
                      sb.surveyorBidApprovedByName ||
                      sb.surveyorBidApprovalNote) && (
                      <p className="text-[10px] text-slate-600">
                        {sb.surveyorBidCheckedByName
                          ? `Checked by ${sb.surveyorBidCheckedByName}${
                              sb.surveyorBidCheckedAt
                                ? ` (${sb.surveyorBidCheckedAt})`
                                : ''
                            }`
                          : ''}
                        {sb.surveyorBidApprovedByName
                          ? `${sb.surveyorBidCheckedByName ? ' · ' : ''}Approved by ${sb.surveyorBidApprovedByName}${
                              sb.surveyorBidApprovedAt
                                ? ` (${sb.surveyorBidApprovedAt})`
                                : ''
                            }`
                          : ''}
                        {sb.surveyorBidApprovalNote
                          ? ` · Note: "${sb.surveyorBidApprovalNote}"`
                          : ''}
                      </p>
                    )}
                    {(canSupAct || canHeadAct) && onReviewSurveyorBid && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) =>
                            setSurvBidApprovalNotes((prev) => ({
                              ...prev,
                              [sb.garageId]: e.target.value,
                            }))
                          }
                          placeholder="Optional check/approval or rejection note..."
                          className="min-w-[180px] flex-1 rounded border border-slate-300 px-2 py-1 text-[11px] focus:border-emerald-800 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={reviewingSurvBidId === sb.garageId}
                          onClick={async () => {
                            setReviewingSurvBidId(sb.garageId);
                            try {
                              await onReviewSurveyorBid({
                                garageId: sb.garageId,
                                decision: canHeadAct
                                  ? 'Approved'
                                  : reqHead
                                  ? 'Checked'
                                  : 'Approved',
                                note: noteVal.trim(),
                              });
                            } finally {
                              setReviewingSurvBidId(null);
                            }
                          }}
                          className="rounded bg-[var(--mcms-btn-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap"
                        >
                          {canHeadAct
                            ? 'Approve (Surveyor Head)'
                            : reqHead
                            ? 'Check & Forward to Head'
                            : 'Approve (Supervisor)'}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingSurvBidId === sb.garageId}
                          onClick={async () => {
                            setReviewingSurvBidId(sb.garageId);
                            try {
                              await onReviewSurveyorBid({
                                garageId: sb.garageId,
                                decision: 'Rejected',
                                note:
                                  noteVal.trim() ||
                                  'Returned for revision.',
                              });
                            } finally {
                              setReviewingSurvBidId(null);
                            }
                          }}
                          className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* Surveyor Bid Submission Inline Form (Digital Form & Sealed Box) */}
        {effectiveCanSubmitSurveyorBid &&
          claim.bidInvitationStatus === 'Open for Bids' &&
          onSubmitSurveyorBid &&
          showSurveyorBidPanel && (
            <div className="mt-3 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {(claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                      ? 'Submit Surveyor Sealed Price Bid'
                      : 'Submit Surveyor Digital Price Bid'}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Surveyors participate as technical cost bidders (with English item column, salvage items, and contribution items).
                  </p>
                </div>
                <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-900 border border-emerald-200">
                  {targetSurveyorBidderId}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Estimated Days *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={surveyorCompletionDays}
                    onChange={(e) =>
                      setSurveyorCompletionDays(
                        sanitizePositiveIntInput(e.target.value)
                      )
                    }
                    placeholder="10"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    {(claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                      ? 'Sealed Ref (Optional)'
                      : 'Reference (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={surveyorEnvelopeRef}
                    onChange={(e) => setSurveyorEnvelopeRef(e.target.value)}
                    placeholder="e.g. SURV-ENV-01"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Technical Price Notes
                  </label>
                  <input
                    type="text"
                    value={surveyorBidNotes}
                    onChange={(e) => setSurveyorBidNotes(e.target.value)}
                    placeholder="Estimate basis / parts market check"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              {surveyItems.length > 0 && (
                <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800">
                      Itemized Survey Price Breakdown ({surveyItems.length} items)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const replaceSum = surveyItems
                          .filter((i) => i.category === 'replace')
                          .reduce(
                            (sum, i) =>
                              sum +
                              Math.max(0, Number(surveyorItemQuotes[i.key] || 0)),
                            0
                          );
                        const repairSum = surveyItems
                          .filter((i) => i.category === 'repair')
                          .reduce(
                            (sum, i) =>
                              sum +
                              Math.max(0, Number(surveyorItemQuotes[i.key] || 0)),
                            0
                          );
                        if (surveyorBidEntryMode === 'gross') {
                          if (replaceSum + repairSum > 0) {
                            setSurveyorGrossCost(String(replaceSum + repairSum));
                          }
                        } else {
                          if (replaceSum > 0) setSurveyorPartsCost(String(replaceSum));
                          if (repairSum > 0) setSurveyorLaborCost(String(repairSum));
                        }
                      }}
                      className="rounded border border-emerald-800 px-2 py-0.5 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-50"
                    >
                      {surveyorBidEntryMode === 'gross'
                        ? 'Apply Item Sum to Total Cost'
                        : 'Apply Item Sums to Parts & Labor'}
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto rounded border border-slate-200">
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="w-8 px-2 py-1.5 text-center">#</th>
                          <th className="px-2 py-1.5">Item</th>
                          <th className="min-w-[180px] px-2 py-1.5">English</th>
                          <th className="px-2 py-1.5">Type</th>
                          <th className="w-28 px-2 py-1.5 text-right">Amount (ETB)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {surveyItems.map((item, idx) => (
                          <tr key={item.key}>
                            <td className="px-2 py-1 text-center font-mono text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="px-2 py-1 text-slate-900">{item.itemName}</td>
                            <td className="px-2 py-1">
                              <input
                                type="text"
                                placeholder="Write English description..."
                                value={surveyorEnglishNames[item.key] || ''}
                                onChange={(e) => {
                                  const nextText = e.target.value;
                                  setSurveyorEnglishNames((prev) => ({
                                    ...prev,
                                    [item.key]: nextText,
                                  }));
                                }}
                                className="w-full rounded border border-slate-300 px-2 py-0.5 text-[11px] focus:border-emerald-800 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1 text-slate-600 whitespace-nowrap">
                              {item.category === 'replace' ? 'Replace' : 'Repair'}
                            </td>
                            <td className="px-2 py-1 text-right">
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="0"
                                value={surveyorItemQuotes[item.key] || ''}
                                onChange={(e) => {
                                  const nextVal = sanitizeDecimalAmountInput(
                                    e.target.value
                                  );
                                  setSurveyorItemQuotes((prev) => ({
                                    ...prev,
                                    [item.key]: nextVal,
                                  }));
                                }}
                                className="w-24 rounded border border-slate-300 px-2 py-0.5 text-right font-mono text-[11px] focus:border-emerald-800 focus:outline-none"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Footer: Items to be collected (as salvage) & Items having contribution */}
              <div className="grid grid-cols-1 gap-2.5 rounded-md border border-slate-200 bg-white p-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-800">
                    Items to be collected (as salvage)
                  </label>
                  <input
                    type="text"
                    value={surveyorSalvageItems}
                    onChange={(e) => setSurveyorSalvageItems(e.target.value)}
                    placeholder="List damaged items to be collected as salvage..."
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-800">
                    Items having contribution
                  </label>
                  <input
                    type="text"
                    value={surveyorContributionItems}
                    onChange={(e) => setSurveyorContributionItems(e.target.value)}
                    placeholder="List items that have depreciation / contribution..."
                    className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              {/* Bottom Alternative Selector: Total Cost vs Labor and Parts Cost */}
              <div className="space-y-2.5 rounded-md border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-800">
                    Cost Entry Alternative
                  </span>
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
                      const active = surveyorBidEntryMode === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                            active
                              ? 'border-emerald-800 bg-emerald-50 text-emerald-950'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`surveyor-bid-entry-mode-${claim.referenceNumber}`}
                            checked={active}
                            onChange={() => setSurveyorBidEntryMode(opt.value)}
                            className="h-3 w-3 text-emerald-800 focus:ring-emerald-800"
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {surveyorBidEntryMode === 'gross' ? (
                  <div className="max-w-xs">
                    <label className="block text-[11px] font-medium text-slate-700">
                      Total Cost (ETB) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={surveyorGrossCost}
                      onChange={(e) =>
                        setSurveyorGrossCost(
                          sanitizeDecimalAmountInput(e.target.value)
                        )
                      }
                      placeholder="0"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700">
                        Parts Cost (ETB) *
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={surveyorPartsCost}
                        onChange={(e) =>
                          setSurveyorPartsCost(
                            sanitizeDecimalAmountInput(e.target.value)
                          )
                        }
                        placeholder="0"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700">
                        Labor Cost (ETB) *
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={surveyorLaborCost}
                        onChange={(e) =>
                          setSurveyorLaborCost(
                            sanitizeDecimalAmountInput(e.target.value)
                          )
                        }
                        placeholder="0"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold tabular-nums text-slate-900">
                  Bid Total:{' '}
                  {(surveyorBidEntryMode === 'gross'
                    ? Number(surveyorGrossCost || 0)
                    : Number(surveyorPartsCost || 0) +
                      Number(surveyorLaborCost || 0)
                  ).toLocaleString()}{' '}
                  ETB
                </span>
                <button
                  type="button"
                  disabled={
                    savingSurveyorBid ||
                    !(Number(surveyorCompletionDays) > 0) ||
                    (surveyorBidEntryMode === 'gross'
                      ? !(Number(surveyorGrossCost || 0) > 0)
                      : Number(surveyorPartsCost || 0) < 0 ||
                        Number(surveyorLaborCost || 0) < 0 ||
                        Number(surveyorPartsCost || 0) +
                          Number(surveyorLaborCost || 0) <=
                          0)
                  }
                  onClick={async () => {
                    setSavingSurveyorBid(true);
                    try {
                      const quotes: SurveyListBidderQuoteItem[] = surveyItems
                        .map((item) => {
                          const englishName = (
                            surveyorEnglishNames[item.key] || ''
                          ).trim();
                          return {
                            category: item.category,
                            index: item.index,
                            itemName: item.itemName,
                            ...(englishName ? { englishName } : {}),
                            amountETB: Number(surveyorItemQuotes[item.key] || 0),
                          };
                        })
                        .filter(
                          (q) =>
                            (Number.isFinite(q.amountETB) && q.amountETB > 0) ||
                            Boolean(q.englishName)
                        );
                      const ok = await onSubmitSurveyorBid({
                        garageId: targetSurveyorBidderId,
                        bidEntryMode: surveyorBidEntryMode,
                        ...(surveyorBidEntryMode === 'gross'
                          ? {
                              grossAmountETB: Number(surveyorGrossCost || 0),
                              totalAmountETB: Number(surveyorGrossCost || 0),
                              partsCostETB: 0,
                              laborCostETB: 0,
                            }
                          : {
                              partsCostETB: Number(surveyorPartsCost || 0),
                              laborCostETB: Number(surveyorLaborCost || 0),
                            }),
                        completionDays: Number(surveyorCompletionDays),
                        sealedEnvelopeRef: surveyorEnvelopeRef,
                        notes: surveyorBidNotes,
                        salvageItemsNote: surveyorSalvageItems.trim(),
                        contributionItemsNote: surveyorContributionItems.trim(),
                        ...(quotes.length > 0 ? { surveyListQuotes: quotes } : {}),
                      });
                      if (ok !== false) {
                        setShowSurveyorBidPanel(false);
                      }
                    } finally {
                      setSavingSurveyorBid(false);
                    }
                  }}
                  className="rounded-md bg-[var(--mcms-btn-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingSurveyorBid
                    ? 'Submitting...'
                    : existingSurveyorBid
                    ? (claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                      ? 'Update Surveyor Sealed Bid'
                      : 'Update Surveyor Digital Bid'
                    : (claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                    ? 'Submit Sealed Bid'
                    : 'Submit Digital Bid'}
                </button>
              </div>
            </div>
          )}

        {/* Surveyor Say on Price Bids Form */}
        {canReviewPriceBids &&
          claim.bids.length > 0 &&
          onSubmitSurveyorReview &&
          showReviewPanel && (
            <div className="mt-3 space-y-3 rounded-lg border border-slate-300 bg-slate-50 p-4 text-xs">
              <div>
                <p className="font-semibold text-slate-900">
                  Surveyor Price Bid Evaluation (Advisory Input Only)
                </p>
                <p className="text-[11px] text-slate-600">
                  Assess whether each submitted bid is technically fair, overpriced, or underquoted. Claim Adjuster selects the winner and prepares the Work Order; Claim Manager approves it.
                </p>
              </div>

              <div className="space-y-2">
                {claim.bids.map((b) => {
                  const isSurveyorEntry = isSurveyorBidderId(b.garageId);
                  return (
                    <div
                      key={b.id}
                      className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-white p-2.5 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-4">
                        <p className="font-semibold text-slate-900">
                          {b.garageName}
                          {isSurveyorEntry ? ' (Benchmark)' : ''}
                        </p>
                        <p className="font-mono text-[11px] text-slate-600">
                          {b.totalAmountETB.toLocaleString()} ETB · {b.completionDays}d
                        </p>
                      </div>
                      <div className="sm:col-span-3">
                        <select
                          value={reviewVerdicts[b.id] || ''}
                          onChange={(e) =>
                            setReviewVerdicts((prev) => ({
                              ...prev,
                              [b.id]: e.target.value as
                                | SurveyorBidPriceVerdict
                                | '',
                            }))
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:border-emerald-800 focus:outline-none"
                        >
                          <option value="">Select verdict...</option>
                          <option value="Recommended">Recommended</option>
                          <option value="Fair / Market Price">
                            Fair / Market Price
                          </option>
                          <option value="Overpriced">Overpriced</option>
                          <option value="Underquoted / Risk">
                            Underquoted / Risk
                          </option>
                        </select>
                      </div>
                      <div className="sm:col-span-5">
                        <input
                          type="text"
                          value={reviewComments[b.id] || ''}
                          onChange={(e) =>
                            setReviewComments((prev) => ({
                              ...prev,
                              [b.id]: e.target.value,
                            }))
                          }
                          placeholder="Technical price note (e.g. parts align with market)..."
                          className="w-full rounded border border-slate-300 px-2.5 py-1 text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Advisory Recommended Garage (Optional)
                  </label>
                  <select
                    value={recommendedBidId}
                    onChange={(e) => setRecommendedBidId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="">No specific garage pick</option>
                    {externalGarageBids.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.garageName} ({b.totalAmountETB.toLocaleString()} ETB)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Overall Price Bid Opinion
                  </label>
                  <input
                    type="text"
                    value={overallComment}
                    onChange={(e) => setOverallComment(e.target.value)}
                    placeholder="Technical summary for Bid Committee / Claim Manager..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingReview}
                  onClick={async () => {
                    setSavingReview(true);
                    try {
                      const bidReviews = claim.bids
                        .map((b) => ({
                          bidId: b.id,
                          verdict: reviewVerdicts[b.id],
                          comment: reviewComments[b.id] || '',
                        }))
                        .filter(
                          (
                            item
                          ): item is {
                            bidId: string;
                            verdict: SurveyorBidPriceVerdict;
                            comment: string;
                          } => Boolean(item.verdict)
                        );
                      const ok = await onSubmitSurveyorReview({
                        bidReviews,
                        ...(recommendedBidId ? { recommendedBidId } : {}),
                        overallComment,
                      });
                      if (ok !== false) {
                        setShowReviewPanel(false);
                      }
                    } finally {
                      setSavingReview(false);
                    }
                  }}
                  className="rounded-md bg-[var(--mcms-btn-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                >
                  {savingReview ? 'Saving...' : 'Save Surveyor Price Bid Review'}
                </button>
              </div>
            </div>
          )}
      </div>

      {/* Itemized Survey List vs. Bidders Price Matrix */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-900">
            Survey List vs. Bidders Itemized Price Matrix (የዕቃዎች ዝርዝር እና የተጫራቾች ዋጋ)
          </p>
          <span className="text-[11px] text-slate-500">
            {sheetData.surveyedBy
              ? `Surveyed by ${sheetData.surveyedBy}`
              : 'Preliminary Survey List'}
          </span>
        </div>

        {surveyItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs text-slate-600">
            No itemized parts to replace or repair have been entered in the Preliminary Technical Survey Sheet yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <tr>
                  <th className="w-10 border-r border-slate-200 px-2.5 py-2 text-center font-semibold">
                    ተ.ቁ
                  </th>
                  <th className="border-r border-slate-200 px-3 py-2 font-semibold">
                    Survey Item Description
                  </th>
                  <th className="border-r border-slate-200 px-3 py-2 font-semibold">
                    English
                  </th>
                  <th className="px-3 py-2 font-semibold">Category</th>
                  {sheetData.bidders.map((b) => (
                    <th
                      key={b.garageId}
                      className="border-l border-slate-200 px-3 py-2 text-right font-semibold"
                    >
                      <div className="text-slate-900">{b.garageName}</div>
                      {b.rank && (
                        <div className="text-[10px] font-medium text-emerald-800">
                          Rank #{b.rank}
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {surveyItems.map((item, idx) => {
                  const quotedValues = sheetData.bidders
                    .filter((b) => !b.bid?.isMasked)
                    .map((b) =>
                      getItemQuoteAmount(
                        b.bid,
                        item.category,
                        item.index,
                        item.itemName
                      )
                    )
                    .filter((v): v is number => v !== null && v > 0);
                  const minQuote =
                    quotedValues.length > 1 ? Math.min(...quotedValues) : null;
                  const englishLabel =
                    sheetData.bidders
                      .map((b) =>
                        b.bid?.surveyListQuotes?.find(
                          (q) =>
                            (q.category === item.category && q.index === item.index) ||
                            (q.category === item.category &&
                              q.itemName.trim().toLowerCase() ===
                                item.itemName.trim().toLowerCase())
                        )?.englishName
                      )
                      .find(Boolean) || '';

                  return (
                    <tr
                      key={`${item.category}-${item.index}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="border-r border-slate-200 px-2.5 py-2 text-center font-mono text-[11px] text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 font-medium text-slate-900">
                        {item.itemName}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 text-slate-700">
                        {englishLabel || '—'}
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
                      {sheetData.bidders.map((b) => {
                        if (b.bid?.isMasked) {
                          return (
                            <td
                              key={b.garageId}
                              className="border-l border-slate-200 px-3 py-2 text-right font-sans text-[11px] text-amber-800"
                            >
                              Locked
                            </td>
                          );
                        }
                        const val = getItemQuoteAmount(
                          b.bid,
                          item.category,
                          item.index,
                          item.itemName
                        );
                        const isItemLowest =
                          val !== null && minQuote !== null && val === minQuote;
                        return (
                          <td
                            key={b.garageId}
                            className={`border-l border-slate-200 px-3 py-2 text-right font-mono tabular-nums ${
                              isItemLowest
                                ? 'bg-emerald-50/70 font-semibold text-emerald-900'
                                : 'text-slate-700'
                            }`}
                          >
                            {val !== null ? (
                              `${val.toLocaleString()} ETB`
                            ) : b.bid ? (
                              <span className="font-sans text-[11px] text-slate-500">
                                Lump Sum
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {sheetData.bidders.length > 0 && (
                  <>
                    <tr className="border-t border-slate-300 bg-slate-50/70">
                      <td
                        colSpan={4}
                        className="px-3 py-2 text-right font-semibold text-slate-700"
                      >
                        Parts Subtotal (ETB)
                      </td>
                      {sheetData.bidders.map((b) => (
                        <td
                          key={b.garageId}
                          className="border-l border-slate-200 px-3 py-2 text-right font-mono tabular-nums text-slate-800"
                        >
                          {b.bid
                            ? b.bid.isMasked
                              ? 'Locked'
                              : `${b.bid.partsCostETB.toLocaleString()} ETB`
                            : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-slate-50/70">
                      <td
                        colSpan={4}
                        className="px-3 py-2 text-right font-semibold text-slate-700"
                      >
                        Labor Cost (ETB)
                      </td>
                      {sheetData.bidders.map((b) => (
                        <td
                          key={b.garageId}
                          className="border-l border-slate-200 px-3 py-2 text-right font-mono tabular-nums text-slate-800"
                        >
                          {b.bid
                            ? b.bid.isMasked
                              ? 'Locked'
                              : `${b.bid.laborCostETB.toLocaleString()} ETB`
                            : '—'}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-t-2 border-slate-300 bg-slate-100">
                      <td
                        colSpan={4}
                        className="px-3 py-2.5 text-right font-bold text-slate-900"
                      >
                        Total Bid Amount (ETB)
                      </td>
                      {sheetData.bidders.map((b) => {
                        const isLowest =
                          Boolean(b.bid) &&
                          !b.bid!.isMasked &&
                          sheetData.lowestTotalETB !== undefined &&
                          b.bid!.totalAmountETB === sheetData.lowestTotalETB;
                        return (
                          <td
                            key={b.garageId}
                            className={`border-l border-slate-200 px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                              isLowest ? 'text-emerald-900' : 'text-slate-900'
                            }`}
                          >
                            {b.bid
                              ? b.bid.isMasked
                                ? 'Locked'
                                : `${b.bid.totalAmountETB.toLocaleString()} ETB`
                              : '—'}
                          </td>
                        );
                      })}
                    </tr>
                    <tr className="bg-white">
                      <td
                        colSpan={4}
                        className="px-3 py-2 text-right font-medium text-slate-600"
                      >
                        Completion Period
                      </td>
                      {sheetData.bidders.map((b) => (
                        <td
                          key={b.garageId}
                          className="border-l border-slate-200 px-3 py-2 text-right font-mono tabular-nums text-slate-700"
                        >
                          {b.bid ? `${b.bid.completionDays} days` : '—'}
                        </td>
                      ))}
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        )}

        {claim.bids.some(
          (b) => !b.isMasked && (b.salvageItemsNote || b.contributionItemsNote)
        ) && (
          <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2">
            {claim.bids
              .filter(
                (b) =>
                  !b.isMasked && (b.salvageItemsNote || b.contributionItemsNote)
              )
              .map((b) => (
                <div
                  key={`footer-${b.id}`}
                  className="rounded-md border border-slate-200 bg-white p-2.5 space-y-1"
                >
                  <p className="font-semibold text-slate-900">{b.garageName}</p>
                  {b.salvageItemsNote && (
                    <p className="text-[11px] text-slate-700">
                      <span className="font-semibold">
                        Items to be collected (as salvage):
                      </span>{' '}
                      {b.salvageItemsNote}
                    </p>
                  )}
                  {b.contributionItemsNote && (
                    <p className="text-[11px] text-slate-700">
                      <span className="font-semibold">
                        Items having contribution:
                      </span>{' '}
                      {b.contributionItemsNote}
                    </p>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      <SurveyListBiddersModal
        open={modalViewMode !== null}
        data={sheetData}
        initialViewMode={modalViewMode || 'form'}
        onClose={() => setModalViewMode(null)}
      />
    </div>
  );
}
