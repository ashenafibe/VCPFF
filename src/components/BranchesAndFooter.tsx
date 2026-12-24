import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { BranchInfo } from '../types/claim';
import { SiteBrandingSettings } from '../types/portal';
import { PaginationControls, usePagination } from './PaginationControls';

interface BranchesAndFooterProps {
  branding: SiteBrandingSettings;
  branches?: BranchInfo[];
  onSelectBranchAndNotify: (branchId: string) => void;
  onOpenPortal: (portalType: 'staff' | 'garage' | 'client') => void;
}

export function BranchesAndFooter({
  branding,
  branches = [],
  onSelectBranchAndNotify,
  onOpenPortal,
}: BranchesAndFooterProps) {
  const { t } = useLanguage();
  const [regionFilter, setRegionFilter] = useState<'All' | 'Addis Ababa' | 'Regional'>('All');
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [branding.logoDataUrl]);

  const filteredBranches =
    regionFilter === 'All'
      ? branches
      : branches.filter((b) => b.region === regionFilter);

  const branchPagination = usePagination(filteredBranches, 8, regionFilter);

  const regionLabel = (region: 'All' | 'Addis Ababa' | 'Regional') => {
    if (region === 'All') return t.branches.allTab;
    if (region === 'Addis Ababa') return t.branches.addisTab;
    return t.branches.regionalTab;
  };

  return (
    <>
      <section id="branches" className="no-print bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium text-emerald-800">
                {t.branches.sectionTag}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
                {t.branches.sectionTitle}
              </h2>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 self-start">
              {(['All', 'Addis Ababa', 'Regional'] as const).map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setRegionFilter(region)}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    regionFilter === region
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {regionLabel(region)}
                </button>
              ))}
            </div>
          </div>

          {filteredBranches.length === 0 ? (
            <div className="mt-10 rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
              <p className="text-sm font-medium text-slate-800">
                {t.branches.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {t.branches.emptyDesc}
              </p>
            </div>
          ) : (
            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {branchPagination.paginatedItems.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-5"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono font-semibold text-emerald-800">
                      {branch.code}
                    </span>
                    <span>
                      {branch.region === 'Addis Ababa'
                        ? t.branches.addisTab
                        : branch.region === 'Regional'
                        ? t.branches.regionalTab
                        : branch.region}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                    {branch.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {branch.amharicName}
                  </p>
                  {branch.parentBranchId && (
                    <p className="mt-1 text-xs text-slate-500">
                      {t.branches.parentLabel}{' '}
                      {branches.find((p) => p.id === branch.parentBranchId)?.name ||
                        branch.parentBranchId}
                    </p>
                  )}
                  <p className="mt-3 text-xs leading-relaxed text-slate-600">
                    {branch.address}
                  </p>
                  <p className="mt-2 font-mono text-xs tabular-nums text-slate-700">
                    {t.branches.telLabel} {branch.phone}
                  </p>
                  {branch.fax && (
                    <p className="font-mono text-xs tabular-nums text-slate-500">
                      {t.branches.faxLabel} {branch.fax}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-500 truncate">
                    {branch.email}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectBranchAndNotify(branch.id)}
                  className="mt-5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-emerald-800 hover:text-emerald-800 whitespace-nowrap shrink-0"
                >
                  {t.branches.notifyBranchBtn}
                </button>
              </div>
              ))}
            </div>
          )}
          {filteredBranches.length > 8 && (
            <PaginationControls
              currentPage={branchPagination.currentPage}
              pageSize={branchPagination.pageSize}
              totalItems={branchPagination.totalItems}
              onPageChange={branchPagination.setPage}
              onPageSizeChange={branchPagination.setPageSize}
              itemLabel="branches"
              pageSizeOptions={[4, 8, 12, 24]}
              className="mt-6 rounded-xl border border-slate-200"
            />
          )}
        </div>
      </section>

      <footer className="no-print border-t border-slate-200 bg-slate-50 py-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            {branding.logoDataUrl && !logoError && (
              <img
                src={branding.logoDataUrl}
                alt={branding.logoAlt || branding.footerHeadline}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-9 w-auto max-w-[140px] object-contain shrink-0"
              />
            )}
            <div>
              {branding.organizationNameAmharic?.trim() && (
                <p className="text-xs font-semibold text-slate-800">
                  {branding.organizationNameAmharic.trim()}
                </p>
              )}
              <p className="font-display text-base font-bold text-slate-900">
                {branding.footerHeadline}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {branding.footerContactLine}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {branding.footerCopyright}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
            <a href="#policyholder-guide" className="hover:text-slate-900">
              {t.branches.footerNotice}
            </a>
            <a href="#notify-form" className="hover:text-slate-900">
              {t.branches.footerForm}
            </a>
            <a href="#track-claim" className="hover:text-slate-900">
              {t.branches.footerTrack}
            </a>
            <button
              type="button"
              onClick={() => onOpenPortal('client')}
              className="hover:text-slate-900"
            >
              {t.branches.footerClientKey}
            </button>
            <button
              type="button"
              onClick={() => onOpenPortal('staff')}
              className="hover:text-slate-900"
            >
              {t.branches.footerStaffLogin}
            </button>
            <button
              type="button"
              onClick={() => onOpenPortal('garage')}
              className="hover:text-slate-900"
            >
              {t.branches.footerGarageLogin}
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
