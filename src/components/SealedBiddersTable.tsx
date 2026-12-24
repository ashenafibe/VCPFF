import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Car,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileText,
  Lock,
  MoreVertical,
  Paperclip,
  Plus,
  Receipt,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  BidEntryMode,
  ExtendedClaimRecord,
  GarageBidRecord,
  PortalUserPublic,
  SealedBidReceiptRecord,
  SiteBrandingSettings,
  StaffRole,
  SurveyListBidderQuoteItem,
  SurveyorOption,
  WorkflowAttachmentFile,
} from '../types/portal';
import {
  getEffectiveRosterBidderIds,
  getSelectableSurveyorBidders,
  isSurveyorBidderId,
  resolveBidderDisplay,
  sanitizeDecimalAmountInput,
  sanitizePositiveIntInput,
} from '../utils/bidderHelpers';
import { hasEffectiveRole } from '../utils/roleHelpers';
import {
  buildSurveyListBiddersData,
  SurveyListBiddersModal,
} from './SurveyListBiddersModal';

interface SealedBiddersTableProps {
  token: string;
  user: PortalUserPublic;
  claims: ExtendedClaimRecord[];
  garages: PortalUserPublic[];
  surveyors?: SurveyorOption[];
  branches: BranchInfo[];
  branding?: SiteBrandingSettings;
  canAcceptSealedBids: boolean;
  singleClaimMode?: boolean;
  onSelectClaim?: (referenceNumber: string) => void;
  onRefresh: () => Promise<void>;
}

interface SealedBidderRowItem {
  rowKey: string;
  claim: ExtendedClaimRecord;
  garageId: string;
  garageName: string;
  isSurveyor: boolean;
  bidderSubtitle?: string;
  garageLocation?: string;
  vehicleTypeServiced?: string;
  receipt?: SealedBidReceiptRecord;
  bid?: GarageBidRecord;
  requestDateRaw: string;
  receivedDateRaw?: string;
  statusKind: 'AWARDED' | 'BID_RECORDED' | 'RECEIVED' | 'PENDING';
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatDisplayDate(raw?: string): string {
  if (!raw) return 'N/A';
  const match = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = match[1];
    const monthIdx = Number(match[2]) - 1;
    const day = match[3];
    const monthName = MONTHS_SHORT[monthIdx];
    if (monthName) {
      return `${day}-${monthName}-${year}`;
    }
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const monthName = MONTHS_SHORT[parsed.getMonth()] || '';
    const year = parsed.getFullYear();
    return `${day}-${monthName}-${year}`;
  }
  return raw;
}

const MAX_RECEIPT_ATTACHMENTS = 6;
const MAX_RECEIPT_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_RECEIPT_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const ALLOWED_RECEIPT_ATTACHMENT_PREFIXES = [
  'data:application/pdf;base64,',
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
];

export function SealedBiddersTable({
  token,
  user,
  claims,
  garages,
  surveyors = [],
  branches,
  branding,
  canAcceptSealedBids,
  singleClaimMode = false,
  onSelectClaim,
  onRefresh,
}: SealedBiddersTableProps) {
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add Bidder Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addBidderType, setAddBidderType] = useState<'all' | 'surveyor' | 'garage'>(
    'all'
  );
  const [addTargetClaimRef, setAddTargetClaimRef] = useState('');
  const [addGarageSearch, setAddGarageSearch] = useState('');
  const [addSelectedGarageId, setAddSelectedGarageId] = useState('');

  // Accept Sealed Receipt Modal state
  const [receiptModalRow, setReceiptModalRow] = useState<SealedBidderRowItem | null>(
    null
  );
  const [receiptReceived, setReceiptReceived] = useState(true);
  const [receiptDate, setReceiptDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [receiptEnvRef, setReceiptEnvRef] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');
  const [receiptAttachments, setReceiptAttachments] = useState<
    WorkflowAttachmentFile[]
  >([]);
  const [receiptFileError, setReceiptFileError] = useState('');
  const [previewReceiptAttKey, setPreviewReceiptAttKey] = useState<
    string | null
  >(null);

  // Record Opened Bid Modal state
  const [bidModalRow, setBidModalRow] = useState<SealedBidderRowItem | null>(null);
  const [bidEntryMode, setBidEntryMode] = useState<BidEntryMode>('parts_and_labor');
  const [bidGrossAmount, setBidGrossAmount] = useState('');
  const [bidPartsCost, setBidPartsCost] = useState('');
  const [bidLaborCost, setBidLaborCost] = useState('');
  const [bidCompletionDays, setBidCompletionDays] = useState('10');
  const [bidEnvRef, setBidEnvRef] = useState('');
  const [bidNotes, setBidNotes] = useState('');
  const [bidItemPartQuotes, setBidItemPartQuotes] = useState<Record<string, string>>({});
  const [bidItemLaborQuotes, setBidItemLaborQuotes] = useState<Record<string, string>>({});

  // Survey List & Quotes Modal state
  const [sheetModalClaim, setSheetModalClaim] =
    useState<ExtendedClaimRecord | null>(null);

  const hasRole = (...roles: StaffRole[]) =>
    hasEffectiveRole(user.roles, ...roles);

  const canManageOpenInvitations = hasRole('Claim Manager');
  const canManagePendingInvitations = hasRole('Claim Adjuster');
  const canRecordOpenedBid = hasRole(
    'Claim Adjuster',
    'Claim Manager',
    'Underwriting Manager'
  );
  const isSurveyorRole = hasRole(
    'Surveyor',
    'Surveyor Supervisor',
    'Surveyor Head'
  );
  const canSelectWinner = hasRole('Claim Adjuster');

  const canSubmitRowSealedBid = (row: SealedBidderRowItem): boolean => {
    const committee = row.claim.bidCommittee;
    const isSurveyorAllowed =
      row.isSurveyor &&
      isSurveyorRole &&
      (hasRole('Surveyor Supervisor', 'Surveyor Head') ||
        row.garageId === `surveyor:${user.id}` ||
        (row.garageId === 'bidder-surveyor' &&
          (!row.claim.assignedSurveyorId ||
            row.claim.assignedSurveyorId === user.id)) ||
        row.claim.assignedSurveyorId === user.id);

    const isClaimAdjuster = hasRole('Claim Adjuster');
    if (isClaimAdjuster) {
      return true;
    }

    if (committee && committee.status !== 'None') {
      if (committee.status !== 'Approved') {
        return isSurveyorAllowed;
      }
      if (committee.recorderUserId && committee.recorderUserId === user.id) {
        return true;
      }
      return isSurveyorAllowed;
    }

    if (canRecordOpenedBid) return true;
    return isSurveyorAllowed;
  };


  const sealedClaims = useMemo(
    () =>
      claims.filter(
        (c) =>
          !c.invitedBiddersHiddenBeforeOpening &&
          (c.assessmentType || c.preliminaryReport?.assessmentType) !== 'Joint' &&
          ((c.bidReturnMethod || 'Digital Form') === 'Sealed Box' ||
            c.bids.some((b) => b.submissionChannel === 'Sealed Box')) &&
          (c.invitedGarageIds.length > 0 ||
            c.bidInvitationStatus === 'Open for Bids' ||
            c.bidInvitationStatus === 'Pending Approval' ||
            c.bidInvitationStatus === 'Awarded')
      ),
    [claims]
  );

  const rows = useMemo<SealedBidderRowItem[]>(() => {
    const list: SealedBidderRowItem[] = [];
    for (const claim of sealedClaims) {
      const receiptMap = new Map(
        (claim.sealedBidReceipts || []).map((r) => [r.garageId, r])
      );
      const orderedIds = getEffectiveRosterBidderIds(claim, true);
      for (const gid of orderedIds) {
        const resolved = resolveBidderDisplay(gid, garages, surveyors, claim);
        const receipt = receiptMap.get(gid);
        const bid = claim.bids.find((b) => b.garageId === gid);
        const statusKind: SealedBidderRowItem['statusKind'] =
          bid?.status === 'Selected Winner'
            ? 'AWARDED'
            : Boolean(bid)
            ? 'BID_RECORDED'
            : receipt?.received
            ? 'RECEIVED'
            : 'PENDING';

        list.push({
          rowKey: `${claim.referenceNumber}::${gid}`,
          claim,
          garageId: gid,
          garageName: resolved.name,
          isSurveyor: isSurveyorBidderId(gid),
          bidderSubtitle: resolved.subtitle,
          garageLocation: resolved.location,
          vehicleTypeServiced: resolved.vehicleTypeServiced,
          receipt,
          bid,
          requestDateRaw: claim.bidApprovedAt || claim.submittedAt,
          receivedDateRaw: receipt?.received ? receipt.receivedDate : undefined,
          statusKind,
        });
      }
    }
    return list;
  }, [sealedClaims, garages, surveyors]);

  // Claims eligible for "+ Add Bidder" based on user role and status
  const addableClaims = useMemo(() => {
    return sealedClaims.filter((c) => {
      if (c.bidInvitationStatus === 'Open for Bids' && canManageOpenInvitations) {
        return true;
      }
      if (
        c.bidInvitationStatus === 'Pending Approval' &&
        canManagePendingInvitations
      ) {
        return true;
      }
      return false;
    });
  }, [sealedClaims, canManageOpenInvitations, canManagePendingInvitations]);

  const canShowAddButton = addableClaims.length > 0;

  useEffect(() => {
    if (!openMenuKey) return;
    const handleOutside = () => setOpenMenuKey(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuKey(null);
    };
    window.addEventListener('click', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('click', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenuKey]);

  useEffect(() => {
    if (!addModalOpen && !receiptModalRow && !bidModalRow) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddModalOpen(false);
        setReceiptModalRow(null);
        setBidModalRow(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [addModalOpen, receiptModalRow, bidModalRow]);

  const runClaimAction = async (
    referenceNumber: string,
    action: string,
    payload: Record<string, unknown>,
    successMsg: string
  ): Promise<boolean> => {
    setActionError('');
    setActionSuccess('');
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/portal/claims/${encodeURIComponent(referenceNumber)}/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action, payload }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || 'Operation could not be completed.');
        return false;
      }
      setActionSuccess(successMsg);
      await onRefresh();
      return true;
    } catch {
      setActionError('Network error executing sealed bidder operation.');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const openAddBidderModal = () => {
    setActionError('');
    setActionSuccess('');
    const defaultClaim = addableClaims[0];
    setAddTargetClaimRef(defaultClaim?.referenceNumber || '');
    setAddBidderType('all');
    setAddGarageSearch('');
    setAddSelectedGarageId('');
    setAddModalOpen(true);
  };

  const openReceiptModal = (row: SealedBidderRowItem) => {
    setOpenMenuKey(null);
    setActionError('');
    setActionSuccess('');
    const todayStr = new Date().toISOString().slice(0, 10);
    setReceiptModalRow(row);
    setReceiptReceived(row.receipt?.received ? true : true);
    setReceiptDate(row.receipt?.receivedDate || todayStr);
    setReceiptEnvRef(row.receipt?.sealedEnvelopeRef || '');
    setReceiptNotes(row.receipt?.notes || '');
    setReceiptAttachments(
      row.receipt?.attachments ? [...row.receipt.attachments] : []
    );
    setReceiptFileError('');
    setPreviewReceiptAttKey(null);
  };

  const handleReceiptAttachmentUpload = (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    setReceiptFileError('');
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (receiptAttachments.length + files.length > MAX_RECEIPT_ATTACHMENTS) {
      setReceiptFileError(
        `Maximum ${MAX_RECEIPT_ATTACHMENTS} attachment files allowed per receipt.`
      );
      e.target.value = '';
      return;
    }

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const validType =
        ALLOWED_RECEIPT_ATTACHMENT_MIMES.has(file.type) ||
        lower.endsWith('.pdf') ||
        lower.endsWith('.png') ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.webp');
      if (!validType) {
        setReceiptFileError(
          `Unsupported file "${file.name}". Upload PDF, PNG, JPG, or WEBP files.`
        );
        e.target.value = '';
        return;
      }
      if (file.size <= 0 || file.size > MAX_RECEIPT_ATTACHMENT_BYTES) {
        setReceiptFileError(`File "${file.name}" exceeds the 5 MB limit.`);
        e.target.value = '';
        return;
      }
    }

    Promise.all(
      files.map(
        (file, idx) =>
          new Promise<WorkflowAttachmentFile | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result !== 'string') {
                resolve(null);
                return;
              }
              const lowerUrl = reader.result.toLowerCase();
              const matchedPrefix = ALLOWED_RECEIPT_ATTACHMENT_PREFIXES.find(
                (p) => lowerUrl.startsWith(p)
              );
              if (!matchedPrefix) {
                resolve(null);
                return;
              }
              const mimeType = matchedPrefix.slice(
                5,
                matchedPrefix.indexOf(';')
              );
              resolve({
                id: `RCV-ATT-${Date.now()}-${idx + 1}`,
                name: file.name,
                size: file.size,
                mimeType,
                dataUrl: reader.result,
              });
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    ).then((loaded) => {
      const valid = loaded.filter(
        (item): item is WorkflowAttachmentFile => Boolean(item)
      );
      if (valid.length === 0) {
        setReceiptFileError('Could not read the selected receipt attachment(s).');
      } else {
        setReceiptAttachments((prev) =>
          [...prev, ...valid].slice(0, MAX_RECEIPT_ATTACHMENTS)
        );
      }
      e.target.value = '';
    });
  };

  const bidModalSurveyItemsSig = useMemo(() => {
    const pre = bidModalRow?.claim.preliminaryReport;
    if (!pre) return '';
    const rep = (pre.partsToReplace || []).map((n) => n.trim()).filter(Boolean);
    const fix = (pre.partsToRepair || []).map((n) => n.trim()).filter(Boolean);
    return `${rep.join('\u0001')}\u0002${fix.join('\u0001')}`;
  }, [bidModalRow?.claim.referenceNumber, bidModalRow?.claim.preliminaryReport]);

  const bidModalSurveyItems = useMemo(() => {
    const pre = bidModalRow?.claim.preliminaryReport;
    if (!pre) return [];
    const replaceItems = (pre.partsToReplace || [])
      .map((name) => name.trim())
      .filter(Boolean)
      .map((itemName, idx) => ({
        key: `replace-${idx + 1}`,
        category: 'replace' as const,
        index: idx + 1,
        itemName,
      }));
    const repairItems = (pre.partsToRepair || [])
      .map((name) => name.trim())
      .filter(Boolean)
      .map((itemName, idx) => ({
        key: `repair-${idx + 1}`,
        category: 'repair' as const,
        index: idx + 1,
        itemName,
      }));
    return [...replaceItems, ...repairItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bidModalRow?.claim.referenceNumber, bidModalSurveyItemsSig]);

  const openBidModal = (row: SealedBidderRowItem) => {
    setOpenMenuKey(null);
    setActionError('');
    setActionSuccess('');
    setBidModalRow(row);
    const inferredMode: BidEntryMode = row.bid?.bidEntryMode
      ? row.bid.bidEntryMode
      : row.bid?.surveyListQuotes && row.bid.surveyListQuotes.length > 0
      ? 'itemized'
      : row.bid &&
        row.bid.partsCostETB === 0 &&
        row.bid.laborCostETB === 0 &&
        row.bid.totalAmountETB > 0
      ? 'gross'
      : 'parts_and_labor';
    setBidEntryMode(inferredMode);
    setBidGrossAmount(row.bid ? String(row.bid.totalAmountETB) : '');
    setBidPartsCost(row.bid ? String(row.bid.partsCostETB) : '');
    setBidLaborCost(row.bid ? String(row.bid.laborCostETB) : '');
    setBidCompletionDays(row.bid ? String(row.bid.completionDays) : '10');
    setBidEnvRef(
      row.bid?.sealedEnvelopeRef || row.receipt?.sealedEnvelopeRef || ''
    );
    setBidNotes(row.bid?.notes || '');

    const pre = row.claim.preliminaryReport;
    const nextPartQuotes: Record<string, string> = {};
    const nextLaborQuotes: Record<string, string> = {};
    if (pre) {
      const replaceList = (pre.partsToReplace || [])
        .map((n) => n.trim())
        .filter(Boolean);
      const repairList = (pre.partsToRepair || [])
        .map((n) => n.trim())
        .filter(Boolean);
      replaceList.forEach((itemName, idx) => {
        const index = idx + 1;
        const key = `replace-${index}`;
        const match = row.bid?.surveyListQuotes?.find(
          (q) =>
            (q.category === 'replace' && q.index === index) ||
            (q.category === 'replace' &&
              q.itemName.trim().toLowerCase() === itemName.toLowerCase())
        );
        if (match) {
          if (match.partAmountETB !== undefined || match.laborAmountETB !== undefined) {
            nextPartQuotes[key] =
              match.partAmountETB && match.partAmountETB > 0
                ? String(match.partAmountETB)
                : '';
            nextLaborQuotes[key] =
              match.laborAmountETB && match.laborAmountETB > 0
                ? String(match.laborAmountETB)
                : '';
          } else {
            nextPartQuotes[key] =
              match.amountETB > 0 ? String(match.amountETB) : '';
            nextLaborQuotes[key] = '';
          }
        } else {
          nextPartQuotes[key] = '';
          nextLaborQuotes[key] = '';
        }
      });
      repairList.forEach((itemName, idx) => {
        const index = idx + 1;
        const key = `repair-${index}`;
        const match = row.bid?.surveyListQuotes?.find(
          (q) =>
            (q.category === 'repair' && q.index === index) ||
            (q.category === 'repair' &&
              q.itemName.trim().toLowerCase() === itemName.toLowerCase())
        );
        if (match) {
          if (match.partAmountETB !== undefined || match.laborAmountETB !== undefined) {
            nextPartQuotes[key] =
              match.partAmountETB && match.partAmountETB > 0
                ? String(match.partAmountETB)
                : '';
            nextLaborQuotes[key] =
              match.laborAmountETB && match.laborAmountETB > 0
                ? String(match.laborAmountETB)
                : '';
          } else {
            nextPartQuotes[key] = '';
            nextLaborQuotes[key] =
              match.amountETB > 0 ? String(match.amountETB) : '';
          }
        } else {
          nextPartQuotes[key] = '';
          nextLaborQuotes[key] = '';
        }
      });
    }
    setBidItemPartQuotes(nextPartQuotes);
    setBidItemLaborQuotes(nextLaborQuotes);
  };

  const targetAddClaim =
    addableClaims.find((c) => c.referenceNumber === addTargetClaimRef) ||
    addableClaims[0] ||
    null;

  const availableSurveyorsToAdd = useMemo(() => {
    if (!targetAddClaim) return [];
    const rosterSet = new Set(getEffectiveRosterBidderIds(targetAddClaim, true));
    const q = addGarageSearch.trim().toLowerCase();
    return getSelectableSurveyorBidders(surveyors, targetAddClaim)
      .filter((s) => !rosterSet.has(s.id))
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.subtitle.toLowerCase().includes(q)
        );
      });
  }, [targetAddClaim, surveyors, addGarageSearch]);

  const availableGaragesToAdd = useMemo(() => {
    if (!targetAddClaim) return [];
    const invitedSet = new Set(targetAddClaim.invitedGarageIds || []);
    const q = addGarageSearch.trim().toLowerCase();
    return garages
      .filter((g) => Boolean(g.garageId) && !invitedSet.has(g.garageId as string))
      .filter((g) => {
        if (!q) return true;
        const name = (g.garageName || g.fullName).toLowerCase();
        const loc = (g.garageLocation || g.garageAddress || '').toLowerCase();
        const vType = (g.vehicleTypeServiced || '').toLowerCase();
        return name.includes(q) || loc.includes(q) || vType.includes(q);
      });
  }, [targetAddClaim, garages, addGarageSearch]);

  const sheetData = useMemo(
    () =>
      sheetModalClaim
        ? buildSurveyListBiddersData(
            sheetModalClaim,
            garages,
            branches,
            surveyors,
            branding
          )
        : null,
    [sheetModalClaim, garages, branches, surveyors, branding]
  );

  const deliveredSealedClaims = useMemo(() => {
    if (!hasRole('Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director')) return [];
    return sealedClaims.filter(
      (c) =>
        Boolean(c.allSealedBidsDelivered?.allDelivered) &&
        c.bidInvitationStatus === 'Open for Bids'
    );
  }, [sealedClaims, user.roles]);

  return (
    <div className="space-y-3">
      {deliveredSealedClaims.length > 0 && !singleClaimMode && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50/75 px-4 py-3 text-xs text-emerald-950">
          <div className="flex items-center gap-2 font-semibold">
            <Bell className="h-4 w-4 text-[#0d1b2a] shrink-0" />
            All Invited Bidders Delivered / Submitted Bids (Notified: Claim Adjuster, Claim Manager, Director &amp; Vice Director)
          </div>
          <ul className="mt-1.5 space-y-1 text-slate-700">
            {deliveredSealedClaims.map((c) => {
              const ackCount =
                c.allSealedBidsDelivered?.acknowledgedByUserIds?.length || 0;
              return (
                <li key={c.referenceNumber}>
                  <span className="font-mono font-semibold text-emerald-900">
                    {c.claimNumber || c.referenceNumber}
                  </span>{' '}
                  ({c.form.plateNumber}) — {c.allSealedBidsDelivered?.deliveredCount}/
                  {c.allSealedBidsDelivered?.totalInvitedCount} confirmed on{' '}
                  <span className="font-mono tabular-nums">
                    {c.allSealedBidsDelivered?.deliveredAt}
                  </span>{' '}
                  ·{' '}
                  <span className="font-medium text-emerald-800">
                    {ackCount > 0
                      ? `Acknowledged${
                          c.allSealedBidsDelivered?.acknowledgedByName
                            ? ` by ${c.allSealedBidsDelivered.acknowledgedByName}`
                            : ''
                        } (Bid Committee Selection Ready)`
                      : 'Awaiting Acknowledgement to Unlock Bid Committee'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {actionError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {actionSuccess}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Top Banner Header matching Reference Layout */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-950 px-5 py-3.5 text-white">
          <div className="min-w-0">
            <h4 className="font-display text-base font-bold tracking-tight text-white">
              Bidder Registrations &amp; Operations
            </h4>
            {!singleClaimMode && (
              <p className="text-[11px] text-emerald-200">
                Sealed Box physical tender roster and bid acceptance log
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="rounded-md bg-emerald-900/80 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-emerald-50 ring-1 ring-emerald-700/60 whitespace-nowrap">
              Total Records: {rows.length}
            </span>
            {canShowAddButton && (
              <button
                type="button"
                onClick={openAddBidderModal}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Bidder
              </button>
            )}
          </div>
        </div>

        {/* 8-Column Operations Table */}
        <div className="max-lg:overflow-x-auto lg:overflow-visible">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-900">
              <tr>
                <th className="w-12 px-4 py-3 font-semibold text-slate-700">#</th>
                <th className="px-4 py-3 font-semibold">Bidder Details</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">
                  Plate Number
                </th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">
                  Claim Number
                </th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">
                  Request Date
                </th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">
                  Received Date
                </th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-10 text-center text-xs text-slate-500"
                  >
                    No sealed-box bidders are registered yet. Invite garages with
                    Bid Return Method set to Sealed Box to manage receipts and
                    opened bids here.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const isMenuOpen = openMenuKey === row.rowKey;
                  const openUpwards = idx >= rows.length - 2 && rows.length > 2;
                  const isOpenForBids =
                    row.claim.bidInvitationStatus === 'Open for Bids';
                  const canRemove =
                    canManageOpenInvitations &&
                    isOpenForBids &&
                    row.claim.invitedGarageIds.includes(row.garageId) &&
                    row.claim.invitedGarageIds.length > 1 &&
                    (!row.isSurveyor ||
                      row.claim.invitedGarageIds.filter(isSurveyorBidderId).length >
                        1);

                  return (
                    <tr
                      key={row.rowKey}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-600">
                        {idx + 1}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {row.garageName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          ID: #{idx + 1}
                          {row.receipt?.sealedEnvelopeRef ||
                          row.bid?.sealedEnvelopeRef
                            ? ` · Env ${
                                row.bid?.sealedEnvelopeRef ||
                                row.receipt?.sealedEnvelopeRef
                              }`
                            : ''}
                          {row.bid
                            ? ` · Bid Recorded: ${row.bid.totalAmountETB.toLocaleString()} ETB${
                                row.bid.bidEntryMode === 'gross'
                                  ? ' (Gross)'
                                  : row.bid.bidEntryMode === 'itemized'
                                  ? ' (Itemized)'
                                  : row.bid.bidEntryMode === 'parts_and_labor'
                                  ? ' (Parts & Labor)'
                                  : ''
                              }`
                            : ''}
                        </p>
                        {row.bid?.surveyorPriceVerdict && (
                          <p className="mt-0.5 text-[11px] font-medium text-emerald-900">
                            Surveyor Say: {row.bid.surveyorPriceVerdict}
                          </p>
                        )}
                        {row.receipt?.attachments &&
                          row.receipt.attachments.length > 0 && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                <Paperclip className="h-2.5 w-2.5 text-emerald-800" />
                                {row.receipt.attachments.length} file
                                {row.receipt.attachments.length > 1 ? 's' : ''}
                              </span>
                              {row.receipt.attachments.map((att, attIdx) => (
                                <a
                                  key={att.id || `${att.name}-${attIdx}`}
                                  href={att.dataUrl}
                                  download={att.name}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-800 hover:underline max-w-[140px] truncate"
                                  title={att.name}
                                >
                                  <Download className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">{att.name}</span>
                                </a>
                              ))}
                            </div>
                          )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-600 px-2.5 py-1 font-mono text-xs font-semibold tracking-tight text-white">
                          <Car className="h-3.5 w-3.5 shrink-0" />
                          {row.claim.form.plateNumber}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            if (onSelectClaim) {
                              onSelectClaim(row.claim.referenceNumber);
                            } else {
                              setSheetModalClaim(row.claim);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-800 hover:text-emerald-950 hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#0d1b2a]" />
                          {row.claim.claimNumber || row.claim.referenceNumber}
                        </button>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(row.requestDateRaw)}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {row.receivedDateRaw
                          ? formatDisplayDate(row.receivedDateRaw)
                          : 'N/A'}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {row.statusKind === 'AWARDED' ? (
                          <span className="inline-flex rounded border border-emerald-700 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-900">
                            AWARDED
                          </span>
                        ) : row.statusKind === 'BID_RECORDED' ? (
                          <span className="inline-flex rounded border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-900">
                            BID RECORDED
                          </span>
                        ) : row.statusKind === 'RECEIVED' ? (
                          <span className="inline-flex rounded border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-slate-700">
                            RECEIVED
                          </span>
                        ) : (
                          <span className="inline-flex rounded bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-slate-950">
                            PENDING
                          </span>
                        )}
                      </td>

                      <td className="relative px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          aria-expanded={isMenuOpen}
                          aria-haspopup="menu"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuKey((prev) =>
                              prev === row.rowKey ? null : row.rowKey
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mcms-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] transition-colors hover:brightness-90 whitespace-nowrap shrink-0"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                          Actions
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>

                        {isMenuOpen && (
                          <div
                            role="menu"
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-4 z-30 w-64 rounded-lg border border-slate-200 bg-white py-1.5 text-left shadow-xl ${
                              openUpwards ? 'bottom-full mb-1' : 'top-full mt-1'
                            }`}
                          >
                            {canAcceptSealedBids && isOpenForBids && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => openReceiptModal(row)}
                                className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#0d1b2a]" />
                                {row.receipt?.received
                                  ? 'Update / Clear Received Bid'
                                  : 'Received Bid'}
                              </button>
                            )}

                            {isOpenForBids && canSubmitRowSealedBid(row) ? (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => openBidModal(row)}
                                className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                              >
                                <Receipt className="h-3.5 w-3.5 shrink-0 text-[#0d1b2a]" />
                                {row.isSurveyor &&
                                !canRecordOpenedBid &&
                                row.claim.bidCommittee?.recorderUserId !== user.id
                                  ? row.bid
                                    ? 'Edit Sealed Bid'
                                    : 'Submit Sealed Bid'
                                  : row.bid
                                  ? 'Edit Opened Physical Sealed-Box Bid'
                                  : 'Record Opened Physical Sealed-Box Bid'}
                              </button>
                            ) : (
                              isOpenForBids &&
                              row.claim.bidCommittee &&
                              row.claim.bidCommittee.status !== 'None' &&
                              (canRecordOpenedBid ||
                                row.claim.bidCommittee.members.some(
                                  (m) => m.userId === user.id
                                )) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled
                                  title={
                                    row.claim.bidCommittee.status !== 'Approved'
                                      ? 'Bid Committee must be approved by Claim Manager or Director before recording opened physical sealed-box bids.'
                                      : !row.claim.bidCommittee.recorderUserId
                                      ? 'Claim Manager or Director must appoint a Bid Committee recorder before recording sealed bid results.'
                                      : `Restricted to the appointed Bid Committee recorder (${
                                          row.claim.bidCommittee.recorderName ||
                                          'selected appointee'
                                        }) or Claim Adjuster.`
                                  }
                                  className="flex w-full cursor-not-allowed items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-400"
                                >
                                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                  <span>
                                    Record Opened Physical Sealed-Box Bid (Locked)
                                  </span>
                                </button>
                              )
                            )}

                            {canSelectWinner &&
                              (isOpenForBids ||
                                (row.claim.bidInvitationStatus === 'Awarded' &&
                                  row.claim.workOrder?.status === 'Pending Approval')) &&
                              row.bid &&
                              !row.isSurveyor &&
                              (!row.claim.workOrder ||
                                row.claim.workOrder.status === 'Pending Approval') &&
                              (!row.claim.bidCommittee ||
                                row.claim.bidCommittee.status === 'None' ||
                                (row.claim.sealedBidResult?.status === 'Approved' &&
                                  Boolean(row.claim.tenderAnalysis))) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={submitting}
                                  onClick={() => {
                                    setOpenMenuKey(null);
                                    runClaimAction(
                                      row.claim.referenceNumber,
                                      'select_winning_bid',
                                      { bidId: row.bid!.id },
                                      `Selected ${row.garageName} as winning bidder and prepared Work Order for Claim Manager approval.`
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
                                >
                                  <Award className="h-3.5 w-3.5 text-[#0d1b2a]" />
                                  Select Winner &amp; Prepare WO
                                </button>
                              )}

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuKey(null);
                                setSheetModalClaim(row.claim);
                              }}
                              className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#0d1b2a]" />
                              View Survey List &amp; Quotes
                            </button>

                            {canRemove && (
                              <button
                                type="button"
                                role="menuitem"
                                disabled={submitting}
                                onClick={() => {
                                  setOpenMenuKey(null);
                                  const nextIds =
                                    row.claim.invitedGarageIds.filter(
                                      (id) => id !== row.garageId
                                    );
                                  runClaimAction(
                                    row.claim.referenceNumber,
                                    'update_approved_garage_invitations',
                                    {
                                      garageIds: nextIds,
                                      bidReturnMethod: 'Sealed Box',
                                    },
                                    `Removed ${row.garageName} from sealed bidder roster.`
                                  );
                                }}
                                className="mt-1 flex w-full items-center gap-2 border-t border-slate-100 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove Bidder
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Bidder Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Sealed Bidder"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h5 className="font-display text-sm font-bold text-slate-900">
                  Bidder Registration — Add Bidder
                </h5>
                <p className="text-[11px] text-slate-500">
                  Register an active Garage or Surveyor to the physical sealed tender roster.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              {addableClaims.length > 1 && (
                <div>
                  <label className="block font-semibold text-slate-700">
                    Target Sealed Bid Claim
                  </label>
                  <select
                    value={targetAddClaim?.referenceNumber || ''}
                    onChange={(e) => {
                      setAddTargetClaimRef(e.target.value);
                      setAddSelectedGarageId('');
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                  >
                    {addableClaims.map((c) => (
                      <option key={c.referenceNumber} value={c.referenceNumber}>
                        {c.claimNumber || c.referenceNumber} · {c.form.plateNumber}{' '}
                        ({c.form.insuredName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700">
                  Bidder Category
                </label>
                <div className="mt-1.5 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                  {(
                    [
                      {
                        id: 'all' as const,
                        label: `All (${availableSurveyorsToAdd.length + availableGaragesToAdd.length})`,
                      },
                      {
                        id: 'surveyor' as const,
                        label: `Surveyor (${availableSurveyorsToAdd.length})`,
                      },
                      {
                        id: 'garage' as const,
                        label: `Garages (${availableGaragesToAdd.length})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAddBidderType(tab.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        addBidderType === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700">
                  Search Surveyors or Active Garages
                </label>
                <input
                  type="text"
                  value={addGarageSearch}
                  onChange={(e) => setAddGarageSearch(e.target.value)}
                  placeholder="Filter by surveyor or garage name, location, or vehicle type..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                {addBidderType !== 'garage' && availableSurveyorsToAdd.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-emerald-900">
                      Surveyor (Internal Technical Assessment)
                    </p>
                    {availableSurveyorsToAdd.map((s) => {
                      const selected = addSelectedGarageId === s.id;
                      return (
                        <label
                          key={s.id}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2 transition-colors ${
                            selected
                              ? 'border-emerald-700 bg-emerald-50/70'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="add-sealed-bidder-radio"
                              checked={selected}
                              onChange={() => setAddSelectedGarageId(s.id)}
                              className="h-3.5 w-3.5 text-emerald-800 focus:ring-emerald-800"
                            />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {s.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {s.subtitle}
                              </p>
                            </div>
                          </div>
                          {s.isAssigned && (
                            <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900 shrink-0">
                              Assigned
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}

                {addBidderType !== 'surveyor' && availableGaragesToAdd.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      Registered Garages
                    </p>
                    {availableGaragesToAdd.map((g) => {
                      const gid = g.garageId as string;
                      const selected = addSelectedGarageId === gid;
                      return (
                        <label
                          key={gid}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2 transition-colors ${
                            selected
                              ? 'border-emerald-700 bg-emerald-50/70'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="add-sealed-bidder-radio"
                              checked={selected}
                              onChange={() => setAddSelectedGarageId(gid)}
                              className="h-3.5 w-3.5 text-emerald-800 focus:ring-emerald-800"
                            />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {g.garageName || g.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {[g.garageLocation, g.vehicleTypeServiced]
                                  .filter(Boolean)
                                  .join(' · ') || gid}
                              </p>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {((addBidderType === 'surveyor' &&
                  availableSurveyorsToAdd.length === 0) ||
                  (addBidderType === 'garage' &&
                    availableGaragesToAdd.length === 0) ||
                  (addBidderType === 'all' &&
                    availableSurveyorsToAdd.length === 0 &&
                    availableGaragesToAdd.length === 0)) && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    {addBidderType === 'surveyor'
                      ? 'All eligible surveyors are already registered on this claim.'
                      : addBidderType === 'garage'
                      ? 'All active registered garages are already invited to this claim.'
                      : 'All eligible surveyors and active garages are already registered on this claim.'}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!targetAddClaim || !addSelectedGarageId || submitting}
                  onClick={async () => {
                    if (!targetAddClaim || !addSelectedGarageId) return;
                    const nextIds = Array.from(
                      new Set([
                        ...(targetAddClaim.invitedGarageIds || []),
                        addSelectedGarageId,
                      ])
                    );
                    const actionName =
                      targetAddClaim.bidInvitationStatus === 'Open for Bids'
                        ? 'update_approved_garage_invitations'
                        : 'open_bidding';
                    const ok = await runClaimAction(
                      targetAddClaim.referenceNumber,
                      actionName,
                      {
                        garageIds: nextIds,
                        bidReturnMethod: 'Sealed Box',
                      },
                      'Added bidder to sealed-box tender roster.'
                    );
                    if (ok) {
                      setAddModalOpen(false);
                    }
                  }}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Add Bidder'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Accept / Update Sealed Receipt Modal (Secretary Only) */}
      {receiptModalRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Received Bid"
          onClick={() => setReceiptModalRow(null)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-emerald-950 px-5 py-4 text-white rounded-t-xl">
              <div>
                <h5 className="font-display text-sm font-bold text-white">
                  Received Bid
                </h5>
                <p className="text-[11px] text-emerald-200">
                  Secretary sealed-bid receipt confirmation &amp; supporting attachments
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModalRow(null)}
                className="rounded-lg p-1.5 text-emerald-100 hover:bg-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              {actionError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                  {actionError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-600">
                    Vehicle Plate Number
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={receiptModalRow.claim.form.plateNumber}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-xs text-slate-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600">
                    Claim Number
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={
                      receiptModalRow.claim.claimNumber ||
                      receiptModalRow.claim.referenceNumber
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-xs text-slate-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">
                    Selected Registered Bidder *
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={receiptModalRow.garageName}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none"
                  />
                </div>
                {receiptReceived && (
                  <div>
                    <label className="block font-medium text-slate-700">
                      Receive Date *
                    </label>
                    <input
                      type="date"
                      value={receiptDate}
                      onChange={(e) => setReceiptDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 font-medium text-slate-900">
                <input
                  type="checkbox"
                  checked={receiptReceived}
                  onChange={(e) => setReceiptReceived(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                />
                <span>Mark physical sealed envelope as Received (Secretary Only)</span>
              </label>

              {receiptReceived && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-medium text-slate-700">
                        Envelope / Tender Box Ref
                      </label>
                      <input
                        type="text"
                        value={receiptEnvRef}
                        onChange={(e) => setReceiptEnvRef(e.target.value)}
                        placeholder="e.g. ENV-2026-01"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700">
                        Secretary Notes (Optional)
                      </label>
                      <input
                        type="text"
                        value={receiptNotes}
                        onChange={(e) => setReceiptNotes(e.target.value)}
                        placeholder="Sealed & stamped envelope logged"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/80 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <Paperclip className="h-3.5 w-3.5 text-emerald-800" />
                          Received Envelope / Receipt Attachments ({receiptAttachments.length}/{MAX_RECEIPT_ATTACHMENTS})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Optional: attach stamped envelope photo or bid delivery slip (PDF, PNG, JPG, WEBP — max 5 MB each).
                        </p>
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-800 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50 whitespace-nowrap shrink-0">
                        <Upload className="h-3.5 w-3.5" />
                        Attach Files
                        <input
                          type="file"
                          multiple
                          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                          onChange={handleReceiptAttachmentUpload}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    {receiptFileError && (
                      <p className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">
                        {receiptFileError}
                      </p>
                    )}

                    {receiptAttachments.length > 0 && (
                      <div className="space-y-2">
                        {receiptAttachments.map((att, idx) => {
                          const attKey = att.id || `${att.name}-${idx}`;
                          const isPreviewing = previewReceiptAttKey === attKey;
                          return (
                            <div
                              key={attKey}
                              className="rounded-md border border-slate-200 bg-white p-2 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold text-slate-900">
                                    {att.name}
                                  </p>
                                  <p className="font-mono text-[10px] text-slate-500">
                                    {att.mimeType} ·{' '}
                                    {Math.max(1, Math.round(att.size / 1024))} KB
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewReceiptAttKey(
                                        isPreviewing ? null : attKey
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Eye className="h-3 w-3" />
                                    {isPreviewing ? 'Hide' : 'View'}
                                  </button>
                                  <a
                                    href={att.dataUrl}
                                    download={att.name}
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Download className="h-3 w-3" />
                                    Save
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReceiptAttachments((prev) =>
                                        prev.filter((_, i) => i !== idx)
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Remove
                                  </button>
                                </div>
                              </div>
                              {isPreviewing && (
                                <div className="overflow-hidden rounded border border-slate-200 bg-slate-50">
                                  {att.mimeType === 'application/pdf' ? (
                                    <iframe
                                      title={att.name}
                                      src={att.dataUrl}
                                      className="h-56 w-full bg-white"
                                    />
                                  ) : (
                                    <img
                                      src={att.dataUrl}
                                      alt={att.name}
                                      className="max-h-60 w-full object-contain"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setReceiptModalRow(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={
                    submitting || (receiptReceived && !receiptDate.trim())
                  }
                  onClick={async () => {
                    const ok = await runClaimAction(
                      receiptModalRow.claim.referenceNumber,
                      'receive_sealed_box_bid',
                      {
                        garageId: receiptModalRow.garageId,
                        received: receiptReceived,
                        receivedDate: receiptReceived ? receiptDate : undefined,
                        sealedEnvelopeRef: receiptEnvRef,
                        notes: receiptNotes,
                        attachments: receiptReceived ? receiptAttachments : [],
                      },
                      receiptReceived
                        ? `Marked sealed bid received for ${receiptModalRow.garageName} (Received ${receiptDate})${
                            receiptAttachments.length > 0
                              ? ` with ${receiptAttachments.length} attachment(s)`
                              : ''
                          }.`
                        : `Cleared sealed receipt status for ${receiptModalRow.garageName}.`
                    );
                    if (ok) {
                      setReceiptModalRow(null);
                    }
                  }}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving...'
                    : receiptReceived
                    ? 'Save Changes'
                    : 'Clear Receipt'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Opened Sealed-Box Bid Modal */}
      {bidModalRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Record Opened Physical Sealed-Box Bid"
          onClick={() => setBidModalRow(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h5 className="font-display text-sm font-bold text-slate-900">
                  {bidModalRow.isSurveyor && !canRecordOpenedBid
                    ? `Submit Surveyor Sealed Bid — ${bidModalRow.garageName}`
                    : `Record Opened Physical Sealed-Box Bid — ${bidModalRow.garageName}`}
                </h5>
                <p className="font-mono text-[11px] text-slate-500">
                  {bidModalRow.claim.claimNumber ||
                    bidModalRow.claim.referenceNumber}{' '}
                  · {bidModalRow.claim.form.plateNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBidModalRow(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const itemizedPartsSum = bidModalSurveyItems.reduce(
                (sum, i) =>
                  sum + Math.max(0, Number(bidItemPartQuotes[i.key] || 0)),
                0
              );
              const itemizedLaborSum = bidModalSurveyItems.reduce(
                (sum, i) =>
                  sum + Math.max(0, Number(bidItemLaborQuotes[i.key] || 0)),
                0
              );
              const itemizedQuoteCount = bidModalSurveyItems.filter(
                (i) =>
                  Number(bidItemPartQuotes[i.key] || 0) > 0 ||
                  Number(bidItemLaborQuotes[i.key] || 0) > 0
              ).length;
              const grossNum = Math.max(0, Number(bidGrossAmount || 0));
              const partsNum = Math.max(0, Number(bidPartsCost || 0));
              const laborNum = Math.max(0, Number(bidLaborCost || 0));
              const effectiveTotal =
                bidEntryMode === 'gross'
                  ? grossNum
                  : bidEntryMode === 'itemized'
                  ? itemizedPartsSum + itemizedLaborSum
                  : partsNum + laborNum;
              const isSaveDisabled =
                submitting ||
                !(Number(bidCompletionDays) > 0) ||
                effectiveTotal <= 0 ||
                (bidEntryMode === 'itemized' &&
                  (bidModalSurveyItems.length === 0 || itemizedQuoteCount === 0));

              return (
                <div className="space-y-4 p-5 text-xs">
                  {(bidModalRow.claim.sealedBidResult?.status === 'Submitted' ||
                    bidModalRow.claim.sealedBidResult?.status === 'Approved') && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                      Note: Updating opened sealed-box bid figures will reset
                      individual Bid Committee member approvals on the sealed bid
                      result sheet so members can re-approve.
                    </div>
                  )}
                  {actionError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                      {actionError}
                    </div>
                  )}

                  {/* Recording Alternative Selector */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-slate-800">
                      Recording Form *
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(
                        [
                          {
                            value: 'gross' as const,
                            label: 'Record Gross / Total Cost',
                            hint: 'Single lump-sum total',
                          },
                          {
                            value: 'parts_and_labor' as const,
                            label: 'Labour & Part Separately',
                            hint: 'Total labour & total parts cost',
                          },
                          {
                            value: 'itemized' as const,
                            label: 'Each Part & Labour Cost',
                            hint: 'Part cost & labour cost per item',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = bidEntryMode === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setBidEntryMode(opt.value)}
                            className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                              active
                                ? 'border-emerald-800 bg-emerald-50 text-emerald-950'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div className="text-xs font-semibold">{opt.label}</div>
                            <div className="text-[10px] text-slate-500">
                              {opt.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mode-specific amount inputs */}
                  {bidEntryMode === 'gross' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block font-medium text-slate-700">
                          Gross / Total Cost (ETB) *
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={bidGrossAmount}
                          onChange={(e) =>
                            setBidGrossAmount(
                              sanitizeDecimalAmountInput(e.target.value)
                            )
                          }
                          placeholder="0.00"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700">
                          Completion (Days) *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={bidCompletionDays}
                          onChange={(e) =>
                            setBidCompletionDays(
                              sanitizePositiveIntInput(e.target.value)
                            )
                          }
                          placeholder="10"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700">
                          Envelope Ref
                        </label>
                        <input
                          type="text"
                          value={bidEnvRef}
                          onChange={(e) => setBidEnvRef(e.target.value)}
                          placeholder="ENV-01"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {bidEntryMode === 'parts_and_labor' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className="block font-medium text-slate-700">
                          Total Parts Cost (ETB)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={bidPartsCost}
                          onChange={(e) =>
                            setBidPartsCost(
                              sanitizeDecimalAmountInput(e.target.value)
                            )
                          }
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700">
                          Total Labour Cost (ETB)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={bidLaborCost}
                          onChange={(e) =>
                            setBidLaborCost(
                              sanitizeDecimalAmountInput(e.target.value)
                            )
                          }
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700">
                          Completion (Days) *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={bidCompletionDays}
                          onChange={(e) =>
                            setBidCompletionDays(
                              sanitizePositiveIntInput(e.target.value)
                            )
                          }
                          placeholder="10"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700">
                          Envelope Ref
                        </label>
                        <input
                          type="text"
                          value={bidEnvRef}
                          onChange={(e) => setBidEnvRef(e.target.value)}
                          placeholder="ENV-01"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {bidEntryMode === 'itemized' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block font-medium text-slate-700">
                            Completion (Days) *
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={bidCompletionDays}
                            onChange={(e) =>
                              setBidCompletionDays(
                                sanitizePositiveIntInput(e.target.value)
                              )
                            }
                            placeholder="10"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-700">
                            Envelope Ref
                          </label>
                          <input
                            type="text"
                            value={bidEnvRef}
                            onChange={(e) => setBidEnvRef(e.target.value)}
                            placeholder="ENV-01"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                          />
                        </div>
                      </div>

                      {bidModalSurveyItems.length > 0 ? (
                        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-slate-900">
                              Each Part Cost &amp; Each Labour Cost (
                              {bidModalSurveyItems.length} items)
                            </span>
                            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-700">
                              <span>
                                Total Parts:{' '}
                                <strong>{itemizedPartsSum.toLocaleString()}</strong>
                              </span>
                              <span>
                                Total Labour:{' '}
                                <strong>{itemizedLaborSum.toLocaleString()}</strong>
                              </span>
                            </div>
                          </div>
                          <div className="max-h-64 overflow-y-auto rounded border border-slate-200 bg-white">
                            <table className="w-full border-collapse text-left text-[11px]">
                              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                <tr>
                                  <th className="w-8 px-2 py-1.5 text-center">
                                    #
                                  </th>
                                  <th className="px-2.5 py-1.5">Survey Item</th>
                                  <th className="px-2 py-1.5">Category</th>
                                  <th className="w-28 px-2 py-1.5 text-right">
                                    Part Cost (ETB)
                                  </th>
                                  <th className="w-28 px-2 py-1.5 text-right">
                                    Labour Cost (ETB)
                                  </th>
                                  <th className="w-24 px-2 py-1.5 text-right">
                                    Row Total
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {bidModalSurveyItems.map((item, idx) => {
                                  const rowPart = Math.max(
                                    0,
                                    Number(bidItemPartQuotes[item.key] || 0)
                                  );
                                  const rowLabor = Math.max(
                                    0,
                                    Number(bidItemLaborQuotes[item.key] || 0)
                                  );
                                  const rowTotal = rowPart + rowLabor;
                                  return (
                                    <tr key={item.key}>
                                      <td className="px-2 py-1 text-center font-mono text-slate-500">
                                        {idx + 1}
                                      </td>
                                      <td className="px-2.5 py-1 text-slate-900">
                                        {item.itemName}
                                      </td>
                                      <td className="px-2 py-1 text-slate-600">
                                        {item.category === 'replace'
                                          ? 'Replace'
                                          : 'Repair'}
                                      </td>
                                      <td className="px-2 py-1 text-right">
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          placeholder="0"
                                          value={bidItemPartQuotes[item.key] || ''}
                                          onChange={(e) => {
                                            const nextVal =
                                              sanitizeDecimalAmountInput(
                                                e.target.value
                                              );
                                            setBidItemPartQuotes((prev) => ({
                                              ...prev,
                                              [item.key]: nextVal,
                                            }));
                                          }}
                                          className="w-24 rounded border border-slate-300 px-2 py-0.5 text-right font-mono text-[11px] focus:border-emerald-800 focus:outline-none"
                                        />
                                      </td>
                                      <td className="px-2 py-1 text-right">
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          placeholder="0"
                                          value={bidItemLaborQuotes[item.key] || ''}
                                          onChange={(e) => {
                                            const nextVal =
                                              sanitizeDecimalAmountInput(
                                                e.target.value
                                              );
                                            setBidItemLaborQuotes((prev) => ({
                                              ...prev,
                                              [item.key]: nextVal,
                                            }));
                                          }}
                                          className="w-24 rounded border border-slate-300 px-2 py-0.5 text-right font-mono text-[11px] focus:border-emerald-800 focus:outline-none"
                                        />
                                      </td>
                                      <td className="px-2 py-1 text-right font-mono tabular-nums text-slate-800">
                                        {rowTotal > 0
                                          ? rowTotal.toLocaleString()
                                          : '—'}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot className="border-t border-slate-200 bg-slate-50 font-mono text-[11px] font-semibold text-slate-900">
                                <tr>
                                  <td colSpan={3} className="px-2.5 py-1.5 text-right">
                                    Totals (ETB):
                                  </td>
                                  <td className="px-2 py-1.5 text-right tabular-nums">
                                    {itemizedPartsSum.toLocaleString()}
                                  </td>
                                  <td className="px-2 py-1.5 text-right tabular-nums">
                                    {itemizedLaborSum.toLocaleString()}
                                  </td>
                                  <td className="px-2 py-1.5 text-right tabular-nums">
                                    {(
                                      itemizedPartsSum + itemizedLaborSum
                                    ).toLocaleString()}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                          No survey list items are attached to this claim’s
                          preliminary assessment report. Use Record Gross / Total
                          Cost or Labour &amp; Part Separately instead.
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block font-medium text-slate-700">
                      Remarks
                    </label>
                    <input
                      type="text"
                      value={bidNotes}
                      onChange={(e) => setBidNotes(e.target.value)}
                      placeholder="Stamped quotation remarks"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-800 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                    <span className="font-mono text-xs font-bold tabular-nums text-slate-900">
                      Total Bid: {effectiveTotal.toLocaleString()} ETB
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBidModalRow(null)}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSaveDisabled}
                        onClick={async () => {
                          const surveyListQuotes: SurveyListBidderQuoteItem[] =
                            bidEntryMode === 'itemized'
                              ? bidModalSurveyItems
                                  .map((item) => {
                                    const partAmountETB = Math.max(
                                      0,
                                      Number(bidItemPartQuotes[item.key] || 0)
                                    );
                                    const laborAmountETB = Math.max(
                                      0,
                                      Number(bidItemLaborQuotes[item.key] || 0)
                                    );
                                    return {
                                      category: item.category,
                                      index: item.index,
                                      itemName: item.itemName,
                                      partAmountETB,
                                      laborAmountETB,
                                      amountETB: partAmountETB + laborAmountETB,
                                    };
                                  })
                                  .filter(
                                    (q) =>
                                      Number.isFinite(q.amountETB) &&
                                      q.amountETB > 0
                                  )
                              : [];
                          const payload =
                            bidEntryMode === 'gross'
                              ? {
                                  garageId: bidModalRow.garageId,
                                  bidEntryMode: 'gross' as const,
                                  grossAmountETB: grossNum,
                                  partsCostETB: 0,
                                  laborCostETB: 0,
                                  completionDays: Number(bidCompletionDays),
                                  sealedEnvelopeRef: bidEnvRef,
                                  notes: bidNotes,
                                }
                              : bidEntryMode === 'itemized'
                              ? {
                                  garageId: bidModalRow.garageId,
                                  bidEntryMode: 'itemized' as const,
                                  partsCostETB: itemizedPartsSum,
                                  laborCostETB: itemizedLaborSum,
                                  completionDays: Number(bidCompletionDays),
                                  sealedEnvelopeRef: bidEnvRef,
                                  notes: bidNotes,
                                  surveyListQuotes,
                                }
                              : {
                                  garageId: bidModalRow.garageId,
                                  bidEntryMode: 'parts_and_labor' as const,
                                  partsCostETB: partsNum,
                                  laborCostETB: laborNum,
                                  completionDays: Number(bidCompletionDays),
                                  sealedEnvelopeRef: bidEnvRef,
                                  notes: bidNotes,
                                };
                          const ok = await runClaimAction(
                            bidModalRow.claim.referenceNumber,
                            'record_sealed_box_bid',
                            payload,
                            bidModalRow.isSurveyor && !canRecordOpenedBid
                              ? `Submitted sealed bid for ${bidModalRow.garageName}.`
                              : `Recorded opened physical sealed-box bid for ${bidModalRow.garageName}.`
                          );
                          if (ok) {
                            setBidModalRow(null);
                          }
                        }}
                        className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50"
                      >
                        {submitting
                          ? 'Saving...'
                          : bidModalRow.isSurveyor &&
                            !canRecordOpenedBid &&
                            bidModalRow.claim.bidCommittee?.recorderUserId !==
                              user.id
                          ? 'Submit Sealed Bid'
                          : bidModalRow.bid
                          ? 'Update Opened Physical Sealed-Box Bid'
                          : 'Record Opened Physical Sealed-Box Bid'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {sheetData && (
        <SurveyListBiddersModal
          open={true}
          data={sheetData}
          initialViewMode="form"
          onClose={() => setSheetModalClaim(null)}
        />
      )}
    </div>
  );
}
