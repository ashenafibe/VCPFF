import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Send,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { BranchInfo } from '../types/claim';
import {
  AssessmentPartyType,
  ClaimAssessmentRequestRecord,
  ExtendedClaimRecord,
  JointAssessmentMode,
  PortalUserPublic,
  SurveyorOption,
  ThirdPartyDamageCategory,
  ThirdPartyVehicleRequester,
} from '../types/portal';
import { ThirdPartyVehicleWorkflowPanel } from './ThirdPartyVehicleWorkflowPanel';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import { resolveAssessmentRequestSenderBranchName } from '../utils/preliminaryReportTitle';
import {
  isAuditorRole,
  isExecutiveDirectorRole,
  isInsuredNonDrivableAddisAbabaCase,
  isPreliminaryReportApproved,
  isRecoveryCenterSupervisorCandidate,
  isRecoveryCenterSurveyorCandidate,
} from '../utils/roleHelpers';

interface MultiAssessmentRequestsSectionProps {
  claim: ExtendedClaimRecord;
  user: PortalUserPublic;
  branches: BranchInfo[];
  garages: PortalUserPublic[];
  activeDealerGarages: PortalUserPublic[];
  surveyors: SurveyorOption[];
  canAddRequest: boolean;
  requireInvestigationForInsured?: boolean;
  canApproveRequests: boolean;
  canAssignSurveyors: boolean;
  canSubmitExtraPrelim: boolean;
  canApproveExtraPrelim: boolean;
  canPrepareWorkOrder: boolean;
  canAcceptSealedBids?: boolean;
  activeInvoiceRequestId: string;
  onOpenInvoiceWorkflow: (requestId: string) => void;
  onPrepareWorkOrderForRequest: (requestId: string) => void;
  onPrintAssessmentRequest?: (
    req: ClaimAssessmentRequestRecord,
    viewMode?: 'form' | 'pdf'
  ) => void;
  onDownloadAssessmentRequestPdf?: (req: ClaimAssessmentRequestRecord) => void;
  runAction: (
    action: string,
    payload?: Record<string, unknown>,
    successMessage?: string
  ) => Promise<boolean>;
}

const PARTY_OPTIONS: AssessmentPartyType[] = ['Insured', 'Third Party'];

export function getNormalizedAssessmentRequests(
  claim: ExtendedClaimRecord
): ClaimAssessmentRequestRecord[] {
  if (Array.isArray(claim.assessmentRequests) && claim.assessmentRequests.length > 0) {
    return claim.assessmentRequests;
  }
  if (claim.assessmentRequestStatus === 'None') {
    return [];
  }
  const partyType: AssessmentPartyType = claim.assessmentPartyType || 'Insured';
  return [
    {
      id: 'AR-1',
      sequenceNo: 1,
      partyType,
      damagedItemLabel:
        partyType === 'Third Party'
          ? 'Third Party Vehicle / Property #1'
          : 'Insured Vehicle',
      plateNumber: partyType === 'Insured' ? claim.form.plateNumber : undefined,
      ownerOrClaimantName:
        partyType === 'Insured'
          ? resolveInsuredNames(claim.form).bilingual || claim.form.insuredName
          : undefined,
      assessmentType:
        claim.assessmentType || claim.preliminaryReport?.assessmentType || 'Joint',
      jointAssessmentMode:
        claim.jointAssessmentMode || claim.preliminaryReport?.jointAssessmentMode,
      jointDealerId: claim.jointDealerId || claim.preliminaryReport?.jointDealerId,
      jointDealerName:
        claim.jointDealerName || claim.preliminaryReport?.jointDealerName,
      damageSummary: claim.investigationSummary,
      status: claim.assessmentRequestStatus,
      preparedByUserId: claim.assessmentRequestPreparedBy || '',
      preparedByName: 'Claim Adjuster',
      preparedByBranchId: claim.form.branchId,
      preparedByBranchName: claim.branchName,
      preparedAt: claim.assessmentRequestApprovedAt || '',
      approvedByUserId: claim.assessmentRequestApprovedByUserId,
      approvedByName: claim.assessmentRequestApprovedBy,
      approvedAt: claim.assessmentRequestApprovedAt,
      assignedSupervisorId: claim.assignedSupervisorId,
      assignedSupervisorUsername: claim.assignedSupervisorUsername,
      assignedSupervisorName: claim.assignedSupervisorName,
      assignedSupervisorAt: claim.assignedSupervisorAt,
      assignedSupervisorBy: claim.assignedSupervisorBy,
      assignedSurveyorId: claim.assignedSurveyorId,
      assignedSurveyorUsername: claim.assignedSurveyorUsername,
      assignedSurveyorName: claim.assignedSurveyorName,
      assignedSurveyorAt: claim.assignedSurveyorAt,
      assignedSurveyorBy: claim.assignedSurveyorBy,
      preliminaryReportStatus: claim.preliminaryReport
        ? isPreliminaryReportApproved(claim.preliminaryReport)
          ? 'Approved'
          : claim.preliminaryReport.approvalStatus === 'Rejected'
          ? 'Rejected'
          : 'Submitted'
        : 'Not Started',
      jointInvoiceGarageSelection: claim.jointInvoiceGarageSelection,
      jointInvoice: claim.jointInvoice,
      workOrderId: claim.workOrder?.id,
    },
  ];
}

export function MultiAssessmentRequestsSection({
  claim,
  user,
  branches,
  garages,
  activeDealerGarages,
  surveyors,
  canAddRequest,
  requireInvestigationForInsured = false,
  canApproveRequests,
  canAssignSurveyors,
  canSubmitExtraPrelim,
  canApproveExtraPrelim,
  canPrepareWorkOrder,
  canAcceptSealedBids = false,
  activeInvoiceRequestId,
  onOpenInvoiceWorkflow,
  onPrepareWorkOrderForRequest,
  onPrintAssessmentRequest,
  onDownloadAssessmentRequestPdf,
  runAction,
}: MultiAssessmentRequestsSectionProps) {
  const requests = useMemo(() => getNormalizedAssessmentRequests(claim), [claim]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [partyType, setPartyType] = useState<AssessmentPartyType>('Third Party');
  const [tpDamageCategory, setTpDamageCategory] =
    useState<ThirdPartyDamageCategory>('Vehicle');
  const [tpVehicleRequester, setTpVehicleRequester] = useState<
    ThirdPartyVehicleRequester | ''
  >('');
  const [damagedItemLabel, setDamagedItemLabel] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [ownerOrClaimantName, setOwnerOrClaimantName] = useState('');
  const [vehicleOrPropertyType, setVehicleOrPropertyType] = useState('');
  const [assessmentType, setAssessmentType] = useState<'Joint' | 'Non-Joint'>(
    'Non-Joint'
  );
  const [jointMode, setJointMode] =
    useState<JointAssessmentMode>('Invoice Assessment');
  const [dealerId, setDealerId] = useState('');
  const [damageSummary, setDamageSummary] = useState('');

  const isDrivableOffRoad =
    claim.form.drivableStatus === 'drivable' &&
    claim.accidentRoadContext === 'off_road';
  const policeTpDetails =
    claim.receivedPoliceReportFile?.accountableParty === 'Insured' &&
    claim.receivedPoliceReportFile.thirdPartyDamageDetails?.hasThirdPartyDamage
      ? claim.receivedPoliceReportFile.thirdPartyDamageDetails
      : isDrivableOffRoad &&
        claim.investigationReport?.accountableParty === 'Insured' &&
        claim.investigationReport.thirdPartyDamageDetails?.hasThirdPartyDamage
      ? claim.investigationReport.thirdPartyDamageDetails
      : undefined;

  const [returnTargetId, setReturnTargetId] = useState<string | null>(null);
  const [returnNotes, setReturnNotes] = useState<Record<string, string>>({});
  const [supervisorSelections, setSupervisorSelections] = useState<
    Record<string, string>
  >({});
  const [surveyorSelections, setSurveyorSelections] = useState<
    Record<string, string>
  >({});
  const [prelimNotes, setPrelimNotes] = useState<Record<string, string>>({});
  const [prelimRejectId, setPrelimRejectId] = useState<string | null>(null);

  const recoverySupervisors = useMemo(
    () =>
      surveyors.filter((s) =>
        isRecoveryCenterSupervisorCandidate({ ...s, portalType: 'staff' }, branches)
      ),
    [surveyors, branches]
  );
  const recoverySurveyors = useMemo(
    () =>
      surveyors.filter((s) =>
        isRecoveryCenterSurveyorCandidate({ ...s, portalType: 'staff' }, branches)
      ),
    [surveyors, branches]
  );
  const isExecutiveUser = isExecutiveDirectorRole(user.roles);
  const isHeadSurveyorUser = user.roles.includes('Surveyor Head');

  const insuredCount = requests.filter((r) => r.partyType === 'Insured').length;
  const thirdPartyCount = requests.filter(
    (r) => r.partyType === 'Third Party'
  ).length;
  const pendingCount = requests.filter(
    (r) => r.status === 'Pending Approval'
  ).length;

  const allWorkOrders = useMemo(() => {
    if (Array.isArray(claim.workOrders) && claim.workOrders.length > 0) {
      return claim.workOrders;
    }
    return claim.workOrder ? [claim.workOrder] : [];
  }, [claim.workOrders, claim.workOrder]);

  const resetForm = (nextParty: AssessmentPartyType = 'Third Party') => {
    setEditingRequestId(null);
    setPartyType(nextParty);
    setTpDamageCategory('Vehicle');
    setTpVehicleRequester('');
    setDamagedItemLabel('');
    setPlateNumber('');
    setOwnerOrClaimantName(
      nextParty === 'Insured'
        ? resolveInsuredNames(claim.form).bilingual || claim.form.insuredName
        : ''
    );
    setVehicleOrPropertyType('');
    setAssessmentType(nextParty === 'Insured' ? 'Joint' : 'Non-Joint');
    setJointMode('Invoice Assessment');
    setDealerId(activeDealerGarages[0]?.garageId || '');
    setDamageSummary('');
  };

  const openEditReturned = (req: ClaimAssessmentRequestRecord) => {
    setEditingRequestId(req.id);
    setPartyType(req.partyType);
    setTpDamageCategory(req.thirdPartyDamageCategory || 'Vehicle');
    setTpVehicleRequester(req.thirdPartyVehicleRequester || '');
    setDamagedItemLabel(req.damagedItemLabel);
    setPlateNumber(req.plateNumber || '');
    setOwnerOrClaimantName(req.ownerOrClaimantName || '');
    setVehicleOrPropertyType(req.vehicleOrPropertyType || '');
    setAssessmentType(req.assessmentType);
    setJointMode(req.jointAssessmentMode || 'Invoice Assessment');
    setDealerId(req.jointDealerId || activeDealerGarages[0]?.garageId || '');
    setDamageSummary(req.damageSummary || '');
    setShowAddForm(true);
  };

  const handleSubmitForm = async () => {
    const ok = await runAction(
      'request_assessment',
      {
        ...(editingRequestId ? { requestId: editingRequestId } : { addNew: true }),
        partyType,
        ...(partyType === 'Third Party'
          ? {
              thirdPartyDamageCategory: tpDamageCategory,
              ...(tpDamageCategory === 'Vehicle' && tpVehicleRequester
                ? { thirdPartyVehicleRequester: tpVehicleRequester }
                : {}),
            }
          : {}),
        damagedItemLabel: damagedItemLabel.trim(),
        plateNumber: plateNumber.trim(),
        ownerOrClaimantName: ownerOrClaimantName.trim(),
        vehicleOrPropertyType: vehicleOrPropertyType.trim(),
        damageSummary: damageSummary.trim(),
        assessmentType,
        ...(assessmentType === 'Joint'
          ? {
              jointAssessmentMode: jointMode,
              ...(jointMode === 'Dealer Joint Assessment'
                ? { jointDealerId: dealerId }
                : {}),
            }
          : {}),
      },
      editingRequestId
        ? `Assessment Request ${editingRequestId} resubmitted for Claim Manager approval.`
        : `Additional ${partyType} Assessment Request submitted for Claim Manager approval.`
    );
    if (ok) {
      setShowAddForm(false);
      resetForm('Third Party');
    }
  };

  if (requests.length === 0 && !canAddRequest) {
    return null;
  }

  return (
    <div className="w-full rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <ClipboardList className="h-4 w-4 text-emerald-800 shrink-0" />
            <p className="text-xs font-semibold text-slate-900">
              All Assessment Requests — Insured &amp; Third Party ({requests.length})
            </p>
            {insuredCount > 0 && (
              <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                {insuredCount} Insured
              </span>
            )}
            {thirdPartyCount > 0 && (
              <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900">
                {thirdPartyCount} Third Party
              </span>
            )}
            {pendingCount > 0 && (
              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                {pendingCount} Pending Approval
              </span>
            )}
            {(() => {
              const headerBranchName = requests[0]
                ? resolveAssessmentRequestSenderBranchName(
                    claim,
                    requests[0],
                    branches
                  )
                : branches.find((b) => b.id === user.branchId)?.name ||
                  claim.branchName;
              return headerBranchName ? (
                <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-900">
                  Requester Branch: {headerBranchName}
                </span>
              ) : null;
            })()}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Add multiple assessment requests whenever an accident damages more than one Insured unit or Third Party vehicle / property.
          </p>
        </div>

        {canAddRequest && requests.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (showAddForm) {
                setShowAddForm(false);
                setEditingRequestId(null);
              } else {
                resetForm('Third Party');
                setShowAddForm(true);
              }
            }}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-800 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50 whitespace-nowrap shrink-0"
          >
            {showAddForm ? (
              <>
                <X className="h-3.5 w-3.5" />
                Cancel
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Add Assessment Request
              </>
            )}
          </button>
        )}
      </div>

      {showAddForm && canAddRequest && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5">
          <p className="text-[11px] font-semibold text-emerald-950">
            {editingRequestId
              ? `Edit & Resubmit Assessment Request (${editingRequestId})`
              : 'New Additional Assessment Request (Insured / Third Party)'}
          </p>

          {policeTpDetails && (
            <div className="rounded border border-amber-200 bg-amber-50/80 p-2 space-y-1.5">
              <p className="text-[10px] font-semibold text-amber-950">
                Quick-Fill from Police Report (Accountable: Insured · Third-Party Damages Available):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {policeTpDetails.vehicles.map((veh, vIdx) => (
                  <button
                    key={veh.id}
                    type="button"
                    onClick={() => {
                      setPartyType('Third Party');
                      setTpDamageCategory('Vehicle');
                      setDamagedItemLabel(
                        `Third Party Vehicle #${vIdx + 1}${veh.vehicleType ? ` (${veh.vehicleType})` : ''}`
                      );
                      setPlateNumber(veh.plateNumber);
                      setOwnerOrClaimantName(veh.ownerName || '');
                      setVehicleOrPropertyType(veh.vehicleType || '');
                      setAssessmentType('Non-Joint');
                    }}
                    className="rounded border border-sky-300 bg-white px-2 py-1 text-[10px] font-medium text-sky-900 hover:bg-sky-50"
                  >
                    TP Vehicle: {veh.plateNumber}
                    {veh.ownerName ? ` (${veh.ownerName})` : ''}
                  </button>
                ))}
                {policeTpDetails.properties.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => {
                      setPartyType('Third Party');
                      setTpDamageCategory('Property');
                      setTpVehicleRequester('');
                      setDamagedItemLabel(prop.propertyName);
                      setPlateNumber('');
                      setOwnerOrClaimantName(prop.ownerName || '');
                      setVehicleOrPropertyType(prop.propertyName);
                      setAssessmentType('Non-Joint');
                    }}
                    className="rounded border border-amber-300 bg-white px-2 py-1 text-[10px] font-medium text-amber-950 hover:bg-amber-100/60"
                  >
                    TP Property: {prop.propertyName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <span className="block text-[11px] font-medium text-slate-700">
                Party Type <span className="text-rose-600">*</span>
              </span>
              <div
                role="radiogroup"
                aria-label="Additional assessment party type"
                className="mt-1 grid grid-cols-2 gap-1.5"
              >
                {PARTY_OPTIONS.map((opt) => {
                  const active = partyType === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setPartyType(opt);
                        if (opt === 'Insured' && !ownerOrClaimantName.trim()) {
                          setOwnerOrClaimantName(
                            resolveInsuredNames(claim.form).bilingual ||
                              claim.form.insuredName
                          );
                        }
                        if (opt === 'Insured') {
                          setAssessmentType('Joint');
                          setJointMode('Invoice Assessment');
                        }
                      }}
                      className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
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
              {requireInvestigationForInsured && partyType === 'Insured' && (
                <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                  For non-drivable claims, an approved Investigation Report is required for Insured requests. Switch to Third Party to submit after the Police Report.
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Damaged Vehicle / Property Label{' '}
                <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                maxLength={140}
                value={damagedItemLabel}
                onChange={(e) => setDamagedItemLabel(e.target.value)}
                placeholder={
                  partyType === 'Insured'
                    ? `e.g. Insured Trailer #${insuredCount + 1}`
                    : `e.g. Third Party Vehicle #${thirdPartyCount + 1}`
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Plate No. (if vehicle)
              </label>
              <input
                type="text"
                maxLength={40}
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="e.g. AA-2-B45120"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Owner / Claimant Name
              </label>
              <input
                type="text"
                maxLength={140}
                value={ownerOrClaimantName}
                onChange={(e) => setOwnerOrClaimantName(e.target.value)}
                placeholder={
                  partyType === 'Insured'
                    ? resolveInsuredNames(claim.form).bilingual ||
                      claim.form.insuredName
                    : 'Third party owner or property holder'
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Assessment Type <span className="text-rose-600">*</span>
              </label>
              <select
                value={assessmentType}
                onChange={(e) =>
                  setAssessmentType(e.target.value as 'Joint' | 'Non-Joint')
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              >
                <option value="Joint">Joint Assessment</option>
                <option value="Non-Joint">Non-Joint Assessment</option>
              </select>
            </div>

            {assessmentType === 'Joint' ? (
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  Joint Assessment Option <span className="text-rose-600">*</span>
                </label>
                <select
                  value={jointMode}
                  onChange={(e) =>
                    setJointMode(e.target.value as JointAssessmentMode)
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                >
                  <option value="Invoice Assessment">Invoice Assessment</option>
                  <option value="Dealer Joint Assessment">
                    Joint Assessment with Registered Dealer
                  </option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  Vehicle / Property Type
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={vehicleOrPropertyType}
                  onChange={(e) => setVehicleOrPropertyType(e.target.value)}
                  placeholder="e.g. Sedan, Truck, Shop Front"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            )}
          </div>

          {assessmentType === 'Joint' &&
            jointMode === 'Dealer Joint Assessment' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-700">
                  Select Authorized Dealer <span className="text-rose-600">*</span>
                </label>
                {activeDealerGarages.length === 0 ? (
                  <p className="mt-1 rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                    No active Authorized Dealers registered yet. Switch to Invoice Assessment or register a dealer first.
                  </p>
                ) : (
                  <select
                    value={dealerId}
                    onChange={(e) => setDealerId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="">-- Select Authorized Dealer --</option>
                    {activeDealerGarages.map((dealer) => (
                      <option key={dealer.id} value={dealer.garageId}>
                        {dealer.garageName || dealer.fullName}
                        {dealer.garageLocation ? ` · ${dealer.garageLocation}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

          {partyType === 'Third Party' && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 rounded border border-sky-200 bg-white p-2.5">
              <div>
                <span className="block text-[11px] font-medium text-slate-700">
                  Third-Party Damage Category <span className="text-rose-600">*</span>
                </span>
                <div className="mt-1 grid grid-cols-3 gap-1.5">
                  {(['Vehicle', 'Property', 'Injury'] as ThirdPartyDamageCategory[]).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setTpDamageCategory(cat);
                          if (cat !== 'Vehicle') setTpVehicleRequester('');
                        }}
                        className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                          tpDamageCategory === cat
                            ? 'border-sky-800 bg-sky-50 text-sky-900 font-semibold'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>
              </div>

              {tpDamageCategory === 'Vehicle' && (
                <div>
                  <span className="block text-[11px] font-medium text-slate-700">
                    Who is the Requester? (Third-Party Vehicle){' '}
                    <span className="text-rose-600">*</span>
                  </span>
                  <div className="mt-1 grid grid-cols-2 gap-1.5">
                    {(['Owner', 'Insurance'] as ThirdPartyVehicleRequester[]).map(
                      (reqSide) => (
                        <button
                          key={reqSide}
                          type="button"
                          onClick={() => setTpVehicleRequester(reqSide)}
                          className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            tpVehicleRequester === reqSide
                              ? 'border-sky-800 bg-sky-50 text-sky-900 font-semibold'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {reqSide}
                        </button>
                      )
                    )}
                  </div>
                  <p className="mt-1 text-[10px] text-slate-600">
                    {tpVehicleRequester === 'Owner'
                      ? 'Owner: Survey Supervisor -> Prelim Report -> 2/3 or 3/2 Bidders -> Sealed Quotes -> Bid Analysis -> Direct Payment.'
                      : tpVehicleRequester === 'Insurance'
                      ? 'Insurance: Assessment Evaluation -> Branch Survey Supervisor -> Surveyor Check -> Supervisor Approve -> Direct Payment.'
                      : 'Select Owner or Insurance to route this Third-Party Vehicle assessment.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {partyType === 'Insured' &&
            assessmentType === 'Joint' &&
            jointMode === 'Invoice Assessment' && (
              <p className="rounded border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] text-emerald-900">
                Flow: Approved Preliminary Report → Claimant approves &amp; selects Dealer / Registered Garage → Adjuster attaches invoice → Surveyor accepts or rejects → Supervisor approves or rejects → Prepare Work Order.
              </p>
            )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={500}
              value={damageSummary}
              onChange={(e) => setDamageSummary(e.target.value)}
              placeholder="Brief description of damage to this vehicle or property (optional)..."
              className="min-w-[220px] flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
            />
            {onPrintAssessmentRequest && (
              <button
                type="button"
                onClick={() => {
                  const selectedDealerName =
                    activeDealerGarages.find((d) => d.garageId === dealerId)
                      ?.garageName ||
                    activeDealerGarages.find((d) => d.garageId === dealerId)
                      ?.fullName;
                  onPrintAssessmentRequest(
                    {
                      id: editingRequestId || `PREVIEW-${requests.length + 1}`,
                      sequenceNo: requests.length + 1,
                      partyType,
                      ...(partyType === 'Third Party'
                        ? {
                            thirdPartyDamageCategory: tpDamageCategory,
                            ...(tpDamageCategory === 'Vehicle' &&
                            tpVehicleRequester
                              ? {
                                  thirdPartyVehicleRequester:
                                    tpVehicleRequester,
                                }
                              : {}),
                          }
                        : {}),
                      damagedItemLabel:
                        damagedItemLabel.trim() || `${partyType} Item`,
                      ...(plateNumber.trim()
                        ? { plateNumber: plateNumber.trim() }
                        : {}),
                      ...(ownerOrClaimantName.trim()
                        ? { ownerOrClaimantName: ownerOrClaimantName.trim() }
                        : {}),
                      ...(vehicleOrPropertyType.trim()
                        ? {
                            vehicleOrPropertyType: vehicleOrPropertyType.trim(),
                          }
                        : {}),
                      ...(damageSummary.trim()
                        ? { damageSummary: damageSummary.trim() }
                        : {}),
                      assessmentType,
                      ...(assessmentType === 'Joint'
                        ? {
                            jointAssessmentMode: jointMode,
                            ...(jointMode === 'Dealer Joint Assessment' &&
                            dealerId
                              ? {
                                  jointDealerId: dealerId,
                                  jointDealerName: selectedDealerName,
                                }
                              : {}),
                          }
                        : {}),
                      status: 'Pending Approval',
                      preparedByUserId: user.id,
                      preparedByName: user.fullName,
                      preparedAt: new Date().toISOString(),
                    },
                    'form'
                  );
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Preview
              </button>
            )}
            <button
              type="button"
              disabled={
                !damagedItemLabel.trim() ||
                (requireInvestigationForInsured && partyType === 'Insured') ||
                (partyType === 'Third Party' &&
                  tpDamageCategory === 'Vehicle' &&
                  !tpVehicleRequester) ||
                (assessmentType === 'Joint' &&
                  jointMode === 'Dealer Joint Assessment' &&
                  !dealerId)
              }
              onClick={handleSubmitForm}
              className="rounded-md bg-[var(--mcms-btn-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {editingRequestId
                ? 'Resubmit Request'
                : 'Submit Additional Request'}
            </button>
          </div>
        </div>
      )}

      {requests.length > 0 && (
        <div className="space-y-2">
          {requests.map((req, idx) => {
            const isPrimary = idx === 0;
            const sodBlocked = req.preparedByUserId === user.id;
            const prelimStatus = isPrimary
              ? claim.preliminaryReport
                ? isPreliminaryReportApproved(claim.preliminaryReport)
                  ? 'Approved'
                  : claim.preliminaryReport.approvalStatus === 'Rejected'
                  ? 'Rejected'
                  : 'Submitted'
                : 'Not Started'
              : req.preliminaryReportStatus || 'Not Started';
            const isInsuredInvoice =
              req.partyType === 'Insured' &&
              req.assessmentType === 'Joint' &&
              req.jointAssessmentMode === 'Invoice Assessment';
            const linkedSelection = isPrimary
              ? claim.jointInvoiceGarageSelection || req.jointInvoiceGarageSelection
              : req.jointInvoiceGarageSelection;
            const linkedInvoice = isPrimary
              ? claim.jointInvoice || req.jointInvoice
              : req.jointInvoice;
            const linkedWo = isPrimary
              ? claim.workOrder
              : allWorkOrders.find(
                  (w) =>
                    w.assessmentRequestId === req.id ||
                    (req.workOrderId && w.id === req.workOrderId)
                );
            const isAddisRecoveryReq = isInsuredNonDrivableAddisAbabaCase(
              claim,
              req.partyType
            );
            const selectedSupervisorId =
              supervisorSelections[req.id] ?? req.assignedSupervisorId ?? '';
            const reqSelectableSurveyors = isAddisRecoveryReq
              ? recoverySurveyors
              : surveyors;
            const selectedSurveyorId =
              surveyorSelections[req.id] ?? req.assignedSurveyorId ?? '';
            const isTpVehicleReq =
              req.partyType === 'Third Party' &&
              req.thirdPartyDamageCategory === 'Vehicle';
            const isInvoiceFocused = activeInvoiceRequestId === req.id;

            return (
              <div
                key={req.id}
                className={`rounded-md border p-2.5 text-[11px] space-y-2 ${
                  isInvoiceFocused && isInsuredInvoice
                    ? 'border-emerald-400 bg-emerald-50/30'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-900">
                        {req.id}
                      </span>
                      <span
                        className={
                          req.partyType === 'Insured'
                            ? 'rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900'
                            : 'rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900'
                        }
                      >
                        {req.partyType}
                      </span>
                      {req.thirdPartyDamageCategory && (
                        <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-800">
                          {req.thirdPartyDamageCategory}
                        </span>
                      )}
                      {req.thirdPartyVehicleRequester ? (
                        <span className="rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-950">
                          Beneficiary: {req.thirdPartyVehicleRequester}
                        </span>
                      ) : req.partyType === 'Insured' ? (
                        <span className="rounded border border-emerald-200 bg-emerald-50/70 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-950">
                          Beneficiary: Insured
                        </span>
                      ) : (
                        <span className="rounded border border-sky-200 bg-sky-50/70 px-1.5 py-0.5 text-[10px] font-semibold text-sky-950">
                          Beneficiary: Owner
                        </span>
                      )}
                      {isPrimary && (
                        <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          Primary
                        </span>
                      )}
                      <span className="font-semibold text-slate-900">
                        {req.damagedItemLabel}
                      </span>
                      {req.plateNumber && (
                        <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800">
                          {req.plateNumber}
                        </span>
                      )}
                      {(() => {
                        const senderBranchName =
                          resolveAssessmentRequestSenderBranchName(
                            claim,
                            req,
                            branches
                          );
                        const senderBranchAmharic =
                          req.preparedByBranchAmharicName?.trim() ||
                          branches
                            .find((b) => b.id === req.preparedByBranchId)
                            ?.amharicName?.trim() ||
                          '';
                        return senderBranchName ? (
                          <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-900">
                            Requester Branch: {senderBranchName}
                            {senderBranchAmharic
                              ? ` (${senderBranchAmharic})`
                              : ''}
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <p className="text-slate-600">
                      Type: <strong className="text-slate-800">{req.assessmentType}</strong>
                      {req.assessmentType === 'Joint' && req.jointAssessmentMode
                        ? ` · ${req.jointAssessmentMode}${req.jointDealerName ? ` (${req.jointDealerName})` : ''}`
                        : ''}
                      {req.ownerOrClaimantName
                        ? ` · Owner/Claimant: ${req.ownerOrClaimantName}`
                        : ''}
                      {req.vehicleOrPropertyType
                        ? ` · ${req.vehicleOrPropertyType}`
                        : ''}
                    </p>
                    {req.damageSummary && (
                      <p className="text-slate-600">{req.damageSummary}</p>
                    )}
                    <p className="text-[10px] text-slate-500">
                      Prepared by {req.preparedByName}
                      {req.preparedAt ? ` (${req.preparedAt})` : ''}
                      {req.approvedByName
                        ? ` · Approved by ${req.approvedByName}${req.approvedAt ? ` (${req.approvedAt})` : ''}`
                        : ''}
                      {req.assignedSupervisorName
                        ? ` · Recovery Supervisor: ${req.assignedSupervisorName}`
                        : ''}
                      {req.assignedSurveyorName
                        ? ` · Surveyor: ${req.assignedSurveyorName}`
                        : ''}
                      {req.status === 'Approved'
                        ? ` · Preliminary: ${prelimStatus}`
                        : ''}
                    </p>
                    {req.status === 'Returned' && req.returnReason && (
                      <p className="text-rose-700">
                        Return reason: {req.returnReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        req.status === 'Approved'
                          ? 'bg-emerald-100 text-emerald-900'
                          : req.status === 'Returned'
                          ? 'bg-rose-100 text-rose-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {req.status}
                    </span>

                    {linkedWo && (
                      <span className="rounded border border-emerald-300 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-900">
                        {linkedWo.id} · {linkedWo.status}
                      </span>
                    )}

                    {onPrintAssessmentRequest && (() => {
                      const benLabel =
                        req.partyType === 'Third Party'
                          ? req.thirdPartyVehicleRequester || 'Owner'
                          : 'Insured';
                      const shortDesc = req.damagedItemLabel
                        ? `${req.damagedItemLabel} · ${benLabel}`
                        : benLabel;
                      return (
                        <>
                          <button
                            type="button"
                            title={`${req.status === 'Approved' ? 'Print' : 'Preview'} ${req.id}: ${shortDesc}`}
                            onClick={() => onPrintAssessmentRequest(req, 'form')}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Printer className="h-3 w-3" />
                            {req.status === 'Approved'
                              ? `Print (${benLabel})`
                              : `Preview (${benLabel})`}
                          </button>
                          {onDownloadAssessmentRequestPdf && (
                            <button
                              type="button"
                              title={`Download PDF for ${req.id}: ${shortDesc}`}
                              onClick={() => onDownloadAssessmentRequestPdf(req)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                            >
                              <Download className="h-3 w-3" />
                              PDF
                            </button>
                          )}
                        </>
                      );
                    })()}

                    {req.status === 'Returned' && canAddRequest && (
                      <button
                        type="button"
                        onClick={() => openEditReturned(req)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Edit &amp; Resubmit
                      </button>
                    )}

                    {req.status === 'Pending Approval' && canApproveRequests && (
                      <>
                        <button
                          type="button"
                          disabled={sodBlocked}
                          title={
                            sodBlocked
                              ? 'Separation of duties: preparer cannot approve their own request'
                              : undefined
                          }
                          onClick={() =>
                            runAction(
                              'approve_assessment',
                              { requestId: req.id },
                              `Approved ${req.partyType} Assessment Request ${req.id}.`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded bg-[var(--mcms-btn-bg)] px-2.5 py-1 text-[10px] font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReturnTargetId(
                              returnTargetId === req.id ? null : req.id
                            )
                          }
                          className="rounded border border-rose-300 bg-white px-2 py-1 text-[10px] font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Return
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {returnTargetId === req.id && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
                    <input
                      type="text"
                      maxLength={400}
                      value={returnNotes[req.id] || ''}
                      onChange={(e) =>
                        setReturnNotes((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      placeholder="Reason for returning this Assessment Request..."
                      className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] focus:border-emerald-800 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!(returnNotes[req.id] || '').trim()}
                      onClick={async () => {
                        const ok = await runAction(
                          'return_assessment_request',
                          {
                            requestId: req.id,
                            reason: (returnNotes[req.id] || '').trim(),
                          },
                          `Returned Assessment Request ${req.id}.`
                        );
                        if (ok) {
                          setReturnTargetId(null);
                        }
                      }}
                      className="rounded bg-rose-700 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                    >
                      Confirm Return
                    </button>
                  </div>
                )}

                {isTpVehicleReq && (
                  <ThirdPartyVehicleWorkflowPanel
                    claim={claim}
                    request={req}
                    user={user}
                    branches={branches}
                    garages={garages}
                    surveyors={surveyors}
                    canAssignSurveyors={canAssignSurveyors}
                    canAcceptSealedBids={canAcceptSealedBids}
                    onRunAction={runAction}
                  />
                )}

                {req.status === 'Approved' && !isTpVehicleReq && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {!isPrimary &&
                        isAddisRecoveryReq &&
                        (isHeadSurveyorUser || isExecutiveUser) &&
                        !isAuditorRole(user.roles) && (
                          <div className="inline-flex flex-wrap items-center gap-1.5">
                            <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                            <select
                              value={selectedSupervisorId}
                              onChange={(e) =>
                                setSupervisorSelections((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 focus:border-emerald-800 focus:outline-none"
                            >
                              <option value="">
                                {recoverySupervisors.length === 0
                                  ? 'No Recovery Center Supervisor...'
                                  : 'Assign Recovery Supervisor...'}
                              </option>
                              {recoverySupervisors.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.fullName}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={
                                !selectedSupervisorId ||
                                selectedSupervisorId === req.assignedSupervisorId
                              }
                              onClick={() =>
                                runAction(
                                  'assign_supervisor',
                                  {
                                    requestId: req.id,
                                    supervisorUserId: selectedSupervisorId,
                                  },
                                  `Recovery Center Supervisor assigned to ${req.id}.`
                                )
                              }
                              className="rounded border border-emerald-800 bg-white px-2 py-1 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {req.assignedSupervisorId ? 'Reassign Sup.' : 'Assign Sup.'}
                            </button>
                          </div>
                        )}

                      {canAssignSurveyors &&
                        !isPrimary &&
                        (!isAddisRecoveryReq ||
                          (Boolean(req.assignedSupervisorId) &&
                            (user.id === req.assignedSupervisorId ||
                              isExecutiveUser))) &&
                        reqSelectableSurveyors.length > 0 && (
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5 text-slate-600" />
                          <select
                            value={selectedSurveyorId}
                            onChange={(e) =>
                              setSurveyorSelections((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 focus:border-emerald-800 focus:outline-none"
                          >
                            <option value="">
                              {isAddisRecoveryReq
                                ? 'Assign Recovery Surveyor...'
                                : 'Assign Surveyor...'}
                            </option>
                            {reqSelectableSurveyors.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.fullName}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={
                              !selectedSurveyorId ||
                              selectedSurveyorId === req.assignedSurveyorId
                            }
                            onClick={() =>
                              runAction(
                                'assign_surveyor',
                                {
                                  requestId: req.id,
                                  surveyorUserId: selectedSurveyorId,
                                },
                                `Surveyor assigned to ${req.id}.`
                              )
                            }
                            className="rounded border border-emerald-800 bg-white px-2 py-1 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {req.assignedSurveyorId ? 'Reassign' : 'Assign'}
                          </button>
                        </div>
                      )}

                      {!isPrimary && isAddisRecoveryReq && !req.assignedSupervisorId && (
                        <span className="text-[10px] font-medium text-amber-800">
                          Sent to Head Surveyor · Awaiting Recovery Center Supervisor assignment
                        </span>
                      )}

                      {!isPrimary && (
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          {(prelimStatus === 'Not Started' ||
                            prelimStatus === 'Rejected') &&
                            canSubmitExtraPrelim && (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    'update_assessment_request_prelim',
                                    {
                                      requestId: req.id,
                                      status: 'Submitted',
                                      note: (prelimNotes[req.id] || '').trim(),
                                    },
                                    `Preliminary report marked submitted for ${req.id}.`
                                  )
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800 hover:bg-slate-100"
                              >
                                Submit Prelim Report
                              </button>
                            )}
                          {prelimStatus === 'Submitted' &&
                            canApproveExtraPrelim && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAction(
                                      'update_assessment_request_prelim',
                                      {
                                        requestId: req.id,
                                        status: 'Approved',
                                        note: (prelimNotes[req.id] || '').trim(),
                                      },
                                      `Preliminary report approved for ${req.id}.`
                                    )
                                  }
                                  className="rounded bg-emerald-800 px-2 py-1 text-[10px] font-semibold text-white hover:bg-emerald-900"
                                >
                                  Approve Prelim
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrelimRejectId(
                                      prelimRejectId === req.id ? null : req.id
                                    )
                                  }
                                  className="rounded border border-rose-300 bg-white px-2 py-1 text-[10px] font-medium text-rose-700 hover:bg-rose-50"
                                >
                                  Reject Prelim
                                </button>
                              </>
                            )}
                          {req.preliminaryReportNote && (
                            <span className="text-[10px] text-slate-600">
                              Prelim note: {req.preliminaryReportNote}
                            </span>
                          )}
                          {(prelimStatus === 'Submitted' ||
                            prelimStatus === 'Approved') && (
                            <>
                              {req.sentToClientAt && (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    req.clientFeedbackStatus === 'Approved'
                                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                                      : req.clientFeedbackStatus ===
                                        'Reassessment Requested'
                                      ? 'bg-rose-50 text-rose-900 border border-rose-200'
                                      : 'bg-sky-50 text-sky-900 border border-sky-200'
                                  }`}
                                >
                                  Client:{' '}
                                  {req.clientFeedbackStatus || 'Sent · Pending Review'}
                                </span>
                              )}
                              {!isAuditorRole(user.roles) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAction(
                                      'send_assessment_report_to_client',
                                      {
                                        reportKind: 'request_preliminary',
                                        assessmentRequestId: req.id,
                                      },
                                      `Assessment report ${req.id} sent to Client Portal.`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-sky-700 bg-white px-2 py-1 text-[10px] font-semibold text-sky-900 hover:bg-sky-50"
                                >
                                  <Send className="h-2.5 w-2.5" />
                                  {req.sentToClientAt
                                    ? 'Resend to Client'
                                    : 'Send to Client'}
                                </button>
                              )}
                            </>
                          )}
                          {req.clientFeedbackNote && (
                            <span className="text-[10px] text-slate-600">
                              Client note: “{req.clientFeedbackNote}”
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isInsuredInvoice && prelimStatus === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => onOpenInvoiceWorkflow(req.id)}
                          className="inline-flex items-center gap-1 rounded border border-emerald-700 bg-white px-2.5 py-1 text-[10px] font-semibold text-emerald-900 hover:bg-emerald-50"
                        >
                          <FileText className="h-3 w-3" />
                          {linkedInvoice
                            ? `Invoice: ${linkedInvoice.status === 'Surveyor Verified' ? 'Surveyor Accepted' : linkedInvoice.status}`
                            : linkedSelection?.claimantApproved
                            ? `Attach Invoice (${linkedSelection.garageName})`
                            : 'Select Dealer / Garage'}
                        </button>
                      )}
                      {canPrepareWorkOrder &&
                        !linkedWo &&
                        (!isInsuredInvoice || linkedInvoice?.status === 'Approved') && (
                          <button
                            type="button"
                            onClick={() => onPrepareWorkOrderForRequest(req.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            <Wrench className="h-3 w-3" />
                            Prepare Work Order
                          </button>
                        )}
                    </div>
                  </div>
                )}

                {prelimRejectId === req.id && !isTpVehicleReq && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2">
                    <input
                      type="text"
                      maxLength={400}
                      value={prelimNotes[req.id] || ''}
                      onChange={(e) =>
                        setPrelimNotes((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      placeholder="Reason for rejecting Preliminary Report..."
                      className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] focus:border-emerald-800 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!(prelimNotes[req.id] || '').trim()}
                      onClick={async () => {
                        const ok = await runAction(
                          'update_assessment_request_prelim',
                          {
                            requestId: req.id,
                            status: 'Rejected',
                            note: (prelimNotes[req.id] || '').trim(),
                          },
                          `Preliminary report rejected for ${req.id}.`
                        );
                        if (ok) {
                          setPrelimRejectId(null);
                        }
                      }}
                      className="rounded bg-rose-700 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                    >
                      Confirm Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
