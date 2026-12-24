import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { SiteBrandingSettings } from '../types/portal';
import { LanguageSwitcher } from './LanguageSwitcher';

interface NavbarProps {
  branding: SiteBrandingSettings;
  onStartNotification: () => void;
  onOpenPortal: (portalType?: 'staff' | 'garage' | 'client') => void;
}

export function Navbar({ branding, onStartNotification, onOpenPortal }: NavbarProps) {
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [branding.logoDataUrl]);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 lg:gap-8 px-6 py-4">
        {/* Zone 1: Single wordmark / logo lockup */}
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800"
        >
          {branding.logoDataUrl && !logoError && (
            <img
              src={branding.logoDataUrl}
              alt={branding.logoAlt || branding.organizationShortName}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="h-7 w-auto max-w-[120px] object-contain shrink-0"
            />
          )}
          <div className="min-w-0 leading-tight">
            <span className="block">{branding.organizationShortName || 'MCS'}</span>
            {branding.organizationNameAmharic?.trim() && (
              <span className="hidden sm:block text-[11px] font-semibold text-slate-600 truncate max-w-[220px]">
                {branding.organizationNameAmharic.trim()}
              </span>
            )}
          </div>
        </a>

        {/* Zone 2: 5 clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-slate-600"
        >
          <a
            href="#policyholder-guide"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800"
          >
            {t.nav.claimProcess}
          </a>
          <a
            href="#notify-form"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800"
          >
            {t.nav.accidentForm}
          </a>
          <a
            href="#track-claim"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800"
          >
            {t.nav.trackClaim}
          </a>
          <a
            href="#branches"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800"
          >
            {t.nav.branches}
          </a>
          <button
            type="button"
            onClick={() => onOpenPortal('staff')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800"
          >
            {t.nav.staffAndGarages}
          </button>
        </nav>

        {/* Zone 3: Language switcher + Primary CTA + mobile menu toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageSwitcher compact className="hidden sm:inline-flex" />

          <button
            type="button"
            onClick={onStartNotification}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-sm font-medium text-[var(--mcms-btn-text)] transition-all hover:brightness-90 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mcms-btn-bg)]"
          >
            {t.nav.notifyAccident}
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-800"
          >
            {mobileOpen ? <X className="h-5 w-5 text-[#0d1b2a]" /> : <Menu className="h-5 w-5 text-[#0d1b2a]" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-6 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-xs font-medium text-slate-500">
                {t.common.selectLanguage}
              </span>
              <LanguageSwitcher compact />
            </div>
            <a
              href="#policyholder-guide"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-slate-900"
            >
              {t.nav.claimProcess}
            </a>
            <a
              href="#notify-form"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-slate-900"
            >
              {t.nav.accidentForm}
            </a>
            <a
              href="#track-claim"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-slate-900"
            >
              {t.nav.trackClaim}
            </a>
            <a
              href="#branches"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-slate-900"
            >
              {t.nav.branches}
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenPortal('staff');
              }}
              className="py-1.5 text-left hover:text-slate-900"
            >
              {t.nav.staffAndGarageLogin}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onStartNotification();
              }}
              className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2.5 text-sm font-medium text-[var(--mcms-btn-text)] hover:brightness-90"
            >
              {t.nav.notifyAccident}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
