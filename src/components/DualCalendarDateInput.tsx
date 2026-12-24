import { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  ecToGc,
  ETHIOPIAN_MONTHS,
  formatEcDate,
  gcToEc,
  getEthiopianMonthMaxDays,
} from '../utils/ethiopianCalendar';

interface DualCalendarDateInputProps {
  id?: string;
  value: string;
  onChange: (gcIso: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  compact?: boolean;
  className?: string;
  ariaLabelPrefix?: string;
}

export function DualCalendarDateInput({
  id,
  value,
  onChange,
  min,
  max,
  disabled = false,
  required = false,
  compact = false,
  className = '',
  ariaLabelPrefix = 'Date',
}: DualCalendarDateInputProps) {
  const { t } = useLanguage();
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayEc = gcToEc(todayIso) || { year: 2019, month: 1, day: 1 };
  const parsedEc = gcToEc(value);

  const [draftYear, setDraftYear] = useState<string>(
    parsedEc ? String(parsedEc.year) : ''
  );
  const [draftMonth, setDraftMonth] = useState<string>(
    parsedEc ? String(parsedEc.month) : ''
  );
  const [draftDay, setDraftDay] = useState<string>(
    parsedEc ? String(parsedEc.day) : ''
  );

  useEffect(() => {
    const nextEc = gcToEc(value);
    if (nextEc) {
      setDraftYear(String(nextEc.year));
      setDraftMonth(String(nextEc.month));
      setDraftDay(String(nextEc.day));
    } else if (!value) {
      setDraftYear('');
      setDraftMonth('');
      setDraftDay('');
    }
  }, [value]);

  const tryCommitEthiopic = (yStr: string, mStr: string, dStr: string) => {
    if (!yStr && !mStr && !dStr) {
      onChange('');
      return;
    }
    const y = Number(yStr || todayEc.year);
    const m = Number(mStr || todayEc.month);
    const maxDays = getEthiopianMonthMaxDays(y, m);
    const rawDay = Number(dStr || 1);
    const clampedDay = Math.min(Math.max(1, rawDay), maxDays);
    if (dStr && clampedDay !== rawDay) {
      setDraftDay(String(clampedDay));
    }
    if (yStr.length >= 4 && mStr && dStr) {
      const converted = ecToGc(y, m, clampedDay);
      if (converted) {
        onChange(converted);
      }
    }
  };

  const activeYearNum = Number(draftYear) || parsedEc?.year || todayEc.year;
  const activeMonthNum = Number(draftMonth) || parsedEc?.month || 1;
  const maxDaysInMonth = getEthiopianMonthMaxDays(activeYearNum, activeMonthNum);
  const ecReadable = value ? formatEcDate(value) : '';

  return (
    <div
      className={`rounded-lg border border-slate-300 bg-white ${
        compact ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'
      } ${disabled ? 'bg-slate-100 opacity-75' : ''} ${className}`}
    >
      {/* Gregorian Calendar (GC) Row */}
      <div className="flex items-center gap-2">
        <span
          className="inline-flex w-8 shrink-0 items-center justify-center rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] font-bold text-slate-700"
          title={t.calendar.gcTitle}
        >
          GC
        </span>
        <input
          id={id}
          type="date"
          min={min}
          max={max}
          required={required}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${ariaLabelPrefix} (${t.calendar.gcTitle})`}
          className={`w-full rounded-md border border-slate-200 bg-white font-mono text-slate-900 focus:border-emerald-800 focus:outline-none disabled:bg-slate-100 ${
            compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-sm'
          }`}
        />
      </div>

      {/* Ethiopian Calendar (EC) Row */}
      <div className="flex items-center gap-2">
        <span
          className="inline-flex w-8 shrink-0 items-center justify-center rounded bg-emerald-50 px-1 py-0.5 font-mono text-[10px] font-bold text-emerald-800"
          title={t.calendar.ecTitle}
        >
          EC
        </span>
        <div className="grid flex-1 grid-cols-12 gap-1.5">
          <select
            disabled={disabled}
            aria-label={`${ariaLabelPrefix} Ethiopian Month`}
            value={draftMonth}
            onChange={(e) => {
              const nextM = e.target.value;
              const nextY = draftYear || String(todayEc.year);
              const nextD = draftDay || '1';
              setDraftMonth(nextM);
              if (nextM && !draftYear) setDraftYear(nextY);
              if (nextM && !draftDay) setDraftDay(nextD);
              tryCommitEthiopic(nextY, nextM, nextD);
            }}
            className={`col-span-6 rounded-md border border-slate-200 bg-white text-slate-900 focus:border-emerald-800 focus:outline-none disabled:bg-slate-100 ${
              compact ? 'px-1.5 py-1 text-xs' : 'px-2 py-1.5 text-xs'
            }`}
          >
            <option value="">{t.calendar.monthPlaceholder}</option>
            {ETHIOPIAN_MONTHS.map((m) => (
              <option key={m.number} value={String(m.number)}>
                {String(m.number).padStart(2, '0')} · {m.amharic} ({m.english})
              </option>
            ))}
          </select>

          <select
            disabled={disabled}
            aria-label={`${ariaLabelPrefix} Ethiopian Day`}
            value={draftDay}
            onChange={(e) => {
              const nextD = e.target.value;
              const nextY = draftYear || String(todayEc.year);
              const nextM = draftMonth || String(todayEc.month);
              setDraftDay(nextD);
              if (nextD && !draftYear) setDraftYear(nextY);
              if (nextD && !draftMonth) setDraftMonth(nextM);
              tryCommitEthiopic(nextY, nextM, nextD);
            }}
            className={`col-span-3 rounded-md border border-slate-200 bg-white font-mono text-slate-900 focus:border-emerald-800 focus:outline-none disabled:bg-slate-100 ${
              compact ? 'px-1.5 py-1 text-xs' : 'px-2 py-1.5 text-xs'
            }`}
          >
            <option value="">{t.calendar.dayPlaceholder}</option>
            {Array.from({ length: maxDaysInMonth }, (_, idx) => idx + 1).map((d) => (
              <option key={d} value={String(d)}>
                {String(d).padStart(2, '0')}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1900}
            max={2150}
            disabled={disabled}
            placeholder={t.calendar.yearPlaceholder}
            aria-label={`${ariaLabelPrefix} Ethiopian Year`}
            value={draftYear}
            onChange={(e) => {
              const nextY = e.target.value.slice(0, 4);
              const nextM = draftMonth || String(todayEc.month);
              const nextD = draftDay || '1';
              setDraftYear(nextY);
              if (nextY.length === 4 && !draftMonth) setDraftMonth(nextM);
              if (nextY.length === 4 && !draftDay) setDraftDay(nextD);
              tryCommitEthiopic(nextY, nextM, nextD);
            }}
            className={`col-span-3 rounded-md border border-slate-200 bg-white font-mono text-slate-900 focus:border-emerald-800 focus:outline-none disabled:bg-slate-100 ${
              compact ? 'px-1.5 py-1 text-xs' : 'px-2 py-1.5 text-xs'
            }`}
          />
        </div>
      </div>

      {ecReadable && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
          <Calendar className="h-3 w-3 shrink-0 text-[#0d1b2a]" />
          <span className="truncate">{ecReadable}</span>
        </div>
      )}
    </div>
  );
}
