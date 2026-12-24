import { useState } from 'react';
import { Car, Truck } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { DrivableStatus } from '../types/claim';
import { SiteBrandingSettings } from '../types/portal';

interface WorkflowAndNoticeSectionProps {
  branding?: SiteBrandingSettings;
  onSelectPathAndNotify: (path: DrivableStatus) => void;
}

export function WorkflowAndNoticeSection({
  branding,
  onSelectPathAndNotify,
}: WorkflowAndNoticeSectionProps) {
  const { t } = useLanguage();
  const [activePath, setActivePath] = useState<DrivableStatus>('drivable');
  const [imgErrDrivable, setImgErrDrivable] = useState(false);
  const [imgErrTowing, setImgErrTowing] = useState(false);

  const steps =
    activePath === 'drivable'
      ? t.workflow.drivableSteps
      : t.workflow.nonDrivableSteps;

  return (
    <section
      id="policyholder-guide"
      className="no-print border-b border-slate-200 bg-slate-50 py-16 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-6">
        {/* Part 1: Official MCS Dear Policy Holder Notice */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-xs font-medium text-emerald-800">
              {t.workflow.section1Tag}
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
              {t.workflow.section1Title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {t.workflow.section1DescPrefix}{' '}
              {branding?.organizationName || 'MCS'} {t.workflow.section1DescSuffix}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:col-span-8">
            {t.workflow.directives.map((item) => (
              <div
                key={item.number}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
              >
                <div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-emerald-800">
                    {item.number}
                  </span>
                  <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    {item.subtitle}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {item.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Part 2: Drivable vs Non-Drivable Workflow Routing */}
        <div className="mt-16 border-t border-slate-200 pt-16">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium text-emerald-800">
                {t.workflow.section2Tag}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
                {t.workflow.section2Title}
              </h2>
            </div>

            {/* Interactive Segmented Control */}
            <div
              role="tablist"
              aria-label="Vehicle drivable workflow selector"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activePath === 'drivable'}
                onClick={() => setActivePath('drivable')}
                className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activePath === 'drivable'
                    ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Car className={`h-4 w-4 ${activePath === 'drivable' ? '' : 'text-[#0d1b2a]'}`} />
                {t.workflow.drivableTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activePath === 'non_drivable'}
                onClick={() => setActivePath('non_drivable')}
                className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activePath === 'non_drivable'
                    ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Truck className={`h-4 w-4 ${activePath === 'non_drivable' ? '' : 'text-[#0d1b2a]'}`} />
                {t.workflow.nonDrivableTab}
              </button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Editorial Visual Panel */}
            <div className="lg:col-span-5">
              <div className="flex h-full flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  {activePath === 'drivable' ? (
                    !imgErrDrivable ? (
                      <img
                        src="/src/assets/images/inspection_surveyor_1795700393810.jpg"
                        alt="Insurance surveyor inspecting a drivable vehicle inside an assessment bay"
                        referrerPolicy="no-referrer"
                        onError={() => setImgErrDrivable(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-slate-100 p-6 text-[#0d1b2a]">
                        <Car className="h-10 w-10" />
                      </div>
                    )
                  ) : !imgErrTowing ? (
                    <img
                      src="/src/assets/images/towing_recovery_1795700393305.jpg"
                      alt="Flatbed roadside assistance truck loading a non-drivable vehicle"
                      referrerPolicy="no-referrer"
                      onError={() => setImgErrTowing(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-slate-100 p-6 text-[#0d1b2a]">
                      <Truck className="h-10 w-10" />
                    </div>
                  )}
                </div>

                <div className="p-6">
                  <p className="text-xs font-medium text-emerald-800">
                    {activePath === 'drivable'
                      ? t.workflow.drivableRouteTag
                      : t.workflow.nonDrivableRouteTag}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
                    {activePath === 'drivable'
                      ? t.workflow.drivableRouteTitle
                      : t.workflow.nonDrivableRouteTitle}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {activePath === 'drivable'
                      ? t.workflow.drivableRouteDesc
                      : t.workflow.nonDrivableRouteDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectPathAndNotify(activePath)}
                    className="mt-5 inline-flex items-center rounded-lg border border-emerald-800 px-4 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
                  >
                    {activePath === 'drivable'
                      ? t.workflow.notifyDrivableCta
                      : t.workflow.notifyTowingCta}
                  </button>
                </div>
              </div>
            </div>

            {/* 6-Stage Sequence List */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {steps.map((s) => (
                <div
                  key={s.step}
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold tabular-nums text-emerald-800">
                      {t.workflow.stagePrefix}
                      {s.step}
                    </span>
                    <span className="truncate">{s.role}</span>
                  </div>
                  <h4 className="mt-2 font-display text-base font-semibold text-slate-900">
                    {s.title}
                  </h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {s.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
