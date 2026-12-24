import { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  ListFilter,
  MapPin,
  PauseCircle,
  Pencil,
  Plus,
  Wrench,
  X,
} from 'lucide-react';
import {
  AccountStatus,
  PortalUserPublic,
  SiteBrandingSettings,
  VehicleTypeServiced,
} from '../types/portal';
import { BulkImportSubmitResult, ExcelBulkImportModal } from './ExcelBulkImportModal';
import { ExcelTemplateColumn, ParsedSpreadsheetRow } from '../utils/excelImport';
import { ActionDropdown, ActionDropdownItem } from './ActionDropdown';
import { PaginationControls, usePagination } from './PaginationControls';
import { StatusDropdown } from './StatusDropdown';

const GARAGE_EXCEL_COLUMNS: ExcelTemplateColumn[] = [
  {
    key: 'garageName',
    header: 'Garage Name',
    required: true,
    width: 28,
    aliases: ['name', 'service center', 'workshop name'],
  },
  {
    key: 'vehicleTypeServiced',
    header: 'Vehicle Type Serviced',
    required: true,
    width: 28,
    aliases: ['vehicle type', 'vehicles serviced', 'capability'],
  },
  {
    key: 'location',
    header: 'Location',
    required: true,
    width: 24,
    aliases: ['city', 'town', 'area'],
  },
  {
    key: 'address',
    header: 'Address',
    required: true,
    width: 32,
    aliases: ['physical address', 'full physical address'],
  },
  {
    key: 'email',
    header: 'Email',
    required: true,
    width: 26,
    aliases: ['email address', 'official email'],
  },
  {
    key: 'phone',
    header: 'Phone',
    required: true,
    width: 20,
    aliases: ['phone number', 'tel', 'mobile'],
  },
  {
    key: 'username',
    header: 'Username',
    required: true,
    width: 20,
    aliases: ['garage username', 'user name', 'login'],
  },
  {
    key: 'password',
    header: 'Password',
    required: true,
    width: 18,
    aliases: ['initial password', 'passcode'],
  },
  {
    key: 'tradeLicenseNo',
    header: 'Trade License No',
    width: 22,
    aliases: ['trade license', 'license no', 'license number'],
  },
  {
    key: 'isDealer',
    header: 'Dealer',
    width: 18,
    aliases: ['is dealer', 'dealer or not', 'authorized dealer', 'dealer status'],
  },
  {
    key: 'status',
    header: 'Status',
    width: 18,
    aliases: ['account status'],
  },
];

interface GarageRegistrationPanelProps {
  token: string;
  branding?: SiteBrandingSettings;
  garages: PortalUserPublic[];
  onRefresh: () => Promise<void>;
}

const VEHICLE_TYPE_OPTIONS: VehicleTypeServiced[] = [
  'Heavy Vehicles',
  'Light Vehicles',
  'Both Heavy and Light Vehicles',
];

export function GarageRegistrationPanel({
  token,
  branding,
  garages,
  onRefresh,
}: GarageRegistrationPanelProps) {
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [garageName, setGarageName] = useState('');
  const [vehicleTypeServiced, setVehicleTypeServiced] =
    useState<VehicleTypeServiced>('Both Heavy and Light Vehicles');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [tradeLicenseNo, setTradeLicenseNo] = useState('');
  const [isDealer, setIsDealer] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<'All' | VehicleTypeServiced>('All');
  const [dealerFilter, setDealerFilter] = useState<'All' | 'Dealer' | 'Not Dealer'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | AccountStatus>('All');

  const [editingGarage, setEditingGarage] = useState<PortalUserPublic | null>(null);
  const [editName, setEditName] = useState('');
  const [editVehicleType, setEditVehicleType] =
    useState<VehicleTypeServiced>('Both Heavy and Light Vehicles');
  const [editLocation, setEditLocation] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editIsDealer, setEditIsDealer] = useState(false);

  const [resetTarget, setResetTarget] = useState<PortalUserPublic | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const openRegisterModal = () => {
    setModalError('');
    setError('');
    setFeedback('');
    setRegisterModalOpen(true);
  };

  const closeRegisterModal = () => {
    setRegisterModalOpen(false);
    setModalError('');
  };

  const closeEditModal = () => {
    setEditingGarage(null);
    setModalError('');
  };

  const closeResetModal = () => {
    setResetTarget(null);
    setResetPasswordInput('');
    setResetPasswordConfirm('');
    setShowResetPassword(false);
  };

  useEffect(() => {
    if (!registerModalOpen && !editingGarage && !resetTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingGarage) {
          closeEditModal();
        } else if (registerModalOpen) {
          closeRegisterModal();
        } else if (resetTarget) {
          closeResetModal();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [registerModalOpen, editingGarage, resetTarget]);

  const handleRegisterGarage = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/garages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          garageName,
          vehicleTypeServiced,
          location,
          address,
          email,
          phone,
          username,
          password,
          tradeLicenseNo,
          isDealer,
          status: 'Active',
        }),
      });
      const data = (await res.json()) as { garage?: PortalUserPublic; error?: string };
      if (!res.ok) {
        setModalError(data.error || 'Unable to register garage.');
        return;
      }
      setFeedback(
        `Registered ${data.garage?.isDealer ? 'authorized dealer' : 'garage'} "${data.garage?.garageName}" (${data.garage?.vehicleTypeServiced}) with username "${data.garage?.username}".`
      );
      setGarageName('');
      setVehicleTypeServiced('Both Heavy and Light Vehicles');
      setLocation('');
      setAddress('');
      setEmail('');
      setPhone('');
      setUsername('');
      setPassword('');
      setShowPassword(false);
      setTradeLicenseNo('');
      setIsDealer(false);
      setRegisterModalOpen(false);
      await onRefresh();
    } catch {
      setModalError('Network error registering garage.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkImportGarages = async (
    validRows: ParsedSpreadsheetRow[],
    defaultPassword: string
  ): Promise<BulkImportSubmitResult> => {
    const res = await fetch('/api/admin/garages/bulk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        defaultPassword: defaultPassword || undefined,
        rows: validRows.map((r) => ({
          rowNumber: r.rowNumber,
          garageName: r.raw.garageName,
          vehicleTypeServiced: r.raw.vehicleTypeServiced,
          location: r.raw.location,
          address: r.raw.address,
          email: r.raw.email,
          phone: r.raw.phone,
          username: r.raw.username,
          password: r.raw.password,
          tradeLicenseNo: r.raw.tradeLicenseNo,
          isDealer: r.raw.isDealer,
          status: r.raw.status,
        })),
      }),
    });
    const data = (await res.json()) as BulkImportSubmitResult & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Unable to bulk import garages.');
    }
    if (data.createdCount > 0) {
      setFeedback(
        `Bulk imported ${data.createdCount} garage${data.createdCount === 1 ? '' : 's'} from Excel${
          data.failedCount > 0 ? ` (${data.failedCount} failed)` : ''
        }.`
      );
      await onRefresh();
    }
    return {
      createdCount: data.createdCount,
      failedCount: data.failedCount,
      results: data.results || [],
    };
  };

  const handleUpdateStatus = async (garageId: string, status: AccountStatus) => {
    setError('');
    setFeedback('');
    try {
      const res = await fetch(`/api/admin/users/${garageId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Unable to update garage status.');
        return;
      }
      setFeedback(`Garage status updated to ${status}.`);
      await onRefresh();
    } catch {
      setError('Network error updating garage status.');
    }
  };

  const startEditing = (garage: PortalUserPublic) => {
    setEditingGarage(garage);
    setEditName(garage.garageName || garage.fullName);
    setEditVehicleType(garage.vehicleTypeServiced || 'Both Heavy and Light Vehicles');
    setEditLocation(garage.garageLocation || '');
    setEditAddress(garage.garageAddress || '');
    setEditEmail(garage.email || '');
    setEditPhone(garage.phone || '');
    setEditIsDealer(Boolean(garage.isDealer));
    setModalError('');
    setError('');
    setFeedback('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGarage) return;
    setModalError('');
    setError('');
    setFeedback('');
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/users/${editingGarage.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          garageName: editName,
          vehicleTypeServiced: editVehicleType,
          garageLocation: editLocation,
          garageAddress: editAddress,
          email: editEmail,
          phone: editPhone,
          isDealer: editIsDealer,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setModalError(data.error || 'Unable to update garage details.');
        return;
      }
      setFeedback(`Updated garage details for "${editName}".`);
      setEditingGarage(null);
      await onRefresh();
    } catch {
      setModalError('Network error updating garage details.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetGaragePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError('');
    setFeedback('');

    if (resetPasswordInput.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (resetPasswordInput !== resetPasswordConfirm) {
      setError('Reset password confirmation does not match.');
      return;
    }

    setResettingPassword(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newPassword: resetPasswordInput }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Unable to reset garage password.');
        return;
      }
      setFeedback(
        `Password reset for garage "${resetTarget.garageName || resetTarget.fullName}" (username: ${resetTarget.username}).`
      );
      closeResetModal();
      await onRefresh();
    } catch {
      setError('Network error resetting garage password.');
    } finally {
      setResettingPassword(false);
    }
  };

  const filteredGarages = garages.filter((g) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesQuery =
      !q ||
      (g.garageName || g.fullName).toLowerCase().includes(q) ||
      (g.garageLocation || '').toLowerCase().includes(q) ||
      (g.garageAddress || '').toLowerCase().includes(q) ||
      g.username.toLowerCase().includes(q);
    const matchesVehicle =
      vehicleFilter === 'All' || g.vehicleTypeServiced === vehicleFilter;
    const matchesDealer =
      dealerFilter === 'All' ||
      (dealerFilter === 'Dealer' ? Boolean(g.isDealer) : !g.isDealer);
    const matchesStatus = statusFilter === 'All' || g.status === statusFilter;
    return matchesQuery && matchesVehicle && matchesDealer && matchesStatus;
  });

  const garagePagination = usePagination(
    filteredGarages,
    10,
    `${searchTerm}|${vehicleFilter}|${dealerFilter}|${statusFilter}`
  );

  const pendingCount = garages.filter((g) => g.status === 'Pending Approval').length;

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Registered Garages Directory */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Registered Garages Directory
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                · {garages.length} Registered · {pendingCount} Pending Approval
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Approve repair centers, filter by vehicle capability, and manage independent portal access across all branches.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Search garage, location, username..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
            />
            <select
              aria-label="Filter by vehicle type serviced"
              value={vehicleFilter}
              onChange={(e) =>
                setVehicleFilter(e.target.value as 'All' | VehicleTypeServiced)
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-emerald-800 focus:outline-none"
            >
              <option value="All">All Vehicle Types</option>
              {VEHICLE_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by dealer classification"
              value={dealerFilter}
              onChange={(e) =>
                setDealerFilter(e.target.value as 'All' | 'Dealer' | 'Not Dealer')
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-emerald-800 focus:outline-none"
            >
              <option value="All">All Garage Types</option>
              <option value="Dealer">Authorized Dealers Only</option>
              <option value="Not Dealer">Not Dealer (Independent)</option>
            </select>
            <StatusDropdown
              ariaLabel="Filter garages by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                {
                  value: 'All',
                  label: 'All Statuses',
                  icon: ListFilter,
                  count: garages.length,
                },
                {
                  value: 'Pending Approval',
                  label: 'Pending Approval',
                  icon: Clock,
                  count: garages.filter((g) => g.status === 'Pending Approval').length,
                },
                {
                  value: 'Active',
                  label: 'Active',
                  icon: CheckCircle2,
                  count: garages.filter((g) => g.status === 'Active').length,
                },
                {
                  value: 'Inactive',
                  label: 'Inactive',
                  icon: PauseCircle,
                  count: garages.filter((g) => g.status === 'Inactive').length,
                },
                {
                  value: 'Suspended',
                  label: 'Suspended',
                  icon: Ban,
                  count: garages.filter((g) => g.status === 'Suspended').length,
                },
              ]}
            />
            <button
              type="button"
              onClick={() => {
                setError('');
                setFeedback('');
                setBulkModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0d1b2a]" />
              <span>Import Excel</span>
            </button>
            <button
              type="button"
              onClick={openRegisterModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Register Garage</span>
            </button>
          </div>
        </div>

        {resetTarget && (
          <form
            onSubmit={handleResetGaragePassword}
            className="border-b border-slate-200 bg-slate-50 px-5 py-4"
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[200px] flex-1">
                <p className="text-xs font-semibold text-slate-900">
                  Reset Password for {resetTarget.garageName || resetTarget.fullName}
                </p>
                <p className="text-xs text-slate-500">
                  Set a new Garage Portal password (min 8 chars) and clear any failed-login lockout.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Garage Username
                </label>
                <input
                  type="text"
                  readOnly
                  value={resetTarget.username}
                  className="mt-1 w-48 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 select-all focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  New Password *
                </label>
                <div className="relative mt-1">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={resetPasswordInput}
                    onChange={(e) => setResetPasswordInput(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 pr-8 text-xs focus:border-emerald-800 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowResetPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                  >
                    {showResetPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Confirm Password *
                </label>
                <input
                  type={showResetPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={resetPasswordConfirm}
                  onChange={(e) => setResetPasswordConfirm(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={resettingPassword}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {resettingPassword ? 'Resetting...' : 'Update Password'}
                </button>
                <button
                  type="button"
                  onClick={closeResetModal}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {filteredGarages.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-sm font-semibold text-slate-900">
              {garages.length === 0
                ? 'No garages registered yet'
                : 'No registered garages match your current filter'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {garages.length === 0
                ? 'Click Register Garage to onboard an authorized Heavy or Light Vehicle service center.'
                : 'Adjust your search or filters, or register a new garage.'}
            </p>
            {garages.length === 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={openRegisterModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Register Garage</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setFeedback('');
                    setBulkModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#0d1b2a]" />
                  <span>Import from Excel</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="max-lg:overflow-x-auto lg:overflow-visible">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-3">Garage &amp; Username</th>
                  <th className="px-4 py-3">Vehicle Type Serviced</th>
                  <th className="px-4 py-3">Dealer</th>
                  <th className="px-4 py-3">Location &amp; Physical Address</th>
                  <th className="px-4 py-3">Contact Details</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {garagePagination.paginatedItems.map((g, idx) => (
                  <tr key={g.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {g.garageName || g.fullName}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {g.username} · {g.tradeLicenseNo || g.employeeId}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {g.vehicleTypeServiced || 'Not Specified'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          g.isDealer ? 'text-emerald-800 font-semibold' : 'text-slate-600'
                        }
                      >
                        {g.isDealer ? 'Dealer' : 'Not Dealer'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="flex items-center gap-1 font-medium text-slate-900">
                        <MapPin className="h-3 w-3 shrink-0 text-[#0d1b2a]" />
                        {g.garageLocation || 'Location not set'}
                      </p>
                      <p className="mt-0.5 text-slate-500">
                        {g.garageAddress || 'Address not set'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p>{g.email}</p>
                      <p className="font-mono text-slate-500">{g.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      <span
                        className={
                          g.status === 'Active'
                            ? 'text-emerald-800'
                            : g.status === 'Pending Approval'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }
                      >
                        {g.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {(() => {
                        const items: ActionDropdownItem[] = [
                          {
                            id: 'edit-garage',
                            label: 'Edit Garage',
                            icon: Pencil,
                            onClick: () => startEditing(g),
                          },
                          {
                            id: 'reset-garage-password',
                            label: 'Reset Password',
                            icon: KeyRound,
                            onClick: () => {
                              setResetTarget(g);
                              setResetPasswordInput('');
                              setResetPasswordConfirm('');
                              setShowResetPassword(false);
                              setError('');
                              setFeedback('');
                            },
                          },
                        ];
                        if (g.status !== 'Active') {
                          items.push({
                            id: 'activate-garage',
                            label:
                              g.status === 'Pending Approval'
                                ? 'Approve Garage'
                                : 'Activate Garage',
                            icon: CheckCircle2,
                            tone: 'primary',
                            dividerBefore: true,
                            onClick: () => handleUpdateStatus(g.id, 'Active'),
                          });
                        }
                        if (g.status === 'Active') {
                          items.push({
                            id: 'suspend-garage',
                            label: 'Suspend Garage',
                            icon: Ban,
                            tone: 'danger',
                            dividerBefore: true,
                            onClick: () => handleUpdateStatus(g.id, 'Suspended'),
                          });
                        }
                        return (
                          <ActionDropdown
                            label="Actions"
                            ariaLabel={`Actions for ${g.garageName || g.fullName}`}
                            openUpwards={
                              idx >= garagePagination.paginatedItems.length - 2 &&
                              garagePagination.paginatedItems.length > 2
                            }
                            items={items}
                          />
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControls
          currentPage={garagePagination.currentPage}
          pageSize={garagePagination.pageSize}
          totalItems={garagePagination.totalItems}
          onPageChange={garagePagination.setPage}
          onPageSizeChange={garagePagination.setPageSize}
          itemLabel="garages"
        />
      </div>

      {/* Register Garage Popup Modal */}
      {registerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="register-garage-modal-title"
          onClick={closeRegisterModal}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0d1b2a]/10 text-[#0d1b2a]">
                  <Wrench className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="register-garage-modal-title"
                    className="font-display text-base font-semibold text-slate-900"
                  >
                    Garage Registration
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Registered exclusively by System Administration. Garages operate independently (not assigned to any {branding?.organizationName || 'MCS'} branch) and may serve claims across all branches.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeRegisterModal}
                aria-label="Close register garage dialog"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4 text-[#0d1b2a]" />
              </button>
            </div>

            <form onSubmit={handleRegisterGarage} className="p-6">
              {modalError && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                >
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    1. Garage Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Name of the garage or service center"
                    value={garageName}
                    onChange={(e) => setGarageName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    2. Vehicle Type Serviced *
                  </label>
                  <select
                    required
                    value={vehicleTypeServiced}
                    onChange={(e) =>
                      setVehicleTypeServiced(e.target.value as VehicleTypeServiced)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    3. Location (City / Town / Area) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Addis Ababa — Bole Sub-City"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    4. Address (Full Physical Address) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Street, sub-city, woreda, house/plot number"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    5. Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="service@garage.et"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    6. Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+251 91 100 0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    7. Username *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. garage.kaliti"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    8. Password (min 8 chars) *
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Trade License No. (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. AA-BL-2026-4410"
                    value={tradeLicenseNo}
                    onChange={(e) => setTradeLicenseNo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    9. Dealer Classification *
                  </label>
                  <select
                    value={isDealer ? 'yes' : 'no'}
                    onChange={(e) => setIsDealer(e.target.value === 'yes')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="no">Not Dealer (Independent Garage)</option>
                    <option value="yes">Dealer (Authorized Dealer)</option>
                  </select>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
                <p className="text-xs text-slate-500">
                  Admin-registered garages are activated immediately for Garage Portal login and bid invitations.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      closeRegisterModal();
                      setBulkModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    <span>Bulk Import Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeRegisterModal}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {submitting ? 'Registering Garage...' : 'Register Garage'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Garage Popup Modal */}
      {editingGarage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-garage-modal-title"
          onClick={closeEditModal}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0d1b2a]/10 text-[#0d1b2a]">
                  <Pencil className="h-4 w-4" />
                </div>
                <div>
                  <h4
                    id="edit-garage-modal-title"
                    className="font-display text-base font-semibold text-slate-900"
                  >
                    Edit Garage Details — {editingGarage.username}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Update authorized vehicle types, location, physical address, or contact details.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Cancel editing"
              >
                <X className="h-4 w-4 text-[#0d1b2a]" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6">
              {modalError && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                >
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Garage Username
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={editingGarage.username}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 font-mono text-sm font-semibold text-slate-800 select-all focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Garage Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Vehicle Type Serviced *
                  </label>
                  <select
                    value={editVehicleType}
                    onChange={(e) =>
                      setEditVehicleType(e.target.value as VehicleTypeServiced)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Dealer Classification *
                  </label>
                  <select
                    value={editIsDealer ? 'yes' : 'no'}
                    onChange={(e) => setEditIsDealer(e.target.value === 'yes')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="no">Not Dealer (Independent Garage)</option>
                    <option value="yes">Dealer (Authorized Dealer)</option>
                  </select>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Garage Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ExcelBulkImportModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Bulk Import Garages from Excel"
        subtitle="Onboard multiple authorized repair garages at once from an Excel (.xlsx) or CSV spreadsheet as an alternative to single registration."
        entityLabelPlural="garages"
        templateFileName={`${(branding?.organizationShortName || branding?.organizationName || 'MCS').replace(/[^a-zA-Z0-9_-]/g, '_')}_Garages_Template.xlsx`}
        templateSheetName="Garages"
        reportFileName="Garages_Bulk_Import_Report.xlsx"
        columns={GARAGE_EXCEL_COLUMNS}
        previewColumns={[
          { key: 'garageName', label: 'Garage Name' },
          { key: 'username', label: 'Username', mono: true },
          { key: 'vehicleTypeServiced', label: 'Vehicle Type' },
          { key: 'isDealer', label: 'Dealer' },
          { key: 'location', label: 'Location' },
          { key: 'phone', label: 'Phone', mono: true },
          { key: 'email', label: 'Email' },
        ]}
        sampleRows={[
          {
            garageName: 'Kaliti Heavy & Light Auto Workshop',
            vehicleTypeServiced: 'Both Heavy and Light Vehicles',
            location: 'Addis Ababa — Akaki Kaliti',
            address: 'Debre Zeit Rd, Plot 44, Addis Ababa',
            email: 'kaliti.workshop@garage.et',
            phone: '+251 91 100 4411',
            username: 'garage.kaliti.auto',
            password: '',
            tradeLicenseNo: 'AA-AK-2026-8812',
            isDealer: 'No',
            status: 'Active',
          },
          {
            garageName: 'Bole Precision Motor Service',
            vehicleTypeServiced: 'Light Vehicles',
            location: 'Addis Ababa — Bole Sub-City',
            address: 'Cameroon St, Woreda 03, Addis Ababa',
            email: 'info@boleprecision.et',
            phone: '+251 91 200 7722',
            username: 'garage.bole.precision',
            password: '',
            tradeLicenseNo: 'AA-BL-2026-1029',
            isDealer: 'Yes',
            status: 'Active',
          },
        ]}
        supportsDefaultPassword={true}
        defaultPasswordHint="Optional initial portal password (min 8 chars) applied to any Excel row whose Password cell is left blank."
        extraNotes={[
          'Vehicle Type Serviced accepts "Heavy Vehicles", "Light Vehicles", or "Both Heavy and Light Vehicles" (or Heavy / Light / Both).',
          'Dealer accepts "Yes" / "Dealer" or "No" / "Not Dealer" (defaults to No when left blank).',
          'Status defaults to "Active" when left blank (or enter "Pending Approval").',
        ]}
        validateRow={(raw, defaultPw) => {
          const gName = (raw.garageName || '').trim();
          const vType = (raw.vehicleTypeServiced || '').trim().toLowerCase();
          const dealerVal = (raw.isDealer || '').trim().toLowerCase();
          const loc = (raw.location || '').trim();
          const addr = (raw.address || '').trim();
          const mail = (raw.email || '').trim();
          const tel = (raw.phone || '').trim();
          const uname = (raw.username || '').trim().toLowerCase();
          const pw = (raw.password || '').trim() || defaultPw.trim();
          if (!gName) return 'Garage Name is required.';
          if (
            ![
              'heavy',
              'heavy vehicles',
              'heavy vehicle',
              'light',
              'light vehicles',
              'light vehicle',
              'both',
              'both heavy and light',
              'both heavy and light vehicles',
              'heavy and light',
            ].includes(vType)
          ) {
            return 'Vehicle Type must be Heavy Vehicles, Light Vehicles, or Both Heavy and Light Vehicles.';
          }
          if (
            dealerVal &&
            ![
              'yes',
              'y',
              'true',
              '1',
              'dealer',
              'authorized dealer',
              'no',
              'n',
              'false',
              '0',
              'not dealer',
              'non-dealer',
              'non dealer',
              'independent',
              'independent garage',
            ].includes(dealerVal)
          ) {
            return 'Dealer column must be Yes/Dealer or No/Not Dealer.';
          }
          if (!loc || !addr) return 'Location and Address are required.';
          if (!mail || !mail.includes('@')) return 'Valid Email is required.';
          if (!tel) return 'Phone number is required.';
          if (uname.length < 3 || !/^[a-z0-9._-]+$/.test(uname)) {
            return 'Username must be 3+ chars (a-z, 0-9, ., _, -).';
          }
          if (pw.length < 8) {
            return 'Password (min 8 chars) or Batch Temporary Password required.';
          }
          return null;
        }}
        getRowLabel={(raw, rowNumber) => {
          const g = (raw.garageName || '').trim();
          const u = (raw.username || '').trim().toLowerCase();
          return g ? `${g}${u ? ` (${u})` : ''}` : u || `Row ${rowNumber}`;
        }}
        onImport={(validRows, defaultPw) =>
          handleBulkImportGarages(validRows, defaultPw)
        }
      />
    </div>
  );
}
