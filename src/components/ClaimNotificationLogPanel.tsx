import { useMemo, useState } from 'react';
import { Bell, ExternalLink, Search } from 'lucide-react';
import { BranchInfo, NotificationDeliveryEvent } from '../types/claim';
import { ExtendedClaimRecord, PortalUserPublic } from '../types/portal';
import { extractNotificationDate } from '../utils/branchHelpers';
import { getClaimStatusDuration, type ClaimStatusDurationInfo } from '../utils/claimStatusDuration';
import { formatEcDate, formatTimestampWithEc } from '../utils/ethiopianCalendar';
import { useLanguage } from '../i18n/LanguageContext';

interface ClaimNotificationLogPanelProps {
  user: PortalUserPublic;
  claims: ExtendedClaimRecord[];
  branches: BranchInfo[];
  onInspectClaim?: (referenceNumber: string) => void;
}

interface FlattenedNotificationRow {
  claimRef: string;
  claimNumber?: string;
  branchId: string;
  branchName: string;
  plateNumber: string;
  insuredName: string;
  claimStatus: string;
  statusDuration: ClaimStatusDurationInfo;
  notif: NotificationDeliveryEvent;
  dateKey: string;
}

export function ClaimNotificationLogPanel({
  user,
  claims,
  branches,
  onInspectClaim,
}: ClaimNotificationLogPanelProps) {
  const { language } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [channelFilter, setChannelFilter] = useState<'All' | 'In-App' | 'SMS' | 'Email'>('All');
  const [dateFilter, setDateFilter] = useState('');

  const rows = useMemo<FlattenedNotificationRow[]>(() => {
    const collected: FlattenedNotificationRow[] = [];
    for (const claim of claims) {
      const items = claim.notifications || [];
      const statusDuration = getClaimStatusDuration(claim, language);
      for (const notif of items) {
        collected.push({
          claimRef: claim.referenceNumber,
          claimNumber: claim.claimNumber,
          branchId: claim.form.branchId,
          branchName: claim.branchName,
          plateNumber: claim.form.plateNumber,
          insuredName: claim.form.insuredName,
          claimStatus: claim.status,
          statusDuration,
          notif,
          dateKey: extractNotificationDate(notif.timestamp) || '',
        });
      }
    }
    return collected.sort((a, b) =>
      b.notif.timestamp.localeCompare(a.notif.timestamp)
    );
  }, [claims, language]);

  const branchOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of rows) {
      if (row.branchId && !seen.has(row.branchId)) {
        const matched = branches.find((b) => b.id === row.branchId);
        seen.set(row.branchId, matched?.name || row.branchName || row.branchId);
      }
    }
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [rows, branches]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter((row) => {
      if (branchFilter !== 'All' && row.branchId !== branchFilter) return false;
      if (channelFilter !== 'All' && row.notif.channel !== channelFilter) return false;
      if (dateFilter && row.dateKey !== dateFilter) return false;
      if (q) {
        const haystack = [
          row.claimRef,
          row.claimNumber || '',
          row.plateNumber,
          row.insuredName,
          row.branchName,
          row.notif.eventTitle,
          row.notif.message,
          row.notif.channel,
          row.notif.status,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [rows, branchFilter, channelFilter, dateFilter, searchTerm]);

  const channelCounts = useMemo(() => {
    let inApp = 0;
    let sms = 0;
    let email = 0;
    for (const row of rows) {
      if (row.notif.channel === 'In-App') inApp += 1;
      else if (row.notif.channel === 'SMS') sms += 1;
      else if (row.notif.channel === 'Email') email += 1;
    }
    return { inApp, sms, email };
  }, [rows]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() || branchFilter !== 'All' || channelFilter !== 'All' || dateFilter
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#0d1b2a]" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Claim Notification Log
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Restricted audit and oversight log for Auditors, Directors, and Vice Directors ({user.roles.join(', ')}). Displays system delivery events recorded across authorized branch claims.
            </p>
          </div>
          <div className="text-right font-mono text-xs tabular-nums text-slate-600">
            <span>{filteredRows.length}</span>
            {filteredRows.length !== rows.length ? ` of ${rows.length}` : ''} Events
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Total Notification Events</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {rows.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Audited Claims</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {claims.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">In-App Notifications</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-800">
              {channelCounts.inApp}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">SMS &amp; Email Dispatches</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
              {channelCounts.sms + channelCounts.email}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#0d1b2a]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ref, claim no., plate, insured, or notification text..."
              aria-label="Search claim notification log"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter notifications by branch"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            >
              <option value="All">All Scoped Branches</option>
              {branchOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={channelFilter}
              onChange={(e) =>
                setChannelFilter(e.target.value as 'All' | 'In-App' | 'SMS' | 'Email')
              }
              aria-label="Filter notifications by channel"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            >
              <option value="All">All Channels</option>
              <option value="In-App">In-App</option>
              <option value="SMS">SMS</option>
              <option value="Email">Email</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter notifications by date"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
            {dateFilter && formatEcDate(dateFilter) && (
              <p className="mt-1 text-[11px] font-medium text-emerald-800">
                {formatEcDate(dateFilter)}
              </p>
            )}
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setBranchFilter('All');
                setChannelFilter('All');
                setDateFilter('');
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear Filters
            </button>
          </div>
        )}
      </div>

      {/* Notification Log Entries */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filteredRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No claim notification log entries match the selected filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredRows.map((row) => (
              <div
                key={`${row.claimRef}-${row.notif.id}`}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold tabular-nums text-emerald-900">
                      {row.claimRef}
                    </span>
                    {row.claimNumber && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-800">
                          {row.claimNumber}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{row.branchName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{row.plateNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{row.insuredName}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      title={
                        row.statusDuration.enteredAt
                          ? `In "${row.claimStatus}" since ${row.statusDuration.enteredAt}`
                          : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums whitespace-nowrap ${row.statusDuration.toneClass}`}
                    >
                      <span>{row.claimStatus}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{row.statusDuration.label}</span>
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm font-semibold text-slate-900">
                    {row.notif.eventTitle}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    {row.notif.message}
                  </p>
                </div>

                <div className="flex shrink-0 flex-row items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-2">
                  <div className="text-left sm:text-right">
                    <p className="text-xs font-medium text-slate-700">
                      {row.notif.channel} · {row.notif.status}
                    </p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                      {formatTimestampWithEc(row.notif.timestamp)}
                    </p>
                  </div>

                  {onInspectClaim && (
                    <button
                      type="button"
                      onClick={() => onInspectClaim(row.claimRef)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Claim
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
