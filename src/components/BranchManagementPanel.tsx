import { useEffect, useState } from 'react';
import { Building2, FileSpreadsheet, Pencil, Plus, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import { SiteBrandingSettings } from '../types/portal';
import { BulkImportSubmitResult, ExcelBulkImportModal } from './ExcelBulkImportModal';
import { ExcelTemplateColumn, ParsedSpreadsheetRow } from '../utils/excelImport';
import { ActionDropdown } from './ActionDropdown';
import { PaginationControls, usePagination } from './PaginationControls';

const BRANCH_EXCEL_COLUMNS: ExcelTemplateColumn[] = [
  {
    key: 'name',
    header: 'Branch Name',
    required: true,
    width: 28,
    aliases: ['name', 'branch', 'office name'],
  },
  {
    key: 'code',
    header: 'Branch Code',
    required: true,
    width: 16,
    aliases: ['code', 'branch_code'],
  },
  {
    key: 'region',
    header: 'Region',
    required: true,
    width: 16,
    aliases: ['area'],
  },
  {
    key: 'address',
    header: 'Address',
    required: true,
    width: 34,
    aliases: ['physical address', 'location'],
  },
  {
    key: 'phone',
    header: 'Phone',
    required: true,
    width: 20,
    aliases: ['phone number', 'tel', 'telephone'],
  },
  {
    key: 'email',
    header: 'Email',
    required: true,
    width: 26,
    aliases: ['official email', 'email address'],
  },
  {
    key: 'amharicName',
    header: 'Amharic Name',
    width: 26,
    aliases: ['local name', 'amharic / local name', 'amharic'],
  },
  {
    key: 'parentBranch',
    header: 'Parent Branch',
    width: 22,
    aliases: ['parent branch code', 'parent', 'parent id'],
  },
  {
    key: 'fax',
    header: 'Fax',
    width: 18,
  },
  {
    key: 'adjusterDesk',
    header: 'Adjuster Desk',
    width: 26,
    aliases: ['claims adjuster desk', 'desk'],
  },
  {
    key: 'hours',
    header: 'Operating Hours',
    width: 34,
    aliases: ['hours'],
  },
];

interface BranchManagementPanelProps {
  token: string;
  branding?: SiteBrandingSettings;
  branches: BranchInfo[];
  onBranchesUpdated: (next: BranchInfo[]) => void;
  onRefresh: () => Promise<void>;
}

export function BranchManagementPanel({
  token,
  branding,
  branches,
  onBranchesUpdated,
  onRefresh,
}: BranchManagementPanelProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [amharicName, setAmharicName] = useState('');
  const [region, setRegion] = useState<'Addis Ababa' | 'Regional'>('Regional');
  const [parentBranchId, setParentBranchId] = useState(
    branches.find((b) => b.id === 'head-office')?.id || ''
  );
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [fax, setFax] = useState('');
  const [email, setEmail] = useState('');
  const [adjusterDesk, setAdjusterDesk] = useState('');
  const [hours, setHours] = useState('Mon–Fri 08:00–17:00 · Sat 08:00–12:30');

  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchInfo | null>(null);
  const [modalError, setModalError] = useState('');
  const [regionFilter, setRegionFilter] = useState<'All' | 'Addis Ababa' | 'Regional'>('All');
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  const resetFormFields = (branchList: BranchInfo[] = branches) => {
    setName('');
    setCode('');
    setAmharicName('');
    setRegion('Regional');
    setParentBranchId(branchList.find((b) => b.id === 'head-office')?.id || '');
    setAddress('');
    setPhone('');
    setFax('');
    setEmail('');
    setAdjusterDesk('');
    setHours('Mon–Fri 08:00–17:00 · Sat 08:00–12:30');
  };

  const openBranchModal = () => {
    setEditingBranch(null);
    setModalError('');
    setFeedback('');
    resetFormFields(branches);
    setBranchModalOpen(true);
  };

  const openEditBranchModal = (branch: BranchInfo) => {
    setEditingBranch(branch);
    setModalError('');
    setFeedback('');
    setName(branch.name);
    setCode(branch.code);
    setAmharicName(branch.amharicName || '');
    setRegion(branch.region);
    setParentBranchId(branch.parentBranchId || '');
    setAddress(branch.address);
    setPhone(branch.phone);
    setFax(branch.fax || '');
    setEmail(branch.email);
    setAdjusterDesk(branch.adjusterDesk || '');
    setHours(branch.hours || 'Mon–Fri 08:00–17:00 · Sat 08:00–12:30');
    setBranchModalOpen(true);
  };

  const closeBranchModal = () => {
    setBranchModalOpen(false);
    setEditingBranch(null);
    setModalError('');
  };

  useEffect(() => {
    if (!branchModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeBranchModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [branchModalOpen]);

  const filteredBranches = branches.filter((b) => {
    const matchesRegion = regionFilter === 'All' || b.region === regionFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      b.name.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q) ||
      b.address.toLowerCase().includes(q) ||
      b.email.toLowerCase().includes(q);
    return matchesRegion && matchesQuery;
  });

  const branchPagination = usePagination(
    filteredBranches,
    10,
    `${regionFilter}|${search}`
  );

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setFeedback('');
    setSubmitting(true);
    const isEditing = Boolean(editingBranch);
    try {
      const endpoint = editingBranch
        ? `/api/admin/branches/${editingBranch.id}`
        : '/api/admin/branches';
      const method = editingBranch ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          amharicName: amharicName.trim() || undefined,
          region,
          parentBranchId: parentBranchId || undefined,
          address: address.trim(),
          phone: phone.trim(),
          fax: fax.trim() || undefined,
          email: email.trim(),
          adjusterDesk: adjusterDesk.trim() || undefined,
          hours: hours.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        branch?: BranchInfo;
        branches?: BranchInfo[];
        error?: string;
      };
      if (!res.ok || !data.branch) {
        setModalError(
          data.error || (isEditing ? 'Unable to update branch.' : 'Unable to create branch.')
        );
        return;
      }
      const nextBranches = Array.isArray(data.branches) ? data.branches : branches;
      if (Array.isArray(data.branches)) {
        onBranchesUpdated(data.branches);
      }
      setFeedback(
        isEditing
          ? `Updated branch "${data.branch.name}" (${data.branch.code}).`
          : `Created branch "${data.branch.name}" (${data.branch.code}). It is now available for staff assignment and claim notifications.`
      );
      resetFormFields(nextBranches);
      setEditingBranch(null);
      setBranchModalOpen(false);
      await onRefresh();
    } catch {
      setModalError(
        isEditing ? 'Network error updating branch.' : 'Network error creating branch.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkImportBranches = async (
    validRows: ParsedSpreadsheetRow[]
  ): Promise<BulkImportSubmitResult> => {
    const res = await fetch('/api/admin/branches/bulk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        rows: validRows.map((r) => ({
          rowNumber: r.rowNumber,
          name: r.raw.name,
          code: r.raw.code,
          region: r.raw.region,
          address: r.raw.address,
          phone: r.raw.phone,
          email: r.raw.email,
          amharicName: r.raw.amharicName,
          parentBranch: r.raw.parentBranch,
          fax: r.raw.fax,
          adjusterDesk: r.raw.adjusterDesk,
          hours: r.raw.hours,
        })),
      }),
    });
    const data = (await res.json()) as BulkImportSubmitResult & {
      allBranches?: BranchInfo[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'Unable to bulk import branches.');
    }
    if (Array.isArray(data.allBranches)) {
      onBranchesUpdated(data.allBranches);
    }
    if (data.createdCount > 0) {
      setFeedback(
        `Bulk imported ${data.createdCount} branch${data.createdCount === 1 ? '' : 'es'} from Excel${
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

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Branches Directory */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Registered {branding?.organizationName || 'MCS'} Branches Directory
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                · {branches.length} Active Branches
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Active district and regional branches supporting motor claims intake and staff scoping.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(['All', 'Addis Ababa', 'Regional'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegionFilter(r)}
                  className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    regionFilter === r
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="Search branch name, code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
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
              onClick={openBranchModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add New Branch</span>
            </button>
          </div>
        </div>

        <div className="max-lg:overflow-x-auto lg:overflow-visible">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Branch Name</th>
                <th className="px-4 py-3">Parent Branch</th>
                <th className="px-4 py-3">Region</th>
                <th className="px-4 py-3">Adjuster Desk</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredBranches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      {branches.length === 0
                        ? 'No district or regional branches created yet.'
                        : 'No branches match your current filter.'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {branches.length === 0
                        ? 'Create your first Head Office, District, or Regional branch to begin assigning branch staff and routing claim notifications.'
                        : 'Try clearing your search or switching the region filter.'}
                    </p>
                    {branches.length === 0 && (
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={openBranchModal}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Create First Branch</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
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
                  </td>
                </tr>
              ) : (
                branchPagination.paginatedItems.map((b, idx) => {
                  const parentBranch = b.parentBranchId
                    ? branches.find((p) => p.id === b.parentBranchId)
                    : undefined;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">
                        {b.code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{b.name}</p>
                        <p className="text-xs text-slate-500">{b.amharicName}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {parentBranch ? (
                          <>
                            <p className="font-medium text-slate-800">{parentBranch.name}</p>
                            <p className="font-mono text-slate-500">{parentBranch.code}</p>
                          </>
                        ) : (
                          <span className="text-slate-500">Top-Level</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                        {b.region}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {b.adjusterDesk}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p className="font-mono tabular-nums">{b.phone}</p>
                        <p className="truncate max-w-[180px]">{b.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {b.address}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <ActionDropdown
                          label="Actions"
                          ariaLabel={`Actions for branch ${b.name}`}
                          openUpwards={
                            idx >= branchPagination.paginatedItems.length - 2 &&
                            branchPagination.paginatedItems.length > 2
                          }
                          items={[
                            {
                              id: 'edit-branch',
                              label: 'Edit Branch',
                              icon: Pencil,
                              onClick: () => openEditBranchModal(b),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          currentPage={branchPagination.currentPage}
          pageSize={branchPagination.pageSize}
          totalItems={branchPagination.totalItems}
          onPageChange={branchPagination.setPage}
          onPageSizeChange={branchPagination.setPageSize}
          itemLabel="branches"
        />
      </div>

      {/* Create / Edit Branch Popup Modal */}
      {branchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="branch-modal-title"
          onClick={closeBranchModal}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-5 w-5 text-[#0d1b2a] shrink-0" />
                <div>
                  <h3
                    id="branch-modal-title"
                    className="font-display text-base font-semibold text-slate-900"
                  >
                    {editingBranch
                      ? `Edit Branch — ${editingBranch.name}`
                      : 'Create District or Regional Branch'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {editingBranch
                      ? 'Update branch details, hierarchy, claims desk, or contact information. Changes apply immediately across Staff Registration and Claim Notification.'
                      : `Add new ${branding?.organizationName || 'MCS'} claim intake offices. Newly created branches appear immediately in Staff Registration and the public Accident Notification form.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeBranchModal}
                aria-label={editingBranch ? 'Close edit branch dialog' : 'Close create branch dialog'}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4 text-[#0d1b2a]" />
              </button>
            </div>

            <form onSubmit={handleSaveBranch} className="p-6">
              {modalError && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                >
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Branch Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mekelle Regional Branch"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Branch Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. REG-MK"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Region *
                  </label>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value as 'Addis Ababa' | 'Regional')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="Addis Ababa">Addis Ababa</option>
                    <option value="Regional">Regional</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Parent Branch
                  </label>
                  <select
                    value={parentBranchId}
                    onChange={(e) => setParentBranchId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="">None (Top-Level Branch)</option>
                    {branches
                      .filter((b) => !editingBranch || b.id !== editingBranch.id)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Amharic / Local Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. መቀሌ ቅርንጫፍ"
                    value={amharicName}
                    onChange={(e) => setAmharicName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. +251 34 440 2100"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Official Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. mekelle@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Physical Address *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Romanat Square, Mekelle, Tigray"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Fax (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="+251 ..."
                    value={fax}
                    onChange={(e) => setFax(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Claims Adjuster Desk
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Northern Region Claims Desk"
                    value={adjusterDesk}
                    onChange={(e) => setAdjusterDesk(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Operating Hours
                  </label>
                  <input
                    type="text"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                {!editingBranch ? (
                  <button
                    type="button"
                    onClick={() => {
                      closeBranchModal();
                      setBulkModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    <span>Bulk Import from Excel instead</span>
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeBranchModal}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {editingBranch ? (
                      <Pencil className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    {submitting
                      ? editingBranch
                        ? 'Saving Changes...'
                        : 'Creating Branch...'
                      : editingBranch
                      ? 'Save Branch Changes'
                      : 'Create Branch'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ExcelBulkImportModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title={`Bulk Import ${branding?.organizationName || 'MCS'} Branches from Excel`}
        subtitle="Upload an Excel (.xlsx) or CSV spreadsheet to register multiple district and regional branches at once."
        entityLabelPlural="branches"
        templateFileName={`${(branding?.organizationShortName || branding?.organizationName || 'MCS').replace(/[^a-zA-Z0-9_-]/g, '_')}_Branches_Template.xlsx`}
        templateSheetName="Branches"
        reportFileName="Branches_Bulk_Import_Report.xlsx"
        columns={BRANCH_EXCEL_COLUMNS}
        previewColumns={[
          { key: 'code', label: 'Code', mono: true },
          { key: 'name', label: 'Branch Name' },
          { key: 'region', label: 'Region' },
          { key: 'phone', label: 'Phone', mono: true },
          { key: 'email', label: 'Email' },
          { key: 'parentBranch', label: 'Parent Branch' },
        ]}
        sampleRows={[
          {
            name: 'Mekelle Regional Branch',
            code: 'REG-MK',
            region: 'Regional',
            address: 'Romanat Square, Mekelle, Tigray',
            phone: '+251 34 440 2100',
            email: 'mekelle@company.com',
            amharicName: 'መቀሌ ቅርንጫፍ',
            parentBranch: branches[0]?.code || 'HO-AA',
            fax: '+251 34 440 2101',
            adjusterDesk: 'Northern Region Claims Desk',
            hours: 'Mon–Fri 08:00–17:00 · Sat 08:00–12:30',
          },
          {
            name: 'Nifas Silk District Branch',
            code: 'DIST-NS',
            region: 'Addis Ababa',
            address: 'Sarbet Road, Nifas Silk Lafto, Addis Ababa',
            phone: '+251 11 371 4400',
            email: 'nifassilk@company.com',
            amharicName: 'ንፋስ ስልክ ዲስትሪክት ቅርንጫፍ',
            parentBranch: branches[0]?.code || 'HO-AA',
            fax: '',
            adjusterDesk: 'South Addis Claims Desk',
            hours: 'Mon–Fri 08:00–17:00 · Sat 08:00–12:30',
          },
        ]}
        extraNotes={[
          'Region must be "Addis Ababa" or "Regional".',
          'Parent Branch is optional and accepts an existing Branch Code (e.g. HO-AA) or Branch Name.',
        ]}
        validateRow={(raw) => {
          const branchName = (raw.name || '').trim();
          const branchCode = (raw.code || '').trim().toUpperCase();
          const regionRaw = (raw.region || '').trim().toLowerCase();
          const branchAddress = (raw.address || '').trim();
          const branchPhone = (raw.phone || '').trim();
          const branchEmail = (raw.email || '').trim();
          if (branchName.length < 3) return 'Branch Name must be at least 3 chars.';
          if (!/^[A-Z0-9-]{2,16}$/.test(branchCode)) {
            return 'Branch Code must be 2–16 chars (A–Z, 0–9, -).';
          }
          if (
            regionRaw &&
            regionRaw !== 'addis ababa' &&
            regionRaw !== 'addis' &&
            regionRaw !== 'aa' &&
            regionRaw !== 'regional' &&
            regionRaw !== 'region'
          ) {
            return 'Region must be Addis Ababa or Regional.';
          }
          if (!branchAddress || !branchPhone) {
            return 'Address and Phone are required.';
          }
          if (!branchEmail || !branchEmail.includes('@')) {
            return 'Valid Email is required.';
          }
          return null;
        }}
        getRowLabel={(raw, rowNumber) => {
          const n = (raw.name || '').trim();
          const c = (raw.code || '').trim().toUpperCase();
          return n ? `${n}${c ? ` (${c})` : ''}` : c || `Row ${rowNumber}`;
        }}
        onImport={(validRows) => handleBulkImportBranches(validRows)}
      />
    </div>
  );
}
