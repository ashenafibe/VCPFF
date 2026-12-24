import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Eye, EyeOff, FileText, KeyRound, Lock, ShieldCheck, Wrench } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { BranchInfo, ClaimRecord } from '../types/claim';
import { AuthSession, ClientAuthSession, SiteBrandingSettings } from '../types/portal';
import { LanguageSwitcher } from './LanguageSwitcher';
import {
  INITIAL_POSTGRES_FORM,
  PostgresFormState,
  PostgresInstallSection,
  toPostgresPayload,
} from './PostgresInstallSection';

interface PortalLoginViewProps {
  branding: SiteBrandingSettings;
  initialPortal?: 'staff' | 'garage' | 'client';
  onAuthenticated: (session: AuthSession) => void;
  onClientAuthenticated: (session: ClientAuthSession, claim: ClaimRecord) => void;
  onBootstrapCompleted?: (
    updatedBranding?: SiteBrandingSettings,
    updatedBranches?: BranchInfo[],
    postgresConnected?: boolean
  ) => void;
  onExistingDatabaseRestored?: (payload: {
    branding?: SiteBrandingSettings;
    branches?: BranchInfo[];
  }) => void;
  onBackToLanding: () => void;
}

export function PortalLoginView({
  branding,
  initialPortal = 'staff',
  onAuthenticated,
  onClientAuthenticated,
  onBootstrapCompleted,
  onExistingDatabaseRestored,
  onBackToLanding,
}: PortalLoginViewProps) {
  const { t } = useLanguage();
  const [portalType, setPortalType] = useState<'staff' | 'garage' | 'client'>(initialPortal);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [postgresConnected, setPostgresConnected] = useState(false);
  const [postgresConfigured, setPostgresConfigured] = useState(false);
  const [postgresInitError, setPostgresInitError] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [logoError, setLogoError] = useState(false);
  const [pgForm, setPgForm] = useState<PostgresFormState>(INITIAL_POSTGRES_FORM);

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Super Admin setup state
  const [adminCompanyName, setAdminCompanyName] = useState(
    branding.organizationName || 'MCS'
  );
  const [adminCompanyNameAmharic, setAdminCompanyNameAmharic] = useState(
    branding.organizationNameAmharic || ''
  );
  const [adminIdPrefix, setAdminIdPrefix] = useState(branding.idPrefix || 'EIC-');
  const [adminUsername, setAdminUsername] = useState('superadmin');
  const [adminFullName, setAdminFullName] = useState('Super Administrator');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');
  const [policeReportHeaderAmharic, setPoliceReportHeaderAmharic] = useState(
    branding.policeReportHeaderAmharic || ''
  );
  const [policeReportTitleAmharic, setPoliceReportTitleAmharic] = useState(
    branding.policeReportTitleAmharic || 'የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ'
  );
  const [policeReportDefaultDepartment, setPoliceReportDefaultDepartment] =
    useState(branding.policeReportDefaultDepartment || 'ቦሌ ክ/ከተማ ፖሊስ መምሪያ');
  const [policeReportDefaultCity, setPoliceReportDefaultCity] = useState(
    branding.policeReportDefaultCity || 'አዲስ አበባ'
  );
  const [
    requirePoliceReportBeforeAssessment,
    setRequirePoliceReportBeforeAssessment,
  ] = useState(branding.requirePoliceReportBeforeAssessment !== false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Client Key Access state
  const [clientRef, setClientRef] = useState('');
  const [clientKey, setClientKey] = useState('');

  const handleClientKeyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/client/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceNumber: clientRef,
          accessKey: clientKey,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        expiresAt?: string;
        claim?: ClaimRecord;
        error?: string;
      };
      if (!res.ok || !data.token || !data.expiresAt || !data.claim) {
        setError(data.error || 'Invalid Claim Reference or Client Access Key.');
        return;
      }
      onClientAuthenticated(
        {
          token: data.token,
          expiresAt: data.expiresAt,
          referenceNumber: data.claim.referenceNumber,
          accessKey: clientKey.trim().toUpperCase(),
        },
        data.claim
      );
    } catch {
      setError('Network error verifying Client Access Key.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/auth/bootstrap-status')
      .then((res) => res.json())
      .then(
        (data: {
          bootstrapRequired?: boolean;
          postgresConnected?: boolean;
          postgresConfigured?: boolean;
          postgresInitError?: string | null;
        }) => {
          if (active) {
            setBootstrapRequired(Boolean(data.bootstrapRequired));
            setPostgresConnected(Boolean(data.postgresConnected));
            setPostgresConfigured(Boolean(data.postgresConfigured));
            setPostgresInitError(data.postgresInitError ?? null);
            setCheckingStatus(false);
          }
        }
      )
      .catch(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portalType, username, password }),
      });
      const data = (await res.json()) as Partial<AuthSession> & { error?: string };
      if (!res.ok || !data.token || !data.user || !data.expiresAt) {
        setError(data.error || 'Sign in failed.');
        return;
      }
      onAuthenticated({
        token: data.token,
        expiresAt: data.expiresAt,
        user: data.user,
      });
    } catch {
      setError('Network error while connecting to MCMS authentication service.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!postgresConnected && pgForm.storageMode === 'postgres') {
      if (pgForm.mode === 'uri') {
        if (!pgForm.connectionString.trim()) {
          setError('PostgreSQL connection URI is required.');
          return;
        }
      } else if (
        !pgForm.host.trim() ||
        !pgForm.database.trim() ||
        !pgForm.user.trim()
      ) {
        setError('PostgreSQL host, database name, and username are required.');
        return;
      }
    }
    if (adminCompanyName.trim().length < 2) {
      setError('Company name must be at least 2 characters.');
      return;
    }
    const cleanPrefixBody = adminIdPrefix.trim().toUpperCase().replace(/-+$/, '');
    if (!/^[A-Z0-9]{2,10}$/.test(cleanPrefixBody)) {
      setError('ID prefix must be 2 to 10 letters or numbers (e.g. EIC-).');
      return;
    }
    const normalizedPrefix = `${cleanPrefixBody}-`;
    if (adminPassword.length < 8) {
      setError('Administrator password must be at least 8 characters.');
      return;
    }
    if (adminPassword !== adminConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: adminCompanyName.trim(),
          companyNameAmharic: adminCompanyNameAmharic.trim(),
          idPrefix: normalizedPrefix,
          username: adminUsername,
          fullName: adminFullName,
          password: adminPassword,
          seedDemoData: pgForm.seedDemoData,
          policeReportHeaderAmharic: policeReportHeaderAmharic.trim(),
          policeReportTitleAmharic: policeReportTitleAmharic.trim(),
          policeReportDefaultDepartment: policeReportDefaultDepartment.trim(),
          policeReportDefaultCity: policeReportDefaultCity.trim(),
          requirePoliceReportBeforeAssessment,
          ...(!postgresConnected && pgForm.storageMode === 'postgres'
            ? { postgres: toPostgresPayload(pgForm) }
            : {}),
        }),
      });
      const data = (await res.json()) as Partial<AuthSession> & {
        branding?: SiteBrandingSettings;
        branches?: BranchInfo[];
        restoredExisting?: boolean;
        postgresConnected?: boolean;
        error?: string;
      };
      if (res.status === 409 && data.restoredExisting) {
        setBootstrapRequired(false);
        setPostgresConnected(true);
        setSuccessMsg(
          'Connected to existing PostgreSQL database. Sign in below with your existing administrator credentials.'
        );
        onExistingDatabaseRestored?.({
          branding: data.branding,
          branches: data.branches,
        });
        return;
      }
      if (!res.ok || !data.token || !data.user || !data.expiresAt) {
        setError(data.error || 'Unable to initialize System Admin.');
        return;
      }
      const nextPgConnected = Boolean(data.postgresConnected);
      setBootstrapRequired(false);
      setPostgresConnected(nextPgConnected);
      onBootstrapCompleted?.(data.branding, data.branches, nextPgConnected);
      onAuthenticated({
        token: data.token,
        expiresAt: data.expiresAt,
        user: data.user,
      });
    } catch {
      setError('Network error during System Admin initialization.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4 text-[#0d1b2a]" />
            {t.login.backToLanding}
          </button>
          <div className="flex items-center gap-3 shrink-0">
            <LanguageSwitcher compact />
            <div className="flex items-center gap-2.5 shrink-0">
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
                <span className="block font-display text-base font-bold text-slate-900 whitespace-nowrap shrink-0">
                  {branding.organizationShortName || 'MCS'}
                </span>
                {branding.organizationNameAmharic?.trim() && (
                  <span className="hidden sm:block text-[11px] font-semibold text-slate-600 truncate max-w-[200px]">
                    {branding.organizationNameAmharic.trim()}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 py-12 lg:grid-cols-12 lg:py-16">
        {/* Left Informational Context */}
        <div className="flex flex-col justify-between lg:col-span-5">
          <div>
            <p className="text-xs font-medium text-emerald-800">
              {t.login.systemTag}
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              {t.login.headline}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              {t.login.subtitle}
            </p>

            <div className="mt-8 space-y-4 border-t border-slate-200 pt-6">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t.login.clientAccessTitle}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {t.login.clientAccessDesc}
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t.login.staffPortalTitle}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {t.login.staffPortalDesc}
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t.login.garagePortalTitle}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {t.login.garagePortalDesc}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-[#0d1b2a]" />
              {t.login.securityTitle}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {t.login.securityDesc}
            </p>
          </div>
        </div>

        {/* Right Authentication Card */}
        <div className="lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            {/* Portal Selector Tabs */}
            <div
              role="tablist"
              aria-label="Portal type selector"
              className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={portalType === 'staff'}
                onClick={() => {
                  setPortalType('staff');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  portalType === 'staff'
                    ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className={`h-4 w-4 ${portalType === 'staff' ? '' : 'text-[#0d1b2a]'}`} />
                {t.login.tabStaff}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portalType === 'garage'}
                onClick={() => {
                  setPortalType('garage');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  portalType === 'garage'
                    ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wrench className={`h-4 w-4 ${portalType === 'garage' ? '' : 'text-[#0d1b2a]'}`} />
                {t.login.tabGarage}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portalType === 'client'}
                onClick={() => {
                  setPortalType('client');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  portalType === 'client'
                    ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className={`h-4 w-4 ${portalType === 'client' ? '' : 'text-[#0d1b2a]'}`} />
                {t.login.tabClient}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
              >
                {error}
              </div>
            )}

            {successMsg && (
              <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                {successMsg}
              </div>
            )}

            {/* STAFF PORTAL */}
            {portalType === 'staff' && (
              <div className="mt-6">
                {checkingStatus ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {t.login.checkingStatus}
                  </p>
                ) : bootstrapRequired ? (
                  <form onSubmit={handleBootstrapAdmin} className="space-y-4">
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                      <p className="text-sm font-semibold text-amber-950">
                        {t.login.bootstrapTitle}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-900">
                        {t.login.bootstrapDesc}
                      </p>
                    </div>

                    <PostgresInstallSection
                      postgresConnected={postgresConnected}
                      postgresConfigured={postgresConfigured}
                      postgresInitError={postgresInitError}
                      value={pgForm}
                      onChange={setPgForm}
                      compact
                      onPostgresConnected={() => {
                        setPostgresConnected(true);
                        setPostgresInitError(null);
                      }}
                      onRestoredExisting={(payload) => {
                        setBootstrapRequired(false);
                        setPostgresConnected(true);
                        setSuccessMsg(
                          'Connected to existing PostgreSQL database. Sign in below with your existing administrator credentials.'
                        );
                        onExistingDatabaseRestored?.(payload);
                      }}
                    />

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="portal-bootstrap-company-name"
                          className="block text-sm font-medium text-slate-800"
                        >
                          {t.login.companyNameLabel}
                        </label>
                        <input
                          id="portal-bootstrap-company-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={120}
                          placeholder="Enter your company name (e.g. MCS)"
                          value={adminCompanyName}
                          onChange={(e) => setAdminCompanyName(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="portal-bootstrap-company-name-amharic"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Company Name (Amharic)
                        </label>
                        <input
                          id="portal-bootstrap-company-name-amharic"
                          type="text"
                          maxLength={160}
                          placeholder="e.g. የኢትዮጵያ መድን ድርጅት"
                          value={adminCompanyNameAmharic}
                          onChange={(e) => setAdminCompanyNameAmharic(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="portal-bootstrap-id-prefix"
                          className="block text-sm font-medium text-slate-800"
                        >
                          {t.login.idPrefixLabel}
                        </label>
                        <input
                          id="portal-bootstrap-id-prefix"
                          type="text"
                          required
                          minLength={2}
                          maxLength={11}
                          placeholder="EIC-"
                          value={adminIdPrefix}
                          onChange={(e) =>
                            setAdminIdPrefix(
                              e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '')
                            )
                          }
                          onBlur={() => {
                            const body = adminIdPrefix.trim().toUpperCase().replace(/-+$/, '');
                            setAdminIdPrefix(body ? `${body}-` : 'EIC-');
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-slate-800">
                          {t.login.adminUsernameLabel}
                        </label>
                        <input
                          type="text"
                          required
                          value={adminUsername}
                          onChange={(e) => setAdminUsername(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-800">
                          {t.login.fullNameLabel}
                        </label>
                        <input
                          type="text"
                          required
                          value={adminFullName}
                          onChange={(e) => setAdminFullName(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-slate-800">
                          {t.login.choosePasswordLabel}
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-800">
                          {t.login.confirmPasswordLabel}
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={adminConfirm}
                          onChange={(e) => setAdminConfirm(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                    </div>

                    <details className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                      <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-slate-900 select-none">
                        <span className="flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 text-[#0d1b2a]" />
                          Police Report Configuration (Optional)
                        </span>
                        <span className="font-normal text-slate-500">
                          Defaults &amp; Workflow
                        </span>
                      </summary>
                      <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-700">
                              Organization Amharic Title
                            </label>
                            <input
                              type="text"
                              maxLength={160}
                              value={policeReportHeaderAmharic}
                              onChange={(e) =>
                                setPoliceReportHeaderAmharic(e.target.value)
                              }
                              placeholder="e.g. የኢትዮጵያ መድን ድርጅት"
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-700">
                              Police Report Title (Amharic)
                            </label>
                            <input
                              type="text"
                              maxLength={160}
                              value={policeReportTitleAmharic}
                              onChange={(e) =>
                                setPoliceReportTitleAmharic(e.target.value)
                              }
                              placeholder="የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ"
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-700">
                              Default Police Department (ለ ...)
                            </label>
                            <input
                              type="text"
                              maxLength={140}
                              value={policeReportDefaultDepartment}
                              onChange={(e) =>
                                setPoliceReportDefaultDepartment(e.target.value)
                              }
                              placeholder="ቦሌ ክ/ከተማ ፖሊስ መምሪያ"
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-700">
                              Default City / Location
                            </label>
                            <input
                              type="text"
                              maxLength={100}
                              value={policeReportDefaultCity}
                              onChange={(e) =>
                                setPoliceReportDefaultCity(e.target.value)
                              }
                              placeholder="አዲስ አበባ"
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                        </div>
                        <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={requirePoliceReportBeforeAssessment}
                            onChange={(e) =>
                              setRequirePoliceReportBeforeAssessment(
                                e.target.checked
                              )
                            }
                            className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                          />
                          <span>
                            Require attached Traffic Police Report before Damage Assessment Request
                          </span>
                        </label>
                      </div>
                    </details>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      {submitting ? t.login.initializingBtn : t.login.initializeBtn}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleLogin} className="space-y-5">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-slate-900">
                        {t.login.staffSignInTitle}
                      </h2>
                      <p className="mt-1 text-xs text-slate-600">
                        {t.login.staffSignInDesc}
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-800">
                        {t.login.usernameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        placeholder="e.g. superadmin, adjuster.bole, manager.bole"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-800">
                        {t.login.passwordLabel}
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4 text-[#0d1b2a]" />
                          ) : (
                            <Eye className="h-4 w-4 text-[#0d1b2a]" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      {submitting ? t.login.signingInBtn : t.login.signInStaffBtn}
                    </button>

                    <p className="text-xs text-slate-500">
                      {t.login.staffNote}
                    </p>
                  </form>
                )}
              </div>
            )}

            {/* GARAGE PORTAL */}
            {portalType === 'garage' && (
              <div className="mt-6">
                <div className="border-b border-slate-200 pb-4">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {t.login.garageSignInTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {t.login.garageSignInDesc}
                  </p>
                </div>

                <form onSubmit={handleLogin} className="mt-5 space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.login.garageUsernameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      placeholder="e.g. garage.addis, garage.bole"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800">
                      {t.login.passwordLabel}
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4 text-[#0d1b2a]" />
                        ) : (
                          <Eye className="h-4 w-4 text-[#0d1b2a]" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                  >
                    <Wrench className="h-4 w-4" />
                    {submitting ? t.login.signingInBtn : t.login.signInGarageBtn}
                  </button>

                  <p className="text-xs text-slate-500">
                    {t.login.garageNotePrefix} {branding.organizationName || 'MCS'} {t.login.garageNoteSuffix}
                  </p>
                </form>
              </div>
            )}

            {/* CLIENT KEY ACCESS PORTAL */}
            {portalType === 'client' && (
              <form onSubmit={handleClientKeyLogin} className="mt-6 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {t.login.clientPortalTitle}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {t.login.clientPortalDesc}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.login.claimRefLabel}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={`e.g. ${branding.idPrefix || 'EIC-'}MC-2026-48210`}
                    value={clientRef}
                    onChange={(e) => setClientRef(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    {t.login.clientAccessKeyLabel}
                  </label>
                  <input
                    type="password"
                    required
                    placeholder={`e.g. ${branding.idPrefix || 'EIC-'}KEY-XXXX-XXXX`}
                    value={clientKey}
                    onChange={(e) => setClientKey(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  {submitting ? t.login.verifyingKeyBtn : t.login.unlockClaimBtn}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
