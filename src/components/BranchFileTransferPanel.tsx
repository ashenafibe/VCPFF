import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  FolderInput,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  BranchDocumentTransferFile,
  BranchDocumentTransferRecord,
  BranchDocumentTransferStatus,
  ClaimBranchTransferEntry,
  ExtendedClaimRecord,
  PendingClaimBranchTransferRecord,
  PoliceReportAccountableParty,
  PoliceReportThirdPartyDamageDetails,
  PortalUserPublic,
} from '../types/portal';
import {
  PoliceThirdPartyDamageFields,
  PoliceThirdPartyDamageSummary,
  createEmptyThirdPartyDamageDetails,
} from './PoliceThirdPartyDamageFields';
import {
  getStaffBranchScopeIds,
  isHeadOfficeBranch,
} from '../utils/branchHelpers';
import { formatTimestampWithEc } from '../utils/ethiopianCalendar';
import {
  hasEffectiveRole,
  isAuditorRole,
  isCrossBranchCenterStaff,
  isRecoveryDirectorRole,
} from '../utils/roleHelpers';

const ACCOUNTABLE_PARTY_OPTIONS: PoliceReportAccountableParty[] = [
  'Insured',
  'Third Party',
];

interface BranchFileTransferPanelProps {
  token: string;
  user: PortalUserPublic;
  branches: BranchInfo[];
  claims: ExtendedClaimRecord[];
  transfers: BranchDocumentTransferRecord[];
  claimTransfers?: ClaimBranchTransferEntry[];
  pendingClaimTransfers?: PendingClaimBranchTransferRecord[];
  onRefresh: () => Promise<void>;
}

const MAX_TRANSFER_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:(application\/pdf|image\/(?:png|jpeg|webp));base64$/i.exec(
    header
  );
  if (!mimeMatch || !base64) return null;
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeMatch[1].toLowerCase() });
  } catch {
    return null;
  }
}

export function BranchFileTransferPanel({
  token,
  user,
  branches,
  claims,
  transfers,
  claimTransfers = [],
  pendingClaimTransfers = [],
  onRefresh,
}: BranchFileTransferPanelProps) {
  const isAdmin =
    user.roles.includes('Super Admin') || user.roles.includes('System Admin');
  const isUserInHeadOffice = isHeadOfficeBranch(user.branchId, branches);
  const hasAllBranchScope =
    Boolean(user.crossBranchAccess) ||
    isAdmin ||
    isRecoveryDirectorRole(user.roles) ||
    isCrossBranchCenterStaff(user, branches) ||
    ((user.roles.includes('Surveyor Head') ||
      user.roles.includes('Surveyor Supervisor')) &&
      isUserInHeadOffice) ||
    (isAuditorRole(user.roles) && isUserInHeadOffice);

  const scopedBranchIds = useMemo<Set<string> | null>(() => {
    if (hasAllBranchScope) return null;
    if (!user.branchId) return new Set<string>();
    return new Set(getStaffBranchScopeIds(user.branchId, user.userGroup, branches));
  }, [hasAllBranchScope, user.branchId, user.userGroup, branches]);

  const allowedFromBranches = useMemo(() => {
    if (scopedBranchIds === null) return branches;
    return branches.filter((b) => scopedBranchIds.has(b.id));
  }, [branches, scopedBranchIds]);

  const [fromBranchId, setFromBranchId] = useState<string>(
    () => user.branchId || allowedFromBranches[0]?.id || branches[0]?.id || ''
  );
  const [targetBranchId, setTargetBranchId] = useState<string>('');
  const [targetRole, setTargetRole] = useState<string>('Claim Adjuster');
  const [selectedClaimRef, setSelectedClaimRef] = useState<string>('');
  const [claimRef, setClaimRef] = useState('');
  const [claimNumber, setClaimNumber] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [insuredName, setInsuredName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [notes, setNotes] = useState('');
  const [policeReportFile, setPoliceReportFile] =
    useState<BranchDocumentTransferFile | null>(null);
  const [policeAccountableParty, setPoliceAccountableParty] = useState<
    PoliceReportAccountableParty | ''
  >('');
  const [policeThirdPartyDamage, setPoliceThirdPartyDamage] =
    useState<PoliceReportThirdPartyDamageDetails>(
      createEmptyThirdPartyDamageDetails
    );
  const [drivingLicenseFile, setDrivingLicenseFile] =
    useState<BranchDocumentTransferFile | null>(null);

  const policeInputRef = useRef<HTMLInputElement | null>(null);
  const licenseInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const [viewTab, setViewTab] = useState<'incoming' | 'sent' | 'all'>('incoming');
  const [statusFilter, setStatusFilter] = useState<
    'All' | BranchDocumentTransferStatus
  >('All');
  const [searchTerm, setSearchTerm] = useState('');

  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [acceptClaimRefs, setAcceptClaimRefs] = useState<Record<string, string>>({});
  const [acceptAccountableParties, setAcceptAccountableParties] = useState<
    Record<string, PoliceReportAccountableParty | ''>
  >({});
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [claimTransferNotes, setClaimTransferNotes] = useState<Record<string, string>>({});
  const [claimTransferDecliningId, setClaimTransferDecliningId] = useState<string | null>(null);
  const [claimTransferDecidingId, setClaimTransferDecidingId] = useState<string | null>(null);
  const [claimTransferError, setClaimTransferError] = useState('');
  const [claimTransferSuccess, setClaimTransferSuccess] = useState('');

  const [previewTarget, setPreviewTarget] = useState<{
    title: string;
    file: BranchDocumentTransferFile;
    transferNumber: string;
  } | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!fromBranchId && allowedFromBranches.length > 0) {
      setFromBranchId(user.branchId || allowedFromBranches[0].id);
    }
  }, [fromBranchId, allowedFromBranches, user.branchId]);

  useEffect(() => {
    if (!previewTarget) {
      setPreviewBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    const blob = dataUrlToBlob(previewTarget.file.dataUrl);
    if (!blob) {
      setPreviewBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setPreviewBlobUrl(url);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      URL.revokeObjectURL(url);
    };
  }, [previewTarget]);

  const targetBranchOptions = branches;
  const isReadOnlyAuditor = isAuditorRole(user.roles);

  const attachedFileCount =
    (policeReportFile ? 1 : 0) + (drivingLicenseFile ? 1 : 0);

  const handleSelectClaim = (ref: string) => {
    setSelectedClaimRef(ref);
    if (!ref) return;
    const found = claims.find((c) => c.referenceNumber === ref);
    if (!found) return;
    setClaimRef(found.referenceNumber);
    setClaimNumber(found.claimNumber || '');
    setPlateNumber(found.form.plateNumber || '');
    setInsuredName(found.form.insuredName || '');
    setDriverName(found.form.driverName || '');
  };

  const handleReadFile = (
    file: File | undefined,
    kind: 'police' | 'license'
  ) => {
    setFormError('');
    setFormSuccess('');
    if (!file) return;
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setFormError(
        `${
          kind === 'police' ? 'Police Report' : 'Driving License'
        } must be a PDF, PNG, JPG, or WEBP file.`
      );
      if (kind === 'police' && policeInputRef.current) {
        policeInputRef.current.value = '';
      }
      if (kind === 'license' && licenseInputRef.current) {
        licenseInputRef.current.value = '';
      }
      return;
    }
    if (file.size <= 0 || file.size > MAX_TRANSFER_FILE_BYTES) {
      setFormError(
        `${
          kind === 'police' ? 'Police Report' : 'Driving License'
        } file must be 5 MB or smaller.`
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const item: BranchDocumentTransferFile = {
        name: file.name,
        size: file.size,
        mimeType: file.type,
        dataUrl: reader.result,
      };
      if (kind === 'police') {
        setPoliceReportFile(item);
      } else {
        setDrivingLicenseFile(item);
      }
    };
    reader.onerror = () => {
      setFormError('Unable to read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSendTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (isReadOnlyAuditor) {
      setFormError('Auditor accounts have read-only access.');
      return;
    }
    if (!fromBranchId) {
      setFormError('Select the sending branch.');
      return;
    }
    if (!targetBranchId) {
      setFormError('Select the target branch to receive these files.');
      return;
    }
    const hasClaimLink = Boolean(
      claimRef.trim() || claimNumber.trim() || plateNumber.trim()
    );
    if (targetBranchId === fromBranchId && !targetRole.trim() && !hasClaimLink) {
      setFormError(
        'Select a different target branch, or choose a Target Role / Claim link for same-branch handoff.'
      );
      return;
    }
    if (!policeReportFile && !drivingLicenseFile) {
      setFormError(
        'Attach at least one file (Police Report or Driving License — both are not mandatory) before sending.'
      );
      return;
    }
    if (policeReportFile && !policeAccountableParty) {
      setFormError(
        'Select who is accountable on the attached Traffic Police Report (Insured or Third Party).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/portal/branch-transfers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fromBranchId,
          targetBranchId,
          targetRole: targetRole.trim() || undefined,
          claimRef: claimRef.trim() || undefined,
          claimNumber: claimNumber.trim() || undefined,
          plateNumber: plateNumber.trim() || undefined,
          insuredName: insuredName.trim() || undefined,
          driverName: driverName.trim() || undefined,
          notes: notes.trim() || undefined,
          policeReportFile: policeReportFile || undefined,
          policeReportAccountableParty: policeReportFile
            ? policeAccountableParty
            : undefined,
          policeReportThirdPartyDamageDetails:
            policeReportFile && policeAccountableParty === 'Insured'
              ? policeThirdPartyDamage
              : undefined,
          drivingLicenseFile: drivingLicenseFile || undefined,
        }),
      });
      const data = (await res.json()) as {
        transfer?: BranchDocumentTransferRecord;
        error?: string;
      };
      if (!res.ok || !data.transfer) {
        setFormError(data.error || 'Unable to send files to target branch.');
        return;
      }

      const sentLabel =
        data.transfer.policeReportFile && data.transfer.drivingLicenseFile
          ? 'Files sent'
          : 'File sent';
      setFormSuccess(
        `${sentLabel} (${data.transfer.transferNumber}) from ${data.transfer.fromBranchName} to ${data.transfer.targetBranchName}${data.transfer.targetRole ? ` (${data.transfer.targetRole})` : ''}. Awaiting acceptance.`
      );
      setTargetBranchId('');
      setTargetRole('Claim Adjuster');
      setSelectedClaimRef('');
      setClaimRef('');
      setClaimNumber('');
      setPlateNumber('');
      setInsuredName('');
      setDriverName('');
      setNotes('');
      setPoliceReportFile(null);
      setPoliceAccountableParty('');
      setPoliceThirdPartyDamage(createEmptyThirdPartyDamageDetails());
      setDrivingLicenseFile(null);
      if (policeInputRef.current) policeInputRef.current.value = '';
      if (licenseInputRef.current) licenseInputRef.current.value = '';
      setViewTab('sent');
      await onRefresh();
    } catch {
      setFormError('Network error sending files to target branch.');
    } finally {
      setSubmitting(false);
    }
  };

  const canAcceptTransfer = (t: BranchDocumentTransferRecord): boolean => {
    if (isReadOnlyAuditor) return false;
    if (t.status !== 'Pending Acceptance') return false;
    if (scopedBranchIds === null) return true;
    return scopedBranchIds.has(t.targetBranchId);
  };

  const isIncomingToUserBranch = (t: BranchDocumentTransferRecord): boolean => {
    if (scopedBranchIds === null) return true;
    return scopedBranchIds.has(t.targetBranchId);
  };

  const isSentFromUserBranch = (t: BranchDocumentTransferRecord): boolean => {
    if (scopedBranchIds === null) return t.sentByUserId === user.id;
    return scopedBranchIds.has(t.fromBranchId) || t.sentByUserId === user.id;
  };

  const incomingTransfers = useMemo(
    () => transfers.filter((t) => isIncomingToUserBranch(t)),
    [transfers, scopedBranchIds]
  );

  const sentTransfers = useMemo(
    () => transfers.filter((t) => isSentFromUserBranch(t)),
    [transfers, scopedBranchIds, user.id]
  );

  const pendingIncomingCount = useMemo(
    () =>
      incomingTransfers.filter((t) => t.status === 'Pending Acceptance').length,
    [incomingTransfers]
  );

  const visibleTransfers = useMemo(() => {
    const base =
      viewTab === 'incoming'
        ? incomingTransfers
        : viewTab === 'sent'
        ? sentTransfers
        : transfers;
    const q = searchTerm.trim().toLowerCase();
    return base.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        t.transferNumber,
        t.fromBranchName,
        t.fromBranchCode,
        t.targetBranchName,
        t.targetBranchCode,
        t.claimRef || '',
        t.claimNumber || '',
        t.plateNumber || '',
        t.insuredName || '',
        t.driverName || '',
        t.sentByName,
        t.policeReportFile?.name || '',
        t.policeReportAccountableParty || '',
        t.drivingLicenseFile?.name || '',
        t.notes || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [viewTab, incomingTransfers, sentTransfers, transfers, statusFilter, searchTerm]);

  const handleDecision = async (
    transfer: BranchDocumentTransferRecord,
    decision: 'accept' | 'reject'
  ) => {
    setActionError('');
    setActionSuccess('');
    const note = (decisionNotes[transfer.id] || '').trim();
    const chosenClaimRef = (acceptClaimRefs[transfer.id] || '').trim();
    const chosenAccountableParty =
      acceptAccountableParties[transfer.id] ??
      transfer.policeReportAccountableParty ??
      '';
    if (decision === 'reject' && !note) {
      setActionError(
        'Enter a return/decline reason before rejecting the transferred files.'
      );
      return;
    }
    if (
      decision === 'accept' &&
      transfer.policeReportFile &&
      !chosenAccountableParty
    ) {
      setActionError(
        'Select who is accountable on the Traffic Police Report (Insured or Third Party) before accepting.'
      );
      return;
    }
    setDecidingId(transfer.id);
    try {
      const res = await fetch(
        `/api/portal/branch-transfers/${encodeURIComponent(transfer.id)}/decision`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            decision,
            note,
            ...(decision === 'accept' && chosenClaimRef
              ? { claimRef: chosenClaimRef }
              : {}),
            ...(decision === 'accept' &&
            transfer.policeReportFile &&
            chosenAccountableParty
              ? { policeReportAccountableParty: chosenAccountableParty }
              : {}),
          }),
        }
      );
      const data = (await res.json()) as {
        transfer?: BranchDocumentTransferRecord;
        attachedClaimRef?: string;
        error?: string;
      };
      if (!res.ok || !data.transfer) {
        setActionError(data.error || 'Unable to record transfer decision.');
        return;
      }
      const attachedLabel = data.transfer.attachedClaimNumber || data.transfer.attachedClaimRef;
      const docLabels: string[] = [];
      if (data.transfer.policeReportFile) docLabels.push('Police Report');
      if (data.transfer.drivingLicenseFile) docLabels.push('Driving License');
      const docSummary =
        docLabels.length > 0 ? docLabels.join(' & ') : 'Document';
      setActionSuccess(
        decision === 'accept'
          ? attachedLabel
            ? `Transfer ${transfer.transferNumber} accepted by ${transfer.targetBranchName} and ${docSummary} attached to Claim ${attachedLabel}.`
            : `Transfer ${transfer.transferNumber} accepted by ${transfer.targetBranchName}.`
          : `Transfer ${transfer.transferNumber} declined and returned to ${transfer.fromBranchName}.`
      );
      setDecliningId(null);
      setDecisionNotes((prev) => {
        const next = { ...prev };
        delete next[transfer.id];
        return next;
      });
      setAcceptAccountableParties((prev) => {
        if (!(transfer.id in prev)) return prev;
        const next = { ...prev };
        delete next[transfer.id];
        return next;
      });
      setAcceptClaimRefs((prev) => {
        const next = { ...prev };
        delete next[transfer.id];
        return next;
      });
      await onRefresh();
    } catch {
      setActionError('Network error recording branch transfer decision.');
    } finally {
      setDecidingId(null);
    }
  };

  const handleDownloadFile = (file: BranchDocumentTransferFile) => {
    const blob = dataUrlToBlob(file.dataUrl);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name || 'document';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const isClaimManagerApprover =
    !isReadOnlyAuditor && hasEffectiveRole(user.roles, 'Claim Manager');

  const handleClaimFileTransferDecision = async (
    pending: PendingClaimBranchTransferRecord,
    decision: 'approve' | 'reject'
  ) => {
    setClaimTransferError('');
    setClaimTransferSuccess('');
    const note = (claimTransferNotes[pending.id] || '').trim();
    if (decision === 'reject' && !note) {
      setClaimTransferError(
        'Enter a decline reason before rejecting this Claim File Transfer.'
      );
      return;
    }
    setClaimTransferDecidingId(pending.id);
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(
          pending.claimRef
        )}/transfer-branch/decision`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ decision, note }),
        }
      );
      const data = (await res.json()) as {
        error?: string;
        claim?: ExtendedClaimRecord;
      };
      if (!res.ok) {
        setClaimTransferError(
          data.error || 'Unable to process Claim File Transfer decision.'
        );
        return;
      }
      setClaimTransferSuccess(
        decision === 'approve'
          ? `Claim File Transfer approved: ${
              pending.claimNumber || pending.claimRef
            } moved from ${pending.fromBranchName} to ${pending.toBranchName}.`
          : `Claim File Transfer declined for ${
              pending.claimNumber || pending.claimRef
            } and returned to ${pending.requestedByName}.`
      );
      setClaimTransferDecliningId(null);
      setClaimTransferNotes((prev) => {
        const next = { ...prev };
        delete next[pending.id];
        return next;
      });
      await onRefresh();
    } catch {
      setClaimTransferError(
        'Network error while processing Claim File Transfer decision.'
      );
    } finally {
      setClaimTransferDecidingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Pending Target Acceptance
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-800">
            {pendingIncomingCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Accepted Transfers
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-800">
            {transfers.filter((t) => t.status === 'Accepted').length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Pending Claim File Approvals
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {
              pendingClaimTransfers.filter((p) => p.status === 'Pending Approval')
                .length
            }
          </p>
        </div>
      </div>

      {/* Claim File Transfers (Claim Adjuster -> Claim Manager Approval) */}
      {(pendingClaimTransfers.length > 0 || claimTransfers.length > 0) && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Claim File Transfers (Claim Adjuster Request → Claim Manager Approval)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Eligible from Verified status across Towing Requested, Towing Assigned, Handover Finished, Police Report &amp; Driving Licence, Assessment Requested, and Preliminary Submitted (Amharic Report).
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
              {pendingClaimTransfers.filter((p) => p.status === 'Pending Approval').length}{' '}
              pending · {claimTransfers.length} approved
            </span>
          </div>

          {claimTransferError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
            >
              {claimTransferError}
            </div>
          )}
          {claimTransferSuccess && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
            >
              {claimTransferSuccess}
            </div>
          )}

          {pendingClaimTransfers.length > 0 && (
            <div className="space-y-3">
              {pendingClaimTransfers.map((p) => {
                const isBusy = claimTransferDecidingId === p.id;
                const isDeclining = claimTransferDecliningId === p.id;
                const isSameRequester = p.requestedByUserId === user.id;
                const canApproveThis =
                  p.status === 'Pending Approval' &&
                  isClaimManagerApprover &&
                  !isSameRequester &&
                  (scopedBranchIds === null ||
                    scopedBranchIds.has(p.fromBranchId) ||
                    scopedBranchIds.has(p.toBranchId));
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      p.status === 'Pending Approval'
                        ? 'border-amber-200 bg-amber-50/50'
                        : 'border-rose-200 bg-rose-50/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {p.claimNumber || p.claimRef}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              p.status === 'Pending Approval'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-rose-100 text-rose-900'
                            }`}
                          >
                            {p.status}
                          </span>
                          <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                            Stage: {p.currentStageLabel}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900">
                          <span>
                            {p.fromBranchName} ({p.fromBranchCode})
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#0d1b2a]" />
                          <span className="text-emerald-900">
                            {p.toBranchName} ({p.toBranchCode})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {p.insuredName ? `${p.insuredName} · ` : ''}
                          {p.plateNumber ? `Plate ${p.plateNumber} · ` : ''}
                          Requested by{' '}
                          <span className="font-medium text-slate-900">
                            {p.requestedByName}
                          </span>{' '}
                          ({p.requestedByRole}) ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatTimestampWithEc(p.requestedAt)}
                          </span>
                        </p>
                        {p.reason && (
                          <p className="text-xs text-slate-700">
                            Reason: &ldquo;{p.reason}&rdquo;
                          </p>
                        )}
                        {p.status === 'Rejected' && p.rejectionReason && (
                          <p className="text-xs font-medium text-rose-800">
                            Declined by {p.rejectedByName || 'Claim Manager'}:{' '}
                            {p.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>

                    {p.stages && p.stages.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {p.stages.map((st) => (
                          <span
                            key={st.key}
                            title={st.detail || st.label}
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${
                              st.completed
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-slate-200 bg-white text-slate-500'
                            }`}
                          >
                            {st.completed ? '✓' : '○'} {st.label}
                          </span>
                        ))}
                      </div>
                    )}

                    {p.status === 'Pending Approval' &&
                      (canApproveThis ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center pt-1">
                          <input
                            type="text"
                            maxLength={400}
                            value={claimTransferNotes[p.id] || ''}
                            onChange={(e) =>
                              setClaimTransferNotes((prev) => ({
                                ...prev,
                                [p.id]: e.target.value,
                              }))
                            }
                            placeholder={
                              isDeclining
                                ? 'Required: reason for declining transfer...'
                                : 'Optional Claim Manager approval note (or decline reason)...'
                            }
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleClaimFileTransferDecision(p, 'approve')
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {isBusy ? 'Processing...' : 'Approve Transfer'}
                            </button>
                            {!isDeclining ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setClaimTransferDecliningId(p.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Decline
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleClaimFileTransferDecision(p, 'reject')
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Confirm Decline
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] font-medium text-amber-900">
                          {isSameRequester
                            ? 'Requested by you — another Claim Manager must approve (Separation of Duties).'
                            : 'Awaiting Claim Manager approval.'}
                        </p>
                      ))}
                  </div>
                );
              })}
            </div>
          )}

          {claimTransfers.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-slate-700">
                Approved Claim File Transfers ({claimTransfers.length})
              </p>
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/50">
                {claimTransfers.slice(0, 10).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {entry.claimNumber || entry.claimRef}
                        </span>
                        <span className="font-medium text-slate-800">
                          {entry.fromBranchName} → {entry.toBranchName}
                        </span>
                        {entry.transferStageLabel && (
                          <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                            {entry.transferStageLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {entry.requestedByName
                          ? `Requested by ${entry.requestedByName} · Approved by ${
                              entry.approvedByName || entry.transferredByName
                            }`
                          : `Transferred by ${entry.transferredByName}`}
                        {entry.reason ? ` · "${entry.reason}"` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {formatTimestampWithEc(entry.transferredAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Send Files Form (Hidden for Read-Only Auditor) */}
      {!isReadOnlyAuditor && (
      <form
        onSubmit={handleSendTransfer}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Send className="h-4 w-4 text-[#0d1b2a]" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Send Police Report and/or Driving License to Target Branch or Role
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Dispatch a Traffic Police Report, a Driving License, or both to another branch or role (including same-branch role handoff to Claim Adjuster or Underwriting Manager). When linked to a claim, accepting the transfer attaches the documents and marks them accepted toward Damage Assessment Request activation.
            </p>
          </div>
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
            PDF, PNG, JPG, or WEBP · Max 5 MB per file
          </span>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            {formError}
          </div>
        )}
        {formSuccess && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {formSuccess}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="transfer-from-branch"
              className="block text-xs font-medium text-slate-700"
            >
              From Branch (Sending Branch) *
            </label>
            <select
              id="transfer-from-branch"
              required
              value={fromBranchId}
              disabled={allowedFromBranches.length <= 1 && Boolean(fromBranchId)}
              onChange={(e) => setFromBranchId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none disabled:bg-slate-100 disabled:text-slate-700"
            >
              {allowedFromBranches.length === 0 && (
                <option value="">No branch assigned</option>
              )}
              {allowedFromBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="transfer-target-branch"
              className="block text-xs font-medium text-slate-700"
            >
              Target Branch (Receiving Branch) *
            </label>
            <select
              id="transfer-target-branch"
              required
              value={targetBranchId}
              onChange={(e) => setTargetBranchId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
            >
              <option value="">Select target branch...</option>
              {targetBranchOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                  {b.id === fromBranchId ? ' — Same Branch' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="transfer-target-role"
              className="block text-xs font-medium text-slate-700"
            >
              Target Role (Optional)
            </label>
            <select
              id="transfer-target-role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
            >
              <option value="">Any Authorized Role in Branch</option>
              <option value="Claim Adjuster">Claim Adjuster</option>
              <option value="Claim Manager">Claim Manager</option>
              <option value="Underwriter">Underwriter</option>
              <option value="Underwriting Manager">Underwriting Manager</option>
              <option value="Secretary">Secretary</option>
              <option value="Director">Director</option>
              <option value="Vice Director">Vice Director</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="transfer-link-claim"
              className="block text-xs font-medium text-slate-700"
            >
              Link to Existing Claim (Optional)
            </label>
            <select
              id="transfer-link-claim"
              value={selectedClaimRef}
              onChange={(e) => handleSelectClaim(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
            >
              <option value="">— Enter manually or pick claim —</option>
              {claims.map((c) => (
                <option key={c.referenceNumber} value={c.referenceNumber}>
                  {c.claimNumber || c.referenceNumber} · {c.form.plateNumber} ·{' '}
                  {c.form.insuredName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="transfer-claim-no"
              className="block text-xs font-medium text-slate-700"
            >
              Claim No.
            </label>
            <input
              id="transfer-claim-no"
              type="text"
              maxLength={80}
              value={claimNumber}
              onChange={(e) => setClaimNumber(e.target.value)}
              placeholder="e.g. CLM-2026-00482"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="transfer-claim-ref"
              className="block text-xs font-medium text-slate-700"
            >
              Reference No.
            </label>
            <input
              id="transfer-claim-ref"
              type="text"
              maxLength={80}
              value={claimRef}
              onChange={(e) => setClaimRef(e.target.value)}
              placeholder="e.g. EIC-MC-2026-10482"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="transfer-plate-no"
              className="block text-xs font-medium text-slate-700"
            >
              Vehicle Plate No.
            </label>
            <input
              id="transfer-plate-no"
              type="text"
              maxLength={40}
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
              placeholder="e.g. AA-3-A48291"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="transfer-insured-name"
              className="block text-xs font-medium text-slate-700"
            >
              Insured Name
            </label>
            <input
              id="transfer-insured-name"
              type="text"
              maxLength={140}
              value={insuredName}
              onChange={(e) => setInsuredName(e.target.value)}
              placeholder="Policyholder name"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="transfer-driver-name"
              className="block text-xs font-medium text-slate-700"
            >
              Driver Name
            </label>
            <input
              id="transfer-driver-name"
              type="text"
              maxLength={140}
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Driver on license"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>
        </div>

        {/* File Upload Pair: Police Report and/or Driving License (At Least One Required) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-800">
              Branch Files *{' '}
              <span className="font-normal text-slate-500">
                (Attach at least 1 file — either Police Report or Driving License; both are not mandatory)
              </span>
            </p>
            <span
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                attachedFileCount > 0
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {attachedFileCount === 0
                ? '0 of 2 attached · Attach at least 1'
                : `${attachedFileCount} of 2 attached · Ready to send`}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Police Report Upload */}
            <div
              className={`rounded-xl border p-4 transition-colors ${
                policeReportFile
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      1. Traffic Police Report File
                    </p>
                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                      Optional individually
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Official scanned police accident report (PDF, PNG, JPG, WEBP)
                  </p>
                </div>
                {policeReportFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setPoliceReportFile(null);
                      setPoliceAccountableParty('');
                      if (policeInputRef.current) policeInputRef.current.value = '';
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3 text-[#0d1b2a]" />
                    Remove
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0">
                  <Upload className="h-3.5 w-3.5 text-[#0d1b2a]" />
                  {policeReportFile ? 'Replace Police Report' : 'Attach Police Report'}
                  <input
                    ref={policeInputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => handleReadFile(e.target.files?.[0], 'police')}
                    className="sr-only"
                  />
                </label>

                {policeReportFile ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#0d1b2a]" />
                    <span className="truncate text-xs font-medium text-slate-900">
                      {policeReportFile.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      ({formatBytes(policeReportFile.size)})
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">No file attached</span>
                )}
              </div>

              {policeReportFile && (
                <div className="mt-3 space-y-3 border-t border-emerald-200/70 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-700">
                      Accountable Party <span className="text-rose-600">*</span>:
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Accountable party"
                      className="inline-flex items-center gap-1.5"
                    >
                      {ACCOUNTABLE_PARTY_OPTIONS.map((opt) => {
                        const active = policeAccountableParty === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setPoliceAccountableParty(opt)}
                            className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'border-emerald-800 bg-emerald-50 text-emerald-900 font-semibold'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <PoliceThirdPartyDamageFields
                    visible={policeAccountableParty === 'Insured'}
                    value={policeThirdPartyDamage}
                    onChange={setPoliceThirdPartyDamage}
                    compact
                  />
                </div>
              )}
            </div>

            {/* Driving License Upload */}
            <div
              className={`rounded-xl border p-4 transition-colors ${
                drivingLicenseFile
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      2. Driving License File
                    </p>
                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                      Optional individually
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Scanned driver license copy (PDF, PNG, JPG, WEBP)
                  </p>
                </div>
                {drivingLicenseFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setDrivingLicenseFile(null);
                      if (licenseInputRef.current) {
                        licenseInputRef.current.value = '';
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3 text-[#0d1b2a]" />
                    Remove
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0">
                  <Upload className="h-3.5 w-3.5 text-[#0d1b2a]" />
                  {drivingLicenseFile
                    ? 'Replace Driving License'
                    : 'Attach Driving License'}
                  <input
                    ref={licenseInputRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => handleReadFile(e.target.files?.[0], 'license')}
                    className="sr-only"
                  />
                </label>

                {drivingLicenseFile ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#0d1b2a]" />
                    <span className="truncate text-xs font-medium text-slate-900">
                      {drivingLicenseFile.name}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      ({formatBytes(drivingLicenseFile.size)})
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">No file attached</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <label
              htmlFor="transfer-notes"
              className="block text-xs font-medium text-slate-700"
            >
              Transfer Notes / Instructions for Target Branch (Optional)
            </label>
            <input
              id="transfer-notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Original verified at Bole traffic desk; forwarded for claim handling."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            {submitting
              ? 'Sending...'
              : attachedFileCount === 1
              ? 'Send Selected File to Target Branch'
              : 'Send Files to Target Branch'}
          </button>
        </div>
      </form>
      )}

      {/* Incoming & Sent Transfers Queue */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2">
            <FolderInput className="h-4 w-4 text-[#0d1b2a]" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Branch File Transfers — View &amp; Accept
              </h3>
              <p className="text-xs text-slate-600">
                Target branch officers can preview attached Police Report and Driving License files and formally accept or return them.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewTab('incoming')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewTab === 'incoming'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Incoming ({incomingTransfers.length})
              {pendingIncomingCount > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950">
                  {pendingIncomingCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewTab('sent')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewTab === 'sent'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              Sent ({sentTransfers.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                viewTab === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              All ({transfers.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#0d1b2a]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search transfer no., branch, plate, claim, driver, or file name..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter transfers by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'All' | BranchDocumentTransferStatus
              )
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="Pending Acceptance">Pending Acceptance</option>
            <option value="Accepted">Accepted</option>
            <option value="Rejected">Declined / Returned</option>
          </select>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            {actionError}
          </div>
        )}
        {actionSuccess && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {actionSuccess}
          </div>
        )}

        {visibleTransfers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              No branch file transfers match your current view.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use the form above to send a Police Report and/or Driving License from your branch to any target branch.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleTransfers.map((t) => {
              const canAccept = canAcceptTransfer(t);
              const isBusy = decidingId === t.id;
              const showDeclineInput = decliningId === t.id;

              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/40 p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {t.transferNumber}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            t.status === 'Accepted'
                              ? 'bg-emerald-100 text-emerald-900'
                              : t.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {t.status === 'Accepted' ? (
                            <CheckCircle2 className="h-3 w-3 text-[#0d1b2a]" />
                          ) : t.status === 'Rejected' ? (
                            <XCircle className="h-3 w-3 text-[#0d1b2a]" />
                          ) : (
                            <Clock className="h-3 w-3 text-[#0d1b2a]" />
                          )}
                          {t.status}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                        <span>
                          {t.fromBranchName} ({t.fromBranchCode})
                        </span>
                        <ArrowRight className="h-4 w-4 text-[#0d1b2a]" />
                        <span className="text-emerald-900">
                          {t.targetBranchName} ({t.targetBranchCode})
                          {t.targetRole ? ` · ${t.targetRole}` : ''}
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-slate-600">
                        Sent by{' '}
                        <span className="font-medium text-slate-800">
                          {t.sentByName}
                        </span>{' '}
                        ({t.sentByRole}) ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatTimestampWithEc(t.sentAt)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs text-slate-700">
                      {(t.claimNumber || t.claimRef) && (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
                          <span className="text-slate-500">Claim: </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {t.claimNumber || t.claimRef}
                          </span>
                        </div>
                      )}
                      {t.plateNumber && (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
                          <span className="text-slate-500">Plate: </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {t.plateNumber}
                          </span>
                        </div>
                      )}
                      {t.insuredName && (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
                          <span className="text-slate-500">Insured: </span>
                          <span className="font-medium text-slate-900">
                            {t.insuredName}
                          </span>
                        </div>
                      )}
                      {t.driverName && (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
                          <span className="text-slate-500">Driver: </span>
                          <span className="font-medium text-slate-900">
                            {t.driverName}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {t.notes && (
                    <p className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">
                        Sender Note:{' '}
                      </span>
                      {t.notes}
                    </p>
                  )}

                  {/* Attached Files */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {t.policeReportFile && (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-[#0d1b2a]" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-semibold text-slate-900">
                                Traffic Police Report
                              </p>
                              {t.policeReportAccountableParty && (
                                <span
                                  className={
                                    t.policeReportAccountableParty === 'Insured'
                                      ? 'inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 whitespace-nowrap'
                                      : 'inline-flex items-center rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900 whitespace-nowrap'
                                  }
                                >
                                  Accountable: {t.policeReportAccountableParty}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-slate-600">
                              {t.policeReportFile.name} ·{' '}
                              <span className="font-mono">
                                {formatBytes(t.policeReportFile.size)}
                              </span>
                            </p>
                            <PoliceThirdPartyDamageSummary
                              details={t.policeReportThirdPartyDamageDetails}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewTarget({
                                title: 'Traffic Police Report',
                                file: t.policeReportFile!,
                                transferNumber: t.transferNumber,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#0d1b2a]" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadFile(t.policeReportFile!)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                            Download
                          </button>
                        </div>
                      </div>
                    )}

                    {t.drivingLicenseFile && (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-[#0d1b2a]" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900">
                              Driving License
                            </p>
                            <p className="truncate text-[11px] text-slate-600">
                              {t.drivingLicenseFile.name} ·{' '}
                              <span className="font-mono">
                                {formatBytes(t.drivingLicenseFile.size)}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewTarget({
                                title: 'Driving License',
                                file: t.drivingLicenseFile!,
                                transferNumber: t.transferNumber,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#0d1b2a]" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadFile(t.drivingLicenseFile!)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                            Download
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Target Branch Acceptance or Status Resolution */}
                  {t.status === 'Pending Acceptance' ? (
                    canAccept ? (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-950">
                          <span className="inline-flex items-center gap-2">
                            <ShieldCheck className="h-4 w-4 text-[#0d1b2a]" />
                            Target Branch Review ({t.targetBranchName}
                            {t.targetRole ? ` · ${t.targetRole}` : ''})
                          </span>
                          {t.policeReportFile && (
                            <span className="text-[11px] font-medium text-emerald-800">
                              Accepting auto-attaches Police Report to matched claim
                            </span>
                          )}
                        </div>
                        {t.policeReportFile && claims.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`accept-claim-link-${t.id}`}
                              className="text-[11px] font-medium text-slate-700"
                            >
                              Attach Police Report to Claim:
                            </label>
                            <select
                              id={`accept-claim-link-${t.id}`}
                              value={acceptClaimRefs[t.id] || ''}
                              onChange={(e) =>
                                setAcceptClaimRefs((prev) => ({
                                  ...prev,
                                  [t.id]: e.target.value,
                                }))
                              }
                              className="min-w-[240px] flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                            >
                              <option value="">
                                Auto-match by Claim No. / Reference / Plate (
                                {t.claimNumber || t.claimRef || t.plateNumber || 'None'})
                              </option>
                              {claims.map((c) => (
                                <option
                                  key={c.referenceNumber}
                                  value={c.referenceNumber}
                                >
                                  {c.claimNumber || c.referenceNumber} ·{' '}
                                  {c.form.plateNumber} · {c.form.insuredName}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {t.policeReportFile && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-medium text-slate-700">
                              Accountable Party{' '}
                              <span className="text-rose-600">*</span>:
                            </span>
                            <div
                              role="radiogroup"
                              aria-label="Accountable party"
                              className="inline-flex items-center gap-1.5"
                            >
                              {ACCOUNTABLE_PARTY_OPTIONS.map((opt) => {
                                const currentVal =
                                  acceptAccountableParties[t.id] ??
                                  t.policeReportAccountableParty ??
                                  '';
                                const active = currentVal === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    onClick={() =>
                                      setAcceptAccountableParties((prev) => ({
                                        ...prev,
                                        [t.id]: opt,
                                      }))
                                    }
                                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                      active
                                        ? 'border-emerald-800 bg-emerald-50 text-emerald-900 font-semibold'
                                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            maxLength={400}
                            value={decisionNotes[t.id] || ''}
                            onChange={(e) =>
                              setDecisionNotes((prev) => ({
                                ...prev,
                                [t.id]: e.target.value,
                              }))
                            }
                            placeholder={
                              showDeclineInput
                                ? 'Required: state reason for declining/returning files...'
                                : 'Optional acceptance note (or reason if declining)...'
                            }
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDecision(t, 'accept')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {isBusy
                                ? 'Processing...'
                                : t.policeReportFile
                                ? 'Accept & Attach Files'
                                : 'Accept Files'}
                            </button>
                            {!showDeclineInput ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setDecliningId(t.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                              >
                                <XCircle className="h-3.5 w-3.5 text-[#0d1b2a]" />
                                Decline
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDecision(t, 'reject')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Confirm Decline
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-amber-800">
                        Awaiting review and acceptance by target branch:{' '}
                        <span className="font-semibold">
                          {t.targetBranchName} ({t.targetBranchCode})
                          {t.targetRole ? ` · ${t.targetRole}` : ''}
                        </span>
                      </p>
                    )
                  ) : t.status === 'Accepted' ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
                      <span className="font-semibold">
                        Accepted by {t.acceptedByName}
                      </span>{' '}
                      ({t.acceptedByRole}) ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatTimestampWithEc(t.acceptedAt)}
                      </span>
                      {t.acceptanceNote ? ` — "${t.acceptanceNote}"` : ''}
                      {t.attachedClaimRef && (
                        <span className="ml-2 inline-block rounded bg-emerald-200/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-950">
                          Attached to Claim {t.attachedClaimNumber || t.attachedClaimRef}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs text-rose-950">
                      <span className="font-semibold">
                        Declined by {t.rejectedByName}
                      </span>{' '}
                      ({t.rejectedByRole}) ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatTimestampWithEc(t.rejectedAt)}
                      </span>
                      {t.rejectionReason ? ` — Reason: "${t.rejectionReason}"` : ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Safe File Viewer Modal */}
      {previewTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/60 p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`${previewTarget.title} Preview`}
            onClick={() => setPreviewTarget(null)}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {previewTarget.title} · {previewTarget.transferNumber}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {previewTarget.file.name} (
                    {formatBytes(previewTarget.file.size)})
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(previewTarget.file)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTarget(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <X className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    Close
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-slate-100 p-4">
                {!previewBlobUrl ? (
                  <div className="flex h-64 items-center justify-center text-xs text-slate-600">
                    Unable to render preview for this file. Use Download instead.
                  </div>
                ) : previewTarget.file.mimeType === 'application/pdf' ? (
                  <iframe
                    title={previewTarget.file.name}
                    src={previewBlobUrl}
                    className="h-[72vh] w-full rounded-lg border border-slate-300 bg-white"
                  />
                ) : (
                  <div className="flex justify-center">
                    <img
                      src={previewBlobUrl}
                      alt={previewTarget.file.name}
                      className="max-h-[72vh] w-auto rounded-lg border border-slate-300 bg-white object-contain shadow-sm"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
