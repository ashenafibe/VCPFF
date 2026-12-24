import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Car,
  ChevronDown,
  ClipboardList,
  FolderInput,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { BranchInfo } from '../types/claim';
import {
  AuditLogEntry,
  AuthSession,
  BranchDocumentTransferRecord,
  ClaimBranchTransferEntry,
  ExtendedClaimRecord,
  LoginHistoryEntry,
  PendingClaimBranchTransferRecord,
  PortalUserPublic,
  ReportPeriodType,
  RolePermissionEntry,
  SiteBrandingSettings,
  StaffDirectoryOption,
  SurveyorOption,
} from '../types/portal';
import { AdminGovernancePanel } from './AdminGovernancePanel';
import { BranchFileTransferPanel } from './BranchFileTransferPanel';
import { BranchManagementPanel } from './BranchManagementPanel';
import { ClaimNotificationLogPanel } from './ClaimNotificationLogPanel';
import { DailyClaimsReportCard } from './DailyClaimsReportCard';
import { DailyReportPanel } from './DailyReportPanel';
import { DynamicSettingsPanel } from './DynamicSettingsPanel';
import { GaragePortalPanel } from './GaragePortalPanel';
import { GarageRegistrationPanel } from './GarageRegistrationPanel';
import { LanguageSwitcher } from './LanguageSwitcher';
import { RecoveryCollectionPanel } from './RecoveryCollectionPanel';
import { StaffClaimsPanel } from './StaffClaimsPanel';
import { SurveyListBiddersPanel } from './SurveyListBiddersPanel';
import { VehiclesInGaragePanel } from './VehiclesInGaragePanel';
import {
  getDescendantSubBranches,
  getParentBranchForOperational,
  getStaffBranchScopeIds,
  isHeadOfficeBranch,
} from '../utils/branchHelpers';
import {
  canStaffUserAccessClaimLifecycle,
  canViewClaimNotificationLog,
  getStaffClaimVisibilityMode,
  hasEffectiveRole,
  isAuditorRole,
  isCrossBranchCenterStaff,
  isRecoveryDirectorRole,
  isSystemAdminGroupUser,
  isTechnicalTeamRestrictedUser,
  StaffClaimVisibilityMode,
} from '../utils/roleHelpers';
import {
  ApprovalNotificationItem,
  getPendingApprovalNotificationsForUser,
  getTaskHandoffsForUser,
  getTechnicalAssessmentAlertsForUser,
  TaskHandoffNotificationItem,
  TechnicalAssessmentAlertItem,
} from '../utils/approvalNotifications';

interface PortalWorkspaceProps {
  session: AuthSession;
  branding: SiteBrandingSettings;
  branches: BranchInfo[];
  onBranchesUpdated: (next: BranchInfo[]) => void;
  onBrandingUpdated: (next: SiteBrandingSettings) => void;
  onSignOut: () => void;
  onViewPublicLanding: () => void;
}

type WorkspaceModule =
  | 'overview'
  | 'claims'
  | 'branch-transfers'
  | 'recovery-collection'
  | 'vehicles-in-garage'
  | 'notification-log'
  | 'daily-report'
  | 'survey-bidders'
  | 'garage'
  | 'users'
  | 'garages-admin'
  | 'branches-admin'
  | 'roles'
  | 'settings'
  | 'audit';

export function PortalWorkspace({
  session,
  branding,
  branches,
  onBranchesUpdated,
  onBrandingUpdated,
  onSignOut,
  onViewPublicLanding,
}: PortalWorkspaceProps) {
  const { t } = useLanguage();
  const { user, token } = session;
  const isAdmin = isSystemAdminGroupUser(user);
  const isGarage = user.portalType === 'garage';
  const isSurveyorOnly =
    !isGarage &&
    !isAdmin &&
    user.roles.includes('Surveyor') &&
    !user.roles.some((r) => r !== 'Surveyor');
  const canViewNotificationLog =
    !isGarage && !isAdmin && canViewClaimNotificationLog(user.roles);
  const isAuditorOnly =
    !isGarage &&
    !isAdmin &&
    isAuditorRole(user.roles) &&
    !hasEffectiveRole(
      user.roles,
      'Director',
      'Vice Director',
      'Claim Manager',
      'Claim Adjuster',
      'Underwriting Manager',
      'Underwriter'
    );
  const isUserInHeadOffice = isHeadOfficeBranch(user.branchId, branches);
  const isRecoveryDirector = !isGarage && !isAdmin && isRecoveryDirectorRole(user.roles);
  const hasHeadOfficeSurveyScope =
    !isGarage &&
    (user.roles.includes('Surveyor Head') ||
      user.roles.includes('Surveyor Supervisor')) &&
    (Boolean(user.crossBranchAccess) || isUserInHeadOffice);

  const [activeModule, setActiveModule] = useState<WorkspaceModule>(
    isGarage
      ? 'garage'
      : isAdmin
      ? 'users'
      : isAuditorOnly
      ? 'notification-log'
      : 'claims'
  );
  const [inspectClaimRef, setInspectClaimRef] = useState<string>('');
  const [inspectClaimNonce, setInspectClaimNonce] = useState<number>(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [operationMenuOpen, setOperationMenuOpen] = useState(true);
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [activeReportPeriod, setActiveReportPeriod] =
    useState<ReportPeriodType>('daily');
  const [sysAdminMenuOpen, setSysAdminMenuOpen] = useState(true);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [branding.logoDataUrl]);

  useEffect(() => {
    const hexRe = /^#[0-9a-fA-F]{6}$/;
    const bg = hexRe.test(branding.sidebarBgColor || '')
      ? branding.sidebarBgColor
      : '#ffffff';
    const text = hexRe.test(branding.sidebarTextColor || '')
      ? branding.sidebarTextColor
      : '#334155';
    const root = document.documentElement;
    root.style.setProperty('--mcms-sidebar-bg', bg);
    root.style.setProperty('--mcms-sidebar-text', text);
    return () => {
      root.style.setProperty('--mcms-sidebar-bg', '#ffffff');
      root.style.setProperty('--mcms-sidebar-text', '#334155');
    };
  }, [branding.sidebarBgColor, branding.sidebarTextColor]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const [claims, setClaims] = useState<ExtendedClaimRecord[]>([]);
  const [branchTransfers, setBranchTransfers] = useState<
    BranchDocumentTransferRecord[]
  >([]);
  const [claimBranchTransfers, setClaimBranchTransfers] = useState<
    ClaimBranchTransferEntry[]
  >([]);
  const [pendingClaimTransfers, setPendingClaimTransfers] = useState<
    PendingClaimBranchTransferRecord[]
  >([]);
  const [canAcceptSealedBids, setCanAcceptSealedBids] = useState<boolean>(() =>
    user.roles.includes('Secretary')
  );
  const [isTechnicalRestricted, setIsTechnicalRestricted] = useState<boolean>(() =>
    isTechnicalTeamRestrictedUser(user)
  );
  const [serverVisibilityMode, setServerVisibilityMode] =
    useState<StaffClaimVisibilityMode | null>(null);
  const [garages, setGarages] = useState<PortalUserPublic[]>([]);
  const [surveyors, setSurveyors] = useState<SurveyorOption[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryOption[]>([]);
  const [adminUsers, setAdminUsers] = useState<PortalUserPublic[]>([]);
  const [roleMatrix, setRoleMatrix] = useState<RolePermissionEntry[]>([]);
  const visibilityMode =
    serverVisibilityMode ?? getStaffClaimVisibilityMode(user, branches, roleMatrix);
  const isCenterCrossBranch =
    visibilityMode === 'technic_center_towing' ||
    visibilityMode === 'technic_center_technical_towing' ||
    visibilityMode === 'recovery_center_technical_insured' ||
    isCrossBranchCenterStaff(user, branches, roleMatrix);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const lastAdminOverviewRawRef = useRef<string>('');
  const lastClaimsRawRef = useRef<string>('');
  const lastGaragesRawRef = useRef<string>('');
  const lastSurveyorsRawRef = useRef<string>('');
  const lastStaffRawRef = useRef<string>('');
  const lastTransfersRawRef = useRef<string>('');

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const openPasswordModal = () => {
    setPwError('');
    setPwSuccess('');
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setPasswordModalOpen(true);
    setSidebarOpen(false);
  };

  const closePasswordModal = () => {
    setPasswordModalOpen(false);
    setPwError('');
    setPwSuccess('');
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
  };

  useEffect(() => {
    if (!passwordModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePasswordModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [passwordModalOpen]);

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (newPw.length < 8) {
      setPwError(t.workspace.passwordModal.minLengthError);
      return;
    }
    if (newPw !== confirmPw) {
      setPwError(t.workspace.passwordModal.mismatchError);
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: currentPw,
          newPassword: newPw,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPwError(data.error || t.workspace.passwordModal.networkError);
        return;
      }
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwSuccess(t.workspace.passwordModal.successMsg);
      await fetchData();
    } catch {
      setPwError(t.workspace.passwordModal.networkError);
    } finally {
      setPwSaving(false);
    }
  };

  const fetchData = useCallback(async () => {
    try {
      const headers = { Authorization: `Bearer ${token}` };

      if (isAdmin) {
        const adminRes = await fetch('/api/admin/overview', { headers });
        if (adminRes.ok) {
          const rawAdmin = await adminRes.text();
          if (rawAdmin !== lastAdminOverviewRawRef.current) {
            lastAdminOverviewRawRef.current = rawAdmin;
            const aData = JSON.parse(rawAdmin) as {
              users: PortalUserPublic[];
              roleMatrix: RolePermissionEntry[];
              branches?: BranchInfo[];
              auditLogs: AuditLogEntry[];
              loginHistory: LoginHistoryEntry[];
            };
            setAdminUsers(aData.users || []);
            setRoleMatrix(aData.roleMatrix || []);
            if (Array.isArray(aData.branches)) {
              onBranchesUpdated(aData.branches);
            }
            setAuditLogs(aData.auditLogs || []);
            setLoginHistory(aData.loginHistory || []);
          }
        }
        return;
      }

      const [
        claimsResult,
        garagesResult,
        surveyorsResult,
        staffResult,
        transfersResult,
      ] = await Promise.allSettled([
        fetch('/api/portal/claims', { headers }),
        fetch('/api/portal/garages', { headers }),
        !isGarage
          ? fetch('/api/portal/surveyors', { headers })
          : Promise.resolve(null),
        !isGarage ? fetch('/api/portal/staff', { headers }) : Promise.resolve(null),
        !isGarage
          ? fetch('/api/portal/branch-transfers', { headers })
          : Promise.resolve(null),
      ]);
      const claimsRes =
        claimsResult.status === 'fulfilled' ? claimsResult.value : null;
      const garagesRes =
        garagesResult.status === 'fulfilled' ? garagesResult.value : null;
      const surveyorsRes =
        surveyorsResult.status === 'fulfilled' ? surveyorsResult.value : null;
      const staffRes =
        staffResult.status === 'fulfilled' ? staffResult.value : null;
      const transfersRes =
        transfersResult.status === 'fulfilled' ? transfersResult.value : null;

      if (claimsRes && claimsRes.ok) {
        const rawClaims = await claimsRes.text();
        if (rawClaims !== lastClaimsRawRef.current) {
          lastClaimsRawRef.current = rawClaims;
          const cData = JSON.parse(rawClaims) as {
            claims: ExtendedClaimRecord[];
            permissions?: {
              acceptSealedBids?: boolean;
              isTechnicalRestricted?: boolean;
              visibilityMode?: StaffClaimVisibilityMode;
            };
          };
          setClaims(cData.claims || []);
          if (typeof cData.permissions?.acceptSealedBids === 'boolean') {
            setCanAcceptSealedBids(cData.permissions.acceptSealedBids);
          }
          if (typeof cData.permissions?.isTechnicalRestricted === 'boolean') {
            setIsTechnicalRestricted(cData.permissions.isTechnicalRestricted);
          }
          if (cData.permissions?.visibilityMode) {
            setServerVisibilityMode(cData.permissions.visibilityMode);
          }
        }
      }
      if (garagesRes && garagesRes.ok) {
        const rawGarages = await garagesRes.text();
        if (rawGarages !== lastGaragesRawRef.current) {
          lastGaragesRawRef.current = rawGarages;
          const gData = JSON.parse(rawGarages) as { garages: PortalUserPublic[] };
          setGarages(gData.garages || []);
        }
      }
      if (surveyorsRes && surveyorsRes.ok) {
        const rawSurveyors = await surveyorsRes.text();
        if (rawSurveyors !== lastSurveyorsRawRef.current) {
          lastSurveyorsRawRef.current = rawSurveyors;
          const sData = JSON.parse(rawSurveyors) as { surveyors: SurveyorOption[] };
          setSurveyors(sData.surveyors || []);
        }
      }
      if (staffRes && staffRes.ok) {
        const rawStaff = await staffRes.text();
        if (rawStaff !== lastStaffRawRef.current) {
          lastStaffRawRef.current = rawStaff;
          const stData = JSON.parse(rawStaff) as { staff: StaffDirectoryOption[] };
          setStaffDirectory(stData.staff || []);
        }
      }
      if (transfersRes && transfersRes.ok) {
        const rawTransfers = await transfersRes.text();
        if (rawTransfers !== lastTransfersRawRef.current) {
          lastTransfersRawRef.current = rawTransfers;
          const tData = JSON.parse(rawTransfers) as {
            transfers: BranchDocumentTransferRecord[];
            claimTransfers?: ClaimBranchTransferEntry[];
            pendingClaimTransfers?: PendingClaimBranchTransferRecord[];
          };
          setBranchTransfers(tData.transfers || []);
          setClaimBranchTransfers(tData.claimTransfers || []);
          setPendingClaimTransfers(tData.pendingClaimTransfers || []);
        }
      }
    } catch {
      // Transient network errors during polling/reconnect are ignored and retried on next tick.
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, isGarage, onBranchesUpdated]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchData();
      }
    }, 12000);
    const onFocus = () => {
      void fetchData();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchData]);

  const [dismissedApprovalIds, setDismissedApprovalIds] = useState<string[]>([]);
  const [approvalBannerExpanded, setApprovalBannerExpanded] = useState(true);
  const [approvalToast, setApprovalToast] = useState<{
    title: string;
    summary: string;
    meta?: string;
    targetModule?: 'claims' | 'garages-admin' | 'garage';
    claimRef?: string;
    isDispatchConfirmation?: boolean;
  } | null>(null);
  const hasInitializedApprovalsRef = useRef(false);
  const seenApprovalIdsRef = useRef<Set<string>>(new Set());

  const visibleClaims = useMemo(
    () =>
      claims.filter(
        (c) =>
          canStaffUserAccessClaimLifecycle(user, c, branches, roleMatrix)
            .allowed &&
          (!isTechnicalRestricted ||
            visibilityMode !== 'standard' ||
            Boolean(
              c.assessmentRequestStatus === 'Pending Approval' ||
                c.assessmentRequestStatus === 'Approved' ||
                c.assessmentRequests?.some(
                  (r) => r.status === 'Pending Approval' || r.status === 'Approved'
                )
            ))
      ),
    [claims, user, branches, roleMatrix, isTechnicalRestricted, visibilityMode]
  );

  const pendingApprovalNotifications = useMemo(
    () => getPendingApprovalNotificationsForUser(user, visibleClaims, adminUsers),
    [user, visibleClaims, adminUsers]
  );

  const visibleApprovalNotifications = useMemo(
    () =>
      pendingApprovalNotifications.filter(
        (item) => !dismissedApprovalIds.includes(item.id)
      ),
    [pendingApprovalNotifications, dismissedApprovalIds]
  );

  useEffect(() => {
    if (loading) return;
    if (!hasInitializedApprovalsRef.current) {
      hasInitializedApprovalsRef.current = true;
      seenApprovalIdsRef.current = new Set(
        pendingApprovalNotifications.map((item) => item.id)
      );
      return;
    }
    const newlyArrived: ApprovalNotificationItem[] = [];
    for (const item of pendingApprovalNotifications) {
      if (!seenApprovalIdsRef.current.has(item.id)) {
        seenApprovalIdsRef.current.add(item.id);
        newlyArrived.push(item);
      }
    }
    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      setApprovalBannerExpanded(true);
      setApprovalToast({
        title: latest.title,
        summary: latest.summary,
        meta: latest.claimLabel
          ? `${latest.claimLabel}${latest.plateNumber ? ` · ${latest.plateNumber}` : ''}${
              latest.requestedBy ? ` · Requested by ${latest.requestedBy}` : ''
            }`
          : latest.requestedBy
          ? `Requested by ${latest.requestedBy}`
          : undefined,
        targetModule: latest.targetModule,
        claimRef: latest.claimRef,
      });
    }
  }, [loading, pendingApprovalNotifications]);

  // Live notifications remain open until the user explicitly clicks Close.

  const [technicalAlertBannerExpanded, setTechnicalAlertBannerExpanded] =
    useState(true);
  const [showAcknowledgedTechAlerts, setShowAcknowledgedTechAlerts] =
    useState(false);
  const hasInitializedTechAlertsRef = useRef(false);
  const seenTechAlertIdsRef = useRef<Set<string>>(new Set());

  const technicalAssessmentAlerts = useMemo(
    () =>
      !isAdmin && !isGarage
        ? getTechnicalAssessmentAlertsForUser(user, visibleClaims)
        : [],
    [isAdmin, isGarage, user, visibleClaims]
  );

  const unacknowledgedTechnicalAlerts = useMemo(
    () => technicalAssessmentAlerts.filter((item) => !item.acknowledged),
    [technicalAssessmentAlerts]
  );

  const visibleTechnicalAlerts = showAcknowledgedTechAlerts
    ? technicalAssessmentAlerts
    : unacknowledgedTechnicalAlerts;

  useEffect(() => {
    if (loading) return;
    if (!hasInitializedTechAlertsRef.current) {
      hasInitializedTechAlertsRef.current = true;
      seenTechAlertIdsRef.current = new Set(
        unacknowledgedTechnicalAlerts.map((item) => item.id)
      );
      return;
    }
    const newlyArrived: TechnicalAssessmentAlertItem[] = [];
    for (const item of unacknowledgedTechnicalAlerts) {
      if (!seenTechAlertIdsRef.current.has(item.id)) {
        seenTechAlertIdsRef.current.add(item.id);
        newlyArrived.push(item);
      }
    }
    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      setTechnicalAlertBannerExpanded(true);
      setApprovalToast({
        title: latest.stageLabel.toLowerCase().includes('ready for assessment')
          ? latest.stageLabel
          : `Assessment Approved · ${latest.stageLabel}`,
        summary: latest.summary,
        meta: `${latest.claimLabel} · ${latest.plateNumber}${
          latest.approvedBy ? ` · Approved by ${latest.approvedBy}` : ''
        }`,
        targetModule: 'claims',
        claimRef: latest.claimRef,
      });
    }
  }, [loading, unacknowledgedTechnicalAlerts]);

  const handleAcknowledgeTechnicalAlert = async (claimRef: string) => {
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(claimRef)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'acknowledge_assessment_notification',
            payload: {},
          }),
        }
      );
      if (res.ok) {
        await fetchData();
      }
    } catch {
      // ignore transient network failure on acknowledge
    }
  };

  const [dismissedHandoffIds, setDismissedHandoffIds] = useState<string[]>([]);
  const [handoffBannerExpanded, setHandoffBannerExpanded] = useState(true);
  const hasInitializedHandoffsRef = useRef(false);
  const seenHandoffIdsRef = useRef<Set<string>>(new Set());

  const taskHandoffNotifications = useMemo(
    () =>
      !isAdmin
        ? getTaskHandoffsForUser(user, visibleClaims, {
            canAcceptSealedBids,
            requirePoliceReportBeforeAssessment:
              branding.requirePoliceReportBeforeAssessment !== false,
          })
        : [],
    [
      isAdmin,
      user,
      visibleClaims,
      canAcceptSealedBids,
      branding.requirePoliceReportBeforeAssessment,
    ]
  );

  const visibleTaskHandoffs = useMemo(
    () =>
      taskHandoffNotifications.filter(
        (item) => !dismissedHandoffIds.includes(item.id)
      ),
    [taskHandoffNotifications, dismissedHandoffIds]
  );

  useEffect(() => {
    if (loading) return;
    if (!hasInitializedHandoffsRef.current) {
      hasInitializedHandoffsRef.current = true;
      seenHandoffIdsRef.current = new Set(
        taskHandoffNotifications.map((item) => item.id)
      );
      return;
    }
    const newlyArrived: TaskHandoffNotificationItem[] = [];
    for (const item of taskHandoffNotifications) {
      if (!seenHandoffIdsRef.current.has(item.id)) {
        seenHandoffIdsRef.current.add(item.id);
        newlyArrived.push(item);
      }
    }
    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      setHandoffBannerExpanded(true);
      setApprovalToast({
        title: `Next Task: ${latest.nextTaskLabel}`,
        summary: `${latest.completedStepLabel} — ${latest.summary}`,
        meta: `${latest.claimLabel} · ${latest.plateNumber} · ${latest.branchName}`,
        targetModule: latest.targetModule,
        claimRef: latest.claimRef,
      });
    }
  }, [loading, taskHandoffNotifications]);

  const openApprovalTarget = useCallback(
    (item: {
      targetModule?: 'claims' | 'garages-admin' | 'garage';
      claimRef?: string;
    }) => {
      if (item.targetModule === 'garages-admin') {
        setActiveModule('garages-admin');
        return;
      }
      if (item.claimRef) {
        setInspectClaimRef(item.claimRef);
        setInspectClaimNonce((n) => n + 1);
      }
      setActiveModule(item.targetModule === 'garage' ? 'garage' : 'claims');
    },
    []
  );

  const canReceiveSealedBidDeliveryAlerts =
    !isGarage &&
    !isAdmin &&
    hasEffectiveRole(user.roles, 'Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director');

  const unacknowledgedSealedBidAlerts = canReceiveSealedBidDeliveryAlerts
    ? visibleClaims.filter(
        (c) =>
          Boolean(c.allSealedBidsDelivered?.allDelivered) &&
          c.bidInvitationStatus === 'Open for Bids' &&
          !(c.allSealedBidsDelivered?.acknowledgedByUserIds || []).includes(
            user.id
          )
      )
    : [];

  const handleAcknowledgeSealedBidAlert = async (referenceNumber: string) => {
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(referenceNumber)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'acknowledge_sealed_bids_notification',
            payload: {},
          }),
        }
      );
      if (res.ok) {
        await fetchData();
      }
    } catch {
      // ignore transient network failure on dismiss
    }
  };

  const branchName = isGarage
    ? user.garageLocation || t.workspace.independentRepairNetwork
    : user.branchId
    ? branches.find((b) => b.id === user.branchId)?.name || user.branchId
    : t.workspace.systemWideScope;

  const transferTargetBranchScope = (() => {
    if (
      isGarage ||
      user.crossBranchAccess ||
      isAdmin ||
      hasHeadOfficeSurveyScope ||
      isRecoveryDirector ||
      isCenterCrossBranch ||
      (isAuditorRole(user.roles) && isUserInHeadOffice)
    ) {
      return null;
    }
    if (!user.branchId) return new Set<string>();
    return new Set(getStaffBranchScopeIds(user.branchId, user.userGroup, branches));
  })();

  const subBranchCount =
    !isGarage &&
    !isAdmin &&
    user.branchId &&
    !user.crossBranchAccess &&
    !hasHeadOfficeSurveyScope &&
    !isCenterCrossBranch
      ? getDescendantSubBranches(user.branchId, branches).length
      : 0;

  const operationalParentBranch =
    !isGarage &&
    !isAdmin &&
    user.branchId &&
    !user.crossBranchAccess &&
    !hasHeadOfficeSurveyScope &&
    !isCenterCrossBranch
      ? getParentBranchForOperational(user.branchId, user.userGroup, branches)
      : undefined;

  const pendingIncomingTransfersCount =
    isGarage || isAdmin
      ? 0
      : branchTransfers.filter(
          (t) =>
            t.status === 'Pending Acceptance' &&
            (transferTargetBranchScope === null ||
              transferTargetBranchScope.has(t.targetBranchId))
        ).length;

  const primaryNavItems: Array<{
    id: WorkspaceModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    badgeCount?: number;
  }> = [
    {
      id: 'overview',
      label: t.workspace.nav.overview,
      icon: LayoutDashboard,
      visible: !isAdmin,
    },
    {
      id: 'claims',
      label: t.workspace.nav.claims,
      icon: ClipboardList,
      visible: !isGarage && !isAdmin,
    },
    {
      id: 'branch-transfers',
      label: t.workspace.nav.branchTransfers,
      icon: FolderInput,
      visible: !isGarage && !isAdmin,
      badgeCount: pendingIncomingTransfersCount,
    },
    {
      id: 'recovery-collection',
      label: t.workspace.nav.recoveryCollection,
      icon: Banknote,
      visible: !isGarage && !isAdmin,
    },
    {
      id: 'vehicles-in-garage',
      label: t.workspace.nav.vehiclesInGarage,
      icon: Car,
      visible: !isGarage && !isAdmin,
    },
    {
      id: 'notification-log',
      label: t.workspace.nav.notificationLog,
      icon: Bell,
      visible: canViewNotificationLog,
    },
    {
      id: 'daily-report',
      label: t.workspace.nav.dailyReport,
      icon: BarChart3,
      visible: !isGarage && !isAdmin,
    },
    {
      id: 'survey-bidders',
      label: t.workspace.nav.surveyBidders,
      icon: ListChecks,
      visible: !isGarage && !isAdmin,
    },
    {
      id: 'garage',
      label: t.workspace.nav.garage,
      icon: Wrench,
      visible: isGarage && !isAdmin,
    },
  ];

  const sysAdminNavItems: Array<{
    id: WorkspaceModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'users',
      label: t.workspace.nav.users,
      icon: Users,
    },
    {
      id: 'garages-admin',
      label: t.workspace.nav.garagesAdmin,
      icon: Wrench,
    },
    {
      id: 'branches-admin',
      label: t.workspace.nav.branchesAdmin,
      icon: Building2,
    },
    {
      id: 'roles',
      label: t.workspace.nav.roles,
      icon: Shield,
    },
    {
      id: 'settings',
      label: t.workspace.nav.settings,
      icon: Settings,
    },
    {
      id: 'audit',
      label: t.workspace.nav.audit,
      icon: ScrollText,
    },
  ];

  const effectiveActiveModule: WorkspaceModule =
    isAdmin && !sysAdminNavItems.some((item) => item.id === activeModule)
      ? 'users'
      : activeModule;

  const isSysAdminChildActive = sysAdminNavItems.some(
    (item) => item.id === effectiveActiveModule
  );

  const operationNavItems: Array<{
    id: WorkspaceModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }> = [
    {
      id: 'claims',
      label: t.workspace.nav.claims,
      icon: ClipboardList,
    },
    {
      id: 'branch-transfers',
      label: t.workspace.nav.branchTransfers,
      icon: FolderInput,
      badgeCount: pendingIncomingTransfersCount,
    },
    {
      id: 'recovery-collection',
      label: t.workspace.nav.recoveryCollection,
      icon: Banknote,
    },
    {
      id: 'vehicles-in-garage',
      label: t.workspace.nav.vehiclesInGarage,
      icon: Car,
    },
  ];

  const isOperationChildActive = operationNavItems.some(
    (item) => item.id === effectiveActiveModule
  );

  const reportPeriodNavItems: Array<{
    period: ReportPeriodType;
    label: string;
  }> = [
    { period: 'daily', label: t.workspace.nav.reportDaily },
    { period: 'weekly', label: t.workspace.nav.reportWeekly },
    { period: 'monthly', label: t.workspace.nav.reportMonthly },
    { period: 'quarterly', label: t.workspace.nav.reportQuarterly },
    { period: 'yearly', label: t.workspace.nav.reportYearly },
    { period: 'custom', label: t.workspace.nav.reportFromTo },
  ];

  const allNavItems = [
    ...primaryNavItems,
    ...sysAdminNavItems.map((item) => ({ ...item, visible: isAdmin })),
  ];

  const activeReportPeriodLabel =
    reportPeriodNavItems.find((item) => item.period === activeReportPeriod)
      ?.label || t.workspace.nav.reportDaily;

  const moduleTitle =
    effectiveActiveModule === 'daily-report'
      ? `${t.workspace.nav.reportGroup} / ${activeReportPeriodLabel}`
      : isOperationChildActive
      ? `${t.workspace.nav.operationGroup} / ${
          operationNavItems.find((n) => n.id === effectiveActiveModule)
            ?.label || ''
        }`
      : allNavItems.find((n) => n.id === effectiveActiveModule)?.label ||
        'Workspace';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile / Tablet Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Responsive Sidebar Navigation (drawer on mobile/tablet, collapsible on desktop) */}
      <aside
        id="workspace-sidebar"
        aria-label="Workspace navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-60 xl:w-64 shrink-0 flex-col justify-between overflow-y-auto border-r border-current/15 bg-[var(--mcms-sidebar-bg)] text-[var(--mcms-sidebar-text)] transition-[transform,background-color,color] duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full'
        } ${
          desktopSidebarOpen ? 'lg:static lg:translate-x-0' : 'lg:hidden'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-current/15 px-5 py-4">
            <div className="flex items-center gap-2 min-w-0">
              {branding.logoDataUrl && !logoError && (
                <img
                  src={branding.logoDataUrl}
                  alt={branding.logoAlt || branding.organizationShortName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-6 w-auto max-w-[90px] object-contain shrink-0"
                />
              )}
              <div className="min-w-0 leading-tight">
                <span className="block font-display text-base font-bold truncate">
                  {branding.organizationShortName || 'MCS'}
                </span>
                {branding.organizationNameAmharic?.trim() && (
                  <span className="block text-[11px] font-medium opacity-80 truncate">
                    {branding.organizationNameAmharic.trim()}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-label={t.workspace.closeSidebar}
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden rounded-lg p-1.5 opacity-75 hover:bg-current/10 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={t.workspace.closeSidebar}
              title={t.workspace.closeSidebar}
              onClick={() => setDesktopSidebarOpen(false)}
              className="hidden lg:inline-flex rounded-lg p-1.5 opacity-75 hover:bg-current/10 hover:opacity-100"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="border-b border-current/15 px-5 py-4">
            <p className="text-xs font-semibold opacity-80">
              {isGarage
                ? t.workspace.registeredGarageGroup
                : t.workspace.userGroups[user.userGroup] || user.userGroup}
            </p>
            <p className="mt-1 font-display text-sm font-semibold truncate">
              {user.fullName}
            </p>
            <p className="mt-0.5 text-xs opacity-75 truncate">
              {user.title ? `${user.title} · ` : ''}
              {user.titleAmharic ? `${user.titleAmharic} · ` : ''}
              {user.roles.join(', ')}
            </p>
            <p className="mt-1 text-xs opacity-75 truncate">{branchName}</p>
          </div>

          <nav className="space-y-1 p-3">
            {!isAdmin &&
              primaryNavItems
                .filter((item) => item.visible)
                .map((item) => {
                  if (
                    item.id === 'branch-transfers' ||
                    item.id === 'recovery-collection' ||
                    item.id === 'vehicles-in-garage'
                  ) {
                    return null;
                  }

                  if (item.id === 'claims') {
                    return (
                      <div key="operation-dropdown" className="pt-0.5">
                        <button
                          type="button"
                          aria-expanded={operationMenuOpen}
                          aria-controls="workspace-operation-submenu"
                          onClick={() => setOperationMenuOpen((prev) => !prev)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                            isOperationChildActive && !operationMenuOpen
                              ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                              : isOperationChildActive
                              ? 'bg-current/10 font-semibold opacity-100'
                              : 'opacity-90 hover:bg-current/10 hover:opacity-100'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Briefcase className="h-4 w-4 shrink-0" />
                            <span className="truncate">
                              {t.workspace.nav.operationGroup}
                            </span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {!operationMenuOpen &&
                              pendingIncomingTransfersCount > 0 && (
                                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-950">
                                  {pendingIncomingTransfersCount}
                                </span>
                              )}
                            <ChevronDown
                              className={`h-4 w-4 opacity-70 transition-transform duration-200 ${
                                operationMenuOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </span>
                        </button>

                        {operationMenuOpen && (
                          <div
                            id="workspace-operation-submenu"
                            className="mt-1 space-y-1 pl-4"
                          >
                            {operationNavItems.map((sub) => {
                              const SubIcon = sub.icon;
                              const subActive =
                                effectiveActiveModule === sub.id;
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => {
                                    setActiveModule(sub.id);
                                    setSidebarOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                                    subActive
                                      ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                                      : 'opacity-80 hover:bg-current/10 hover:opacity-100'
                                  }`}
                                >
                                  <span className="flex items-center gap-2.5 min-w-0">
                                    <SubIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">
                                      {sub.label}
                                    </span>
                                  </span>
                                  {typeof sub.badgeCount === 'number' &&
                                    sub.badgeCount > 0 && (
                                      <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-950 shrink-0">
                                        {sub.badgeCount}
                                      </span>
                                    )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (item.id === 'daily-report') {
                    const isReportActive = effectiveActiveModule === 'daily-report';
                    return (
                      <div key="report-dropdown" className="pt-0.5">
                        <button
                          type="button"
                          aria-expanded={reportMenuOpen}
                          aria-controls="workspace-report-submenu"
                          onClick={() => setReportMenuOpen((prev) => !prev)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                            isReportActive && !reportMenuOpen
                              ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                              : isReportActive
                              ? 'bg-current/10 font-semibold opacity-100'
                              : 'opacity-90 hover:bg-current/10 hover:opacity-100'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <BarChart3 className="h-4 w-4 shrink-0" />
                            <span className="truncate">
                              {t.workspace.nav.reportGroup}
                            </span>
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 shrink-0 opacity-70 transition-transform duration-200 ${
                              reportMenuOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {reportMenuOpen && (
                          <div
                            id="workspace-report-submenu"
                            className="mt-1 space-y-1 pl-4"
                          >
                            {reportPeriodNavItems.map((sub) => {
                              const subActive =
                                isReportActive && activeReportPeriod === sub.period;
                              return (
                                <button
                                  key={sub.period}
                                  type="button"
                                  onClick={() => {
                                    setActiveReportPeriod(sub.period);
                                    setActiveModule('daily-report');
                                    setSidebarOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                                    subActive
                                      ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                                      : 'opacity-80 hover:bg-current/10 hover:opacity-100'
                                  }`}
                                >
                                  <span className="truncate">{sub.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const Icon = item.icon;
                  const active = effectiveActiveModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveModule(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                          : 'opacity-90 hover:bg-current/10 hover:opacity-100'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                        <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-950 shrink-0">
                          {item.badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}

            {isAdmin && (
              <div className="pt-1">
                <button
                  type="button"
                  aria-expanded={sysAdminMenuOpen}
                  aria-controls="system-admin-submenu"
                  onClick={() => setSysAdminMenuOpen((prev) => !prev)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isSysAdminChildActive && !sysAdminMenuOpen
                      ? 'bg-current/15 font-semibold opacity-100'
                      : 'opacity-90 hover:bg-current/10 hover:opacity-100'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t.workspace.nav.sysAdminGroup}</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 opacity-70 transition-transform duration-200 ${
                      sysAdminMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {sysAdminMenuOpen && (
                  <div
                    id="system-admin-submenu"
                    className="mt-1 space-y-1 pl-3"
                  >
                    {sysAdminNavItems.map((item) => {
                      const Icon = item.icon;
                      const active = effectiveActiveModule === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveModule(item.id);
                            setSidebarOpen(false);
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                              : 'opacity-80 hover:bg-current/10 hover:opacity-100'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={openPasswordModal}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                        passwordModalOpen
                          ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                          : 'opacity-80 hover:bg-current/10 hover:opacity-100'
                      }`}
                    >
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{t.workspace.nav.changePassword}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {!isAdmin && (
              <button
                type="button"
                onClick={openPasswordModal}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  passwordModalOpen
                    ? 'bg-[var(--mcms-btn-bg)] text-[var(--mcms-btn-text)] ring-1 ring-white/20'
                    : 'opacity-90 hover:bg-current/10 hover:opacity-100'
                }`}
              >
                <KeyRound className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.workspace.nav.changePassword}</span>
              </button>
            )}
          </nav>
        </div>

        <div className="border-t border-current/15 p-4 space-y-2">
          <button
            type="button"
            onClick={onViewPublicLanding}
            className="w-full rounded-lg border border-current/25 bg-current/5 px-3 py-2 text-xs font-medium hover:bg-current/10"
          >
            {t.workspace.publicLandingBtn}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-current/20 bg-current/5 px-3 py-2 text-xs font-medium hover:bg-current/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t.workspace.signOutBtn}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={sidebarOpen ? t.workspace.closeSidebar : t.workspace.openSidebar}
              aria-expanded={sidebarOpen}
              aria-controls="workspace-sidebar"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              {sidebarOpen ? <X className="h-4 w-4 text-[#0d1b2a]" /> : <Menu className="h-4 w-4 text-[#0d1b2a]" />}
            </button>
            <button
              type="button"
              aria-label={desktopSidebarOpen ? t.workspace.closeSidebar : t.workspace.openSidebar}
              aria-expanded={desktopSidebarOpen}
              aria-controls="workspace-sidebar"
              title={desktopSidebarOpen ? t.workspace.closeSidebar : t.workspace.openSidebar}
              onClick={() => setDesktopSidebarOpen((prev) => !prev)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="h-4 w-4 text-[#0d1b2a]" />
              ) : (
                <PanelLeftOpen className="h-4 w-4 text-[#0d1b2a]" />
              )}
              <span className="sr-only">
                {desktopSidebarOpen ? t.workspace.closeSidebar : t.workspace.openSidebar}
              </span>
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span>
                {isGarage
                  ? t.workspace.garagePortal
                  : isAdmin
                  ? t.workspace.systemAdministration
                  : t.workspace.staffPortal}
              </span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {moduleTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {pendingApprovalNotifications.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (visibleApprovalNotifications.length === 0) {
                    setDismissedApprovalIds([]);
                  }
                  setApprovalBannerExpanded((prev) =>
                    visibleApprovalNotifications.length === 0 ? true : !prev
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <Bell className="h-3.5 w-3.5 text-[#0d1b2a]" />
                <span className="font-mono tabular-nums">
                  {pendingApprovalNotifications.length}
                </span>{' '}
                {t.workspace.approvalRequestsBadge}
              </button>
            )}
            {!isAdmin && technicalAssessmentAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (unacknowledgedTechnicalAlerts.length === 0) {
                    setShowAcknowledgedTechAlerts(true);
                    setTechnicalAlertBannerExpanded(true);
                  } else {
                    setShowAcknowledgedTechAlerts(false);
                    setTechnicalAlertBannerExpanded((prev) => !prev);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <Bell className="h-3.5 w-3.5 text-[#0d1b2a]" />
                <span className="font-mono tabular-nums">
                  {unacknowledgedTechnicalAlerts.length > 0
                    ? unacknowledgedTechnicalAlerts.length
                    : technicalAssessmentAlerts.length}
                </span>{' '}
                {t.workspace.technicalAssessmentBadge}
              </button>
            )}
            {!isAdmin && taskHandoffNotifications.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (visibleTaskHandoffs.length === 0) {
                    setDismissedHandoffIds([]);
                  }
                  setHandoffBannerExpanded((prev) =>
                    visibleTaskHandoffs.length === 0 ? true : !prev
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-950 hover:bg-sky-100 whitespace-nowrap shrink-0"
              >
                <Bell className="h-3.5 w-3.5 text-[#0d1b2a]" />
                <span className="font-mono tabular-nums">
                  {taskHandoffNotifications.length}
                </span>{' '}
                {t.workspace.nextTasksBadge}
              </button>
            )}
            {!isAdmin && pendingIncomingTransfersCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveModule('branch-transfers')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <FolderInput className="h-3.5 w-3.5 text-[#0d1b2a]" />
                <span className="font-mono tabular-nums">
                  {pendingIncomingTransfersCount}
                </span>{' '}
                {t.workspace.incomingBranchFiles}
              </button>
            )}
            {!isAdmin && unacknowledgedSealedBidAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const first = unacknowledgedSealedBidAlerts[0];
                  if (first) {
                    setInspectClaimRef(first.referenceNumber);
                    setInspectClaimNonce((n) => n + 1);
                    setActiveModule('claims');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
              >
                <Bell className="h-3.5 w-3.5 text-[#0d1b2a]" />
                <span className="font-mono tabular-nums">
                  {unacknowledgedSealedBidAlerts.length}
                </span>{' '}
                {t.workspace.allSealedBidsDelivered}
              </button>
            )}
            <LanguageSwitcher compact />
            <span className="hidden sm:inline font-mono text-xs text-slate-500">
              {user.username}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {t.workspace.signOutBtn}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5 lg:p-6">
          <div className="mx-auto w-full max-w-[1600px]">
          {!loading &&
            approvalBannerExpanded &&
            visibleApprovalNotifications.length > 0 && (
              <div
                role="status"
                className="mb-6 rounded-xl border border-amber-300 bg-amber-50/80 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                    <Bell className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                    {t.workspace.approvalAlertTitle}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-amber-900">
                      {visibleApprovalNotifications.length}{' '}
                      {t.workspace.approvalWaitingCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setApprovalBannerExpanded(false)}
                      aria-label={t.workspace.dismissBtn}
                      className="rounded border border-amber-300 bg-white p-1 text-slate-600 hover:bg-amber-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 divide-y divide-amber-200 rounded-lg border border-amber-200 bg-white">
                  {visibleApprovalNotifications.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          <span className="text-amber-900">{item.title}</span>
                          {item.claimLabel && (
                            <>
                              {' '}
                              ·{' '}
                              <span className="font-mono text-emerald-900">
                                {item.claimLabel}
                              </span>
                            </>
                          )}
                          {item.plateNumber && ` · ${item.plateNumber}`}
                          {item.insuredName && ` · ${item.insuredName}`}
                        </p>
                        <p className="mt-0.5 text-slate-600">{item.summary}</p>
                        {(item.requestedBy || item.requestedAt) && (
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                            {item.requestedBy ? `Requested by ${item.requestedBy}` : ''}
                            {item.requestedBy && item.requestedAt ? ' · ' : ''}
                            {item.requestedAt || ''}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openApprovalTarget(item)}
                          className="rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                        >
                          {t.workspace.reviewApprovalBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDismissedApprovalIds((prev) =>
                              prev.includes(item.id) ? prev : [...prev, item.id]
                            )
                          }
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {t.workspace.dismissBtn}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {!isAdmin &&
            !loading &&
            technicalAlertBannerExpanded &&
            visibleTechnicalAlerts.length > 0 && (
              <div
                role="status"
                className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50/80 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950">
                    <Bell className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                    {t.workspace.technicalAssessmentTitle}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-emerald-900">
                      {visibleTechnicalAlerts.length}{' '}
                      {t.workspace.technicalAssessmentReadyCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTechnicalAlertBannerExpanded(false);
                        setShowAcknowledgedTechAlerts(false);
                      }}
                      aria-label={t.workspace.dismissBtn}
                      className="rounded border border-emerald-300 bg-white p-1 text-slate-600 hover:bg-emerald-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 divide-y divide-emerald-200 rounded-lg border border-emerald-200 bg-white">
                  {visibleTechnicalAlerts.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          <span className="font-mono text-emerald-900">
                            {item.claimLabel}
                          </span>{' '}
                          · {item.plateNumber} · {item.insuredName} ·{' '}
                          <span className="text-emerald-800">{item.stageLabel}</span>
                        </p>
                        <p className="mt-0.5 text-slate-600">
                          {item.assessmentModeLabel} — {item.summary}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {item.branchName}
                          {item.approvedBy ? ` · Approved by ${item.approvedBy}` : ''}
                          {item.approvedAt ? ` · ${item.approvedAt}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openApprovalTarget({
                              targetModule: 'claims',
                              claimRef: item.claimRef,
                            })
                          }
                          className="rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                        >
                          {t.workspace.openClaimBtn}
                        </button>
                        {!item.acknowledged && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAcknowledgeTechnicalAlert(item.claimRef)
                            }
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            {t.workspace.acknowledgeBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {!isAdmin && !loading && unacknowledgedSealedBidAlerts.length > 0 && (
            <div
              role="status"
              className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50/75 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950">
                  <Bell className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                  {t.workspace.sealedBidAlertTitle}
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-emerald-900">
                  {unacknowledgedSealedBidAlerts.length} {t.workspace.readyForOpening}
                </span>
              </div>
              <div className="mt-3 divide-y divide-emerald-200 rounded-lg border border-emerald-200 bg-white">
                {unacknowledgedSealedBidAlerts.map((c) => {
                  const alert = c.allSealedBidsDelivered!;
                  return (
                    <div
                      key={c.referenceNumber}
                      className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          <span className="font-mono text-emerald-900">
                            {c.claimNumber || c.referenceNumber}
                          </span>{' '}
                          · {c.form.plateNumber} · {c.form.insuredName} (
                          <span className="font-mono tabular-nums">
                            {alert.deliveredCount}/{alert.totalInvitedCount}
                          </span>
                          )
                        </p>
                        <p className="mt-0.5 text-slate-600">{alert.message}</p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {alert.deliveredAt} · {alert.lastDeliveredByName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectClaimRef(c.referenceNumber);
                            setInspectClaimNonce((n) => n + 1);
                            setActiveModule('claims');
                          }}
                          className="rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                        >
                          {t.workspace.openClaimBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleAcknowledgeSealedBidAlert(c.referenceNumber)
                          }
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {t.workspace.acknowledgeBtn}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!isAdmin &&
            !loading &&
            handoffBannerExpanded &&
            visibleTaskHandoffs.length > 0 && (
              <div
                role="status"
                className="mb-6 rounded-xl border border-sky-300 bg-sky-50/75 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-sky-950">
                    <Bell className="h-4 w-4 text-[#0d1b2a] shrink-0" />
                    {t.workspace.nextTasksTitle}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-sky-900">
                      {visibleTaskHandoffs.length} {t.workspace.nextTasksReadyCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHandoffBannerExpanded(false)}
                      aria-label={t.workspace.dismissBtn}
                      className="rounded border border-sky-300 bg-white p-1 text-slate-600 hover:bg-sky-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 divide-y divide-sky-200 rounded-lg border border-sky-200 bg-white">
                  {visibleTaskHandoffs.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          <span className="font-mono text-emerald-900">
                            {item.claimLabel}
                          </span>{' '}
                          · {item.plateNumber} · {item.insuredName} ·{' '}
                          <span className="text-sky-900">{item.nextTaskLabel}</span>
                        </p>
                        <p className="mt-0.5 text-slate-600">
                          {item.completedStepLabel} → {item.summary}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {item.branchName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openApprovalTarget(item)}
                          className="rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
                        >
                          {t.workspace.openClaimBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDismissedHandoffIds((prev) =>
                              prev.includes(item.id) ? prev : [...prev, item.id]
                            )
                          }
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {t.workspace.dismissBtn}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {loading ? (
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
              <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
            </div>
          ) : (
            <>
              {effectiveActiveModule === 'overview' && !isAdmin && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {isGarage
                          ? t.workspace.dashboard.invitedClaims
                          : isSurveyorOnly
                          ? t.workspace.dashboard.assignedSurveys
                          : t.workspace.dashboard.branchScopedClaims}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                        {visibleClaims.length}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {t.workspace.dashboard.pendingAction}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-800">
                        {
                          visibleClaims.filter(
                            (c) =>
                              c.status === 'Open' ||
                              c.status === 'Pending Approval' ||
                              c.status === 'Pending Garage Action'
                          ).length
                        }
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {isAdmin
                          ? t.workspace.dashboard.totalManagedAccounts
                          : t.workspace.dashboard.activeWorkOrders}
                      </p>
                      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                        {isAdmin
                          ? adminUsers.length
                          : visibleClaims.filter((c) => Boolean(c.workOrder)).length}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {isGarage
                          ? t.workspace.dashboard.vehicleTypesServiced
                          : t.workspace.dashboard.accessScope}
                      </p>
                      <p className="mt-2 text-sm font-semibold text-slate-900 truncate">
                        {isGarage
                          ? user.vehicleTypeServiced || t.workspace.independentRepairNetwork
                          : isSurveyorOnly
                          ? visibilityMode === 'recovery_center_technical_insured'
                            ? 'Assigned Insured Assessments Only'
                            : t.workspace.dashboard.assignedTasksOnly
                          : visibilityMode === 'technic_center_towing'
                          ? 'All Branches · After Towing Request'
                          : visibilityMode === 'recovery_center_technical_insured'
                          ? 'All Branches · Insured Assessments Only'
                          : visibilityMode === 'technic_center_technical_towing'
                          ? 'All Branches · After Towing & Assessment'
                          : user.crossBranchAccess || hasHeadOfficeSurveyScope || isRecoveryDirector
                          ? t.workspace.allBranchesHeadOffice
                          : [
                              branchName,
                              subBranchCount > 0
                                ? `+${subBranchCount} sub-branch${subBranchCount === 1 ? '' : 'es'}`
                                : '',
                              operationalParentBranch
                                ? `+Parent: ${operationalParentBranch.name}`
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {t.workspace.dashboard.roleResponsibilities} — {user.roles.join(', ')}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600">
                      {isGarage
                        ? t.workspace.dashboard.garageResp
                        : isAdmin
                        ? t.workspace.dashboard.adminResp
                        : isSurveyorOnly
                        ? t.workspace.dashboard.surveyorResp
                        : isRecoveryDirector
                        ? 'Recovery Director oversight across all branches: review Assessment Requests and Reports per Supervisor, monitor recovery & claims performance, and oversee daily reports.'
                        : user.roles.includes('Director') || user.roles.includes('Vice Director')
                        ? t.workspace.dashboard.directorResp
                        : isAuditorRole(user.roles)
                        ? t.workspace.dashboard.auditorResp
                        : t.workspace.dashboard.defaultStaffResp}
                    </p>
                  </div>
                  {!isGarage && !isAdmin && (
                    <DailyClaimsReportCard
                      token={token}
                      user={user}
                      claims={claims}
                      branches={branches}
                      onOpenFullReport={() => {
                        setActiveReportPeriod('daily');
                        setReportMenuOpen(true);
                        setActiveModule('daily-report');
                      }}
                    />
                  )}
                </div>
              )}

              {effectiveActiveModule === 'claims' && !isGarage && !isAdmin && (
                <StaffClaimsPanel
                  token={token}
                  user={user}
                  claims={visibleClaims}
                  branches={branches}
                  garages={garages}
                  surveyors={surveyors}
                  staffDirectory={staffDirectory}
                  branchTransfers={branchTransfers}
                  branding={branding}
                  canAcceptSealedBids={canAcceptSealedBids}
                  initialSelectedRef={inspectClaimRef}
                  initialSelectedNonce={inspectClaimNonce}
                  onApprovalRequested={(info) =>
                    setApprovalToast({
                      title: info.title,
                      summary: info.message,
                      meta: info.claimLabel,
                      isDispatchConfirmation: true,
                    })
                  }
                  onRefresh={fetchData}
                />
              )}

              {effectiveActiveModule === 'branch-transfers' && !isGarage && !isAdmin && (
                <BranchFileTransferPanel
                  token={token}
                  user={user}
                  branches={branches}
                  claims={visibleClaims}
                  transfers={branchTransfers}
                  claimTransfers={claimBranchTransfers}
                  pendingClaimTransfers={pendingClaimTransfers}
                  onRefresh={fetchData}
                />
              )}

              {effectiveActiveModule === 'recovery-collection' && !isGarage && !isAdmin && (
                <RecoveryCollectionPanel
                  token={token}
                  user={user}
                  branches={branches}
                  onInspectClaim={(ref) => {
                    setInspectClaimRef(ref);
                    setInspectClaimNonce((n) => n + 1);
                    setActiveModule('claims');
                  }}
                  onRefreshWorkspace={fetchData}
                />
              )}

              {effectiveActiveModule === 'vehicles-in-garage' && !isGarage && !isAdmin && (
                <VehiclesInGaragePanel
                  token={token}
                  user={user}
                  claims={visibleClaims}
                  branches={branches}
                  onInspectClaim={(ref) => {
                    setInspectClaimRef(ref);
                    setInspectClaimNonce((n) => n + 1);
                    setActiveModule('claims');
                  }}
                  onNavigateToClaims={() => setActiveModule('claims')}
                  onRefresh={fetchData}
                />
              )}

              {effectiveActiveModule === 'notification-log' && canViewNotificationLog && (
                <ClaimNotificationLogPanel
                  user={user}
                  claims={visibleClaims}
                  branches={branches}
                  onInspectClaim={(ref) => {
                    setInspectClaimRef(ref);
                    setInspectClaimNonce((n) => n + 1);
                    setActiveModule('claims');
                  }}
                />
              )}

              {effectiveActiveModule === 'daily-report' && !isGarage && !isAdmin && (
                <DailyReportPanel
                  token={token}
                  user={user}
                  period={activeReportPeriod}
                  onPeriodChange={(nextPeriod) => {
                    setActiveReportPeriod(nextPeriod);
                    setReportMenuOpen(true);
                  }}
                  onInspectClaim={(ref) => {
                    setInspectClaimRef(ref);
                    setInspectClaimNonce((n) => n + 1);
                    setActiveModule('claims');
                  }}
                />
              )}

              {effectiveActiveModule === 'survey-bidders' && !isGarage && !isAdmin && (
                <SurveyListBiddersPanel
                  token={token}
                  user={user}
                  claims={visibleClaims}
                  branches={branches}
                  garages={garages}
                  surveyors={surveyors}
                  branding={branding}
                  canAcceptSealedBids={canAcceptSealedBids}
                  onRefresh={fetchData}
                />
              )}

              {effectiveActiveModule === 'garage' && isGarage && !isAdmin && (
                <GaragePortalPanel
                  token={token}
                  user={user}
                  claims={visibleClaims}
                  branding={branding}
                  initialSelectedRef={inspectClaimRef}
                  initialSelectedNonce={inspectClaimNonce}
                  onRefresh={fetchData}
                />
              )}

              {(effectiveActiveModule === 'users' ||
                effectiveActiveModule === 'roles' ||
                effectiveActiveModule === 'audit') &&
                isAdmin && (
                  <AdminGovernancePanel
                    token={token}
                    activeTab={effectiveActiveModule}
                    branding={branding}
                    users={adminUsers}
                    branches={branches}
                    roleMatrix={roleMatrix}
                    auditLogs={auditLogs}
                    loginHistory={loginHistory}
                    onOpenBranches={() => setActiveModule('branches-admin')}
                    onRefresh={fetchData}
                  />
                )}

              {effectiveActiveModule === 'garages-admin' && isAdmin && (
                <GarageRegistrationPanel
                  token={token}
                  branding={branding}
                  garages={adminUsers.filter((u) => u.portalType === 'garage')}
                  onRefresh={fetchData}
                />
              )}

              {effectiveActiveModule === 'branches-admin' && isAdmin && (
                <BranchManagementPanel
                  token={token}
                  branding={branding}
                  branches={branches}
                  onBranchesUpdated={onBranchesUpdated}
                  onRefresh={fetchData}
                />
              )}

              {effectiveActiveModule === 'settings' && isAdmin && (
                <DynamicSettingsPanel
                  token={token}
                  branding={branding}
                  onBrandingUpdated={onBrandingUpdated}
                />
              )}
            </>
          )}
          </div>
        </main>
      </div>

      {/* Change Password Popup Modal */}
      {passwordModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-modal-title"
          onClick={closePasswordModal}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h3
                  id="change-password-modal-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  {t.workspace.passwordModal.title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {t.workspace.passwordModal.signedInAs}{' '}
                  <span className="font-mono">{user.username}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={closePasswordModal}
                aria-label={t.common.cancel}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4 text-[#0d1b2a]" />
              </button>
            </div>

            <form onSubmit={handleChangeOwnPassword} className="space-y-4 p-6">
              {pwError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                  {pwError}
                </div>
              )}
              {pwSuccess && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                  {pwSuccess}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t.workspace.passwordModal.currentPassword}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t.workspace.passwordModal.newPassword}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t.workspace.passwordModal.confirmPassword}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={closePasswordModal}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {pwSaving
                    ? t.workspace.passwordModal.updatingBtn
                    : t.workspace.passwordModal.updateBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Approval Request / Dispatch Notification Toast */}
      {approvalToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-[60] w-full max-w-sm rounded-xl border bg-white p-4 shadow-xl ${
            approvalToast.isDispatchConfirmation
              ? 'border-emerald-300'
              : 'border-amber-300'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`mt-0.5 rounded-lg p-1.5 ${
                  approvalToast.isDispatchConfirmation
                    ? 'bg-emerald-50 text-emerald-900'
                    : 'bg-amber-50 text-amber-900'
                }`}
              >
                <Bell className="h-4 w-4 text-[#0d1b2a]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">
                  {approvalToast.title}
                </p>
                {approvalToast.meta && (
                  <p className="mt-0.5 font-mono text-[11px] font-medium text-emerald-900">
                    {approvalToast.meta}
                  </p>
                )}
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {approvalToast.summary}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setApprovalToast(null)}
              aria-label={t.workspace.dismissBtn}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {!approvalToast.isDispatchConfirmation &&
            (approvalToast.claimRef || approvalToast.targetModule) && (
              <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    openApprovalTarget(approvalToast);
                  }}
                  className="rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90"
                >
                  {t.workspace.reviewApprovalBtn}
                </button>
              </div>
            )}
        </div>
      )}
    </div>
  );
}
