import type { BranchInfo } from '../types/claim.ts';

/**
 * Checks whether the given branch ID corresponds to Head Office (not merely
 * any regional parent branch that has child sub-branches).
 */
export function isHeadOfficeBranch(
  branchId: string | undefined,
  branches: BranchInfo[],
  primaryBranchId?: string
): boolean {
  if (!branchId) return false;
  const branch = branches.find((b) => b.id === branchId);
  if (!branch) {
    return branchId === 'head-office' || Boolean(primaryBranchId && branchId === primaryBranchId);
  }
  return (
    branch.id === 'head-office' ||
    Boolean(primaryBranchId && branch.id === primaryBranchId) ||
    branch.code.toUpperCase().startsWith('HO-') ||
    branch.name.toLowerCase().includes('head office')
  );
}

/**
 * Checks whether the given branch ID corresponds to a Technic / Technical Center
 * (including combined Recovery Technic Center branches).
 */
export function isTechnicCenterBranch(
  branchId: string | undefined,
  branches: BranchInfo[]
): boolean {
  if (!branchId) return false;
  const branch = branches.find((b) => b.id === branchId);
  const code = (branch?.code || '').trim().toUpperCase();
  if (code === 'TC' || code.startsWith('TC-') || code.startsWith('RTC-')) {
    return true;
  }
  const candidates = branch
    ? [branch.id, branch.name, branch.amharicName]
    : [branchId];
  return candidates.some((raw) => {
    const text = (raw || '').trim();
    if (!text) return false;
    return (
      /tech(?:nic|nical)?[\s_-]*cent(?:er|re)/i.test(text) ||
      text.includes('ቴክኒክ ማዕከል') ||
      text.includes('ቴክኒክ ማእከል')
    );
  });
}

/**
 * Checks whether the given branch ID corresponds to a Recovery Center
 * (including combined Recovery Technic Center branches).
 */
export function isRecoveryCenterBranch(
  branchId: string | undefined,
  branches: BranchInfo[]
): boolean {
  if (!branchId) return false;
  const branch = branches.find((b) => b.id === branchId);
  const code = (branch?.code || '').trim().toUpperCase();
  if (code === 'RC' || code.startsWith('RC-') || code.startsWith('RTC-')) {
    return true;
  }
  const candidates = branch
    ? [branch.id, branch.name, branch.amharicName]
    : [branchId];
  return candidates.some((raw) => {
    const text = (raw || '').trim();
    if (!text) return false;
    const normalized = text.replace(/[_-]+/g, ' ');
    return (
      (/\brecovery\b/i.test(normalized) &&
        /\b(cent(?:er|re)|tech(?:nic|nical)?)\b/i.test(normalized)) ||
      text.includes('ሪከቨሪ ማዕከል') ||
      text.includes('ሪከቨሪ ማእከል')
    );
  });
}

/**
 * Returns the given root branch ID plus all direct and nested sub-branch IDs
 * (where `parentBranchId` chains back to `rootBranchId`), with cycle protection.
 */
export function getBranchAndSubBranchIds(
  rootBranchId: string | undefined,
  branches: BranchInfo[]
): string[] {
  if (!rootBranchId) return [];
  const visited = new Set<string>([rootBranchId]);
  const queue: string[] = [rootBranchId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const branch of branches) {
      if (branch.parentBranchId === currentId && !visited.has(branch.id)) {
        visited.add(branch.id);
        queue.push(branch.id);
      }
    }
  }

  return Array.from(visited);
}

/**
 * Returns the immediate parent branch object when the staff member belongs to the
 * Operational User Group and their assigned branch has a `parentBranchId`.
 */
export function getParentBranchForOperational(
  branchId: string | undefined,
  userGroup: string | undefined,
  branches: BranchInfo[]
): BranchInfo | undefined {
  if (!branchId || userGroup !== 'Operational') return undefined;
  const ownBranch = branches.find((b) => b.id === branchId);
  if (!ownBranch?.parentBranchId) return undefined;
  return branches.find((b) => b.id === ownBranch.parentBranchId);
}

/**
 * Computes all accessible branch IDs for a staff member:
 * - Their own assigned branch
 * - All direct and nested descendant sub-branches
 * - If assigned to the Operational User Group, their branch's immediate parent branch
 */
export function getStaffBranchScopeIds(
  branchId: string | undefined,
  userGroup: string | undefined,
  branches: BranchInfo[]
): string[] {
  if (!branchId) return [];
  const ids = new Set(getBranchAndSubBranchIds(branchId, branches));
  if (userGroup === 'Operational') {
    const ownBranch = branches.find((b) => b.id === branchId);
    if (ownBranch?.parentBranchId) {
      ids.add(ownBranch.parentBranchId);
    }
  }
  return Array.from(ids);
}

/**
 * Returns all direct and nested sub-branch objects under `rootBranchId`,
 * excluding `rootBranchId` itself.
 */
export function getDescendantSubBranches(
  rootBranchId: string | undefined,
  branches: BranchInfo[]
): BranchInfo[] {
  if (!rootBranchId) return [];
  const ids = new Set(getBranchAndSubBranchIds(rootBranchId, branches));
  ids.delete(rootBranchId);
  return branches.filter((b) => ids.has(b.id));
}

/**
 * Extracts a normalized `YYYY-MM-DD` notification date string from a claim's
 * `submittedAt` timestamp (e.g. `"2026-11-24 09:42 EAT"` -> `"2026-11-24"`).
 */
export function extractNotificationDate(submittedAt?: string): string {
  const raw = (submittedAt || '').trim();
  if (!raw) return '';
  const prefixMatch = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (prefixMatch) {
    return prefixMatch[1];
  }
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return '';
}
