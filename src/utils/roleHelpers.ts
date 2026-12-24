import type { BranchInfo } from '../types/claim.ts';
import type {
  AssessmentPartyType,
  ExtendedClaimRecord,
  PreliminarySurveyReport,
  RolePermissionEntry,
  StaffRole,
  TowingAssignedCraneRecord,
  TowingRequestRecord,
} from '../types/portal.ts';
import {
  isRecoveryCenterBranch,
  isTechnicCenterBranch,
} from './branchHelpers.ts';

/**
 * Privilege expansion map for composite leadership roles.
 * Director and Vice Director hold all Claim (Adjuster & Manager) and Underwriting
 * (Underwriter & Manager) operational privileges plus post-confirmation/verification
 * editing authority while preserving per-claim Separation of Duties checks.
 */
export const ROLE_PRIVILEGE_EXPANSION: Record<string, StaffRole[]> = {
  Director: [
    'Director',
    'Vice Director',
    'Claim Manager',
    'Claim Adjuster',
    'Underwriting Manager',
    'Underwriter',
  ],
  'Vice Director': [
    'Vice Director',
    'Director',
    'Claim Manager',
    'Claim Adjuster',
    'Underwriting Manager',
    'Underwriter',
  ],
};

export function isAdminStaffRole(role: StaffRole): boolean {
  return role === 'Super Admin' || role === 'System Admin';
}

export function isSystemAdminGroupUser(
  user?: {
    portalType?: string;
    userGroup?: string;
    roles?: StaffRole[];
  } | null
): boolean {
  if (!user || user.portalType === 'garage') return false;
  if (user.userGroup === 'System Administration') return true;
  return Boolean(user.roles?.some((r) => isAdminStaffRole(r)));
}

export function isAuditorRole(userRoles: StaffRole[] = []): boolean {
  return userRoles.some(
    (role) => role === 'Auditor' || role.toLowerCase().includes('auditor')
  );
}

export function isExecutiveDirectorRole(userRoles: StaffRole[] = []): boolean {
  return userRoles.includes('Director') || userRoles.includes('Vice Director');
}

export function isRecoveryDirectorRole(userRoles: StaffRole[] = []): boolean {
  return userRoles.includes('Recovery Director');
}

export function isDrivableAssessmentSupervisorRole(
  userRoles: StaffRole[] = []
): boolean {
  return hasEffectiveRole(
    userRoles,
    'Branch Supervisor',
    'Surveyor Supervisor'
  );
}

export function isGarageSupervisorFocusRole(
  user?: {
    portalType?: string;
    title?: string;
    roles?: StaffRole[];
  } | null
): boolean {
  if (!user || user.portalType !== 'staff') return false;
  const roles = user.roles || [];
  if (!roles.includes('Garage Supervisor')) return false;
  if (isExecutiveDirectorRole(roles) || isAuditorRole(roles)) return false;
  const hasOnlyGarageSupervisor = roles.every((r) => r === 'Garage Supervisor');
  const titleLooksLikeGarageSupervisor = (user.title || '')
    .toLowerCase()
    .includes('garage supervisor');
  const hasOtherPrimaryRole = hasEffectiveRole(
    roles,
    'Claim Manager',
    'Branch Supervisor',
    'Surveyor Head',
    'Surveyor Supervisor',
    'Surveyor',
    'Non-Technical Manager',
    'Handover Officer',
    'Tower Supervisor',
    'Underwriter',
    'Underwriting Manager',
    'Secretary',
    'Investigator',
    'Recovery Collector'
  );
  return (
    hasOnlyGarageSupervisor ||
    titleLooksLikeGarageSupervisor ||
    !hasOtherPrimaryRole
  );
}

export function canViewClaimNotificationLog(userRoles: StaffRole[] = []): boolean {
  return isExecutiveDirectorRole(userRoles) || isAuditorRole(userRoles);
}

export function canEditPoliceReportFill(
  user?: {
    portalType?: string;
    userGroup?: string;
    roles?: StaffRole[];
  } | null
): boolean {
  if (!user || user.portalType !== 'staff') return false;
  if (isAuditorRole(user.roles)) return false;
  if (user.userGroup === 'Operational') return true;
  return hasEffectiveRole(
    user.roles,
    'Claim Adjuster',
    'Underwriter',
    'Claim Manager',
    'Underwriting Manager',
    'Secretary',
    'Investigator',
    'Recovery Collector',
    'Director',
    'Vice Director'
  );
}

export const TOWING_REQUESTER_PART_FIELDS = [
  'organizationAmharicName',
  'districtAmharicName',
  'recoveryFaxNumber',
  'mainBranchName',
  'claimFileNo',
  'requestDate',
  'requestDateFormat',
  'insuredName',
  'plateNumber',
  'vehicleCategory',
  'vehicleCategoryOther',
  'mainVehicleAxleCount',
  'mainVehicleTireCount',
  'trailerType',
  'trailerAxleCount',
  'trailerTireCount',
  'accidentType',
  'accidentDate',
  'pickupLocation',
  'destinationLocation',
  'distanceFromAddisKm',
  'siteTerrainCondition',
  'tiresPresentAndCondition',
  'forkliftRequired',
  'cargoUnloadedStatus',
  'policeTechnicalInspectionStatus',
  'guardFeePaidStatus',
  'handoverRepresentativeName',
  'handoverWoreda',
  'handoverKebele',
  'handoverHouseNo',
  'handoverPhone',
  'investigatorName',
  'investigatorDistrictBranch',
  'requesterNameAndTitle',
  'leadClaimsTeamName',
  'cityLocation',
  'vehicleType',
  'contactPhone',
  'estimatedCostETB',
  'notes',
] as const;

export const TOWING_RECOVERY_PART_FIELDS = [
  'recoveryReceivedDate',
  'recoveryRegisterNo',
  'assignedCranePlateNo',
  'assignedCraneDate',
  'craneOwnership',
  'craneOwnershipDetail',
  'driverName',
  'driverDate',
  'driverPhone',
  'driverSignatureDate',
  'driverSignatureTime',
  'assignedCranes',
  'recoverySupervisorName',
] as const;

export function getEffectiveAssignedCranes(
  towing?: Partial<TowingRequestRecord> | null
): TowingAssignedCraneRecord[] {
  if (!towing) return [];
  const rawList = Array.isArray(towing.assignedCranes)
    ? towing.assignedCranes
    : [];
  const cleaned = rawList
    .map((entry, idx): TowingAssignedCraneRecord => ({
      id:
        typeof entry?.id === 'string' && entry.id.trim()
          ? entry.id.trim()
          : `crane-${idx + 1}`,
      plateNumber: String(entry?.plateNumber ?? '').trim(),
      assignedDate: String(entry?.assignedDate ?? '').trim() || undefined,
      craneOwnership:
        entry?.craneOwnership === 'rented' || entry?.craneOwnership === 'company'
          ? entry.craneOwnership
          : '',
      craneOwnershipDetail:
        String(entry?.craneOwnershipDetail ?? '').trim() || undefined,
      driverName: String(entry?.driverName ?? '').trim() || undefined,
      driverDate: String(entry?.driverDate ?? '').trim() || undefined,
      driverPhone: String(entry?.driverPhone ?? '').trim() || undefined,
      driverSignatureDate:
        String(entry?.driverSignatureDate ?? '').trim() || undefined,
      driverSignatureTime:
        String(entry?.driverSignatureTime ?? '').trim() || undefined,
      roleNote: String(entry?.roleNote ?? '').trim() || undefined,
    }))
    .filter(
      (entry, idx) =>
        idx === 0 ||
        Boolean(
          entry.plateNumber ||
            entry.assignedDate ||
            entry.craneOwnership ||
            entry.craneOwnershipDetail ||
            entry.driverName ||
            entry.driverPhone ||
            entry.roleNote
        )
    );

  const primaryFromFields: TowingAssignedCraneRecord = {
    id: cleaned[0]?.id || 'crane-1',
    plateNumber: String(towing.assignedCranePlateNo ?? '').trim(),
    assignedDate: String(towing.assignedCraneDate ?? '').trim() || undefined,
    craneOwnership:
      towing.craneOwnership === 'rented' || towing.craneOwnership === 'company'
        ? towing.craneOwnership
        : '',
    craneOwnershipDetail:
      String(towing.craneOwnershipDetail ?? '').trim() || undefined,
    driverName: String(towing.driverName ?? '').trim() || undefined,
    driverDate: String(towing.driverDate ?? '').trim() || undefined,
    driverPhone: String(towing.driverPhone ?? '').trim() || undefined,
    driverSignatureDate:
      String(towing.driverSignatureDate ?? '').trim() || undefined,
    driverSignatureTime:
      String(towing.driverSignatureTime ?? '').trim() || undefined,
    roleNote: cleaned[0]?.roleNote,
  };

  if (cleaned.length > 0) {
    const first = cleaned[0];
    cleaned[0] = {
      id: first.id,
      plateNumber: primaryFromFields.plateNumber || first.plateNumber,
      assignedDate: primaryFromFields.assignedDate || first.assignedDate,
      craneOwnership: primaryFromFields.craneOwnership || first.craneOwnership,
      craneOwnershipDetail:
        primaryFromFields.craneOwnershipDetail || first.craneOwnershipDetail,
      driverName: primaryFromFields.driverName || first.driverName,
      driverDate: primaryFromFields.driverDate || first.driverDate,
      driverPhone: primaryFromFields.driverPhone || first.driverPhone,
      driverSignatureDate:
        primaryFromFields.driverSignatureDate || first.driverSignatureDate,
      driverSignatureTime:
        primaryFromFields.driverSignatureTime || first.driverSignatureTime,
      roleNote: first.roleNote,
    };
    return cleaned.filter(
      (entry) =>
        Boolean(
          entry.plateNumber ||
            entry.assignedDate ||
            entry.craneOwnership ||
            entry.craneOwnershipDetail ||
            entry.driverName ||
            entry.driverPhone ||
            entry.roleNote
        )
    );
  }

  const hasPrimary = Boolean(
    primaryFromFields.plateNumber ||
      primaryFromFields.assignedDate ||
      primaryFromFields.craneOwnership ||
      primaryFromFields.craneOwnershipDetail ||
      primaryFromFields.driverName ||
      primaryFromFields.driverPhone
  );
  return hasPrimary ? [primaryFromFields] : [];
}

export function getAssignedCranePlates(
  towing?: Partial<TowingRequestRecord> | null
): string[] {
  const plates: string[] = [];
  const seen = new Set<string>();
  const push = (val?: string) => {
    const clean = String(val ?? '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    plates.push(clean);
  };
  push(towing?.assignedCranePlateNo);
  for (const crane of getEffectiveAssignedCranes(towing)) {
    push(crane.plateNumber);
  }
  return plates;
}

export function hasAssignedTowingCrane(
  towing?: Partial<TowingRequestRecord> | null
): boolean {
  return (
    getAssignedCranePlates(towing).length > 0 ||
    getEffectiveAssignedCranes(towing).length > 0
  );
}

export function canRequestTowingSection(
  user?: {
    portalType?: string;
    roles?: StaffRole[];
  } | null
): boolean {
  if (!user || user.portalType !== 'staff') return false;
  if (isAuditorRole(user.roles)) return false;
  return hasEffectiveRole(user.roles, 'Claim Adjuster');
}

export function canApproveTowingRequestSection(
  user?: {
    portalType?: string;
    roles?: StaffRole[];
  } | null
): boolean {
  if (!user || user.portalType !== 'staff') return false;
  if (isAuditorRole(user.roles)) return false;
  return hasEffectiveRole(user.roles, 'Claim Manager');
}

export function isTowingRequestApproved(
  towing?: Partial<TowingRequestRecord> | null
): boolean {
  if (!towing) return false;
  return (
    towing.approvalStatus === 'Approved' ||
    towing.approvalStatus === undefined
  );
}

export function canEditTowingRecoverySection(
  user?: {
    portalType?: string;
    roles?: StaffRole[];
  } | null
): boolean {
  if (!user || user.portalType !== 'staff') return false;
  if (isAuditorRole(user.roles)) return false;
  return hasEffectiveRole(user.roles, 'Tower Supervisor');
}

export function expandRolePrivileges(roles: StaffRole[] = []): StaffRole[] {
  const expanded = new Set<StaffRole>();
  for (const role of roles) {
    expanded.add(role);
    const grants = ROLE_PRIVILEGE_EXPANSION[role];
    if (grants) {
      for (const granted of grants) {
        expanded.add(granted);
      }
    }
  }
  return Array.from(expanded);
}

export function hasEffectiveRole(
  userRoles: StaffRole[] = [],
  ...allowedRoles: StaffRole[]
): boolean {
  if (allowedRoles.length === 0 || userRoles.length === 0) return false;
  const effective = expandRolePrivileges(userRoles);
  return effective.some((r) => allowedRoles.includes(r));
}

export function resolveMatchedRoleLabel(
  userRoles: StaffRole[] = [],
  preferredRoles: StaffRole[],
  fallback = 'Staff'
): string {
  const directMatch = userRoles.find((r) => preferredRoles.includes(r));
  if (directMatch) return directMatch;

  if (userRoles.includes('Director')) {
    const directorGrants = ROLE_PRIVILEGE_EXPANSION.Director || [];
    if (preferredRoles.some((r) => directorGrants.includes(r))) {
      return 'Director';
    }
  }

  if (userRoles.includes('Vice Director')) {
    const viceDirectorGrants = ROLE_PRIVILEGE_EXPANSION['Vice Director'] || [];
    if (preferredRoles.some((r) => viceDirectorGrants.includes(r))) {
      return 'Vice Director';
    }
  }

  return userRoles[0] || fallback;
}

const TECHNICAL_TEAM_ROLES: StaffRole[] = [
  'Surveyor Head',
  'Surveyor Supervisor',
  'Surveyor',
  'Garage Supervisor',
  'Mechanic',
];

const NON_TECHNICAL_CLAIM_ROLES: StaffRole[] = [
  'Director',
  'Vice Director',
  'Recovery Director',
  'Claim Manager',
  'Claim Adjuster',
  'Branch Supervisor',
  'Underwriting Manager',
  'Underwriter',
  'Non-Technical Manager',
  'Handover Officer',
  'Tower Supervisor',
  'Secretary',
  'Investigator',
  'Recovery Collector',
  'Auditor',
];

export function isTechnicalTeamRestrictedUser(
  user?: {
    portalType?: string;
    userGroup?: string;
    roles?: StaffRole[];
  } | null,
  roleMatrix?: RolePermissionEntry[]
): boolean {
  if (!user || user.portalType !== 'staff') return false;
  if (isSystemAdminGroupUser(user)) return false;
  const roles = user.roles || [];
  if (
    isExecutiveDirectorRole(roles) ||
    isRecoveryDirectorRole(roles) ||
    isAuditorRole(roles)
  ) {
    return false;
  }
  if (roles.some((r) => NON_TECHNICAL_CLAIM_ROLES.includes(r))) {
    return false;
  }
  if (user.userGroup === 'Technical') {
    return true;
  }
  if (roles.some((r) => TECHNICAL_TEAM_ROLES.includes(r))) {
    return true;
  }
  if (Array.isArray(roleMatrix) && roleMatrix.length > 0) {
    return roles.some((role) =>
      roleMatrix.some(
        (entry) => entry.role === role && entry.userGroup === 'Technical'
      )
    );
  }
  return false;
}

export function isAssessmentRequestInitiated(
  claim?: Pick<
    ExtendedClaimRecord,
    'assessmentRequestStatus' | 'assessmentRequests'
  > | null
): boolean {
  if (
    claim?.assessmentRequestStatus === 'Pending Approval' ||
    claim?.assessmentRequestStatus === 'Approved'
  ) {
    return true;
  }
  return Boolean(
    claim?.assessmentRequests?.some(
      (req) => req.status === 'Pending Approval' || req.status === 'Approved'
    )
  );
}

export function isTowingRequestedForClaim(
  claim?: Pick<ExtendedClaimRecord, 'towingRequest' | 'towingProvider'> | null
): boolean {
  return Boolean(
    claim?.towingRequest ||
      (typeof claim?.towingProvider === 'string' && claim.towingProvider.trim())
  );
}

export function normalizeTowingDestination(
  value?: string
): 'Addis Ababa' | 'Outlying' | '' {
  const normalized = (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return '';
  if (
    normalized === 'addis ababa' ||
    normalized === 'addisababa' ||
    normalized === 'addis_ababa' ||
    normalized === 'addis-ababa' ||
    normalized === 'አዲስ አበባ' ||
    normalized === 'finfinnee'
  ) {
    return 'Addis Ababa';
  }
  if (
    normalized === 'outlying' ||
    normalized === 'outlyn' ||
    normalized === 'outly' ||
    normalized === 'ከአዲስ አበባ ውጭ'
  ) {
    return 'Outlying';
  }
  return '';
}

export function isAddisAbabaTowingDestination(value?: string): boolean {
  return normalizeTowingDestination(value) === 'Addis Ababa';
}

export function isInsuredNonDrivableAddisAbabaCase(
  claim?: Pick<ExtendedClaimRecord, 'form' | 'assessmentPartyType'> | null,
  partyTypeOverride?: AssessmentPartyType
): boolean {
  if (!claim) return false;
  const party = partyTypeOverride || claim.assessmentPartyType || 'Insured';
  return (
    party === 'Insured' &&
    claim.form?.drivableStatus === 'non_drivable' &&
    isAddisAbabaTowingDestination(claim.form?.towingDestination)
  );
}

export function isNonDrivableNonJointAddisAbabaCase(
  claim?: Pick<
    ExtendedClaimRecord,
    'form' | 'assessmentType' | 'preliminaryReport'
  > | null
): boolean {
  if (!claim) return false;
  const isNonDrivable =
    claim.form?.drivableStatus === 'non_drivable' ||
    claim.preliminaryReport?.workflowType === 'non_drivable_non_joint';
  if (!isNonDrivable) return false;
  const effectiveAssessmentType =
    claim.preliminaryReport?.assessmentType || claim.assessmentType;
  if (effectiveAssessmentType !== 'Non-Joint') return false;
  return isAddisAbabaTowingDestination(claim.form?.towingDestination);
}

export function isRecoveryCenterSupervisorCandidate(
  user?: StaffVisibilityUserLike | null,
  branches: BranchInfo[] = []
): boolean {
  if (!user || (user.portalType && user.portalType !== 'staff')) return false;
  const roles = user.roles || [];
  return (
    roles.includes('Surveyor Supervisor') &&
    isRecoveryCenterBranch(user.branchId, branches)
  );
}

export function isRecoveryCenterSurveyorCandidate(
  user?: StaffVisibilityUserLike | null,
  branches: BranchInfo[] = []
): boolean {
  if (!user || (user.portalType && user.portalType !== 'staff')) return false;
  const roles = user.roles || [];
  return (
    roles.includes('Surveyor') &&
    isRecoveryCenterBranch(user.branchId, branches)
  );
}

export function isInsuredAssessmentRequestInitiated(
  claim?: Pick<
    ExtendedClaimRecord,
    'assessmentRequestStatus' | 'assessmentPartyType' | 'assessmentRequests'
  > & { form?: Pick<ExtendedClaimRecord['form'], 'drivableStatus'> } | null
): boolean {
  if (!claim) return false;
  if (claim.form?.drivableStatus === 'drivable') return false;
  if (Array.isArray(claim.assessmentRequests) && claim.assessmentRequests.length > 0) {
    return claim.assessmentRequests.some(
      (req) =>
        req.partyType === 'Insured' &&
        (req.status === 'Pending Approval' || req.status === 'Approved')
    );
  }
  return (
    (claim.assessmentRequestStatus === 'Pending Approval' ||
      claim.assessmentRequestStatus === 'Approved') &&
    (claim.assessmentPartyType || 'Insured') === 'Insured'
  );
}

export type StaffClaimVisibilityMode =
  | 'standard'
  | 'technical_standard'
  | 'technic_center_towing'
  | 'technic_center_technical_towing'
  | 'recovery_center_technical_insured';

export interface StaffVisibilityUserLike {
  id?: string;
  portalType?: string;
  branchId?: string;
  userGroup?: string;
  roles?: StaffRole[];
  crossBranchAccess?: boolean;
}

/**
 * Resolves the claim lifecycle visibility policy for an internal staff member:
 * - Recovery Center / Recovery Technic Center staff in the Technical user group:
 *   cross-branch access to claims only after an Assessment Request is initiated
 *   on an Insured vehicle.
 * - Any other staff in a Technic Center (including Recovery Technic Center):
 *   cross-branch access to claims only after Towing has been requested.
 * - Technical user group staff in a non-Recovery Technic Center:
 *   cross-branch access only after both Towing and an Assessment Request are initiated.
 * - Technical staff in regular branches:
 *   normal branch scope, gated on an initiated Assessment Request.
 */
export function getStaffClaimVisibilityMode(
  user?: StaffVisibilityUserLike | null,
  branches: BranchInfo[] = [],
  roleMatrix?: RolePermissionEntry[]
): StaffClaimVisibilityMode {
  if (!user || user.portalType !== 'staff') return 'standard';
  if (isSystemAdminGroupUser(user)) return 'standard';
  const roles = user.roles || [];
  if (
    isExecutiveDirectorRole(roles) ||
    isRecoveryDirectorRole(roles) ||
    isAuditorRole(roles)
  ) {
    return 'standard';
  }

  const inTechnicCenter = isTechnicCenterBranch(user.branchId, branches);
  const inRecoveryCenter = isRecoveryCenterBranch(user.branchId, branches);
  const isTechnicalGroup =
    user.userGroup === 'Technical' ||
    (!user.userGroup && isTechnicalTeamRestrictedUser(user, roleMatrix));

  if (inRecoveryCenter && isTechnicalGroup) {
    return 'recovery_center_technical_insured';
  }
  if (inTechnicCenter) {
    return isTechnicalGroup
      ? 'technic_center_technical_towing'
      : 'technic_center_towing';
  }
  if (isTechnicalTeamRestrictedUser(user, roleMatrix)) {
    return 'technical_standard';
  }
  return 'standard';
}

export function isCrossBranchCenterStaff(
  user?: StaffVisibilityUserLike | null,
  branches: BranchInfo[] = [],
  roleMatrix?: RolePermissionEntry[]
): boolean {
  const mode = getStaffClaimVisibilityMode(user, branches, roleMatrix);
  return (
    mode === 'technic_center_towing' ||
    mode === 'technic_center_technical_towing' ||
    mode === 'recovery_center_technical_insured'
  );
}

export function canStaffUserAccessClaimLifecycle(
  user: StaffVisibilityUserLike | null | undefined,
  claim: Pick<
    ExtendedClaimRecord,
    | 'towingRequest'
    | 'towingProvider'
    | 'assessmentRequestStatus'
    | 'assessmentPartyType'
    | 'assessmentRequests'
    | 'assignedInvestigatorId'
    | 'assignedInvestigatorBranchId'
  > & { form?: Pick<ExtendedClaimRecord['form'], 'drivableStatus'> },
  branches: BranchInfo[] = [],
  roleMatrix?: RolePermissionEntry[]
): { allowed: boolean; mode: StaffClaimVisibilityMode; reason?: string } {
  const mode = getStaffClaimVisibilityMode(user, branches, roleMatrix);
  if (
    user?.id &&
    claim.assignedInvestigatorId &&
    claim.assignedInvestigatorId === user.id
  ) {
    return { allowed: true, mode: 'standard' };
  }
  if (
    claim.assignedInvestigatorBranchId &&
    user?.branchId &&
    user.branchId === claim.assignedInvestigatorBranchId &&
    hasEffectiveRole(
      user.roles || [],
      'Branch Supervisor',
      'Claim Manager',
      'Underwriting Manager',
      'Director',
      'Vice Director'
    )
  ) {
    return { allowed: true, mode: 'standard' };
  }
  if (mode === 'technic_center_towing') {
    if (!isTowingRequestedForClaim(claim)) {
      return {
        allowed: false,
        mode,
        reason:
          'Access denied: Technic Center staff cannot view or access a claim until Towing has been requested.',
      };
    }
    return { allowed: true, mode };
  }
  if (mode === 'recovery_center_technical_insured') {
    if (!isInsuredAssessmentRequestInitiated(claim)) {
      return {
        allowed: false,
        mode,
        reason:
          'Access denied: Technical staff in Recovery Center can only view or access non-drivable insured vehicle claims after an Assessment Request has been initiated.',
      };
    }
    return { allowed: true, mode };
  }
  if (mode === 'technic_center_technical_towing') {
    if (!isTowingRequestedForClaim(claim) || !isAssessmentRequestInitiated(claim)) {
      return {
        allowed: false,
        mode,
        reason:
          'Access denied: Technical staff in Technic Center cannot view or access a claim until Towing and an Assessment Request have been initiated.',
      };
    }
    return { allowed: true, mode };
  }
  if (mode === 'technical_standard') {
    if (!isAssessmentRequestInitiated(claim)) {
      return {
        allowed: false,
        mode,
        reason:
          'Access denied: Technical team members cannot view or access a claim until an Assessment Request has been initiated.',
      };
    }
    return { allowed: true, mode };
  }
  return { allowed: true, mode };
}

export function isPreliminaryReportApproved(
  report?: Pick<PreliminarySurveyReport, 'approvalStatus'> | null
): boolean {
  if (!report) return false;
  return !report.approvalStatus || report.approvalStatus === 'Approved';
}

export function isBidEndDateReached(
  claim?: Pick<ExtendedClaimRecord, 'bidEndDate'> | null,
  nowMs: number = Date.now()
): boolean {
  if (!claim?.bidEndDate) return false;
  const endMs = Date.parse(claim.bidEndDate);
  if (!Number.isFinite(endMs)) return false;
  return endMs <= nowMs;
}

export function isDigitalBiddingClosed(
  claim?: Pick<
    ExtendedClaimRecord,
    'bidReturnMethod' | 'bidEndDate' | 'bidCommittee'
  > | null,
  nowMs: number = Date.now()
): boolean {
  if (!claim) return false;
  if ((claim.bidReturnMethod || 'Digital Form') !== 'Digital Form') {
    return false;
  }
  if (isBidEndDateReached(claim, nowMs)) {
    return true;
  }
  // Once Claim Manager approves the Bid Committee and selects the Bid Recorder,
  // Digital Form acts like deadline day: no editing or accepting new bid submissions.
  return Boolean(
    claim.bidCommittee?.status === 'Approved' &&
      claim.bidCommittee.recorderUserId
  );
}

export interface DigitalBidSubmissionStats {
  totalInvited: number;
  submittedCount: number;
  percent: number;
  isBelow75Percent: boolean;
}

export function getDigitalBidSubmissionStats(
  claim?: Pick<ExtendedClaimRecord, 'invitedGarageIds' | 'bids'> | null
): DigitalBidSubmissionStats {
  if (!claim) {
    return {
      totalInvited: 0,
      submittedCount: 0,
      percent: 0,
      isBelow75Percent: false,
    };
  }
  const uniqueInvited = Array.from(
    new Set((claim.invitedGarageIds || []).filter(Boolean))
  );
  const totalInvited = uniqueInvited.length;
  if (totalInvited === 0) {
    return {
      totalInvited: 0,
      submittedCount: 0,
      percent: 0,
      isBelow75Percent: false,
    };
  }
  const submittedIds = new Set(
    (claim.bids || []).map((b) => b.garageId).filter(Boolean)
  );
  const submittedCount = uniqueInvited.filter((id) =>
    submittedIds.has(id)
  ).length;
  const percent = Math.round((submittedCount / totalInvited) * 1000) / 10;
  // Exact integer comparison for submittedCount / totalInvited < 0.75
  const isBelow75Percent = submittedCount * 4 < totalInvited * 3;
  return {
    totalInvited,
    submittedCount,
    percent,
    isBelow75Percent,
  };
}

export function doesSurveyorDigitalBidRequireHeadApproval(
  claim?: Pick<
    ExtendedClaimRecord,
    'form' | 'assessmentPartyType' | 'assessmentRequests'
  > | null
): boolean {
  if (!claim) return false;
  if (claim.form?.drivableStatus !== 'non_drivable') return false;
  const party =
    claim.assessmentPartyType ||
    claim.assessmentRequests?.[0]?.partyType ||
    'Insured';
  return party === 'Insured';
}

export function areDigitalBidsUnlockedForViewing(
  claim?: Pick<
    ExtendedClaimRecord,
    | 'bidReturnMethod'
    | 'bidEndDate'
    | 'bidOpeningRequested'
    | 'bidOpeningApproved'
    | 'bidCommittee'
  > | null,
  nowMs: number = Date.now()
): boolean {
  if (!claim) return false;
  if ((claim.bidReturnMethod || 'Digital Form') !== 'Digital Form') {
    return true;
  }
  if (!claim.bidEndDate) {
    return true;
  }
  const endArrived = isBidEndDateReached(claim, nowMs);
  if (!endArrived && !claim.bidOpeningRequested) {
    return false;
  }
  if (claim.bidOpeningApproved) {
    return true;
  }
  const committee = claim.bidCommittee;
  if (
    committee?.status === 'Approved' &&
    Array.isArray(committee.members) &&
    committee.members.length > 0 &&
    committee.members.every((m) => m.openingApprovalStatus === 'Approved')
  ) {
    return true;
  }
  return false;
}

export function formatBidEndDateDisplay(bidEndDate?: string): string {
  if (!bidEndDate) return '—';
  const parsed = new Date(bidEndDate);
  if (Number.isNaN(parsed.getTime())) return bidEndDate;
  return parsed.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function canViewInvitedBiddersBeforeOpening(
  user?: {
    portalType?: string;
    roles?: StaffRole[];
  } | null,
  claim?: Pick<ExtendedClaimRecord, 'form'> | null
): boolean {
  if (!user || user.portalType !== 'staff') return false;
  const roles = user.roles || [];
  if (roles.includes('Claim Adjuster') || roles.includes('Claim Manager')) {
    return true;
  }
  if (
    roles.includes('Non-Technical Manager') &&
    claim?.form?.drivableStatus === 'non_drivable'
  ) {
    return true;
  }
  return false;
}

export function isBidOpenedOrUnlocked(
  claim?: Pick<
    ExtendedClaimRecord,
    | 'assessmentType'
    | 'preliminaryReport'
    | 'bidInvitationStatus'
    | 'bidReturnMethod'
    | 'bidEndDate'
    | 'bidOpeningApproved'
    | 'bidCommittee'
  > | null,
  nowMs: number = Date.now()
): boolean {
  if (!claim) return false;
  const isJoint =
    (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';
  if (isJoint) return true;
  if (claim.bidInvitationStatus === 'Awarded') return true;
  if (claim.bidInvitationStatus === 'Pending Approval') return false;
  if (claim.bidInvitationStatus === 'None') return false;
  if ((claim.bidReturnMethod || 'Digital Form') === 'Sealed Box') {
    return Boolean(claim.bidOpeningApproved);
  }
  if (!claim.bidEndDate) {
    return Boolean(claim.bidOpeningApproved);
  }
  return areDigitalBidsUnlockedForViewing(claim, nowMs);
}

export function isInvitedBiddersListHiddenBeforeOpening(
  user?: {
    portalType?: string;
    roles?: StaffRole[];
  } | null,
  claim?: Pick<
    ExtendedClaimRecord,
    | 'form'
    | 'assessmentType'
    | 'preliminaryReport'
    | 'bidInvitationStatus'
    | 'bidReturnMethod'
    | 'bidEndDate'
    | 'bidOpeningApproved'
    | 'bidCommittee'
    | 'invitedBiddersHiddenBeforeOpening'
  > | null,
  nowMs: number = Date.now()
): boolean {
  if (!claim) return false;
  if (claim.invitedBiddersHiddenBeforeOpening) return true;
  const isJoint =
    (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';
  if (isJoint) return false;
  if (
    claim.bidInvitationStatus !== 'Pending Approval' &&
    claim.bidInvitationStatus !== 'Open for Bids'
  ) {
    return false;
  }
  if (canViewInvitedBiddersBeforeOpening(user, claim)) {
    return false;
  }
  return !isBidOpenedOrUnlocked(claim, nowMs);
}

