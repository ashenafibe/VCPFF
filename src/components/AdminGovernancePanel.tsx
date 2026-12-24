import { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  KeyRound,
  ListFilter,
  PauseCircle,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  AccountStatus,
  AuditLogEntry,
  LoginHistoryEntry,
  PortalUserPublic,
  RolePermissionEntry,
  SiteBrandingSettings,
  StaffRole,
  UserGroup,
} from '../types/portal';

import { isAdminStaffRole } from '../utils/roleHelpers';
import { BulkImportSubmitResult, ExcelBulkImportModal } from './ExcelBulkImportModal';
import {
  ExcelExportColumn,
  ExcelTemplateColumn,
  exportRowsToXlsx,
  ParsedSpreadsheetRow,
} from '../utils/excelImport';
import { ActionDropdown, ActionDropdownItem } from './ActionDropdown';
import { PaginationControls, usePagination } from './PaginationControls';
import { StatusDropdown } from './StatusDropdown';

const STAFF_EXCEL_COLUMNS: ExcelTemplateColumn[] = [
  {
    key: 'fullName',
    header: 'Full Name',
    required: true,
    width: 26,
    aliases: ['name', 'staff name', 'employee name'],
  },
  {
    key: 'fullNameAmharic',
    header: 'Full Name (Amharic)',
    width: 26,
    aliases: ['amharic full name', 'amharic name', 'full name amharic', 'ሙሉ ስም'],
  },
  {
    key: 'username',
    header: 'Username',
    required: true,
    width: 20,
    aliases: ['staff username', 'user name', 'login'],
  },
  {
    key: 'roles',
    header: 'Roles',
    required: true,
    width: 26,
    aliases: ['role', 'primary role', 'assigned roles'],
  },
  {
    key: 'branch',
    header: 'Assigned Branch',
    width: 22,
    aliases: ['branch', 'branch code', 'branch id', 'branch name'],
  },
  {
    key: 'password',
    header: 'Password',
    required: true,
    width: 18,
    aliases: ['initial password', 'passcode'],
  },
  {
    key: 'employeeId',
    header: 'Employee ID',
    width: 18,
    aliases: ['employeeid', 'emp id', 'id'],
  },
  {
    key: 'title',
    header: 'Job Title',
    width: 18,
    aliases: ['title', 'position'],
  },
  {
    key: 'titleAmharic',
    header: 'Job Title (Amharic)',
    width: 24,
    aliases: ['amharic job title', 'amharic title', 'title amharic', 'titleamharic', 'የስራ መደብ'],
  },
  {
    key: 'email',
    header: 'Email',
    width: 26,
    aliases: ['official email', 'email address'],
  },
  {
    key: 'phone',
    header: 'Phone',
    width: 20,
    aliases: ['phone number', 'tel', 'mobile'],
  },
  {
    key: 'department',
    header: 'Department',
    width: 24,
  },
  {
    key: 'userGroup',
    header: 'User Group',
    width: 22,
    aliases: ['group'],
  },
  {
    key: 'reportingManager',
    header: 'Reporting Manager',
    width: 22,
    aliases: ['manager'],
  },
  {
    key: 'crossBranchAccess',
    header: 'Cross-Branch Access',
    width: 20,
    aliases: ['cross branch', 'crossbranch'],
  },
];

interface AdminGovernancePanelProps {
  token: string;
  activeTab: 'users' | 'roles' | 'audit';
  branding?: SiteBrandingSettings;
  users: PortalUserPublic[];
  branches?: BranchInfo[];
  roleMatrix: RolePermissionEntry[];
  auditLogs: AuditLogEntry[];
  loginHistory: LoginHistoryEntry[];
  onOpenBranches?: () => void;
  onRefresh: () => Promise<void>;
}

const ALL_ROLES: StaffRole[] = [
  'Super Admin',
  'System Admin',
  'Director',
  'Vice Director',
  'Recovery Director',
  'Auditor',
  'Underwriting Manager',
  'Underwriter',
  'Claim Manager',
  'Branch Supervisor',
  'Claim Adjuster',
  'Investigator',
  'Recovery Collector',
  'Secretary',
  'Surveyor Head',
  'Surveyor Supervisor',
  'Surveyor',
  'Garage Supervisor',
  'Mechanic',
  'Non-Technical Manager',
  'Handover Officer',
  'Tower Supervisor',
];

export function AdminGovernancePanel({
  token,
  activeTab,
  branding,
  users,
  branches = [],
  roleMatrix,
  auditLogs,
  loginHistory,
  onOpenBranches,
  onRefresh,
}: AdminGovernancePanelProps) {
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Isolated Staff Registration modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffBulkModalOpen, setStaffBulkModalOpen] = useState(false);
  const [staffModalError, setStaffModalError] = useState('');
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [title, setTitle] = useState('');
  const [titleAmharic, setTitleAmharic] = useState('');
  const [fullName, setFullName] = useState('');
  const [fullNameAmharic, setFullNameAmharic] = useState('');
  const [username, setUsername] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Motor Claims Operations');
  const [userGroup, setUserGroup] = useState<UserGroup>('Operational');
  const [selectedRoles, setSelectedRoles] = useState<StaffRole[]>(['Claim Adjuster']);
  const [branchId, setBranchId] = useState(() => branches[0]?.id || '');
  const [reportingManager, setReportingManager] = useState('Branch Manager');
  const [crossBranchAccess, setCrossBranchAccess] = useState(false);
  const [password, setPassword] = useState('');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffStatusFilter, setStaffStatusFilter] = useState<'All' | AccountStatus>('All');

  useEffect(() => {
    if (branches.length > 0 && !branches.some((b) => b.id === branchId)) {
      setBranchId(branches[0].id);
    } else if (branches.length === 0 && branchId !== '') {
      setBranchId('');
    }
  }, [branches, branchId]);

  const openStaffModal = () => {
    setStaffModalError('');
    setError('');
    setFeedback('');
    if (!branches.some((b) => b.id === branchId)) {
      setBranchId(branches[0]?.id || '');
    }
    setStaffModalOpen(true);
  };

  const closeStaffModal = () => {
    setStaffModalOpen(false);
    setStaffModalError('');
  };

  useEffect(() => {
    if (!staffModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeStaffModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [staffModalOpen]);

  // Admin password reset for staff/admin accounts
  const [resetTarget, setResetTarget] = useState<PortalUserPublic | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);

  // Edit staff details, role & branch modal
  const [editTarget, setEditTarget] = useState<PortalUserPublic | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editTitleAmharic, setEditTitleAmharic] = useState<string>('');
  const [editFullName, setEditFullName] = useState<string>('');
  const [editFullNameAmharic, setEditFullNameAmharic] = useState<string>('');
  const [editRoles, setEditRoles] = useState<StaffRole[]>(['Claim Adjuster']);
  const [editUserGroup, setEditUserGroup] = useState<UserGroup>('Operational');
  const [editBranchId, setEditBranchId] = useState<string>('');
  const [editCrossBranch, setEditCrossBranch] = useState<boolean>(false);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const openEditModal = (u: PortalUserPublic) => {
    setEditError('');
    setError('');
    setFeedback('');
    setEditTarget(u);
    setEditTitle(u.title || '');
    setEditTitleAmharic(u.titleAmharic || '');
    setEditFullName(u.fullName);
    setEditFullNameAmharic(u.fullNameAmharic || '');
    setEditRoles(u.roles.length > 0 ? [...u.roles] : ['Claim Adjuster']);
    setEditUserGroup(
      u.userGroup === 'External Garage' ? 'Operational' : u.userGroup
    );
    const resolvedBranch =
      u.branchId && branches.some((b) => b.id === u.branchId)
        ? u.branchId
        : branches[0]?.id || '';
    setEditBranchId(resolvedBranch);
    setEditCrossBranch(Boolean(u.crossBranchAccess));
  };

  const closeEditModal = () => {
    setEditTarget(null);
    setEditError('');
  };

  useEffect(() => {
    if (!editTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeEditModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editTarget]);

  // Create custom role popup modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleModalError, setRoleModalError] = useState('');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleGroup, setNewRoleGroup] = useState<UserGroup>('Operational');
  const [newRoleView, setNewRoleView] = useState(true);
  const [newRoleCreateEdit, setNewRoleCreateEdit] = useState(false);
  const [newRoleAssign, setNewRoleAssign] = useState(false);
  const [newRoleApprove, setNewRoleApprove] = useState(false);
  const [newRoleAcceptSealedBids, setNewRoleAcceptSealedBids] = useState(false);
  const [creatingRole, setCreatingRole] = useState(false);

  const openRoleModal = () => {
    setRoleModalError('');
    setError('');
    setFeedback('');
    setRoleModalOpen(true);
  };

  const closeRoleModal = () => {
    setRoleModalOpen(false);
    setRoleModalError('');
  };

  useEffect(() => {
    if (!roleModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeRoleModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [roleModalOpen]);

  const selectableRoles: StaffRole[] =
    roleMatrix.length > 0
      ? roleMatrix
          .filter((r) => r.role !== 'Garage Partner')
          .map((r) => r.role)
      : ALL_ROLES;

  const staffUsers = users.filter((u) => u.portalType === 'staff');
  const filteredStaff = staffUsers.filter((u) => {
    const matchesStatus =
      staffStatusFilter === 'All' || u.status === staffStatusFilter;
    if (!matchesStatus) return false;
    const q = staffSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.title || '').toLowerCase().includes(q) ||
      (u.titleAmharic || '').toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      (u.fullNameAmharic || '').toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.employeeId.toLowerCase().includes(q) ||
      u.roles.some((r) => r.toLowerCase().includes(q))
    );
  });

  const staffPagination = usePagination(
    filteredStaff,
    10,
    `${staffStatusFilter}|${staffSearch}`
  );

  const handleExportStaffExcel = async () => {
    setError('');
    setFeedback('');
    if (filteredStaff.length === 0) {
      setError('No internal staff accounts match the current filter to export.');
      return;
    }
    const orgSlug =
      (branding?.organizationShortName || branding?.organizationName || 'MCS').replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      ) || 'MCS';
    const exportColumns: ExcelExportColumn[] = [
      { key: 'employeeId', header: 'Employee ID', width: 16 },
      { key: 'fullName', header: 'Full Name', width: 26 },
      { key: 'fullNameAmharic', header: 'Full Name (Amharic)', width: 26 },
      { key: 'username', header: 'Username', width: 20 },
      { key: 'title', header: 'Job Title', width: 20 },
      { key: 'titleAmharic', header: 'Job Title (Amharic)', width: 24 },
      { key: 'userGroup', header: 'User Group', width: 22 },
      { key: 'roles', header: 'Roles', width: 28 },
      { key: 'branch', header: 'Assigned Branch', width: 28 },
      { key: 'crossBranchAccess', header: 'Cross-Branch Access', width: 20 },
      { key: 'department', header: 'Department', width: 24 },
      { key: 'reportingManager', header: 'Reporting Manager', width: 22 },
      { key: 'email', header: 'Email', width: 28 },
      { key: 'phone', header: 'Phone', width: 18 },
      { key: 'status', header: 'Status', width: 16 },
      { key: 'createdAt', header: 'Created At', width: 20 },
      { key: 'lastLoginAt', header: 'Last Login', width: 20 },
    ];
    const rows = filteredStaff.map((u) => {
      const matchedBranch = u.branchId
        ? branches.find((b) => b.id === u.branchId)
        : undefined;
      return {
        employeeId: u.employeeId || '',
        fullName: u.fullName || '',
        fullNameAmharic: u.fullNameAmharic || '',
        username: u.username || '',
        title: u.title || '',
        titleAmharic: u.titleAmharic || '',
        userGroup: u.userGroup || '',
        roles: u.roles.join(', '),
        branch: matchedBranch
          ? `${matchedBranch.name} (${matchedBranch.code})`
          : u.branchId || 'System-Wide (No Branch)',
        crossBranchAccess: u.crossBranchAccess ? 'Yes' : 'No',
        department: u.department || '',
        reportingManager: u.reportingManager || '',
        email: u.email || '',
        phone: u.phone || '',
        status: u.status || '',
        createdAt: u.createdAt || '',
        lastLoginAt: u.lastLoginAt || '',
      };
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    try {
      await exportRowsToXlsx(
        `${orgSlug}_Internal_Staff_Users_${dateStamp}.xlsx`,
        'Internal Staff',
        exportColumns,
        rows
      );
      setFeedback(
        `Exported ${rows.length} internal staff user${rows.length === 1 ? '' : 's'} to Excel.`
      );
    } catch {
      setError('Unable to generate internal staff Excel export.');
    }
  };

  const handleCreatePrimaryRoleChange = (nextRole: StaffRole) => {
    const nextIsAdmin = isAdminStaffRole(nextRole);
    setSelectedRoles((prev) => {
      const compatibleExisting = prev.filter(
        (r) => r !== nextRole && isAdminStaffRole(r) === nextIsAdmin
      );
      return [nextRole, ...compatibleExisting];
    });
    const matchedMatrix = roleMatrix.find((r) => r.role === nextRole);
    if (matchedMatrix && matchedMatrix.userGroup !== 'External Garage') {
      setUserGroup(matchedMatrix.userGroup);
    }
    if (nextRole === 'Surveyor Head') {
      const headOfficeBranch = branches.find(
        (b) =>
          b.id === 'head-office' ||
          b.code.toUpperCase().startsWith('HO-') ||
          b.name.toLowerCase().includes('head office')
      );
      if (headOfficeBranch) {
        setBranchId(headOfficeBranch.id);
      }
    }
  };

  const handleToggleCreateSecondaryRole = (role: StaffRole) => {
    setSelectedRoles((prev) => {
      const primary = prev[0];
      if (role === primary) return prev;
      if (isAdminStaffRole(role) !== isAdminStaffRole(primary)) {
        return prev;
      }
      return prev.includes(role)
        ? prev.filter((r) => r !== role)
        : [...prev, role];
    });
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffModalError('');
    setError('');
    setFeedback('');
    setCreatingStaff(true);
    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          titleAmharic,
          fullName,
          fullNameAmharic,
          username,
          employeeId,
          email,
          phone,
          department,
          userGroup,
          roles: selectedRoles,
          branchId,
          crossBranchAccess,
          reportingManager,
          password,
        }),
      });
      const data = (await res.json()) as { user?: PortalUserPublic; error?: string };
      if (!res.ok) {
        setStaffModalError(data.error || 'Unable to register staff account.');
        return;
      }
      setFeedback(
        `Registered internal staff account "${data.user?.username}" (${data.user?.roles.join(', ')}).`
      );
      setTitle('');
      setTitleAmharic('');
      setFullName('');
      setFullNameAmharic('');
      setUsername('');
      setEmployeeId('');
      setEmail('');
      setPhone('');
      setPassword('');
      setUserGroup('Operational');
      setSelectedRoles(['Claim Adjuster']);
      setCrossBranchAccess(false);
      setStaffModalOpen(false);
      await onRefresh();
    } catch {
      setStaffModalError('Network error registering staff account.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleBulkImportStaff = async (
    validRows: ParsedSpreadsheetRow[],
    defaultPassword: string
  ): Promise<BulkImportSubmitResult> => {
    const res = await fetch('/api/admin/staff/bulk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        defaultPassword: defaultPassword || undefined,
        rows: validRows.map((r) => ({
          rowNumber: r.rowNumber,
          fullName: r.raw.fullName,
          fullNameAmharic: r.raw.fullNameAmharic,
          username: r.raw.username,
          roles: r.raw.roles,
          branch: r.raw.branch,
          password: r.raw.password,
          employeeId: r.raw.employeeId,
          title: r.raw.title,
          titleAmharic: r.raw.titleAmharic,
          email: r.raw.email,
          phone: r.raw.phone,
          department: r.raw.department,
          userGroup: r.raw.userGroup,
          reportingManager: r.raw.reportingManager,
          crossBranchAccess: r.raw.crossBranchAccess,
        })),
      }),
    });
    const data = (await res.json()) as BulkImportSubmitResult & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Unable to bulk import staff accounts.');
    }
    if (data.createdCount > 0) {
      setFeedback(
        `Bulk imported ${data.createdCount} staff account${data.createdCount === 1 ? '' : 's'} from Excel${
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

  const handleUpdateStatus = async (userId: string, status: AccountStatus) => {
    setError('');
    setFeedback('');
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Unable to update user status.');
        return;
      }
      setFeedback(`Account status updated to ${status}.`);
      await onRefresh();
    } catch {
      setError('Network error updating user.');
    }
  };

  const handleEditRoleChange = (nextRole: StaffRole) => {
    const nextIsAdmin = isAdminStaffRole(nextRole);
    setEditRoles((prev) => {
      const compatibleExisting = prev.filter(
        (r) => r !== nextRole && isAdminStaffRole(r) === nextIsAdmin
      );
      return [nextRole, ...compatibleExisting];
    });
    const matchedMatrix = roleMatrix.find((r) => r.role === nextRole);
    if (matchedMatrix && matchedMatrix.userGroup !== 'External Garage') {
      setEditUserGroup(matchedMatrix.userGroup);
    }
  };

  const handleToggleEditSecondaryRole = (role: StaffRole) => {
    setEditRoles((prev) => {
      const primary = prev[0];
      if (role === primary) return prev;
      if (isAdminStaffRole(role) !== isAdminStaffRole(primary)) {
        return prev;
      }
      return prev.includes(role)
        ? prev.filter((r) => r !== role)
        : [...prev, role];
    });
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');
    setError('');
    setFeedback('');
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: editTitle.trim(),
          titleAmharic: editTitleAmharic.trim(),
          fullName: editFullName.trim(),
          fullNameAmharic: editFullNameAmharic.trim(),
          roles: editRoles,
          userGroup: editUserGroup,
          branchId: editBranchId,
          crossBranchAccess: editCrossBranch,
        }),
      });
      const data = (await res.json()) as { user?: PortalUserPublic; error?: string };
      if (!res.ok) {
        setEditError(data.error || 'Unable to update staff role and branch.');
        return;
      }
      const branchLabel = editBranchId
        ? branches.find((b) => b.id === editBranchId)?.name || editBranchId
        : 'System-Wide (No Branch)';
      setFeedback(
        `Updated "${editTarget.username}" to ${editRoles.join(', ')} at ${branchLabel}.`
      );
      setEditTarget(null);
      await onRefresh();
    } catch {
      setEditError('Network error updating staff role and branch.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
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
        setError(data.error || 'Unable to reset user password.');
        return;
      }
      setFeedback(
        `Password reset for "${resetTarget.username}" (${resetTarget.roles.join(', ')}).`
      );
      setResetTarget(null);
      setResetPasswordInput('');
      setResetPasswordConfirm('');
      await onRefresh();
    } catch {
      setError('Network error resetting user password.');
    } finally {
      setResettingPassword(false);
    }
  };

  const handleTogglePermission = async (
    role: StaffRole,
    field: 'view' | 'createEdit' | 'assign' | 'approve' | 'acceptSealedBids',
    currentVal: boolean
  ) => {
    setError('');
    try {
      const res = await fetch(`/api/admin/roles/${encodeURIComponent(role)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ [field]: !currentVal }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error || 'Unable to update permission.');
        return;
      }
      await onRefresh();
    } catch {
      setError('Network error updating permission.');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleModalError('');
    setError('');
    setFeedback('');
    setCreatingRole(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          roleName: newRoleName.trim(),
          userGroup: newRoleGroup,
          view: newRoleView,
          createEdit: newRoleCreateEdit,
          assign: newRoleAssign,
          approve: newRoleGroup === 'System Administration' ? false : newRoleApprove,
          acceptSealedBids:
            newRoleGroup === 'System Administration' ? false : newRoleAcceptSealedBids,
        }),
      });
      const data = (await res.json()) as {
        role?: RolePermissionEntry;
        error?: string;
      };
      if (!res.ok || !data.role) {
        setRoleModalError(data.error || 'Unable to create role.');
        return;
      }
      setFeedback(
        `Created role "${data.role.role}" under ${data.role.userGroup}. It is now available in Staff Registration.`
      );
      setNewRoleName('');
      setNewRoleGroup('Operational');
      setNewRoleView(true);
      setNewRoleCreateEdit(false);
      setNewRoleAssign(false);
      setNewRoleApprove(false);
      setNewRoleAcceptSealedBids(false);
      setRoleModalOpen(false);
      await onRefresh();
    } catch {
      setRoleModalError('Network error creating role.');
    } finally {
      setCreatingRole(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="space-y-6">
          {branches.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-amber-950">
                  No {branding?.organizationName || 'MCS'} branches configured yet
                </p>
                <p className="mt-0.5 text-xs text-amber-900">
                  Super Admin is active system-wide. Create at least one branch in Branch Management before registering branch staff.
                </p>
              </div>
              {onOpenBranches && (
                <button
                  type="button"
                  onClick={onOpenBranches}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                >
                  Open Branch Management
                </button>
              )}
            </div>
          )}

          {/* Registered Internal Staff Directory */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Internal Staff Directory
                  </h3>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    · {staffUsers.length} Staff Accounts
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Manage {branding?.organizationName || 'MCS'} branch officers, technical surveyors, underwriters, and supervisors. External garages are managed separately in Garage Registration.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  placeholder="Search staff name, ID, role..."
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                />
                <StatusDropdown
                  ariaLabel="Filter staff by status"
                  value={staffStatusFilter}
                  onChange={setStaffStatusFilter}
                  options={[
                    {
                      value: 'All',
                      label: 'All Statuses',
                      icon: ListFilter,
                      count: staffUsers.length,
                    },
                    {
                      value: 'Active',
                      label: 'Active',
                      icon: CheckCircle2,
                      count: staffUsers.filter((u) => u.status === 'Active').length,
                    },
                    {
                      value: 'Pending Approval',
                      label: 'Pending Approval',
                      icon: Clock,
                      count: staffUsers.filter((u) => u.status === 'Pending Approval')
                        .length,
                    },
                    {
                      value: 'Inactive',
                      label: 'Inactive',
                      icon: PauseCircle,
                      count: staffUsers.filter((u) => u.status === 'Inactive').length,
                    },
                    {
                      value: 'Suspended',
                      label: 'Suspended',
                      icon: Ban,
                      count: staffUsers.filter((u) => u.status === 'Suspended').length,
                    },
                  ]}
                />
                <button
                  type="button"
                  disabled={filteredStaff.length === 0}
                  onClick={handleExportStaffExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setFeedback('');
                    setStaffBulkModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#0d1b2a]" />
                  <span>Import Excel</span>
                </button>
                <button
                  type="button"
                  onClick={openStaffModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add New</span>
                </button>
              </div>
            </div>

            {resetTarget && (
              <form
                onSubmit={handleResetUserPassword}
                className="border-b border-slate-200 bg-slate-50 px-5 py-4"
              >
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[200px] flex-1">
                    <p className="text-xs font-semibold text-slate-900">
                      Reset Password for {resetTarget.fullName} ({resetTarget.username})
                    </p>
                    <p className="text-xs text-slate-500">
                      Set a new password (min 8 chars) and clear any failed-login lockout.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      New Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={resetPasswordInput}
                      onChange={(e) => setResetPasswordInput(e.target.value)}
                      className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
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
                      onClick={() => {
                        setResetTarget(null);
                        setResetPasswordInput('');
                        setResetPasswordConfirm('');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="max-lg:overflow-x-auto lg:overflow-visible">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Job Title</th>
                    <th className="px-4 py-3">User Group &amp; Role(s)</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {staffPagination.paginatedItems.map((u, idx) => (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{u.fullName}</p>
                        {u.fullNameAmharic && (
                          <p className="text-xs text-slate-700">{u.fullNameAmharic}</p>
                        )}
                        <p className="font-mono text-xs text-slate-500">
                          {u.username} · {u.employeeId}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <p className="font-medium text-slate-800 whitespace-nowrap">
                          {u.title || '—'}
                        </p>
                        {u.titleAmharic && (
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {u.titleAmharic}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <p className="font-medium">{u.userGroup}</p>
                        <p className="text-slate-500">{u.roles.join(', ')}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <p>
                          {u.branchId
                            ? branches.find((b) => b.id === u.branchId)?.name || u.branchId
                            : 'System-Wide (No Branch)'}
                        </p>
                        {u.crossBranchAccess && (
                          <p className="text-slate-500">Cross-Branch Access</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        <span
                          className={
                            u.status === 'Active'
                              ? 'text-emerald-800'
                              : u.status === 'Pending Approval'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {(() => {
                          const canRestrict =
                            u.status === 'Active' &&
                            !u.roles.includes('Super Admin') &&
                            !u.roles.includes('System Admin');
                          const items: ActionDropdownItem[] = [
                            {
                              id: 'edit-staff',
                              label: 'Edit Staff Account',
                              icon: Pencil,
                              onClick: () => openEditModal(u),
                            },
                            {
                              id: 'reset-password',
                              label: 'Reset Password',
                              icon: KeyRound,
                              onClick: () => {
                                setResetTarget(u);
                                setResetPasswordInput('');
                                setResetPasswordConfirm('');
                                setError('');
                                setFeedback('');
                              },
                            },
                          ];
                          if (u.status !== 'Active') {
                            items.push({
                              id: 'activate-staff',
                              label: 'Activate Account',
                              icon: CheckCircle2,
                              tone: 'primary',
                              dividerBefore: true,
                              onClick: () => handleUpdateStatus(u.id, 'Active'),
                            });
                          }
                          if (canRestrict) {
                            items.push({
                              id: 'deactivate-staff',
                              label: 'Deactivate Account',
                              icon: PauseCircle,
                              dividerBefore: true,
                              onClick: () => handleUpdateStatus(u.id, 'Inactive'),
                            });
                            items.push({
                              id: 'suspend-staff',
                              label: 'Suspend Account',
                              icon: Ban,
                              tone: 'danger',
                              onClick: () => handleUpdateStatus(u.id, 'Suspended'),
                            });
                          }
                          return (
                            <ActionDropdown
                              label="Actions"
                              ariaLabel={`Actions for ${u.fullName}`}
                              openUpwards={
                                idx >= staffPagination.paginatedItems.length - 2 &&
                                staffPagination.paginatedItems.length > 2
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
            <PaginationControls
              currentPage={staffPagination.currentPage}
              pageSize={staffPagination.pageSize}
              totalItems={staffPagination.totalItems}
              onPageChange={staffPagination.setPage}
              onPageSizeChange={staffPagination.setPageSize}
              itemLabel="staff accounts"
            />
          </div>

          <datalist id="staff-title-suggestions">
            <option value="Director" />
            <option value="Manager" />
            <option value="Team Lead" />
            <option value="Lead" />
            <option value="Supervisor" />
            <option value="Head of Claims" />
            <option value="Senior Officer" />
            <option value="Claims Officer" />
            <option value="Underwriting Officer" />
            <option value="Principal Surveyor" />
          </datalist>
          <datalist id="staff-title-amharic-suggestions">
            <option value="ዳይሬክተር" />
            <option value="የካሳ ክፍል ኃላፊ" />
            <option value="ከፍተኛ የካሳ ባለሙያ" />
            <option value="የካሳ ባለሙያ / አስተካካይ" />
            <option value="የመድን ውል ኃላፊ" />
            <option value="የመድን ውል ባለሙያ" />
            <option value="የቴክኒክ ሰርቬይ ኃላፊ" />
            <option value="የቴክኒክ ሰርቬየር" />
            <option value="የሎጂስቲክስ እና ርክክብ ኃላፊ" />
            <option value="የተሽከርካሪ ርክክብ ባለሙያ" />
            <option value="የተሽከርካሪ መጎተቻ ተቆጣጣሪ" />
            <option value="የጨረታ ኮሚቴ ጸሐፊ" />
            <option value="የውስጥ ኦዲተር" />
            <option value="ሲስተም አድሚን" />
          </datalist>

          {/* Staff Registration Popup Modal */}
          {staffModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="staff-register-modal-title"
              onClick={closeStaffModal}
            >
              <div
                className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
                  <div>
                    <h3
                      id="staff-register-modal-title"
                      className="font-display text-base font-semibold text-slate-900"
                    >
                      Internal Staff Registration (UM-001)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Dedicated to {branding?.organizationName || 'MCS'} internal employees across Operational, Technical, Non-Technical, and Admin roles.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeStaffModal}
                    aria-label="Close staff registration dialog"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <X className="h-4 w-4 text-[#0d1b2a]" />
                  </button>
                </div>

                <form onSubmit={handleCreateStaff} className="p-6">
                  {staffModalError && (
                    <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                      {staffModalError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Full Name (Amharic / ሙሉ ስም)
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        placeholder="ለምሳሌ፡ አበበ በቀለ"
                        value={fullNameAmharic}
                        onChange={(e) => setFullNameAmharic(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Job Title
                      </label>
                      <input
                        type="text"
                        list="staff-title-suggestions"
                        maxLength={60}
                        placeholder="e.g. Director, Manager, Lead"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Job Title (Amharic / የስራ መደብ)
                      </label>
                      <input
                        type="text"
                        list="staff-title-amharic-suggestions"
                        maxLength={100}
                        placeholder="ለምሳሌ፡ የካሳ ክፍል ኃላፊ"
                        value={titleAmharic}
                        onChange={(e) => setTitleAmharic(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Employee ID
                      </label>
                      <input
                        type="text"
                        placeholder={`e.g. ${branding?.idPrefix || 'EIC-'}OP-204`}
                        value={employeeId}
                        onChange={(e) => setEmployeeId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Assigned Branch
                      </label>
                      <select
                        value={branchId}
                        onChange={(e) => setBranchId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      >
                        {branches.length === 0 ? (
                          <option value="">System-Wide (Create a branch first for branch staff)</option>
                        ) : (
                          branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        User Group
                      </label>
                      <select
                        value={userGroup}
                        onChange={(e) => setUserGroup(e.target.value as UserGroup)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      >
                        <option value="Operational">Operational</option>
                        <option value="Technical">Technical</option>
                        <option value="Non-Technical">Non-Technical</option>
                        <option value="System Administration">System Administration</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Primary Role *
                      </label>
                      <select
                        value={selectedRoles[0] || 'Claim Adjuster'}
                        onChange={(e) =>
                          handleCreatePrimaryRoleChange(e.target.value as StaffRole)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      >
                        {selectableRoles.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Department
                      </label>
                      <input
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Official Email
                      </label>
                      <input
                        type="email"
                        placeholder="name@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        placeholder="+251 11 551 2400"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Reporting Manager
                      </label>
                      <input
                        type="text"
                        value={reportingManager}
                        onChange={(e) => setReportingManager(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Staff Username *
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Initial Password (min 8 chars) *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-800">
                        Additional Role Privileges (Optional)
                      </p>
                      <span className="text-[11px] text-slate-500">
                        Assigned: {selectedRoles.join(', ')}
                      </span>
                    </div>
                    {(selectedRoles.includes('Director') ||
                      selectedRoles.includes('Vice Director')) && (
                      <p className="mt-1.5 text-xs text-emerald-900">
                        Director and Vice Director include full Claim (Claim Adjuster &amp; Claim Manager) and Underwriting (Underwriter &amp; Underwriting Manager) privileges, plus exclusive post-confirmation and post-verification editing authority.
                      </p>
                    )}
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {selectableRoles.map((roleOption) => {
                        const primary = selectedRoles[0];
                        const isPrimary = roleOption === primary;
                        const incompatible =
                          isAdminStaffRole(roleOption) !== isAdminStaffRole(primary);
                        const checked = selectedRoles.includes(roleOption);
                        return (
                          <label
                            key={roleOption}
                            className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                              incompatible
                                ? 'cursor-not-allowed border-slate-200 bg-slate-100/70 text-slate-400'
                                : checked
                                ? 'border-emerald-700 bg-white text-slate-900'
                                : 'cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isPrimary || incompatible}
                              onChange={() => handleToggleCreateSecondaryRole(roleOption)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800"
                            />
                            <span className="truncate">
                              {roleOption}
                              {isPrimary ? ' (Primary)' : ''}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={crossBranchAccess}
                        onChange={(e) => setCrossBranchAccess(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                      />
                      Grant Head-Office Cross-Branch Visibility (BR-020)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          closeStaffModal();
                          setStaffBulkModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-[#0d1b2a]" />
                        <span>Bulk Import Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={closeStaffModal}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingStaff}
                        className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {creatingStaff ? 'Registering...' : 'Register Staff Account'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}

          <ExcelBulkImportModal
            open={staffBulkModalOpen}
            onClose={() => setStaffBulkModalOpen(false)}
            title="Bulk Import Staff Accounts from Excel"
            subtitle="Register multiple internal employees at once by uploading an Excel (.xlsx) or CSV spreadsheet as an alternative to the single-staff form."
            entityLabelPlural="staff accounts"
            templateFileName={`${(branding?.organizationShortName || branding?.organizationName || 'MCS').replace(/[^a-zA-Z0-9_-]/g, '_')}_Staff_Registration_Template.xlsx`}
            templateSheetName="Staff Accounts"
            reportFileName="Staff_Bulk_Import_Report.xlsx"
            columns={STAFF_EXCEL_COLUMNS}
            previewColumns={[
              { key: 'fullName', label: 'Full Name' },
              { key: 'fullNameAmharic', label: 'Amharic Name' },
              { key: 'username', label: 'Username', mono: true },
              { key: 'title', label: 'Job Title' },
              { key: 'titleAmharic', label: 'Amharic Title' },
              { key: 'roles', label: 'Role(s)' },
              { key: 'branch', label: 'Branch' },
              { key: 'employeeId', label: 'Employee ID', mono: true },
            ]}
            sampleRows={[
              {
                fullName: 'Abebe Bekele',
                fullNameAmharic: 'አበበ በቀለ',
                username: 'abebe.adjuster',
                roles: 'Claim Adjuster',
                branch: branches[0]?.code || 'HO-AA',
                password: '',
                employeeId: `${branding?.idPrefix || 'EIC-'}OP-204`,
                title: 'Senior Officer',
                titleAmharic: 'ከፍተኛ የካሳ ባለሙያ',
                email: 'abebe@company.com',
                phone: '+251 91 122 3344',
                department: 'Motor Claims Operations',
                userGroup: 'Operational',
                reportingManager: 'Branch Manager',
                crossBranchAccess: 'No',
              },
              {
                fullName: 'Selamawit Tadesse',
                fullNameAmharic: 'ሰላማዊት ታደሰ',
                username: 'selam.surveyor',
                roles: 'Surveyor',
                branch: branches[0]?.code || 'HO-AA',
                password: '',
                employeeId: `${branding?.idPrefix || 'EIC-'}TC-118`,
                title: 'Principal Surveyor',
                titleAmharic: 'ዋና የቴክኒክ ሰርቬየር',
                email: 'selam@company.com',
                phone: '+251 91 255 8899',
                department: 'Technical Inspection',
                userGroup: 'Technical',
                reportingManager: 'Surveyor Supervisor',
                crossBranchAccess: 'Yes',
              },
            ]}
            supportsDefaultPassword={true}
            defaultPasswordHint="Optional initial password (min 8 chars) applied to any Excel row whose Password cell is left blank."
            extraNotes={[
              'Roles accepts a registered staff role or comma-separated list (e.g. Claim Adjuster, Surveyor).',
              'Assigned Branch accepts Branch Code (e.g. HO-AA) or Branch Name. Required for non-admin roles.',
            ]}
            validateRow={(raw, defaultPw) => {
              const nameVal = (raw.fullName || '').trim();
              const uname = (raw.username || '').trim().toLowerCase();
              const rolesRaw = (raw.roles || '').trim();
              const pw = (raw.password || '').trim() || defaultPw.trim();
              if (!nameVal) return 'Full Name is required.';
              if (uname.length < 3 || !/^[a-z0-9._-]+$/.test(uname)) {
                return 'Username must be 3+ chars (a-z, 0-9, ., _, -).';
              }
              if (!rolesRaw) return 'At least one Role is required.';
              const parsedRoles = rolesRaw
                .split(/[,;|]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              const matchedRoles: StaffRole[] = [];
              for (const roleToken of parsedRoles) {
                const match = selectableRoles.find(
                  (r) => r.toLowerCase() === roleToken.toLowerCase()
                );
                if (!match) {
                  return `Unknown role "${roleToken}".`;
                }
                matchedRoles.push(match);
              }
              const hasAdmin = matchedRoles.some((r) => isAdminStaffRole(r));
              const hasBusiness = matchedRoles.some((r) => !isAdminStaffRole(r));
              if (hasAdmin && hasBusiness) {
                return 'Admin roles cannot be combined with operational roles.';
              }
              const isAdminOnly = matchedRoles.every((r) => isAdminStaffRole(r));
              if (!isAdminOnly) {
                if (branches.length === 0) {
                  return 'Create at least one branch before importing non-admin staff.';
                }
                const branchRef = (raw.branch || '').trim().toLowerCase();
                if (!branchRef) {
                  return 'Assigned Branch is required for non-admin staff.';
                }
                const foundBranch = branches.some(
                  (b) =>
                    b.id.toLowerCase() === branchRef ||
                    b.code.toLowerCase() === branchRef ||
                    b.name.toLowerCase() === branchRef
                );
                if (!foundBranch) {
                  return `Branch "${raw.branch}" not found.`;
                }
              }
              if (pw.length < 8) {
                return 'Password (min 8 chars) or Batch Temporary Password required.';
              }
              return null;
            }}
            getRowLabel={(raw, rowNumber) => {
              const n = (raw.fullName || '').trim();
              const u = (raw.username || '').trim().toLowerCase();
              return n ? `${n}${u ? ` (${u})` : ''}` : u || `Row ${rowNumber}`;
            }}
            onImport={(validRows, defaultPw) =>
              handleBulkImportStaff(validRows, defaultPw)
            }
          />

          {/* Edit Staff Role & Branch Popup Modal */}
          {editTarget && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="staff-edit-modal-title"
              onClick={closeEditModal}
            >
              <div
                className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
                  <div>
                    <h3
                      id="staff-edit-modal-title"
                      className="font-display text-base font-semibold text-slate-900"
                    >
                      Edit Staff User, Role &amp; Branch
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {editTarget.fullName} (<span className="font-mono">{editTarget.username}</span>)
                      {editTarget.title ? ` · ${editTarget.title}` : ''}
                      {editTarget.titleAmharic ? ` (${editTarget.titleAmharic})` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeEditModal}
                    aria-label="Close edit role and branch dialog"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <X className="h-4 w-4 text-[#0d1b2a]" />
                  </button>
                </div>

                <form onSubmit={handleSaveUserEdit} className="space-y-4 p-6">
                  {editError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                      {editError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={editFullName}
                        onChange={(e) => setEditFullName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Full Name (Amharic / ሙሉ ስም)
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        placeholder="ለምሳሌ፡ አበበ በቀለ"
                        value={editFullNameAmharic}
                        onChange={(e) => setEditFullNameAmharic(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Job Title
                      </label>
                      <input
                        type="text"
                        list="staff-title-suggestions"
                        maxLength={60}
                        placeholder="e.g. Director, Manager, Lead"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Job Title (Amharic / የስራ መደብ)
                      </label>
                      <input
                        type="text"
                        list="staff-title-amharic-suggestions"
                        maxLength={100}
                        placeholder="ለምሳሌ፡ የካሳ ክፍል ኃላፊ"
                        value={editTitleAmharic}
                        onChange={(e) => setEditTitleAmharic(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Primary Role *
                    </label>
                    <select
                      value={editRoles[0] || 'Claim Adjuster'}
                      onChange={(e) => handleEditRoleChange(e.target.value as StaffRole)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                    >
                      {selectableRoles.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-slate-800">
                        Additional Role Privileges
                      </p>
                      <span className="text-[11px] text-slate-500">
                        Assigned: {editRoles.join(', ')}
                      </span>
                    </div>
                    {(editRoles.includes('Director') ||
                      editRoles.includes('Vice Director')) && (
                      <p className="mt-1.5 text-xs text-emerald-900">
                        Director and Vice Director include full Claim (Claim Adjuster &amp; Claim Manager) and Underwriting (Underwriter &amp; Underwriting Manager) privileges, plus exclusive post-confirmation and post-verification editing authority.
                      </p>
                    )}
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {selectableRoles.map((roleOption) => {
                        const primary = editRoles[0];
                        const isPrimary = roleOption === primary;
                        const incompatible =
                          isAdminStaffRole(roleOption) !== isAdminStaffRole(primary);
                        const checked = editRoles.includes(roleOption);
                        return (
                          <label
                            key={roleOption}
                            className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs ${
                              incompatible
                                ? 'cursor-not-allowed border-slate-200 bg-slate-100/70 text-slate-400'
                                : checked
                                ? 'border-emerald-700 bg-white text-slate-900'
                                : 'cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isPrimary || incompatible}
                              onChange={() => handleToggleEditSecondaryRole(roleOption)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800"
                            />
                            <span className="truncate">
                              {roleOption}
                              {isPrimary ? ' (Primary)' : ''}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      User Group *
                    </label>
                    <select
                      value={editUserGroup}
                      onChange={(e) => setEditUserGroup(e.target.value as UserGroup)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="Operational">Operational</option>
                      <option value="Technical">Technical</option>
                      <option value="Non-Technical">Non-Technical</option>
                      <option value="System Administration">System Administration</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Assigned Branch *
                    </label>
                    <select
                      value={editBranchId}
                      onChange={(e) => setEditBranchId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                    >
                      {(editRoles.every((r) => isAdminStaffRole(r)) || branches.length === 0) && (
                        <option value="">System-Wide (No Branch Assigned)</option>
                      )}
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={editCrossBranch}
                      onChange={(e) => setEditCrossBranch(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                    />
                    Grant Head-Office Cross-Branch Visibility (BR-020)
                  </label>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      onClick={closeEditModal}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {savingEdit ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'roles' && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Role-Based Access Control Matrix (SRS Section 3.3)
                  </h3>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    · {roleMatrix.length} Roles Configured
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Super Admin and System Admin business approval remains restricted per separation-of-duty governance (Section 2.2).
                </p>
              </div>
              <button
                type="button"
                onClick={openRoleModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add New Role</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">User Group</th>
                    <th className="px-4 py-3 text-center">View</th>
                    <th className="px-4 py-3 text-center">Create / Edit</th>
                    <th className="px-4 py-3 text-center">Assign</th>
                    <th className="px-4 py-3 text-center">Approve</th>
                    <th className="px-4 py-3 text-center">Accept Sealed Bids</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {roleMatrix.map((row) => (
                    <tr key={row.role} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {row.role}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {row.userGroup}
                        {row.isCustom ? ' · Custom' : ''}
                      </td>
                      {(['view', 'createEdit', 'assign', 'approve', 'acceptSealedBids'] as const).map((field) => {
                        const isSysAdminGroup =
                          row.role === 'Super Admin' ||
                          row.role === 'System Admin' ||
                          row.userGroup === 'System Administration';
                        const disabled =
                          isSysAdminGroup &&
                          (field === 'approve' || field === 'acceptSealedBids');
                        const checked =
                          field === 'acceptSealedBids'
                            ? Boolean(row.acceptSealedBids)
                            : Boolean(row[field]);
                        return (
                          <td key={field} className="px-4 py-3 text-center">
                            <input
                              type="checkbox"
                              disabled={disabled}
                              checked={checked}
                              onChange={() =>
                                handleTogglePermission(row.role, field, checked)
                              }
                              aria-label={`${row.role} ${field} permission`}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-800 disabled:opacity-40"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Create Custom Staff Role Popup Modal */}
          {roleModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-role-modal-title"
              onClick={closeRoleModal}
            >
              <div
                className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
                  <div>
                    <h3
                      id="create-role-modal-title"
                      className="font-display text-base font-semibold text-slate-900"
                    >
                      Create Custom Staff Role
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Define a new role and initial RBAC permissions. Created roles become immediately available when registering internal staff.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeRoleModal}
                    aria-label="Close create custom staff role dialog"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <X className="h-4 w-4 text-[#0d1b2a]" />
                  </button>
                </div>

                <form onSubmit={handleCreateRole} className="space-y-4 p-6">
                  {roleModalError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                      {roleModalError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Role Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Regional Claims Auditor"
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      User Group *
                    </label>
                    <select
                      value={newRoleGroup}
                      onChange={(e) => {
                        const nextGroup = e.target.value as UserGroup;
                        setNewRoleGroup(nextGroup);
                        if (nextGroup === 'System Administration') {
                          setNewRoleApprove(false);
                          setNewRoleAcceptSealedBids(false);
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    >
                      <option value="Operational">Operational</option>
                      <option value="Technical">Technical</option>
                      <option value="Non-Technical">Non-Technical</option>
                      <option value="System Administration">System Administration</option>
                    </select>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-slate-700">
                      Initial Permissions
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-5 text-xs font-medium text-slate-700">
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={newRoleView}
                          onChange={(e) => setNewRoleView(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                        />
                        View
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={newRoleCreateEdit}
                          onChange={(e) => setNewRoleCreateEdit(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                        />
                        Create / Edit
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={newRoleAssign}
                          onChange={(e) => setNewRoleAssign(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                        />
                        Assign
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          disabled={newRoleGroup === 'System Administration'}
                          checked={
                            newRoleGroup === 'System Administration' ? false : newRoleApprove
                          }
                          onChange={(e) => setNewRoleApprove(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-800 disabled:opacity-40"
                        />
                        Approve
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          disabled={newRoleGroup === 'System Administration'}
                          checked={
                            newRoleGroup === 'System Administration'
                              ? false
                              : newRoleAcceptSealedBids
                          }
                          onChange={(e) => setNewRoleAcceptSealedBids(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-800 disabled:opacity-40"
                        />
                        Accept Sealed Bids
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      onClick={closeRoleModal}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingRole}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {creatingRole ? 'Creating Role...' : 'Create Role'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Login Activity History (UM-009)
              </h3>
            </div>
            <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
              {loginHistory.map((item) => (
                <div key={item.id} className="px-5 py-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900">
                      {item.username} ({item.portalType})
                    </span>
                    <span
                      className={`font-medium ${
                        item.outcome === 'Success' ? 'text-emerald-800' : 'text-rose-700'
                      }`}
                    >
                      {item.outcome}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{item.reason}</p>
                  <p className="mt-1 font-mono tabular-nums text-slate-400">
                    {item.timestamp}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Protected System Audit Trail (Section 10.4)
              </h3>
            </div>
            <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="px-5 py-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-emerald-900">
                      {log.action}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {log.timestamp}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{log.detail}</p>
                  <p className="mt-1 text-slate-500">
                    Actor: {log.actorUsername} ({log.actorRole}) · Target: {log.targetRef}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
