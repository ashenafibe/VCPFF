import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolConfig } from 'pg';
import type { BranchInfo } from '../../src/types/claim.ts';
import type {
  AccountStatus,
  AuditLogEntry,
  BranchDocumentTransferRecord,
  ExtendedClaimRecord,
  LoginHistoryEntry,
  PortalUserPublic,
  RolePermissionEntry,
  SiteBrandingSettings,
  StaffRole,
  UserGroup,
  VehicleTypeServiced,
} from '../../src/types/portal.ts';

export interface StoredUserRecord extends PortalUserPublic {
  passwordHash: string;
}

export interface PersistedMcmsState {
  installed: boolean;
  installedAt?: string;
  primaryBranchId: string;
  branding?: SiteBrandingSettings;
  branches?: BranchInfo[];
  users: StoredUserRecord[];
  claims: ExtendedClaimRecord[];
  roleMatrix: RolePermissionEntry[];
  auditLogs: AuditLogEntry[];
  loginHistory: LoginHistoryEntry[];
  branchTransfers?: BranchDocumentTransferRecord[];
  clientKeyHashes: Array<[string, string]>;
}

declare global {
  var _mcmsPgPool: Pool | undefined;
}

export type PostgresSslMode =
  | 'disable'
  | 'prefer'
  | 'require'
  | 'no-verify'
  | 'verify-ca'
  | 'verify-full';

export interface PostgresConnectionInput {
  mode?: 'params' | 'uri';
  connectionString?: string;
  host?: string;
  port?: number | string;
  database?: string;
  user?: string;
  password?: string;
  sslMode?: PostgresSslMode;
}

export interface PostgresTestResult {
  ok: true;
  existingInstalled: boolean;
  existingUsersCount: number;
  existingClaimsCount: number;
  existingBranchesCount: number;
}

const VALID_SSL_MODES: PostgresSslMode[] = [
  'disable',
  'prefer',
  'require',
  'no-verify',
  'verify-ca',
  'verify-full',
];

const PG_HOST_RE = /^(?:[A-Za-z0-9._:-]{1,255}|\[[0-9A-Fa-f:]{2,64}\])$/;

export function isPostgresConfigured(): boolean {
  const connStr = (process.env.DATABASE_URL || '').trim();
  if (connStr.length > 0) return true;
  const host = (process.env.PGHOST || '').trim();
  const database = (process.env.PGDATABASE || '').trim();
  const user = (process.env.PGUSER || '').trim();
  return host.length > 0 && database.length > 0 && user.length > 0;
}

function resolveSslFromMode(
  rawMode: string | undefined,
  connectionString?: string
): PoolConfig['ssl'] {
  const mode = (rawMode || '').trim().toLowerCase();
  const rootCertPath = (process.env.PGSSLROOTCERT || '').trim();

  if (!mode || mode === 'disable' || mode === 'allow') {
    if (!mode && (connectionString || '').includes('sslmode=require')) {
      return { rejectUnauthorized: false };
    }
    return false;
  }

  let ca: string | undefined;
  if (rootCertPath) {
    const resolved = path.resolve(rootCertPath);
    if (!fs.existsSync(resolved)) {
      throw new Error('PGSSLROOTCERT file was not found.');
    }
    ca = fs.readFileSync(resolved, 'utf8');
  }

  if (mode === 'verify-ca' || mode === 'verify-full') {
    return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
  }

  if (mode === 'require' || mode === 'no-verify' || mode === 'prefer') {
    return ca
      ? { rejectUnauthorized: false, ca }
      : { rejectUnauthorized: false };
  }

  return false;
}

function resolveSslConfig(): PoolConfig['ssl'] {
  return resolveSslFromMode(process.env.PGSSLMODE, process.env.DATABASE_URL);
}

function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function parsePostgresUriToPoolConfig(
  connStr: string,
  explicitSslMode?: string,
  connectionTimeoutMillis = 8_000
): PoolConfig {
  const trimmed = connStr.trim();
  if (!trimmed || trimmed.length > 1024 || trimmed.includes('\0')) {
    throw new Error('PostgreSQL connection URI is invalid.');
  }

  const schemeMatch = /^(postgresql|postgres):\/\//i.exec(trimmed);
  if (!schemeMatch) {
    throw new Error('Connection URI must start with postgresql:// or postgres://.');
  }

  const rest = trimmed.slice(schemeMatch[0].length);
  const slashIdx = rest.indexOf('/');
  if (slashIdx <= 0) {
    throw new Error('Connection URI must include both host and database name.');
  }

  const authority = rest.slice(0, slashIdx);
  const pathAndQuery = rest.slice(slashIdx + 1);
  const qIdx = pathAndQuery.indexOf('?');
  const dbRaw = qIdx >= 0 ? pathAndQuery.slice(0, qIdx) : pathAndQuery;
  const queryStr = qIdx >= 0 ? pathAndQuery.slice(qIdx + 1) : '';
  const database = safeDecodeUriComponent(dbRaw.split('#')[0]).trim();
  if (!database || database.length > 128 || database.includes('\0')) {
    throw new Error('Connection URI must include a valid database name.');
  }

  let user: string | undefined;
  let password: string | undefined;
  let hostPort = authority;

  // Split on the LAST '@' in authority so passwords containing an unencoded '@' still parse cleanly.
  const lastAt = authority.lastIndexOf('@');
  if (lastAt >= 0) {
    const userInfo = authority.slice(0, lastAt);
    hostPort = authority.slice(lastAt + 1);
    const colonIdx = userInfo.indexOf(':');
    if (colonIdx >= 0) {
      user = safeDecodeUriComponent(userInfo.slice(0, colonIdx)).trim();
      password = safeDecodeUriComponent(userInfo.slice(colonIdx + 1));
    } else {
      user = safeDecodeUriComponent(userInfo).trim();
    }
  }

  let host = '';
  let port = 5432;
  if (hostPort.startsWith('[')) {
    const closeBracket = hostPort.indexOf(']');
    if (closeBracket < 2) {
      throw new Error('Invalid IPv6 host in PostgreSQL connection URI.');
    }
    host = hostPort.slice(0, closeBracket + 1);
    const portPart = hostPort.slice(closeBracket + 1);
    if (portPart) {
      if (!portPart.startsWith(':')) {
        throw new Error('Invalid host/port separator in PostgreSQL connection URI.');
      }
      const parsedPort = Number(portPart.slice(1));
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        throw new Error('PostgreSQL port must be an integer between 1 and 65535.');
      }
      port = parsedPort;
    }
  } else {
    const colonIdx = hostPort.lastIndexOf(':');
    if (colonIdx >= 0) {
      host = hostPort.slice(0, colonIdx).trim();
      const parsedPort = Number(hostPort.slice(colonIdx + 1));
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        throw new Error('PostgreSQL port must be an integer between 1 and 65535.');
      }
      port = parsedPort;
    } else {
      host = hostPort.trim();
    }
  }

  if (!host || !PG_HOST_RE.test(host)) {
    throw new Error('Connection URI must include a valid PostgreSQL host or IP address.');
  }

  const querySslMode = queryStr
    ? new URLSearchParams(queryStr).get('sslmode') || undefined
    : undefined;
  const ssl = resolveSslFromMode(
    explicitSslMode !== undefined ? explicitSslMode : querySslMode,
    trimmed
  );

  return {
    host,
    port,
    database,
    ...(user ? { user } : {}),
    ...(password !== undefined ? { password } : {}),
    ssl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis,
  };
}

function buildPoolConfig(): PoolConfig {
  const host = (process.env.PGHOST || '').trim();
  const database = (process.env.PGDATABASE || '').trim();
  const user = (process.env.PGUSER || '').trim();
  const connectionString = (process.env.DATABASE_URL || '').trim();
  const ssl = resolveSslConfig();

  // Prefer structured PG* variables when provided because passwords with special characters
  // (such as '@') do not require URL encoding when passed separately.
  if (host && database && user) {
    const parsedPort = Number(process.env.PGPORT || '5432');
    const port = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535
      ? Math.round(parsedPort)
      : 5432;

    return {
      host,
      port,
      database,
      user,
      password: process.env.PGPASSWORD ?? '',
      ssl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    };
  }

  if (connectionString) {
    return parsePostgresUriToPoolConfig(
      connectionString,
      process.env.PGSSLMODE,
      10_000
    );
  }

  throw new Error('PostgreSQL environment variables are not configured.');
}

export function buildPoolConfigFromInput(input: PostgresConnectionInput): PoolConfig {
  if (!input || typeof input !== 'object') {
    throw new Error('PostgreSQL connection details are required.');
  }

  const sslModeRaw = (input.sslMode || 'disable').trim().toLowerCase() as PostgresSslMode;
  if (!VALID_SSL_MODES.includes(sslModeRaw)) {
    throw new Error('Invalid PostgreSQL SSL mode.');
  }

  const connStr = typeof input.connectionString === 'string'
    ? input.connectionString.trim()
    : '';

  if (input.mode === 'uri' || (!input.host && connStr)) {
    if (!connStr) {
      throw new Error('PostgreSQL connection URI is required.');
    }
    return parsePostgresUriToPoolConfig(
      connStr,
      input.sslMode ? sslModeRaw : undefined,
      8_000
    );
  }

  const host = typeof input.host === 'string' ? input.host.trim() : '';
  const database = typeof input.database === 'string' ? input.database.trim() : '';
  const user = typeof input.user === 'string' ? input.user.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const portNum = Number(input.port ?? 5432);

  if (!host || !PG_HOST_RE.test(host)) {
    throw new Error('Valid PostgreSQL host or IP address is required.');
  }
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    throw new Error('PostgreSQL port must be an integer between 1 and 65535.');
  }
  if (!database || database.length > 128 || database.includes('\0')) {
    throw new Error('PostgreSQL database name is required.');
  }
  if (!user || user.length > 128 || user.includes('\0')) {
    throw new Error('PostgreSQL username is required.');
  }

  return {
    host,
    port: portNum,
    database,
    user,
    password,
    ssl: resolveSslFromMode(sslModeRaw),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
  };
}

export function getConfiguredPostgresEndpoint(): { host?: string; port?: number } {
  try {
    const cfg = buildPoolConfig();
    return {
      host: cfg.host,
      port: cfg.port,
    };
  } catch {
    return {};
  }
}

function extractPgErrorCode(err: unknown): string {
  const rec = err as
    | { code?: unknown; errors?: Array<{ code?: unknown }> }
    | undefined;
  if (typeof rec?.code === 'string' && rec.code) {
    return rec.code;
  }
  if (Array.isArray(rec?.errors)) {
    for (const inner of rec.errors) {
      if (typeof inner?.code === 'string' && inner.code) {
        return inner.code;
      }
    }
  }
  return '';
}

function isLoopbackOrPrivateHost(host?: string): boolean {
  const h = (host || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return true;
  if (h.startsWith('10.') || h.startsWith('192.168.') || h.startsWith('169.254.')) {
    return true;
  }
  const m172 = /^172\.(\d{1,3})\./.exec(h);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function isHostedCloudRuntime(): boolean {
  return Boolean(
    process.env.K_SERVICE ||
      process.env.CLOUD_RUN_JOB ||
      (process.env.APP_URL || '').includes('.run.app')
  );
}

export function sanitizePgErrorMessage(
  err: unknown,
  targetHost?: string,
  targetPort?: number
): string {
  const code = extractPgErrorCode(err);
  if (code === '28P01' || code === '28000') {
    return 'PostgreSQL authentication failed. Check database username and password.';
  }
  if (code === '3D000') {
    return 'Specified PostgreSQL database does not exist.';
  }
  if (code === 'ECONNREFUSED') {
    const portNum = targetPort || 5432;
    const hostPortLabel = targetHost ? ` (${targetHost}:${portNum})` : '';
    if (isHostedCloudRuntime() && isLoopbackOrPrivateHost(targetHost)) {
      return `Connection refused by PostgreSQL server${hostPortLabel}. This cloud-hosted preview cannot reach "${targetHost}" on your local computer or private LAN. Use a publicly reachable PostgreSQL host/tunnel here, or run the project locally to connect to localhost.`;
    }
    return `Connection refused by PostgreSQL server${hostPortLabel}. Verify that PostgreSQL is running, listening on port ${portNum} (check postgresql.conf listen_addresses and port), and allowed by firewall rules.`;
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return 'PostgreSQL host could not be resolved.';
  }
  if (code === 'ETIMEDOUT' || code === 'EHOSTUNREACH') {
    return 'Timed out connecting to PostgreSQL server.';
  }
  if (code === '42501') {
    return 'PostgreSQL user lacks required privileges on the target database.';
  }
  if (err instanceof Error) {
    const msg = err.message;
    if (
      msg.includes('password') ||
      msg.includes('URI') ||
      msg.includes('host') ||
      msg.includes('port') ||
      msg.includes('database') ||
      msg.includes('username') ||
      msg.includes('SSL')
    ) {
      return msg.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[redacted-uri]');
    }
  }
  return 'Unable to connect to PostgreSQL server. Verify connection parameters and SSL settings.';
}

async function runWithLocalhostIpv4Fallback<T>(
  baseConfig: PoolConfig,
  fn: (cfg: PoolConfig) => Promise<T>
): Promise<T> {
  try {
    return await fn(baseConfig);
  } catch (err) {
    if (
      extractPgErrorCode(err) === 'ECONNREFUSED' &&
      baseConfig.host?.trim().toLowerCase() === 'localhost'
    ) {
      return await fn({ ...baseConfig, host: '127.0.0.1' });
    }
    throw err;
  }
}

export async function testPostgresConnection(
  input: PostgresConnectionInput
): Promise<PostgresTestResult> {
  const baseConfig = buildPoolConfigFromInput(input);
  try {
    return await runWithLocalhostIpv4Fallback(baseConfig, async (cfg) => {
      const pool = new Pool({ ...cfg, max: 2 });
      pool.on('error', () => {});
      try {
        const client = await pool.connect();
        try {
          await client.query('SELECT 1');
          const tablesRes = await client.query<{ table_name: string }>(
            `SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
            [['mcms_system_settings', 'mcms_users', 'mcms_claims', 'mcms_branches']]
          );
          const present = new Set(tablesRes.rows.map((r) => r.table_name));

          let existingInstalled = false;
          let existingUsersCount = 0;
          let existingClaimsCount = 0;
          let existingBranchesCount = 0;

          if (present.has('mcms_system_settings')) {
            const sRes = await client.query<{ installed: boolean }>(
              'SELECT installed FROM mcms_system_settings WHERE id = $1',
              ['default']
            );
            existingInstalled = Boolean(sRes.rows[0]?.installed);
          }
          if (present.has('mcms_users')) {
            const uRes = await client.query<{ cnt: string }>(
              'SELECT COUNT(*)::text AS cnt FROM mcms_users'
            );
            existingUsersCount = Number(uRes.rows[0]?.cnt || '0');
          }
          if (present.has('mcms_claims')) {
            const cRes = await client.query<{ cnt: string }>(
              'SELECT COUNT(*)::text AS cnt FROM mcms_claims'
            );
            existingClaimsCount = Number(cRes.rows[0]?.cnt || '0');
          }
          if (present.has('mcms_branches')) {
            const bRes = await client.query<{ cnt: string }>(
              'SELECT COUNT(*)::text AS cnt FROM mcms_branches'
            );
            existingBranchesCount = Number(bRes.rows[0]?.cnt || '0');
          }

          return {
            ok: true,
            existingInstalled: existingInstalled || existingUsersCount > 0,
            existingUsersCount,
            existingClaimsCount,
            existingBranchesCount,
          };
        } finally {
          client.release();
        }
      } finally {
        await pool.end().catch(() => {});
      }
    });
  } catch (err) {
    throw new Error(sanitizePgErrorMessage(err, baseConfig.host, baseConfig.port));
  }
}

export async function connectPostgresRuntime(
  input: PostgresConnectionInput
): Promise<Pool> {
  const baseConfig = buildPoolConfigFromInput(input);
  let pool: Pool;
  try {
    pool = await runWithLocalhostIpv4Fallback(baseConfig, async (cfg) => {
      const candidate = new Pool(cfg);
      candidate.on('error', (err) => {
        console.error('Unexpected error on idle PostgreSQL client:', err.message);
      });
      try {
        await ensurePostgresSchema(candidate);
        return candidate;
      } catch (err) {
        await candidate.end().catch(() => {});
        throw err;
      }
    });
  } catch (err) {
    throw new Error(sanitizePgErrorMessage(err, baseConfig.host, baseConfig.port));
  }
  const previous = global._mcmsPgPool;
  global._mcmsPgPool = pool;
  if (previous && previous !== pool) {
    await previous.end().catch(() => {});
  }
  return pool;
}

export async function resetPostgresPool(): Promise<void> {
  const existing = global._mcmsPgPool;
  global._mcmsPgPool = undefined;
  if (existing) {
    await existing.end().catch(() => {});
  }
}

export function getPostgresPool(): Pool {
  if (!global._mcmsPgPool) {
    const pool = new Pool(buildPoolConfig());
    pool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL client:', err.message);
    });
    global._mcmsPgPool = pool;
  }
  return global._mcmsPgPool;
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS mcms_system_settings (
    id TEXT PRIMARY KEY,
    installed BOOLEAN NOT NULL DEFAULT FALSE,
    installed_at TEXT,
    primary_branch_id TEXT NOT NULL DEFAULT '',
    branding JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS mcms_branches (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    amharic_name TEXT,
    region TEXT NOT NULL,
    parent_branch_id TEXT,
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    fax TEXT,
    email TEXT NOT NULL,
    adjuster_desk TEXT,
    hours TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS mcms_roles (
    role TEXT PRIMARY KEY,
    user_group TEXT NOT NULL,
    can_view BOOLEAN NOT NULL DEFAULT TRUE,
    can_create_edit BOOLEAN NOT NULL DEFAULT FALSE,
    can_assign BOOLEAN NOT NULL DEFAULT FALSE,
    can_approve BOOLEAN NOT NULL DEFAULT FALSE,
    accept_sealed_bids BOOLEAN NOT NULL DEFAULT FALSE,
    is_custom BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS mcms_users (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    title TEXT,
    title_amharic TEXT,
    full_name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    department TEXT NOT NULL,
    user_group TEXT NOT NULL,
    roles JSONB NOT NULL,
    branch_id TEXT,
    cross_branch_access BOOLEAN NOT NULL DEFAULT FALSE,
    reporting_manager TEXT,
    status TEXT NOT NULL,
    portal_type TEXT NOT NULL,
    garage_id TEXT,
    garage_name TEXT,
    trade_license_no TEXT,
    vehicle_type_serviced TEXT,
    garage_location TEXT,
    garage_address TEXT,
    created_at TEXT NOT NULL,
    last_login_at TEXT,
    password_hash TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `ALTER TABLE mcms_users ADD COLUMN IF NOT EXISTS title_amharic TEXT`,
  `CREATE INDEX IF NOT EXISTS idx_mcms_users_portal_status ON mcms_users (portal_type, status)`,
  `CREATE INDEX IF NOT EXISTS idx_mcms_users_branch ON mcms_users (branch_id)`,
  `CREATE TABLE IF NOT EXISTS mcms_claims (
    reference_number TEXT PRIMARY KEY,
    claim_number TEXT UNIQUE,
    submitted_at TEXT NOT NULL,
    status TEXT NOT NULL,
    branch_id TEXT NOT NULL,
    branch_name TEXT NOT NULL,
    branch_code TEXT NOT NULL,
    plate_number TEXT NOT NULL,
    policy_no TEXT NOT NULL,
    insured_name TEXT NOT NULL,
    policy_verification_status TEXT NOT NULL,
    assessment_request_status TEXT NOT NULL,
    bid_invitation_status TEXT NOT NULL,
    assigned_surveyor_id TEXT,
    winning_garage_id TEXT,
    payload JSONB NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_mcms_claims_branch ON mcms_claims (branch_id)`,
  `CREATE INDEX IF NOT EXISTS idx_mcms_claims_status ON mcms_claims (status)`,
  `CREATE INDEX IF NOT EXISTS idx_mcms_claims_plate ON mcms_claims (plate_number)`,
  `CREATE TABLE IF NOT EXISTS mcms_client_keys (
    reference_number_upper TEXT PRIMARY KEY,
    key_hash TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS mcms_branch_transfers (
    id TEXT PRIMARY KEY,
    transfer_number TEXT UNIQUE NOT NULL,
    from_branch_id TEXT NOT NULL,
    target_branch_id TEXT NOT NULL,
    status TEXT NOT NULL,
    sent_by_user_id TEXT NOT NULL,
    sent_at TEXT NOT NULL,
    payload JSONB NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_mcms_transfers_branches ON mcms_branch_transfers (from_branch_id, target_branch_id)`,
  `CREATE TABLE IF NOT EXISTS mcms_audit_logs (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    actor_username TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    branch_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_ref TEXT NOT NULL,
    detail TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS mcms_login_history (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    username TEXT NOT NULL,
    portal_type TEXT NOT NULL,
    outcome TEXT NOT NULL,
    reason TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
];

export async function ensurePostgresSchema(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    for (const stmt of SCHEMA_STATEMENTS) {
      await client.query(stmt);
    }
  } finally {
    client.release();
  }
}

export async function loadStateFromPostgres(
  pool: Pool
): Promise<PersistedMcmsState | null> {
  try {
    const [
      settingsRes,
      branchesRes,
      rolesRes,
      usersRes,
      claimsRes,
      keysRes,
      transfersRes,
      auditRes,
      loginRes,
    ] = await Promise.all([
      pool.query(
        'SELECT installed, installed_at, primary_branch_id, branding FROM mcms_system_settings WHERE id = $1',
        ['default']
      ),
      pool.query(
        'SELECT id, code, name, amharic_name, region, parent_branch_id, address, phone, fax, email, adjuster_desk, hours FROM mcms_branches ORDER BY sort_order ASC, name ASC'
      ),
      pool.query(
        'SELECT role, user_group, can_view, can_create_edit, can_assign, can_approve, accept_sealed_bids, is_custom FROM mcms_roles ORDER BY sort_order ASC'
      ),
      pool.query(
        'SELECT id, employee_id, title, title_amharic, full_name, username, email, phone, department, user_group, roles, branch_id, cross_branch_access, reporting_manager, status, portal_type, garage_id, garage_name, trade_license_no, vehicle_type_serviced, garage_location, garage_address, created_at, last_login_at, password_hash FROM mcms_users ORDER BY sort_order ASC'
      ),
      pool.query(
        'SELECT payload FROM mcms_claims ORDER BY sort_order ASC'
      ),
      pool.query(
        'SELECT reference_number_upper, key_hash FROM mcms_client_keys'
      ),
      pool.query(
        'SELECT payload FROM mcms_branch_transfers ORDER BY sort_order ASC'
      ),
      pool.query(
        'SELECT id, timestamp, actor_username, actor_role, branch_id, action, target_ref, detail FROM mcms_audit_logs ORDER BY sort_order ASC'
      ),
      pool.query(
        'SELECT id, timestamp, username, portal_type, outcome, reason FROM mcms_login_history ORDER BY sort_order ASC'
      ),
    ]);

    const hasExistingData =
      settingsRes.rows.length > 0 ||
      usersRes.rows.length > 0 ||
      branchesRes.rows.length > 0 ||
      claimsRes.rows.length > 0;

    if (!hasExistingData) {
      return null;
    }

    const settingsRow = settingsRes.rows[0] as
      | {
          installed?: boolean;
          installed_at?: string | null;
          primary_branch_id?: string | null;
          branding?: SiteBrandingSettings;
        }
      | undefined;

    const branches: BranchInfo[] = branchesRes.rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      amharicName: r.amharic_name ? String(r.amharic_name) : String(r.name),
      region: r.region === 'Addis Ababa' ? 'Addis Ababa' : 'Regional',
      ...(r.parent_branch_id ? { parentBranchId: String(r.parent_branch_id) } : {}),
      address: String(r.address),
      phone: String(r.phone),
      ...(r.fax ? { fax: String(r.fax) } : {}),
      email: String(r.email),
      adjusterDesk: r.adjuster_desk ? String(r.adjuster_desk) : '',
      hours: r.hours ? String(r.hours) : '',
    }));

    const roleMatrix: RolePermissionEntry[] = rolesRes.rows.map((r) => ({
      role: String(r.role) as StaffRole,
      userGroup: String(r.user_group) as UserGroup,
      view: Boolean(r.can_view),
      createEdit: Boolean(r.can_create_edit),
      assign: Boolean(r.can_assign),
      approve: Boolean(r.can_approve),
      acceptSealedBids: Boolean(r.accept_sealed_bids),
      ...(r.is_custom ? { isCustom: true } : {}),
    }));

    const users: StoredUserRecord[] = usersRes.rows.map((r) => ({
      id: String(r.id),
      employeeId: String(r.employee_id),
      ...(r.title ? { title: String(r.title) } : {}),
      ...(r.title_amharic ? { titleAmharic: String(r.title_amharic) } : {}),
      fullName: String(r.full_name),
      username: String(r.username),
      email: String(r.email),
      phone: String(r.phone),
      department: String(r.department),
      userGroup: String(r.user_group) as UserGroup,
      roles: Array.isArray(r.roles) ? (r.roles as StaffRole[]) : [],
      ...(r.branch_id ? { branchId: String(r.branch_id) } : {}),
      crossBranchAccess: Boolean(r.cross_branch_access),
      reportingManager: r.reporting_manager ? String(r.reporting_manager) : '',
      status: String(r.status) as AccountStatus,
      portalType: r.portal_type === 'garage' ? 'garage' : 'staff',
      ...(r.garage_id ? { garageId: String(r.garage_id) } : {}),
      ...(r.garage_name ? { garageName: String(r.garage_name) } : {}),
      ...(r.trade_license_no ? { tradeLicenseNo: String(r.trade_license_no) } : {}),
      ...(r.vehicle_type_serviced
        ? { vehicleTypeServiced: String(r.vehicle_type_serviced) as VehicleTypeServiced }
        : {}),
      ...(r.garage_location ? { garageLocation: String(r.garage_location) } : {}),
      ...(r.garage_address ? { garageAddress: String(r.garage_address) } : {}),
      createdAt: String(r.created_at),
      ...(r.last_login_at ? { lastLoginAt: String(r.last_login_at) } : {}),
      passwordHash: String(r.password_hash),
    }));

    const claims: ExtendedClaimRecord[] = claimsRes.rows.map(
      (r) => r.payload as ExtendedClaimRecord
    );

    const clientKeyHashes: Array<[string, string]> = keysRes.rows.map((r) => [
      String(r.reference_number_upper),
      String(r.key_hash),
    ]);

    const branchTransfers: BranchDocumentTransferRecord[] = transfersRes.rows.map(
      (r) => r.payload as BranchDocumentTransferRecord
    );

    const auditLogs: AuditLogEntry[] = auditRes.rows.map((r) => ({
      id: String(r.id),
      timestamp: String(r.timestamp),
      actorUsername: String(r.actor_username),
      actorRole: String(r.actor_role),
      branchId: String(r.branch_id),
      action: String(r.action),
      targetRef: String(r.target_ref),
      detail: String(r.detail),
    }));

    const loginHistory: LoginHistoryEntry[] = loginRes.rows.map((r) => ({
      id: String(r.id),
      timestamp: String(r.timestamp),
      username: String(r.username),
      portalType:
        r.portal_type === 'garage'
          ? 'garage'
          : r.portal_type === 'client'
          ? 'client'
          : 'staff',
      outcome:
        r.outcome === 'Denied'
          ? 'Denied'
          : r.outcome === 'Locked'
          ? 'Locked'
          : 'Success',
      reason: String(r.reason),
    }));

    return {
      installed: Boolean(settingsRow?.installed),
      installedAt: settingsRow?.installed_at ?? undefined,
      primaryBranchId: settingsRow?.primary_branch_id || '',
      branding: settingsRow?.branding,
      branches,
      users,
      claims,
      roleMatrix,
      auditLogs,
      loginHistory,
      branchTransfers,
      clientKeyHashes,
    };
  } catch (error) {
    console.error('Failed to load state from PostgreSQL:', error);
    throw new Error('PostgreSQL read failed.', { cause: error });
  }
}

export async function saveStateToPostgres(
  pool: Pool,
  state: PersistedMcmsState
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. System settings & branding
    await client.query(
      `INSERT INTO mcms_system_settings (id, installed, installed_at, primary_branch_id, branding, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET
         installed = EXCLUDED.installed,
         installed_at = EXCLUDED.installed_at,
         primary_branch_id = EXCLUDED.primary_branch_id,
         branding = EXCLUDED.branding,
         updated_at = NOW()`,
      [
        'default',
        Boolean(state.installed),
        state.installedAt ?? null,
        state.primaryBranchId || '',
        JSON.stringify(state.branding || {}),
      ]
    );

    // 2. Branches
    const branches = state.branches || [];
    const branchIds = branches.map((b) => b.id);
    if (branchIds.length === 0) {
      await client.query('DELETE FROM mcms_branches');
    } else {
      await client.query(
        'DELETE FROM mcms_branches WHERE id <> ALL($1::text[])',
        [branchIds]
      );
      for (let i = 0; i < branches.length; i += 1) {
        const b = branches[i];
        await client.query(
          `INSERT INTO mcms_branches (
             id, code, name, amharic_name, region, parent_branch_id,
             address, phone, fax, email, adjuster_desk, hours, sort_order, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
           ON CONFLICT (id) DO UPDATE SET
             code = EXCLUDED.code,
             name = EXCLUDED.name,
             amharic_name = EXCLUDED.amharic_name,
             region = EXCLUDED.region,
             parent_branch_id = EXCLUDED.parent_branch_id,
             address = EXCLUDED.address,
             phone = EXCLUDED.phone,
             fax = EXCLUDED.fax,
             email = EXCLUDED.email,
             adjuster_desk = EXCLUDED.adjuster_desk,
             hours = EXCLUDED.hours,
             sort_order = EXCLUDED.sort_order,
             updated_at = NOW()`,
          [
            b.id,
            b.code,
            b.name,
            b.amharicName || b.name,
            b.region,
            b.parentBranchId ?? null,
            b.address,
            b.phone,
            b.fax ?? null,
            b.email,
            b.adjusterDesk || '',
            b.hours || '',
            i,
          ]
        );
      }
    }

    // 3. Roles
    const roleNames = state.roleMatrix.map((r) => r.role);
    if (roleNames.length === 0) {
      await client.query('DELETE FROM mcms_roles');
    } else {
      await client.query(
        'DELETE FROM mcms_roles WHERE role <> ALL($1::text[])',
        [roleNames]
      );
      for (let i = 0; i < state.roleMatrix.length; i += 1) {
        const r = state.roleMatrix[i];
        await client.query(
          `INSERT INTO mcms_roles (
             role, user_group, can_view, can_create_edit, can_assign, can_approve,
             accept_sealed_bids, is_custom, sort_order
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (role) DO UPDATE SET
             user_group = EXCLUDED.user_group,
             can_view = EXCLUDED.can_view,
             can_create_edit = EXCLUDED.can_create_edit,
             can_assign = EXCLUDED.can_assign,
             can_approve = EXCLUDED.can_approve,
             accept_sealed_bids = EXCLUDED.accept_sealed_bids,
             is_custom = EXCLUDED.is_custom,
             sort_order = EXCLUDED.sort_order`,
          [
            r.role,
            r.userGroup,
            Boolean(r.view),
            Boolean(r.createEdit),
            Boolean(r.assign),
            Boolean(r.approve),
            Boolean(r.acceptSealedBids),
            Boolean(r.isCustom),
            i,
          ]
        );
      }
    }

    // 4. Users
    const userIds = state.users.map((u) => u.id);
    if (userIds.length === 0) {
      await client.query('DELETE FROM mcms_users');
    } else {
      await client.query(
        'DELETE FROM mcms_users WHERE id <> ALL($1::text[])',
        [userIds]
      );
      for (let i = 0; i < state.users.length; i += 1) {
        const u = state.users[i];
        await client.query(
          `INSERT INTO mcms_users (
             id, employee_id, title, full_name, username, email, phone,
             department, user_group, roles, branch_id, cross_branch_access,
             reporting_manager, status, portal_type, garage_id, garage_name,
             trade_license_no, vehicle_type_serviced, garage_location,
             garage_address, created_at, last_login_at, password_hash, sort_order, title_amharic
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10::jsonb, $11, $12,
             $13, $14, $15, $16, $17,
             $18, $19, $20,
             $21, $22, $23, $24, $25, $26
           )
           ON CONFLICT (id) DO UPDATE SET
             employee_id = EXCLUDED.employee_id,
             title = EXCLUDED.title,
             title_amharic = EXCLUDED.title_amharic,
             full_name = EXCLUDED.full_name,
             username = EXCLUDED.username,
             email = EXCLUDED.email,
             phone = EXCLUDED.phone,
             department = EXCLUDED.department,
             user_group = EXCLUDED.user_group,
             roles = EXCLUDED.roles,
             branch_id = EXCLUDED.branch_id,
             cross_branch_access = EXCLUDED.cross_branch_access,
             reporting_manager = EXCLUDED.reporting_manager,
             status = EXCLUDED.status,
             portal_type = EXCLUDED.portal_type,
             garage_id = EXCLUDED.garage_id,
             garage_name = EXCLUDED.garage_name,
             trade_license_no = EXCLUDED.trade_license_no,
             vehicle_type_serviced = EXCLUDED.vehicle_type_serviced,
             garage_location = EXCLUDED.garage_location,
             garage_address = EXCLUDED.garage_address,
             created_at = EXCLUDED.created_at,
             last_login_at = EXCLUDED.last_login_at,
             password_hash = EXCLUDED.password_hash,
             sort_order = EXCLUDED.sort_order`,
          [
            u.id,
            u.employeeId,
            u.title ?? null,
            u.fullName,
            u.username,
            u.email,
            u.phone,
            u.department,
            u.userGroup,
            JSON.stringify(u.roles),
            u.branchId ?? null,
            Boolean(u.crossBranchAccess),
            u.reportingManager || '',
            u.status,
            u.portalType,
            u.garageId ?? null,
            u.garageName ?? null,
            u.tradeLicenseNo ?? null,
            u.vehicleTypeServiced ?? null,
            u.garageLocation ?? null,
            u.garageAddress ?? null,
            u.createdAt,
            u.lastLoginAt ?? null,
            u.passwordHash,
            i,
            u.titleAmharic ?? null,
          ]
        );
      }
    }

    // 5. Claims
    const claimRefs = state.claims.map((c) => c.referenceNumber);
    if (claimRefs.length === 0) {
      await client.query('DELETE FROM mcms_claims');
    } else {
      await client.query(
        'DELETE FROM mcms_claims WHERE reference_number <> ALL($1::text[])',
        [claimRefs]
      );
      for (let i = 0; i < state.claims.length; i += 1) {
        const c = state.claims[i];
        await client.query(
          `INSERT INTO mcms_claims (
             reference_number, claim_number, submitted_at, status,
             branch_id, branch_name, branch_code, plate_number, policy_no,
             insured_name, policy_verification_status, assessment_request_status,
             bid_invitation_status, assigned_surveyor_id, winning_garage_id,
             payload, sort_order, updated_at
           ) VALUES (
             $1, $2, $3, $4,
             $5, $6, $7, $8, $9,
             $10, $11, $12,
             $13, $14, $15,
             $16::jsonb, $17, NOW()
           )
           ON CONFLICT (reference_number) DO UPDATE SET
             claim_number = EXCLUDED.claim_number,
             submitted_at = EXCLUDED.submitted_at,
             status = EXCLUDED.status,
             branch_id = EXCLUDED.branch_id,
             branch_name = EXCLUDED.branch_name,
             branch_code = EXCLUDED.branch_code,
             plate_number = EXCLUDED.plate_number,
             policy_no = EXCLUDED.policy_no,
             insured_name = EXCLUDED.insured_name,
             policy_verification_status = EXCLUDED.policy_verification_status,
             assessment_request_status = EXCLUDED.assessment_request_status,
             bid_invitation_status = EXCLUDED.bid_invitation_status,
             assigned_surveyor_id = EXCLUDED.assigned_surveyor_id,
             winning_garage_id = EXCLUDED.winning_garage_id,
             payload = EXCLUDED.payload,
             sort_order = EXCLUDED.sort_order,
             updated_at = NOW()`,
          [
            c.referenceNumber,
            c.claimNumber ?? null,
            c.submittedAt,
            c.status,
            c.form.branchId,
            c.branchName,
            c.branchCode,
            c.form.plateNumber,
            c.form.policyNo,
            c.form.insuredName,
            c.policyVerificationStatus,
            c.assessmentRequestStatus,
            c.bidInvitationStatus,
            c.assignedSurveyorId ?? null,
            c.winningGarageId ?? null,
            JSON.stringify(c),
            i,
          ]
        );
      }
    }

    // 6. Client key hashes
    const keyRefs = state.clientKeyHashes.map(([ref]) => ref);
    if (keyRefs.length === 0) {
      await client.query('DELETE FROM mcms_client_keys');
    } else {
      await client.query(
        'DELETE FROM mcms_client_keys WHERE reference_number_upper <> ALL($1::text[])',
        [keyRefs]
      );
      for (const [refUpper, keyHash] of state.clientKeyHashes) {
        await client.query(
          `INSERT INTO mcms_client_keys (reference_number_upper, key_hash, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (reference_number_upper) DO UPDATE SET
             key_hash = EXCLUDED.key_hash,
             updated_at = NOW()`,
          [refUpper, keyHash]
        );
      }
    }

    // 7. Inter-branch document transfers
    const transfers = state.branchTransfers || [];
    const transferIds = transfers.map((t) => t.id);
    if (transferIds.length === 0) {
      await client.query('DELETE FROM mcms_branch_transfers');
    } else {
      await client.query(
        'DELETE FROM mcms_branch_transfers WHERE id <> ALL($1::text[])',
        [transferIds]
      );
      for (let i = 0; i < transfers.length; i += 1) {
        const t = transfers[i];
        await client.query(
          `INSERT INTO mcms_branch_transfers (
             id, transfer_number, from_branch_id, target_branch_id,
             status, sent_by_user_id, sent_at, payload, sort_order
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
           ON CONFLICT (id) DO UPDATE SET
             transfer_number = EXCLUDED.transfer_number,
             from_branch_id = EXCLUDED.from_branch_id,
             target_branch_id = EXCLUDED.target_branch_id,
             status = EXCLUDED.status,
             sent_by_user_id = EXCLUDED.sent_by_user_id,
             sent_at = EXCLUDED.sent_at,
             payload = EXCLUDED.payload,
             sort_order = EXCLUDED.sort_order`,
          [
            t.id,
            t.transferNumber,
            t.fromBranchId,
            t.targetBranchId,
            t.status,
            t.sentByUserId,
            t.sentAt,
            JSON.stringify(t),
            i,
          ]
        );
      }
    }

    // 8. Audit logs (latest 250)
    const auditIds = state.auditLogs.map((a) => a.id);
    if (auditIds.length === 0) {
      await client.query('DELETE FROM mcms_audit_logs');
    } else {
      await client.query(
        'DELETE FROM mcms_audit_logs WHERE id <> ALL($1::text[])',
        [auditIds]
      );
      for (let i = 0; i < state.auditLogs.length; i += 1) {
        const a = state.auditLogs[i];
        await client.query(
          `INSERT INTO mcms_audit_logs (
             id, timestamp, actor_username, actor_role, branch_id, action, target_ref, detail, sort_order
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (id) DO UPDATE SET
             sort_order = EXCLUDED.sort_order`,
          [
            a.id,
            a.timestamp,
            a.actorUsername,
            a.actorRole,
            a.branchId,
            a.action,
            a.targetRef,
            a.detail,
            i,
          ]
        );
      }
    }

    // 9. Login history (latest 250)
    const loginIds = state.loginHistory.map((l) => l.id);
    if (loginIds.length === 0) {
      await client.query('DELETE FROM mcms_login_history');
    } else {
      await client.query(
        'DELETE FROM mcms_login_history WHERE id <> ALL($1::text[])',
        [loginIds]
      );
      for (let i = 0; i < state.loginHistory.length; i += 1) {
        const l = state.loginHistory[i];
        await client.query(
          `INSERT INTO mcms_login_history (
             id, timestamp, username, portal_type, outcome, reason, sort_order
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO UPDATE SET
             sort_order = EXCLUDED.sort_order`,
          [l.id, l.timestamp, l.username, l.portalType, l.outcome, l.reason, i]
        );
      }
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Failed to persist state to PostgreSQL:', error);
    throw new Error('PostgreSQL write failed.', { cause: error });
  } finally {
    client.release();
  }
}
