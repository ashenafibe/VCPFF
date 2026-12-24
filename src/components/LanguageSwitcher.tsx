import { Globe } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS, type AppLanguage } from '../i18n/translations';

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export function LanguageSwitcher({
  compact = false,
  className = '',
}: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 ${className}`}
    >
      <Globe className="h-3.5 w-3.5 shrink-0 text-[#0d1b2a]" aria-hidden="true" />
      <select
        aria-label={t.common.selectLanguage}
        value={language}
        onChange={(e) => setLanguage(e.target.value as AppLanguage)}
        className={`bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer ${
          compact ? 'text-xs' : 'text-xs sm:text-sm'
        }`}
      >
        {LANGUAGE_OPTIONS.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
}
