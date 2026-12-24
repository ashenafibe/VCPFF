import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, FileText, Printer, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import {
  BidReturnMethod,
  ExtendedClaimRecord,
  GarageBidRecord,
  PortalUserPublic,
  SiteBrandingSettings,
  SurveyorOption,
} from '../types/portal';
import {
  isSurveyorBidderId,
  resolveBidderDisplay,
} from '../utils/bidderHelpers';
import {
  createMarkupPdfBlobUrl,
  downloadMarkupAsPdf,
  escapePdfHtml,
} from '../utils/pdfExport';

export interface SurveyListBidderRow {
  garageId: string;
  garageName: string;
  isSurveyor?: boolean;
  location?: string;
  vehicleTypeServiced?: string;
  channel: BidReturnMethod;
  invited: boolean;
  sealedReceived: boolean;
  sealedReceivedDate?: string;
  sealedEnvelopeRef?: string;
  bid?: GarageBidRecord;
  rank?: number;
}

export interface TenderFormSignatory {
  no: number;
  name: string;
  title: string;
  signatureText?: string;
}

export interface SurveyListBiddersSheetData {
  organizationAmharicName: string;
  organizationEnglishName: string;
  districtLabel: string;
  branchName: string;
  formDate: string;
  claimNumber: string;
  referenceNumber: string;
  insuredName: string;
  policyPeriod: string;
  insuredPlateNo: string;
  accidentDate: string;
  vehicleType: string;
  typeOfCover: string;
  sumInsuredText: string;
  yearOfManufacture: string;
  excessText: string;
  thirdPartyPlateNo: string;
  isFirstBid: boolean;
  isAdditionalBid: boolean;
  isInsuredCover: boolean;
  isThirdPartyCover: boolean;
  possibleWinnerText: string;
  additionalComments: string;
  signatories: TenderFormSignatory[];
  inspectionDate: string;
  bidInvitationStatus: ExtendedClaimRecord['bidInvitationStatus'];
  bidReturnMethod: BidReturnMethod;
  surveyedBy: string;
  checkedBy: string;
  partsToReplace: string[];
  partsToRepair: string[];
  bidders: SurveyListBidderRow[];
  lowestTotalETB?: number;
  surveyorBidOpinion?: {
    recommendedBidName?: string;
    comment: string;
    reviewedByName: string;
    reviewedAt: string;
  };
}

export interface Part1RenderOverrides {
  isFirstBid?: boolean;
  isAdditionalBid?: boolean;
  isInsuredCover?: boolean;
  isThirdPartyCover?: boolean;
  possibleWinnerText?: string;
  additionalComments?: string;
  includeItemizedPage?: boolean;
}

export function buildSurveyListBiddersData(
  claim: ExtendedClaimRecord,
  garages: PortalUserPublic[] = [],
  branches: BranchInfo[] = [],
  surveyors: SurveyorOption[] = [],
  branding?: SiteBrandingSettings
): SurveyListBiddersSheetData {
  const pre = claim.preliminaryReport;
  const uw = claim.underwritingDetails;
  const branch = branches.find((b) => b.id === claim.form.branchId);
  const receiptMap = new Map(
    (claim.sealedBidReceipts || []).map((r) => [r.garageId, r])
  );

  const orderedIds = Array.from(
    new Set([
      ...(claim.invitedGarageIds || []),
      ...claim.bids.map((b) => b.garageId),
    ])
  );

  // Rank submitted bids by lowest totalAmountETB, then fewest completionDays
  const sortedBids = [...claim.bids].sort((a, b) => {
    if (a.totalAmountETB !== b.totalAmountETB) {
      return a.totalAmountETB - b.totalAmountETB;
    }
    return a.completionDays - b.completionDays;
  });
  const rankByGarage = new Map<string, number>();
  sortedBids.forEach((b, idx) => {
    rankByGarage.set(b.garageId, idx + 1);
  });

  const method: BidReturnMethod =
    claim.bidReturnMethod === 'Sealed Box' ? 'Sealed Box' : 'Digital Form';

  const bidders: SurveyListBidderRow[] = orderedIds.map((gid) => {
    const resolved = resolveBidderDisplay(gid, garages, surveyors, claim);
    const bid = claim.bids.find((b) => b.garageId === gid);
    const receipt = receiptMap.get(gid);
    return {
      garageId: gid,
      garageName: resolved.name,
      isSurveyor: isSurveyorBidderId(gid),
      location: resolved.location,
      vehicleTypeServiced: resolved.vehicleTypeServiced,
      channel: bid?.submissionChannel || method,
      invited: (claim.invitedGarageIds || []).includes(gid),
      sealedReceived: Boolean(receipt?.received),
      sealedReceivedDate: receipt?.receivedDate,
      sealedEnvelopeRef: bid?.sealedEnvelopeRef || receipt?.sealedEnvelopeRef,
      bid,
      rank: rankByGarage.get(gid),
    };
  });

  const recommendedBidName = claim.surveyorBidOpinion?.recommendedBidId
    ? claim.bids.find((b) => b.id === claim.surveyorBidOpinion?.recommendedBidId)
        ?.garageName
    : undefined;

  const companyName = branding?.organizationName || 'ETHIOPIAN INSURANCE CORPORATION';

  const policyPeriod =
    uw?.periodOfInsuranceFrom || uw?.periodOfInsuranceTo
      ? [uw?.periodOfInsuranceFrom || '', uw?.periodOfInsuranceTo || '']
          .filter(Boolean)
          .join(' to ')
      : claim.form.renewalDate || '';

  const sumInsuredText =
    uw && typeof uw.sumInsuredETB === 'number' && uw.sumInsuredETB > 0
      ? `${uw.sumInsuredETB.toLocaleString()} ETB`
      : '';

  const excessText =
    uw && typeof uw.excessETB === 'number'
      ? uw.excessETB === 0
        ? 'Nil'
        : `${uw.excessETB.toLocaleString()} ETB`
      : '';

  const thirdPartyPlateNo = pre?.thirdPartyPlateNo || '';
  const hasAdditional = Boolean(
    claim.additionalRepairs && claim.additionalRepairs.length > 0
  );
  const hasThirdPartyEvidence = Boolean(
    thirdPartyPlateNo.trim() ||
      (claim.form.damageToThirdParty || '').trim() ||
      (claim.form.otherPartyOwnerDriver || '').trim()
  );

  const externalSortedBids = sortedBids.filter(
    (b) => !isSurveyorBidderId(b.garageId)
  );
  const selectedWinnerBid =
    claim.bids.find((b) => b.status === 'Selected Winner') ||
    (claim.winningGarageId
      ? claim.bids.find((b) => b.garageId === claim.winningGarageId)
      : undefined);
  const recommendedBid =
    (claim.tenderAnalysis?.recommendedBidId
      ? claim.bids.find((b) => b.id === claim.tenderAnalysis?.recommendedBidId)
      : undefined) ||
    (claim.bidAnalysis?.recommendedBidId
      ? claim.bids.find((b) => b.id === claim.bidAnalysis?.recommendedBidId)
      : undefined) ||
    (claim.surveyorBidOpinion?.recommendedBidId
      ? claim.bids.find((b) => b.id === claim.surveyorBidOpinion?.recommendedBidId)
      : undefined);
  const possibleWinnerBid =
    selectedWinnerBid || recommendedBid || externalSortedBids[0];
  const possibleWinnerText = possibleWinnerBid
    ? `${
        resolveBidderDisplay(possibleWinnerBid.garageId, garages, surveyors, claim)
          .name
      } (${possibleWinnerBid.totalAmountETB.toLocaleString()} ETB)`
    : claim.tenderAnalysis?.recommendedGarageName ||
      claim.bidAnalysis?.recommendedGarageName ||
      '';

  const additionalComments =
    claim.tenderAnalysis?.committeeDecisionNote ||
    claim.tenderAnalysis?.evaluationSummary ||
    claim.surveyorBidOpinion?.comment ||
    '';

  const formDate =
    claim.tenderAnalysis?.analysisDate ||
    claim.sealedBidResult?.openingDate ||
    pre?.inspectionDate ||
    pre?.preparedAt?.slice(0, 10) ||
    '';

  const committeeMembers = claim.bidCommittee?.members || [];
  const signatories: TenderFormSignatory[] =
    committeeMembers.length > 0
      ? committeeMembers.map((m, idx) => ({
          no: idx + 1,
          name: m.fullName,
          title: m.title?.trim() || m.roles.join(', ') || 'Committee Member',
          signatureText:
            m.approvalStatus === 'Approved'
              ? `Approved${m.approvedAt ? ` (${m.approvedAt.slice(0, 10)})` : ''}`
              : m.approvalStatus === 'Rejected'
              ? 'Rejected'
              : '',
        }))
      : [1, 2, 3, 4].map((no) => ({
          no,
          name: '',
          title: '',
          signatureText: '',
        }));

  return {
    organizationAmharicName: branding?.organizationNameAmharic || '',
    organizationEnglishName: companyName,
    districtLabel: pre?.districtLabel || branch?.amharicName || claim.branchName,
    branchName: claim.branchName,
    formDate,
    claimNumber: claim.claimNumber || pre?.claimFileNo || claim.referenceNumber,
    referenceNumber: claim.referenceNumber,
    insuredName: claim.form.insuredName,
    policyPeriod,
    insuredPlateNo: pre?.insuredPlateNo || claim.form.plateNumber,
    accidentDate: claim.form.accidentDate || '',
    vehicleType: pre?.vehicleType || claim.form.vehicleMake,
    typeOfCover: 'COMPREHENSIVE & T/P',
    sumInsuredText,
    yearOfManufacture: pre?.yearOfManufacture || claim.form.vehicleYear || '',
    excessText,
    thirdPartyPlateNo,
    isFirstBid: !hasAdditional,
    isAdditionalBid: hasAdditional,
    isInsuredCover: true,
    isThirdPartyCover: hasThirdPartyEvidence,
    possibleWinnerText,
    additionalComments,
    signatories,
    inspectionDate: pre?.inspectionDate || pre?.preparedAt?.slice(0, 10) || '',
    bidInvitationStatus: claim.bidInvitationStatus,
    bidReturnMethod: method,
    surveyedBy: pre?.surveyedBy || claim.assignedSurveyorName || pre?.preparedByName || '',
    checkedBy: pre?.checkedBy || claim.assignedSurveyorBy || '',
    partsToReplace: (pre?.partsToReplace || []).filter((item) => item.trim().length > 0),
    partsToRepair: (pre?.partsToRepair || []).filter((item) => item.trim().length > 0),
    bidders,
    lowestTotalETB: sortedBids[0]?.totalAmountETB,
    ...(claim.surveyorBidOpinion
      ? {
          surveyorBidOpinion: {
            recommendedBidName,
            comment: claim.surveyorBidOpinion.comment,
            reviewedByName: claim.surveyorBidOpinion.reviewedByName,
            reviewedAt: claim.surveyorBidOpinion.reviewedAt,
          },
        }
      : {}),
  };
}

function buildPart1TableRows(data: SurveyListBiddersSheetData): Array<{
  sno: number;
  bidderLabel: string;
  partText: string;
  laborText: string;
  totalText: string;
}> {
  const surveyorBidder = data.bidders.find((b) => b.isSurveyor);
  const externalBidders = data.bidders.filter((b) => !b.isSurveyor);
  const surveyorSub = surveyorBidder?.garageName
    ? surveyorBidder.garageName.replace(/^Surveyor\s*\(?|\)?$/gi, '').trim()
    : '';
  const surveyorLabel =
    surveyorSub && surveyorSub.toLowerCase() !== 'surveyor'
      ? `SURVEYOR (${surveyorSub})`
      : 'SURVEYOR';

  const rows: Array<{
    sno: number;
    bidderLabel: string;
    partText: string;
    laborText: string;
    totalText: string;
  }> = [
    {
      sno: 1,
      bidderLabel: surveyorLabel,
      partText: surveyorBidder?.bid
        ? surveyorBidder.bid.isMasked
          ? 'Locked'
          : surveyorBidder.bid.partsCostETB.toLocaleString()
        : '',
      laborText: surveyorBidder?.bid
        ? surveyorBidder.bid.isMasked
          ? 'Locked'
          : surveyorBidder.bid.laborCostETB.toLocaleString()
        : '',
      totalText: surveyorBidder?.bid
        ? surveyorBidder.bid.isMasked
          ? 'Hidden'
          : surveyorBidder.bid.totalAmountETB.toLocaleString()
        : '',
    },
  ];

  const externalSlots = Math.max(4, externalBidders.length);
  for (let i = 0; i < externalSlots; i++) {
    const row = externalBidders[i];
    rows.push({
      sno: i + 2,
      bidderLabel: row ? row.garageName : '',
      partText: row?.bid
        ? row.bid.isMasked
          ? 'Locked'
          : row.bid.partsCostETB.toLocaleString()
        : '',
      laborText: row?.bid
        ? row.bid.isMasked
          ? 'Locked'
          : row.bid.laborCostETB.toLocaleString()
        : '',
      totalText: row?.bid
        ? row.bid.isMasked
          ? 'Hidden'
          : row.bid.totalAmountETB.toLocaleString()
        : '',
    });
  }

  return rows;
}

function getBidderItemQuote(
  bid: GarageBidRecord | undefined,
  category: 'replace' | 'repair',
  index: number,
  itemName: string
): number | null {
  if (!bid?.surveyListQuotes || bid.surveyListQuotes.length === 0) return null;
  const exact = bid.surveyListQuotes.find(
    (q) => q.category === category && q.index === index
  );
  if (exact) return exact.amountETB;
  const byName = bid.surveyListQuotes.find(
    (q) =>
      q.category === category &&
      q.itemName.trim().toLowerCase() === itemName.trim().toLowerCase()
  );
  return byName ? byName.amountETB : null;
}

export function buildSurveyListBiddersPdfHtml(
  data: SurveyListBiddersSheetData,
  overrides: Part1RenderOverrides = {}
): string {
  const esc = escapePdfHtml;
  const isFirstBid = overrides.isFirstBid ?? data.isFirstBid;
  const isAdditionalBid = overrides.isAdditionalBid ?? data.isAdditionalBid;
  const isInsuredCover = overrides.isInsuredCover ?? data.isInsuredCover;
  const isThirdPartyCover = overrides.isThirdPartyCover ?? data.isThirdPartyCover;
  const possibleWinnerText =
    overrides.possibleWinnerText !== undefined
      ? overrides.possibleWinnerText
      : data.possibleWinnerText;
  const additionalComments =
    overrides.additionalComments !== undefined
      ? overrides.additionalComments
      : data.additionalComments;
  const includeItemizedPage = Boolean(overrides.includeItemizedPage);

  const checkboxHtml = (checked: boolean, label: string) =>
    `<span style="display:inline-flex;align-items:center;gap:6px;">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;border:1.25px solid #0f172a;font-size:10px;font-weight:700;line-height:1;">${
        checked ? '&#10003;' : '&nbsp;'
      }</span>
      <span>${esc(label)}</span>
    </span>`;

  const policyFieldHtml = (label: string, value: string, minWidth = '155px') =>
    `<div style="display:flex;align-items:flex-end;gap:8px;">
      <span style="white-space:nowrap;font-weight:600;color:#0f172a;">${esc(label)}</span>
      <span style="flex:1;min-width:${minWidth};border-bottom:1px solid #334155;padding:0 4px 1px 4px;min-height:16px;font-weight:500;color:#0f172a;">${
        value ? esc(value) : '&nbsp;'
      }</span>
    </div>`;

  const tableRows = buildPart1TableRows(data);
  const bidderRowsHtml = tableRows
    .map(
      (r) => `<tr>
        <td style="border:1px solid #0f172a;padding:7px 8px;text-align:center;font-family:'IBM Plex Mono',monospace;font-weight:600;">${r.sno}</td>
        <td style="border:1px solid #0f172a;padding:7px 10px;font-weight:${
          r.sno === 1 ? '700' : '600'
        };">${r.bidderLabel ? esc(r.bidderLabel) : '&nbsp;'}</td>
        <td style="border:1px solid #0f172a;padding:7px 10px;text-align:right;font-family:'IBM Plex Mono',monospace;">${
          r.partText ? esc(r.partText) : '&nbsp;'
        }</td>
        <td style="border:1px solid #0f172a;padding:7px 10px;text-align:right;font-family:'IBM Plex Mono',monospace;">${
          r.laborText ? esc(r.laborText) : '&nbsp;'
        }</td>
        <td style="border:1px solid #0f172a;padding:7px 10px;text-align:right;font-family:'IBM Plex Mono',monospace;font-weight:700;">${
          r.totalText ? esc(r.totalText) : '&nbsp;'
        }</td>
      </tr>`
    )
    .join('');

  const signatoryRowsHtml = data.signatories
    .map(
      (s) => `<tr>
        <td style="padding:10px 6px 6px 0;width:28px;font-weight:600;">${s.no}.</td>
        <td style="padding:10px 10px 6px 4px;font-weight:600;">${
          s.name
            ? esc(s.name)
            : '<div style="border-bottom:1px solid #94a3b8;height:14px;">&nbsp;</div>'
        }</td>
        <td style="padding:10px 10px 6px 4px;">${
          s.title
            ? esc(s.title)
            : '<div style="border-bottom:1px solid #94a3b8;height:14px;">&nbsp;</div>'
        }</td>
        <td style="padding:10px 0 6px 8px;width:190px;"><div style="border-bottom:1px solid #0f172a;min-height:14px;font-size:10.5px;color:#065f46;font-weight:600;padding-bottom:1px;">${
          s.signatureText ? esc(s.signatureText) : '&nbsp;'
        }</div></td>
      </tr>`
    )
    .join('');

  const surveyItems: Array<{
    category: 'replace' | 'repair';
    index: number;
    itemName: string;
  }> = [
    ...data.partsToReplace.map((itemName, i) => ({
      category: 'replace' as const,
      index: i + 1,
      itemName,
    })),
    ...data.partsToRepair.map((itemName, i) => ({
      category: 'repair' as const,
      index: i + 1,
      itemName,
    })),
  ];

  let itemizedSectionHtml = '';
  if (includeItemizedPage && surveyItems.length > 0 && data.bidders.length > 0) {
    const comparisonHeaderCols = data.bidders
      .map(
        (b) =>
          `<th style="border-left:1px solid #94a3b8;padding:6px 8px;text-align:right;font-weight:700;">${esc(
            b.garageName
          )}</th>`
      )
      .join('');
    const comparisonBodyRows = surveyItems
      .map((item, idx) => {
        const catLabel =
          item.category === 'replace'
            ? 'Replace (የሚለወጡ)'
            : 'Repair (የሚስተካከሉ)';
        const englishLabel =
          data.bidders
            .map((b) =>
              b.bid?.surveyListQuotes?.find(
                (q) =>
                  (q.category === item.category && q.index === item.index) ||
                  (q.category === item.category &&
                    q.itemName.trim().toLowerCase() ===
                      item.itemName.trim().toLowerCase())
              )?.englishName
            )
            .find(Boolean) || '';
        const cells = data.bidders
          .map((b) => {
            if (b.bid?.isMasked) {
              return `<td style="border-left:1px solid #cbd5e1;padding:5px 8px;text-align:right;color:#92400e;">Locked</td>`;
            }
            const val = getBidderItemQuote(
              b.bid,
              item.category,
              item.index,
              item.itemName
            );
            const display =
              val !== null
                ? `${val.toLocaleString()} ETB`
                : b.bid
                ? 'Lump Sum'
                : '—';
            return `<td style="border-left:1px solid #cbd5e1;padding:5px 8px;text-align:right;font-family:'IBM Plex Mono',monospace;">${display}</td>`;
          })
          .join('');
        return `<tr style="border-bottom:1px solid #cbd5e1;">
          <td style="border-right:1px solid #cbd5e1;padding:5px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;">${idx + 1}</td>
          <td style="border-right:1px solid #cbd5e1;padding:5px 8px;">${esc(item.itemName)}</td>
          <td style="border-right:1px solid #cbd5e1;padding:5px 8px;color:#334155;">${englishLabel ? esc(englishLabel) : '—'}</td>
          <td style="padding:5px 8px;color:#475569;">${catLabel}</td>
          ${cells}
        </tr>`;
      })
      .join('');
    const footerNotesHtml = data.bidders
      .filter(
        (b) =>
          b.bid &&
          !b.bid.isMasked &&
          (b.bid.salvageItemsNote || b.bid.contributionItemsNote)
      )
      .map(
        (b) => `<div style="margin-top:8px;padding:6px 8px;border:1px solid #cbd5e1;font-size:10.5px;">
          <div style="font-weight:700;">${esc(b.garageName)}</div>
          ${
            b.bid?.salvageItemsNote
              ? `<div><strong>Items to be collected (as salvage):</strong> ${esc(b.bid.salvageItemsNote)}</div>`
              : ''
          }
          ${
            b.bid?.contributionItemsNote
              ? `<div><strong>Items having contribution:</strong> ${esc(b.bid.contributionItemsNote)}</div>`
              : ''
          }
        </div>`
      )
      .join('');
    itemizedSectionHtml = `
      <div style="page-break-before:always;padding-top:8px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:#0f172a;">
          Attachment: Itemized Survey List vs. Bidders Price Breakdown (${esc(data.claimNumber)})
        </div>
        <table style="width:100%;border-collapse:collapse;border:1px solid #0f172a;font-size:11px;">
          <thead>
            <tr style="background:#f1f5f9;border-bottom:2px solid #0f172a;">
              <th style="width:34px;border-right:1px solid #94a3b8;padding:6px;text-align:center;">ተ.ቁ</th>
              <th style="border-right:1px solid #94a3b8;padding:6px 8px;text-align:left;">Survey Item Description</th>
              <th style="border-right:1px solid #94a3b8;padding:6px 8px;text-align:left;">English</th>
              <th style="padding:6px 8px;text-align:left;">Category</th>
              ${comparisonHeaderCols}
            </tr>
          </thead>
          <tbody>
            ${comparisonBodyRows}
          </tbody>
        </table>
        ${footerNotesHtml}
      </div>
    `;
  }

  return `
    <div style="font-family:'DM Sans','Noto Sans Ethiopic',system-ui,sans-serif;color:#0f172a;background:#ffffff;font-size:12px;line-height:1.45;">
      <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:8px;">
        <div style="font-size:17px;font-weight:800;letter-spacing:0.4px;text-transform:uppercase;">
          ETHIOPIAN INSURANCE CORPORATION
        </div>
        <div style="font-size:12px;font-weight:700;letter-spacing:0.3px;margin-top:3px;text-transform:uppercase;">
          TENDER ANALYSIS AND MOTOR CLAIMS APPROVAL FORMS
        </div>
        <div style="font-size:13px;font-weight:800;margin-top:4px;text-transform:uppercase;text-decoration:underline;">
          PART I - TENDER ANALYSIS FORM
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;margin-top:10px;font-size:12px;">
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="font-weight:700;">Date</span>
          <span style="min-width:140px;border-bottom:1px solid #0f172a;padding:0 6px 1px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;">${
            data.formDate ? esc(data.formDate) : '&nbsp;'
          }</span>
        </div>
      </div>

      <div style="margin-top:10px;">
        <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">
          A. Details of the policy
        </div>
        <div style="display:grid;grid-template-columns:1fr;gap:8px;font-size:11.5px;">
          ${policyFieldHtml('Name of Insured', data.insuredName, '260px')}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;">
            ${policyFieldHtml('Claim No.', data.claimNumber)}
            ${policyFieldHtml('Policy Period', data.policyPeriod)}
            ${policyFieldHtml('Plate No.', data.insuredPlateNo)}
            ${policyFieldHtml('Date of Accident', data.accidentDate)}
            ${policyFieldHtml('Make and Model', data.vehicleType)}
            ${policyFieldHtml('Type of Cover', data.typeOfCover)}
            ${policyFieldHtml('Sum Insured', data.sumInsuredText)}
            ${policyFieldHtml('Year of Make', data.yearOfManufacture)}
            ${policyFieldHtml('Excess, if any', data.excessText)}
            ${policyFieldHtml('T/p plate no', data.thirdPartyPlateNo)}
          </div>
        </div>
      </div>

      <div style="margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;font-size:11.5px;font-weight:700;">
        <div>${checkboxHtml(isFirstBid, 'First Bid')}</div>
        <div>${checkboxHtml(isAdditionalBid, 'Additional')}</div>
        <div>${checkboxHtml(isInsuredCover, 'INSURED')}</div>
        <div>${checkboxHtml(isThirdPartyCover, 'THIRD PARTY')}</div>
      </div>

      <div style="margin-top:12px;">
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #0f172a;font-size:11.5px;">
          <thead>
            <tr style="background:#f8fafc;">
              <th rowspan="2" style="width:52px;border:1px solid #0f172a;padding:6px;text-align:center;font-weight:700;">S/ No.</th>
              <th rowspan="2" style="border:1px solid #0f172a;padding:6px 10px;text-align:left;font-weight:700;">Bidders</th>
              <th colspan="2" style="border:1px solid #0f172a;padding:5px 10px;text-align:center;font-weight:700;">Main Vehicle</th>
              <th rowspan="2" style="width:125px;border:1px solid #0f172a;padding:6px 10px;text-align:center;font-weight:700;">TOTAL</th>
            </tr>
            <tr style="background:#f8fafc;">
              <th style="width:115px;border:1px solid #0f172a;padding:5px 10px;text-align:center;font-weight:700;">Part</th>
              <th style="width:115px;border:1px solid #0f172a;padding:5px 10px;text-align:center;font-weight:700;">Labor</th>
            </tr>
          </thead>
          <tbody>
            ${bidderRowsHtml}
          </tbody>
        </table>
      </div>

      <div style="margin-top:14px;font-size:11.5px;">
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;font-weight:700;">Possible Winner</span>
          <span style="flex:1;border-bottom:1px solid #0f172a;min-height:17px;padding:0 4px;font-weight:700;">${
            possibleWinnerText ? esc(possibleWinnerText) : '&nbsp;'
          }</span>
        </div>
      </div>

      <div style="margin-top:14px;font-size:11.5px;">
        <div style="display:flex;align-items:flex-end;gap:8px;">
          <span style="white-space:nowrap;font-weight:700;">Additional comments</span>
          <span style="flex:1;border-bottom:1px solid #0f172a;min-height:17px;padding:0 4px;">${
            additionalComments ? esc(additionalComments) : '&nbsp;'
          }</span>
        </div>
        <div style="margin-top:10px;border-bottom:1px solid #0f172a;height:16px;">&nbsp;</div>
      </div>

      <div style="margin-top:18px;">
        <div style="font-size:11.5px;font-weight:700;margin-bottom:4px;">Bid Committee</div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <thead>
            <tr style="border-bottom:1.5px solid #0f172a;">
              <th style="width:28px;padding:5px 6px 5px 0;text-align:left;">&nbsp;</th>
              <th style="padding:5px 10px 5px 4px;text-align:left;font-weight:700;">Name</th>
              <th style="padding:5px 10px 5px 4px;text-align:left;font-weight:700;">Title</th>
              <th style="width:190px;padding:5px 0 5px 8px;text-align:left;font-weight:700;">Signature</th>
            </tr>
          </thead>
          <tbody>
            ${signatoryRowsHtml}
          </tbody>
        </table>
      </div>

      ${itemizedSectionHtml}
    </div>
  `;
}

export async function downloadSurveyListBiddersPdf(
  data: SurveyListBiddersSheetData,
  overrides: Part1RenderOverrides = {}
): Promise<void> {
  const html = buildSurveyListBiddersPdfHtml(data, overrides);
  const fileSlug = (data.claimNumber || data.referenceNumber || 'Claim').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  await downloadMarkupAsPdf(html, `EIC_Part1_Tender_Analysis_${fileSlug}.pdf`);
}

interface SurveyListBiddersModalProps {
  open: boolean;
  data: SurveyListBiddersSheetData;
  initialViewMode?: 'form' | 'pdf';
  onClose: () => void;
}

export function SurveyListBiddersModal({
  open,
  data,
  initialViewMode = 'form',
  onClose,
}: SurveyListBiddersModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const [isFirstBid, setIsFirstBid] = useState(data.isFirstBid);
  const [isAdditionalBid, setIsAdditionalBid] = useState(data.isAdditionalBid);
  const [isInsuredCover, setIsInsuredCover] = useState(data.isInsuredCover);
  const [isThirdPartyCover, setIsThirdPartyCover] = useState(data.isThirdPartyCover);
  const [possibleWinnerInput, setPossibleWinnerInput] = useState(
    data.possibleWinnerText
  );
  const [additionalCommentsInput, setAdditionalCommentsInput] = useState(
    data.additionalComments
  );
  const [includeItemizedPage, setIncludeItemizedPage] = useState(false);

  useEffect(() => {
    if (open) {
      setViewMode(initialViewMode);
      setIsFirstBid(data.isFirstBid);
      setIsAdditionalBid(data.isAdditionalBid);
      setIsInsuredCover(data.isInsuredCover);
      setIsThirdPartyCover(data.isThirdPartyCover);
      setPossibleWinnerInput(data.possibleWinnerText);
      setAdditionalCommentsInput(data.additionalComments);
      setIncludeItemizedPage(false);
    }
  }, [
    open,
    initialViewMode,
    data.isFirstBid,
    data.isAdditionalBid,
    data.isInsuredCover,
    data.isThirdPartyCover,
    data.possibleWinnerText,
    data.additionalComments,
  ]);

  useEffect(() => {
    if (!open || viewMode !== 'pdf') {
      setPdfPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewError('');
      return;
    }

    let cancelled = false;
    let createdBlobUrl: string | null = null;
    setGeneratingPreview(true);
    setPreviewError('');

    createMarkupPdfBlobUrl(
      buildSurveyListBiddersPdfHtml(data, {
        isFirstBid,
        isAdditionalBid,
        isInsuredCover,
        isThirdPartyCover,
        possibleWinnerText: possibleWinnerInput,
        additionalComments: additionalCommentsInput,
        includeItemizedPage,
      })
    )
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdBlobUrl = url;
        setPdfPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewError(
            'Could not render inline PDF preview. Use Download PDF instead.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setGeneratingPreview(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdBlobUrl && createdBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [
    open,
    viewMode,
    data,
    isFirstBid,
    isAdditionalBid,
    isInsuredCover,
    isThirdPartyCover,
    possibleWinnerInput,
    additionalCommentsInput,
    includeItemizedPage,
  ]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-survey-sheet');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      cleanup();
      window.removeEventListener('afterprint', cleanup);
    };
  }, []);

  if (!open) return null;

  const handlePrint = () => {
    setViewMode('form');
    document.body.classList.add('printing-survey-sheet');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-survey-sheet');
      }, 400);
    }, 60);
  };

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadSurveyListBiddersPdf(data, {
        isFirstBid,
        isAdditionalBid,
        isInsuredCover,
        isThirdPartyCover,
        possibleWinnerText: possibleWinnerInput,
        additionalComments: additionalCommentsInput,
        includeItemizedPage,
      });
    } finally {
      setDownloading(false);
    }
  };

  const surveyItems: Array<{
    category: 'replace' | 'repair';
    index: number;
    itemName: string;
  }> = [
    ...data.partsToReplace.map((itemName, i) => ({
      category: 'replace' as const,
      index: i + 1,
      itemName,
    })),
    ...data.partsToRepair.map((itemName, i) => ({
      category: 'repair' as const,
      index: i + 1,
      itemName,
    })),
  ];

  const part1Rows = buildPart1TableRows(data);

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Part I - Tender Analysis Form"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[920px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              PART I - TENDER ANALYSIS FORM
            </p>
            <p className="text-[11px] text-slate-600">
              Ethiopian Insurance Corporation · Tender Analysis and Motor Claims Approval Forms
            </p>
            {surveyItems.length > 0 && (
              <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeItemizedPage}
                  onChange={(e) => setIncludeItemizedPage(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                />
                Attach Itemized Survey List Breakdown (Page 2)
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'form'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Details Form
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pdf')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'pdf'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                PDF Format
              </button>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Sheet
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? 'Generating PDF...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              Close
            </button>
          </div>
        </div>

        {viewMode === 'pdf' && (
          <div className="no-print space-y-3">
            {generatingPreview ? (
              <div className="flex h-[70vh] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600">
                Rendering A4 PDF format preview...
              </div>
            ) : previewError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                {previewError}
              </div>
            ) : pdfPreviewUrl ? (
              <iframe
                title="Part I Tender Analysis PDF Format"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        <article
          className={`bg-white text-slate-900 ${
            viewMode === 'pdf' ? 'hidden print:block' : ''
          }`}
        >
          {/* Official Header */}
          <header className="border-b-2 border-slate-900 pb-2.5 text-center">
            <h1 className="font-display text-base font-extrabold uppercase tracking-wide text-slate-900 sm:text-lg">
              ETHIOPIAN INSURANCE CORPORATION
            </h1>
            <p className="mt-0.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              TENDER ANALYSIS AND MOTOR CLAIMS APPROVAL FORMS
            </p>
            <p className="mt-1 text-sm font-extrabold uppercase tracking-wide text-slate-900 underline underline-offset-4">
              PART I - TENDER ANALYSIS FORM
            </p>
          </header>

          {/* Date Line */}
          <div className="mt-3 flex justify-end text-xs">
            <div className="flex items-end gap-2">
              <span className="font-bold text-slate-900">Date</span>
              <span className="min-w-[145px] border-b border-slate-900 px-2 pb-0.5 text-center font-mono text-slate-900">
                {data.formDate || '\u00A0'}
              </span>
            </div>
          </div>

          {/* Section A: Details of the policy */}
          <section className="mt-3">
            <h2 className="text-xs font-bold text-slate-900">
              A. Details of the policy
            </h2>
            <div className="mt-2.5 space-y-2.5 text-xs">
              <div className="flex items-end gap-2">
                <span className="whitespace-nowrap font-semibold text-slate-800">
                  Name of Insured
                </span>
                <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-medium text-slate-900">
                  {data.insuredName || '\u00A0'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2 print:grid-cols-2">
                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Claim No.
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono font-semibold text-slate-900">
                    {data.claimNumber || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Policy Period
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono text-slate-900">
                    {data.policyPeriod || '\u00A0'}
                  </span>
                </div>

                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Plate No.
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono font-semibold text-slate-900">
                    {data.insuredPlateNo || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Date of Accident
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono text-slate-900">
                    {data.accidentDate || '\u00A0'}
                  </span>
                </div>

                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Make and Model
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-medium text-slate-900">
                    {data.vehicleType || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Type of Cover
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-semibold text-slate-900">
                    {data.typeOfCover}
                  </span>
                </div>

                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Sum Insured
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono text-slate-900">
                    {data.sumInsuredText || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Year of Make
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono text-slate-900">
                    {data.yearOfManufacture || '\u00A0'}
                  </span>
                </div>

                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    Excess, if any
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono text-slate-900">
                    {data.excessText || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-end gap-2">
                  <span className="whitespace-nowrap font-semibold text-slate-800">
                    T/p plate no
                  </span>
                  <span className="flex-1 border-b border-slate-700 px-1.5 pb-0.5 font-mono text-slate-900">
                    {data.thirdPartyPlateNo || '\u00A0'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Bid & Coverage Type Checkboxes */}
          <section className="mt-4 grid grid-cols-2 gap-x-8 gap-y-2.5 text-xs font-bold text-slate-900">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isFirstBid}
                onChange={(e) => setIsFirstBid(e.target.checked)}
                className="h-3.5 w-3.5 rounded-none border-slate-900 text-slate-900 focus:ring-slate-900"
              />
              <span>First Bid</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isAdditionalBid}
                onChange={(e) => setIsAdditionalBid(e.target.checked)}
                className="h-3.5 w-3.5 rounded-none border-slate-900 text-slate-900 focus:ring-slate-900"
              />
              <span>Additional</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isInsuredCover}
                onChange={(e) => setIsInsuredCover(e.target.checked)}
                className="h-3.5 w-3.5 rounded-none border-slate-900 text-slate-900 focus:ring-slate-900"
              />
              <span>INSURED</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isThirdPartyCover}
                onChange={(e) => setIsThirdPartyCover(e.target.checked)}
                className="h-3.5 w-3.5 rounded-none border-slate-900 text-slate-900 focus:ring-slate-900"
              />
              <span>THIRD PARTY</span>
            </label>
          </section>

          {/* Main Bidders Table */}
          <section className="mt-4">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border-[1.5px] border-slate-900 text-xs">
                <thead>
                  <tr className="bg-slate-50">
                    <th
                      rowSpan={2}
                      className="w-14 border border-slate-900 px-2 py-1.5 text-center font-bold"
                    >
                      S/ No.
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-900 px-3 py-1.5 text-left font-bold"
                    >
                      Bidders
                    </th>
                    <th
                      colSpan={2}
                      className="border border-slate-900 px-3 py-1 text-center font-bold"
                    >
                      Main Vehicle
                    </th>
                    <th
                      rowSpan={2}
                      className="w-32 border border-slate-900 px-3 py-1.5 text-center font-bold"
                    >
                      TOTAL
                    </th>
                  </tr>
                  <tr className="bg-slate-50">
                    <th className="w-28 border border-slate-900 px-3 py-1 text-center font-bold">
                      Part
                    </th>
                    <th className="w-28 border border-slate-900 px-3 py-1 text-center font-bold">
                      Labor
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {part1Rows.map((row) => (
                    <tr key={row.sno}>
                      <td className="border border-slate-900 px-2 py-2 text-center font-mono font-semibold text-slate-900">
                        {row.sno}
                      </td>
                      <td
                        className={`border border-slate-900 px-3 py-2 text-slate-900 ${
                          row.sno === 1 ? 'font-bold' : 'font-semibold'
                        }`}
                      >
                        {row.bidderLabel || '\u00A0'}
                      </td>
                      <td className="border border-slate-900 px-3 py-2 text-right font-mono tabular-nums text-slate-900">
                        {row.partText || '\u00A0'}
                      </td>
                      <td className="border border-slate-900 px-3 py-2 text-right font-mono tabular-nums text-slate-900">
                        {row.laborText || '\u00A0'}
                      </td>
                      <td className="border border-slate-900 px-3 py-2 text-right font-mono font-bold tabular-nums text-slate-900">
                        {row.totalText || '\u00A0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Possible Winner */}
          <section className="mt-4 text-xs">
            <div className="flex flex-wrap items-end gap-2">
              <label
                htmlFor="part1-possible-winner"
                className="whitespace-nowrap font-bold text-slate-900"
              >
                Possible Winner
              </label>
              <input
                id="part1-possible-winner"
                type="text"
                value={possibleWinnerInput}
                onChange={(e) => setPossibleWinnerInput(e.target.value)}
                placeholder="Write possible / recommended winning bidder..."
                className="min-w-[240px] flex-1 border-b border-slate-900 bg-transparent px-1.5 pb-0.5 font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-800 focus:outline-none print:hidden"
              />
              <span className="hidden min-w-[240px] flex-1 border-b border-slate-900 px-1.5 pb-0.5 font-semibold text-slate-900 print:inline-block">
                {possibleWinnerInput || '\u00A0'}
              </span>
            </div>
          </section>

          {/* Additional Comments */}
          <section className="mt-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-end gap-2">
              <label
                htmlFor="part1-additional-comments"
                className="whitespace-nowrap font-bold text-slate-900"
              >
                Additional comments
              </label>
              <input
                id="part1-additional-comments"
                type="text"
                value={additionalCommentsInput}
                onChange={(e) => setAdditionalCommentsInput(e.target.value)}
                placeholder="Write additional committee comments..."
                className="min-w-[240px] flex-1 border-b border-slate-900 bg-transparent px-1.5 pb-0.5 text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-800 focus:outline-none print:hidden"
              />
              <span className="hidden min-w-[240px] flex-1 border-b border-slate-900 px-1.5 pb-0.5 text-slate-900 print:inline-block">
                {additionalCommentsInput || '\u00A0'}
              </span>
            </div>
            <div className="h-4 border-b border-slate-900">&nbsp;</div>
          </section>

          {/* Committee Signatories Table */}
          <section className="mt-6">
            <p className="mb-1 text-xs font-bold text-slate-900">Bid Committee</p>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b-[1.5px] border-slate-900">
                  <th className="w-8 py-1.5 pr-2 text-left font-bold">&nbsp;</th>
                  <th className="px-2 py-1.5 text-left font-bold text-slate-900">
                    Name
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold text-slate-900">
                    Title
                  </th>
                  <th className="w-52 py-1.5 pl-2 text-left font-bold text-slate-900">
                    Signature
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.signatories.map((sig) => (
                  <tr key={sig.no}>
                    <td className="py-2.5 pr-2 font-semibold text-slate-900">
                      {sig.no}.
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-slate-900">
                      {sig.name ? (
                        sig.name
                      ) : (
                        <div className="h-4 border-b border-slate-400">&nbsp;</div>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-slate-900">
                      {sig.title ? (
                        sig.title
                      ) : (
                        <div className="h-4 border-b border-slate-400">&nbsp;</div>
                      )}
                    </td>
                    <td className="py-2.5 pl-2">
                      <div className="min-h-[16px] border-b border-slate-900 pb-0.5 text-[11px] font-semibold text-emerald-800">
                        {sig.signatureText || '\u00A0'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Optional Page 2: Itemized Survey Breakdown */}
          {includeItemizedPage &&
            surveyItems.length > 0 &&
            data.bidders.length > 0 && (
              <section className="print-page-break mt-8 border-t border-dashed border-slate-300 pt-6 print:border-0 print:pt-0">
                <p className="mb-2 text-xs font-bold text-slate-900">
                  Attachment: Itemized Survey List vs. Bidders Price Breakdown ({data.claimNumber})
                </p>
                <div className="overflow-x-auto rounded border border-slate-900">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b-2 border-slate-900 bg-slate-100">
                        <th className="w-9 border-r border-slate-300 px-2 py-1.5 text-center font-bold">
                          ተ.ቁ
                        </th>
                        <th className="border-r border-slate-300 px-2.5 py-1.5 text-left font-bold">
                          Survey Item Description
                        </th>
                        <th className="px-2.5 py-1.5 text-left font-bold">
                          Category
                        </th>
                        {data.bidders.map((b) => (
                          <th
                            key={b.garageId}
                            className="border-l border-slate-300 px-2.5 py-1.5 text-right font-bold"
                          >
                            <div>{b.garageName}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {surveyItems.map((item, idx) => (
                        <tr
                          key={`${item.category}-${item.index}`}
                          className="border-b border-slate-200"
                        >
                          <td className="border-r border-slate-200 px-2 py-1 text-center font-mono text-[11px] text-slate-600">
                            {idx + 1}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-1 text-slate-900">
                            {item.itemName}
                          </td>
                          <td className="px-2.5 py-1 text-[11px] text-slate-600">
                            {item.category === 'replace'
                              ? 'Replace (የሚለወጡ)'
                              : 'Repair (የሚስተካከሉ)'}
                          </td>
                          {data.bidders.map((b) => {
                            const val = getBidderItemQuote(
                              b.bid,
                              item.category,
                              item.index,
                              item.itemName
                            );
                            return (
                              <td
                                key={b.garageId}
                                className="border-l border-slate-200 px-2.5 py-1 text-right font-mono text-[11px] tabular-nums"
                              >
                                {val !== null
                                  ? `${val.toLocaleString()} ETB`
                                  : b.bid
                                  ? 'Lump Sum'
                                  : '—'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
        </article>
      </div>
    </div>,
    document.body
  );
}
