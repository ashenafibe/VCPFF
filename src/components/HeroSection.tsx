import { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { SiteBrandingSettings } from '../types/portal';

interface HeroSectionProps {
  branding?: SiteBrandingSettings;
  onStartNotification: () => void;
  onTrackClaim: () => void;
}

export function HeroSection({
  branding,
  onStartNotification,
  onTrackClaim,
}: HeroSectionProps) {
  const { t } = useLanguage();
  const [imgError, setImgError] = useState(false);

  return (
    <section id="top" className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-6 py-12 lg:py-20">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Argument Column */}
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-sm font-medium text-emerald-800">
                {branding?.organizationName || 'MCS'}
                {branding?.organizationNameAmharic?.trim()
                  ? ` · ${branding.organizationNameAmharic.trim()}`
                  : ''}{' '}
                · {t.hero.systemLabel}
              </p>

              <h1 className="mt-4 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-slate-900 [text-wrap:balance]">
                {t.hero.headline}
              </h1>

              <p className="mt-4 font-sans text-base leading-relaxed text-slate-600 max-w-xl">
                {t.hero.description}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onStartNotification}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-6 py-3 text-sm font-semibold text-[var(--mcms-btn-text)] transition-all hover:brightness-90 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mcms-btn-bg)]"
                >
                  {t.hero.startNotification}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onTrackClaim}
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  {t.hero.trackExistingClaim}
                </button>
              </div>
            </div>

            <div className="mt-10 border-t border-slate-200 pt-6 text-xs text-slate-500">
              <span>{t.hero.headOfficeLabel}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>
                {branding?.organizationName || 'MCS'}
                {branding?.organizationNameAmharic?.trim()
                  ? ` (${branding.organizationNameAmharic.trim()})`
                  : ''}
              </span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{t.hero.clientPortalIntake}</span>
            </div>
          </div>

          {/* Right 16:9 Media Column */}
          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {!imgError ? (
                <img
                  src="/src/assets/images/hero_motor_claims_1795700391860.jpg"
                  alt="MCS motor claims assessment pavilion with parked sedan"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover lg:h-full"
                />
              ) : (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-emerald-50 p-8 text-center">
                  <ShieldCheck className="h-12 w-12 text-[#0d1b2a]" />
                  <p className="mt-3 font-display text-lg font-semibold text-slate-900">
                    {t.hero.mediaFallbackTitle}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {t.hero.mediaFallbackSubtitle}
                  </p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6">
                <p className="text-xs font-medium text-emerald-200">
                  {t.hero.overlayTag}
                </p>
                <p className="mt-1 text-sm font-medium text-white">
                  {t.hero.overlayText}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Proof & Intake Metrics Strip */}
        <div className="mt-12 grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 md:grid-cols-4">
          <div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {t.hero.metric1Value}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {t.hero.metric1Desc}
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {t.hero.metric2Value}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {t.hero.metric2Desc}
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {t.hero.metric3Value}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {t.hero.metric3Desc}
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {t.hero.metric4Value}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {t.hero.metric4Desc}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
