import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Eye, FileText, Printer, X } from 'lucide-react';
import { BranchInfo } from '../types/claim';
import { ExtendedClaimRecord, SiteBrandingSettings } from '../types/portal';
import {
  createMarkupPdfBlobUrl,
  downloadMarkupAsPdf,
  escapePdfHtml,
} from '../utils/pdfExport';
import { formatPreliminarySurveyTitleEnglish } from '../utils/preliminaryReportTitle';

export const DEFAULT_PRELIM_SURVEY_TITLE_AMHARIC =
  'የመጀመሪያ ደረጃ የተሽከርካሪ ጉዳት መገምገሚያ ቅጽ';
export const DEFAULT_PRELIM_SURVEY_TITLE_ENGLISH =
  'PRELIMINARY MOTOR SURVEY REPORT';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface PreliminarySurveySheetData {
  organizationAmharicName?: string;
  organizationEnglishName?: string;
  organizationShortName?: string;
  headerSubtitle?: string;
  headerLogoLayout?: 'standard' | 'centered' | 'banner';
  safeLogoUrl?: string;
  reportTitleAmharic?: string;
  reportTitleEnglish?: string;
  showDistrictInHeader?: boolean;
  showSealInHeader?: boolean;
  headerBorderColor?: string;
  headerBorderStyle?: 'solid' | 'double' | 'none';
  branchName?: string;
  districtLabel: string;
  inspectionDate: string;
  insuredPlateNo: string;
  vehicleType: string;
  thirdPartyPlateNo: string;
  chassisNo: string;
  claimFileNo: string;
  yearOfManufacture: string;
  partsToReplace: string[];
  partsToRepair: string[];
  surveyedBy: string;
  surveyedByNameAmharic?: string;
  surveyedByTitleAmharic?: string;
  surveyedBySignature: string;
  checkedBy: string;
  checkedByNameAmharic?: string;
  checkedByTitleAmharic?: string;
  checkedBySignature: string;
  approvedBy?: string;
  approvedByNameAmharic?: string;
  approvedByTitleAmharic?: string;
  approvedBySignature?: string;
  isNonDrivable?: boolean;
  claimRef?: string;
}

interface PreliminarySurveyPrintModalProps {
  open: boolean;
  data: PreliminarySurveySheetData;
  initialViewMode?: 'form' | 'pdf';
  attachedPdfDataUrl?: string;
  attachedPdfName?: string;
  onClose: () => void;
}

function isSafeImageSource(url?: string): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

function resolvePreliminarySurveyLogoUrl(
  branding?: SiteBrandingSettings
): string | undefined {
  const prelimLogo = branding?.preliminarySurveyLogoDataUrl?.trim();
  if (isSafeImageSource(prelimLogo)) return prelimLogo;
  const policeLogo = branding?.policeReportLogoDataUrl?.trim();
  if (isSafeImageSource(policeLogo)) return policeLogo;
  const siteLogo = branding?.logoDataUrl?.trim();
  if (isSafeImageSource(siteLogo)) return siteLogo;
  return undefined;
}

function sanitizeHeaderBorderColor(color?: string): string {
  const trimmed = (color || '').trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : '#0f172a';
}

export function buildPreliminarySurveySheetData(
  claim: ExtendedClaimRecord,
  branches: BranchInfo[] = [],
  branding?: SiteBrandingSettings,
  overrides?: Partial<PreliminarySurveySheetData>
): PreliminarySurveySheetData {
  const saved = claim.preliminaryReport;
  const primaryReq = claim.assessmentRequests?.[0];
  const claimBranch =
    branches.find(
      (b) => b.id === (primaryReq?.preparedByBranchId || claim.form.branchId)
    ) || branches.find((b) => b.id === claim.form.branchId);

  const orgEnglish =
    overrides?.organizationEnglishName !== undefined
      ? overrides.organizationEnglishName
      : branding?.preliminarySurveyHeaderTitle?.trim() ||
        branding?.organizationName ||
        'MCS';
  const orgAmharic =
    overrides?.organizationAmharicName !== undefined
      ? overrides.organizationAmharicName
      : branding?.preliminarySurveyHeaderAmharic?.trim() ||
        branding?.organizationNameAmharic?.trim() ||
        branding?.policeReportHeaderAmharic?.trim() ||
        '';
  const orgShort =
    overrides?.organizationShortName ||
    branding?.organizationShortName ||
    orgEnglish ||
    'MCS';
  const headerSubtitle =
    overrides?.headerSubtitle !== undefined
      ? overrides.headerSubtitle
      : branding?.preliminarySurveyHeaderSubtitle?.trim() ||
        branding?.policeReportHeaderSubtitle?.trim() ||
        '';
  const headerLogoLayout: 'standard' | 'centered' | 'banner' =
    overrides?.headerLogoLayout ||
    branding?.preliminarySurveyLogoLayout ||
    'standard';

  const reportTitleAmharic =
    overrides?.reportTitleAmharic !== undefined
      ? overrides.reportTitleAmharic
      : branding?.preliminarySurveyReportTitleAmharic !== undefined
      ? branding.preliminarySurveyReportTitleAmharic.trim()
      : DEFAULT_PRELIM_SURVEY_TITLE_AMHARIC;
  const baseTitleEnglish =
    overrides?.reportTitleEnglish !== undefined
      ? overrides.reportTitleEnglish
      : branding?.preliminarySurveyReportTitleEnglish !== undefined
      ? branding.preliminarySurveyReportTitleEnglish.trim()
      : DEFAULT_PRELIM_SURVEY_TITLE_ENGLISH;
  const reportTitleEnglish =
    overrides?.reportTitleEnglish !== undefined
      ? overrides.reportTitleEnglish
      : baseTitleEnglish
      ? formatPreliminarySurveyTitleEnglish(baseTitleEnglish, claim, branches)
      : '';

  return {
    organizationAmharicName: orgAmharic,
    organizationEnglishName: orgEnglish,
    organizationShortName: orgShort,
    headerSubtitle,
    headerLogoLayout,
    safeLogoUrl:
      overrides?.safeLogoUrl !== undefined
        ? overrides.safeLogoUrl
        : resolvePreliminarySurveyLogoUrl(branding),
    reportTitleAmharic,
    reportTitleEnglish,
    showDistrictInHeader:
      overrides?.showDistrictInHeader !== undefined
        ? overrides.showDistrictInHeader
        : branding?.preliminarySurveyShowDistrict !== false,
    showSealInHeader:
      overrides?.showSealInHeader !== undefined
        ? overrides.showSealInHeader
        : branding?.preliminarySurveyShowSeal !== false,
    headerBorderColor: sanitizeHeaderBorderColor(
      overrides?.headerBorderColor || branding?.preliminarySurveyHeaderBorderColor
    ),
    headerBorderStyle:
      overrides?.headerBorderStyle ||
      branding?.preliminarySurveyHeaderBorderStyle ||
      'double',
    branchName:
      overrides?.branchName !== undefined
        ? overrides.branchName
        : saved?.branchName ||
          primaryReq?.preparedByBranchName ||
          claimBranch?.name ||
          claim.branchName ||
          '',
    districtLabel:
      overrides?.districtLabel ??
      (saved?.districtLabel ||
        saved?.branchName ||
        primaryReq?.preparedByBranchAmharicName ||
        claimBranch?.amharicName ||
        primaryReq?.preparedByBranchName ||
        claim.branchName ||
        ''),
    inspectionDate:
      overrides?.inspectionDate ??
      (saved?.inspectionDate || saved?.preparedAt?.slice(0, 10) || ''),
    insuredPlateNo:
      overrides?.insuredPlateNo ??
      (saved?.insuredPlateNo || claim.form.plateNumber || ''),
    vehicleType:
      overrides?.vehicleType ??
      (saved?.vehicleType || claim.form.vehicleMake || ''),
    thirdPartyPlateNo:
      overrides?.thirdPartyPlateNo ?? (saved?.thirdPartyPlateNo || ''),
    chassisNo:
      overrides?.chassisNo ??
      (saved?.chassisNo || claim.underwritingDetails?.chassisNo || ''),
    claimFileNo:
      overrides?.claimFileNo ??
      (saved?.claimFileNo || claim.claimNumber || claim.referenceNumber),
    yearOfManufacture:
      overrides?.yearOfManufacture ??
      (saved?.yearOfManufacture || claim.form.vehicleYear || ''),
    partsToReplace: overrides?.partsToReplace ?? (saved?.partsToReplace || []),
    partsToRepair: overrides?.partsToRepair ?? (saved?.partsToRepair || []),
    surveyedBy:
      overrides?.surveyedBy ??
      (saved?.surveyedBy || saved?.preparedByName || ''),
    surveyedByNameAmharic:
      overrides?.surveyedByNameAmharic ??
      (saved?.surveyedByNameAmharic || ''),
    surveyedByTitleAmharic:
      overrides?.surveyedByTitleAmharic ??
      (saved?.surveyedByTitleAmharic || ''),
    surveyedBySignature:
      overrides?.surveyedBySignature ?? (saved?.surveyedBySignature || ''),
    checkedBy:
      overrides?.checkedBy ??
      (saved?.checkedBy ||
        saved?.verifiedByName ||
        saved?.approvedByName ||
        (claim.form?.drivableStatus !== 'non_drivable'
          ? claim.assignedSurveyorBy
          : '') ||
        ''),
    checkedByNameAmharic:
      overrides?.checkedByNameAmharic ??
      (saved?.checkedByNameAmharic || saved?.approvedByNameAmharic || ''),
    checkedByTitleAmharic:
      overrides?.checkedByTitleAmharic ??
      (saved?.checkedByTitleAmharic || saved?.approvedByTitleAmharic || ''),
    checkedBySignature:
      overrides?.checkedBySignature ??
      (saved?.checkedBySignature || saved?.approvedBySignature || ''),
    approvedBy:
      overrides?.approvedBy ??
      (saved?.approvedBy || saved?.approvedByName || ''),
    approvedByNameAmharic:
      overrides?.approvedByNameAmharic ??
      (saved?.approvedByNameAmharic || ''),
    approvedByTitleAmharic:
      overrides?.approvedByTitleAmharic ??
      (saved?.approvedByTitleAmharic || ''),
    approvedBySignature:
      overrides?.approvedBySignature ?? (saved?.approvedBySignature || ''),
    isNonDrivable:
      overrides?.isNonDrivable ??
      claim.form?.drivableStatus === 'non_drivable',
    claimRef: overrides?.claimRef ?? claim.referenceNumber,
  };
}

function buildSurveySealSvgMarkup(
  opacity = 0.88,
  sizePx = 74,
  shortName = 'MCS',
  fullName = 'MCS',
  accentColor = '#0f172a'
): string {
  const safeShort = escapePdfHtml((shortName || 'MCS').slice(0, 10));
  const safeFull = escapePdfHtml((fullName || 'MCS').toUpperCase().slice(0, 28));
  const safeColor = sanitizeHeaderBorderColor(accentColor);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${sizePx}" height="${sizePx}" style="display:block;opacity:${opacity};">
    <circle cx="60" cy="60" r="56" fill="none" stroke="${safeColor}" stroke-width="2.2"/>
    <circle cx="60" cy="60" r="43" fill="none" stroke="${safeColor}" stroke-width="1.4"/>
    <circle cx="60" cy="60" r="30" fill="none" stroke="${safeColor}" stroke-width="1.2"/>
    <path d="M40 72 L40 50 Q60 36 80 50 L80 72 Q60 84 40 72 Z" fill="none" stroke="${safeColor}" stroke-width="2"/>
    <text x="60" y="63" text-anchor="middle" font-size="13" font-weight="700" fill="${safeColor}" font-family="serif">${safeShort}</text>
    <text x="60" y="21" text-anchor="middle" font-size="7" font-weight="700" fill="${safeColor}" font-family="sans-serif">${safeFull}</text>
    <text x="60" y="106" text-anchor="middle" font-size="6.4" font-weight="700" fill="${safeColor}" font-family="serif">MOTOR CLAIM SURVEY</text>
  </svg>`;
}

export function PreliminarySurveyCircularSeal({
  size = 68,
  opacity = 0.88,
  shortName = 'MCS',
  fullName = 'MCS',
  accentColor = '#0f172a',
}: {
  size?: number;
  opacity?: number;
  shortName?: string;
  fullName?: string;
  accentColor?: string;
}) {
  const safeShort = (shortName || 'MCS').slice(0, 10);
  const safeFull = (fullName || 'MCS').toUpperCase().slice(0, 28);
  const safeColor = sanitizeHeaderBorderColor(accentColor);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      style={{ opacity }}
      aria-hidden="true"
    >
      <circle
        cx="60"
        cy="60"
        r="56"
        fill="none"
        stroke={safeColor}
        strokeWidth="2.2"
      />
      <circle
        cx="60"
        cy="60"
        r="43"
        fill="none"
        stroke={safeColor}
        strokeWidth="1.4"
      />
      <circle
        cx="60"
        cy="60"
        r="30"
        fill="none"
        stroke={safeColor}
        strokeWidth="1.2"
      />
      <path
        d="M40 72 L40 50 Q60 36 80 50 L80 72 Q60 84 40 72 Z"
        fill="none"
        stroke={safeColor}
        strokeWidth="2"
      />
      <text
        x="60"
        y="63"
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fill={safeColor}
        fontFamily="serif"
      >
        {safeShort}
      </text>
      <text
        x="60"
        y="21"
        textAnchor="middle"
        fontSize="7"
        fontWeight="700"
        fill={safeColor}
        fontFamily="sans-serif"
      >
        {safeFull}
      </text>
      <text
        x="60"
        y="106"
        textAnchor="middle"
        fontSize="6.4"
        fontWeight="700"
        fill={safeColor}
        fontFamily="serif"
      >
        MOTOR CLAIM SURVEY
      </text>
    </svg>
  );
}

export function PreliminarySurveyHeaderBlock({
  data,
  compact = false,
}: {
  data: Pick<
    PreliminarySurveySheetData,
    | 'organizationAmharicName'
    | 'organizationEnglishName'
    | 'organizationShortName'
    | 'headerSubtitle'
    | 'headerLogoLayout'
    | 'safeLogoUrl'
    | 'reportTitleAmharic'
    | 'reportTitleEnglish'
    | 'showDistrictInHeader'
    | 'showSealInHeader'
    | 'headerBorderColor'
    | 'headerBorderStyle'
    | 'branchName'
    | 'districtLabel'
  >;
  compact?: boolean;
}) {
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [data.safeLogoUrl]);

  const effectiveLogoUrl =
    data.safeLogoUrl && !logoLoadFailed ? data.safeLogoUrl : undefined;
  const orgEnglish = data.organizationEnglishName?.trim() || 'MCS';
  const orgAmharic = data.organizationAmharicName?.trim() || '';
  const orgShort = data.organizationShortName?.trim() || orgEnglish || 'MCS';
  const subtitle = data.headerSubtitle?.trim() || '';
  const layout = data.headerLogoLayout || 'standard';
  const showDistrict = data.showDistrictInHeader !== false;
  const showSeal = data.showSealInHeader !== false;
  const borderColor = sanitizeHeaderBorderColor(data.headerBorderColor);
  const borderStyle = data.headerBorderStyle || 'double';
  const reportTitleAm = data.reportTitleAmharic?.trim() || '';
  const reportTitleEn = data.reportTitleEnglish?.trim() || '';
  const districtText =
    data.districtLabel?.trim() || data.branchName?.trim() || '';

  const borderCss =
    borderStyle === 'none'
      ? undefined
      : borderStyle === 'double'
      ? `3px double ${borderColor}`
      : `2px solid ${borderColor}`;

  const logoSizeClass = compact ? 'h-12 w-12' : 'h-16 w-16';
  const sealSize = compact ? 50 : 68;

  return (
    <header>
      <div
        className={compact ? 'pb-2.5' : 'pb-3'}
        style={borderCss ? { borderBottom: borderCss } : undefined}
      >
        {layout === 'banner' && effectiveLogoUrl ? (
          <div className="text-center">
            <img
              src={effectiveLogoUrl}
              alt={`${orgEnglish} Preliminary Survey Header`}
              referrerPolicy="no-referrer"
              onError={() => setLogoLoadFailed(true)}
              className={`mx-auto w-full object-contain ${
                compact ? 'max-h-16' : 'max-h-24'
              }`}
            />
            {orgAmharic && (
              <h1
                className={`mt-1.5 font-bold tracking-tight text-slate-950 ${
                  compact ? 'text-sm' : 'text-lg'
                }`}
              >
                {orgAmharic}
              </h1>
            )}
            {(!orgAmharic || orgEnglish !== orgAmharic) && (
              <p
                className={`font-serif font-bold text-slate-800 ${
                  compact ? 'text-xs' : 'text-sm'
                }`}
              >
                {orgEnglish}
              </p>
            )}
            {showDistrict && districtText && (
              <p
                className={`mt-0.5 font-bold text-slate-900 ${
                  compact ? 'text-xs' : 'text-sm'
                }`}
              >
                {districtText}
              </p>
            )}
            {subtitle && (
              <p
                className={`mt-0.5 text-slate-600 ${
                  compact ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
        ) : layout === 'centered' ? (
          <div className="text-center">
            {(effectiveLogoUrl || showSeal) && (
              <div className="mb-1.5 flex justify-center">
                {effectiveLogoUrl ? (
                  <img
                    src={effectiveLogoUrl}
                    alt={`${orgEnglish} Emblem`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadFailed(true)}
                    className={`${logoSizeClass} object-contain`}
                  />
                ) : (
                  <PreliminarySurveyCircularSeal
                    size={sealSize}
                    opacity={0.9}
                    shortName={orgShort}
                    fullName={orgEnglish}
                    accentColor={borderColor}
                  />
                )}
              </div>
            )}
            {orgAmharic && (
              <h1
                className={`font-bold tracking-tight text-slate-950 ${
                  compact ? 'text-sm' : 'text-lg'
                }`}
              >
                {orgAmharic}
              </h1>
            )}
            {(!orgAmharic || orgEnglish !== orgAmharic) && (
              <p
                className={`font-serif font-bold text-slate-900 ${
                  orgAmharic
                    ? compact
                      ? 'text-xs'
                      : 'text-sm'
                    : compact
                    ? 'text-sm'
                    : 'text-lg'
                }`}
              >
                {orgEnglish}
              </p>
            )}
            {showDistrict && districtText && (
              <p
                className={`mt-0.5 font-bold text-slate-900 ${
                  compact ? 'text-xs' : 'text-sm'
                }`}
              >
                {districtText}
              </p>
            )}
            {subtitle && (
              <p
                className={`mt-0.5 text-slate-600 ${
                  compact ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div
              className={`flex shrink-0 items-center justify-start ${
                compact ? 'w-14' : 'w-20'
              }`}
            >
              {effectiveLogoUrl ? (
                <img
                  src={effectiveLogoUrl}
                  alt={`${orgEnglish} Logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoLoadFailed(true)}
                  className={`${logoSizeClass} object-contain`}
                />
              ) : showSeal ? (
                <PreliminarySurveyCircularSeal
                  size={sealSize}
                  opacity={0.9}
                  shortName={orgShort}
                  fullName={orgEnglish}
                  accentColor={borderColor}
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1 text-center">
              {orgAmharic && (
                <h1
                  className={`font-bold tracking-tight text-slate-950 ${
                    compact ? 'text-sm' : 'text-lg'
                  }`}
                >
                  {orgAmharic}
                </h1>
              )}
              {(!orgAmharic || orgEnglish !== orgAmharic) && (
                <p
                  className={`font-serif font-bold text-slate-900 ${
                    orgAmharic
                      ? compact
                        ? 'text-xs'
                        : 'text-sm'
                      : compact
                      ? 'text-sm'
                      : 'text-lg'
                  }`}
                >
                  {orgEnglish}
                </p>
              )}
              {showDistrict && districtText && (
                <p
                  className={`mt-0.5 font-bold text-slate-900 ${
                    compact ? 'text-xs' : 'text-sm'
                  }`}
                >
                  {districtText}
                </p>
              )}
              {subtitle && (
                <p
                  className={`mt-0.5 text-slate-600 ${
                    compact ? 'text-[10px]' : 'text-[11px]'
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>
            <div
              className={`flex shrink-0 items-center justify-end ${
                compact ? 'w-14' : 'w-20'
              }`}
            >
              {showSeal && (
                <PreliminarySurveyCircularSeal
                  size={sealSize}
                  opacity={0.85}
                  shortName={orgShort}
                  fullName={orgEnglish}
                  accentColor={borderColor}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {(reportTitleAm || reportTitleEn) && (
        <div className={`${compact ? 'mt-2' : 'mt-3'} text-center`}>
          {reportTitleAm && (
            <h2
              className={`inline-block font-bold text-slate-950 ${
                compact ? 'text-xs' : 'text-sm'
              }`}
              style={{ borderBottom: `1.5px solid ${borderColor}`, paddingBottom: '2px' }}
            >
              {reportTitleAm}
            </h2>
          )}
          {reportTitleEn && (
            <p
              className={`font-bold uppercase tracking-wider ${
                compact ? 'mt-0.5 text-[10px]' : 'mt-1 text-[11px]'
              }`}
              style={{ color: borderColor }}
            >
              {reportTitleEn}
            </p>
          )}
        </div>
      )}
    </header>
  );
}

export function buildPreliminarySurveyHeaderHtml(
  data: PreliminarySurveySheetData
): string {
  const esc = escapePdfHtml;
  const orgEnglish = data.organizationEnglishName?.trim() || 'MCS';
  const orgAmharic = data.organizationAmharicName?.trim() || '';
  const orgShort = data.organizationShortName?.trim() || orgEnglish || 'MCS';
  const subtitle = data.headerSubtitle?.trim() || '';
  const layout = data.headerLogoLayout || 'standard';
  const showDistrict = data.showDistrictInHeader !== false;
  const showSeal = data.showSealInHeader !== false;
  const borderColor = sanitizeHeaderBorderColor(data.headerBorderColor);
  const borderStyle = data.headerBorderStyle || 'double';
  const reportTitleAm = data.reportTitleAmharic?.trim() || '';
  const reportTitleEn = data.reportTitleEnglish?.trim() || '';
  const districtText =
    data.districtLabel?.trim() || data.branchName?.trim() || '';

  const borderCss =
    borderStyle === 'none'
      ? ''
      : borderStyle === 'double'
      ? `border-bottom:3px double ${borderColor};`
      : `border-bottom:2px solid ${borderColor};`;

  const titlesHtml = `
    ${
      orgAmharic
        ? `<div style="font-size:18px;font-weight:700;color:#020617;">${esc(orgAmharic)}</div>`
        : ''
    }
    ${
      !orgAmharic || orgEnglish !== orgAmharic
        ? `<div style="font-family:Georgia,'Times New Roman',serif;font-size:${
            orgAmharic ? '14px' : '18px'
          };font-weight:700;color:#0f172a;${orgAmharic ? 'margin-top:2px;' : ''}">${esc(orgEnglish)}</div>`
        : ''
    }
    ${
      showDistrict && districtText
        ? `<div style="margin-top:3px;font-size:14px;font-weight:700;color:#0f172a;">${esc(districtText)}</div>`
        : ''
    }
    ${
      subtitle
        ? `<div style="margin-top:3px;font-size:11px;color:#475569;">${esc(subtitle)}</div>`
        : ''
    }
  `;

  let letterheadHtml = '';
  if (layout === 'banner' && data.safeLogoUrl) {
    letterheadHtml = `
      <div style="text-align:center;padding-bottom:10px;${borderCss}">
        <img src="${esc(data.safeLogoUrl)}" alt="${esc(orgEnglish)} Header" style="width:100%;max-height:96px;object-fit:contain;display:block;margin:0 auto 6px;" />
        ${titlesHtml}
      </div>
    `;
  } else if (layout === 'centered') {
    const emblemHtml = data.safeLogoUrl
      ? `<img src="${esc(data.safeLogoUrl)}" alt="${esc(orgEnglish)} Emblem" style="width:68px;height:68px;object-fit:contain;display:block;margin:0 auto 6px;" />`
      : showSeal
      ? `<div style="display:flex;justify-content:center;margin-bottom:6px;">${buildSurveySealSvgMarkup(0.9, 68, orgShort, orgEnglish, borderColor)}</div>`
      : '';
    letterheadHtml = `
      <div style="text-align:center;padding-bottom:10px;${borderCss}">
        ${emblemHtml}
        ${titlesHtml}
      </div>
    `;
  } else {
    const leftHtml = data.safeLogoUrl
      ? `<img src="${esc(data.safeLogoUrl)}" alt="${esc(orgEnglish)} Logo" style="width:68px;height:68px;object-fit:contain;display:block;" />`
      : showSeal
      ? buildSurveySealSvgMarkup(0.9, 68, orgShort, orgEnglish, borderColor)
      : '';
    const rightHtml = showSeal
      ? buildSurveySealSvgMarkup(0.85, 68, orgShort, orgEnglish, borderColor)
      : '';
    letterheadHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:10px;${borderCss}">
        <div style="width:74px;flex-shrink:0;display:flex;align-items:center;justify-content:flex-start;">
          ${leftHtml}
        </div>
        <div style="flex:1;text-align:center;">
          ${titlesHtml}
        </div>
        <div style="width:74px;flex-shrink:0;display:flex;align-items:center;justify-content:flex-end;">
          ${rightHtml}
        </div>
      </div>
    `;
  }

  const reportTitleHtml =
    reportTitleAm || reportTitleEn
      ? `<div style="margin-top:10px;text-align:center;">
          ${
            reportTitleAm
              ? `<span style="display:inline-block;border-bottom:1.5px solid ${borderColor};padding:0 6px 2px;font-size:14px;font-weight:700;color:#020617;">${esc(reportTitleAm)}</span>`
              : ''
          }
          ${
            reportTitleEn
              ? `<div style="margin-top:4px;font-size:11px;font-weight:700;color:${borderColor};letter-spacing:0.05em;text-transform:uppercase;">${esc(reportTitleEn)}</div>`
              : ''
          }
        </div>`
      : '';

  return `${letterheadHtml}${reportTitleHtml}`;
}

export function buildPreliminarySurveyPdfHtml(
  data: PreliminarySurveySheetData
): string {
  const replaceList = data.partsToReplace.filter((item) => item.trim().length > 0);
  const repairList = data.partsToRepair.filter((item) => item.trim().length > 0);
  const rowCount = Math.max(20, replaceList.length, repairList.length);

  const rowsHtml = Array.from({ length: rowCount }, (_, i) => {
    const rep = replaceList[i] || '';
    const fix = repairList[i] || '';
    return `<tr style="border-bottom:1px solid #000000;height:24px;">
      <td style="border-right:1px solid #000000;padding:3px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;font-size:11px;">${rep ? i + 1 : ''}</td>
      <td style="border-right:2px solid #000000;padding:3px 8px;font-size:11px;">${escapePdfHtml(rep)}</td>
      <td style="border-right:1px solid #000000;padding:3px 6px;text-align:center;font-family:'IBM Plex Mono',monospace;font-size:11px;">${fix ? i + 1 : ''}</td>
      <td style="padding:3px 8px;font-size:11px;">${escapePdfHtml(fix)}</td>
    </tr>`;
  }).join('');

  const html = `
    <div style="color:#000000;background:#ffffff;">
      ${buildPreliminarySurveyHeaderHtml(data)}
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:10px;font-size:12px;">
        <div style="display:flex;align-items:flex-end;gap:6px;min-width:240px;flex:1;">
          <span style="font-weight:600;white-space:nowrap;">ቅርንጫፍ (Branch Name)፡</span>
          <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-weight:600;">${escapePdfHtml(data.branchName || '')}</span>
        </div>
        <div style="display:flex;align-items:flex-end;gap:6px;min-width:220px;">
          <span style="font-weight:600;">ቀን፡</span>
          <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-family:'IBM Plex Mono',monospace;text-align:center;">${escapePdfHtml(data.inspectionDate || '')}</span>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 32px;font-size:12px;margin-top:10px;">
        <div>
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:6px;">
            <span style="font-weight:500;white-space:nowrap;">የሰሌዳ ቁጥር (ዋስትና ያለዉ)</span>
            <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-family:'IBM Plex Mono',monospace;font-weight:600;">${escapePdfHtml(data.insuredPlateNo)}</span>
          </div>
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:6px;">
            <span style="font-weight:500;white-space:nowrap;">የተሸከርካሪው ዓይነት</span>
            <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-weight:500;">${escapePdfHtml(data.vehicleType)}</span>
          </div>
          <div style="display:flex;align-items:flex-end;gap:8px;">
            <span style="font-weight:500;white-space:nowrap;">ሦስተኛ ወገን ሰሌዳ ቁጥር</span>
            <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.thirdPartyPlateNo)}</span>
          </div>
        </div>
        <div>
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:6px;">
            <span style="font-weight:500;white-space:nowrap;min-width:110px;">የቻሲ ቁጥር :-</span>
            <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.chassisNo)}</span>
          </div>
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:6px;">
            <span style="font-weight:500;white-space:nowrap;min-width:110px;">የካሳ ማህደር ቁ.፡-</span>
            <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-family:'IBM Plex Mono',monospace;font-weight:600;">${escapePdfHtml(data.claimFileNo)}</span>
          </div>
          <div style="display:flex;align-items:flex-end;gap:8px;">
            <span style="font-weight:500;white-space:nowrap;min-width:110px;">የስሪት ዘመን :-</span>
            <span style="flex:1;border-bottom:1px solid #000000;padding:0 4px 2px;font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(data.yearOfManufacture)}</span>
          </div>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;border:1px solid #000000;margin-top:16px;font-size:12px;">
        <thead>
          <tr style="border-bottom:2px solid #000000;background:#ffffff;">
            <th style="width:40px;border-right:1px solid #000000;padding:6px;text-align:center;font-weight:700;">ተ.ቁ</th>
            <th style="width:44%;border-right:2px solid #000000;padding:6px;text-align:center;font-weight:700;">የሚለወጡ ዕቃዎች ዝርዝር</th>
            <th style="width:40px;border-right:1px solid #000000;padding:6px;text-align:center;font-weight:700;">ተ.ቁ</th>
            <th style="width:44%;padding:6px;text-align:center;font-weight:700;">የሚስተካከሉ ዕቃዎች ዝርዝር</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          ${
            data.isNonDrivable
              ? `<tr style="border-top:2px solid #000000;border-bottom:1px solid #000000;">
                  <td colspan="4" style="padding:0;">
                    <div style="display:grid;grid-template-columns:1fr 1fr;">
                      <div style="border-right:1px solid #000000;padding:8px;vertical-align:top;font-size:11px;">
                        <div style="font-weight:700;">PREPARED BY (SURVEYOR) :-</div>
                        ${
                          data.surveyedByNameAmharic?.trim()
                            ? `<div style="margin-top:4px;font-size:12px;font-weight:600;">${escapePdfHtml(data.surveyedByNameAmharic.trim())}</div>`
                            : ''
                        }
                        <div style="margin-top:${data.surveyedByNameAmharic?.trim() ? '2px' : '4px'};min-height:16px;font-size:${data.surveyedByNameAmharic?.trim() ? '11px' : '12px'};font-weight:500;">${escapePdfHtml(data.surveyedBy)}</div>
                        ${
                          data.surveyedByTitleAmharic?.trim()
                            ? `<div style="margin-top:2px;font-size:11px;color:#334155;">${escapePdfHtml(data.surveyedByTitleAmharic.trim())}</div>`
                            : ''
                        }
                        <div style="margin-top:8px;font-weight:700;">SIGNATURE: <span style="font-weight:400;">${escapePdfHtml(data.surveyedBySignature || '_________________')}</span></div>
                      </div>
                      <div style="padding:8px;vertical-align:top;font-size:11px;">
                        <div style="font-weight:700;">CHECKED &amp; APPROVED BY (SUPERVISOR) :-</div>
                        ${
                          (data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim()
                            ? `<div style="margin-top:4px;font-size:12px;font-weight:600;">${escapePdfHtml((data.checkedByNameAmharic || data.approvedByNameAmharic || '').trim())}</div>`
                            : ''
                        }
                        <div style="margin-top:${(data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim() ? '2px' : '4px'};min-height:16px;font-size:${(data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim() ? '11px' : '12px'};font-weight:500;">${escapePdfHtml(data.checkedBy || data.approvedBy || '')}</div>
                        ${
                          (data.checkedByTitleAmharic || data.approvedByTitleAmharic)?.trim()
                            ? `<div style="margin-top:2px;font-size:11px;color:#334155;">${escapePdfHtml((data.checkedByTitleAmharic || data.approvedByTitleAmharic || '').trim())}</div>`
                            : ''
                        }
                        <div style="margin-top:8px;font-weight:700;">SIGNATURE: <span style="font-weight:400;">${escapePdfHtml(data.checkedBySignature || data.approvedBySignature || '_________________')}</span></div>
                      </div>
                    </div>
                  </td>
                </tr>`
              : `<tr style="border-top:2px solid #000000;border-bottom:1px solid #000000;">
                  <td style="border-right:1px solid #000000;padding:8px 6px;"></td>
                  <td style="border-right:2px solid #000000;padding:8px;vertical-align:top;font-size:11px;">
                    <div style="font-weight:700;">SURVEYED BY:-</div>
                    ${
                      data.surveyedByNameAmharic?.trim()
                        ? `<div style="margin-top:4px;font-size:12px;font-weight:600;">${escapePdfHtml(data.surveyedByNameAmharic.trim())}</div>`
                        : ''
                    }
                    <div style="margin-top:${data.surveyedByNameAmharic?.trim() ? '2px' : '4px'};min-height:16px;font-size:${data.surveyedByNameAmharic?.trim() ? '11px' : '12px'};font-weight:500;">${escapePdfHtml(data.surveyedBy)}</div>
                    ${
                      data.surveyedByTitleAmharic?.trim()
                        ? `<div style="margin-top:2px;font-size:11px;color:#334155;">${escapePdfHtml(data.surveyedByTitleAmharic.trim())}</div>`
                        : ''
                    }
                    <div style="margin-top:8px;font-weight:700;">SIGNATURE: <span style="font-weight:400;">${escapePdfHtml(data.surveyedBySignature || '_______________________')}</span></div>
                  </td>
                  <td style="border-right:1px solid #000000;padding:8px 6px;"></td>
                  <td style="padding:8px;vertical-align:top;font-size:11px;">
                    <div style="font-weight:700;">CHECKED &amp; APPROVED BY : -</div>
                    ${
                      (data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim()
                        ? `<div style="margin-top:4px;font-size:12px;font-weight:600;">${escapePdfHtml((data.checkedByNameAmharic || data.approvedByNameAmharic || '').trim())}</div>`
                        : ''
                    }
                    <div style="margin-top:${(data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim() ? '2px' : '4px'};min-height:16px;font-size:${(data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim() ? '11px' : '12px'};font-weight:500;">${escapePdfHtml(data.checkedBy || data.approvedBy || '')}</div>
                    ${
                      (data.checkedByTitleAmharic || data.approvedByTitleAmharic)?.trim()
                        ? `<div style="margin-top:2px;font-size:11px;color:#334155;">${escapePdfHtml((data.checkedByTitleAmharic || data.approvedByTitleAmharic || '').trim())}</div>`
                        : ''
                    }
                    <div style="margin-top:8px;font-weight:700;">SIGNATURE: <span style="font-weight:400;">${escapePdfHtml(data.checkedBySignature || data.approvedBySignature || '_______________________')}</span></div>
                  </td>
                </tr>`
          }
        </tbody>
      </table>
    </div>
  `;
  return html;
}

export async function downloadPreliminarySurveyPdf(
  data: PreliminarySurveySheetData
): Promise<void> {
  const html = buildPreliminarySurveyPdfHtml(data);
  const fileSlug = (data.claimFileNo || data.claimRef || 'Survey_Sheet').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug =
    (data.organizationShortName || data.organizationEnglishName || data.organizationAmharicName || 'MCS')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(html, `${orgSlug}_Survey_Sheet_${fileSlug}.pdf`);
}

export function PreliminarySurveyPrintModal({
  open,
  data,
  initialViewMode = 'form',
  attachedPdfDataUrl,
  attachedPdfName,
  onClose,
}: PreliminarySurveyPrintModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [viewMode, setViewMode] = useState<'form' | 'pdf'>(initialViewMode);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    if (open) {
      setViewMode(initialViewMode);
    }
  }, [open, initialViewMode]);

  useEffect(() => {
    if (!open || viewMode !== 'pdf') {
      setPdfPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return null;
      });
      setPreviewError('');
      return;
    }

    if (attachedPdfDataUrl) {
      setPdfPreviewUrl(attachedPdfDataUrl);
      setGeneratingPreview(false);
      setPreviewError('');
      return;
    }

    let cancelled = false;
    let createdBlobUrl: string | null = null;
    setGeneratingPreview(true);
    setPreviewError('');

    createMarkupPdfBlobUrl(buildPreliminarySurveyPdfHtml(data))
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
          setPreviewError('Could not render inline PDF preview. Use Download PDF instead.');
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
  }, [open, viewMode, data, attachedPdfDataUrl]);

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
      await downloadPreliminarySurveyPdf(data);
    } finally {
      setDownloading(false);
    }
  };

  const replaceList = data.partsToReplace.filter((item) => item.trim().length > 0);
  const repairList = data.partsToRepair.filter((item) => item.trim().length > 0);
  const rowCount = Math.max(20, replaceList.length, repairList.length);
  const rows = Array.from({ length: rowCount }, (_, i) => ({
    index: i + 1,
    replaceItem: replaceList[i] || '',
    repairItem: repairList[i] || '',
  }));

  const headerTitleDisplay =
    data.organizationShortName ||
    data.organizationEnglishName ||
    data.organizationAmharicName ||
    'MCS';

  return createPortal(
    <div
      className="mcms-survey-print-portal fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Printable Preliminary Survey Report Sheet"
      onClick={onClose}
    >
      <div
        className="mcms-survey-print-sheet w-full max-w-[820px] rounded-xl border border-slate-300 bg-white p-6 shadow-2xl sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (hidden when printing) */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Official {headerTitleDisplay} Preliminary Survey Sheet
            </p>
            <p className="text-[11px] text-slate-600">
              Switch between the structured Details Form and PDF Format preview, or print/download.
            </p>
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
              Print Form
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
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
            {attachedPdfDataUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-950">
                <span>
                  Viewing attached PDF:{' '}
                  <span className="font-mono font-semibold">
                    {attachedPdfName || 'Preliminary_Survey_Report.pdf'}
                  </span>
                </span>
                <a
                  href={attachedPdfDataUrl}
                  download={attachedPdfName || 'Preliminary_Survey_Report.pdf'}
                  className="font-semibold underline hover:no-underline"
                >
                  Download Attached PDF
                </a>
              </div>
            )}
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
                title="Preliminary Survey Report PDF Format"
                src={pdfPreviewUrl}
                className="h-[75vh] w-full rounded-lg border border-slate-300 bg-slate-100"
              />
            ) : null}
          </div>
        )}

        {/* Printable Sheet Matching Configurable Header & Official Amharic Template */}
        <article className={`bg-white text-black ${viewMode === 'pdf' ? 'hidden print:block' : ''}`}>
          <PreliminarySurveyHeaderBlock data={data} />

          <div className="mt-3 flex flex-wrap items-end justify-between gap-4 text-xs">
            <div className="flex items-end gap-1.5 min-w-[240px] flex-1">
              <span className="font-semibold whitespace-nowrap">
                ቅርንጫፍ (Branch Name)፡
              </span>
              <span className="flex-1 border-b border-black pb-0.5 font-semibold">
                {data.branchName || ''}
              </span>
            </div>
            <div className="flex items-end gap-1.5 min-w-[230px]">
              <span className="font-semibold whitespace-nowrap">ቀን፡</span>
              <span className="flex-1 border-b border-black pb-0.5 font-mono text-xs text-center">
                {data.inspectionDate || ''}
              </span>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-1 gap-x-8 gap-y-2 text-xs sm:grid-cols-2 print:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-end gap-2">
                <span className="font-medium whitespace-nowrap">
                  የሰሌዳ ቁጥር (ዋስትና ያለዉ)
                </span>
                <span className="flex-1 border-b border-black pb-0.5 px-1 font-mono font-semibold">
                  {data.insuredPlateNo}
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className="font-medium whitespace-nowrap">
                  የተሸከርካሪው ዓይነት
                </span>
                <span className="flex-1 border-b border-black pb-0.5 px-1 font-medium">
                  {data.vehicleType}
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className="font-medium whitespace-nowrap">
                  ሦስተኛ ወገን ሰሌዳ ቁጥር
                </span>
                <span className="flex-1 border-b border-black pb-0.5 px-1 font-mono">
                  {data.thirdPartyPlateNo}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-end gap-2">
                <span className="font-medium whitespace-nowrap min-w-[110px]">
                  የቻሲ ቁጥር :-
                </span>
                <span className="flex-1 border-b border-black pb-0.5 px-1 font-mono">
                  {data.chassisNo}
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className="font-medium whitespace-nowrap min-w-[110px]">
                  የካሳ ማህደር ቁ.፡-
                </span>
                <span className="flex-1 border-b border-black pb-0.5 px-1 font-mono font-semibold">
                  {data.claimFileNo}
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className="font-medium whitespace-nowrap min-w-[110px]">
                  የስሪት ዘመን :-
                </span>
                <span className="flex-1 border-b border-black pb-0.5 px-1 font-mono">
                  {data.yearOfManufacture}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <table className="w-full border-collapse border border-black text-xs">
              <thead>
                <tr className="border-b-2 border-black bg-white">
                  <th className="w-10 border-r border-black px-1.5 py-1.5 text-center font-bold">
                    ተ.ቁ
                  </th>
                  <th className="w-[44%] border-r-2 border-black px-2 py-1.5 text-center font-bold">
                    የሚለወጡ ዕቃዎች ዝርዝር
                  </th>
                  <th className="w-10 border-r border-black px-1.5 py-1.5 text-center font-bold">
                    ተ.ቁ
                  </th>
                  <th className="w-[44%] px-2 py-1.5 text-center font-bold">
                    የሚስተካከሉ ዕቃዎች ዝርዝር
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.index} className="h-6 border-b border-black">
                    <td className="border-r border-black px-1.5 py-0.5 text-center font-mono text-[11px]">
                      {row.replaceItem ? row.index : ''}
                    </td>
                    <td className="border-r-2 border-black px-2 py-0.5 text-[11px] leading-tight">
                      {row.replaceItem}
                    </td>
                    <td className="border-r border-black px-1.5 py-0.5 text-center font-mono text-[11px]">
                      {row.repairItem ? row.index : ''}
                    </td>
                    <td className="px-2 py-0.5 text-[11px] leading-tight">
                      {row.repairItem}
                    </td>
                  </tr>
                ))}

                {data.isNonDrivable ? (
                  <tr className="border-t-2 border-b border-black">
                    <td colSpan={4} className="p-0">
                      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2">
                        <div className="border-b border-black px-2 py-2 align-top sm:border-b-0 sm:border-r print:border-b-0 print:border-r">
                          <p className="text-[11px] font-bold">
                            PREPARED BY (SURVEYOR) :-
                          </p>
                          {data.surveyedByNameAmharic?.trim() && (
                            <p className="mt-1 text-xs font-semibold">
                              {data.surveyedByNameAmharic.trim()}
                            </p>
                          )}
                          <p className="mt-0.5 min-h-[16px] text-xs font-medium">
                            {data.surveyedBy}
                          </p>
                          {data.surveyedByTitleAmharic?.trim() && (
                            <p className="text-[11px] text-slate-700">
                              {data.surveyedByTitleAmharic.trim()}
                            </p>
                          )}
                          <p className="mt-2 text-[11px] font-bold">
                            SIGNATURE:{' '}
                            <span className="font-normal">
                              {data.surveyedBySignature || '_________________'}
                            </span>
                          </p>
                        </div>
                        <div className="px-2 py-2 align-top">
                          <p className="text-[11px] font-bold">
                            CHECKED &amp; APPROVED BY (SUPERVISOR) :-
                          </p>
                          {(data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim() && (
                            <p className="mt-1 text-xs font-semibold">
                              {(data.checkedByNameAmharic || data.approvedByNameAmharic || '').trim()}
                            </p>
                          )}
                          <p className="mt-0.5 min-h-[16px] text-xs font-medium">
                            {data.checkedBy || data.approvedBy || ''}
                          </p>
                          {(data.checkedByTitleAmharic || data.approvedByTitleAmharic)?.trim() && (
                            <p className="text-[11px] text-slate-700">
                              {(data.checkedByTitleAmharic || data.approvedByTitleAmharic || '').trim()}
                            </p>
                          )}
                          <p className="mt-2 text-[11px] font-bold">
                            SIGNATURE:{' '}
                            <span className="font-normal">
                              {data.checkedBySignature || data.approvedBySignature || '_________________'}
                            </span>
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr className="border-t-2 border-b border-black">
                    <td className="border-r border-black px-1.5 py-2" />
                    <td className="border-r-2 border-black px-2 py-2 align-top">
                      <p className="text-[11px] font-bold">SURVEYED BY:-</p>
                      {data.surveyedByNameAmharic?.trim() && (
                        <p className="mt-1 text-xs font-semibold">
                          {data.surveyedByNameAmharic.trim()}
                        </p>
                      )}
                      <p className="mt-0.5 min-h-[16px] text-xs font-medium">
                        {data.surveyedBy}
                      </p>
                      {data.surveyedByTitleAmharic?.trim() && (
                        <p className="text-[11px] text-slate-700">
                          {data.surveyedByTitleAmharic.trim()}
                        </p>
                      )}
                      <p className="mt-2 text-[11px] font-bold">
                        SIGNATURE:{' '}
                        <span className="font-normal">
                          {data.surveyedBySignature || '_______________________'}
                        </span>
                      </p>
                    </td>
                    <td className="border-r border-black px-1.5 py-2" />
                    <td className="px-2 py-2 align-top">
                      <p className="text-[11px] font-bold">CHECKED &amp; APPROVED BY : -</p>
                      {(data.checkedByNameAmharic || data.approvedByNameAmharic)?.trim() && (
                        <p className="mt-1 text-xs font-semibold">
                          {(data.checkedByNameAmharic || data.approvedByNameAmharic || '').trim()}
                        </p>
                      )}
                      <p className="mt-0.5 min-h-[16px] text-xs font-medium">
                        {data.checkedBy || data.approvedBy || ''}
                      </p>
                      {(data.checkedByTitleAmharic || data.approvedByTitleAmharic)?.trim() && (
                        <p className="text-[11px] text-slate-700">
                          {(data.checkedByTitleAmharic || data.approvedByTitleAmharic || '').trim()}
                        </p>
                      )}
                      <p className="mt-2 text-[11px] font-bold">
                        SIGNATURE:{' '}
                        <span className="font-normal">
                          {data.checkedBySignature || data.approvedBySignature || '_______________________'}
                        </span>
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </div>,
    document.body
  );
}
