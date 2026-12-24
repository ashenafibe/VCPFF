import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  DailyReportDrivableFilter,
  DailyReportResponse,
  ExtendedClaimRecord,
  PortalUserPublic,
} from '../types/portal';
import { formatEcDate } from '../utils/ethiopianCalendar';

interface DailyClaimsReportCardProps {
  token?: string;
  user: PortalUserPublic;
  claims: ExtendedClaimRecord[];
  branches: BranchInfo[];
  selectedBranchId?: string;
  selectedDate?: string;
  onFilterBranch?: (branchId: string) => void;
  onFilterDate?: (dateStr: string) => void;
  onOpenFullReport?: () => void;
}

export function DailyClaimsReportCard({
  token,
  user,
  claims,
  branches,
  selectedBranchId = 'All',
  selectedDate,
  onFilterBranch,
  onFilterDate,
  onOpenFullReport,
}: DailyClaimsReportCardProps) {
  const todayDate = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [expanded, setExpanded] = useState(true);
  const [localDateFilter, setLocalDateFilter] = useState(todayDate);
  const [drivableFilter, setDrivableFilter] =
    useState<DailyReportDrivableFilter>('all');
  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const activeDateFilter =
    selectedDate !== undefined ? selectedDate : localDateFilter;
  const setDateFilter = (val: string) => {
    if (onFilterDate) {
      onFilterDate(val);
    } else {
      setLocalDateFilter(val);
    }
  };

  useEffect(() => {
    if (!token || user.portalType !== 'staff') return;
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    params.set('date', activeDateFilter);
    params.set('drivable', drivableFilter);
    params.set('branchId', selectedBranchId || 'All');

    fetch(`/api/portal/reports/daily?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as DailyReportResponse;
      })
      .then((data) => {
        if (!cancelled && data) {
          setReport(data);
        }
      })
      .catch(() => {
        // fallback computed client-side below if needed
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, user.portalType, activeDateFilter, drivableFilter, selectedBranchId, claims.length]);

  const ownBranch = useMemo(
    () => (user.branchId ? branches.find((b) => b.id === user.branchId) : undefined),
    [branches, user.branchId]
  );

  const summary = report?.summary;
  const byBranch = report?.byBranch || [];
  const scopeLabel =
    report?.scopeLabel ||
    (ownBranch ? `${ownBranch.name} (${ownBranch.code})` : 'Branch Report');

  return (
    <section
      aria-label="Daily Operations Summary"
      className="rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Daily Operations &amp; Notifications Summary
            </h3>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span className="text-slate-600">{scopeLabel}</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily notifications, towing, handovers, assessments, preliminary reports, releases, and Recovery Center totals grouped by branch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter summary by drivable status"
            className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'drivable', label: 'Drivable' },
                { id: 'non_drivable', label: 'Non-Drivable' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDrivableFilter(opt.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  drivableFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700">
            <Calendar className="h-3.5 w-3.5 text-[#0d1b2a]" />
            <input
              type="date"
              aria-label="Filter daily report by date"
              value={activeDateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none"
            />
          </label>

          {activeDateFilter !== todayDate && (
            <button
              type="button"
              onClick={() => setDateFilter(todayDate)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Today
            </button>
          )}

          {activeDateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              All Days
            </button>
          )}

          {onOpenFullReport && (
            <button
              type="button"
              onClick={onOpenFullReport}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0d1b2a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Full Report
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-[#0d1b2a]" />
                Hide
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-[#0d1b2a]" />
                Expand
              </>
            )}
          </button>
        </div>
      </div>

      {/* 8 Key Operational KPIs */}
      <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 sm:grid-cols-4">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Daily Notifications
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-800">
            {loading && !summary ? '—' : summary?.dailyNotifications ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Daily Towing Req.
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {loading && !summary ? '—' : summary?.dailyTowingRequests ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Daily Handovers
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {loading && !summary ? '—' : summary?.dailyHandovers ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Daily Assessment Req.
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {loading && !summary ? '—' : summary?.dailyAssessmentRequests ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Daily Prelim. Reports
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {loading && !summary ? '—' : summary?.dailyPreliminaryReports ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Daily Released Veh.
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-800">
            {loading && !summary ? '—' : summary?.dailyReleasedVehicles ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Vehicles in Recovery Ctr
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-700">
            {loading && !summary ? '—' : summary?.totalInRecoveryCenter ?? 0}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500">
            Total Active Claims
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {loading && !summary ? '—' : summary?.totalActiveClaims ?? 0}
          </p>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 px-5 py-2.5 text-[11px] text-slate-600">
            <span>
              Grouped by Branch ({byBranch.length}) ·{' '}
              {activeDateFilter
                ? `${activeDateFilter} GC (${formatEcDate(activeDateFilter, {
                    includeIso: false,
                  })})`
                : 'All Dates Combined'}
            </span>
            {onFilterBranch && selectedBranchId !== 'All' && (
              <button
                type="button"
                onClick={() => onFilterBranch('All')}
                className="font-medium text-emerald-800 hover:underline"
              >
                Show All Branches
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-semibold whitespace-nowrap">
                    Branch
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Notif.
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Towing
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Handover
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Assess.
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Prelim.
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Released
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Recovery Ctr
                  </th>
                  <th scope="col" className="px-5 py-2.5 text-right font-semibold whitespace-nowrap">
                    Active
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {byBranch.length > 0 ? (
                  byBranch.map((row) => (
                    <tr
                      key={row.branchId}
                      onClick={() => {
                        if (onFilterBranch) {
                          onFilterBranch(
                            selectedBranchId === row.branchId ? 'All' : row.branchId
                          );
                        }
                      }}
                      className={`${onFilterBranch ? 'cursor-pointer' : ''} ${
                        selectedBranchId === row.branchId
                          ? 'bg-emerald-50/70'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-5 py-2.5">
                        <span className="font-semibold text-slate-900">
                          {row.branchName}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          {row.branchCode}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {row.dailyNotifications}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyTowingRequests}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyHandovers}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyAssessmentRequests}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyPreliminaryReports}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {row.dailyReleasedVehicles}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-amber-700">
                        {row.totalInRecoveryCenter}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                        {row.totalActiveClaims}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-5 py-6 text-center text-xs text-slate-500"
                    >
                      {loading
                        ? 'Loading daily branch metrics...'
                        : 'No branch data available.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
