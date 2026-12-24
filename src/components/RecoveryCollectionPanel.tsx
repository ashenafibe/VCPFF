import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  Banknote,
  Download,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  PortalUserPublic,
  RecoveryCollectionFilterStatus,
  RecoveryCollectionItem,
  RecoveryCollectionResponse,
} from '../types/portal';
import { formatEcDate } from '../utils/ethiopianCalendar';
import { exportRowsToXlsx } from '../utils/excelImport';

interface RecoveryCollectionPanelProps {
  token: string;
  user: PortalUserPublic;
  branches: BranchInfo[];
  onInspectClaim?: (referenceNumber: string) => void;
  onRefreshWorkspace?: () => Promise<void>;
}

function formatEtb(amount: number): string {
  return `${Math.round(amount || 0).toLocaleString()} ETB`;
}

export function RecoveryCollectionPanel({
  token,
  user,
  branches,
  onInspectClaim,
  onRefreshWorkspace,
}: RecoveryCollectionPanelProps) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [statusFilter, setStatusFilter] =
    useState<RecoveryCollectionFilterStatus>('all');
  const [branchId, setBranchId] = useState<string>('All');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  const [data, setData] = useState<RecoveryCollectionResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [actionSuccess, setActionSuccess] = useState<string>('');
  const [exporting, setExporting] = useState<boolean>(false);

  // Transfer modal state
  const [transferTarget, setTransferTarget] =
    useState<RecoveryCollectionItem | null>(null);
  const [transferToBranchId, setTransferToBranchId] = useState<string>('');
  const [transferCollectorId, setTransferCollectorId] = useState<string>('');
  const [transferResponsibleParty, setTransferResponsibleParty] =
    useState<string>('');
  const [transferThirdPartyInsurer, setTransferThirdPartyInsurer] =
    useState<string>('');
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [transferNote, setTransferNote] = useState<string>('');
  const [transferSubmitting, setTransferSubmitting] = useState<boolean>(false);
  const [transferError, setTransferError] = useState<string>('');

  // Collect modal state
  const [collectTarget, setCollectTarget] =
    useState<RecoveryCollectionItem | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(todayIso);
  const [receiptRef, setReceiptRef] = useState<string>('');
  const [collectRecoverableAmount, setCollectRecoverableAmount] =
    useState<string>('');
  const [collectResponsibleParty, setCollectResponsibleParty] =
    useState<string>('');
  const [collectStatus, setCollectStatus] = useState<
    'Open' | 'In Collection' | 'Settled'
  >('In Collection');
  const [collectNote, setCollectNote] = useState<string>('');
  const [collectSubmitting, setCollectSubmitting] = useState<boolean>(false);
  const [collectError, setCollectError] = useState<string>('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, branchId, debouncedSearch]);

  useEffect(() => {
    if (!transferTarget && !collectTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!transferSubmitting) setTransferTarget(null);
        if (!collectSubmitting) setCollectTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transferTarget, collectTarget, transferSubmitting, collectSubmitting]);

  const fetchRecoveryData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('status', statusFilter);
      params.set('branchId', branchId);
      if (debouncedSearch) {
        params.set('search', debouncedSearch);
      }
      const res = await fetch(
        `/api/portal/recovery-collection?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setError(body?.error || 'Unable to load Recovery Collection register.');
      } else {
        setData(body as RecoveryCollectionResponse);
      }
    } catch {
      setError('Network error while loading Recovery Collection claims.');
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, branchId, debouncedSearch]);

  useEffect(() => {
    void fetchRecoveryData();
  }, [fetchRecoveryData]);

  const openTransferModal = (item: RecoveryCollectionItem) => {
    setTransferError('');
    setTransferTarget(item);
    const defaultRecoveryBranch =
      branches.find((b) => /recovery/i.test(b.name))?.id ||
      branches.find((b) => /head\s*office/i.test(b.name))?.id ||
      item.currentBranchId ||
      branches[0]?.id ||
      '';
    setTransferToBranchId(defaultRecoveryBranch);
    setTransferCollectorId(item.assignedCollectorUserId || '');
    setTransferResponsibleParty(item.thirdPartyName || '');
    setTransferThirdPartyInsurer(item.thirdPartyPolicyDetails || '');
    setTransferAmount(String(item.recoverableAmountETB || 0));
    setTransferNote('');
  };

  const openCollectModal = (item: RecoveryCollectionItem) => {
    setCollectError('');
    setCollectTarget(item);
    setPaymentAmount('');
    setPaymentDate(todayIso);
    setReceiptRef('');
    setCollectRecoverableAmount(String(item.recoverableAmountETB || 0));
    setCollectResponsibleParty(item.thirdPartyName || '');
    setCollectStatus(
      item.collectionStatus === 'Settled'
        ? 'Settled'
        : item.collectionStatus === 'In Collection'
        ? 'In Collection'
        : 'In Collection'
    );
    setCollectNote('');
  };

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget || transferSubmitting) return;
    if (!transferToBranchId) {
      setTransferError('Select a target branch for the transfer.');
      return;
    }
    setTransferSubmitting(true);
    setTransferError('');
    try {
      const res = await fetch(
        `/api/portal/recovery-collection/${encodeURIComponent(
          transferTarget.referenceNumber
        )}/transfer`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            toBranchId: transferToBranchId,
            assignedCollectorUserId: transferCollectorId || undefined,
            responsibleParty: transferResponsibleParty.trim() || undefined,
            thirdPartyInsurer: transferThirdPartyInsurer.trim() || undefined,
            amountETB: Number(transferAmount) || 0,
            note: transferNote.trim() || undefined,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setTransferError(body?.error || 'Unable to transfer claim.');
        return;
      }
      const targetBranchName =
        branches.find((b) => b.id === transferToBranchId)?.name ||
        'selected branch';
      setActionSuccess(
        `Claim ${
          transferTarget.claimNumber || transferTarget.referenceNumber
        } transferred to ${targetBranchName} for Recovery Collection.`
      );
      setTransferTarget(null);
      await fetchRecoveryData();
      if (onRefreshWorkspace) {
        await onRefreshWorkspace();
      }
    } catch {
      setTransferError('Network error while transferring Recovery Collection case.');
    } finally {
      setTransferSubmitting(false);
    }
  };

  const handleSubmitCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget || collectSubmitting) return;
    const paid = Number(paymentAmount) || 0;
    if (paid < 0) {
      setCollectError('Payment amount cannot be negative.');
      return;
    }
    setCollectSubmitting(true);
    setCollectError('');
    try {
      const res = await fetch(
        `/api/portal/recovery-collection/${encodeURIComponent(
          collectTarget.referenceNumber
        )}/collect`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            paymentAmountETB: paid,
            paymentDate,
            receiptRef: receiptRef.trim() || undefined,
            amountETB: Number(collectRecoverableAmount) || 0,
            responsibleParty: collectResponsibleParty.trim() || undefined,
            status: collectStatus,
            note: collectNote.trim() || undefined,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setCollectError(body?.error || 'Unable to save collection update.');
        return;
      }
      setActionSuccess(
        `Updated Recovery Collection for ${
          collectTarget.claimNumber || collectTarget.referenceNumber
        }${paid > 0 ? ` (${formatEtb(paid)} recorded)` : ''}.`
      );
      setCollectTarget(null);
      await fetchRecoveryData();
      if (onRefreshWorkspace) {
        await onRefreshWorkspace();
      }
    } catch {
      setCollectError('Network error while recording collection.');
    } finally {
      setCollectSubmitting(false);
    }
  };

  const handleExportExcel = async () => {
    if (!data || exporting) return;
    setExporting(true);
    try {
      const rows = data.items.map((item) => ({
        claimNo: item.claimNumber || item.referenceNumber,
        referenceNumber: item.referenceNumber,
        originBranch: `${item.originBranchName} (${item.originBranchCode})`,
        currentBranch: `${item.currentBranchName} (${item.currentBranchCode})`,
        plateNumber: item.plateNumber || '',
        insuredName: item.insuredName || '',
        thirdPartyName: item.thirdPartyName || '',
        accountableParty: item.accountableParty,
        settlement: `${item.settlementLabel}${
          item.settledDate ? ` (${item.settledDate})` : ''
        }`,
        transferStatus: item.transferred ? 'Transferred' : 'Ready for Transfer',
        assignedCollector: item.assignedCollectorName || '',
        collectionStatus: item.collectionStatus,
        recoverableETB: String(item.recoverableAmountETB),
        collectedETB: String(item.collectedAmountETB),
        outstandingETB: String(item.outstandingAmountETB),
      }));
      await exportRowsToXlsx(
        `mcms-recovery-collection-${todayIso}.xlsx`,
        'Recovery Collection',
        [
          { key: 'claimNo', header: 'Claim / Ref No.', width: 20 },
          { key: 'referenceNumber', header: 'Reference No.', width: 18 },
          { key: 'originBranch', header: 'Origin Branch', width: 24 },
          { key: 'currentBranch', header: 'Current Branch', width: 24 },
          { key: 'plateNumber', header: 'Plate Number', width: 14 },
          { key: 'insuredName', header: 'Insured Name', width: 24 },
          { key: 'thirdPartyName', header: 'Accountable Third Party', width: 24 },
          { key: 'accountableParty', header: 'Police Report Liability', width: 18 },
          { key: 'settlement', header: 'Claim Settlement', width: 24 },
          { key: 'transferStatus', header: 'Transfer Status', width: 18 },
          { key: 'assignedCollector', header: 'Recovery Collector', width: 22 },
          { key: 'collectionStatus', header: 'Collection Status', width: 16 },
          { key: 'recoverableETB', header: 'Recoverable (ETB)', width: 16 },
          { key: 'collectedETB', header: 'Collected (ETB)', width: 16 },
          { key: 'outstandingETB', header: 'Outstanding (ETB)', width: 16 },
        ],
        rows
      );
    } finally {
      setExporting(false);
    }
  };

  const items = data?.items || [];
  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage]);

  const hasMultipleBranches = (data?.availableBranches.length || 0) > 1;
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
              Recovery Collection — Settled Third-Party Accountable Claims
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>{data?.scopeLabel || 'Loading recovery scope...'}</span>
              <span aria-hidden="true">·</span>
              <span>Settled Claims with Accountable Party: Third Party</span>
              <span aria-hidden="true">·</span>
              <span>{user.roles.join(', ')}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchRecoveryData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-700 ${
                  loading ? 'animate-spin' : ''
                }`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={!data || data.items.length === 0 || exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d1b2a] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting...' : 'Export Excel'}
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-50/70 px-6 py-3.5">
          <div
            role="group"
            aria-label="Filter by recovery collection status"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All Cases' },
                { id: 'ready_for_transfer', label: 'Ready for Transfer' },
                { id: 'transferred', label: 'Transferred' },
                { id: 'in_collection', label: 'In Collection' },
                { id: 'settled', label: 'Settled' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {hasMultipleBranches && (
            <select
              aria-label="Filter by branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
            >
              <option value="All">
                All Branches ({data?.availableBranches.length || 0})
              </option>
              {data?.availableBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search claim no, ref, plate, insured, third party, collector, branch..."
              aria-label="Search recovery collection claims"
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchInput('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-xs text-rose-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchRecoveryData()}
            className="rounded-md border border-rose-300 bg-white px-3 py-1 font-medium text-rose-800 hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs text-emerald-900"
        >
          <span>{actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess('')}
            aria-label="Dismiss message"
            className="rounded p-0.5 text-emerald-800 hover:bg-emerald-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column Summary Strip */}
      <section
        aria-label="Recovery Collection Summary"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 lg:grid-cols-4">
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-slate-600">
              Settled Third-Party Claims
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {loading && !summary ? '—' : summary?.totalCases ?? 0}
            </p>
            <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
              {summary?.readyForTransferCount ?? 0} ready for transfer ·{' '}
              {(summary?.transferredOpenCount ?? 0) +
                (summary?.inCollectionCount ?? 0) +
                (summary?.settledCount ?? 0)}{' '}
              transferred
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-slate-600">
              Total Recoverable
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {loading && !summary
                ? '—'
                : formatEtb(summary?.totalRecoverableETB ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Settled repair &amp; invoice totals
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-slate-600">
              Total Collected
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-800">
              {loading && !summary
                ? '—'
                : formatEtb(summary?.totalCollectedETB ?? 0)}
            </p>
            <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
              {summary?.settledCount ?? 0} recovery cases settled
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-xs font-medium text-slate-600">
              Outstanding Balance
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-700">
              {loading && !summary
                ? '—'
                : formatEtb(summary?.totalOutstandingETB ?? 0)}
            </p>
            <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
              {summary?.inCollectionCount ?? 0} actively in collection
            </p>
          </div>
        </div>
      </section>

      {/* Recovery Collection Register */}
      <section
        aria-label="Recovery Collection Claim Register"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-3.5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Settled Claims with Accountable Third Party (
              <span className="font-mono tabular-nums">{items.length}</span>)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Transfer settled third-party accountable claims to Recovery Collection branches or collectors, and record recovered payments.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">
                  Claim / Police Ref
                </th>
                <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">
                  Branch &amp; Transfer Custody
                </th>
                <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">
                  Insured &amp; Third Party
                </th>
                <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">
                  Settlement
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Recoverable / Collected
                </th>
                <th scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">
                  Status
                </th>
                <th
                  scope="col"
                  className="px-5 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading && !data ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-5 py-3">
                      <div className="h-3.5 w-32 rounded bg-slate-200" />
                    </td>
                    <td className="px-3 py-3">
                      <div className="h-3.5 w-36 rounded bg-slate-200" />
                    </td>
                    <td className="px-3 py-3">
                      <div className="h-3.5 w-40 rounded bg-slate-200" />
                    </td>
                    <td className="px-3 py-3">
                      <div className="h-3.5 w-24 rounded bg-slate-200" />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="ml-auto h-3.5 w-24 rounded bg-slate-200" />
                    </td>
                    <td className="px-3 py-3">
                      <div className="h-3.5 w-20 rounded bg-slate-200" />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="ml-auto h-3.5 w-28 rounded bg-slate-200" />
                    </td>
                  </tr>
                ))
              ) : paginatedItems.length > 0 ? (
                paginatedItems.map((item) => {
                  const isBranchTransferred =
                    item.transferred &&
                    item.currentBranchId !== item.originBranchId;
                  return (
                    <tr
                      key={item.referenceNumber}
                      className="hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3 whitespace-nowrap">
                        <p className="font-mono tabular-nums font-semibold text-slate-900">
                          {item.claimNumber || item.referenceNumber}
                        </p>
                        <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                          {item.claimNumber ? `${item.referenceNumber} · ` : ''}
                          Accountable: {item.accountableParty}
                          {item.policeReportNo ? ` · PR ${item.policeReportNo}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-900">
                          {isBranchTransferred
                            ? `${item.originBranchName} → ${item.currentBranchName}`
                            : item.currentBranchName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {item.assignedCollectorName
                            ? `Collector: ${item.assignedCollectorName}`
                            : item.transferred
                            ? `Transferred${
                                item.transferredByName
                                  ? ` by ${item.transferredByName}`
                                  : ''
                              }`
                            : `${item.originBranchCode} · Not yet transferred`}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-slate-900">
                          <span className="font-mono font-semibold">
                            {item.plateNumber || '—'}
                          </span>
                          <span aria-hidden="true" className="mx-1.5 text-slate-400">
                            ·
                          </span>
                          <span>{item.insuredName}</span>
                        </p>
                        <p className="mt-0.5 max-w-[240px] truncate text-[11px] text-slate-500">
                          3rd Party: {item.thirdPartyName}
                          {item.thirdPartyPolicyDetails
                            ? ` · ${item.thirdPartyPolicyDetails}`
                            : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <p className="font-medium text-slate-900">
                          {item.settlementLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                          {item.settledDate
                            ? `${item.settledDate} (${formatEcDate(
                                item.settledDate,
                                { includeIso: false }
                              )})`
                            : item.claimStatus}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap font-mono tabular-nums">
                        <p className="font-semibold text-slate-900">
                          {formatEtb(item.recoverableAmountETB)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Paid{' '}
                          <span className="font-semibold text-emerald-800">
                            {formatEtb(item.collectedAmountETB)}
                          </span>{' '}
                          · Bal{' '}
                          <span className="font-semibold text-amber-700">
                            {formatEtb(item.outstandingAmountETB)}
                          </span>
                        </p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            item.collectionStatus === 'Settled'
                              ? 'text-emerald-800'
                              : item.collectionStatus === 'In Collection'
                              ? 'text-sky-800'
                              : item.collectionStatus === 'Open'
                              ? 'text-slate-900'
                              : 'text-amber-700'
                          }`}
                        >
                          {item.collectionStatus === 'Open'
                            ? 'Transferred · Open'
                            : item.collectionStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {item.canTransfer && (
                            <button
                              type="button"
                              onClick={() => openTransferModal(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <ArrowRightLeft className="h-3 w-3 text-[#0d1b2a]" />
                              {item.transferred ? 'Re-Transfer' : 'Transfer'}
                            </button>
                          )}
                          {item.canCollect && (
                            <button
                              type="button"
                              onClick={() => openCollectModal(item)}
                              className="inline-flex items-center gap-1 rounded-md bg-[var(--mcms-btn-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                            >
                              <Banknote className="h-3 w-3" />
                              Collect
                            </button>
                          )}
                          {item.canInspectInClaimsPanel && onInspectClaim && (
                            <button
                              type="button"
                              onClick={() =>
                                onInspectClaim(item.referenceNumber)
                              }
                              className="text-[11px] font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0"
                            >
                              Inspect
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-10 text-center text-xs text-slate-500"
                  >
                    No settled claims with Accountable Party = Third Party match
                    the active filters. When a claim reaches Vehicle Released,
                    Claim Closed, or Approved Joint Invoice with a Third-Party
                    accountable Traffic Police Report, it appears here for
                    Recovery Collection transfer.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Page {safePage} of {totalPages} ({items.length} cases)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Transfer Recovery Case Modal */}
      {transferTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-recovery-title"
          >
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <div>
                  <h3
                    id="transfer-recovery-title"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    Transfer to Recovery Collection
                  </h3>
                  <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-500">
                    {transferTarget.claimNumber || transferTarget.referenceNumber}{' '}
                    · {transferTarget.plateNumber} · Origin:{' '}
                    {transferTarget.originBranchName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTransferTarget(null)}
                  disabled={transferSubmitting}
                  aria-label="Close transfer modal"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitTransfer} className="space-y-4 p-6">
                {transferError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                    {transferError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Target Branch / Recovery Unit *
                  </label>
                  <select
                    required
                    value={transferToBranchId}
                    onChange={(e) => setTransferToBranchId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="">Select target branch...</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Assign Recovery Collector (Optional)
                  </label>
                  <select
                    value={transferCollectorId}
                    onChange={(e) => setTransferCollectorId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="">Unassigned (Branch Pool)</option>
                    {data?.collectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} — {c.roles.join(', ')}
                        {c.branchName ? ` (${c.branchName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Accountable Third Party
                    </label>
                    <input
                      type="text"
                      value={transferResponsibleParty}
                      onChange={(e) =>
                        setTransferResponsibleParty(e.target.value)
                      }
                      placeholder="Third-party owner / driver name"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Recoverable Amount (ETB)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Third-Party Insurer / Policy Details
                  </label>
                  <input
                    type="text"
                    value={transferThirdPartyInsurer}
                    onChange={(e) =>
                      setTransferThirdPartyInsurer(e.target.value)
                    }
                    placeholder="Insurer name, policy number, or plate reference"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Transfer Handover Note
                  </label>
                  <textarea
                    rows={2}
                    value={transferNote}
                    onChange={(e) => setTransferNote(e.target.value)}
                    placeholder="Add settlement documents, demand letter reference, or transfer note..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                {transferTarget.transferHistory.length > 0 && (
                  <div className="border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold text-slate-700">
                      Previous Transfers ({transferTarget.transferHistory.length})
                    </p>
                    <ul className="mt-2 space-y-1.5 text-[11px] text-slate-600">
                      {transferTarget.transferHistory.slice(0, 4).map((h) => (
                        <li
                          key={h.id}
                          className="border-b border-slate-100 pb-1.5 last:border-b-0"
                        >
                          <span className="font-medium text-slate-800">
                            {h.fromBranchName} → {h.toBranchName}
                          </span>
                          {h.assignedCollectorName
                            ? ` · Collector: ${h.assignedCollectorName}`
                            : ''}{' '}
                          · {h.transferredByName} ·{' '}
                          <span className="font-mono tabular-nums">
                            {h.transferredAt}
                          </span>
                          {h.note ? ` · "${h.note}"` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => setTransferTarget(null)}
                    disabled={transferSubmitting}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={transferSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d1b2a] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    {transferSubmitting ? 'Transferring...' : 'Confirm Transfer'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Record Collection / Update Modal */}
      {collectTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="collect-recovery-title"
          >
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <div>
                  <h3
                    id="collect-recovery-title"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    Record Recovery Collection
                  </h3>
                  <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-500">
                    {collectTarget.claimNumber || collectTarget.referenceNumber}{' '}
                    · Recoverable: {formatEtb(collectTarget.recoverableAmountETB)}{' '}
                    · Collected: {formatEtb(collectTarget.collectedAmountETB)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCollectTarget(null)}
                  disabled={collectSubmitting}
                  aria-label="Close collection modal"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitCollect} className="space-y-4 p-6">
                {collectError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                    {collectError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      New Payment Collected (ETB)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder="0"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Receipt / Bank Reference
                    </label>
                    <input
                      type="text"
                      value={receiptRef}
                      onChange={(e) => setReceiptRef(e.target.value)}
                      placeholder="e.g. REC-2026-0412"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Collection Status
                    </label>
                    <select
                      value={collectStatus}
                      onChange={(e) =>
                        setCollectStatus(
                          e.target.value as 'Open' | 'In Collection' | 'Settled'
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    >
                      <option value="Open">Open</option>
                      <option value="In Collection">In Collection</option>
                      <option value="Settled">Settled</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Accountable Third Party
                    </label>
                    <input
                      type="text"
                      value={collectResponsibleParty}
                      onChange={(e) =>
                        setCollectResponsibleParty(e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Total Recoverable (ETB)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={collectRecoverableAmount}
                      onChange={(e) =>
                        setCollectRecoverableAmount(e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Collection Note
                  </label>
                  <textarea
                    rows={2}
                    value={collectNote}
                    onChange={(e) => setCollectNote(e.target.value)}
                    placeholder="Record payer details, subrogation agreement, or follow-up note..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                {collectTarget.collectionHistory.length > 0 && (
                  <div className="border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold text-slate-700">
                      Recorded Payments ({collectTarget.collectionHistory.length})
                    </p>
                    <ul className="mt-2 space-y-1.5 text-[11px] text-slate-600">
                      {collectTarget.collectionHistory.slice(0, 5).map((p) => (
                        <li
                          key={p.id}
                          className="border-b border-slate-100 pb-1.5 last:border-b-0"
                        >
                          <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                            {formatEtb(p.amountETB)}
                          </span>{' '}
                          on{' '}
                          <span className="font-mono tabular-nums">
                            {p.paymentDate}
                          </span>
                          {p.receiptRef ? ` · Ref: ${p.receiptRef}` : ''} ·{' '}
                          {p.recordedByName}
                          {p.note ? ` · "${p.note}"` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => setCollectTarget(null)}
                    disabled={collectSubmitting}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={collectSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    {collectSubmitting ? 'Saving...' : 'Save Collection'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
