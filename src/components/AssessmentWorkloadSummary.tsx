import { Fragment, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  ExternalLink,
  FileCheck2,
  Minus,
  Plus,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { BranchInfo } from '../types/claim';
import type {
  ClaimAssessmentRequestRecord,
  ExtendedClaimRecord,
  PortalUserPublic,
  SurveyorOption,
} from '../types/portal';
import { resolveInsuredNames } from '../utils/insuredNameHelpers';
import {
  isPreliminaryReportApproved,
  isRecoveryDirectorRole,
} from '../utils/roleHelpers';
import { getNormalizedAssessmentRequests } from './MultiAssessmentRequestsSection';

interface AssessmentWorkloadSummaryProps {
  claims: ExtendedClaimRecord[];
  user: PortalUserPublic;
  surveyors: SurveyorOption[];
  branches: BranchInfo[];
  onSelectClaim: (claimRef: string) => void;
}

interface WorkloadRequestItem {
  claimRef: string;
  claimNumber?: string;
  claimStatus: string;
  insuredName: string;
  plateNumber: string;
  branchName: string;
  requestId: string;
  sequenceNo: number;
  partyType: ClaimAssessmentRequestRecord['partyType'];
  damagedItemLabel: string;
  assessmentType: ClaimAssessmentRequestRecord['assessmentType'];
  requestStatus: ClaimAssessmentRequestRecord['status'];
  supervisorId?: string;
  supervisorName?: string;
  surveyorId?: string;
  surveyorName?: string;
  hasReport: boolean;
  reportApproved: boolean;
  reportStatusLabel: string;
}

interface PersonWorkloadBucket {
  id: string;
  name: string;
  username?: string;
  branchName?: string;
  requests: WorkloadRequestItem[];
  assignedCount: number;
  submittedCount: number;
  reportsCount: number;
  approvedReportsCount: number;
  pendingCount: number;
}

function getBranchLabel(branchId: string | undefined, branches: BranchInfo[]): string {
  if (!branchId) return '—';
  return branches.find((b) => b.id === branchId)?.name || branchId;
}

export function AssessmentWorkloadSummary({
  claims,
  user,
  surveyors,
  branches,
  onSelectClaim,
}: AssessmentWorkloadSummaryProps) {
  const canViewSupervisorWorkload =
    user.portalType === 'staff' &&
    (user.roles.includes('Surveyor Head') || isRecoveryDirectorRole(user.roles));
  const canViewSurveyorWorkload =
    user.portalType === 'staff' &&
    (user.roles.includes('Surveyor Supervisor') ||
      user.roles.includes('Surveyor Head'));

  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string | null>(
    null
  );
  const [selectedSurveyorId, setSelectedSurveyorId] = useState<string | null>(null);
  const [isSurveyorSectionOpen, setIsSurveyorSectionOpen] = useState(true);
  const [expandedSurveyorIds, setExpandedSurveyorIds] = useState<
    Record<string, boolean>
  >({});

  const { supervisorBuckets, surveyorBuckets, unassignedRequestsCount } =
    useMemo(() => {
      const supMap = new Map<string, PersonWorkloadBucket>();
      const survMap = new Map<string, PersonWorkloadBucket>();
      let unassigned = 0;

      for (const s of surveyors) {
        if (s.roles.includes('Surveyor Supervisor')) {
          supMap.set(s.id, {
            id: s.id,
            name: s.fullName,
            username: s.username,
            branchName: getBranchLabel(s.branchId, branches),
            requests: [],
            assignedCount: 0,
            submittedCount: 0,
            reportsCount: 0,
            approvedReportsCount: 0,
            pendingCount: 0,
          });
        }
        if (s.roles.includes('Surveyor')) {
          survMap.set(s.id, {
            id: s.id,
            name: s.fullName,
            username: s.username,
            branchName: getBranchLabel(s.branchId, branches),
            requests: [],
            assignedCount: 0,
            submittedCount: 0,
            reportsCount: 0,
            approvedReportsCount: 0,
            pendingCount: 0,
          });
        }
      }

      for (const claim of claims) {
        const normalized = getNormalizedAssessmentRequests(claim);
        for (const req of normalized) {
          const isPrimary = req.sequenceNo === 1;
          const supervisorId =
            req.assignedSupervisorId ||
            (isPrimary ? claim.assignedSupervisorId : undefined);
          const supervisorName =
            req.assignedSupervisorName ||
            (isPrimary ? claim.assignedSupervisorName : undefined);
          const supervisorUsername =
            req.assignedSupervisorUsername ||
            (isPrimary ? claim.assignedSupervisorUsername : undefined);

          const surveyorId =
            req.assignedSurveyorId ||
            (isPrimary ? claim.assignedSurveyorId : undefined);
          const surveyorName =
            req.assignedSurveyorName ||
            (isPrimary ? claim.assignedSurveyorName : undefined);
          const surveyorUsername =
            req.assignedSurveyorUsername ||
            (isPrimary ? claim.assignedSurveyorUsername : undefined);

          const hasPrelim = isPrimary
            ? Boolean(claim.preliminaryReport) ||
              req.preliminaryReportStatus === 'Submitted' ||
              req.preliminaryReportStatus === 'Approved'
            : req.preliminaryReportStatus === 'Submitted' ||
              req.preliminaryReportStatus === 'Approved';
          const hasFinal = isPrimary ? Boolean(claim.surveyorReportSummary) : false;
          const hasReport = hasPrelim || hasFinal;
          const reportApproved = isPrimary
            ? isPreliminaryReportApproved(claim.preliminaryReport) ||
              req.preliminaryReportStatus === 'Approved' ||
              hasFinal
            : req.preliminaryReportStatus === 'Approved';
          const reportStatusLabel = reportApproved
            ? 'Report Approved'
            : hasReport
            ? 'Report Submitted'
            : req.preliminaryReportStatus === 'Rejected'
            ? 'Report Returned'
            : 'Pending Survey';

          const item: WorkloadRequestItem = {
            claimRef: claim.referenceNumber,
            claimNumber: claim.claimNumber,
            claimStatus: claim.status,
            insuredName:
              resolveInsuredNames(claim.form).bilingual || claim.form.insuredName,
            plateNumber: claim.form.plateNumber,
            branchName:
              req.preparedByBranchName ||
              claim.branchName ||
              getBranchLabel(claim.form.branchId, branches),
            requestId: req.id,
            sequenceNo: req.sequenceNo,
            partyType: req.partyType,
            damagedItemLabel: req.damagedItemLabel,
            assessmentType: req.assessmentType,
            requestStatus: req.status,
            supervisorId,
            supervisorName,
            surveyorId,
            surveyorName,
            hasReport,
            reportApproved,
            reportStatusLabel,
          };

          const isReturned = !reportApproved && req.preliminaryReportStatus === 'Rejected';
          const isSurveyorAssignedAwaitingSubmission =
            !reportApproved && !hasReport && !isReturned;
          const isSurveyorSubmittedCompleted = reportApproved;
          const isSurveyorPendingFollowup =
            !reportApproved && (hasReport || isReturned);

          if (supervisorId) {
            let bucket = supMap.get(supervisorId);
            if (!bucket) {
              bucket = {
                id: supervisorId,
                name: supervisorName || supervisorId,
                username: supervisorUsername,
                requests: [],
                assignedCount: 0,
                submittedCount: 0,
                reportsCount: 0,
                approvedReportsCount: 0,
                pendingCount: 0,
              };
              supMap.set(supervisorId, bucket);
            }
            bucket.requests.push(item);
            if (isSurveyorAssignedAwaitingSubmission) bucket.assignedCount += 1;
            if (isSurveyorSubmittedCompleted) bucket.submittedCount += 1;
            if (hasReport) bucket.reportsCount += 1;
            if (reportApproved) bucket.approvedReportsCount += 1;
            if (!hasReport) bucket.pendingCount += 1;
          }

          if (surveyorId) {
            let bucket = survMap.get(surveyorId);
            if (!bucket) {
              bucket = {
                id: surveyorId,
                name: surveyorName || surveyorId,
                username: surveyorUsername,
                requests: [],
                assignedCount: 0,
                submittedCount: 0,
                reportsCount: 0,
                approvedReportsCount: 0,
                pendingCount: 0,
              };
              survMap.set(surveyorId, bucket);
            }
            bucket.requests.push(item);
            if (isSurveyorAssignedAwaitingSubmission) bucket.assignedCount += 1;
            if (isSurveyorSubmittedCompleted) bucket.submittedCount += 1;
            if (hasReport) bucket.reportsCount += 1;
            if (reportApproved) bucket.approvedReportsCount += 1;
            if (isSurveyorPendingFollowup) bucket.pendingCount += 1;
          } else if (req.status === 'Approved') {
            unassigned += 1;
          }
        }
      }

      const supList = Array.from(supMap.values()).sort(
        (a, b) => b.requests.length - a.requests.length || a.name.localeCompare(b.name)
      );
      const survList = Array.from(survMap.values()).sort(
        (a, b) => b.requests.length - a.requests.length || a.name.localeCompare(b.name)
      );

      return {
        supervisorBuckets: supList,
        surveyorBuckets: survList,
        unassignedRequestsCount: unassigned,
      };
    }, [claims, surveyors, branches]);

  useEffect(() => {
    if (!selectedSurveyorId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSurveyorId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSurveyorId]);

  if (!canViewSupervisorWorkload && !canViewSurveyorWorkload) {
    return null;
  }

  const selectedSupervisor = selectedSupervisorId
    ? supervisorBuckets.find((b) => b.id === selectedSupervisorId) || null
    : null;
  const selectedSurveyor = selectedSurveyorId
    ? surveyorBuckets.find((b) => b.id === selectedSurveyorId) || null
    : null;

  return (
    <div className="space-y-4">
      {canViewSupervisorWorkload && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-900">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Assessment Requests &amp; Reports per Supervisor
                </h3>
                <p className="text-xs text-slate-500">
                  Supervisor assignment workload and submitted assessment reports (Surveyor Head &amp; Recovery Director view).
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
                {supervisorBuckets.length} supervisor
                {supervisorBuckets.length === 1 ? '' : 's'}
              </span>
              <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
                {supervisorBuckets.reduce((acc, s) => acc + s.requests.length, 0)}{' '}
                requests ·{' '}
                {supervisorBuckets.reduce((acc, s) => acc + s.reportsCount, 0)}{' '}
                reports
              </span>
            </div>
          </div>

          {supervisorBuckets.length === 0 ? (
            <p className="text-xs text-slate-500">
              No Surveyor Supervisors with assigned assessment requests found in scope yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {supervisorBuckets.map((sup) => {
                const isSelected = selectedSupervisorId === sup.id;
                return (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() =>
                      setSelectedSupervisorId((prev) =>
                        prev === sup.id ? null : sup.id
                      )
                    }
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-emerald-800 bg-emerald-50/70 ring-1 ring-emerald-800/30'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {sup.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {sup.username ? `@${sup.username}` : ''}
                          {sup.username && sup.branchName ? ' · ' : ''}
                          {sup.branchName || ''}
                        </p>
                      </div>
                      {isSelected ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-emerald-800" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-3">
                      <div>
                        <p className="text-[10px] font-medium text-slate-500">
                          Requests
                        </p>
                        <p className="font-mono text-base font-bold tabular-nums text-slate-900">
                          {sup.requests.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium text-slate-500">
                          Reports
                        </p>
                        <p className="font-mono text-base font-bold tabular-nums text-emerald-800">
                          {sup.reportsCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium text-slate-500">
                          Pending
                        </p>
                        <p className="font-mono text-base font-bold tabular-nums text-amber-800">
                          {sup.pendingCount}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {selectedSupervisor && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-emerald-900" />
                  <h4 className="text-xs font-bold text-slate-900">
                    {selectedSupervisor.name} — Assigned Assessment Requests &amp; Reports (
                    {selectedSupervisor.requests.length})
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSupervisorId(null)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-3 w-3" />
                  Close List
                </button>
              </div>
              {selectedSupervisor.requests.length === 0 ? (
                <p className="text-xs text-slate-600">
                  No assessment requests assigned to this supervisor yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Claim / Request</th>
                        <th className="px-3 py-2 font-semibold">Insured &amp; Plate</th>
                        <th className="px-3 py-2 font-semibold">Item &amp; Type</th>
                        <th className="px-3 py-2 font-semibold">Assigned Surveyor</th>
                        <th className="px-3 py-2 font-semibold">Report Status</th>
                        <th className="px-3 py-2 text-right font-semibold">Open</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedSupervisor.requests.map((item) => (
                        <tr
                          key={`${item.claimRef}:${item.requestId}`}
                          className="hover:bg-slate-50"
                        >
                          <td className="px-3 py-2 font-mono">
                            <p className="font-semibold text-slate-900">
                              {item.claimNumber || item.claimRef}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {item.requestId} · {item.partyType}
                            </p>
                          </td>
                          <td className="px-3 py-2">
                            <p className="font-medium text-slate-900">
                              {item.insuredName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {item.plateNumber} · {item.branchName}
                            </p>
                          </td>
                          <td className="px-3 py-2">
                            <p className="text-slate-900">{item.damagedItemLabel}</p>
                            <p className="text-[11px] text-slate-500">
                              {item.assessmentType}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-slate-800">
                            {item.surveyorName || 'Unassigned'}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${
                                item.reportApproved
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : item.hasReport
                                  ? 'bg-sky-100 text-sky-900'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {item.reportStatusLabel}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => onSelectClaim(item.claimRef)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {canViewSurveyorWorkload && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-900">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Assessment Requests per Surveyor
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsSurveyorSectionOpen((prev) => !prev)}
                    aria-expanded={isSurveyorSectionOpen}
                    aria-label={
                      isSurveyorSectionOpen
                        ? 'Collapse Assessment Requests per Surveyor table'
                        : 'Expand Assessment Requests per Surveyor table'
                    }
                    title={isSurveyorSectionOpen ? 'Collapse' : 'Expand'}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  >
                    {isSurveyorSectionOpen ? (
                      <Minus className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Click + next to any surveyor to inspect all assessment requests assigned to them.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
                {surveyorBuckets.length} surveyor
                {surveyorBuckets.length === 1 ? '' : 's'}
              </span>
              <span className="rounded-md bg-sky-50 px-2.5 py-1 font-semibold text-sky-900">
                {surveyorBuckets.reduce((acc, s) => acc + s.requests.length, 0)}{' '}
                total
              </span>
              {unassignedRequestsCount > 0 && (
                <span className="rounded-md bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
                  {unassignedRequestsCount} unassigned
                </span>
              )}
            </div>
          </div>

          {isSurveyorSectionOpen &&
            (surveyorBuckets.length === 0 ? (
              <p className="text-xs text-slate-500">
                No Surveyors found in your scope yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Name</th>
                      <th
                        className="px-3 py-2.5 text-right font-semibold"
                        title="Assigned to surveyor, awaiting report submission"
                      >
                        Assigned
                      </th>
                      <th
                        className="px-3 py-2.5 text-right font-semibold"
                        title="Survey report submitted and approved"
                      >
                        Submitted
                      </th>
                      <th
                        className="px-3 py-2.5 text-right font-semibold"
                        title="Pending supervisor approval or returned for revision"
                      >
                        Pending
                      </th>
                      <th
                        className="px-3.5 py-2.5 text-right font-semibold"
                        title="Total assigned assessment requests"
                      >
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {surveyorBuckets.map((surv) => {
                      const isRowExpanded = Boolean(expandedSurveyorIds[surv.id]);
                      const totalForSurv = surv.requests.length;
                      return (
                        <Fragment key={surv.id}>
                          <tr
                            onClick={() =>
                              setExpandedSurveyorIds((prev) => ({
                                ...prev,
                                [surv.id]: !prev[surv.id],
                              }))
                            }
                            className={`cursor-pointer transition-colors ${
                              isRowExpanded
                                ? 'bg-sky-50/60'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedSurveyorIds((prev) => ({
                                      ...prev,
                                      [surv.id]: !prev[surv.id],
                                    }));
                                  }}
                                  aria-expanded={isRowExpanded}
                                  aria-label={
                                    isRowExpanded
                                      ? `Collapse requests for ${surv.name}`
                                      : `Expand requests for ${surv.name}`
                                  }
                                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                >
                                  {isRowExpanded ? (
                                    <Minus className="h-3 w-3" />
                                  ) : (
                                    <Plus className="h-3 w-3" />
                                  )}
                                </button>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900">
                                    {surv.name}
                                  </p>
                                  {(surv.username || surv.branchName) && (
                                    <p className="text-[11px] text-slate-500">
                                      {surv.username ? `@${surv.username}` : ''}
                                      {surv.username && surv.branchName ? ' · ' : ''}
                                      {surv.branchName || ''}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-sky-900">
                              {surv.assignedCount}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-emerald-800">
                              {surv.submittedCount}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-amber-800">
                              {surv.pendingCount}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                              {totalForSurv}
                            </td>
                          </tr>
                          {isRowExpanded && (
                            <tr key={`${surv.id}:details`} className="bg-slate-50/70">
                              <td colSpan={5} className="px-4 py-3">
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-[11px] font-semibold text-slate-800">
                                    {surv.name} — Assigned Assessment Requests ({surv.requests.length})
                                  </p>
                                  {surv.requests.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedSurveyorId(surv.id)}
                                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                                    >
                                      <ClipboardList className="h-3 w-3" />
                                      Pop-out View
                                    </button>
                                  )}
                                </div>
                                {surv.requests.length === 0 ? (
                                  <p className="rounded border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500">
                                    No assessment requests are currently assigned to {surv.name}.
                                  </p>
                                ) : (
                                  <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                                    <table className="w-full border-collapse text-left text-[11px]">
                                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                        <tr>
                                          <th className="px-2.5 py-1.5 font-semibold">Claim / Request</th>
                                          <th className="px-2.5 py-1.5 font-semibold">Insured &amp; Plate</th>
                                          <th className="px-2.5 py-1.5 font-semibold">Damaged Item</th>
                                          <th className="px-2.5 py-1.5 font-semibold">Supervisor</th>
                                          <th className="px-2.5 py-1.5 font-semibold">Survey Status</th>
                                          <th className="px-2.5 py-1.5 text-right font-semibold">Open</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-200">
                                        {surv.requests.map((item) => (
                                          <tr
                                            key={`${item.claimRef}:${item.requestId}`}
                                            className="hover:bg-slate-50"
                                          >
                                            <td className="px-2.5 py-1.5 font-mono">
                                              <p className="font-semibold text-slate-900">
                                                {item.claimNumber || item.claimRef}
                                              </p>
                                              <p className="text-[10px] text-slate-500">
                                                {item.requestId} · {item.partyType}
                                              </p>
                                            </td>
                                            <td className="px-2.5 py-1.5">
                                              <p className="font-medium text-slate-900">
                                                {item.insuredName}
                                              </p>
                                              <p className="font-mono text-[10px] text-slate-500">
                                                {item.plateNumber} · {item.branchName}
                                              </p>
                                            </td>
                                            <td className="px-2.5 py-1.5">
                                              <p className="text-slate-900">{item.damagedItemLabel}</p>
                                              <p className="text-[10px] text-slate-500">
                                                {item.assessmentType}
                                              </p>
                                            </td>
                                            <td className="px-2.5 py-1.5 text-slate-800">
                                              {item.supervisorName || '—'}
                                            </td>
                                            <td className="px-2.5 py-1.5">
                                              <span
                                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                                  item.reportApproved
                                                    ? 'bg-emerald-100 text-emerald-900'
                                                    : item.hasReport
                                                    ? 'bg-sky-100 text-sky-900'
                                                    : 'bg-amber-100 text-amber-900'
                                                }`}
                                              >
                                                <ClipboardCheck className="h-3 w-3" />
                                                {item.reportStatusLabel}
                                              </span>
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right">
                                              <button
                                                type="button"
                                                onClick={() => onSelectClaim(item.claimRef)}
                                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                                              >
                                                <ExternalLink className="h-2.5 w-2.5" />
                                                Inspect
                                              </button>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 text-slate-900">
                    <tr>
                      <td className="px-3.5 py-2 font-bold">Total</td>
                      <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-sky-900">
                        {surveyorBuckets.reduce((acc, s) => acc + s.assignedCount, 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-emerald-800">
                        {surveyorBuckets.reduce((acc, s) => acc + s.submittedCount, 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-amber-800">
                        {surveyorBuckets.reduce((acc, s) => acc + s.pendingCount, 0)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-slate-900">
                        {surveyorBuckets.reduce((acc, s) => acc + s.requests.length, 0)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ))}

          {selectedSurveyor &&
            createPortal(
              <div
                className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/50 p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="surveyor-requests-popup-title"
                onClick={() => setSelectedSurveyorId(null)}
              >
                <div
                  className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-900">
                        <ClipboardList className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h4
                          id="surveyor-requests-popup-title"
                          className="font-display text-sm font-bold text-slate-900"
                        >
                          Assessment Requests per Surveyor — {selectedSurveyor.name} (
                          {selectedSurveyor.requests.length})
                        </h4>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Click any surveyor below to list all assessment requests currently assigned to them.
                          {selectedSurveyor.branchName
                            ? ` · Branch: ${selectedSurveyor.branchName}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSurveyorId(null)}
                      aria-label="Close surveyor requests popup"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                      Close
                    </button>
                  </div>

                  <div className="overflow-y-auto p-5">
                    {selectedSurveyor.requests.length === 0 ? (
                      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">
                        No assessment requests are currently assigned to{' '}
                        {selectedSurveyor.name}.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <tr>
                              <th className="px-3 py-2.5 font-semibold">Claim / Request</th>
                              <th className="px-3 py-2.5 font-semibold">Insured &amp; Plate</th>
                              <th className="px-3 py-2.5 font-semibold">Damaged Item</th>
                              <th className="px-3 py-2.5 font-semibold">Supervisor</th>
                              <th className="px-3 py-2.5 font-semibold">Survey Status</th>
                              <th className="px-3 py-2.5 text-right font-semibold">Open</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {selectedSurveyor.requests.map((item) => (
                              <tr
                                key={`${item.claimRef}:${item.requestId}`}
                                className="hover:bg-slate-50"
                              >
                                <td className="px-3 py-2.5 font-mono">
                                  <p className="font-semibold text-slate-900">
                                    {item.claimNumber || item.claimRef}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {item.requestId} · {item.partyType}
                                  </p>
                                </td>
                                <td className="px-3 py-2.5">
                                  <p className="font-medium text-slate-900">
                                    {item.insuredName}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate-500">
                                    {item.plateNumber} · {item.branchName}
                                  </p>
                                </td>
                                <td className="px-3 py-2.5">
                                  <p className="text-slate-900">{item.damagedItemLabel}</p>
                                  <p className="text-[11px] text-slate-500">
                                    {item.assessmentType}
                                  </p>
                                </td>
                                <td className="px-3 py-2.5 text-slate-800">
                                  {item.supervisorName || '—'}
                                </td>
                                <td className="px-3 py-2.5">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                                      item.reportApproved
                                        ? 'bg-emerald-100 text-emerald-900'
                                        : item.hasReport
                                        ? 'bg-sky-100 text-sky-900'
                                        : 'bg-amber-100 text-amber-900'
                                    }`}
                                  >
                                    <ClipboardCheck className="h-3 w-3" />
                                    {item.reportStatusLabel}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedSurveyorId(null);
                                      onSelectClaim(item.claimRef);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    Inspect
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>,
              document.body
            )}
        </div>
      )}
    </div>
  );
}
