import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  DailyReportClaimItem,
  DailyReportDrivableFilter,
  DailyReportMetricKey,
  DailyReportResponse,
  PortalUserPublic,
  ReportPeriodType,
} from '../types/portal';
import { getClaimStatusDuration } from '../utils/claimStatusDuration';
import { formatEcDate } from '../utils/ethiopianCalendar';
import { exportRowsToXlsx } from '../utils/excelImport';

interface DailyReportPanelProps {
  token: string;
  user: PortalUserPublic;
  period?: ReportPeriodType;
  onPeriodChange?: (period: ReportPeriodType) => void;
  onInspectClaim?: (referenceNumber: string) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getIsoWeekRange(anchorIso: string): { fromDate: string; toDate: string } {
  const safeAnchor = /^\d{4}-\d{2}-\d{2}$/.test(anchorIso)
    ? anchorIso
    : new Date().toISOString().slice(0, 10);
  const d = new Date(`${safeAnchor}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - offset);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    fromDate: monday.toISOString().slice(0, 10),
    toDate: sunday.toISOString().slice(0, 10),
  };
}

function shiftIsoDays(iso: string, deltaDays: number): string {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? iso
    : new Date().toISOString().slice(0, 10);
  const d = new Date(`${safe}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function getMonthRange(ym: string): { fromDate: string; toDate: string } {
  const [yStr, mStr] = /^\d{4}-\d{2}$/.test(ym)
    ? ym.split('-')
    : new Date().toISOString().slice(0, 7).split('-');
  const y = Number(yStr);
  const m = Math.min(12, Math.max(1, Number(mStr)));
  const fromDate = `${y}-${pad2(m)}-01`;
  const toDate = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { fromDate, toDate };
}

function getQuarterRange(
  year: number,
  quarter: number
): { fromDate: string; toDate: string } {
  const safeQ = Math.min(4, Math.max(1, quarter));
  const startMonth = (safeQ - 1) * 3 + 1;
  const fromDate = `${year}-${pad2(startMonth)}-01`;
  const toDate = new Date(Date.UTC(year, startMonth + 2, 0))
    .toISOString()
    .slice(0, 10);
  return { fromDate, toDate };
}

export function DailyReportPanel({
  token,
  user,
  period,
  onPeriodChange,
  onInspectClaim,
}: DailyReportPanelProps) {
  const { language: lang, t } = useLanguage();
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const currentYear = Number(todayIso.slice(0, 4));
  const currentMonth = todayIso.slice(0, 7);
  const currentQuarter = Math.floor((Number(todayIso.slice(5, 7)) - 1) / 3) + 1;

  const [internalPeriod, setInternalPeriod] = useState<ReportPeriodType>(
    period || 'daily'
  );
  const activePeriod: ReportPeriodType = period ?? internalPeriod;

  const handleSelectPeriod = (next: ReportPeriodType) => {
    setInternalPeriod(next);
    onPeriodChange?.(next);
  };

  // Period-specific controls
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [weekAnchorDate, setWeekAnchorDate] = useState<string>(todayIso);
  const [monthValue, setMonthValue] = useState<string>(currentMonth);
  const [quarterYear, setQuarterYear] = useState<number>(currentYear);
  const [quarterNum, setQuarterNum] = useState<number>(currentQuarter);
  const [yearValue, setYearValue] = useState<number>(currentYear);
  const [customFromDate, setCustomFromDate] = useState<string>(
    `${currentMonth}-01`
  );
  const [customToDate, setCustomToDate] = useState<string>(todayIso);

  const [drivableFilter, setDrivableFilter] =
    useState<DailyReportDrivableFilter>('all');
  const [branchId, setBranchId] = useState<string>('All');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [activeMetric, setActiveMetric] =
    useState<DailyReportMetricKey>('all');
  const [showAllDays, setShowAllDays] = useState<boolean>(false);
  const [claimsPage, setClaimsPage] = useState<number>(1);

  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [exporting, setExporting] = useState<boolean>(false);

  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear + 1; y >= currentYear - 6; y -= 1) {
      years.push(y);
    }
    return years;
  }, [currentYear]);

  const activeRange = useMemo<{
    fromDate: string;
    toDate: string;
    dateParam?: string;
  }>(() => {
    if (activePeriod === 'daily') {
      return {
        fromDate: selectedDate,
        toDate: selectedDate,
        dateParam: selectedDate,
      };
    }
    if (activePeriod === 'weekly') {
      const { fromDate, toDate } = getIsoWeekRange(weekAnchorDate);
      return { fromDate, toDate, dateParam: weekAnchorDate };
    }
    if (activePeriod === 'monthly') {
      const { fromDate, toDate } = getMonthRange(monthValue);
      return { fromDate, toDate, dateParam: monthValue };
    }
    if (activePeriod === 'quarterly') {
      const { fromDate, toDate } = getQuarterRange(quarterYear, quarterNum);
      return { fromDate, toDate };
    }
    if (activePeriod === 'yearly') {
      return {
        fromDate: `${yearValue}-01-01`,
        toDate: `${yearValue}-12-31`,
        dateParam: String(yearValue),
      };
    }
    // custom ("From – To")
    const f = customFromDate || customToDate || todayIso;
    const to = customToDate || customFromDate || todayIso;
    return f <= to
      ? { fromDate: f, toDate: to }
      : { fromDate: to, toDate: f };
  }, [
    activePeriod,
    selectedDate,
    weekAnchorDate,
    monthValue,
    quarterYear,
    quarterNum,
    yearValue,
    customFromDate,
    customToDate,
    todayIso,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setClaimsPage(1);
  }, [
    activePeriod,
    activeRange.fromDate,
    activeRange.toDate,
    drivableFilter,
    branchId,
    debouncedSearch,
    activeMetric,
  ]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('period', activePeriod);
      if (activeRange.dateParam !== undefined) {
        params.set('date', activeRange.dateParam);
      }
      if (activeRange.fromDate) {
        params.set('fromDate', activeRange.fromDate);
      }
      if (activeRange.toDate) {
        params.set('toDate', activeRange.toDate);
      }
      params.set('drivable', drivableFilter);
      params.set('branchId', branchId);
      if (debouncedSearch) {
        params.set('search', debouncedSearch);
      }

      const res = await fetch(`/api/portal/reports/daily?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Unable to load operations report.');
      } else {
        setReport(data as DailyReportResponse);
      }
    } catch {
      setError('Network error while loading the operations report.');
    } finally {
      setLoading(false);
    }
  }, [
    token,
    activePeriod,
    activeRange.dateParam,
    activeRange.fromDate,
    activeRange.toDate,
    drivableFilter,
    branchId,
    debouncedSearch,
  ]);

  useEffect(() => {
    void fetchReport();
  }, [fetchReport]);

  const periodOptions: Array<{ id: ReportPeriodType; label: string }> = [
    { id: 'daily', label: t.workspace.nav.reportDaily },
    { id: 'weekly', label: t.workspace.nav.reportWeekly },
    { id: 'monthly', label: t.workspace.nav.reportMonthly },
    { id: 'quarterly', label: t.workspace.nav.reportQuarterly },
    { id: 'yearly', label: t.workspace.nav.reportYearly },
    { id: 'custom', label: t.workspace.nav.reportFromTo },
  ];

  const activePeriodLabel =
    periodOptions.find((opt) => opt.id === activePeriod)?.label ||
    t.workspace.nav.reportDaily;

  const periodMetricPrefix: Record<ReportPeriodType, string> = {
    daily: 'Daily',
    weekly: 'Weekly',
    monthly: 'Monthly',
    quarterly: 'Quarterly',
    yearly: 'Yearly',
    custom: 'Period',
  };
  const prefix = periodMetricPrefix[activePeriod];

  const metricLabels: Record<DailyReportMetricKey, string> = {
    all: 'All Matching Claims',
    notifications: `${prefix} Notifications`,
    towing: `${prefix} Towing Requests`,
    handovers: `${prefix} Handovers`,
    assessments: `${prefix} Assessment Requests`,
    preliminary: `${prefix} Preliminary Reports Submitted`,
    released: `${prefix} Released Vehicles`,
    recovery_center: 'Vehicles in Recovery Center',
    active_claims: 'Active Claims',
  };

  const hasBoundedDates = Boolean(activeRange.fromDate || activeRange.toDate);

  const filteredDrilldownClaims = useMemo<DailyReportClaimItem[]>(() => {
    if (!report) return [];
    if (activeMetric === 'all') {
      if (!hasBoundedDates) return report.matchingClaims;
      const withPeriodActivity = report.matchingClaims.filter((c) =>
        c.matchedMetrics.some(
          (m) =>
            m === 'notifications' ||
            m === 'towing' ||
            m === 'handovers' ||
            m === 'assessments' ||
            m === 'preliminary' ||
            m === 'released'
        )
      );
      return withPeriodActivity.length > 0
        ? withPeriodActivity
        : report.matchingClaims;
    }
    return report.matchingClaims.filter((c) =>
      c.matchedMetrics.includes(activeMetric)
    );
  }, [report, activeMetric, hasBoundedDates]);

  const pageSize = 12;
  const totalPages = Math.max(
    1,
    Math.ceil(filteredDrilldownClaims.length / pageSize)
  );
  const safePage = Math.min(claimsPage, totalPages);
  const paginatedClaims = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDrilldownClaims.slice(start, start + pageSize);
  }, [filteredDrilldownClaims, safePage]);

  const visibleDaySeries = useMemo(() => {
    if (!report) return [];
    return showAllDays ? report.dailySeries : report.dailySeries.slice(0, 7);
  }, [report, showAllDays]);

  const rangeDisplayText = useMemo(() => {
    const from = report?.fromDate ?? activeRange.fromDate;
    const to = report?.toDate ?? activeRange.toDate;
    if (!from && !to) return 'All Dates Combined';
    if (from && to && from === to) {
      return `${from} GC (${formatEcDate(from, { includeIso: false })})`;
    }
    if (from && to) {
      return `${from} → ${to} GC (${formatEcDate(from, {
        includeIso: false,
      })} → ${formatEcDate(to, { includeIso: false })})`;
    }
    return from || to;
  }, [report?.fromDate, report?.toDate, activeRange.fromDate, activeRange.toDate]);

  const handleExportExcel = async () => {
    if (!report || exporting) return;
    setExporting(true);
    try {
      const fromTag = report.fromDate || 'all';
      const toTag = report.toDate || 'dates';
      const dateTag =
        fromTag === toTag ? fromTag : `${fromTag}_to_${toTag}`;
      const drivableTag =
        drivableFilter === 'all'
          ? 'all-vehicles'
          : drivableFilter === 'non_drivable'
          ? 'non-drivable'
          : 'drivable';
      const rows = report.byBranch.map((b) => ({
        branchCode: b.branchCode,
        branchName: b.branchName,
        region: b.region,
        dailyNotifications: String(b.dailyNotifications),
        dailyTowingRequests: String(b.dailyTowingRequests),
        dailyHandovers: String(b.dailyHandovers),
        dailyAssessmentRequests: String(b.dailyAssessmentRequests),
        dailyPreliminaryReports: String(b.dailyPreliminaryReports),
        dailyReleasedVehicles: String(b.dailyReleasedVehicles),
        totalInRecoveryCenter: String(b.totalInRecoveryCenter),
        totalActiveClaims: String(b.totalActiveClaims),
        drivableCount: String(b.drivableCount),
        nonDrivableCount: String(b.nonDrivableCount),
      }));
      rows.push({
        branchCode: 'TOTAL',
        branchName: `${report.scopeLabel} (${activePeriodLabel}: ${
          report.fromDate
            ? report.fromDate === report.toDate
              ? report.fromDate
              : `${report.fromDate} to ${report.toDate}`
            : 'All Dates'
        })`,
        region: drivableTag,
        dailyNotifications: String(report.summary.dailyNotifications),
        dailyTowingRequests: String(report.summary.dailyTowingRequests),
        dailyHandovers: String(report.summary.dailyHandovers),
        dailyAssessmentRequests: String(report.summary.dailyAssessmentRequests),
        dailyPreliminaryReports: String(report.summary.dailyPreliminaryReports),
        dailyReleasedVehicles: String(report.summary.dailyReleasedVehicles),
        totalInRecoveryCenter: String(report.summary.totalInRecoveryCenter),
        totalActiveClaims: String(report.summary.totalActiveClaims),
        drivableCount: String(
          report.byBranch.reduce((acc, row) => acc + row.drivableCount, 0)
        ),
        nonDrivableCount: String(
          report.byBranch.reduce((acc, row) => acc + row.nonDrivableCount, 0)
        ),
      });

      await exportRowsToXlsx(
        `mcms-${activePeriod}-report-${dateTag}-${drivableTag}.xlsx`,
        `${prefix} Branch Report`,
        [
          { key: 'branchCode', header: 'Branch Code', width: 14 },
          { key: 'branchName', header: 'Branch Name', width: 32 },
          { key: 'region', header: 'Region', width: 18 },
          {
            key: 'dailyNotifications',
            header: `${prefix} Notifications`,
            width: 18,
          },
          {
            key: 'dailyTowingRequests',
            header: `${prefix} Towing Req.`,
            width: 18,
          },
          {
            key: 'dailyHandovers',
            header: `${prefix} Handovers`,
            width: 16,
          },
          {
            key: 'dailyAssessmentRequests',
            header: `${prefix} Assessment Req.`,
            width: 20,
          },
          {
            key: 'dailyPreliminaryReports',
            header: `${prefix} Prelim. Reports`,
            width: 20,
          },
          {
            key: 'dailyReleasedVehicles',
            header: `${prefix} Released Veh.`,
            width: 18,
          },
          {
            key: 'totalInRecoveryCenter',
            header: 'In Recovery Center',
            width: 18,
          },
          { key: 'totalActiveClaims', header: 'Active Claims', width: 15 },
          { key: 'drivableCount', header: 'Drivable Claims', width: 15 },
          {
            key: 'nonDrivableCount',
            header: 'Non-Drivable Claims',
            width: 18,
          },
        ],
        rows
      );
    } finally {
      setExporting(false);
    }
  };

  const eventSubtext =
    activePeriod === 'daily'
      ? selectedDate
        ? 'On selected date'
        : 'Across all dates'
      : `In selected ${
          activePeriod === 'custom' ? 'date range' : activePeriod.replace(/ly$/, '')
        }`;

  const metricTiles: Array<{
    key: DailyReportMetricKey;
    label: string;
    value: number;
    sublabel: string;
    accentText: string;
  }> = [
    {
      key: 'notifications',
      label: `${prefix} Notifications`,
      value: report?.summary.dailyNotifications ?? 0,
      sublabel: hasBoundedDates ? `Claims notified · ${eventSubtext}` : 'Total across all days',
      accentText: 'text-emerald-800',
    },
    {
      key: 'towing',
      label: `${prefix} Towing Requests`,
      value: report?.summary.dailyTowingRequests ?? 0,
      sublabel: hasBoundedDates ? `Requested · ${eventSubtext}` : 'Total towing requests',
      accentText: 'text-slate-900',
    },
    {
      key: 'handovers',
      label: `${prefix} Handovers`,
      value: report?.summary.dailyHandovers ?? 0,
      sublabel: hasBoundedDates ? `Vehicles received · ${eventSubtext}` : 'Total handover receipts',
      accentText: 'text-slate-900',
    },
    {
      key: 'assessments',
      label: `${prefix} Assessment Requests`,
      value: report?.summary.dailyAssessmentRequests ?? 0,
      sublabel: hasBoundedDates ? `Initiated · ${eventSubtext}` : 'Total assessment requests',
      accentText: 'text-slate-900',
    },
    {
      key: 'preliminary',
      label: `${prefix} Preliminary Reports`,
      value: report?.summary.dailyPreliminaryReports ?? 0,
      sublabel: hasBoundedDates ? `Submitted · ${eventSubtext}` : 'Total preliminary reports',
      accentText: 'text-slate-900',
    },
    {
      key: 'released',
      label: `${prefix} Released Vehicles`,
      value: report?.summary.dailyReleasedVehicles ?? 0,
      sublabel: hasBoundedDates ? `Released · ${eventSubtext}` : 'Total vehicles released',
      accentText: 'text-emerald-800',
    },
    {
      key: 'recovery_center',
      label: 'Vehicles in Recovery Center',
      value: report?.summary.totalInRecoveryCenter ?? 0,
      sublabel: 'Current yard custody (unreleased)',
      accentText: 'text-amber-700',
    },
    {
      key: 'active_claims',
      label: 'Total Active Claims',
      value: report?.summary.totalActiveClaims ?? 0,
      sublabel: 'Open & in-progress claims',
      accentText: 'text-slate-900',
    },
  ];

  const hasMultipleBranches = (report?.availableBranches.length || 0) > 1;

  return (
    <div className="space-y-6">
      {/* Top Toolbar & Scope Header */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
              {activePeriodLabel} — Operations &amp; Recovery Center Report
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>{report?.scopeLabel || 'Loading report scope...'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{rangeDisplayText}</span>
              <span aria-hidden="true">·</span>
              <span>{user.roles.join(', ')}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchReport()}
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
              disabled={!report || exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d1b2a] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting...' : 'Export Excel'}
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-50/70 px-6 py-3.5">
          {/* Report Period Dropdown */}
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-600">
              {t.workspace.nav.reportGroup}:
            </span>
            <select
              aria-label={t.workspace.nav.reportGroup}
              value={activePeriod}
              onChange={(e) =>
                handleSelectPeriod(e.target.value as ReportPeriodType)
              }
              className="bg-transparent font-semibold text-slate-900 focus:outline-none"
            >
              {periodOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Period-Specific Date / Range Inputs */}
          {activePeriod === 'daily' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                <input
                  type="date"
                  aria-label="Report date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
                />
              </label>
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayIso)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedDate === todayIso
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedDate === ''
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Days
                </button>
              </div>
            </div>
          )}

          {activePeriod === 'weekly' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous week"
                onClick={() =>
                  setWeekAnchorDate((prev) => shiftIsoDays(prev, -7))
                }
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                <input
                  type="date"
                  aria-label="Week anchor date"
                  value={weekAnchorDate}
                  onChange={(e) =>
                    setWeekAnchorDate(e.target.value || todayIso)
                  }
                  className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
                />
              </label>
              <button
                type="button"
                aria-label="Next week"
                onClick={() =>
                  setWeekAnchorDate((prev) => shiftIsoDays(prev, 7))
                }
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setWeekAnchorDate(todayIso)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                This Week
              </button>
            </div>
          )}

          {activePeriod === 'monthly' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                <input
                  type="month"
                  aria-label="Report month"
                  value={monthValue}
                  onChange={(e) =>
                    setMonthValue(e.target.value || currentMonth)
                  }
                  className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => setMonthValue(currentMonth)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                This Month
              </button>
            </div>
          )}

          {activePeriod === 'quarterly' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Quarter year"
                value={quarterYear}
                onChange={(e) => setQuarterYear(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                aria-label="Quarter"
                value={quarterNum}
                onChange={(e) => setQuarterNum(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
              >
                <option value={1}>Q1 (Jan – Mar)</option>
                <option value={2}>Q2 (Apr – Jun)</option>
                <option value={3}>Q3 (Jul – Sep)</option>
                <option value={4}>Q4 (Oct – Dec)</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setQuarterYear(currentYear);
                  setQuarterNum(currentQuarter);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                This Quarter
              </button>
            </div>
          )}

          {activePeriod === 'yearly' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Report year"
                value={yearValue}
                onChange={(e) => setYearValue(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setYearValue(currentYear)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                This Year
              </button>
            </div>
          )}

          {activePeriod === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">
                <span className="font-semibold text-slate-600">From</span>
                <input
                  type="date"
                  aria-label="From date"
                  value={customFromDate}
                  onChange={(e) => setCustomFromDate(e.target.value)}
                  className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
                />
              </label>
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700">
                <span className="font-semibold text-slate-600">To</span>
                <input
                  type="date"
                  aria-label="To date"
                  value={customToDate}
                  onChange={(e) => setCustomToDate(e.target.value)}
                  className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
                />
              </label>
            </div>
          )}

          {/* Drivable vs Non-Drivable Filter */}
          <div
            role="group"
            aria-label="Filter by vehicle drivable status"
            className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All Vehicles' },
                { id: 'drivable', label: 'Drivable' },
                { id: 'non_drivable', label: 'Non-Drivable' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDrivableFilter(opt.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  drivableFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Branch Dropdown (when multiple branches are in scope) */}
          {hasMultipleBranches && (
            <select
              aria-label="Filter by branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-700 focus:outline-none"
            >
              <option value="All">
                All Branches ({report?.availableBranches.length || 0})
              </option>
              {report?.availableBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          )}

          {/* Search Input */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search branch, claim no, ref, plate, insured, drivable..."
              aria-label="Search report by claim, plate, branch, or drivable status"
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
            onClick={() => void fetchReport()}
            className="rounded-md border border-rose-300 bg-white px-3 py-1 font-medium text-rose-800 hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 8 KPI Summary Grid (Click any tile to drill down) */}
      <section
        aria-label="Report Metrics Summary"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Key Operational Counts
            </h3>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span className="text-slate-500">
              Click any metric below to filter the claim register
            </span>
          </div>
          {activeMetric !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveMetric('all')}
              className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
            >
              Show All Claims
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 lg:grid-cols-4">
          {metricTiles.map((tile) => {
            const isSelected = activeMetric === tile.key;
            return (
              <button
                key={tile.key}
                type="button"
                onClick={() =>
                  setActiveMetric((prev) =>
                    prev === tile.key ? 'all' : tile.key
                  )
                }
                className={`px-5 py-4 text-left transition-colors ${
                  isSelected
                    ? 'bg-emerald-50/70'
                    : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                <p className="text-xs font-medium text-slate-600">
                  {tile.label}
                </p>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono text-2xl font-bold tabular-nums ${tile.accentText}`}
                  >
                    {loading && !report ? '—' : tile.value}
                  </span>
                  {isSelected && (
                    <span className="text-[11px] font-semibold text-emerald-800">
                      Filtered
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {tile.sublabel}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Report Grouped by Branch */}
      <section
        aria-label="Report Grouped by Branch"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-3.5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              {activePeriodLabel} Grouped by Branch ({report?.byBranch.length ?? 0})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {report?.scopeMode === 'all_branches'
                ? 'Company-wide branch breakdown visible to Recovery / Technic Center Management, Directors, and Audit.'
                : 'Branch-level operational breakdown scoped to your assigned branch.'}
            </p>
          </div>
          {branchId !== 'All' && (
            <button
              type="button"
              onClick={() => setBranchId('All')}
              className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
            >
              Reset Branch Filter
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">
                  Branch
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Notifications
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Towing Req.
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Handovers
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Assessment Req.
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Prelim. Reports
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Released Veh.
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-right font-semibold whitespace-nowrap"
                >
                  In Recovery Ctr
                </th>
                <th
                  scope="col"
                  className="px-5 py-3 text-right font-semibold whitespace-nowrap"
                >
                  Active Claims
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading && !report ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-5 py-3">
                      <div className="h-3.5 w-36 rounded bg-slate-200" />
                    </td>
                    {Array.from({ length: 8 }).map((__, colIdx) => (
                      <td key={colIdx} className="px-3 py-3 text-right">
                        <div className="ml-auto h-3.5 w-8 rounded bg-slate-200" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : report && report.byBranch.length > 0 ? (
                report.byBranch.map((row) => {
                  const isSelectedBranch = branchId === row.branchId;
                  return (
                    <tr
                      key={row.branchId}
                      onClick={() => {
                        if (hasMultipleBranches) {
                          setBranchId(isSelectedBranch ? 'All' : row.branchId);
                        }
                      }}
                      className={`${
                        hasMultipleBranches ? 'cursor-pointer' : ''
                      } ${
                        isSelectedBranch
                          ? 'bg-emerald-50/70'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">
                          {row.branchName}
                        </p>
                        <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                          {row.branchCode} · {row.region}
                          {row.isOwnBranch ? ' · Own Branch' : ''} ·{' '}
                          {row.drivableCount} drivable / {row.nonDrivableCount}{' '}
                          non-drivable
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {row.dailyNotifications}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyTowingRequests}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyHandovers}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyAssessmentRequests}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                        {row.dailyPreliminaryReports}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {row.dailyReleasedVehicles}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                        {row.totalInRecoveryCenter}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {row.totalActiveClaims}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={9}
                    className="px-6 py-8 text-center text-xs text-slate-500"
                  >
                    No branch records match the current filters. Clear the search
                    query or switch Drivable status to view all records.
                  </td>
                </tr>
              )}
            </tbody>
            {report && report.byBranch.length > 0 && (
              <tfoot className="border-t border-slate-300 bg-slate-50 text-xs font-bold text-slate-900">
                <tr>
                  <td className="px-5 py-3">
                    Grand Total ({report.byBranch.length}{' '}
                    {report.byBranch.length === 1 ? 'Branch' : 'Branches'})
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-emerald-800">
                    {report.summary.dailyNotifications}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {report.summary.dailyTowingRequests}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {report.summary.dailyHandovers}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {report.summary.dailyAssessmentRequests}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {report.summary.dailyPreliminaryReports}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-emerald-800">
                    {report.summary.dailyReleasedVehicles}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-amber-700">
                    {report.summary.totalInRecoveryCenter}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">
                    {report.summary.totalActiveClaims}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Daily Activity Trend Table */}
      <section
        aria-label="Daily Activity Breakdown by Date"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-3.5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Daily Activity Log by Date
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Day-by-day summary across the active branch and drivable filter. Select any day to drill down to that single day.
            </p>
          </div>
          {report && report.dailySeries.length > 7 && (
            <button
              type="button"
              onClick={() => setShowAllDays((prev) => !prev)}
              className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
            >
              {showAllDays
                ? 'Show Latest 7 Days'
                : `Show All ${report.dailySeries.length} Days`}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-semibold whitespace-nowrap">
                  Date (GC / EC)
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Notifications
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Towing Req.
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Handovers
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Assessment Req.
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Prelim. Reports
                </th>
                <th
                  scope="col"
                  className="px-3 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Released Veh.
                </th>
                <th
                  scope="col"
                  className="px-5 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Select
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleDaySeries.length > 0 ? (
                visibleDaySeries.map((day) => {
                  const isSelectedDay =
                    activePeriod === 'daily' && selectedDate === day.date;
                  const isToday = day.date === todayIso;
                  return (
                    <tr
                      key={day.date}
                      className={
                        isSelectedDay ? 'bg-emerald-50/70' : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className="px-5 py-2.5 whitespace-nowrap">
                        <span className="font-mono tabular-nums font-medium text-slate-900">
                          {day.date} GC
                        </span>
                        {isToday && (
                          <span className="ml-2 text-[11px] font-semibold text-emerald-800">
                            Today
                          </span>
                        )}
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatEcDate(day.date, { includeIso: false })}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {day.dailyNotifications}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {day.dailyTowingRequests}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {day.dailyHandovers}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {day.dailyAssessmentRequests}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                        {day.dailyPreliminaryReports}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {day.dailyReleasedVehicles}
                      </td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSelectedDay) {
                              setSelectedDate('');
                            } else {
                              handleSelectPeriod('daily');
                              setSelectedDate(day.date);
                            }
                          }}
                          className="text-[11px] font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
                        >
                          {isSelectedDay ? 'All Days' : 'View Day'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={8}
                    className="px-6 py-6 text-center text-xs text-slate-500"
                  >
                    No daily activity recorded within the selected period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Matching Claims Drill-Down Register */}
      <section
        aria-label="Matching Claims Drill-Down"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-3.5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              {metricLabels[activeMetric]} (
              <span className="font-mono tabular-nums">
                {filteredDrilldownClaims.length}
              </span>
              )
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Claim register matching active period, branch, search, and drivable filters.
            </p>
          </div>
          {activeMetric !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveMetric('all')}
              className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
            >
              Clear Metric Filter
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-semibold whitespace-nowrap">
                  Claim / Ref No.
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  Branch
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  Plate &amp; Insured
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  Drivable Status
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  Status &amp; Days
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold whitespace-nowrap">
                  Events / Custody
                </th>
                <th
                  scope="col"
                  className="px-5 py-2.5 text-right font-semibold whitespace-nowrap"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paginatedClaims.length > 0 ? (
                paginatedClaims.map((item) => {
                  const statusDuration = getClaimStatusDuration(
                    {
                      status: item.status,
                      submittedAt: item.submittedAt,
                      statusUpdatedAt: item.statusUpdatedAt,
                    },
                    lang
                  );
                  const eventTags: string[] = [];
                  if (item.matchedMetrics.includes('notifications')) {
                    eventTags.push('Notified');
                  }
                  if (item.matchedMetrics.includes('towing')) {
                    eventTags.push('Towing Req.');
                  }
                  if (item.matchedMetrics.includes('handovers')) {
                    eventTags.push('Handover');
                  }
                  if (item.matchedMetrics.includes('assessments')) {
                    eventTags.push('Assessment Req.');
                  }
                  if (item.matchedMetrics.includes('preliminary')) {
                    eventTags.push('Prelim. Report');
                  }
                  if (item.matchedMetrics.includes('released')) {
                    eventTags.push('Released');
                  }
                  if (item.inRecoveryCenter) {
                    eventTags.push(
                      item.recoveryYardLocation
                        ? `Recovery Ctr (${item.recoveryYardLocation})`
                        : 'In Recovery Center'
                    );
                  }

                  return (
                    <tr key={item.referenceNumber} className="hover:bg-slate-50/80">
                      <td className="px-5 py-2.5 whitespace-nowrap">
                        <p className="font-mono tabular-nums font-semibold text-slate-900">
                          {item.claimNumber || item.referenceNumber}
                        </p>
                        {item.claimNumber && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500">
                            {item.referenceNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <p className="font-medium text-slate-900">
                          {item.branchName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {item.branchCode}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono font-medium text-slate-900">
                          {item.plateNumber || '—'}
                        </p>
                        <p className="max-w-[200px] truncate text-[11px] text-slate-500">
                          {item.insuredName}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            item.drivableStatus === 'non_drivable'
                              ? 'text-amber-700'
                              : 'text-emerald-800'
                          }`}
                        >
                          {item.drivableStatus === 'non_drivable'
                            ? 'Non-Drivable'
                            : 'Drivable'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <p className="font-medium text-slate-900">
                          {item.status}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500">
                          {statusDuration.label} in status
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {eventTags.length > 0 ? (
                          <span className="text-[11px] text-slate-700">
                            {eventTags.join(' · ')}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Notified {item.notificationDate || '—'}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        {item.canInspectInClaimsPanel && onInspectClaim ? (
                          <button
                            type="button"
                            onClick={() => onInspectClaim(item.referenceNumber)}
                            className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0"
                          >
                            Inspect
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Report Summary
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-8 text-center text-xs text-slate-500"
                  >
                    No claims found for the active period, metric, branch, or
                    drivable filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Page {safePage} of {totalPages} ({filteredDrilldownClaims.length}{' '}
              claims)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setClaimsPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setClaimsPage((p) => Math.min(totalPages, p + 1))
                }
                className="rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
