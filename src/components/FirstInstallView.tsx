import { useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Hash,
  ImagePlus,
  Lock,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  AuthSession,
  PoliceReportAttachmentFile,
  SiteBrandingSettings,
} from '../types/portal';
import { LanguageSwitcher } from './LanguageSwitcher';
import {
  INITIAL_POSTGRES_FORM,
  PostgresFormState,
  PostgresInstallSection,
  toPostgresPayload,
} from './PostgresInstallSection';

interface FirstInstallViewProps {
  branding?: SiteBrandingSettings;
  postgresConnected?: boolean;
  postgresConfigured?: boolean;
  postgresInitError?: string | null;
  onPostgresConnected?: () => void;
  onInstalled: (
    session: AuthSession,
    updatedBranding?: SiteBrandingSettings,
    updatedBranches?: BranchInfo[],
    postgresConnected?: boolean
  ) => void;
  onExistingDatabaseRestored?: (payload: {
    branding?: SiteBrandingSettings;
    branches?: BranchInfo[];
  }) => void;
  onPreviewLanding: () => void;
}

const ID_PREFIX_BODY_RE = /^[A-Z0-9]{2,10}$/;

function formatIdPrefix(raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/-+$/, '');
  return trimmed ? `${trimmed}-` : 'EIC-';
}

export function FirstInstallView({
  branding,
  postgresConnected = false,
  postgresConfigured = false,
  postgresInitError = null,
  onPostgresConnected,
  onInstalled,
  onExistingDatabaseRestored,
  onPreviewLanding,
}: FirstInstallViewProps) {
  const initialPrefix = branding?.idPrefix || 'EIC-';
  const [companyName, setCompanyName] = useState(
    branding?.organizationName || 'MCS'
  );
  const [companyNameAmharic, setCompanyNameAmharic] = useState(
    branding?.organizationNameAmharic || ''
  );
  const [idPrefix, setIdPrefix] = useState(initialPrefix);
  const [employeeIdEdited, setEmployeeIdEdited] = useState(false);
  const [fullName, setFullName] = useState('Super Administrator');
  const [employeeId, setEmployeeId] = useState(`${initialPrefix}EMP-0001`);
  const [username, setUsername] = useState('superadmin');
  const [email, setEmail] = useState('superadmin@company.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pgForm, setPgForm] = useState<PostgresFormState>(INITIAL_POSTGRES_FORM);

  const [policeReportHeaderAmharic, setPoliceReportHeaderAmharic] = useState(
    branding?.policeReportHeaderAmharic || ''
  );
  const [policeReportTitleAmharic, setPoliceReportTitleAmharic] = useState(
    branding?.policeReportTitleAmharic || 'የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ'
  );
  const [policeReportSubjectAmharic, setPoliceReportSubjectAmharic] = useState(
    branding?.policeReportSubjectAmharic || 'የትራፊክ ፖሊስ ሪፖርት ስለመጠየቅ'
  );
  const [policeReportDefaultDepartment, setPoliceReportDefaultDepartment] =
    useState(branding?.policeReportDefaultDepartment || 'ቦሌ ክ/ከተማ ፖሊስ መምሪያ');
  const [policeReportDefaultCity, setPoliceReportDefaultCity] = useState(
    branding?.policeReportDefaultCity || 'አዲስ አበባ'
  );
  const [policeReportHeaderSubtitle, setPoliceReportHeaderSubtitle] = useState(
    branding?.policeReportHeaderSubtitle || ''
  );
  const [policeReportLogoDataUrl, setPoliceReportLogoDataUrl] = useState(
    branding?.policeReportLogoDataUrl || ''
  );
  const [policeReportLogoLayout, setPoliceReportLogoLayout] = useState<
    'standard' | 'banner'
  >(branding?.policeReportLogoLayout === 'banner' ? 'banner' : 'standard');
  const [policeReportAttachmentNote, setPoliceReportAttachmentNote] = useState(
    branding?.policeReportAttachmentNote ??
      'አባሪ፡ 2 ገጽ ጉዳዩን በያዘ ትራፊክ የሚሞላ ቅጽ'
  );
  const [includePoliceInvestigationForm, setIncludePoliceInvestigationForm] =
    useState(branding?.includePoliceInvestigationForm !== false);
  const [policeReportAttachmentSource, setPoliceReportAttachmentSource] =
    useState<'builtin_form' | 'uploaded_file'>(
      branding?.policeReportAttachmentSource === 'uploaded_file'
        ? 'uploaded_file'
        : 'builtin_form'
    );
  const [policeReportAttachmentFile, setPoliceReportAttachmentFile] = useState<
    PoliceReportAttachmentFile | undefined
  >(branding?.policeReportAttachmentFile);
  const [
    requirePoliceReportBeforeAssessment,
    setRequirePoliceReportBeforeAssessment,
  ] = useState(branding?.requirePoliceReportBeforeAssessment !== false);
  const policeLogoInputRef = useRef<HTMLInputElement | null>(null);
  const policeAttachmentInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handlePoliceLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the police report header.'
      );
      if (policeLogoInputRef.current) policeLogoInputRef.current.value = '';
      return;
    }
    if (file.size > 1_500_000) {
      setError('Police report header logo file size must not exceed 1.5 MB.');
      if (policeLogoInputRef.current) policeLogoInputRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPoliceReportLogoDataUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected police report header logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handlePoliceAttachmentFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(
        file.type
      )
    ) {
      setError(
        'Unsupported attachment format. Upload a PDF, PNG, JPG, or WebP file.'
      );
      if (policeAttachmentInputRef.current) {
        policeAttachmentInputRef.current.value = '';
      }
      return;
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      setError('Police report attachment file size must not exceed 5 MB.');
      if (policeAttachmentInputRef.current) {
        policeAttachmentInputRef.current.value = '';
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPoliceReportAttachmentFile({
          name: file.name.slice(0, 180),
          size: file.size,
          mimeType: file.type,
          dataUrl: reader.result,
        });
        setPoliceReportAttachmentSource('uploaded_file');
        setIncludePoliceInvestigationForm(true);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected police report attachment file.');
    };
    reader.readAsDataURL(file);
  };

  const handleInstallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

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

    if (companyName.trim().length < 2) {
      setError('Company name must be at least 2 characters.');
      return;
    }
    const cleanPrefixBody = idPrefix.trim().toUpperCase().replace(/-+$/, '');
    if (!ID_PREFIX_BODY_RE.test(cleanPrefixBody)) {
      setError('ID prefix must be 2 to 10 letters or numbers (e.g. EIC-).');
      return;
    }
    const normalizedPrefix = `${cleanPrefixBody}-`;
    if (username.trim().length < 3) {
      setError('Admin username must be at least 3 characters.');
      return;
    }
    if (password.length < 8) {
      setError('Administrator password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Administrator passwords do not match.');
      return;
    }
    if (
      includePoliceInvestigationForm &&
      policeReportAttachmentSource === 'uploaded_file' &&
      !policeReportAttachmentFile?.dataUrl
    ) {
      setError(
        'Please upload a Police Report attachment file (PDF / image) or switch back to the Built-in 2-Page Investigation Form.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          companyNameAmharic: companyNameAmharic.trim(),
          idPrefix: normalizedPrefix,
          fullName: fullName.trim(),
          employeeId: employeeId.trim(),
          username: username.trim().toLowerCase(),
          email: email.trim(),
          password,
          seedDemoData: pgForm.seedDemoData,
          policeReportHeaderAmharic: policeReportHeaderAmharic.trim(),
          policeReportTitleAmharic: policeReportTitleAmharic.trim(),
          policeReportSubjectAmharic: policeReportSubjectAmharic.trim(),
          policeReportDefaultDepartment: policeReportDefaultDepartment.trim(),
          policeReportDefaultCity: policeReportDefaultCity.trim(),
          policeReportHeaderSubtitle: policeReportHeaderSubtitle.trim(),
          policeReportLogoDataUrl: policeReportLogoDataUrl.trim(),
          policeReportLogoLayout,
          policeReportAttachmentNote: policeReportAttachmentNote.trim(),
          includePoliceInvestigationForm,
          policeReportAttachmentSource,
          policeReportAttachmentFile: policeReportAttachmentFile ?? null,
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
        onExistingDatabaseRestored?.({
          branding: data.branding,
          branches: data.branches,
        });
        return;
      }
      if (!res.ok || !data.token || !data.user || !data.expiresAt) {
        setError(data.error || 'Unable to complete first-time installation.');
        return;
      }
      onInstalled(
        {
          token: data.token,
          expiresAt: data.expiresAt,
          user: data.user,
        },
        data.branding,
        data.branches,
        Boolean(data.postgresConnected)
      );
    } catch {
      setError('Network error communicating with installation service.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            {branding?.logoDataUrl ? (
              <img
                src={branding.logoDataUrl}
                alt={branding.logoAlt || branding.organizationName}
                referrerPolicy="no-referrer"
                className="h-9 w-auto max-w-[120px] object-contain shrink-0"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0d1b2a] text-white shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
            )}
            <div>
              {companyNameAmharic.trim() || branding?.organizationNameAmharic?.trim() ? (
                <p className="text-xs font-semibold text-slate-800">
                  {companyNameAmharic.trim() || branding?.organizationNameAmharic?.trim()}
                </p>
              ) : null}
              <p className="font-display text-sm font-bold text-slate-900">
                {companyName.trim() || branding?.organizationName || 'MCS'}
              </p>
              <p className="text-xs text-slate-500">
                Motor Claim Management System · First Installation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={onPreviewLanding}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Preview Public Notification Page
              <ArrowRight className="h-3.5 w-3.5 text-[#0d1b2a]" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 py-10 lg:grid-cols-12 lg:py-14">
        {/* Left Installation Brief */}
        <div className="flex flex-col justify-between lg:col-span-5">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Initial System Provisioning
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Create Super Admin on First Installation
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Before branches, staff officers, or repair garages access the portal, complete the first installation by creating the primary Super Admin account. Once completed, installation setup locks permanently and persists across server restarts.
            </p>

            <div className="mt-8 space-y-5 border-t border-slate-200 pt-6">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-emerald-800 pt-0.5 tabular-nums">
                  01
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Create Super Admin Before Branches
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    The Super Admin account operates system-wide with cross-branch authority and sets up all Head Office, District, and Regional branches after installation.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-emerald-800 pt-0.5 tabular-nums">
                  02
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Super Admin Credentials &amp; Dynamic Settings
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    Credentials are salted and hashed with scrypt on the server. The Super Admin unlocks Staff Registration, Garage Registration, RBAC Permissions, and Dynamic Site Settings (Logo &amp; Footer).
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-emerald-800 pt-0.5 tabular-nums">
                  03
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    One-Time Installation Lock
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    After this step completes, the installation endpoint is disabled and the public notification landing page opens normally for policyholders.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-[#0d1b2a]" />
              Flexible Storage: Built-in Local / Mock or PostgreSQL
            </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Start immediately using built-in local storage with optional sample branches, staff roles, garages, and demo claims—or switch to On-Premises PostgreSQL whenever ready.
              </p>
            </div>
          </div>

        {/* Right Installation Form */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleInstallSubmit}
            className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5"
          >
            <div className="border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-[#0d1b2a]" />
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  System Installation &amp; Super Admin Setup
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Choose Built-in Local / Mock persistence or connect PostgreSQL, then create your primary Super Admin account.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
              >
                {error}
              </div>
            )}

            <PostgresInstallSection
              postgresConnected={postgresConnected}
              postgresConfigured={postgresConfigured}
              postgresInitError={postgresInitError}
              value={pgForm}
              onChange={setPgForm}
              onPostgresConnected={onPostgresConnected}
              onRestoredExisting={onExistingDatabaseRestored}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="install-company-name"
                  className="flex items-center gap-1.5 text-sm font-medium text-slate-800"
                >
                  <Building2 className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                  Company / Organization Name *
                </label>
                <input
                  id="install-company-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="Enter your company name (e.g. MCS)"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Shown on the user claim portal, forms, footer, and PDFs.
                </p>
              </div>

              <div>
                <label
                  htmlFor="install-company-name-amharic"
                  className="block text-sm font-medium text-slate-800"
                >
                  Company Name (Amharic)
                </label>
                <input
                  id="install-company-name-amharic"
                  type="text"
                  maxLength={160}
                  placeholder="e.g. የኢትዮጵያ መድን ድርጅት"
                  value={companyNameAmharic}
                  onChange={(e) => setCompanyNameAmharic(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="install-id-prefix"
                  className="flex items-center gap-1.5 text-sm font-medium text-slate-800"
                >
                  <Hash className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                  ID / Reference Prefix *
                </label>
                <input
                  id="install-id-prefix"
                  type="text"
                  required
                  minLength={2}
                  maxLength={11}
                  placeholder="EIC-"
                  value={idPrefix}
                  onChange={(e) => {
                    const cleaned = e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9-]/g, '');
                    setIdPrefix(cleaned);
                    if (!employeeIdEdited) {
                      setEmployeeId(`${formatIdPrefix(cleaned)}EMP-0001`);
                    }
                  }}
                  onBlur={() => {
                    const formatted = formatIdPrefix(idPrefix);
                    setIdPrefix(formatted);
                    if (!employeeIdEdited) {
                      setEmployeeId(`${formatted}EMP-0001`);
                    }
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500 font-mono">
                  e.g. {formatIdPrefix(idPrefix)}MC-2026-48210 · {formatIdPrefix(idPrefix)}KEY-...
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800">
                  Employee ID *
                </label>
                <input
                  type="text"
                  required
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeIdEdited(true);
                    setEmployeeId(e.target.value);
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800">
                  Admin Username *
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800">
                  Official Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-800">
                  Admin Password (min 8 chars) *
                </label>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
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

              <div>
                <label className="block text-sm font-medium text-slate-800">
                  Confirm Password *
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>

            <details className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-medium text-slate-900 select-none">
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                  Police Report Configuration (Optional)
                </span>
                <span className="text-xs font-normal text-slate-500">
                  Defaults &amp; Letterhead
                </span>
              </summary>

              <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Organization Amharic Title
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={policeReportHeaderAmharic}
                      onChange={(e) => setPoliceReportHeaderAmharic(e.target.value)}
                      placeholder="e.g. የኢትዮጵያ መድን ድርጅት"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Police Report Title (Amharic)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={policeReportTitleAmharic}
                      onChange={(e) => setPoliceReportTitleAmharic(e.target.value)}
                      placeholder="የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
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
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Default City / Location
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={policeReportDefaultCity}
                      onChange={(e) => setPoliceReportDefaultCity(e.target.value)}
                      placeholder="አዲስ አበባ"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Subject Line (ጉዳዩ፡-)
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={policeReportSubjectAmharic}
                      onChange={(e) =>
                        setPoliceReportSubjectAmharic(e.target.value)
                      }
                      placeholder="የትራፊክ ፖሊስ ሪፖርት ስለመጠየቅ"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Letterhead Layout
                    </label>
                    <select
                      value={policeReportLogoLayout}
                      onChange={(e) =>
                        setPoliceReportLogoLayout(
                          e.target.value === 'banner' ? 'banner' : 'standard'
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="standard">
                        Standard Letterhead (Logo + Title + Seal)
                      </option>
                      <option value="banner">
                        Full-Width Header Banner Logo
                      </option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Header Subtitle / Contact (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={policeReportHeaderSubtitle}
                      onChange={(e) =>
                        setPoliceReportHeaderSubtitle(e.target.value)
                      }
                      placeholder="e.g. Motor Claims Directorate · Tel: +251 11 ..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Attachment Line Note (አባሪ፡)
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={policeReportAttachmentNote}
                      onChange={(e) =>
                        setPoliceReportAttachmentNote(e.target.value)
                      }
                      placeholder="አባሪ፡ 2 ገጽ ጉዳዩን በያዘ ትራፊክ የሚሞላ ቅጽ"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                    <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    Upload Letterhead Logo (max 1.5 MB)
                    <input
                      ref={policeLogoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePoliceLogoFileChange}
                      className="sr-only"
                    />
                  </label>
                  {policeReportLogoDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPoliceReportLogoDataUrl('');
                        if (policeLogoInputRef.current) {
                          policeLogoInputRef.current.value = '';
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove Logo
                    </button>
                  )}
                  <input
                    type="text"
                    value={
                      policeReportLogoDataUrl.startsWith('data:')
                        ? ''
                        : policeReportLogoDataUrl
                    }
                    onChange={(e) => setPoliceReportLogoDataUrl(e.target.value)}
                    placeholder={
                      policeReportLogoDataUrl.startsWith('data:')
                        ? 'Uploaded letterhead logo ready'
                        : 'Or paste https:// letterhead logo URL'
                    }
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePoliceInvestigationForm}
                    onChange={(e) =>
                      setIncludePoliceInvestigationForm(e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  <span>
                    <span className="font-semibold text-slate-900 block">
                      Include Attached Form / Template Pages with Cover Letter (Pages 2+)
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Generates the complete cover letter plus either the built-in 16-item questionnaire or your uploaded attachment file.
                    </span>
                  </span>
                </label>

                {includePoliceInvestigationForm && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-900">
                      Police Report Attachment Source (Pages 2+)
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label
                        className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer ${
                          policeReportAttachmentSource === 'builtin_form'
                            ? 'border-emerald-800 bg-emerald-50/60 text-slate-900'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="install-police-attachment-source"
                          value="builtin_form"
                          checked={policeReportAttachmentSource === 'builtin_form'}
                          onChange={() =>
                            setPoliceReportAttachmentSource('builtin_form')
                          }
                          className="mt-0.5 text-emerald-800 focus:ring-emerald-800"
                        />
                        <span>
                          <span className="font-semibold block">
                            Built-in 2-Page Form
                          </span>
                          <span className="text-[11px] text-slate-600">
                            16-question form (Pages 2–3)
                          </span>
                        </span>
                      </label>

                      <label
                        className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer ${
                          policeReportAttachmentSource === 'uploaded_file'
                            ? 'border-emerald-800 bg-emerald-50/60 text-slate-900'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="install-police-attachment-source"
                          value="uploaded_file"
                          checked={
                            policeReportAttachmentSource === 'uploaded_file'
                          }
                          onChange={() =>
                            setPoliceReportAttachmentSource('uploaded_file')
                          }
                          className="mt-0.5 text-emerald-800 focus:ring-emerald-800"
                        />
                        <span>
                          <span className="font-semibold block">
                            Uploaded Attachment File
                          </span>
                          <span className="text-[11px] text-slate-600">
                            Custom PDF or image (max 5 MB)
                          </span>
                        </span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0">
                        <FileUp className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        {policeReportAttachmentFile
                          ? 'Replace Attachment (PDF / Image)'
                          : 'Upload Attachment (PDF / Image, max 5 MB)'}
                        <input
                          ref={policeAttachmentInputRef}
                          type="file"
                          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                          onChange={handlePoliceAttachmentFileChange}
                          className="sr-only"
                        />
                      </label>

                      {policeReportAttachmentFile && (
                        <button
                          type="button"
                          onClick={() => {
                            setPoliceReportAttachmentFile(undefined);
                            if (policeReportAttachmentSource === 'uploaded_file') {
                              setPoliceReportAttachmentSource('builtin_form');
                            }
                            if (policeAttachmentInputRef.current) {
                              policeAttachmentInputRef.current.value = '';
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove Attachment
                        </button>
                      )}
                    </div>

                    {policeReportAttachmentFile && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
                        <span className="truncate font-medium text-slate-900">
                          {policeReportAttachmentFile.name} (
                          {(policeReportAttachmentFile.size / 1024).toFixed(1)} KB)
                        </span>
                        <span className="font-mono text-[11px] text-emerald-900 shrink-0">
                          Ready
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requirePoliceReportBeforeAssessment}
                    onChange={(e) =>
                      setRequirePoliceReportBeforeAssessment(e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  <span>
                    <span className="font-semibold text-slate-900 block">
                      Require attached Traffic Police Report before Damage Assessment Request
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Can be customized anytime later in System Admin → Dynamic Settings.
                    </span>
                  </span>
                </label>
              </div>
            </details>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-3 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {submitting
                ? 'Completing Installation...'
                : 'Complete Installation & Create Super Admin'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
