import { FormEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Banknote,
  CheckCircle2,
  ExternalLink,
  Search,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import type { BranchInfo } from '../types/claim';
import type {
  ExtendedClaimRecord,
  PortalUserPublic,
  WorkOrderRecord,
} from '../types/portal';
import { useLanguage } from '../i18n/LanguageContext';
import { getVehicleDaysInGarage } from '../utils/claimStatusDuration';
import { formatDualDate } from '../utils/ethiopianCalendar';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import { hasEffectiveRole, isAuditorRole } from '../utils/roleHelpers';
import { PaginationControls, usePagination } from './PaginationControls';

export type VehicleGarageStatus = 'On Repair' | 'Released' | 'Paid';

interface VehiclesInGaragePanelProps {
  token: string;
  user: PortalUserPublic;
  claims: ExtendedClaimRecord[];
  branches: BranchInfo[];
  onInspectClaim: (claimRef: string) => void;
  onNavigateToClaims: () => void;
  onRefresh: () => Promise<void>;
}

interface GarageVehicleRow {
  rowKey: string;
  claimRef: string;
  claimNumber?: string;
  insuredName: string;
  plateNumber: string;
  vehicleMake: string;
  branchName: string;
  garageId?: string;
  garageName: string;
  workOrderId?: string;
  workOrderStatus?: string;
  repairProgressPct?: number;
  authorizedAmountETB?: number;
  status: VehicleGarageStatus;
  releasedAt?: string;
  paidAt?: string;
  paidAmountETB?: number;
  paymentRef?: string;
  paidByName?: string;
  canMarkPaid: boolean;
  daysInGarageLabel: string;
  inGarageStartDate?: string;
  isOngoingInGarage: boolean;
}

const ACTIVE_OR_DONE_WORK_ORDER_STATUSES = new Set<WorkOrderRecord['status']>([
  'Approved',
  'In Repair',
  'Completion Announced',
  'Final Inspection Passed',
  'Release Authorized',
  'Vehicle Released',
]);

function resolveWorkOrderGarageStatus(
  wo: WorkOrderRecord,
  claim: ExtendedClaimRecord
): VehicleGarageStatus {
  if (wo.paymentStatus === 'Paid') {
    return 'Paid';
  }
  const isReleased =
    wo.status === 'Vehicle Released' ||
    Boolean(wo.vehicleReleasedAt) ||
    claim.status === 'Released' ||
    claim.status === 'Closed';
  if (isReleased) {
    if (claim.status === 'Closed') {
      return 'Paid';
    }
    return 'Released';
  }
  return 'On Repair';
}

export function VehiclesInGaragePanel({
  token,
  user,
  claims,
  branches,
  onInspectClaim,
  onNavigateToClaims,
  onRefresh,
}: VehiclesInGaragePanelProps) {
  const { language } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | VehicleGarageStatus>('All');
  const [garageFilter, setGarageFilter] = useState<string>('All');
  const [paymentModalRow, setPaymentModalRow] = useState<GarageVehicleRow | null>(
    null
  );
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const canRecordPayment =
    user.portalType === 'staff' &&
    !isAuditorRole(user.roles) &&
    hasEffectiveRole(
      user.roles,
      'Claim Adjuster',
      'Claim Manager',
      'Recovery Collector',
      'Director',
      'Vice Director'
    );

  const vehicleRows = useMemo<GarageVehicleRow[]>(() => {
    const rows: GarageVehicleRow[] = [];

    for (const claim of claims) {
      const insuredName =
        resolveInsuredNames(claim.form).bilingual || claim.form.insuredName;
      const branchName =
        claim.branchName ||
        branches.find((b) => b.id === claim.form.branchId)?.name ||
        claim.form.branchId;

      const woMap = new Map<string, WorkOrderRecord>();
      if (Array.isArray(claim.workOrders)) {
        for (const wo of claim.workOrders) {
          if (wo?.id) woMap.set(wo.id, wo);
        }
      }
      if (claim.workOrder?.id && !woMap.has(claim.workOrder.id)) {
        woMap.set(claim.workOrder.id, claim.workOrder);
      }

      const eligibleWorkOrders = Array.from(woMap.values()).filter((wo) =>
        ACTIVE_OR_DONE_WORK_ORDER_STATUSES.has(wo.status)
      );

      if (eligibleWorkOrders.length > 0) {
        for (const wo of eligibleWorkOrders) {
          const garageStatus = resolveWorkOrderGarageStatus(wo, claim);
          const isStillInGarage = garageStatus === 'On Repair';
          const startDate =
            wo.commencementDate ||
            claim.recoveryReleaseRequest?.requestDate ||
            claim.bidApprovedAt ||
            claim.submittedAt;
          const endDate =
            wo.vehicleReleasedAt ||
            (garageStatus === 'Paid' ? wo.paidAt : undefined);
          const durationInfo = getVehicleDaysInGarage(
            startDate,
            endDate,
            isStillInGarage,
            language
          );
          rows.push({
            rowKey: `${claim.referenceNumber}:${wo.id}`,
            claimRef: claim.referenceNumber,
            claimNumber: claim.claimNumber,
            insuredName,
            plateNumber: claim.form.plateNumber,
            vehicleMake: claim.form.vehicleMake,
            branchName,
            garageId: wo.garageId,
            garageName: wo.garageName,
            workOrderId: wo.id,
            workOrderStatus: wo.status,
            repairProgressPct: wo.repairProgressPct,
            authorizedAmountETB: wo.authorizedAmountETB,
            status: garageStatus,
            releasedAt: wo.vehicleReleasedAt,
            paidAt: wo.paidAt,
            paidAmountETB: wo.paidAmountETB,
            paymentRef: wo.paymentRef,
            paidByName: wo.paidByName,
            canMarkPaid:
              canRecordPayment &&
              garageStatus === 'Released' &&
              wo.paymentStatus !== 'Paid',
            daysInGarageLabel: durationInfo.label,
            inGarageStartDate: durationInfo.startDate || undefined,
            isOngoingInGarage: isStillInGarage,
          });
        }
        continue;
      }

      // Fallback for Joint Dealer / Joint Invoice garage handoff without a WorkOrder record
      const fallbackGarageName =
        claim.jointInvoiceGarageSelection?.garageName ||
        claim.jointInvoice?.vendorOrDealerName ||
        (claim.assessmentType === 'Joint' ? claim.jointDealerName : undefined);
      const isInExternalGarageFlow =
        Boolean(fallbackGarageName) &&
        (claim.status === 'Pending Garage Action' ||
          claim.status === 'Pending Release' ||
          claim.status === 'Released' ||
          (claim.status === 'Closed' && Boolean(claim.jointInvoice)));

      if (isInExternalGarageFlow && fallbackGarageName) {
        const fallbackStatus: VehicleGarageStatus =
          claim.status === 'Closed'
            ? 'Paid'
            : claim.status === 'Released'
            ? 'Released'
            : 'On Repair';
        const isStillInGarage = fallbackStatus === 'On Repair';
        const startDate =
          claim.jointInvoice?.approvedAt ||
          claim.jointInvoice?.submittedAt ||
          claim.preliminaryReport?.approvedAt ||
          claim.submittedAt;
        const durationInfo = getVehicleDaysInGarage(
          startDate,
          isStillInGarage ? undefined : claim.statusUpdatedAt,
          isStillInGarage,
          language
        );
        rows.push({
          rowKey: `${claim.referenceNumber}:garage-fallback`,
          claimRef: claim.referenceNumber,
          claimNumber: claim.claimNumber,
          insuredName,
          plateNumber: claim.form.plateNumber,
          vehicleMake: claim.form.vehicleMake,
          branchName,
          garageId:
            claim.jointInvoiceGarageSelection?.garageId ||
            claim.jointInvoice?.garageId ||
            claim.jointDealerId,
          garageName: fallbackGarageName,
          authorizedAmountETB: claim.jointInvoice?.totalAmountETB,
          status: fallbackStatus,
          canMarkPaid: false,
          daysInGarageLabel: durationInfo.label,
          inGarageStartDate: durationInfo.startDate || undefined,
          isOngoingInGarage: isStillInGarage,
        });
      }
    }

    return rows;
  }, [claims, branches, canRecordPayment, language]);

  const garageOptions = useMemo(() => {
    const names = Array.from(
      new Set(vehicleRows.map((r) => r.garageName).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    return names;
  }, [vehicleRows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return vehicleRows.filter((row) => {
      if (statusFilter !== 'All' && row.status !== statusFilter) return false;
      if (garageFilter !== 'All' && row.garageName !== garageFilter) return false;
      if (!q) return true;
      const haystack = [
        row.claimNumber || '',
        row.claimRef,
        row.insuredName,
        row.plateNumber,
        row.vehicleMake,
        row.garageName,
        row.branchName,
        row.workOrderId || '',
        row.status,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [vehicleRows, statusFilter, garageFilter, searchTerm]);

  const pagination = usePagination(
    filteredRows,
    12,
    `${statusFilter}|${garageFilter}|${searchTerm}`
  );

  const counts = useMemo(() => {
    let onRepair = 0;
    let released = 0;
    let paid = 0;
    for (const r of vehicleRows) {
      if (r.status === 'On Repair') onRepair += 1;
      else if (r.status === 'Released') released += 1;
      else if (r.status === 'Paid') paid += 1;
    }
    return { total: vehicleRows.length, onRepair, released, paid };
  }, [vehicleRows]);

  useEffect(() => {
    if (!paymentModalRow) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !paymentSaving) {
        setPaymentModalRow(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paymentModalRow, paymentSaving]);

  const openPaymentModal = (row: GarageVehicleRow) => {
    setActionError('');
    setActionSuccess('');
    setPaymentModalRow(row);
    setPaymentRefInput('');
    setPaymentAmountInput(
      row.authorizedAmountETB ? String(row.authorizedAmountETB) : ''
    );
  };

  const handleSubmitPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!paymentModalRow || paymentSaving) return;
    setActionError('');
    setActionSuccess('');
    setPaymentSaving(true);
    try {
      const parsedAmt = paymentAmountInput.trim()
        ? Number(paymentAmountInput.trim())
        : undefined;
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(paymentModalRow.claimRef)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'record_garage_payment',
            payload: {
              workOrderId: paymentModalRow.workOrderId,
              paymentRef: paymentRefInput.trim() || undefined,
              ...(parsedAmt !== undefined ? { paidAmountETB: parsedAmt } : {}),
            },
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || 'Unable to record garage payment.');
        return;
      }
      const label = paymentModalRow.claimNumber || paymentModalRow.claimRef;
      setActionSuccess(
        `Garage payment recorded as Paid for ${label} (${paymentModalRow.garageName}).`
      );
      setPaymentModalRow(null);
      await onRefresh();
    } catch {
      setActionError('Network error recording garage payment.');
    } finally {
      setPaymentSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Vehicles</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {counts.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">On Repair</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-700">
            {counts.onRepair}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Released</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-sky-800">
            {counts.released}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Paid</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-800">
            {counts.paid}
          </p>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
        >
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <span>{actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess('')}
            className="text-emerald-800 hover:underline font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Vehicle Registry Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Vehicles in Garage ({filteredRows.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Track vehicles currently on repair, released from repair garages, and settled with payment.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
              {(['All', 'On Repair', 'Released', 'Paid'] as const).map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>

            {garageOptions.length > 0 && (
              <select
                aria-label="Filter by garage"
                value={garageFilter}
                onChange={(e) => setGarageFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              >
                <option value="All">All Garages ({garageOptions.length})</option>
                {garageOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search claim no., insured, plate, or garage..."
                className="w-64 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              {vehicleRows.length === 0
                ? 'No vehicles currently in garage workflow'
                : 'No vehicles match your current filters'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {vehicleRows.length === 0
                ? 'Vehicles appear here once a repair work order is approved for an assigned garage.'
                : 'Try clearing the search query or switching the status filter.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {(searchTerm.trim() ||
                statusFilter !== 'All' ||
                garageFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('All');
                    setGarageFilter('All');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateToClaims}
                className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap"
              >
                Open Claims &amp; Workflow
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">
                    Claim Number
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Insured Name
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">
                    Plate No.
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Garage Name
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">
                    Days in Garage
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagination.paginatedItems.map((row) => (
                  <tr
                    key={row.rowKey}
                    className="transition-colors hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                      <p className="font-semibold text-slate-900">
                        {row.claimNumber || row.claimRef}
                      </p>
                      {row.claimNumber && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {row.claimRef}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{row.insuredName}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {row.branchName}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono font-semibold tabular-nums text-slate-900">
                        {row.plateNumber}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {row.vehicleMake}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{row.garageName}</p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                        {row.workOrderId ? `${row.workOrderId}` : ''}
                        {typeof row.repairProgressPct === 'number'
                          ? `${row.workOrderId ? ' · ' : ''}${row.repairProgressPct}%`
                          : ''}
                        {typeof row.authorizedAmountETB === 'number'
                          ? ` · ${row.authorizedAmountETB.toLocaleString()} ETB`
                          : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono font-semibold tabular-nums text-slate-900">
                        {row.daysInGarageLabel}
                      </p>
                      {row.inGarageStartDate && (
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {formatDualDate(row.inGarageStartDate.slice(0, 10), {
                            compact: true,
                          })}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          row.status === 'Paid'
                            ? 'text-emerald-800'
                            : row.status === 'Released'
                            ? 'text-sky-800'
                            : 'text-amber-700'
                        }`}
                      >
                        {row.status === 'Paid' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : row.status === 'Released' ? (
                          <Truck className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Wrench className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{row.status}</span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                        {row.status === 'Paid' && row.paidAt
                          ? `${formatDualDate(row.paidAt.slice(0, 10), {
                              compact: true,
                            })}${row.paymentRef ? ` · ${row.paymentRef}` : ''}`
                          : row.status === 'Released' && row.releasedAt
                          ? formatDualDate(row.releasedAt.slice(0, 10), {
                              compact: true,
                            })
                          : row.workOrderStatus || 'Active Repair'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {row.canMarkPaid && (
                          <button
                            type="button"
                            onClick={() => openPaymentModal(row)}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--mcms-btn-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            Mark Paid
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInspectClaim(row.claimRef)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationControls
          currentPage={pagination.currentPage}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="vehicles"
        />
      </div>

      {/* Record Garage Payment Modal */}
      {paymentModalRow &&
        createPortal(
          <div
            className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-garage-payment-title"
            onClick={() => {
              if (!paymentSaving) setPaymentModalRow(null);
            }}
          >
            <div
              className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3
                    id="record-garage-payment-title"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    Record Garage Payment (Paid)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Confirm settlement payment for the released vehicle repair.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={paymentSaving}
                  onClick={() => setPaymentModalRow(null)}
                  aria-label="Close payment dialog"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1 text-xs text-slate-700 border-b border-slate-200 pb-3">
                <p className="font-mono font-semibold text-slate-900">
                  {paymentModalRow.claimNumber || paymentModalRow.claimRef} ·{' '}
                  {paymentModalRow.plateNumber}
                </p>
                <p>
                  {paymentModalRow.insuredName} · {paymentModalRow.garageName}
                </p>
              </div>

              <form onSubmit={handleSubmitPayment} className="space-y-4">
                <div>
                  <label
                    htmlFor="garage-paid-amount"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Paid Amount (ETB)
                  </label>
                  <input
                    id="garage-paid-amount"
                    type="number"
                    step="0.01"
                    min="1"
                    value={paymentAmountInput}
                    onChange={(e) => setPaymentAmountInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="garage-payment-ref"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Payment Reference / Voucher No. (Optional)
                  </label>
                  <input
                    id="garage-payment-ref"
                    type="text"
                    maxLength={80}
                    value={paymentRefInput}
                    onChange={(e) => setPaymentRefInput(e.target.value)}
                    placeholder="e.g. PV-2026-0412"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    disabled={paymentSaving}
                    onClick={() => setPaymentModalRow(null)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={paymentSaving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {paymentSaving ? 'Saving...' : 'Confirm Paid'}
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
