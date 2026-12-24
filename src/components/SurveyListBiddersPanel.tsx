import { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Clock, FileText, FolderOpen, Gavel, ListFilter, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  ExtendedClaimRecord,
  PortalUserPublic,
  SiteBrandingSettings,
  StaffRole,
  SurveyListBidderQuoteItem,
  SurveyorBidPriceVerdict,
  SurveyorOption,
} from '../types/portal';
import {
  getEffectiveRosterBidderIds,
  resolveBidderDisplay,
} from '../utils/bidderHelpers';
import {
  hasEffectiveRole,
  isBidOpenedOrUnlocked,
  isInvitedBiddersListHiddenBeforeOpening,
} from '../utils/roleHelpers';
import { ActionDropdown, type ActionDropdownItem } from './ActionDropdown';
import { SealedBiddersTable } from './SealedBiddersTable';
import { StatusDropdown } from './StatusDropdown';
import { SurveyListBiddersSection } from './SurveyListBiddersSection';
import { getClaimStatusDuration } from '../utils/claimStatusDuration';
import { useLanguage } from '../i18n/LanguageContext';

interface SurveyListBiddersPanelProps {
  token: string;
  user: PortalUserPublic;
  claims: ExtendedClaimRecord[];
  branches: BranchInfo[];
  garages: PortalUserPublic[];
  surveyors?: SurveyorOption[];
  branding?: SiteBrandingSettings;
  canAcceptSealedBids?: boolean;
  onRefresh: () => Promise<void>;
}

export function SurveyListBiddersPanel({
  token,
  user,
  claims,
  branches,
  garages,
  surveyors = [],
  branding,
  canAcceptSealedBids = user.roles.includes('Secretary'),
  onRefresh,
}: SurveyListBiddersPanelProps) {
  const { language } = useLanguage();
  const [viewTab, setViewTab] = useState<'matrix' | 'sealed'>('matrix');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<
    'All' | 'Open for Bids' | 'Pending Approval' | 'Awarded' | 'Survey Ready'
  >('All');
  const [selectedRef, setSelectedRef] = useState<string>('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const hasRole = (...roles: StaffRole[]) =>
    hasEffectiveRole(user.roles, ...roles);

  const canSelectWinner = hasRole('Claim Adjuster');
  const isSurveyorActor = hasRole(
    'Surveyor',
    'Surveyor Supervisor',
    'Surveyor Head'
  );
  const isSecretaryOnly =
    user.portalType === 'staff' &&
    user.roles.includes('Secretary') &&
    !user.roles.some((r) => r !== 'Secretary');


  // Include Non-Joint claims that have a Survey List (preliminaryReport items) or invited/submitted bidders
  const relevantClaims = useMemo(() => {
    return claims.filter((c) => {
      const isJoint =
        (c.assessmentType || c.preliminaryReport?.assessmentType) === 'Joint';
      if (isJoint && c.invitedGarageIds.length === 0 && c.bids.length === 0) {
        return false;
      }
      const replaceCount = (c.preliminaryReport?.partsToReplace || []).filter((i) =>
        i.trim()
      ).length;
      const repairCount = (c.preliminaryReport?.partsToRepair || []).filter((i) =>
        i.trim()
      ).length;
      return (
        Boolean(c.preliminaryReport) ||
        replaceCount > 0 ||
        repairCount > 0 ||
        c.invitedGarageIds.length > 0 ||
        c.bids.length > 0
      );
    });
  }, [claims]);

  const filteredClaims = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return relevantClaims.filter((c) => {
      if (filterMode === 'Open for Bids' && c.bidInvitationStatus !== 'Open for Bids') {
        return false;
      }
      if (
        filterMode === 'Pending Approval' &&
        c.bidInvitationStatus !== 'Pending Approval'
      ) {
        return false;
      }
      if (filterMode === 'Awarded' && c.bidInvitationStatus !== 'Awarded') {
        return false;
      }
      if (
        filterMode === 'Survey Ready' &&
        (c.preliminaryReport?.partsToReplace?.filter((x) => x.trim()).length || 0) +
          (c.preliminaryReport?.partsToRepair?.filter((x) => x.trim()).length || 0) ===
          0
      ) {
        return false;
      }

      if (!q) return true;
      const bidderNames = [
        ...c.invitedGarageIds.map(
          (gid) => resolveBidderDisplay(gid, garages, surveyors, c).name
        ),
        ...c.bids.map((b) => b.garageName),
      ]
        .join(' ')
        .toLowerCase();

      return (
        (c.claimNumber && c.claimNumber.toLowerCase().includes(q)) ||
        c.referenceNumber.toLowerCase().includes(q) ||
        c.form.insuredName.toLowerCase().includes(q) ||
        c.form.plateNumber.toLowerCase().includes(q) ||
        bidderNames.includes(q)
      );
    });
  }, [relevantClaims, filterMode, searchTerm, garages, surveyors]);

  const sealedBoxBidderCount = useMemo(
    () =>
      claims
        .filter(
          (c) =>
            (c.assessmentType || c.preliminaryReport?.assessmentType) !== 'Joint' &&
            ((c.bidReturnMethod || 'Digital Form') === 'Sealed Box' ||
              c.bids.some((b) => b.submissionChannel === 'Sealed Box')) &&
            (c.invitedGarageIds.length > 0 ||
              c.bidInvitationStatus === 'Open for Bids' ||
              c.bidInvitationStatus === 'Pending Approval' ||
              c.bidInvitationStatus === 'Awarded')
        )
        .reduce((sum, c) => sum + getEffectiveRosterBidderIds(c, true).length, 0),
    [claims]
  );

  const sealedFilteredClaims = useMemo(
    () =>
      filteredClaims.filter(
        (c) =>
          (c.bidReturnMethod || 'Digital Form') === 'Sealed Box' ||
          c.bids.some((b) => b.submissionChannel === 'Sealed Box')
      ),
    [filteredClaims]
  );

  const activeClaim = useMemo(() => {
    if (!selectedRef) return null;
    return filteredClaims.find((c) => c.referenceNumber === selectedRef) || null;
  }, [filteredClaims, selectedRef]);

  useEffect(() => {
    if (!activeClaim) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const otherModalOpen = Boolean(
        document.querySelector(
          '[aria-modal="true"]:not([data-claim-detail-modal="true"])'
        )
      );
      if (!otherModalOpen) {
        setSelectedRef('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeClaim]);

  const totalSurveyItems = useMemo(
    () =>
      relevantClaims.reduce((sum, c) => {
        const rep = (c.preliminaryReport?.partsToReplace || []).filter((x) =>
          x.trim()
        ).length;
        const fix = (c.preliminaryReport?.partsToRepair || []).filter((x) =>
          x.trim()
        ).length;
        return sum + rep + fix;
      }, 0),
    [relevantClaims]
  );

  const openBidsCount = useMemo(
    () => relevantClaims.filter((c) => c.bidInvitationStatus === 'Open for Bids').length,
    [relevantClaims]
  );

  const submittedBidsTotal = useMemo(
    () => relevantClaims.reduce((sum, c) => sum + c.bids.length, 0),
    [relevantClaims]
  );

  const handleSelectWinner = async (bidId: string) => {
    if (!activeClaim) return;
    setActionError('');
    setActionSuccess('');
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(activeClaim.referenceNumber)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'select_winning_bid',
            payload: { bidId },
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || 'Failed to select winning bidder.');
        return;
      }
      setActionSuccess(
        `Winning bidder selected and work order drafted for ${
          activeClaim.claimNumber || activeClaim.referenceNumber
        }.`
      );
      await onRefresh();
    } catch {
      setActionError('Network error selecting winning bidder.');
    }
  };

  const handleSurveyorBidReview = async (payload: {
    bidReviews: Array<{
      bidId: string;
      verdict: SurveyorBidPriceVerdict;
      comment?: string;
    }>;
    recommendedBidId?: string;
    overallComment: string;
  }): Promise<boolean> => {
    if (!activeClaim) return false;
    setActionError('');
    setActionSuccess('');
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(activeClaim.referenceNumber)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'surveyor_bid_review',
            payload,
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || 'Failed to save Surveyor price bid evaluation.');
        return false;
      }
      setActionSuccess(
        `Saved Surveyor price bid evaluation for ${
          activeClaim.claimNumber || activeClaim.referenceNumber
        }.`
      );
      await onRefresh();
      return true;
    } catch {
      setActionError('Network error saving Surveyor price bid evaluation.');
      return false;
    }
  };

  const handleReviewSurveyorBid = async (payload: {
    garageId: string;
    decision: 'Checked' | 'Approved' | 'Rejected';
    note?: string;
  }): Promise<boolean> => {
    if (!activeClaim) return false;
    setActionError('');
    setActionSuccess('');
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(activeClaim.referenceNumber)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'review_surveyor_digital_bid',
            payload,
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || 'Failed to review Surveyor digital bid.');
        return false;
      }
      setActionSuccess(
        payload.decision === 'Rejected'
          ? 'Returned Surveyor digital bid for revision.'
          : payload.decision === 'Checked'
          ? 'Checked Surveyor digital bid and forwarded to Surveyor Head.'
          : 'Approved Surveyor digital bid.'
      );
      await onRefresh();
      return true;
    } catch {
      setActionError('Network error reviewing Surveyor digital bid.');
      return false;
    }
  };

  const handleSurveyorSealedBid = async (payload: {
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
  }): Promise<boolean> => {
    if (!activeClaim) return false;
    setActionError('');
    setActionSuccess('');
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(activeClaim.referenceNumber)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'record_sealed_box_bid',
            payload,
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || 'Failed to submit Surveyor price bid.');
        return false;
      }
      const modeLabel =
        (activeClaim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
          ? 'sealed'
          : 'digital';
      setActionSuccess(
        `Submitted Surveyor ${modeLabel} price bid for ${
          activeClaim.claimNumber || activeClaim.referenceNumber
        }.`
      );
      await onRefresh();
      return true;
    } catch {
      setActionError('Network error submitting Surveyor price bid.');
      return false;
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Claims with Survey / Bidders
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {relevantClaims.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Total Survey List Items
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totalSurveyItems}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Open Bid Tenders
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-800">
            {openBidsCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Submitted Garage Bids
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {submittedBidsTotal}
          </p>
        </div>
      </div>

      {/* View Switcher + Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewTab('matrix')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewTab === 'matrix'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Survey List &amp; Comparison
            </button>
            <button
              type="button"
              onClick={() => setViewTab('sealed')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                viewTab === 'sealed'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sealed Bidders ({sealedBoxBidderCount})
            </button>
          </div>

          <input
            type="text"
            placeholder="Search claim no., ref, plate, insured, or bidder..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
          />
        </div>

        <StatusDropdown
          ariaLabel="Filter survey list and bidders by status"
          value={filterMode}
          onChange={setFilterMode}
          options={[
            {
              value: 'All',
              label: 'All Statuses',
              icon: ListFilter,
              count: relevantClaims.length,
            },
            {
              value: 'Open for Bids',
              label: 'Open for Bids',
              icon: FileText,
              count: relevantClaims.filter((c) => c.bidInvitationStatus === 'Open for Bids')
                .length,
            },
            {
              value: 'Pending Approval',
              label: 'Pending Approval',
              icon: Clock,
              count: relevantClaims.filter(
                (c) => c.bidInvitationStatus === 'Pending Approval'
              ).length,
            },
            {
              value: 'Awarded',
              label: 'Awarded',
              icon: Award,
              count: relevantClaims.filter((c) => c.bidInvitationStatus === 'Awarded')
                .length,
            },
            {
              value: 'Survey Ready',
              label: 'Survey Ready',
              icon: CheckCircle2,
              count: relevantClaims.filter(
                (c) =>
                  (c.preliminaryReport?.partsToReplace?.filter((x) => x.trim()).length || 0) +
                    (c.preliminaryReport?.partsToRepair?.filter((x) => x.trim()).length || 0) >
                  0
              ).length,
            },
          ]}
        />
      </div>

      {actionError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {actionSuccess}
        </div>
      )}

      {viewTab === 'sealed' ? (
        <SealedBiddersTable
          token={token}
          user={user}
          claims={sealedFilteredClaims}
          garages={garages}
          surveyors={surveyors}
          branches={branches}
          branding={branding}
          canAcceptSealedBids={canAcceptSealedBids}
          onSelectClaim={(ref) => {
            setSelectedRef(ref);
            setViewTab('matrix');
          }}
          onRefresh={onRefresh}
        />
      ) : filteredClaims.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No Survey Lists or Bidders Match Your Filter
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Claims appear here once a Preliminary Technical Survey List is recorded or garages are invited to bid.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Claims Master Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 text-xs font-medium text-slate-600">
              <span>Survey List &amp; Bidders Register ({filteredClaims.length})</span>
              <span className="text-slate-500">
                Click a Claim / Ref row to open Bidder Operations &amp; Comparison popup
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Claim / Ref
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Insured &amp; Plate
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Survey List
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Bidders &amp; Method
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Lowest / Award
                    </th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">
                      Claim / Bid Status
                    </th>
                    <th className="w-[100px] px-4 py-3 text-right font-semibold whitespace-nowrap">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredClaims.map((claim) => {
                    const isSelected =
                      activeClaim?.referenceNumber === claim.referenceNumber;
                    const replaceCount = (
                      claim.preliminaryReport?.partsToReplace || []
                    ).filter((x) => x.trim()).length;
                    const repairCount = (
                      claim.preliminaryReport?.partsToRepair || []
                    ).filter((x) => x.trim()).length;
                    const lowestBid =
                      claim.bids.length > 0
                        ? [...claim.bids].sort(
                            (a, b) => a.totalAmountETB - b.totalAmountETB
                          )[0]
                        : null;
                    const winnerBid = claim.bids.find(
                      (b) => b.status === 'Selected Winner'
                    );

                    return (
                      <tr
                        key={claim.referenceNumber}
                        onClick={() => {
                          setSelectedRef(claim.referenceNumber);
                          setActionError('');
                          setActionSuccess('');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3 font-mono whitespace-nowrap">
                          <p className="font-semibold text-emerald-900 underline-offset-2 hover:underline">
                            {claim.claimNumber || claim.referenceNumber}
                          </p>
                          {claim.claimNumber && (
                            <p className="text-[11px] text-slate-500">
                              {claim.referenceNumber}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {claim.form.insuredName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {claim.form.plateNumber} · {claim.form.vehicleMake}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-mono font-medium text-slate-800">
                            {replaceCount} Replace · {repairCount} Repair
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-medium text-slate-900">
                            {claim.invitedBiddersHiddenBeforeOpening
                              ? 'Hidden until opening'
                              : `${claim.bids.length}/${claim.invitedGarageIds.length} Submitted`}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {claim.bidReturnMethod || 'Digital Form'}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono whitespace-nowrap">
                          {winnerBid ? (
                            <div>
                              <p className="font-bold text-emerald-900">
                                {winnerBid.totalAmountETB.toLocaleString()} ETB
                              </p>
                              <p className="font-sans text-[11px] text-emerald-800">
                                Winner: {winnerBid.garageName}
                              </p>
                            </div>
                          ) : lowestBid ? (
                            <div>
                              <p className="font-semibold text-slate-900">
                                {lowestBid.totalAmountETB.toLocaleString()} ETB
                              </p>
                              <p className="font-sans text-[11px] text-slate-500">
                                Lowest: {lowestBid.garageName}
                              </p>
                            </div>
                          ) : (
                            <span className="text-slate-400">No bids yet</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${
                                claim.bidInvitationStatus === 'Awarded'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : claim.bidInvitationStatus === 'Open for Bids'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {claim.bidInvitationStatus}
                            </span>
                            {(() => {
                              const statusDuration = getClaimStatusDuration(claim, language);
                              return (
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
                              );
                            })()}
                          </div>
                        </td>
                        <td
                          className="px-4 py-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(() => {
                            const items: ActionDropdownItem[] = [
                              {
                                id: 'open-bidder-comparison',
                                label: 'Open Bidders & Comparison',
                                icon: FolderOpen,
                                tone: 'primary',
                                onClick: () => {
                                  setSelectedRef(claim.referenceNumber);
                                  setActionError('');
                                  setActionSuccess('');
                                },
                              },
                              ...((claim.bidReturnMethod || 'Digital Form') === 'Sealed Box'
                                ? [
                                    {
                                      id: 'view-sealed-bidders',
                                      label: 'View Sealed Bidders Tab',
                                      icon: Gavel,
                                      onClick: () => {
                                        setSelectedRef(claim.referenceNumber);
                                        setViewTab('sealed');
                                      },
                                    } satisfies ActionDropdownItem,
                                  ]
                                : []),
                            ];
                            return (
                              <ActionDropdown
                                label="Action"
                                ariaLabel={`Actions for ${claim.claimNumber || claim.referenceNumber}`}
                                variant={isSelected ? 'solid' : 'outline'}
                                menuWidthClass="w-56"
                                items={items}
                              />
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active Claim Popup Modal: Bidder Registrations & Operations + Survey List & Bidders Comparison */}
          {activeClaim && (
            <div
              className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 sm:p-6"
              role="dialog"
              aria-modal="true"
              data-claim-detail-modal="true"
              aria-label={`Claim ${activeClaim.claimNumber || activeClaim.referenceNumber} Bidders and Survey Comparison`}
              onClick={() => setSelectedRef('')}
            >
              <div
                className="my-4 w-full max-w-6xl rounded-xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-emerald-900">
                      {activeClaim.claimNumber
                        ? `${activeClaim.claimNumber} · ${activeClaim.referenceNumber}`
                        : activeClaim.referenceNumber}
                      {' · '}
                      {activeClaim.branchName}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {activeClaim.form.insuredName} — {activeClaim.form.vehicleMake} (
                      {activeClaim.form.plateNumber})
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-600">
                      Claim Status:{' '}
                      <strong className="text-slate-900">{activeClaim.status}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedRef('')}
                      aria-label="Close claim details popup"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      Close
                    </button>
                  </div>
                </div>

                <div className="space-y-4 p-4 sm:p-5">
                  {actionError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                      {actionError}
                    </div>
                  )}
                  {actionSuccess && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                      {actionSuccess}
                    </div>
                  )}

                  {(activeClaim.bidReturnMethod || 'Digital Form') === 'Sealed Box' &&
                    !isInvitedBiddersListHiddenBeforeOpening(user, activeClaim) &&
                    activeClaim.invitedGarageIds.length > 0 && (
                      <SealedBiddersTable
                        token={token}
                        user={user}
                        claims={[activeClaim]}
                        garages={garages}
                        surveyors={surveyors}
                        branches={branches}
                        branding={branding}
                        canAcceptSealedBids={canAcceptSealedBids}
                        singleClaimMode={true}
                        onRefresh={onRefresh}
                      />
                    )}

                  {!isSecretaryOnly && (
                    <SurveyListBiddersSection
                      claim={activeClaim}
                      garages={garages}
                      surveyors={surveyors}
                      branches={branches}
                      branding={branding}
                      currentUser={user}
                      canSelectWinner={
                        canSelectWinner &&
                        (!activeClaim.workOrder ||
                          activeClaim.workOrder.status === 'Pending Approval') &&
                        (!activeClaim.bidCommittee ||
                          activeClaim.bidCommittee.status === 'None' ||
                          Boolean(activeClaim.tenderAnalysis))
                      }
                      canReviewPriceBids={
                        isSurveyorActor && isBidOpenedOrUnlocked(activeClaim)
                      }
                      canSubmitSurveyorBid={isSurveyorActor}
                      onSelectWinner={handleSelectWinner}
                      onSubmitSurveyorReview={handleSurveyorBidReview}
                      onSubmitSurveyorBid={handleSurveyorSealedBid}
                      onReviewSurveyorBid={handleReviewSurveyorBid}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
