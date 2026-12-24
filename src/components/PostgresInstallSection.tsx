import { useState } from 'react';
import { CheckCircle2, Database, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import { SiteBrandingSettings } from '../types/portal';

export type PostgresSslMode =
  | 'disable'
  | 'prefer'
  | 'require'
  | 'no-verify'
  | 'verify-ca'
  | 'verify-full';

export interface PostgresFormState {
  storageMode: 'local' | 'postgres';
  seedDemoData: boolean;
  mode: 'params' | 'uri';
  host: string;
  port: string;
  database: string;
  user: string;
  password: string;
  connectionString: string;
  sslMode: PostgresSslMode;
}

export const INITIAL_POSTGRES_FORM: PostgresFormState = {
  storageMode: 'local',
  seedDemoData: true,
  mode: 'params',
  host: 'localhost',
  port: '5432',
  database: 'mcms',
  user: 'postgres',
  password: '',
  connectionString: '',
  sslMode: 'disable',
};

export function toPostgresPayload(form: PostgresFormState) {
  if (form.mode === 'uri') {
    return {
      mode: 'uri' as const,
      connectionString: form.connectionString.trim(),
      sslMode: form.sslMode,
    };
  }
  return {
    mode: 'params' as const,
    host: form.host.trim(),
    port: Number(form.port || 5432),
    database: form.database.trim(),
    user: form.user.trim(),
    password: form.password,
    sslMode: form.sslMode,
  };
}

interface PostgresInstallSectionProps {
  postgresConnected: boolean;
  postgresConfigured?: boolean;
  postgresInitError?: string | null;
  value: PostgresFormState;
  onChange: (next: PostgresFormState) => void;
  onPostgresConnected?: () => void;
  onRestoredExisting?: (payload: {
    branding?: SiteBrandingSettings;
    branches?: BranchInfo[];
  }) => void;
  compact?: boolean;
}

export function PostgresInstallSection({
  postgresConnected,
  postgresConfigured = false,
  postgresInitError = null,
  value,
  onChange,
  onPostgresConnected,
  onRestoredExisting,
  compact = false,
}: PostgresInstallSectionProps) {
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [retryingEnv, setRetryingEnv] = useState(false);
  const [testError, setTestError] = useState('');
  const [testResult, setTestResult] = useState<{
    existingInstalled: boolean;
    existingUsersCount: number;
    existingClaimsCount: number;
    existingBranchesCount: number;
  } | null>(null);

  if (postgresConnected) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-800 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-emerald-950">
              On-Premises PostgreSQL Connected
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">
              Database schema is initialized via server configuration. Completing setup below writes your organization settings and Super Admin directly into PostgreSQL.
            </p>
          </div>
        </div>
        <label className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-white/80 p-2.5 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={value.seedDemoData}
            onChange={(e) => onChange({ ...value, seedDemoData: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
          />
          <span>
            <span className="font-semibold text-slate-900">Include sample mock data</span>{' '}
            (branches, staff roles, garages, and sample claims using your admin password).
          </span>
        </label>
      </div>
    );
  }

  const update = <K extends keyof PostgresFormState>(
    key: K,
    val: PostgresFormState[K]
  ) => {
    setTestError('');
    setTestResult(null);
    onChange({ ...value, [key]: val });
  };

  const handleTestConnection = async () => {
    setTestError('');
    setTestResult(null);
    setTesting(true);
    try {
      const res = await fetch('/api/auth/test-postgres', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toPostgresPayload(value)),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        existingInstalled?: boolean;
        existingUsersCount?: number;
        existingClaimsCount?: number;
        existingBranchesCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setTestError(data.error || 'Unable to connect to PostgreSQL.');
        return;
      }
      setTestResult({
        existingInstalled: Boolean(data.existingInstalled),
        existingUsersCount: Number(data.existingUsersCount || 0),
        existingClaimsCount: Number(data.existingClaimsCount || 0),
        existingBranchesCount: Number(data.existingBranchesCount || 0),
      });
    } catch {
      setTestError('Network error while testing PostgreSQL connection.');
    } finally {
      setTesting(false);
    }
  };

  const handleRestoreExisting = async () => {
    setTestError('');
    setRestoring(true);
    try {
      const res = await fetch('/api/auth/connect-existing-postgres', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toPostgresPayload(value)),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        restoredExisting?: boolean;
        branding?: SiteBrandingSettings;
        branches?: BranchInfo[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setTestError(data.error || 'Unable to connect existing PostgreSQL database.');
        return;
      }
      onRestoredExisting?.({
        branding: data.branding,
        branches: data.branches,
      });
    } catch {
      setTestError('Network error connecting existing PostgreSQL database.');
    } finally {
      setRestoring(false);
    }
  };

  const handleRetryEnvConnection = async () => {
    setTestError('');
    setTestResult(null);
    setRetryingEnv(true);
    try {
      const res = await fetch('/api/auth/retry-env-postgres', {
        method: 'POST',
      });
      const data = (await res.json()) as {
        ok?: boolean;
        postgresConnected?: boolean;
        restoredExisting?: boolean;
        branding?: SiteBrandingSettings;
        branches?: BranchInfo[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.postgresConnected) {
        setTestError(data.error || 'Unable to connect using .env.local / .env PostgreSQL settings.');
        return;
      }
      if (data.restoredExisting) {
        onRestoredExisting?.({
          branding: data.branding,
          branches: data.branches,
        });
      } else {
        onPostgresConnected?.();
      }
    } catch {
      setTestError('Network error retrying local environment database connection.');
    } finally {
      setRetryingEnv(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-4">
      {postgresConfigured && !postgresConnected && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
          <p className="font-semibold">
            Local Environment Database Configuration Detected (.env.local / .env)
          </p>
          <p className="leading-relaxed text-amber-900">
            {postgresInitError ||
              'The server could not connect to the configured PostgreSQL database at startup. Ensure PostgreSQL is running and the target database exists, then retry or enter connection details below.'}
          </p>
          <button
            type="button"
            disabled={retryingEnv || testing || restoring}
            onClick={handleRetryEnvConnection}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d1b2a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retryingEnv ? 'animate-spin' : ''}`} />
            {retryingEnv ? 'Reconnecting...' : 'Retry Local / Env Connection'}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-[#0d1b2a] shrink-0" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Data Storage &amp; Initial Seed Mode
            </p>
            <p className="text-xs text-slate-600">
              Use built-in local storage immediately, or connect an external PostgreSQL server.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => update('storageMode', 'local')}
            className={`rounded px-2.5 py-1 font-medium transition-colors ${
              value.storageMode === 'local'
                ? 'bg-[#0d1b2a] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Built-in Local / Mock
          </button>
          <button
            type="button"
            onClick={() => update('storageMode', 'postgres')}
            className={`rounded px-2.5 py-1 font-medium transition-colors ${
              value.storageMode === 'postgres'
                ? 'bg-[#0d1b2a] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            PostgreSQL Server
          </button>
        </div>
      </div>

      {value.storageMode === 'local' ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
            <p className="font-semibold">Ready Without External Database</p>
            <p className="mt-0.5 leading-relaxed text-emerald-900">
              Data is stored locally in <span className="font-mono">.data/mcms-state.json</span> on the server. No PostgreSQL service or host configuration is needed.
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={value.seedDemoData}
              onChange={(e) => update('seedDemoData', e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
            />
            <span className="space-y-1">
              <span className="block font-semibold text-slate-900">
                Include sample mock branches, staff accounts, garages, and demo claims
              </span>
              <span className="block leading-relaxed text-slate-600">
                Pre-loads 4 branches (including <span className="font-mono">Bole Sub-Branch</span> under <span className="font-mono">Addis Ababa District 1</span>), sample staff roles (<span className="font-mono">manager</span>, <span className="font-mono">adjuster</span>, <span className="font-mono">underwriter</span>, <span className="font-mono">surveyorhead</span>, <span className="font-mono">surveyor</span>, <span className="font-mono">nontech</span>, <span className="font-mono">handover</span>, <span className="font-mono">tower</span>, <span className="font-mono">secretary</span>, <span className="font-mono">auditor</span>), 2 garages (<span className="font-mono">garage1</span>, <span className="font-mono">garage2</span>), and 2 sample claims. All seeded demo accounts use your chosen Admin Password below.
              </span>
            </span>
          </label>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-700">
              On-Premises PostgreSQL Connection *
            </p>
            <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => update('mode', 'params')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  value.mode === 'params'
                    ? 'bg-[#0d1b2a] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Host &amp; User
              </button>
              <button
                type="button"
                onClick={() => update('mode', 'uri')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  value.mode === 'uri'
                    ? 'bg-[#0d1b2a] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Connection URI
              </button>
            </div>
          </div>

          {value.mode === 'params' ? (
            <div className={`grid grid-cols-1 gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-6'}`}>
              <div className={compact ? '' : 'sm:col-span-4'}>
                <label
                  htmlFor="pg-install-host"
                  className="block text-xs font-medium text-slate-800"
                >
                  PostgreSQL Host / IP *
                </label>
                <input
                  id="pg-install-host"
                  type="text"
                  required
                  placeholder="localhost or 192.168.1.50"
                  value={value.host}
                  onChange={(e) => update('host', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className={compact ? '' : 'sm:col-span-2'}>
                <label
                  htmlFor="pg-install-port"
                  className="block text-xs font-medium text-slate-800"
                >
                  Port *
                </label>
                <input
                  id="pg-install-port"
                  type="number"
                  required
                  min={1}
                  max={65535}
                  value={value.port}
                  onChange={(e) => update('port', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className={compact ? '' : 'sm:col-span-2'}>
                <label
                  htmlFor="pg-install-database"
                  className="block text-xs font-medium text-slate-800"
                >
                  Database Name *
                </label>
                <input
                  id="pg-install-database"
                  type="text"
                  required
                  placeholder="mcms"
                  value={value.database}
                  onChange={(e) => update('database', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className={compact ? '' : 'sm:col-span-2'}>
                <label
                  htmlFor="pg-install-user"
                  className="block text-xs font-medium text-slate-800"
                >
                  DB Username *
                </label>
                <input
                  id="pg-install-user"
                  type="text"
                  required
                  autoComplete="off"
                  placeholder="postgres"
                  value={value.user}
                  onChange={(e) => update('user', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className={compact ? '' : 'sm:col-span-2'}>
                <label
                  htmlFor="pg-install-password"
                  className="block text-xs font-medium text-slate-800"
                >
                  DB Password
                </label>
                <div className="relative mt-1">
                  <input
                    id="pg-install-password"
                    type={showSecret ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Database password"
                    value={value.password}
                    onChange={(e) => update('password', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showSecret ? 'Hide database password' : 'Show database password'}
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                  >
                    {showSecret ? (
                      <EyeOff className="h-4 w-4 text-[#0d1b2a]" />
                    ) : (
                      <Eye className="h-4 w-4 text-[#0d1b2a]" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="pg-install-uri"
                className="block text-xs font-medium text-slate-800"
              >
                PostgreSQL Connection URI *
              </label>
              <div className="relative mt-1">
                <input
                  id="pg-install-uri"
                  type={showSecret ? 'text' : 'password'}
                  required
                  autoComplete="off"
                  placeholder="postgresql://user:password@192.168.1.50:5432/mcms"
                  value={value.connectionString}
                  onChange={(e) => update('connectionString', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showSecret ? 'Hide connection URI' : 'Show connection URI'}
                  onClick={() => setShowSecret((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                >
                  {showSecret ? (
                    <EyeOff className="h-4 w-4 text-[#0d1b2a]" />
                  ) : (
                    <Eye className="h-4 w-4 text-[#0d1b2a]" />
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-full sm:w-56">
              <label
                htmlFor="pg-install-ssl"
                className="block text-xs font-medium text-slate-800"
              >
                SSL Mode
              </label>
              <select
                id="pg-install-ssl"
                value={value.sslMode}
                onChange={(e) => update('sslMode', e.target.value as PostgresSslMode)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              >
                <option value="disable">disable (On-Premises LAN)</option>
                <option value="prefer">prefer</option>
                <option value="require">require</option>
                <option value="no-verify">no-verify (Self-Signed TLS)</option>
                <option value="verify-ca">verify-ca</option>
                <option value="verify-full">verify-full</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || restoring}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#0d1b2a] ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testing Connection...' : 'Test PostgreSQL Connection'}
            </button>
          </div>

          {testError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 space-y-1.5"
            >
              <p className="font-medium">{testError}</p>
              {testError.toLowerCase().includes('connection refused') && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-rose-800">
                  <li>
                    If you are viewing the cloud preview URL, <span className="font-mono">localhost</span> or a LAN IP cannot reach PostgreSQL on your computer — use <span className="font-medium">Built-in Local / Mock</span> above or enter a publicly reachable host.
                  </li>
                  <li>
                    If running locally on your computer, confirm the PostgreSQL service is started, check the listening port (for example <span className="font-mono">5432</span> vs <span className="font-mono">5433</span>), or try <span className="font-mono">127.0.0.1</span>.
                  </li>
                </ul>
              )}
            </div>
          )}

          {testResult && !testResult.existingInstalled && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
              PostgreSQL connection verified. Target database is clean and will be initialized with MCMS tables and your Super Admin account upon installation.
            </div>
          )}

          {testResult && testResult.existingInstalled && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2.5">
              <p className="font-semibold">
                Existing MCMS Database Detected ({testResult.existingUsersCount} users,{' '}
                {testResult.existingBranchesCount} branches, {testResult.existingClaimsCount} claims)
              </p>
              <p className="leading-relaxed text-amber-900">
                This PostgreSQL database already contains an active installation. Connect directly to restore it without overwriting existing records.
              </p>
              <button
                type="button"
                disabled={restoring}
                onClick={handleRestoreExisting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d1b2a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Database className="h-3.5 w-3.5" />
                {restoring
                  ? 'Connecting Existing Database...'
                  : 'Connect Existing Database & Proceed to Sign In'}
              </button>
            </div>
          )}

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={value.seedDemoData}
              onChange={(e) => update('seedDemoData', e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
            />
            <span>
              <span className="font-semibold text-slate-900">Include sample mock data</span>{' '}
              (optional — populate branches, staff roles, garages, and 2 demo claims when initializing a clean database).
            </span>
          </label>

          <p className="text-[11px] leading-relaxed text-slate-500">
            For automatic reconnection across server restarts, configure{' '}
            <span className="font-mono">PGHOST</span>, <span className="font-mono">PGPORT</span>,{' '}
            <span className="font-mono">PGDATABASE</span>, <span className="font-mono">PGUSER</span>, and{' '}
            <span className="font-mono">PGPASSWORD</span> (or <span className="font-mono">DATABASE_URL</span>) in{' '}
            <span className="font-mono">.env.local</span>, <span className="font-mono">.env</span>, or server Secrets.
          </p>
        </div>
      )}
    </div>
  );
}
