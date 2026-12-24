import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import {
  connectPostgresRuntime,
  ensurePostgresSchema,
  getConfiguredPostgresEndpoint,
  getPostgresPool,
  isPostgresConfigured,
  loadStateFromPostgres,
  resetPostgresPool,
  sanitizePgErrorMessage,
  saveStateToPostgres,
  type PersistedMcmsState,
  type PostgresConnectionInput,
} from './db/postgres.ts';
import type {
  BranchInfo,
  ClaimNotificationFormData,
  NotificationDeliveryEvent,
} from '../src/types/claim.ts';
import type {
  AccountStatus,
  AttachedDrivingLicenseFile,
  AuditLogEntry,
  BidAnalysisEntryRecord,
  BidAnalysisHistoryEntry,
  BidAnalysisRecord,
  BranchDocumentTransferFile,
  BranchDocumentTransferRecord,
  ClaimBranchTransferEntry,
  DailyReportBranchRow,
  DailyReportClaimItem,
  DailyReportDayRow,
  DailyReportDrivableFilter,
  DailyReportMetricKey,
  DailyReportMetrics,
  DailyReportResponse,
  ExtendedClaimRecord,
  LoginHistoryEntry,
  PendingClaimBranchTransferRecord,
  PoliceReportAccountableParty,
  PoliceReportAttachmentFile,
  PoliceReportThirdPartyDamageDetails,
  PortalUserPublic,
  RecoveryCollectionFilterStatus,
  RecoveryCollectionItem,
  RecoveryCollectionPaymentEntry,
  RecoveryCollectionResponse,
  RecoveryCollectionSummary,
  RecoveryCollectorOption,
  RecoveryTransferHistoryEntry,
  ReportPeriodType,
  RolePermissionEntry,
  SiteBrandingSettings,
  StaffDirectoryOption,
  StaffRole,
  SurveyorOption,
  ThirdPartyInjuryItem,
  ThirdPartyPropertyDamageItem,
  ThirdPartyVehicleDamageItem,
  UserGroup,
  VehicleTypeServiced,
} from '../src/types/portal.ts';
import {
  extractNotificationDate,
  getStaffBranchScopeIds,
  isHeadOfficeBranch as isHeadOfficeBranchHelper,
  isRecoveryCenterBranch as isRecoveryCenterBranchHelper,
  isTechnicCenterBranch as isTechnicCenterBranchHelper,
} from '../src/utils/branchHelpers.ts';
import {
  areDigitalBidsUnlockedForViewing,
  canStaffUserAccessClaimLifecycle as canStaffUserAccessClaimLifecycleHelper,
  canViewClaimNotificationLog,
  getStaffClaimVisibilityMode as getStaffClaimVisibilityModeHelper,
  hasEffectiveRole,
  isAssessmentRequestInitiated as isAssessmentRequestInitiatedHelper,
  isAuditorRole,
  isBidEndDateReached,
  isCrossBranchCenterStaff as isCrossBranchCenterStaffHelper,
  isExecutiveDirectorRole,
  isInvitedBiddersListHiddenBeforeOpening,
  isRecoveryDirectorRole,
  isTechnicalTeamRestrictedUser,
  normalizeTowingDestination,
  resolveMatchedRoleLabel,
  type StaffClaimVisibilityMode,
} from '../src/utils/roleHelpers.ts';
import { validateNotificationAndAccidentDates } from '../src/utils/claimDateValidation.ts';
import { reconcileClaimStatusTimestamp } from '../src/utils/claimStatusDuration.ts';
import { normalizeCalendarDateFormat } from '../src/utils/ethiopianCalendar.ts';
import { normalizeInsuredNamesInput } from '../src/utils/insuredNameHelpers.ts';
import { evaluateClaimFileTransferStages } from '../src/utils/claimFileTransferStatus.ts';

const DEFAULT_POLICE_DEPARTMENTS: string[] = [
  'ቦሌ ክ/ከተማ ፖሊስ መምሪያ',
  'ቂርቆስ ክ/ከተማ ፖሊስ መምሪያ',
  'አራዳ ክ/ከተማ ፖሊስ መምሪያ',
  'የካ ክ/ከተማ ፖሊስ መምሪያ',
  'ልደታ ክ/ከተማ ፖሊስ መምሪያ',
  'ኮልፌ ቀራኒዮ ክ/ከተማ ፖሊስ መምሪያ',
  'ንፋስ ስልክ ላፍቶ ክ/ከተማ ፖሊስ መምሪያ',
  'አዲስ ከተማ ክ/ከተማ ፖሊስ መምሪያ',
  'አቃቂ ቃሊቲ ክ/ከተማ ፖሊስ መምሪያ',
  'ጉለሌ ክ/ከተማ ፖሊስ መምሪያ',
  'ለሚ ኩራ ክ/ከተማ ፖሊስ መምሪያ',
];

function sanitizePoliceDepartments(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const cleaned = Array.from(
    new Set(
      raw
        .map((item) => (typeof item === 'string' ? item.trim().slice(0, 140) : ''))
        .filter(Boolean)
    )
  ).slice(0, 40);
  return cleaned;
}

export function filterClientNotifications(
  notifications?: NotificationDeliveryEvent[]
): NotificationDeliveryEvent[] {
  if (!Array.isArray(notifications)) return [];
  return notifications.filter(
    (n) =>
      n.recipientRole === 'Client' ||
      n.recipientRole === 'All' ||
      (Array.isArray(n.recipientRoles) &&
        (n.recipientRoles.includes('Client') || n.recipientRoles.includes('All')))
  );
}

export function sanitizePoliceReportThirdPartyDamageDetails(
  raw: unknown,
  accountableParty?: PoliceReportAccountableParty
): { ok: true; value?: PoliceReportThirdPartyDamageDetails } | { ok: false; error: string } {
  if (accountableParty !== 'Insured') {
    return { ok: true, value: undefined };
  }
  if (!raw || typeof raw !== 'object') {
    return { ok: true, value: undefined };
  }
  const rec = raw as {
    hasThirdPartyDamage?: unknown;
    properties?: unknown;
    vehicles?: unknown;
    injuries?: unknown;
  };
  const hasThirdPartyDamage = Boolean(rec.hasThirdPartyDamage);
  if (!hasThirdPartyDamage) {
    return {
      ok: true,
      value: {
        hasThirdPartyDamage: false,
        properties: [],
        vehicles: [],
        injuries: [],
      },
    };
  }

  const properties: ThirdPartyPropertyDamageItem[] = [];
  if (Array.isArray(rec.properties)) {
    for (let i = 0; i < rec.properties.length && properties.length < 30; i += 1) {
      const item = rec.properties[i] as Record<string, unknown> | undefined;
      if (!item || typeof item !== 'object') continue;
      const propertyName = String(item.propertyName ?? '').trim().slice(0, 160);
      const ownerName = String(item.ownerName ?? '').trim().slice(0, 140);
      const details = String(item.details ?? '').trim().slice(0, 300);
      if (!propertyName && !ownerName && !details) continue;
      if (!propertyName) {
        return {
          ok: false,
          error: `Third-party property row #${i + 1} requires the property name / description.`,
        };
      }
      properties.push({
        id: String(item.id || `tp-prop-${Date.now()}-${i}`).trim().slice(0, 80),
        propertyName,
        ...(ownerName ? { ownerName } : {}),
        ...(details ? { details } : {}),
      });
    }
  }

  const vehicles: ThirdPartyVehicleDamageItem[] = [];
  if (Array.isArray(rec.vehicles)) {
    for (let i = 0; i < rec.vehicles.length && vehicles.length < 30; i += 1) {
      const item = rec.vehicles[i] as Record<string, unknown> | undefined;
      if (!item || typeof item !== 'object') continue;
      const plateNumber = String(item.plateNumber ?? '').trim().slice(0, 40);
      const vehicleType = String(item.vehicleType ?? '').trim().slice(0, 80);
      const ownerName = String(item.ownerName ?? '').trim().slice(0, 140);
      const damageNote = String(item.damageNote ?? '').trim().slice(0, 300);
      if (!plateNumber && !vehicleType && !ownerName && !damageNote) continue;
      if (!plateNumber) {
        return {
          ok: false,
          error: `Third-party vehicle row #${i + 1} requires a plate number.`,
        };
      }
      vehicles.push({
        id: String(item.id || `tp-veh-${Date.now()}-${i}`).trim().slice(0, 80),
        plateNumber,
        ...(vehicleType ? { vehicleType } : {}),
        ...(ownerName ? { ownerName } : {}),
        ...(damageNote ? { damageNote } : {}),
      });
    }
  }

  const injuries: ThirdPartyInjuryItem[] = [];
  if (Array.isArray(rec.injuries)) {
    for (let i = 0; i < rec.injuries.length && injuries.length < 30; i += 1) {
      const item = rec.injuries[i] as Record<string, unknown> | undefined;
      if (!item || typeof item !== 'object') continue;
      const personName = String(item.personName ?? '').trim().slice(0, 140);
      const injuryType = item.injuryType === 'Death' ? 'Death' : 'Body Injury';
      const notes = String(item.notes ?? '').trim().slice(0, 300);
      if (!personName && !notes) continue;
      if (!personName) {
        return {
          ok: false,
          error: `Third-party death/body injury row #${i + 1} requires the person's name.`,
        };
      }
      injuries.push({
        id: String(item.id || `tp-inj-${Date.now()}-${i}`).trim().slice(0, 80),
        personName,
        injuryType,
        ...(notes ? { notes } : {}),
      });
    }
  }

  if (properties.length === 0 && vehicles.length === 0 && injuries.length === 0) {
    return {
      ok: false,
      error:
        'Third-party damage is marked as available — add at least one Property, Vehicle plate number, or Death / Body Injury person.',
    };
  }

  return {
    ok: true,
    value: {
      hasThirdPartyDamage: true,
      properties,
      vehicles,
      injuries,
    },
  };
}

function sanitizePoliceAttachmentFile(
  raw: unknown
): PoliceReportAttachmentFile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as {
    name?: unknown;
    size?: unknown;
    dataUrl?: unknown;
  };
  const name = String(rec.name || '').trim().slice(0, 180);
  const size = Number(rec.size || 0);
  const dataUrl = String(rec.dataUrl || '').trim();
  if (!name && !dataUrl) return undefined;

  const allowedPrefixes = [
    'data:application/pdf;base64,',
    'data:image/png;base64,',
    'data:image/jpeg;base64,',
    'data:image/webp;base64,',
  ];
  const matchedPrefix = allowedPrefixes.find((p) => dataUrl.startsWith(p));
  if (!name || !matchedPrefix) {
    throw new Error(
      'Police report attachment must be a valid PDF, PNG, JPG, or WebP file.'
    );
  }
  if (!Number.isFinite(size) || size <= 0 || size > 5 * 1024 * 1024) {
    throw new Error('Police report attachment must be 5 MB or smaller.');
  }
  const base64Body = dataUrl.slice(matchedPrefix.length);
  if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
    throw new Error('Police report attachment contains invalid file encoding.');
  }
  const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
  return {
    name,
    size,
    mimeType,
    dataUrl,
  };
}

function normalizeInvestigationBackItems(
  raw: unknown,
  fallback: string[]
): string[] {
  if (raw === undefined || raw === null) {
    return [...fallback];
  }
  const source = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/\r?\n/)
      : null;
  if (!source) return [...fallback];
  return source
    .map((entry) => String(entry || '').trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, 25);
}

export const DEFAULT_BRANDING_SETTINGS: SiteBrandingSettings = {
  organizationName: 'MCS',
  organizationNameAmharic: '',
  organizationShortName: 'MCS',
  idPrefix: 'EIC-',
  logoDataUrl: '',
  logoAlt: 'MCS logo',
  policeReportLogoDataUrl: '',
  policeReportLogoLayout: 'standard',
  policeReportHeaderAmharic: '',
  policeReportDistrictAmharic: '',
  policeReportTitleAmharic: 'የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ',
  policeReportSubjectAmharic: 'የትራፊክ ፖሊስ ሪፖርት ስለመጠየቅ',
  policeReportBodyParagraph1:
    'በድርጅታችን የመድን ዋስትና ያለው የሠሌዳ ቁጥሩ {{plateNumber}} የሆነ ተሽከርካሪ {{accidentDate}} የግጭት አደጋ እንዳጋጠመው በደንበኛችን ተገልፆልናል፡፡',
  policeReportBodyParagraph2:
    'ስለዚህም የደረሰውን አደጋ ከመድን ውላችን ጋር አገናዝበን አስፈላጊውን ሁሉ በወቅቱ ለመፈጸም ይረዳን ዘንድ ከዚህ ደብዳቤ ጋር አባሪ በሆነው ቅጽ ለተጠቀሱት ጥያቄዎች ምላሽ እንዲሰጠን እየጠየቅን ለሚደረግልን የሥራ ትብብር ሁሉ በቅድሚያ እናመሰግናለን፡፡',
  policeReportClosingText: 'ከሠላምታ ጋር',
  policeReportDefaultDepartment: 'ቦሌ ክ/ከተማ ፖሊስ መምሪያ',
  policeReportDefaultCity: 'አዲስ አበባ',
  policeReportDepartments: [...DEFAULT_POLICE_DEPARTMENTS],
  policeReportAttachmentNote: 'አባሪ፡ 2 ገጽ ጉዳዩን በያዘ ትራፊክ የሚሞላ ቅጽ',
  policeReportFormTitleAmharic: 'የትራፊክ አደጋ ምርመራ ሪፖርት',
  includePoliceInvestigationForm: true,
  policeReportAttachmentSource: 'builtin_form',
  policeReportRequestDateFormat: 'both',
  policeReportAccidentDateFormat: 'both',
  requirePoliceReportBeforeAssessment: true,
  workOrderLogoDataUrl: '',
  workOrderLogoLayout: 'standard',
  workOrderHeaderAmharic: '',
  workOrderHeaderTitle: '',
  workOrderHeaderSubtitle: '',
  workOrderHeaderBorderColor: '#065f46',
  workOrderHeaderBorderStyle: 'double',
  workOrderTitleAmharic: 'የተሽከርካሪ ጥገና የስራ ትእዛዝ (ዲለር ላልሆነ ጋራዥ)',
  workOrderTitleEnglish: 'Vehicle Repair Work Order (Non-Dealer Garage)',
  workOrderDealerTitleAmharic: 'የተሽከርካሪ ጥገና የስራ ትእዛዝ (ለተፈቀደ ዲለር)',
  workOrderDealerTitleEnglish: 'Vehicle Repair Work Order (Authorized Dealer)',
  workOrderSubjectAmharic: 'የተሽከርካሪ ጥገና የስራ ትእዛዝ ስለመስጠት',
  workOrderSubjectEnglish: 'Vehicle Repair Work Order Authorization',
  workOrderBodyAmharic:
    'በቀን {{ecDate}} በተሰጠው የስራ ትእዛዝ መሠረት፣ በድርጅታችን የመድን ዋስትና የተሸፈነው የሰሌዳ ቁጥሩ {{plateNumber}} የሆነ ተሽከርካሪ ({{vehicleMake}}) ላይ የደረሰውን ጉዳት በጸደቀው የጥገና ዝርዝር መሠረት በጋራዥዎ ({{garageName}}) በ {{amountETB}} ብር በ {{days}} ቀናት ውስጥ ጥገናው እንዲከናወን ይህ የስራ ትእዛዝ ተሰጥቷል።',
  workOrderBodyEnglish:
    'Dated {{gcDate}}, this Work Order authorizes {{garageName}} to carry out repairs on insured vehicle plate {{plateNumber}} ({{vehicleMake}}) in accordance with the approved repair scope for an authorized amount of {{amountETB}} ETB within {{days}} day(s).',
  workOrderTermsNote:
    'ማሳሰቢያ፡- የተለወጡ አሮጌ ዕቃዎች ለድርጅታችን ተመላሽ መሆን አለባቸው፤ ክፍያ የሚፈጸመው የመጨረሻ የቴክኒክ ምርመራ ሲጸድቅ እና ሕጋዊ ደረሰኝ ሲቀርብ ነው። / Salvage parts must be returned upon inspection; payment is processed after final repair inspection and original invoice submission.',
  workOrderShowSeal: true,
  workOrderShowPartsTable: true,
  policeReportHeaderTitle: '',
  policeReportHeaderSubtitle: '',
  preliminarySurveyLogoDataUrl: '',
  preliminarySurveyLogoLayout: 'standard',
  preliminarySurveyHeaderAmharic: '',
  preliminarySurveyHeaderTitle: '',
  preliminarySurveyHeaderSubtitle: '',
  preliminarySurveyReportTitleAmharic: 'የመጀመሪያ ደረጃ የተሽከርካሪ ጉዳት መገምገሚያ ቅጽ',
  preliminarySurveyReportTitleEnglish: 'PRELIMINARY MOTOR SURVEY REPORT',
  preliminarySurveyShowDistrict: true,
  preliminarySurveyShowSeal: true,
  preliminarySurveyHeaderBorderColor: '#0f172a',
  preliminarySurveyHeaderBorderStyle: 'double',
  releaseRequestLogoDataUrl: '',
  releaseRequestRightLogoDataUrl: '',
  releaseRequestLogoLayout: 'standard',
  releaseRequestHeaderAmharic: '',
  releaseRequestDistrictAmharic: '',
  releaseRequestTitleLine1Amharic: 'የተጠገኑ ተሽከርካሪዎች ለባለንብረቱ',
  releaseRequestTitleLine2Amharic: 'ማስረከቢያ ቅጽ',
  releaseRequestBodyParagraph1:
    'የሠሌዳ ቁጥር {{plateNumber}} ንብረትነቱ የ {{insuredName}} የሆነ ተሽከርካሪ በ{{districtName}} በካሣ ማ/ቁጥር {{claimNumber}} በተጻፈ የሥራ ትዕዛዝ ተሽከርካሪውን መረከብዎ ይታወሳል፡፡',
  releaseRequestBodyParagraph2:
    'በዚህ መሠረት የጥገና ሥራ የተጠናቀቀ ስለሆነ ደንበኛውን የመልካም ሥራ መተማመኛ አስፈርመው ተሽከርካሪውን ለባለንብረቱ እንዲያስረክቡ እንጠይቃለን፡፡',
  releaseRequestClosingText: 'ከሠላምታ ጋር',
  releaseRequestDefaultCity: 'አዲስ አበባ',
  releaseRequestDateFormat: 'ec',
  releaseRequestShowLogos: true,
  releaseRequestShowSignatureLine: false,
  releaseRequestApprovalLabel: 'የክሌምስ ማናጀር ማረጋገጫ (Claim Manager Approval)',
  recoveryReleaseLogoDataUrl: '',
  recoveryReleaseRightLogoDataUrl: '',
  recoveryReleaseLogoLayout: 'standard',
  recoveryReleaseHeaderAmharic: 'የኢትዮጵያ መድን ድርጅት',
  recoveryReleaseDistrictAmharic: '',
  recoveryReleaseTitleAmharic: 'ከሪከቨሪ ማዕከል ተሽከርካሪ መልቀቂያ ቅጽ',
  recoveryReleaseTitleEnglish: 'RECOVERY CENTER VEHICLE RELEASE REQUEST',
  recoveryReleaseBodyParagraph1:
    'የሠሌዳ ቁጥር {{plateNumber}} ንብረትነቱ የ {{insuredName}} የሆነ ተሽከርካሪ በ{{districtName}} በካሣ ማ/ቁጥር {{claimNumber}} በሪከቨሪ ማዕከል ({{recoveryLocation}}) ውስጥ ተቀምጦ የነበረ መሆኑ ይታወሳል።',
  recoveryReleaseBodyParagraph2:
    'በዚህ መሠረት የጨረታ ግምገማ ተጠናቆ ተሽከርካሪው የሚጠገን (Repairable) ስለሆነ ለአሸናፊው ጋራዥ ({{garageName}}) የጥገና ሥራውን እንዲጀምር ተሽከርካሪውን እንዲለቀቅ እናሳስባለን።',
  recoveryReleaseClosingText: 'ከሠላምታ ጋር',
  recoveryReleaseDefaultCity: 'አዲስ አበባ',
  recoveryReleaseDefaultLocation: 'Central Recovery Yard',
  recoveryReleaseDateFormat: 'ec',
  recoveryReleaseShowLogos: true,
  recoveryReleaseShowSignatureLine: true,
  satisfactionFormLogoDataUrl: '',
  satisfactionFormRightLogoDataUrl: '',
  satisfactionFormLogoLayout: 'standard',
  satisfactionFormHeaderAmharic: 'የኢትዮጵያ መድን ድርጅት',
  satisfactionFormDistrictAmharic: '',
  satisfactionFormTitleAmharic: 'የመልካም ሥራ አፈፃፀም መተማመኛ',
  satisfactionFormTitleEnglish: 'Ethiopian Insurance Corporation',
  satisfactionFormSubtitleLine1Amharic: 'የመልካም ሥራ አፈፃፀም',
  satisfactionFormSubtitleLine2Amharic: 'መተማመኛ',
  satisfactionFormUnchangedPartsHeading: 'በአደጋው ተጎድተው ያልተቀየሩ ዕቃዎች',
  satisfactionFormEnglishDeclarationText:
    'I, the undersigned, hereby certify having received the car plate No. {{plateNumber}} fully repaired to my entire satisfaction and hereby discharge the Ethiopian Insurance Corporation of all claim in respect of the accident which occurred on {{accidentDate}}.',
  satisfactionFormShowEnglishSection: true,
  satisfactionFormIntroText:
    'ከዚህ በታች የተጠቀሰው የሰሌዳ ቁጥር {{plateNumber}} ንብረትነቱ {{insuredName}} የሆነ መኪና በ{{garageName}} ጋራዥ ተጠግኖ የተረከብኩት ስለሆነ የኢትዮጵያ መድን ድርጅትን በዚህ አደጋ ምክንያት ማንኛውንም ካሣ የማልጠይቅና ድርጅቱን ከኃላፊነት ነጻ ማድረጌን በፊርማዬ አረጋግጣለሁ ።',
  satisfactionFormDeclarationText:
    'ከዚህ በላይ የተጠቀሰው ተሽከርካሪዬ በተገቢው ሁኔታ መጠገኑን አረጋግጬ በጥገናው ሥራ መርካቴን በፊርማዬ አረጋግጣለሁ።',
  satisfactionFormSignatureLabel: 'የተረካቢው ስምና ፊርማ',
  satisfactionFormDefaultCity: 'አዲስ አበባ',
  satisfactionFormDateFormat: 'ec',
  satisfactionFormShowLogos: true,
  satisfactionFormShowSignatureLine: true,
  postRepairAssessmentLogoDataUrl: '',
  postRepairAssessmentRightLogoDataUrl: '',
  postRepairAssessmentLogoLayout: 'standard',
  postRepairAssessmentHeaderAmharic: 'የኢትዮጵያ መድን ድርጅት',
  postRepairAssessmentDistrictAmharic: '',
  postRepairAssessmentTitleAmharic: 'ከጥገና በኋላ የተሽከርካሪ ምርመራ ቅጽ',
  postRepairAssessmentTitleEnglish: 'POST-REPAIR TECHNICAL ASSESSMENT FORM',
  postRepairAssessmentRequestTitle: 'DAMAGE VEHICLE INSURANCE REQUEST FORM',
  postRepairAssessmentToLabel: 'PRINCIPAL/SENIOR SURVEYOR',
  postRepairAssessmentFromLabel: 'CLAIM ADMINISTRATION DEPARTMENT',
  postRepairAssessmentKindLabel: 'Post-Repair Technical Assessment',
  postRepairAssessmentSurveyReportHeading: 'SURVEY REPORT FOR THE ABOVE DETAILED ACCIDENT',
  postRepairAssessmentIntroNote:
    'ይህ ቅጽ ጋራዡ ጥገና መጠናቀቁን ካሳወቀ በኋላ በቴክኒካል ሰርቬየር የሚሞላ የጥገና ጥራት ማረጋገጫ ቅጽ ነው።',
  postRepairAssessmentChecklistItems: [
    'የተለወጡ አዳዲስ መለዋወጫዎች ከጸደቀው ዝርዝር ጋር መገጣጠማቸው ተረጋግጧል (Replaced parts verified)',
    'የወጡ አሮጌ ዕቃዎች ለድርጅቱ ተመላሽ መደረጋቸው ተረጋግጧል (Salvage / old parts returned)',
    'የአካል ቅጥቅጥ እና የቀለም ሥራ ጥራት ተፈትሿል (Bodywork & paint finish quality)',
    'የመብራት፣ ኤሌክትሪክ እና የደህንነት መሳሪያዎች በትክክል ይሰራሉ (Electrical & safety systems check)',
    'የሙከራ ጉዞና ሜካኒካል ፍተሻ ተጠናቋል (Road test & mechanical check)',
  ],
  postRepairAssessmentTermsNote:
    'ማሳሰቢያ፡- ሁሉም የተስተካከሉ ክፍሎች በሰርቬየር ከተረጋገጡ በኋላ ደንበኛው የእርካታ ቅጽ እንዲሞላ እና የመልቀቂያ ጥያቄ እንዲዘጋጅ ይተላለፋል።',
  postRepairAssessmentDateFormat: 'ec',
  postRepairAssessmentShowLogos: true,
  postRepairAssessmentShowSignatureLine: true,
  towingRequestLogoDataUrl: '',
  towingRequestRightLogoDataUrl: '',
  towingRequestLogoLayout: 'standard',
  towingRequestHeaderAmharic: 'የኢትዮጵያ መድን ድርጅት',
  towingRequestDistrictAmharic: '',
  towingRequestTitleLine1Amharic: 'የመጎተቻና ማንሻ አገልግሎት መጠየቂያ ቅጽ',
  towingRequestTitleLine2Amharic: '',
  towingRequestFaxLabel: 'ሪከቨሪ ዋና ክፍል ፋክስ ቁጥር',
  towingRequestFaxNumber: '0114- 39 25 43',
  towingRequestRequesterSectionTitle: 'በጠያቂው የሚሞላ',
  towingRequestRecoverySectionTitle: 'በሪከቨሪ ዋና ክፍል የሚሞላ',
  towingRequestRequesterRoleCaption: '/ሊድ ክሌምስ ቲም/',
  towingRequestRecoverySupervisorLabel: 'የመጐተቻና ሪከቨሪ ሱፐርቫይዘር ስምና ፊርማ',
  towingRequestShowRecoverySection: true,
  towingRequestBodyParagraph1: '',
  towingRequestBodyParagraph2: '',
  towingRequestClosingText: 'ከሠላምታ ጋር',
  towingRequestDefaultCity: 'አዲስ አበባ',
  towingRequestDateFormat: 'ec',
  towingRequestShowLogos: true,
  towingRequestShowSignatureLine: true,
  towingRequestShowDetailsTable: true,
  handoverFormLogoDataUrl: '',
  handoverFormRightLogoDataUrl: '',
  handoverFormLogoLayout: 'standard',
  handoverFormHeaderAmharic: 'የኢትዮጵያ መድን ድርጅት',
  handoverFormDistrictAmharic: '',
  handoverFormTitleAmharic: 'የተሽከርካሪ መረከቢያና ቁጥጥር ቅጽ',
  handoverFormTitleEnglish: 'VEHICLE HANDOVER & CUSTODY RECEIPT FORM',
  handoverFormSection1Title: 'ክፍል 1 · የተሽከርካሪ እና የሰነድ መረጃ',
  handoverFormSection2Title: 'ክፍል 2 · የርክክብ ዝርዝር ሁኔታ እና ቁሳቁስ',
  handoverFormDefaultYardLocation: 'Central Recovery Yard',
  handoverFormReceivedByLabel: 'የተረካቢው ስምና ፊርማ (Handover Officer)',
  handoverFormDeliveredByLabel: 'ያስረከበው ስምና ፊርማ (Driver / Towing)',
  handoverFormTermsNote:
    'ማሳሰቢያ፡- ተሽከርካሪው ከነሙሉ ቁልፎቹና ከላይ በተዘረዘሩት ንብረቶች ሁኔታ ተፈትሾ በሪከቨሪ/ማቆያ ግቢ ውስጥ መረከቡን ያረጋግጣል። / This receipt confirms physical custody verification of the vehicle, keys, and listed items at the recovery yard.',
  handoverFormDateFormat: 'ec',
  handoverFormShowLogos: true,
  handoverFormShowChecklist: true,
  investigationReportLogoDataUrl: '',
  investigationReportRightLogoDataUrl: '',
  investigationReportLogoLayout: 'standard',
  investigationReportHeaderAmharic: 'የኢትዮጵያ መድን ድርጅት',
  investigationReportDistrictAmharic: '',
  investigationReportTitleAmharic: 'የአደጋ ምርመራ ሪፖርት',
  investigationReportTitleEnglish: 'ACCIDENT & CLAIM INVESTIGATION REPORT',
  investigationReportFrontSectionTitle:
    'ክፍል 1 · የአደጋና የተሽከርካሪ ምርመራ መግለጫ (Front Report)',
  investigationReportBackSectionTitle:
    'ክፍል 2 · የሪፖርቱ ጀርባ — ዝርዝር ማረጋገጫና አባሪዎች (Customizable Back Page)',
  investigationReportBackIntroNote:
    'ከዚህ በታች የተዘረዘሩት የምርመራ ነጥቦች በድርጅቱ/በቅርንጫፉ ፍላጎት መሠረት በቅንብር ወይም በሪፖርት ጊዜ ሊስተካከሉ ይችላሉ።',
  investigationReportBackCustomItems: [
    'የአሽከርካሪው መንጃ ፈቃድ ትክክለኛነትና ቀን ተረጋግጧል (Driver license validity verified)',
    'የአደጋው ቦታና የተሽከርካሪው ጉዳት ከሪፖርቱ ጋር ይጣጣማል (Scene & damage consistency)',
    'የምስክሮችና የፖሊስ መረጃ ተገናዝቧል (Witness & police statements cross-checked)',
    'የሦስተኛ ወገን ተጠያቂነት/ክፍያ መነሻ አለ? (Third-party recovery potential)',
    'ማጭበርበር ወይም አጠራጣሪ ሁኔታ ታይቷል? (Fraud / red-flag indicators)',
    'ተጨማሪ ማስረጃ ወይም ሰነድ ያስፈልጋል? (Additional documents required)',
  ],
  investigationReportRecommendationLabel:
    'የመርማሪው ማጠቃለያ እና የውሳኔ ሐሳብ (Findings Recommendation)',
  investigationReportInvestigatorLabel: 'የመርማሪው ስምና ፊርማ (Investigator)',
  investigationReportReviewerLabel:
    'የክሌምስ / ዲስትሪክት ኃላፊ ማረጋገጫ (Reviewer / Manager)',
  investigationReportTermsNote:
    'ማሳሰቢያ፡- ይህ የምርመራ ሪፖርት እና ተያያዥ ፎቶ/ሰነድ አባሪዎች ለካሣ ግምገማና ውሳኔ አሰጣጥ በሚስጥር የሚያዙ ናቸው። / This investigation report and any optional photo or report attachments are confidential and prepared for claim evaluation.',
  investigationReportDateFormat: 'ec',
  investigationReportShowLogos: true,
  investigationReportIncludeBackPage: true,
  investigationReportShowPhotoGallery: true,
  policyVerificationLogoDataUrl: '',
  policyVerificationRightLogoDataUrl: '',
  policyVerificationLogoLayout: 'standard',
  policyVerificationHeaderAmharic: 'የኢትዮጵያ መድን ድርጅት',
  policyVerificationDistrictAmharic: '',
  policyVerificationTitleAmharic: 'የመድን ውልና የካሣ ማረጋገጫ ቅጽ',
  policyVerificationTitleEnglish: 'POLICY & CLAIM VERIFICATION FORM',
  policyVerificationSectionATitle:
    'A. Policy & Vehicle Particulars · የመድን ውልና የተሽከርካሪ መረጃ',
  policyVerificationSectionBTitle:
    'B. Third Party Limits · የሦስተኛ ወገን ኃላፊነት ገደብ',
  policyVerificationSectionCTitle:
    'C–E. Excess, Previous Claim & Remarks · ተቀናሽ፣ ቀዳሚ ካሣና ማስታወሻ',
  policyVerificationPreparedByLabel: 'Verified / Prepared By (Underwriter)',
  policyVerificationApprovedByLabel: 'Approved By (Underwriting Manager)',
  policyVerificationTermsNote:
    'ማሳሰቢያ፡- ይህ የመድን ውልና የካሣ ማረጋገጫ ቅጽ በአንደርራይቲንግ ክፍል ተረጋግጦ ከጸደቀ በኋላ ለቀጣይ የካሣ ግምገማ ሂደት የሚያገለግል ኦፊሴላዊ ሰነድ ነው። / This verified policy & claim particulars sheet confirms underwriting coverage approval for claim processing.',
  policyVerificationDateFormat: 'both',
  policyVerificationShowLogos: true,
  policyVerificationShowThirdPartyLimits: true,
  policyVerificationShowSignatureLine: true,
  footerHeadline: 'MCS',
  footerContactLine:
    'Head Office Addis Ababa · Tel: +251 11 551 2400 · Fax: +251 11 551 7499 · eic.mdxvs@ethionet.et',
  footerCopyright:
    '© 2026 MCS. Motor Claim Management System.',
  sidebarBgColor: '#ffffff',
  sidebarTextColor: '#334155',
  buttonBgColor: '#065f46',
  buttonTextColor: '#ffffff',
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ID_PREFIX_BODY_RE = /^[A-Z0-9]{2,10}$/;

function normalizeIdPrefix(raw: unknown, fallback = 'EIC-'): string {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== 'string') {
    throw new Error('ID prefix must be a text value (e.g. EIC-).');
  }
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return fallback;
  const cleaned = trimmed.replace(/-+$/, '');
  if (!ID_PREFIX_BODY_RE.test(cleaned)) {
    throw new Error(
      'ID prefix must be 2 to 10 letters or numbers with an optional trailing hyphen (e.g. EIC-).'
    );
  }
  return `${cleaned}-`;
}

function sanitizeHexColor(raw: unknown, label: string, fallback: string): string {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== 'string') {
    throw new Error(`${label} must be a 6-digit hex color code (e.g. #ffffff).`);
  }
  const val = raw.trim();
  if (!val) return fallback;
  if (!HEX_COLOR_RE.test(val)) {
    throw new Error(`${label} must be a 6-digit hex color code (e.g. #ffffff).`);
  }
  return val.toLowerCase();
}

function sanitizeLogoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const val = raw.trim();
  if (!val) return '';
  if (val.length > 2_000_000) {
    throw new Error('Logo image exceeds maximum allowed size (1.5 MB).');
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return val;
  }
  if (val.startsWith('/src/assets/')) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return val;
    }
  } catch {
    // fall through
  }
  throw new Error(
    'Logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
  );
}

const VALID_VEHICLE_TYPES: VehicleTypeServiced[] = [
  'Heavy Vehicles',
  'Light Vehicles',
  'Both Heavy and Light Vehicles',
];

function isValidVehicleType(val: unknown): val is VehicleTypeServiced {
  return typeof val === 'string' && VALID_VEHICLE_TYPES.includes(val as VehicleTypeServiced);
}

export interface StoredUser extends PortalUserPublic {
  passwordHash: string;
}

interface LockoutState {
  failures: number;
  lockedUntilMs: number;
}

const SESSION_SECRET =
  process.env.MCMS_SESSION_SECRET && process.env.MCMS_SESSION_SECRET.trim().length >= 16
    ? process.env.MCMS_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'mcms-state.json');

function nowEat(): string {
  return `${new Date().toISOString().slice(0, 16).replace('T', ' ')} EAT`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function signToken(userId: string): { token: string; expiresAt: string } {
  const expMs = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: expMs }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifyToken(token: string): { uid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

export function generateClientAccessKey(prefix = 'EIC-'): string {
  const safePrefix = normalizeIdPrefix(prefix, 'EIC-');
  const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
  const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${safePrefix}KEY-${partA}-${partB}`;
}

export function signClientToken(referenceNumber: string): { token: string; expiresAt: string } {
  const expMs = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ scope: 'client', ref: referenceNumber, exp: expMs }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifyClientToken(token: string): { ref: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      scope?: string;
      ref?: string;
      exp?: number;
    };
    if (parsed.scope !== 'client' || !parsed.ref || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return { ref: parsed.ref };
  } catch {
    return null;
  }
}

export const INITIAL_ROLE_MATRIX: RolePermissionEntry[] = [
  { role: 'Super Admin', userGroup: 'System Administration', view: true, createEdit: true, assign: true, approve: false, acceptSealedBids: false },
  { role: 'System Admin', userGroup: 'System Administration', view: true, createEdit: true, assign: true, approve: false, acceptSealedBids: false },
  { role: 'Director', userGroup: 'Operational', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Vice Director', userGroup: 'Operational', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Recovery Director', userGroup: 'Operational', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Auditor', userGroup: 'Operational', view: true, createEdit: false, assign: false, approve: false, acceptSealedBids: false },
  { role: 'Underwriting Manager', userGroup: 'Operational', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Underwriter', userGroup: 'Operational', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: false },
  { role: 'Claim Manager', userGroup: 'Operational', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Claim Adjuster', userGroup: 'Operational', view: true, createEdit: true, assign: true, approve: false, acceptSealedBids: false },
  { role: 'Branch Supervisor', userGroup: 'Operational', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Investigator', userGroup: 'Operational', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: false },
  { role: 'Recovery Collector', userGroup: 'Operational', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: false },
  { role: 'Secretary', userGroup: 'Operational', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: true },
  { role: 'Surveyor Head', userGroup: 'Technical', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Surveyor Supervisor', userGroup: 'Technical', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Surveyor', userGroup: 'Technical', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: false },
  { role: 'Garage Supervisor', userGroup: 'Technical', view: true, createEdit: true, assign: true, approve: false, acceptSealedBids: false },
  { role: 'Mechanic', userGroup: 'Technical', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: false },
  { role: 'Non-Technical Manager', userGroup: 'Non-Technical', view: true, createEdit: true, assign: true, approve: true, acceptSealedBids: false },
  { role: 'Handover Officer', userGroup: 'Non-Technical', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: false },
  { role: 'Tower Supervisor', userGroup: 'Non-Technical', view: true, createEdit: true, assign: true, approve: false, acceptSealedBids: false },
  { role: 'Garage Partner', userGroup: 'External Garage', view: true, createEdit: true, assign: false, approve: false, acceptSealedBids: false },
];

class McmsStore {
  installed = false;
  installedAt?: string;
  primaryBranchId = '';
  branding: SiteBrandingSettings = { ...DEFAULT_BRANDING_SETTINGS };
  branches: BranchInfo[] = [];
  users: StoredUser[] = [];
  claims: ExtendedClaimRecord[] = [];
  roleMatrix: RolePermissionEntry[] = INITIAL_ROLE_MATRIX.map((r) => ({ ...r }));
  auditLogs: AuditLogEntry[] = [];
  loginHistory: LoginHistoryEntry[] = [];
  branchTransfers: BranchDocumentTransferRecord[] = [];
  lockouts: Map<string, LockoutState> = new Map();
  revokedTokens: Set<string> = new Set();
  clientKeyHashes: Map<string, string> = new Map();
  private pgPool: Pool | null = null;
  private pgActive = false;
  private pgInitError: string | null = null;
  private persistChain: Promise<void> = Promise.resolve();
  private lastWritePromise: Promise<void> = Promise.resolve();

  constructor() {
    this.claims = [];
    this.auditLogs = [];
    this.loadState();
  }

  async init(): Promise<void> {
    if (!isPostgresConfigured()) {
      this.pgInitError = null;
      return;
    }
    try {
      const pool = getPostgresPool();
      await ensurePostgresSchema(pool);
      const pgState = await loadStateFromPostgres(pool);
      if (pgState) {
        this.applyPersistedState(pgState);
      } else {
        await saveStateToPostgres(pool, this.buildSnapshot());
      }
      this.pgPool = pool;
      this.pgActive = true;
      this.pgInitError = null;
      console.log('Connected to PostgreSQL database for MCMS persistence.');
    } catch (err) {
      const endpoint = getConfiguredPostgresEndpoint();
      const safeMsg = sanitizePgErrorMessage(err, endpoint.host, endpoint.port);
      const rawCode = (err as { code?: string } | undefined)?.code;
      console.error(
        `PostgreSQL initialization failed (${rawCode ? `${rawCode}: ` : ''}${safeMsg}); continuing without active PostgreSQL pool.`
      );
      this.pgPool = null;
      this.pgActive = false;
      this.pgInitError = safeMsg;
      await resetPostgresPool();
    }
  }

  isPostgresActive(): boolean {
    return this.pgActive;
  }

  getPostgresInitError(): string | null {
    return this.pgInitError;
  }

  async retryEnvPostgresInit(): Promise<{
    connected: boolean;
    restoredExisting: boolean;
    error?: string;
  }> {
    if (!this.isBootstrapRequired()) {
      throw new Error('System installation is already complete.');
    }
    if (this.pgActive) {
      return {
        connected: true,
        restoredExisting: this.installed || this.hasAdminAccount(),
      };
    }
    if (!isPostgresConfigured()) {
      throw new Error('No PostgreSQL environment variables were found in .env.local or .env.');
    }
    await resetPostgresPool();
    await this.init();
    if (!this.pgActive) {
      return {
        connected: false,
        restoredExisting: false,
        error: this.pgInitError || 'Unable to connect to configured local PostgreSQL database.',
      };
    }
    return {
      connected: true,
      restoredExisting: this.installed || this.hasAdminAccount(),
    };
  }

  async connectPostgresForInstall(
    input: PostgresConnectionInput
  ): Promise<{ restoredExisting: boolean; installed: boolean }> {
    if (!this.isBootstrapRequired()) {
      throw new Error('System installation is already complete.');
    }
    if (this.pgActive) {
      throw new Error('PostgreSQL database is already connected.');
    }
    const pool = await connectPostgresRuntime(input);
    const pgState = await loadStateFromPostgres(pool);
    this.pgPool = pool;
    this.pgActive = true;

    if (pgState) {
      this.applyPersistedState(pgState);
      const hasExistingInstall =
        Boolean(pgState.installed) ||
        pgState.users.some((u) => this.isAdminUser(u));
      if (hasExistingInstall) {
        return { restoredExisting: true, installed: true };
      }
    }
    return { restoredExisting: false, installed: false };
  }

  async flush(): Promise<void> {
    if (!this.pgActive) return;
    await this.lastWritePromise;
  }

  private buildSnapshot(): PersistedMcmsState {
    return structuredClone({
      installed: this.installed,
      installedAt: this.installedAt,
      primaryBranchId: this.primaryBranchId,
      branding: this.branding,
      branches: this.branches,
      users: this.users,
      claims: this.claims,
      roleMatrix: this.roleMatrix,
      auditLogs: this.auditLogs,
      loginHistory: this.loginHistory,
      branchTransfers: this.branchTransfers,
      clientKeyHashes: Array.from(this.clientKeyHashes.entries()),
    });
  }

  private loadState(): void {
    try {
      if (!fs.existsSync(STATE_FILE)) return;
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw) as Partial<PersistedMcmsState>;
      this.applyPersistedState(parsed);
    } catch (err) {
      console.error('Failed to restore persisted MCMS state:', err);
    }
  }

  private applyPersistedState(parsed: Partial<PersistedMcmsState>): void {
    try {
      if (typeof parsed.installed === 'boolean') {
        this.installed = parsed.installed;
      }
      if (typeof parsed.installedAt === 'string') {
        this.installedAt = parsed.installedAt;
      }
      if (typeof parsed.primaryBranchId === 'string' && parsed.primaryBranchId) {
        this.primaryBranchId = parsed.primaryBranchId;
      }
      if (parsed.branding && typeof parsed.branding === 'object') {
        const merged = {
          ...DEFAULT_BRANDING_SETTINGS,
          ...parsed.branding,
        };
        merged.organizationNameAmharic =
          typeof merged.organizationNameAmharic === 'string'
            ? merged.organizationNameAmharic.trim().slice(0, 160)
            : '';
        if (merged.organizationName === 'Ethiopian Insurance Corporation') {
          merged.organizationName = DEFAULT_BRANDING_SETTINGS.organizationName;
        }
        if (merged.organizationShortName === 'Ethiopian Insurance') {
          merged.organizationShortName = DEFAULT_BRANDING_SETTINGS.organizationShortName;
        }
        if (merged.logoAlt === 'Ethiopian Insurance Corporation logo') {
          merged.logoAlt = DEFAULT_BRANDING_SETTINGS.logoAlt;
        }
        if (merged.footerHeadline === 'Ethiopian Insurance Corporation') {
          merged.footerHeadline = DEFAULT_BRANDING_SETTINGS.footerHeadline;
        }
        if (
          merged.footerCopyright ===
          '© 2026 Ethiopian Insurance Corporation. Motor Claim Management System.'
        ) {
          merged.footerCopyright = DEFAULT_BRANDING_SETTINGS.footerCopyright;
        }
        merged.sidebarBgColor = HEX_COLOR_RE.test(merged.sidebarBgColor || '')
          ? merged.sidebarBgColor.toLowerCase()
          : DEFAULT_BRANDING_SETTINGS.sidebarBgColor;
        merged.sidebarTextColor = HEX_COLOR_RE.test(merged.sidebarTextColor || '')
          ? merged.sidebarTextColor.toLowerCase()
          : DEFAULT_BRANDING_SETTINGS.sidebarTextColor;
        merged.buttonBgColor = HEX_COLOR_RE.test(merged.buttonBgColor || '')
          ? merged.buttonBgColor.toLowerCase()
          : DEFAULT_BRANDING_SETTINGS.buttonBgColor;
        merged.buttonTextColor = HEX_COLOR_RE.test(merged.buttonTextColor || '')
          ? merged.buttonTextColor.toLowerCase()
          : DEFAULT_BRANDING_SETTINGS.buttonTextColor;
        try {
          merged.idPrefix = normalizeIdPrefix(
            merged.idPrefix,
            DEFAULT_BRANDING_SETTINGS.idPrefix || 'EIC-'
          );
        } catch {
          merged.idPrefix = DEFAULT_BRANDING_SETTINGS.idPrefix || 'EIC-';
        }
        try {
          merged.policeReportLogoDataUrl = merged.policeReportLogoDataUrl
            ? sanitizeLogoUrl(merged.policeReportLogoDataUrl)
            : '';
        } catch {
          merged.policeReportLogoDataUrl = '';
        }
        merged.policeReportLogoLayout =
          merged.policeReportLogoLayout === 'banner' ? 'banner' : 'standard';
        merged.policeReportHeaderAmharic =
          typeof merged.policeReportHeaderAmharic === 'string'
            ? merged.policeReportHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.policeReportTitleAmharic =
          typeof merged.policeReportTitleAmharic === 'string' &&
          merged.policeReportTitleAmharic.trim()
            ? merged.policeReportTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.policeReportTitleAmharic;
        merged.policeReportSubjectAmharic =
          typeof merged.policeReportSubjectAmharic === 'string' &&
          merged.policeReportSubjectAmharic.trim()
            ? merged.policeReportSubjectAmharic.trim().slice(0, 200)
            : DEFAULT_BRANDING_SETTINGS.policeReportSubjectAmharic;
        merged.policeReportBodyParagraph1 =
          typeof merged.policeReportBodyParagraph1 === 'string' &&
          merged.policeReportBodyParagraph1.trim()
            ? merged.policeReportBodyParagraph1.trim().slice(0, 800)
            : DEFAULT_BRANDING_SETTINGS.policeReportBodyParagraph1;
        merged.policeReportBodyParagraph2 =
          typeof merged.policeReportBodyParagraph2 === 'string' &&
          merged.policeReportBodyParagraph2.trim()
            ? merged.policeReportBodyParagraph2.trim().slice(0, 800)
            : DEFAULT_BRANDING_SETTINGS.policeReportBodyParagraph2;
        merged.policeReportClosingText =
          typeof merged.policeReportClosingText === 'string' &&
          merged.policeReportClosingText.trim()
            ? merged.policeReportClosingText.trim().slice(0, 120)
            : DEFAULT_BRANDING_SETTINGS.policeReportClosingText;
        merged.policeReportDefaultDepartment =
          typeof merged.policeReportDefaultDepartment === 'string' &&
          merged.policeReportDefaultDepartment.trim()
            ? merged.policeReportDefaultDepartment.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.policeReportDefaultDepartment;
        merged.policeReportDefaultCity =
          typeof merged.policeReportDefaultCity === 'string' &&
          merged.policeReportDefaultCity.trim()
            ? merged.policeReportDefaultCity.trim().slice(0, 100)
            : DEFAULT_BRANDING_SETTINGS.policeReportDefaultCity;
        merged.policeReportDepartments = sanitizePoliceDepartments(
          merged.policeReportDepartments,
          [...DEFAULT_POLICE_DEPARTMENTS]
        );
        merged.policeReportAttachmentNote =
          typeof merged.policeReportAttachmentNote === 'string'
            ? merged.policeReportAttachmentNote.trim().slice(0, 200)
            : DEFAULT_BRANDING_SETTINGS.policeReportAttachmentNote;
        merged.policeReportFormTitleAmharic =
          typeof merged.policeReportFormTitleAmharic === 'string' &&
          merged.policeReportFormTitleAmharic.trim()
            ? merged.policeReportFormTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.policeReportFormTitleAmharic;
        merged.includePoliceInvestigationForm =
          typeof merged.includePoliceInvestigationForm === 'boolean'
            ? merged.includePoliceInvestigationForm
            : true;
        merged.policeReportAttachmentSource =
          merged.policeReportAttachmentSource === 'uploaded_file'
            ? 'uploaded_file'
            : 'builtin_form';
        try {
          merged.policeReportAttachmentFile = sanitizePoliceAttachmentFile(
            merged.policeReportAttachmentFile
          );
        } catch {
          merged.policeReportAttachmentFile = undefined;
        }
        merged.policeReportRequestDateFormat = normalizeCalendarDateFormat(
          merged.policeReportRequestDateFormat,
          'both'
        );
        merged.policeReportAccidentDateFormat = normalizeCalendarDateFormat(
          merged.policeReportAccidentDateFormat,
          'both'
        );
        merged.requirePoliceReportBeforeAssessment =
          typeof merged.requirePoliceReportBeforeAssessment === 'boolean'
            ? merged.requirePoliceReportBeforeAssessment
            : true;
        try {
          merged.workOrderLogoDataUrl = merged.workOrderLogoDataUrl
            ? sanitizeLogoUrl(merged.workOrderLogoDataUrl)
            : '';
        } catch {
          merged.workOrderLogoDataUrl = '';
        }
        merged.workOrderLogoLayout =
          merged.workOrderLogoLayout === 'banner'
            ? 'banner'
            : merged.workOrderLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.workOrderHeaderAmharic =
          typeof merged.workOrderHeaderAmharic === 'string'
            ? merged.workOrderHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.workOrderHeaderTitle =
          typeof merged.workOrderHeaderTitle === 'string'
            ? merged.workOrderHeaderTitle.trim().slice(0, 160)
            : '';
        merged.workOrderHeaderSubtitle =
          typeof merged.workOrderHeaderSubtitle === 'string'
            ? merged.workOrderHeaderSubtitle.trim().slice(0, 240)
            : '';
        merged.workOrderHeaderBorderColor = HEX_COLOR_RE.test(
          merged.workOrderHeaderBorderColor || ''
        )
          ? merged.workOrderHeaderBorderColor!.toLowerCase()
          : DEFAULT_BRANDING_SETTINGS.workOrderHeaderBorderColor;
        merged.workOrderHeaderBorderStyle =
          merged.workOrderHeaderBorderStyle === 'solid' ||
          merged.workOrderHeaderBorderStyle === 'none'
            ? merged.workOrderHeaderBorderStyle
            : 'double';
        merged.workOrderTitleAmharic =
          typeof merged.workOrderTitleAmharic === 'string' &&
          merged.workOrderTitleAmharic.trim()
            ? merged.workOrderTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.workOrderTitleAmharic;
        merged.workOrderTitleEnglish =
          typeof merged.workOrderTitleEnglish === 'string' &&
          merged.workOrderTitleEnglish.trim()
            ? merged.workOrderTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.workOrderTitleEnglish;
        merged.workOrderDealerTitleAmharic =
          typeof merged.workOrderDealerTitleAmharic === 'string' &&
          merged.workOrderDealerTitleAmharic.trim()
            ? merged.workOrderDealerTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.workOrderDealerTitleAmharic;
        merged.workOrderDealerTitleEnglish =
          typeof merged.workOrderDealerTitleEnglish === 'string' &&
          merged.workOrderDealerTitleEnglish.trim()
            ? merged.workOrderDealerTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.workOrderDealerTitleEnglish;
        merged.workOrderSubjectAmharic =
          typeof merged.workOrderSubjectAmharic === 'string' &&
          merged.workOrderSubjectAmharic.trim()
            ? merged.workOrderSubjectAmharic.trim().slice(0, 200)
            : DEFAULT_BRANDING_SETTINGS.workOrderSubjectAmharic;
        merged.workOrderSubjectEnglish =
          typeof merged.workOrderSubjectEnglish === 'string' &&
          merged.workOrderSubjectEnglish.trim()
            ? merged.workOrderSubjectEnglish.trim().slice(0, 200)
            : DEFAULT_BRANDING_SETTINGS.workOrderSubjectEnglish;
        merged.workOrderBodyAmharic =
          typeof merged.workOrderBodyAmharic === 'string' &&
          merged.workOrderBodyAmharic.trim()
            ? merged.workOrderBodyAmharic.trim().slice(0, 1600)
            : DEFAULT_BRANDING_SETTINGS.workOrderBodyAmharic;
        merged.workOrderBodyEnglish =
          typeof merged.workOrderBodyEnglish === 'string' &&
          merged.workOrderBodyEnglish.trim()
            ? merged.workOrderBodyEnglish.trim().slice(0, 1600)
            : DEFAULT_BRANDING_SETTINGS.workOrderBodyEnglish;
        merged.workOrderTermsNote =
          typeof merged.workOrderTermsNote === 'string'
            ? merged.workOrderTermsNote.trim().slice(0, 800)
            : DEFAULT_BRANDING_SETTINGS.workOrderTermsNote;
        merged.workOrderShowSeal =
          typeof merged.workOrderShowSeal === 'boolean'
            ? merged.workOrderShowSeal
            : true;
        merged.workOrderShowPartsTable =
          typeof merged.workOrderShowPartsTable === 'boolean'
            ? merged.workOrderShowPartsTable
            : true;
        merged.policeReportHeaderTitle =
          typeof merged.policeReportHeaderTitle === 'string'
            ? merged.policeReportHeaderTitle.trim().slice(0, 160)
            : '';
        merged.policeReportHeaderSubtitle =
          typeof merged.policeReportHeaderSubtitle === 'string'
            ? merged.policeReportHeaderSubtitle.trim().slice(0, 240)
            : '';
        try {
          merged.preliminarySurveyLogoDataUrl = merged.preliminarySurveyLogoDataUrl
            ? sanitizeLogoUrl(merged.preliminarySurveyLogoDataUrl)
            : '';
        } catch {
          merged.preliminarySurveyLogoDataUrl = '';
        }
        merged.preliminarySurveyLogoLayout =
          merged.preliminarySurveyLogoLayout === 'banner'
            ? 'banner'
            : merged.preliminarySurveyLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.preliminarySurveyHeaderAmharic =
          typeof merged.preliminarySurveyHeaderAmharic === 'string'
            ? merged.preliminarySurveyHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.preliminarySurveyHeaderTitle =
          typeof merged.preliminarySurveyHeaderTitle === 'string'
            ? merged.preliminarySurveyHeaderTitle.trim().slice(0, 160)
            : '';
        merged.preliminarySurveyHeaderSubtitle =
          typeof merged.preliminarySurveyHeaderSubtitle === 'string'
            ? merged.preliminarySurveyHeaderSubtitle.trim().slice(0, 240)
            : '';
        merged.preliminarySurveyReportTitleAmharic =
          typeof merged.preliminarySurveyReportTitleAmharic === 'string'
            ? merged.preliminarySurveyReportTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.preliminarySurveyReportTitleAmharic;
        merged.preliminarySurveyReportTitleEnglish =
          typeof merged.preliminarySurveyReportTitleEnglish === 'string'
            ? merged.preliminarySurveyReportTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.preliminarySurveyReportTitleEnglish;
        merged.preliminarySurveyShowDistrict =
          typeof merged.preliminarySurveyShowDistrict === 'boolean'
            ? merged.preliminarySurveyShowDistrict
            : true;
        merged.preliminarySurveyShowSeal =
          typeof merged.preliminarySurveyShowSeal === 'boolean'
            ? merged.preliminarySurveyShowSeal
            : true;
        merged.preliminarySurveyHeaderBorderColor = HEX_COLOR_RE.test(
          merged.preliminarySurveyHeaderBorderColor || ''
        )
          ? merged.preliminarySurveyHeaderBorderColor!.toLowerCase()
          : DEFAULT_BRANDING_SETTINGS.preliminarySurveyHeaderBorderColor;
        merged.preliminarySurveyHeaderBorderStyle =
          merged.preliminarySurveyHeaderBorderStyle === 'solid' ||
          merged.preliminarySurveyHeaderBorderStyle === 'none'
            ? merged.preliminarySurveyHeaderBorderStyle
            : 'double';
        try {
          merged.releaseRequestLogoDataUrl = merged.releaseRequestLogoDataUrl
            ? sanitizeLogoUrl(merged.releaseRequestLogoDataUrl)
            : '';
        } catch {
          merged.releaseRequestLogoDataUrl = '';
        }
        try {
          merged.releaseRequestRightLogoDataUrl =
            merged.releaseRequestRightLogoDataUrl
              ? sanitizeLogoUrl(merged.releaseRequestRightLogoDataUrl)
              : '';
        } catch {
          merged.releaseRequestRightLogoDataUrl = '';
        }
        merged.releaseRequestLogoLayout =
          merged.releaseRequestLogoLayout === 'banner'
            ? 'banner'
            : merged.releaseRequestLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.releaseRequestHeaderAmharic =
          typeof merged.releaseRequestHeaderAmharic === 'string'
            ? merged.releaseRequestHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.releaseRequestDistrictAmharic =
          typeof merged.releaseRequestDistrictAmharic === 'string'
            ? merged.releaseRequestDistrictAmharic.trim().slice(0, 160)
            : '';
        merged.releaseRequestTitleLine1Amharic =
          typeof merged.releaseRequestTitleLine1Amharic === 'string' &&
          merged.releaseRequestTitleLine1Amharic.trim()
            ? merged.releaseRequestTitleLine1Amharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.releaseRequestTitleLine1Amharic;
        merged.releaseRequestTitleLine2Amharic =
          typeof merged.releaseRequestTitleLine2Amharic === 'string' &&
          merged.releaseRequestTitleLine2Amharic.trim()
            ? merged.releaseRequestTitleLine2Amharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.releaseRequestTitleLine2Amharic;
        merged.releaseRequestBodyParagraph1 =
          typeof merged.releaseRequestBodyParagraph1 === 'string' &&
          merged.releaseRequestBodyParagraph1.trim()
            ? merged.releaseRequestBodyParagraph1.trim().slice(0, 1500)
            : DEFAULT_BRANDING_SETTINGS.releaseRequestBodyParagraph1;
        merged.releaseRequestBodyParagraph2 =
          typeof merged.releaseRequestBodyParagraph2 === 'string' &&
          merged.releaseRequestBodyParagraph2.trim()
            ? merged.releaseRequestBodyParagraph2.trim().slice(0, 1500)
            : DEFAULT_BRANDING_SETTINGS.releaseRequestBodyParagraph2;
        merged.releaseRequestClosingText =
          typeof merged.releaseRequestClosingText === 'string' &&
          merged.releaseRequestClosingText.trim()
            ? merged.releaseRequestClosingText.trim().slice(0, 120)
            : DEFAULT_BRANDING_SETTINGS.releaseRequestClosingText;
        merged.releaseRequestDefaultCity =
          typeof merged.releaseRequestDefaultCity === 'string' &&
          merged.releaseRequestDefaultCity.trim()
            ? merged.releaseRequestDefaultCity.trim().slice(0, 100)
            : DEFAULT_BRANDING_SETTINGS.releaseRequestDefaultCity;
        merged.releaseRequestDateFormat = normalizeCalendarDateFormat(
          merged.releaseRequestDateFormat,
          'ec'
        );
        merged.releaseRequestShowLogos =
          typeof merged.releaseRequestShowLogos === 'boolean'
            ? merged.releaseRequestShowLogos
            : true;
        merged.releaseRequestShowSignatureLine =
          typeof merged.releaseRequestShowSignatureLine === 'boolean'
            ? merged.releaseRequestShowSignatureLine
            : false;
        try {
          merged.towingRequestLogoDataUrl = merged.towingRequestLogoDataUrl
            ? sanitizeLogoUrl(merged.towingRequestLogoDataUrl)
            : '';
        } catch {
          merged.towingRequestLogoDataUrl = '';
        }
        try {
          merged.towingRequestRightLogoDataUrl =
            merged.towingRequestRightLogoDataUrl
              ? sanitizeLogoUrl(merged.towingRequestRightLogoDataUrl)
              : '';
        } catch {
          merged.towingRequestRightLogoDataUrl = '';
        }
        merged.towingRequestLogoLayout =
          merged.towingRequestLogoLayout === 'banner'
            ? 'banner'
            : merged.towingRequestLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.towingRequestHeaderAmharic =
          typeof merged.towingRequestHeaderAmharic === 'string'
            ? merged.towingRequestHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.towingRequestDistrictAmharic =
          typeof merged.towingRequestDistrictAmharic === 'string'
            ? merged.towingRequestDistrictAmharic.trim().slice(0, 160)
            : '';
        const rawTowingTitle1 =
          typeof merged.towingRequestTitleLine1Amharic === 'string'
            ? merged.towingRequestTitleLine1Amharic.trim().slice(0, 160)
            : '';
        const wasLegacyTowingDefault =
          rawTowingTitle1 === 'የተጎዱ ተሽከርካሪዎች ጎታች መኪና';
        merged.towingRequestTitleLine1Amharic =
          rawTowingTitle1 && !wasLegacyTowingDefault
            ? rawTowingTitle1
            : DEFAULT_BRANDING_SETTINGS.towingRequestTitleLine1Amharic;
        const rawTowingTitle2 =
          typeof merged.towingRequestTitleLine2Amharic === 'string'
            ? merged.towingRequestTitleLine2Amharic.trim().slice(0, 160)
            : '';
        merged.towingRequestTitleLine2Amharic =
          wasLegacyTowingDefault && rawTowingTitle2 === 'መጠየቂያ ቅጽ'
            ? ''
            : rawTowingTitle2;
        merged.towingRequestFaxLabel =
          typeof merged.towingRequestFaxLabel === 'string' &&
          merged.towingRequestFaxLabel.trim()
            ? merged.towingRequestFaxLabel.trim().slice(0, 140)
            : DEFAULT_BRANDING_SETTINGS.towingRequestFaxLabel;
        merged.towingRequestFaxNumber =
          typeof merged.towingRequestFaxNumber === 'string'
            ? merged.towingRequestFaxNumber.trim().slice(0, 80)
            : DEFAULT_BRANDING_SETTINGS.towingRequestFaxNumber;
        merged.towingRequestRequesterSectionTitle =
          typeof merged.towingRequestRequesterSectionTitle === 'string' &&
          merged.towingRequestRequesterSectionTitle.trim()
            ? merged.towingRequestRequesterSectionTitle.trim().slice(0, 140)
            : DEFAULT_BRANDING_SETTINGS.towingRequestRequesterSectionTitle;
        merged.towingRequestRecoverySectionTitle =
          typeof merged.towingRequestRecoverySectionTitle === 'string' &&
          merged.towingRequestRecoverySectionTitle.trim()
            ? merged.towingRequestRecoverySectionTitle.trim().slice(0, 140)
            : DEFAULT_BRANDING_SETTINGS.towingRequestRecoverySectionTitle;
        merged.towingRequestRequesterRoleCaption =
          typeof merged.towingRequestRequesterRoleCaption === 'string' &&
          merged.towingRequestRequesterRoleCaption.trim()
            ? merged.towingRequestRequesterRoleCaption.trim().slice(0, 140)
            : DEFAULT_BRANDING_SETTINGS.towingRequestRequesterRoleCaption;
        merged.towingRequestRecoverySupervisorLabel =
          typeof merged.towingRequestRecoverySupervisorLabel === 'string' &&
          merged.towingRequestRecoverySupervisorLabel.trim()
            ? merged.towingRequestRecoverySupervisorLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.towingRequestRecoverySupervisorLabel;
        merged.towingRequestShowRecoverySection =
          typeof merged.towingRequestShowRecoverySection === 'boolean'
            ? merged.towingRequestShowRecoverySection
            : true;
        merged.towingRequestBodyParagraph1 =
          typeof merged.towingRequestBodyParagraph1 === 'string'
            ? merged.towingRequestBodyParagraph1.trim().slice(0, 1500)
            : '';
        merged.towingRequestBodyParagraph2 =
          typeof merged.towingRequestBodyParagraph2 === 'string'
            ? merged.towingRequestBodyParagraph2.trim().slice(0, 1500)
            : '';
        merged.towingRequestClosingText =
          typeof merged.towingRequestClosingText === 'string' &&
          merged.towingRequestClosingText.trim()
            ? merged.towingRequestClosingText.trim().slice(0, 120)
            : DEFAULT_BRANDING_SETTINGS.towingRequestClosingText;
        merged.towingRequestDefaultCity =
          typeof merged.towingRequestDefaultCity === 'string' &&
          merged.towingRequestDefaultCity.trim()
            ? merged.towingRequestDefaultCity.trim().slice(0, 100)
            : DEFAULT_BRANDING_SETTINGS.towingRequestDefaultCity;
        merged.towingRequestDateFormat = normalizeCalendarDateFormat(
          merged.towingRequestDateFormat,
          'ec'
        );
        merged.towingRequestShowLogos =
          typeof merged.towingRequestShowLogos === 'boolean'
            ? merged.towingRequestShowLogos
            : true;
        merged.towingRequestShowSignatureLine =
          typeof merged.towingRequestShowSignatureLine === 'boolean'
            ? merged.towingRequestShowSignatureLine
            : true;
        merged.towingRequestShowDetailsTable =
          typeof merged.towingRequestShowDetailsTable === 'boolean'
            ? merged.towingRequestShowDetailsTable
            : true;
        try {
          merged.handoverFormLogoDataUrl = merged.handoverFormLogoDataUrl
            ? sanitizeLogoUrl(merged.handoverFormLogoDataUrl)
            : '';
        } catch {
          merged.handoverFormLogoDataUrl = '';
        }
        try {
          merged.handoverFormRightLogoDataUrl =
            merged.handoverFormRightLogoDataUrl
              ? sanitizeLogoUrl(merged.handoverFormRightLogoDataUrl)
              : '';
        } catch {
          merged.handoverFormRightLogoDataUrl = '';
        }
        merged.handoverFormLogoLayout =
          merged.handoverFormLogoLayout === 'banner'
            ? 'banner'
            : merged.handoverFormLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.handoverFormHeaderAmharic =
          typeof merged.handoverFormHeaderAmharic === 'string' &&
          merged.handoverFormHeaderAmharic.trim()
            ? merged.handoverFormHeaderAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.handoverFormHeaderAmharic;
        merged.handoverFormDistrictAmharic =
          typeof merged.handoverFormDistrictAmharic === 'string'
            ? merged.handoverFormDistrictAmharic.trim().slice(0, 160)
            : '';
        merged.handoverFormTitleAmharic =
          typeof merged.handoverFormTitleAmharic === 'string' &&
          merged.handoverFormTitleAmharic.trim()
            ? merged.handoverFormTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.handoverFormTitleAmharic;
        merged.handoverFormTitleEnglish =
          typeof merged.handoverFormTitleEnglish === 'string' &&
          merged.handoverFormTitleEnglish.trim()
            ? merged.handoverFormTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.handoverFormTitleEnglish;
        merged.handoverFormSection1Title =
          typeof merged.handoverFormSection1Title === 'string' &&
          merged.handoverFormSection1Title.trim()
            ? merged.handoverFormSection1Title.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.handoverFormSection1Title;
        merged.handoverFormSection2Title =
          typeof merged.handoverFormSection2Title === 'string' &&
          merged.handoverFormSection2Title.trim()
            ? merged.handoverFormSection2Title.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.handoverFormSection2Title;
        merged.handoverFormDefaultYardLocation =
          typeof merged.handoverFormDefaultYardLocation === 'string' &&
          merged.handoverFormDefaultYardLocation.trim()
            ? merged.handoverFormDefaultYardLocation.trim().slice(0, 140)
            : DEFAULT_BRANDING_SETTINGS.handoverFormDefaultYardLocation;
        merged.handoverFormReceivedByLabel =
          typeof merged.handoverFormReceivedByLabel === 'string' &&
          merged.handoverFormReceivedByLabel.trim()
            ? merged.handoverFormReceivedByLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.handoverFormReceivedByLabel;
        merged.handoverFormDeliveredByLabel =
          typeof merged.handoverFormDeliveredByLabel === 'string' &&
          merged.handoverFormDeliveredByLabel.trim()
            ? merged.handoverFormDeliveredByLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.handoverFormDeliveredByLabel;
        merged.handoverFormTermsNote =
          typeof merged.handoverFormTermsNote === 'string' &&
          merged.handoverFormTermsNote.trim()
            ? merged.handoverFormTermsNote.trim().slice(0, 1000)
            : DEFAULT_BRANDING_SETTINGS.handoverFormTermsNote;
        merged.handoverFormDateFormat = normalizeCalendarDateFormat(
          merged.handoverFormDateFormat,
          'ec'
        );
        merged.handoverFormShowLogos =
          typeof merged.handoverFormShowLogos === 'boolean'
            ? merged.handoverFormShowLogos
            : true;
        merged.handoverFormShowChecklist =
          typeof merged.handoverFormShowChecklist === 'boolean'
            ? merged.handoverFormShowChecklist
            : true;
        try {
          merged.investigationReportLogoDataUrl =
            merged.investigationReportLogoDataUrl
              ? sanitizeLogoUrl(merged.investigationReportLogoDataUrl)
              : '';
        } catch {
          merged.investigationReportLogoDataUrl = '';
        }
        try {
          merged.investigationReportRightLogoDataUrl =
            merged.investigationReportRightLogoDataUrl
              ? sanitizeLogoUrl(merged.investigationReportRightLogoDataUrl)
              : '';
        } catch {
          merged.investigationReportRightLogoDataUrl = '';
        }
        merged.investigationReportLogoLayout =
          merged.investigationReportLogoLayout === 'banner'
            ? 'banner'
            : merged.investigationReportLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.investigationReportHeaderAmharic =
          typeof merged.investigationReportHeaderAmharic === 'string' &&
          merged.investigationReportHeaderAmharic.trim()
            ? merged.investigationReportHeaderAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportHeaderAmharic;
        merged.investigationReportDistrictAmharic =
          typeof merged.investigationReportDistrictAmharic === 'string'
            ? merged.investigationReportDistrictAmharic.trim().slice(0, 160)
            : '';
        merged.investigationReportTitleAmharic =
          typeof merged.investigationReportTitleAmharic === 'string' &&
          merged.investigationReportTitleAmharic.trim()
            ? merged.investigationReportTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportTitleAmharic;
        merged.investigationReportTitleEnglish =
          typeof merged.investigationReportTitleEnglish === 'string' &&
          merged.investigationReportTitleEnglish.trim()
            ? merged.investigationReportTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportTitleEnglish;
        merged.investigationReportFrontSectionTitle =
          typeof merged.investigationReportFrontSectionTitle === 'string' &&
          merged.investigationReportFrontSectionTitle.trim()
            ? merged.investigationReportFrontSectionTitle.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportFrontSectionTitle;
        merged.investigationReportBackSectionTitle =
          typeof merged.investigationReportBackSectionTitle === 'string' &&
          merged.investigationReportBackSectionTitle.trim()
            ? merged.investigationReportBackSectionTitle.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportBackSectionTitle;
        merged.investigationReportBackIntroNote =
          typeof merged.investigationReportBackIntroNote === 'string'
            ? merged.investigationReportBackIntroNote.trim().slice(0, 500)
            : DEFAULT_BRANDING_SETTINGS.investigationReportBackIntroNote;
        merged.investigationReportBackCustomItems =
          normalizeInvestigationBackItems(
            merged.investigationReportBackCustomItems,
            DEFAULT_BRANDING_SETTINGS.investigationReportBackCustomItems || []
          );
        merged.investigationReportRecommendationLabel =
          typeof merged.investigationReportRecommendationLabel === 'string' &&
          merged.investigationReportRecommendationLabel.trim()
            ? merged.investigationReportRecommendationLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportRecommendationLabel;
        merged.investigationReportInvestigatorLabel =
          typeof merged.investigationReportInvestigatorLabel === 'string' &&
          merged.investigationReportInvestigatorLabel.trim()
            ? merged.investigationReportInvestigatorLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportInvestigatorLabel;
        merged.investigationReportReviewerLabel =
          typeof merged.investigationReportReviewerLabel === 'string' &&
          merged.investigationReportReviewerLabel.trim()
            ? merged.investigationReportReviewerLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.investigationReportReviewerLabel;
        merged.investigationReportTermsNote =
          typeof merged.investigationReportTermsNote === 'string' &&
          merged.investigationReportTermsNote.trim()
            ? merged.investigationReportTermsNote.trim().slice(0, 1000)
            : DEFAULT_BRANDING_SETTINGS.investigationReportTermsNote;
        merged.investigationReportDateFormat = normalizeCalendarDateFormat(
          merged.investigationReportDateFormat,
          'ec'
        );
        merged.investigationReportShowLogos =
          typeof merged.investigationReportShowLogos === 'boolean'
            ? merged.investigationReportShowLogos
            : true;
        merged.investigationReportIncludeBackPage =
          typeof merged.investigationReportIncludeBackPage === 'boolean'
            ? merged.investigationReportIncludeBackPage
            : true;
        merged.investigationReportShowPhotoGallery =
          typeof merged.investigationReportShowPhotoGallery === 'boolean'
            ? merged.investigationReportShowPhotoGallery
            : true;
        merged.releaseRequestApprovalLabel =
          typeof merged.releaseRequestApprovalLabel === 'string' &&
          merged.releaseRequestApprovalLabel.trim()
            ? merged.releaseRequestApprovalLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.releaseRequestApprovalLabel;
        try {
          merged.recoveryReleaseLogoDataUrl = merged.recoveryReleaseLogoDataUrl
            ? sanitizeLogoUrl(merged.recoveryReleaseLogoDataUrl)
            : '';
        } catch {
          merged.recoveryReleaseLogoDataUrl = '';
        }
        try {
          merged.recoveryReleaseRightLogoDataUrl =
            merged.recoveryReleaseRightLogoDataUrl
              ? sanitizeLogoUrl(merged.recoveryReleaseRightLogoDataUrl)
              : '';
        } catch {
          merged.recoveryReleaseRightLogoDataUrl = '';
        }
        merged.recoveryReleaseLogoLayout =
          merged.recoveryReleaseLogoLayout === 'banner'
            ? 'banner'
            : merged.recoveryReleaseLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.recoveryReleaseHeaderAmharic =
          typeof merged.recoveryReleaseHeaderAmharic === 'string'
            ? merged.recoveryReleaseHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.recoveryReleaseDistrictAmharic =
          typeof merged.recoveryReleaseDistrictAmharic === 'string'
            ? merged.recoveryReleaseDistrictAmharic.trim().slice(0, 160)
            : '';
        merged.recoveryReleaseTitleAmharic =
          typeof merged.recoveryReleaseTitleAmharic === 'string' &&
          merged.recoveryReleaseTitleAmharic.trim()
            ? merged.recoveryReleaseTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.recoveryReleaseTitleAmharic;
        merged.recoveryReleaseTitleEnglish =
          typeof merged.recoveryReleaseTitleEnglish === 'string' &&
          merged.recoveryReleaseTitleEnglish.trim()
            ? merged.recoveryReleaseTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.recoveryReleaseTitleEnglish;
        merged.recoveryReleaseBodyParagraph1 =
          typeof merged.recoveryReleaseBodyParagraph1 === 'string' &&
          merged.recoveryReleaseBodyParagraph1.trim()
            ? merged.recoveryReleaseBodyParagraph1.trim().slice(0, 1500)
            : DEFAULT_BRANDING_SETTINGS.recoveryReleaseBodyParagraph1;
        merged.recoveryReleaseBodyParagraph2 =
          typeof merged.recoveryReleaseBodyParagraph2 === 'string' &&
          merged.recoveryReleaseBodyParagraph2.trim()
            ? merged.recoveryReleaseBodyParagraph2.trim().slice(0, 1500)
            : DEFAULT_BRANDING_SETTINGS.recoveryReleaseBodyParagraph2;
        merged.recoveryReleaseClosingText =
          typeof merged.recoveryReleaseClosingText === 'string' &&
          merged.recoveryReleaseClosingText.trim()
            ? merged.recoveryReleaseClosingText.trim().slice(0, 120)
            : DEFAULT_BRANDING_SETTINGS.recoveryReleaseClosingText;
        merged.recoveryReleaseDefaultCity =
          typeof merged.recoveryReleaseDefaultCity === 'string' &&
          merged.recoveryReleaseDefaultCity.trim()
            ? merged.recoveryReleaseDefaultCity.trim().slice(0, 100)
            : DEFAULT_BRANDING_SETTINGS.recoveryReleaseDefaultCity;
        merged.recoveryReleaseDefaultLocation =
          typeof merged.recoveryReleaseDefaultLocation === 'string' &&
          merged.recoveryReleaseDefaultLocation.trim()
            ? merged.recoveryReleaseDefaultLocation.trim().slice(0, 140)
            : DEFAULT_BRANDING_SETTINGS.recoveryReleaseDefaultLocation;
        merged.recoveryReleaseDateFormat = normalizeCalendarDateFormat(
          merged.recoveryReleaseDateFormat,
          'ec'
        );
        merged.recoveryReleaseShowLogos =
          typeof merged.recoveryReleaseShowLogos === 'boolean'
            ? merged.recoveryReleaseShowLogos
            : true;
        merged.recoveryReleaseShowSignatureLine =
          typeof merged.recoveryReleaseShowSignatureLine === 'boolean'
            ? merged.recoveryReleaseShowSignatureLine
            : true;
        try {
          merged.satisfactionFormLogoDataUrl =
            merged.satisfactionFormLogoDataUrl
              ? sanitizeLogoUrl(merged.satisfactionFormLogoDataUrl)
              : '';
        } catch {
          merged.satisfactionFormLogoDataUrl = '';
        }
        try {
          merged.satisfactionFormRightLogoDataUrl =
            merged.satisfactionFormRightLogoDataUrl
              ? sanitizeLogoUrl(merged.satisfactionFormRightLogoDataUrl)
              : '';
        } catch {
          merged.satisfactionFormRightLogoDataUrl = '';
        }
        merged.satisfactionFormLogoLayout =
          merged.satisfactionFormLogoLayout === 'banner'
            ? 'banner'
            : merged.satisfactionFormLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.satisfactionFormHeaderAmharic =
          typeof merged.satisfactionFormHeaderAmharic === 'string'
            ? merged.satisfactionFormHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.satisfactionFormDistrictAmharic =
          typeof merged.satisfactionFormDistrictAmharic === 'string'
            ? merged.satisfactionFormDistrictAmharic.trim().slice(0, 160)
            : '';
        merged.satisfactionFormTitleAmharic =
          typeof merged.satisfactionFormTitleAmharic === 'string' &&
          merged.satisfactionFormTitleAmharic.trim()
            ? merged.satisfactionFormTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormTitleAmharic;
        merged.satisfactionFormTitleEnglish =
          typeof merged.satisfactionFormTitleEnglish === 'string' &&
          merged.satisfactionFormTitleEnglish.trim()
            ? merged.satisfactionFormTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormTitleEnglish;
        merged.satisfactionFormSubtitleLine1Amharic =
          typeof merged.satisfactionFormSubtitleLine1Amharic === 'string' &&
          merged.satisfactionFormSubtitleLine1Amharic.trim()
            ? merged.satisfactionFormSubtitleLine1Amharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormSubtitleLine1Amharic;
        merged.satisfactionFormSubtitleLine2Amharic =
          typeof merged.satisfactionFormSubtitleLine2Amharic === 'string' &&
          merged.satisfactionFormSubtitleLine2Amharic.trim()
            ? merged.satisfactionFormSubtitleLine2Amharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormSubtitleLine2Amharic;
        merged.satisfactionFormUnchangedPartsHeading =
          typeof merged.satisfactionFormUnchangedPartsHeading === 'string' &&
          merged.satisfactionFormUnchangedPartsHeading.trim()
            ? merged.satisfactionFormUnchangedPartsHeading.trim().slice(0, 200)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormUnchangedPartsHeading;
        merged.satisfactionFormEnglishDeclarationText =
          typeof merged.satisfactionFormEnglishDeclarationText === 'string' &&
          merged.satisfactionFormEnglishDeclarationText.trim()
            ? merged.satisfactionFormEnglishDeclarationText.trim().slice(0, 1200)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormEnglishDeclarationText;
        merged.satisfactionFormShowEnglishSection =
          typeof merged.satisfactionFormShowEnglishSection === 'boolean'
            ? merged.satisfactionFormShowEnglishSection
            : true;
        merged.satisfactionFormIntroText =
          typeof merged.satisfactionFormIntroText === 'string' &&
          merged.satisfactionFormIntroText.trim()
            ? merged.satisfactionFormIntroText.trim().slice(0, 1200)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormIntroText;
        merged.satisfactionFormDeclarationText =
          typeof merged.satisfactionFormDeclarationText === 'string' &&
          merged.satisfactionFormDeclarationText.trim()
            ? merged.satisfactionFormDeclarationText.trim().slice(0, 1200)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormDeclarationText;
        merged.satisfactionFormSignatureLabel =
          typeof merged.satisfactionFormSignatureLabel === 'string' &&
          merged.satisfactionFormSignatureLabel.trim()
            ? merged.satisfactionFormSignatureLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormSignatureLabel;
        merged.satisfactionFormDefaultCity =
          typeof merged.satisfactionFormDefaultCity === 'string' &&
          merged.satisfactionFormDefaultCity.trim()
            ? merged.satisfactionFormDefaultCity.trim().slice(0, 100)
            : DEFAULT_BRANDING_SETTINGS.satisfactionFormDefaultCity;
        merged.satisfactionFormDateFormat = normalizeCalendarDateFormat(
          merged.satisfactionFormDateFormat,
          'ec'
        );
        merged.satisfactionFormShowLogos =
          typeof merged.satisfactionFormShowLogos === 'boolean'
            ? merged.satisfactionFormShowLogos
            : true;
        merged.satisfactionFormShowSignatureLine =
          typeof merged.satisfactionFormShowSignatureLine === 'boolean'
            ? merged.satisfactionFormShowSignatureLine
            : true;
        try {
          merged.postRepairAssessmentLogoDataUrl =
            merged.postRepairAssessmentLogoDataUrl
              ? sanitizeLogoUrl(merged.postRepairAssessmentLogoDataUrl)
              : '';
        } catch {
          merged.postRepairAssessmentLogoDataUrl = '';
        }
        try {
          merged.postRepairAssessmentRightLogoDataUrl =
            merged.postRepairAssessmentRightLogoDataUrl
              ? sanitizeLogoUrl(merged.postRepairAssessmentRightLogoDataUrl)
              : '';
        } catch {
          merged.postRepairAssessmentRightLogoDataUrl = '';
        }
        merged.postRepairAssessmentLogoLayout =
          merged.postRepairAssessmentLogoLayout === 'banner'
            ? 'banner'
            : merged.postRepairAssessmentLogoLayout === 'centered'
            ? 'centered'
            : 'standard';
        merged.postRepairAssessmentHeaderAmharic =
          typeof merged.postRepairAssessmentHeaderAmharic === 'string'
            ? merged.postRepairAssessmentHeaderAmharic.trim().slice(0, 160)
            : '';
        merged.postRepairAssessmentDistrictAmharic =
          typeof merged.postRepairAssessmentDistrictAmharic === 'string'
            ? merged.postRepairAssessmentDistrictAmharic.trim().slice(0, 160)
            : '';
        merged.postRepairAssessmentTitleAmharic =
          typeof merged.postRepairAssessmentTitleAmharic === 'string' &&
          merged.postRepairAssessmentTitleAmharic.trim()
            ? merged.postRepairAssessmentTitleAmharic.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTitleAmharic;
        merged.postRepairAssessmentTitleEnglish =
          typeof merged.postRepairAssessmentTitleEnglish === 'string' &&
          merged.postRepairAssessmentTitleEnglish.trim()
            ? merged.postRepairAssessmentTitleEnglish.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTitleEnglish;
        merged.postRepairAssessmentRequestTitle =
          typeof merged.postRepairAssessmentRequestTitle === 'string' &&
          merged.postRepairAssessmentRequestTitle.trim()
            ? merged.postRepairAssessmentRequestTitle.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentRequestTitle;
        merged.postRepairAssessmentToLabel =
          typeof merged.postRepairAssessmentToLabel === 'string' &&
          merged.postRepairAssessmentToLabel.trim()
            ? merged.postRepairAssessmentToLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentToLabel;
        merged.postRepairAssessmentFromLabel =
          typeof merged.postRepairAssessmentFromLabel === 'string' &&
          merged.postRepairAssessmentFromLabel.trim()
            ? merged.postRepairAssessmentFromLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentFromLabel;
        merged.postRepairAssessmentKindLabel =
          typeof merged.postRepairAssessmentKindLabel === 'string' &&
          merged.postRepairAssessmentKindLabel.trim()
            ? merged.postRepairAssessmentKindLabel.trim().slice(0, 160)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentKindLabel;
        merged.postRepairAssessmentSurveyReportHeading =
          typeof merged.postRepairAssessmentSurveyReportHeading === 'string' &&
          merged.postRepairAssessmentSurveyReportHeading.trim()
            ? merged.postRepairAssessmentSurveyReportHeading.trim().slice(0, 200)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentSurveyReportHeading;
        merged.postRepairAssessmentIntroNote =
          typeof merged.postRepairAssessmentIntroNote === 'string'
            ? merged.postRepairAssessmentIntroNote.trim().slice(0, 1000)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentIntroNote;
        merged.postRepairAssessmentChecklistItems = Array.isArray(
          merged.postRepairAssessmentChecklistItems
        )
          ? merged.postRepairAssessmentChecklistItems
              .map((s) => String(s || '').trim().slice(0, 220))
              .filter(Boolean)
              .slice(0, 20)
          : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentChecklistItems || [];
        merged.postRepairAssessmentTermsNote =
          typeof merged.postRepairAssessmentTermsNote === 'string'
            ? merged.postRepairAssessmentTermsNote.trim().slice(0, 1000)
            : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTermsNote;
        merged.postRepairAssessmentDateFormat = normalizeCalendarDateFormat(
          merged.postRepairAssessmentDateFormat,
          'ec'
        );
        merged.postRepairAssessmentShowLogos =
          typeof merged.postRepairAssessmentShowLogos === 'boolean'
            ? merged.postRepairAssessmentShowLogos
            : true;
        merged.postRepairAssessmentShowSignatureLine =
          typeof merged.postRepairAssessmentShowSignatureLine === 'boolean'
            ? merged.postRepairAssessmentShowSignatureLine
            : true;
        this.branding = merged;
      }
      if (Array.isArray(parsed.branches)) {
        this.branches = parsed.branches;
      }
      if (Array.isArray(parsed.users)) {
        this.users = parsed.users;
      }
      if (Array.isArray(parsed.claims)) {
        this.claims = parsed.claims;
        const ts = nowEat();
        for (const c of this.claims) {
          reconcileClaimStatusTimestamp(c, ts);
        }
      }
      if (Array.isArray(parsed.roleMatrix) && parsed.roleMatrix.length > 0) {
        this.roleMatrix = parsed.roleMatrix.map((entry) => ({
          ...entry,
          acceptSealedBids:
            typeof entry.acceptSealedBids === 'boolean'
              ? entry.role === 'Super Admin' ||
                entry.role === 'System Admin' ||
                entry.userGroup === 'System Administration'
                ? false
                : entry.acceptSealedBids
              : entry.role === 'Secretary',
        }));
        if (!this.roleMatrix.some((r) => r.role === 'Super Admin')) {
          this.roleMatrix.unshift({ ...INITIAL_ROLE_MATRIX[0] });
        }
        if (!this.roleMatrix.some((r) => r.role === 'Director')) {
          const directorEntry = INITIAL_ROLE_MATRIX.find((r) => r.role === 'Director');
          if (directorEntry) {
            const sysAdminIdx = this.roleMatrix.findIndex((r) => r.role === 'System Admin');
            if (sysAdminIdx >= 0) {
              this.roleMatrix.splice(sysAdminIdx + 1, 0, { ...directorEntry });
            } else {
              this.roleMatrix.splice(1, 0, { ...directorEntry });
            }
          }
        }
        if (!this.roleMatrix.some((r) => r.role === 'Vice Director')) {
          const viceDirectorEntry = INITIAL_ROLE_MATRIX.find(
            (r) => r.role === 'Vice Director'
          );
          if (viceDirectorEntry) {
            const directorIdx = this.roleMatrix.findIndex((r) => r.role === 'Director');
            if (directorIdx >= 0) {
              this.roleMatrix.splice(directorIdx + 1, 0, { ...viceDirectorEntry });
            } else {
              this.roleMatrix.splice(1, 0, { ...viceDirectorEntry });
            }
          }
        }
        if (!this.roleMatrix.some((r) => r.role === 'Recovery Director')) {
          const recoveryDirectorEntry = INITIAL_ROLE_MATRIX.find(
            (r) => r.role === 'Recovery Director'
          );
          if (recoveryDirectorEntry) {
            const vdIdx = this.roleMatrix.findIndex((r) => r.role === 'Vice Director');
            if (vdIdx >= 0) {
              this.roleMatrix.splice(vdIdx + 1, 0, { ...recoveryDirectorEntry });
            } else {
              this.roleMatrix.splice(1, 0, { ...recoveryDirectorEntry });
            }
          }
        }
        if (!this.roleMatrix.some((r) => r.role === 'Auditor')) {
          const auditorEntry = INITIAL_ROLE_MATRIX.find((r) => r.role === 'Auditor');
          if (auditorEntry) {
            const directorIdx = this.roleMatrix.findIndex((r) => r.role === 'Director');
            if (directorIdx >= 0) {
              this.roleMatrix.splice(directorIdx + 1, 0, { ...auditorEntry });
            } else {
              this.roleMatrix.splice(1, 0, { ...auditorEntry });
            }
          }
        }
        if (!this.roleMatrix.some((r) => r.role === 'Secretary')) {
          const secEntry = INITIAL_ROLE_MATRIX.find((r) => r.role === 'Secretary');
          if (secEntry) {
            const insertIdx = this.roleMatrix.findIndex((r) => r.role === 'Recovery Collector');
            if (insertIdx >= 0) {
              this.roleMatrix.splice(insertIdx + 1, 0, { ...secEntry });
            } else {
              this.roleMatrix.push({ ...secEntry });
            }
          }
        }
        if (!this.roleMatrix.some((r) => r.role === 'Branch Supervisor')) {
          const branchSupEntry = INITIAL_ROLE_MATRIX.find(
            (r) => r.role === 'Branch Supervisor'
          );
          if (branchSupEntry) {
            const insertIdx = this.roleMatrix.findIndex((r) => r.role === 'Claim Adjuster');
            if (insertIdx >= 0) {
              this.roleMatrix.splice(insertIdx + 1, 0, { ...branchSupEntry });
            } else {
              this.roleMatrix.push({ ...branchSupEntry });
            }
          }
        }
        if (!this.roleMatrix.some((r) => r.role === 'Mechanic')) {
          const mechanicEntry = INITIAL_ROLE_MATRIX.find(
            (r) => r.role === 'Mechanic'
          );
          if (mechanicEntry) {
            const insertIdx = this.roleMatrix.findIndex(
              (r) => r.role === 'Garage Supervisor'
            );
            if (insertIdx >= 0) {
              this.roleMatrix.splice(insertIdx + 1, 0, { ...mechanicEntry });
            } else {
              this.roleMatrix.push({ ...mechanicEntry });
            }
          }
        }
        if (!this.roleMatrix.some((r) => r.role === 'Investigator')) {
          const investigatorEntry = INITIAL_ROLE_MATRIX.find(
            (r) => r.role === 'Investigator'
          );
          if (investigatorEntry) {
            const insertIdx = this.roleMatrix.findIndex(
              (r) => r.role === 'Branch Supervisor'
            );
            if (insertIdx >= 0) {
              this.roleMatrix.splice(insertIdx + 1, 0, { ...investigatorEntry });
            } else {
              this.roleMatrix.push({ ...investigatorEntry });
            }
          }
        }
      }
      if (
        this.installed &&
        !this.users.some(
          (u) =>
            u.portalType === 'staff' &&
            (u.username === 'investigator' || u.roles.includes('Investigator'))
        )
      ) {
        const refDemoUser = this.users.find(
          (u) =>
            u.id === 'usr-demo-auditor' ||
            u.id === 'usr-demo-secretary' ||
            u.id === 'usr-demo-adjuster'
        );
        if (refDemoUser?.passwordHash) {
          const idPrefix = this.getIdPrefix();
          const defaultBranchId =
            this.branches.find((b) => b.id === 'addis-district-1')?.id ||
            this.primaryBranchId ||
            this.branches[0]?.id ||
            'head-office';
          this.users.push({
            id: 'usr-demo-investigator',
            employeeId: `${idPrefix}EMP-0111`,
            title: 'Accident Investigator',
            titleAmharic: 'የአደጋ መርማሪ',
            fullName: 'Daniel Worku',
            username: 'investigator',
            email: 'investigator@mcms.local',
            phone: '+251 91 100 2011',
            department: 'Claims Investigation Unit',
            userGroup: 'Operational',
            roles: ['Investigator'],
            branchId: defaultBranchId,
            crossBranchAccess: true,
            reportingManager: 'Claim Manager',
            status: 'Active',
            portalType: 'staff',
            createdAt: nowEat(),
            passwordHash: refDemoUser.passwordHash,
          });
        }
      }
      if (Array.isArray(parsed.auditLogs)) {
        this.auditLogs = parsed.auditLogs;
      }
      if (Array.isArray(parsed.loginHistory)) {
        this.loginHistory = parsed.loginHistory;
      }
      if (Array.isArray(parsed.branchTransfers)) {
        this.branchTransfers = parsed.branchTransfers;
      }
      if (Array.isArray(parsed.clientKeyHashes)) {
        this.clientKeyHashes = new Map(parsed.clientKeyHashes);
      }
      for (const c of this.claims) {
        if (
          c.form?.drivableStatus === 'drivable' &&
          c.accidentRoadContext === 'off_road' &&
          c.investigationReport?.approvalStatus === 'Approved' &&
          c.policeRequestStatus !== 'Received & Verified'
        ) {
          c.policeRequestStatus = 'Received & Verified';
        }
      }
    } catch (err) {
      console.error('Failed to restore persisted MCMS state:', err);
    }
  }

  persist(): void {
    const ts = nowEat();
    for (const c of this.claims) {
      reconcileClaimStatusTimestamp(c, ts);
    }
    const snapshot = this.buildSnapshot();

    if (this.pgActive && this.pgPool) {
      const pool = this.pgPool;
      const writePromise = this.persistChain
        .catch(() => {})
        .then(async () => {
          await saveStateToPostgres(pool, snapshot);
        });
      this.persistChain = writePromise;
      this.lastWritePromise = writePromise;
      return;
    }

    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpFile = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
      });
      fs.renameSync(tmpFile, STATE_FILE);
    } catch (err) {
      console.error('Failed to persist MCMS state:', err);
    }
  }

  isAdminUser(user: StoredUser): boolean {
    return (
      user.portalType !== 'garage' &&
      (user.userGroup === 'System Administration' ||
        user.roles.includes('Super Admin') ||
        user.roles.includes('System Admin'))
    );
  }

  isScopedSurveyorOnly(user: StoredUser): boolean {
    if (user.portalType !== 'staff') return false;
    if (this.isAdminUser(user)) return false;
    if (!user.roles.includes('Surveyor')) return false;
    return !user.roles.some((r) => r !== 'Surveyor');
  }

  isTechnicalTeamRestrictedUser(user: StoredUser): boolean {
    return isTechnicalTeamRestrictedUser(user, this.roleMatrix);
  }

  isAssessmentRequestInitiated(claim: ExtendedClaimRecord): boolean {
    return isAssessmentRequestInitiatedHelper(claim);
  }

  isHeadOfficeBranch(branchId?: string): boolean {
    return isHeadOfficeBranchHelper(branchId, this.branches, this.primaryBranchId);
  }

  isTechnicCenterBranch(branchId?: string): boolean {
    return isTechnicCenterBranchHelper(branchId, this.branches);
  }

  isRecoveryCenterBranch(branchId?: string): boolean {
    return isRecoveryCenterBranchHelper(branchId, this.branches);
  }

  isRecoveryCenterRestrictedUser(user: StoredUser): boolean {
    if (user.portalType !== 'staff') return false;
    if (this.isAdminUser(user)) return false;
    if (
      isExecutiveDirectorRole(user.roles) ||
      isRecoveryDirectorRole(user.roles) ||
      isAuditorRole(user.roles)
    ) {
      return false;
    }
    return this.isRecoveryCenterBranch(user.branchId);
  }

  getStaffClaimVisibilityMode(user: StoredUser): StaffClaimVisibilityMode {
    return getStaffClaimVisibilityModeHelper(user, this.branches, this.roleMatrix);
  }

  isCrossBranchCenterStaff(user: StoredUser): boolean {
    return isCrossBranchCenterStaffHelper(user, this.branches, this.roleMatrix);
  }

  hasLifecycleClaimRestriction(user: StoredUser): boolean {
    return this.getStaffClaimVisibilityMode(user) !== 'standard';
  }

  canStaffUserAccessClaimLifecycle(
    user: StoredUser,
    claim: ExtendedClaimRecord
  ): { allowed: boolean; mode: StaffClaimVisibilityMode; reason?: string } {
    return canStaffUserAccessClaimLifecycleHelper(
      user,
      claim,
      this.branches,
      this.roleMatrix
    );
  }

  getLifecycleRestrictionMessage(user: StoredUser): string {
    const mode = this.getStaffClaimVisibilityMode(user);
    if (mode === 'technic_center_towing') {
      return 'Access denied: Technic Center staff cannot view, access, or transfer claim files until Towing has been requested.';
    }
    if (mode === 'recovery_center_technical_insured') {
      return 'Access denied: Technical staff in Recovery Center can only view, access, or transfer claim files after an Assessment Request has been initiated for an insured vehicle.';
    }
    if (mode === 'technic_center_technical_towing') {
      return 'Access denied: Technical staff in Technic Center cannot view, access, or transfer claim files until Towing and an Assessment Request have been initiated.';
    }
    return 'Access denied: Technical team members cannot view, access, or transfer claim files until an Assessment Request has been initiated.';
  }

  projectClaimForStaffUser(
    user: StoredUser,
    claim: ExtendedClaimRecord
  ): ExtendedClaimRecord {
    const canViewLogs = canViewClaimNotificationLog(user.roles);
    const canViewAllBidsDeliveredAlert = hasEffectiveRole(
      user.roles,
      'Claim Adjuster',
      'Claim Manager',
      'Director',
      'Vice Director'
    );
    const isAssignedInvestigator = Boolean(
      claim.assignedInvestigatorId && claim.assignedInvestigatorId === user.id
    );
    const isRecoveryRestricted =
      !isAssignedInvestigator &&
      (this.isRecoveryCenterRestrictedUser(user) ||
        this.getStaffClaimVisibilityMode(user) ===
          'recovery_center_technical_insured');
    const isNonRecoverySurveyorOnly =
      !isAssignedInvestigator &&
      !isRecoveryRestricted &&
      this.isScopedSurveyorOnly(user);
    const thirdPartyRequestIds = new Set(
      (claim.assessmentRequests || [])
        .filter((ar) => ar.partyType === 'Third Party')
        .map((ar) => ar.id)
    );
    const isThirdPartyNotif = (n: ExtendedClaimRecord['notifications'][number]) => {
      const hay = `${n.eventTitle || ''} ${n.message || ''}`.toLowerCase();
      return (
        hay.includes('third party') ||
        hay.includes('third-party') ||
        hay.includes('tp-ar-')
      );
    };
    const isJointClaim =
      (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';
    const hideInvitedBiddersBeforeOpening =
      !isJointClaim && isInvitedBiddersListHiddenBeforeOpening(user, claim);
    const isOwnSurveyorEntry = (gid: string) =>
      gid === `surveyor:${user.id}` ||
      (gid === 'bidder-surveyor' &&
        claim.assignedSurveyorId === user.id &&
        user.roles.includes('Surveyor'));
    const isSurveyorApprover =
      user.roles.includes('Surveyor Supervisor') ||
      user.roles.includes('Surveyor Head');
    const canSeeSurveyorBidForApproval = (garageId: string) =>
      isSurveyorApprover && this.isSurveyorBidderId(garageId);
    const isBidderRosterNotif = (
      n: ExtendedClaimRecord['notifications'][number]
    ) => {
      const title = (n.eventTitle || '').toLowerCase();
      return (
        title.includes('bidder invitation') ||
        title.includes('garage invitation') ||
        title.includes('approved bidder invitations') ||
        title.includes('sealed bid accepted') ||
        title.includes('sealed bid receipt') ||
        title.includes('all sealed bids')
      );
    };
    const isBidAmountNotif = (
      n: ExtendedClaimRecord['notifications'][number]
    ) => {
      const title = (n.eventTitle || '').toLowerCase();
      const msg = (n.message || '').toLowerCase();
      return (
        (title.includes('bid recorded') ||
          title.includes('bid submitted') ||
          title.includes('digital bid')) &&
        msg.includes('etb')
      );
    };
    const digitalBidsLocked =
      !isJointClaim &&
      (claim.bidReturnMethod || 'Digital Form') === 'Digital Form' &&
      (Boolean(claim.bidEndDate) || Boolean(claim.bidOpeningRequested)) &&
      !areDigitalBidsUnlockedForViewing(claim);
    const projectedBids = hideInvitedBiddersBeforeOpening
      ? claim.bids.filter(
          (b) =>
            isOwnSurveyorEntry(b.garageId) ||
            canSeeSurveyorBidForApproval(b.garageId)
        )
      : digitalBidsLocked
      ? claim.bids.map((b) => {
          const isOwnSurveyorBid =
            b.garageId === `surveyor:${user.id}` ||
            (b.garageId === 'bidder-surveyor' &&
              claim.assignedSurveyorId === user.id &&
              hasEffectiveRole(user.roles, 'Surveyor'));
          if (isOwnSurveyorBid || canSeeSurveyorBidForApproval(b.garageId)) {
            return b;
          }
          return {
            ...b,
            partsCostETB: 0,
            laborCostETB: 0,
            totalAmountETB: 0,
            notes: 'Hidden until all Bid Committee members approve digital bid opening.',
            surveyListQuotes: [],
            salvageItemsNote: undefined,
            contributionItemsNote: undefined,
            isMasked: true,
          };
        })
      : claim.bids;
    const projectedInvitedGarageIds = hideInvitedBiddersBeforeOpening
      ? (claim.invitedGarageIds || []).filter(
          (gid) =>
            isOwnSurveyorEntry(gid) || canSeeSurveyorBidForApproval(gid)
        )
      : claim.invitedGarageIds;
    const projectedSealedBidReceipts = hideInvitedBiddersBeforeOpening
      ? (claim.sealedBidReceipts || []).filter(
          (r) =>
            isOwnSurveyorEntry(r.garageId) ||
            canSeeSurveyorBidForApproval(r.garageId)
        )
      : claim.sealedBidReceipts;
    const hideLegacyTopLevelThirdParty =
      isRecoveryRestricted && claim.assessmentPartyType === 'Third Party';
    return {
      ...claim,
      invitedGarageIds: projectedInvitedGarageIds,
      ...(hideInvitedBiddersBeforeOpening
        ? {
            invitedBiddersHiddenBeforeOpening: true,
            sealedBidReceipts: projectedSealedBidReceipts,
          }
        : {}),
      bids: projectedBids,
      ...(digitalBidsLocked || hideInvitedBiddersBeforeOpening
        ? {
            bidAnalysis: undefined,
            bidAnalysisHistory: undefined,
            tenderAnalysis: undefined,
          }
        : {}),
      ...(canViewLogs
        ? isRecoveryRestricted ||
          hideInvitedBiddersBeforeOpening ||
          digitalBidsLocked
          ? {
              notifications: (claim.notifications || []).filter(
                (n) =>
                  (!isRecoveryRestricted || !isThirdPartyNotif(n)) &&
                  (!hideInvitedBiddersBeforeOpening ||
                    !isBidderRosterNotif(n)) &&
                  (!digitalBidsLocked || !isBidAmountNotif(n))
              ),
            }
          : {}
        : { notifications: [] }),
      ...(canViewAllBidsDeliveredAlert && !hideInvitedBiddersBeforeOpening
        ? {}
        : { allSealedBidsDelivered: undefined }),
      ...(isRecoveryRestricted && Array.isArray(claim.assessmentRequests)
        ? {
            assessmentRequests: claim.assessmentRequests.filter(
              (ar) => ar.partyType === 'Insured'
            ),
          }
        : isNonRecoverySurveyorOnly && Array.isArray(claim.assessmentRequests)
        ? {
            assessmentRequests: claim.assessmentRequests.filter(
              (ar) => ar.assignedSurveyorId === user.id
            ),
          }
        : {}),
      ...(hideLegacyTopLevelThirdParty
        ? {
            assessmentPartyType: undefined,
            assessmentRequestStatus: 'None' as const,
            assignedSurveyorId: undefined,
            assignedSurveyorUsername: undefined,
            assignedSurveyorName: undefined,
            preliminaryReport: undefined,
          }
        : {}),
      ...(isRecoveryRestricted && Array.isArray(claim.workOrders)
        ? {
            workOrders: claim.workOrders.filter(
              (wo) =>
                wo.assessmentPartyType !== 'Third Party' &&
                (!wo.assessmentRequestId ||
                  !thirdPartyRequestIds.has(wo.assessmentRequestId))
            ),
          }
        : {}),
      ...(isRecoveryRestricted &&
      Array.isArray(claim.clientAssessmentDispatches)
        ? {
            clientAssessmentDispatches: claim.clientAssessmentDispatches.filter(
              (d) =>
                d.partyType !== 'Third Party' &&
                (!d.assessmentRequestId ||
                  !thirdPartyRequestIds.has(d.assessmentRequestId))
            ),
          }
        : {}),
    };
  }

  syncBidEndDateArrivedNotifications(): void {
    const nowMs = Date.now();
    let changed = false;
    const timestamp = new Date(nowMs).toISOString();
    for (const claim of this.claims) {
      if ((claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint') {
        continue;
      }
      if ((claim.bidReturnMethod || 'Digital Form') !== 'Digital Form') {
        continue;
      }
      if (
        claim.bidInvitationStatus !== 'Open for Bids' ||
        !claim.bidEndDate ||
        claim.bidEndDateNotified ||
        !isBidEndDateReached(claim, nowMs)
      ) {
        continue;
      }
      if (areDigitalBidsUnlockedForViewing(claim, nowMs)) {
        claim.bidEndDateNotified = true;
        changed = true;
        continue;
      }
      const refLabel = claim.claimNumber || claim.referenceNumber;
      const committeeNames = claim.bidCommittee?.members?.length
        ? claim.bidCommittee.members.map((m) => m.fullName).join(', ')
        : 'Bid Committee (pending assignment)';
      claim.notifications.unshift({
        id: `notif-bid-end-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        channel: 'In-App',
        eventTitle: 'Bid End Date Arrived — Opening Approval Required',
        message: `Digital bidding period for claim ${refLabel} (${claim.form.plateNumber}) has ended. Notification sent to ${committeeNames} to approve opening before submitted digital bids can be viewed (${claim.bids.length} bid(s) submitted).`,
        timestamp,
        status: 'Delivered',
        recipientRole: 'Staff',
      });
      claim.bidEndDateNotified = true;
      changed = true;
    }
    if (changed) {
      this.persist();
    }
  }

  hasHeadOfficeSurveyScope(user: StoredUser): boolean {
    if (user.portalType !== 'staff') return false;
    const isHeadOrSupervisor =
      user.roles.includes('Surveyor Head') ||
      user.roles.includes('Surveyor Supervisor');
    if (!isHeadOrSupervisor) return false;
    return Boolean(user.crossBranchAccess) || this.isHeadOfficeBranch(user.branchId);
  }

  canAssignSurveyorForClaim(user: StoredUser, claimBranchId: string): boolean {
    if (user.portalType !== 'staff') return false;
    const isHead = user.roles.includes('Surveyor Head');
    const isSupervisor = user.roles.includes('Surveyor Supervisor');
    if (!isHead && !isSupervisor) return false;
    if (this.hasHeadOfficeSurveyScope(user)) return true;
    return this.hasBranchScopeAccess(user, claimBranchId);
  }

  canAcceptSealedBids(user: StoredUser): boolean {
    if (user.portalType !== 'staff') return false;
    if (this.isAdminUser(user)) return false;
    return user.roles.some((role) => {
      const entry = this.roleMatrix.find((r) => r.role === role);
      if (entry) {
        if (entry.userGroup === 'System Administration') return false;
        return typeof entry.acceptSealedBids === 'boolean'
          ? entry.acceptSealedBids
          : role === 'Secretary';
      }
      return role === 'Secretary';
    });
  }

  isSurveyorBidderId(bidderId: string): boolean {
    return bidderId === 'bidder-surveyor' || bidderId.startsWith('surveyor:');
  }

  getDefaultSurveyorBidderId(claim: ExtendedClaimRecord): string {
    return claim.assignedSurveyorId
      ? `surveyor:${claim.assignedSurveyorId}`
      : 'bidder-surveyor';
  }

  getActiveBidderMap(
    claim?: ExtendedClaimRecord
  ): Map<string, { name: string; isSurveyor: boolean }> {
    const map = new Map<string, { name: string; isSurveyor: boolean }>();

    for (const u of this.users) {
      if (u.portalType === 'garage' && u.status === 'Active' && u.garageId) {
        map.set(u.garageId, {
          name: u.garageName || u.fullName,
          isSurveyor: false,
        });
      }
      if (
        u.portalType === 'staff' &&
        u.status === 'Active' &&
        (u.roles.includes('Surveyor') ||
          u.roles.includes('Surveyor Supervisor') ||
          u.roles.includes('Surveyor Head'))
      ) {
        map.set(`surveyor:${u.id}`, {
          name: `Surveyor (${u.fullName})`,
          isSurveyor: true,
        });
      }
    }

    if (claim?.assignedSurveyorId && !map.has(`surveyor:${claim.assignedSurveyorId}`)) {
      map.set(`surveyor:${claim.assignedSurveyorId}`, {
        name: claim.assignedSurveyorName
          ? `Surveyor (${claim.assignedSurveyorName})`
          : 'Surveyor',
        isSurveyor: true,
      });
    }

    map.set('bidder-surveyor', {
      name: 'Surveyor',
      isSurveyor: true,
    });

    return map;
  }

  resolveBidderName(bidderId: string, claim?: ExtendedClaimRecord): string {
    const active = this.getActiveBidderMap(claim).get(bidderId);
    if (active) return active.name;

    if (bidderId === 'bidder-surveyor') {
      return 'Surveyor';
    }
    if (bidderId.startsWith('surveyor:')) {
      const uid = bidderId.slice('surveyor:'.length);
      const staff = this.users.find((u) => u.id === uid);
      if (staff) return `Surveyor (${staff.fullName})`;
      if (claim?.assignedSurveyorId === uid && claim.assignedSurveyorName) {
        return `Surveyor (${claim.assignedSurveyorName})`;
      }
    }

    const garage = this.users.find(
      (u) => u.portalType === 'garage' && u.garageId === bidderId
    );
    if (garage) return garage.garageName || garage.fullName;

    const prevReceipt = claim?.sealedBidReceipts?.find(
      (r) => r.garageId === bidderId
    );
    if (prevReceipt?.garageName) return prevReceipt.garageName;

    const existingBid = claim?.bids.find((b) => b.garageId === bidderId);
    if (existingBid?.garageName) return existingBid.garageName;

    return bidderId;
  }

  syncSealedBidReceipts(claim: ExtendedClaimRecord): void {
    if ((claim.bidReturnMethod || 'Digital Form') !== 'Sealed Box') {
      return;
    }
    const existingMap = new Map(
      (claim.sealedBidReceipts || []).map((r) => [r.garageId, r])
    );
    claim.sealedBidReceipts = (claim.invitedGarageIds || []).map((gid) => {
      const prev = existingMap.get(gid);
      const garageName = this.resolveBidderName(gid, claim) || prev?.garageName || gid;
      if (prev) {
        return {
          ...prev,
          garageName,
        };
      }
      return {
        garageId: gid,
        garageName,
        received: false,
      };
    });
  }

  areAllInvitedBidsSubmitted(claim: ExtendedClaimRecord): boolean {
    if (
      claim.bidInvitationStatus !== 'Open for Bids' ||
      (claim.invitedGarageIds || []).length === 0
    ) {
      return false;
    }
    const method = claim.bidReturnMethod || 'Digital Form';
    if (method === 'Sealed Box') {
      this.syncSealedBidReceipts(claim);
    }
    for (const gid of claim.invitedGarageIds) {
      const bid = claim.bids.find((b) => b.garageId === gid);
      const hasBid = Boolean(bid);
      if (method === 'Sealed Box') {
        const receipt = (claim.sealedBidReceipts || []).find(
          (r) => r.garageId === gid
        );
        if (!receipt?.received && !hasBid) {
          return false;
        }
      } else {
        if (!hasBid) {
          return false;
        }
        if (
          this.isSurveyorBidderId(gid) &&
          bid?.surveyorBidApprovalStatus &&
          bid.surveyorBidApprovalStatus !== 'Approved'
        ) {
          return false;
        }
      }
    }
    return true;
  }

  syncAllSealedBidsDeliveredNotification(
    claim: ExtendedClaimRecord,
    actor: Pick<StoredUser, 'username' | 'fullName' | 'roles'>,
    timestamp: string
  ): boolean {
    if (
      claim.bidInvitationStatus !== 'Open for Bids' ||
      (claim.invitedGarageIds || []).length === 0
    ) {
      if (
        claim.bidInvitationStatus === 'None' ||
        claim.bidInvitationStatus === 'Pending Approval'
      ) {
        delete claim.allSealedBidsDelivered;
      }
      return false;
    }

    const method = claim.bidReturnMethod || 'Digital Form';
    if (method === 'Sealed Box') {
      this.syncSealedBidReceipts(claim);
    }

    const totalCount = claim.invitedGarageIds.length;
    let deliveredCount = 0;

    for (const gid of claim.invitedGarageIds) {
      const hasBid = claim.bids.some((b) => b.garageId === gid);
      if (method === 'Sealed Box') {
        const receipt = (claim.sealedBidReceipts || []).find(
          (r) => r.garageId === gid
        );
        if (Boolean(receipt?.received) || hasBid) {
          deliveredCount += 1;
        }
      } else if (hasBid) {
        deliveredCount += 1;
      }
    }

    if (totalCount > 0 && deliveredCount === totalCount) {
      const refLabel = claim.claimNumber || claim.referenceNumber;
      const message =
        method === 'Sealed Box'
          ? `All ${totalCount} invited bidder(s) have delivered sealed bids for claim ${refLabel} (${claim.form.plateNumber}). Claim Adjuster, Claim Manager, Director, and Vice Director have been notified to acknowledge submissions and initiate Bid Committee selection.`
          : `All ${totalCount} invited bidder(s) have submitted digital bids for claim ${refLabel} (${claim.form.plateNumber}). Claim Adjuster has been notified to prepare the Bid Committee for Claim Manager approval and Bid Recorder selection.`;

      if (!claim.allSealedBidsDelivered?.allDelivered) {
        claim.allSealedBidsDelivered = {
          allDelivered: true,
          deliveredCount,
          totalInvitedCount: totalCount,
          deliveredAt: timestamp,
          lastDeliveredByName: actor.fullName,
          bidReturnMethod: method,
          notifiedRoles: ['Claim Adjuster', 'Claim Manager', 'Director', 'Vice Director'],
          message,
          acknowledgedByUserIds: [],
        };
        claim.notifications.unshift(
          {
            id: `notif-${Date.now()}-bids-client`,
            channel: 'In-App',
            eventTitle: 'All Bidders Are Submitted',
            message:
              method === 'Sealed Box'
                ? `All ${totalCount} invited garage bidders have submitted their sealed bids for Claim ${refLabel} (plate ${claim.form.plateNumber}). Your claim is proceeding to bid opening and analysis.`
                : `All ${totalCount} invited garage bidders have submitted their repair price bids for Claim ${refLabel} (plate ${claim.form.plateNumber}). Your claim is proceeding to bid analysis.`,
            timestamp,
            status: 'Delivered',
            recipientRole: 'Client',
            recipientRoles: ['Client'],
          },
          {
            id: `notif-${Date.now()}-bids-all`,
            channel: 'In-App',
            eventTitle:
              method === 'Sealed Box'
                ? 'All Sealed Bids Delivered — Ready for Acknowledgment & Bid Committee'
                : 'All Invited Bidders Submitted — Prepare Bid Committee',
            message,
            timestamp,
            status: 'Delivered',
            actionLabel:
              method === 'Sealed Box'
                ? 'Acknowledge & Select Bid Committee'
                : 'Prepare Bid Committee',
            recipientRole: 'Claim Adjuster',
            recipientRoles: ['Claim Adjuster', 'Staff'],
          }
        );
        this.addAudit(
          actor.username,
          actor.roles.join(', '),
          claim.form.branchId,
          method === 'Sealed Box' ? 'ALL_SEALED_BIDS_DELIVERED' : 'ALL_DIGITAL_BIDS_SUBMITTED',
          claim.referenceNumber,
          message
        );
        return true;
      }

      claim.allSealedBidsDelivered.deliveredCount = deliveredCount;
      claim.allSealedBidsDelivered.totalInvitedCount = totalCount;
      claim.allSealedBidsDelivered.bidReturnMethod = method;
      return false;
    }

    delete claim.allSealedBidsDelivered;
    return false;
  }

  appendBidAnalysisHistory(
    claim: ExtendedClaimRecord,
    entry: Omit<BidAnalysisHistoryEntry, 'id'>
  ): void {
    const history = claim.bidAnalysisHistory || [];
    history.unshift({
      id: `bah-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...entry,
    });
    claim.bidAnalysisHistory = history;
  }

  maintainBidAnalysisForClaim(
    claim: ExtendedClaimRecord,
    actor: Pick<StoredUser, 'id' | 'username' | 'fullName' | 'roles'>,
    timestamp: string
  ): void {
    const isJoint =
      (claim.assessmentType || claim.preliminaryReport?.assessmentType) === 'Joint';
    if (isJoint || claim.bids.length === 0) {
      return;
    }

    // Never resurrect or overwrite a bid analysis record that was explicitly removed by an authorized user
    if (claim.bidAnalysis?.status === 'Removed') {
      return;
    }

    const analysisRef =
      claim.bidAnalysis?.analysisRef ||
      `BA-${claim.claimNumber || claim.referenceNumber}`;
    let initializedNow = false;

    if (!claim.bidAnalysis) {
      claim.bidAnalysis = {
        analysisRef,
        status: 'Active',
        entries: [],
        createdAt: timestamp,
        lastAutoMaintainedAt: timestamp,
      };
      initializedNow = true;
      this.appendBidAnalysisHistory(claim, {
        timestamp,
        actionType: 'AUTO_INITIALIZED',
        actorUserId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.roles.join(', ') || 'System',
        reason: 'System automatically initialized Bid Analysis record upon bidder submission.',
        newValues: {
          analysisRef,
          status: 'Active',
        },
      });
    }

    const analysis = claim.bidAnalysis;
    analysis.lastAutoMaintainedAt = timestamp;

    // 1. Append new bidder entries ONLY when no entry exists yet for that bidder (including Removed entries).
    // Existing entries are NEVER automatically overwritten, modified, or deleted.
    for (const bid of claim.bids) {
      const existingEntry = analysis.entries.find(
        (e) => e.garageId === bid.garageId || e.bidId === bid.id
      );
      if (existingEntry) {
        continue;
      }
      const isSurveyor = this.isSurveyorBidderId(bid.garageId);
      const bidderName = this.resolveBidderName(bid.garageId, claim) || bid.garageName;
      const newEntry: BidAnalysisEntryRecord = {
        id: `bae-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        bidId: bid.id,
        garageId: bid.garageId,
        garageName: bidderName,
        isSurveyor,
        submissionChannel: bid.submissionChannel || claim.bidReturnMethod || 'Digital Form',
        partsCostETB: bid.partsCostETB,
        laborCostETB: bid.laborCostETB,
        totalAmountETB: bid.totalAmountETB,
        completionDays: bid.completionDays,
        status: 'Active',
        createdAt: timestamp,
        createdBySystem: true,
      };
      analysis.entries.push(newEntry);
      this.appendBidAnalysisHistory(claim, {
        timestamp,
        actionType: 'AUTO_ENTRY_ADDED',
        actorUserId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.roles.join(', ') || 'System',
        reason: `System automatically recorded new bid analysis entry for ${bidderName}.`,
        targetGarageId: bid.garageId,
        targetBidderName: bidderName,
        newValues: {
          partsCostETB: newEntry.partsCostETB,
          laborCostETB: newEntry.laborCostETB,
          totalAmountETB: newEntry.totalAmountETB,
          completionDays: newEntry.completionDays,
        },
      });
    }

    // 2. Fill only unset/missing derived metrics (rank, variances, lowest, benchmark, default summary)
    // without overwriting any already-saved values.
    const activeExternal = analysis.entries
      .filter((e) => e.status === 'Active' && !e.isSurveyor)
      .sort((a, b) =>
        a.totalAmountETB !== b.totalAmountETB
          ? a.totalAmountETB - b.totalAmountETB
          : a.completionDays - b.completionDays
      );
    const activeSurveyor = analysis.entries.find(
      (e) => e.status === 'Active' && e.isSurveyor
    );
    const lowestEntry = activeExternal[0];
    const lowestAmount = lowestEntry?.totalAmountETB;
    const benchmarkAmount = activeSurveyor?.totalAmountETB;

    const filledSummaryFields: Record<string, unknown> = {};
    if (analysis.lowestBidId === undefined && lowestEntry) {
      analysis.lowestBidId = lowestEntry.bidId;
      analysis.lowestGarageName = lowestEntry.garageName;
      analysis.lowestAmountETB = lowestEntry.totalAmountETB;
      filledSummaryFields.lowestGarageName = lowestEntry.garageName;
      filledSummaryFields.lowestAmountETB = lowestEntry.totalAmountETB;
    }
    if (analysis.surveyorBenchmarkBidId === undefined && activeSurveyor) {
      analysis.surveyorBenchmarkBidId = activeSurveyor.bidId;
      analysis.surveyorBenchmarkAmountETB = activeSurveyor.totalAmountETB;
      filledSummaryFields.surveyorBenchmarkAmountETB = activeSurveyor.totalAmountETB;
    }
    if (analysis.recommendedBidId === undefined && lowestEntry) {
      analysis.recommendedBidId = lowestEntry.bidId;
      analysis.recommendedGarageId = lowestEntry.garageId;
      analysis.recommendedGarageName = lowestEntry.garageName;
      filledSummaryFields.recommendedGarageName = lowestEntry.garageName;
    }
    if (analysis.evaluationSummary === undefined && analysis.entries.length > 0) {
      analysis.evaluationSummary = `Auto-maintained bid analysis across ${
        analysis.entries.filter((e) => e.status === 'Active').length
      } active bidder entry(ies)${
        lowestEntry
          ? `; lowest external quote ${lowestEntry.garageName} at ${lowestEntry.totalAmountETB.toLocaleString()} ETB`
          : ''
      }.`;
    }

    const rankById = new Map<string, number>();
    activeExternal.forEach((e, idx) => rankById.set(e.id, idx + 1));

    for (const entry of analysis.entries) {
      if (entry.status !== 'Active') continue;
      if (entry.rank === undefined && !entry.isSurveyor) {
        entry.rank = rankById.get(entry.id);
      }
      if (entry.varianceVsLowestETB === undefined && typeof lowestAmount === 'number') {
        entry.varianceVsLowestETB = entry.totalAmountETB - lowestAmount;
      }
      if (
        entry.variancePct === undefined &&
        typeof lowestAmount === 'number' &&
        lowestAmount > 0
      ) {
        entry.variancePct = Number(
          (((entry.totalAmountETB - lowestAmount) / lowestAmount) * 100).toFixed(2)
        );
      }
      if (
        entry.varianceVsBenchmarkETB === undefined &&
        typeof benchmarkAmount === 'number'
      ) {
        entry.varianceVsBenchmarkETB = entry.totalAmountETB - benchmarkAmount;
      }
    }

    if (!initializedNow && Object.keys(filledSummaryFields).length > 0) {
      this.appendBidAnalysisHistory(claim, {
        timestamp,
        actionType: 'AUTO_METRICS_FILLED',
        actorUserId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.roles.join(', ') || 'System',
        reason: 'System populated missing summary metrics without modifying existing values.',
        newValues: filledSummaryFields,
      });
    }

    // 3. Auto-initialize Tender Analysis only when unlocked and not yet present (never overwrite existing)
    if (
      claim.bidCommittee?.status === 'Approved' &&
      claim.sealedBidResult?.status === 'Approved' &&
      claim.sealedBidResult.unlockedForAnalysis &&
      !claim.tenderAnalysis &&
      lowestEntry
    ) {
      const taRef = `TA-${claim.claimNumber || claim.referenceNumber}`;
      claim.tenderAnalysis = {
        analysisRef: taRef,
        analysisDate: new Date().toISOString().slice(0, 10),
        preparedByUserId: 'system',
        preparedByName: 'System Auto-Managed',
        preparedAt: timestamp,
        recommendedBidId: analysis.recommendedBidId || lowestEntry.bidId,
        recommendedGarageId: analysis.recommendedGarageId || lowestEntry.garageId,
        recommendedGarageName: analysis.recommendedGarageName || lowestEntry.garageName,
        lowestBidId: analysis.lowestBidId || lowestEntry.bidId,
        lowestGarageName: analysis.lowestGarageName || lowestEntry.garageName,
        lowestAmountETB: analysis.lowestAmountETB ?? lowestEntry.totalAmountETB,
        ...(typeof analysis.surveyorBenchmarkAmountETB === 'number'
          ? {
              surveyorBenchmarkBidId: analysis.surveyorBenchmarkBidId,
              surveyorBenchmarkAmountETB: analysis.surveyorBenchmarkAmountETB,
            }
          : {}),
        evaluationSummary:
          analysis.evaluationSummary ||
          `Auto-generated tender analysis (${activeExternal.length} external bid(s) evaluated).`,
        ...(analysis.priceComparisonNote
          ? { priceComparisonNote: analysis.priceComparisonNote }
          : {}),
        ...(analysis.completionComparisonNote
          ? { completionComparisonNote: analysis.completionComparisonNote }
          : {}),
        committeeDecisionNote:
          analysis.committeeDecisionNote ||
          'System auto-generated initial Tender Analysis after all Bid Committee members approved the Sealed Bid Result.',
        status: 'Prepared',
        isAutoGenerated: true,
      };
      this.appendBidAnalysisHistory(claim, {
        timestamp,
        actionType: 'AUTO_INITIALIZED',
        actorUserId: 'system',
        actorName: 'System Auto-Managed',
        actorRole: 'System',
        reason: 'Auto-generated Tender Analysis upon unanimous Bid Committee approval.',
        targetField: 'tenderAnalysis',
        newValues: {
          analysisRef: taRef,
          recommendedGarageName: claim.tenderAnalysis.recommendedGarageName,
          lowestAmountETB: claim.tenderAnalysis.lowestAmountETB,
        },
      });
    }
  }

  hasAdminAccount(): boolean {
    return this.users.some((u) => this.isAdminUser(u));
  }

  getEnvAdminPasscode(): string {
    const raw = (process.env.MCMS_ADMIN_PASSCODE || '').trim();
    if (
      !raw ||
      raw === 'choose-a-strong-passcode' ||
      raw === 'MY_ADMIN_PASSCODE' ||
      raw === 'changeme'
    ) {
      return '';
    }
    return raw;
  }

  isBootstrapRequired(): boolean {
    return !this.getEnvAdminPasscode() && !this.installed && !this.hasAdminAccount();
  }

  toPublicUser(user: StoredUser): PortalUserPublic {
    const { passwordHash: _ignored, ...pub } = user;
    return pub;
  }

  addAudit(
    actorUsername: string,
    actorRole: string,
    branchId: string,
    action: string,
    targetRef: string,
    detail: string
  ) {
    this.auditLogs.unshift({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowEat(),
      actorUsername,
      actorRole,
      branchId,
      action,
      targetRef,
      detail,
    });
    if (this.auditLogs.length > 250) {
      this.auditLogs.length = 250;
    }
  }

  addLoginHistory(
    username: string,
    portalType: 'staff' | 'garage' | 'client',
    outcome: 'Success' | 'Denied' | 'Locked',
    reason: string
  ) {
    this.loginHistory.unshift({
      id: `login-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowEat(),
      username,
      portalType,
      outcome,
      reason,
    });
    if (this.loginHistory.length > 250) {
      this.loginHistory.length = 250;
    }
  }

  getIdPrefix(): string {
    return this.branding.idPrefix || DEFAULT_BRANDING_SETTINGS.idPrefix || 'EIC-';
  }

  validateBootstrapAdminInput(input: {
    companyName?: string;
    companyNameAmharic?: string;
    idPrefix?: string;
    username: string;
    title?: string;
    titleAmharic?: string;
    fullName: string;
    employeeId?: string;
    email?: string;
    branchId?: string;
    password: string;
    policeReportLogoDataUrl?: string;
    policeReportLogoLayout?: 'standard' | 'banner';
    policeReportHeaderAmharic?: string;
    policeReportTitleAmharic?: string;
    policeReportSubjectAmharic?: string;
    policeReportDefaultDepartment?: string;
    policeReportDefaultCity?: string;
    policeReportHeaderSubtitle?: string;
    policeReportAttachmentNote?: string;
    policeReportFormTitleAmharic?: string;
    includePoliceInvestigationForm?: boolean;
    policeReportAttachmentSource?: 'builtin_form' | 'uploaded_file';
    policeReportAttachmentFile?: PoliceReportAttachmentFile | null;
    requirePoliceReportBeforeAssessment?: boolean;
  }) {
    if (!this.isBootstrapRequired()) {
      throw new Error('Super Admin has already been created during first installation.');
    }
    const rawCompanyName =
      typeof input.companyName === 'string' ? input.companyName.trim() : '';
    if (input.companyName !== undefined && rawCompanyName.length > 0 && rawCompanyName.length < 2) {
      throw new Error('Company name must be at least 2 characters.');
    }
    if (rawCompanyName.length > 120) {
      throw new Error('Company name must not exceed 120 characters.');
    }
    const companyName = rawCompanyName || this.branding.organizationName || 'MCS';
    const idPrefix = normalizeIdPrefix(
      input.idPrefix,
      this.branding.idPrefix || DEFAULT_BRANDING_SETTINGS.idPrefix || 'EIC-'
    );

    const username = input.username.trim().toLowerCase();
    const title = (input.title || '').trim().slice(0, 60);
    const titleAmharic = (input.titleAmharic || '').trim().slice(0, 100);
    const fullName = input.fullName.trim() || 'Super Administrator';
    const employeeId = (input.employeeId || '').trim() || `${idPrefix}EMP-0001`;
    const email = (input.email || '').trim() || `${username}@eic.com.et`;
    const requestedBranchId = (input.branchId || '').trim();
    const matchedBranch = requestedBranchId
      ? this.branches.find((b) => b.id === requestedBranchId)
      : undefined;
    const branchId = matchedBranch?.id;
    const password = input.password;

    if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      throw new Error('Username must be at least 3 characters (letters, numbers, dots, underscores, or hyphens).');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    if (this.users.some((u) => u.username === username)) {
      throw new Error('Username already exists.');
    }

    const policeReportLogoDataUrl =
      input.policeReportLogoDataUrl !== undefined
        ? sanitizeLogoUrl(input.policeReportLogoDataUrl)
        : this.branding.policeReportLogoDataUrl || '';
    const policeReportAttachmentFile =
      input.policeReportAttachmentFile === null
        ? undefined
        : input.policeReportAttachmentFile !== undefined
        ? sanitizePoliceAttachmentFile(input.policeReportAttachmentFile)
        : this.branding.policeReportAttachmentFile;

    return {
      companyName,
      idPrefix,
      username,
      title,
      titleAmharic,
      fullName,
      employeeId,
      email,
      branchId,
      password,
      policeReportLogoDataUrl,
      policeReportAttachmentFile,
    };
  }

  bootstrapAdmin(input: {
    companyName?: string;
    companyNameAmharic?: string;
    idPrefix?: string;
    username: string;
    title?: string;
    titleAmharic?: string;
    fullName: string;
    employeeId?: string;
    email?: string;
    branchId?: string;
    password: string;
    policeReportLogoDataUrl?: string;
    policeReportLogoLayout?: 'standard' | 'banner';
    policeReportHeaderAmharic?: string;
    policeReportTitleAmharic?: string;
    policeReportSubjectAmharic?: string;
    policeReportDefaultDepartment?: string;
    policeReportDefaultCity?: string;
    policeReportHeaderSubtitle?: string;
    policeReportAttachmentNote?: string;
    policeReportFormTitleAmharic?: string;
    includePoliceInvestigationForm?: boolean;
    policeReportAttachmentSource?: 'builtin_form' | 'uploaded_file';
    policeReportAttachmentFile?: PoliceReportAttachmentFile | null;
    requirePoliceReportBeforeAssessment?: boolean;
  }): StoredUser {
    const validated = this.validateBootstrapAdminInput(input);
    const {
      companyName,
      idPrefix,
      username,
      title,
      titleAmharic,
      fullName,
      employeeId,
      email,
      branchId,
      password,
      policeReportLogoDataUrl,
      policeReportAttachmentFile,
    } = validated;

    const timestamp = nowEat();
    const adminUser: StoredUser = {
      id: `usr-superadmin-${Date.now()}`,
      employeeId,
      ...(title ? { title } : {}),
      ...(titleAmharic ? { titleAmharic } : {}),
      fullName,
      username,
      email,
      phone: '+251 11 551 2400',
      department: 'Executive Governance & IT',
      userGroup: 'System Administration',
      roles: ['Super Admin'],
      ...(branchId ? { branchId } : {}),
      crossBranchAccess: true,
      reportingManager: 'Chief Executive Officer',
      status: 'Active',
      portalType: 'staff',
      createdAt: timestamp,
      lastLoginAt: timestamp,
      passwordHash: hashPassword(password),
    };

    const policeReportHeaderAmharic =
      typeof input.policeReportHeaderAmharic === 'string'
        ? input.policeReportHeaderAmharic.trim().slice(0, 160)
        : this.branding.policeReportHeaderAmharic || '';
    const policeReportTitleAmharic =
      typeof input.policeReportTitleAmharic === 'string' &&
      input.policeReportTitleAmharic.trim()
        ? input.policeReportTitleAmharic.trim().slice(0, 160)
        : this.branding.policeReportTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.policeReportTitleAmharic;
    const policeReportSubjectAmharic =
      typeof input.policeReportSubjectAmharic === 'string' &&
      input.policeReportSubjectAmharic.trim()
        ? input.policeReportSubjectAmharic.trim().slice(0, 200)
        : this.branding.policeReportSubjectAmharic ||
          DEFAULT_BRANDING_SETTINGS.policeReportSubjectAmharic;
    const policeReportDefaultDepartment =
      typeof input.policeReportDefaultDepartment === 'string' &&
      input.policeReportDefaultDepartment.trim()
        ? input.policeReportDefaultDepartment.trim().slice(0, 160)
        : this.branding.policeReportDefaultDepartment ||
          DEFAULT_BRANDING_SETTINGS.policeReportDefaultDepartment;
    const policeReportDefaultCity =
      typeof input.policeReportDefaultCity === 'string' &&
      input.policeReportDefaultCity.trim()
        ? input.policeReportDefaultCity.trim().slice(0, 100)
        : this.branding.policeReportDefaultCity ||
          DEFAULT_BRANDING_SETTINGS.policeReportDefaultCity;
    const policeReportHeaderSubtitle =
      typeof input.policeReportHeaderSubtitle === 'string'
        ? input.policeReportHeaderSubtitle.trim().slice(0, 240)
        : this.branding.policeReportHeaderSubtitle || '';
    const policeReportLogoLayout: 'standard' | 'banner' =
      input.policeReportLogoLayout === 'banner' ? 'banner' : 'standard';
    const policeReportAttachmentNote =
      typeof input.policeReportAttachmentNote === 'string'
        ? input.policeReportAttachmentNote.trim().slice(0, 200)
        : this.branding.policeReportAttachmentNote ||
          DEFAULT_BRANDING_SETTINGS.policeReportAttachmentNote;
    const policeReportFormTitleAmharic =
      typeof input.policeReportFormTitleAmharic === 'string' &&
      input.policeReportFormTitleAmharic.trim()
        ? input.policeReportFormTitleAmharic.trim().slice(0, 160)
        : this.branding.policeReportFormTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.policeReportFormTitleAmharic;
    const includePoliceInvestigationForm =
      typeof input.includePoliceInvestigationForm === 'boolean'
        ? input.includePoliceInvestigationForm
        : this.branding.includePoliceInvestigationForm !== false;
    const policeReportAttachmentSource: 'builtin_form' | 'uploaded_file' =
      input.policeReportAttachmentSource === 'uploaded_file'
        ? 'uploaded_file'
        : input.policeReportAttachmentSource === 'builtin_form'
        ? 'builtin_form'
        : policeReportAttachmentFile
        ? 'uploaded_file'
        : this.branding.policeReportAttachmentSource || 'builtin_form';
    const requirePoliceReportBeforeAssessment =
      typeof input.requirePoliceReportBeforeAssessment === 'boolean'
        ? input.requirePoliceReportBeforeAssessment
        : this.branding.requirePoliceReportBeforeAssessment !== false;

    const companyNameAmharic =
      typeof input.companyNameAmharic === 'string' && input.companyNameAmharic.trim()
        ? input.companyNameAmharic.trim().slice(0, 160)
        : policeReportHeaderAmharic || this.branding.organizationNameAmharic || '';

    this.branding = {
      ...this.branding,
      organizationName: companyName,
      organizationNameAmharic: companyNameAmharic,
      organizationShortName: companyName,
      idPrefix,
      logoAlt: `${companyName} logo`,
      policeReportLogoDataUrl,
      policeReportLogoLayout,
      policeReportHeaderAmharic,
      policeReportTitleAmharic,
      policeReportSubjectAmharic,
      policeReportDefaultDepartment,
      policeReportDefaultCity,
      policeReportHeaderSubtitle,
      policeReportAttachmentNote,
      policeReportFormTitleAmharic,
      includePoliceInvestigationForm,
      policeReportAttachmentSource,
      ...(policeReportAttachmentFile ? { policeReportAttachmentFile } : {}),
      requirePoliceReportBeforeAssessment,
      footerHeadline: companyName,
      footerCopyright: `© ${new Date().getFullYear()} ${companyName}. Motor Claim Management System.`,
      updatedAt: timestamp,
      updatedBy: username,
    };

    this.users.push(adminUser);
    this.installed = true;
    this.installedAt = timestamp;
    this.primaryBranchId = branchId || '';

    this.addAudit(
      username,
      'Super Admin',
      branchId || 'system-wide',
      'FIRST_INSTALL_SUPER_ADMIN_CREATED',
      username,
      branchId
        ? `System installed for "${companyName}" (prefix "${idPrefix}") and initial Super Admin "${fullName}" created for branch ${branchId}.`
        : `System installed for "${companyName}" (prefix "${idPrefix}") and initial Super Admin "${fullName}" created (system-wide, prior to branch setup).`
    );
    this.addLoginHistory(username, 'staff', 'Success', 'First installation Super Admin account created.');

    this.persist();
    return adminUser;
  }

  private seedDemoWorkspace(demoPassword: string, adminUsername: string): void {
    const timestamp = nowEat();
    const idPrefix = this.getIdPrefix();
    const passwordHash = hashPassword(demoPassword);

    const demoBranches: BranchInfo[] = [
      {
        id: 'head-office',
        code: 'HO-01',
        name: 'Head Office',
        amharicName: 'ዋና መሥሪያ ቤት',
        region: 'Addis Ababa',
        address: 'Ras Abebe Aregay Street, Addis Ababa',
        phone: '+251 11 551 2400',
        fax: '+251 11 551 7499',
        email: 'headoffice@mcms.local',
        adjusterDesk: 'Executive Claims Desk',
        hours: 'Mon-Fri 08:00-17:00',
      },
      {
        id: 'addis-district-1',
        code: 'AA-D1',
        name: 'Addis Ababa District 1',
        amharicName: 'አዲስ አበባ ዲስትሪክት 1',
        region: 'Addis Ababa',
        parentBranchId: 'head-office',
        address: 'Mexico Square, Addis Ababa',
        phone: '+251 11 552 3100',
        email: 'district1@mcms.local',
        adjusterDesk: 'District 1 Claims Desk',
        hours: 'Mon-Fri 08:00-17:00',
      },
      {
        id: 'bole-sub-branch',
        code: 'AA-BOL',
        name: 'Bole Sub-Branch',
        amharicName: 'ቦሌ ንዑስ ቅርንጫፍ',
        region: 'Addis Ababa',
        parentBranchId: 'addis-district-1',
        address: 'Bole Medhanialem Road, Addis Ababa',
        phone: '+251 11 661 4200',
        email: 'bole@mcms.local',
        adjusterDesk: 'Bole Claims Desk',
        hours: 'Mon-Fri 08:00-17:00',
      },
      {
        id: 'adama-branch',
        code: 'REG-ADM',
        name: 'Adama Regional Branch',
        amharicName: 'አዳማ ክልላዊ ቅርንጫፍ',
        region: 'Regional',
        parentBranchId: 'head-office',
        address: 'Adama Main Avenue, Oromia',
        phone: '+251 22 111 4500',
        email: 'adama@mcms.local',
        adjusterDesk: 'Adama Claims Desk',
        hours: 'Mon-Fri 08:00-17:00',
      },
    ];

    this.branches.push(...demoBranches);
    if (!this.primaryBranchId) {
      this.primaryBranchId = 'head-office';
    }

    const demoStaffSpecs: Array<{
      id: string;
      employeeSuffix: string;
      title?: string;
      titleAmharic?: string;
      fullName: string;
      username: string;
      department: string;
      userGroup: UserGroup;
      roles: StaffRole[];
      branchId: string;
      crossBranchAccess: boolean;
      reportingManager: string;
    }> = [
      {
        id: 'usr-demo-manager',
        employeeSuffix: 'EMP-0101',
        title: 'Claim Manager',
        titleAmharic: 'የካሳ ክፍል ኃላፊ',
        fullName: 'Dawit Mekonnen',
        username: 'manager',
        department: 'Claims Management',
        userGroup: 'Operational',
        roles: ['Claim Manager'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Director of Claims',
      },
      {
        id: 'usr-demo-adjuster',
        employeeSuffix: 'EMP-0102',
        title: 'Senior Claim Adjuster',
        titleAmharic: 'ከፍተኛ የካሳ ባለሙያ',
        fullName: 'Selamawit Tadesse',
        username: 'adjuster',
        department: 'Claims Assessment',
        userGroup: 'Operational',
        roles: ['Claim Adjuster'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Claim Manager',
      },
      {
        id: 'usr-demo-underwriter',
        employeeSuffix: 'EMP-0103',
        title: 'Underwriting Officer',
        titleAmharic: 'የመድን ውል ባለሙያ',
        fullName: 'Bereket Alemu',
        username: 'underwriter',
        department: 'Motor Underwriting',
        userGroup: 'Operational',
        roles: ['Underwriter'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Underwriting Manager',
      },
      {
        id: 'usr-demo-branchsupervisor',
        employeeSuffix: 'EMP-0111',
        title: 'Branch Supervisor',
        titleAmharic: 'የቅርንጫፍ ተቆጣጣሪ',
        fullName: 'Abebe Tadesse',
        username: 'branchsupervisor',
        department: 'Branch Supervision & Claims',
        userGroup: 'Operational',
        roles: ['Branch Supervisor'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Claim Manager',
      },
      {
        id: 'usr-demo-surveyorhead',
        employeeSuffix: 'EMP-0104',
        title: 'Head of Technical Survey',
        titleAmharic: 'የቴክኒክ ሰርቬይ ኃላፊ',
        fullName: 'Eng. Yonas Girma',
        username: 'surveyorhead',
        department: 'Technical Engineering',
        userGroup: 'Technical',
        roles: ['Surveyor Head'],
        branchId: 'head-office',
        crossBranchAccess: true,
        reportingManager: 'Director of Claims',
      },
      {
        id: 'usr-demo-surveyorsupervisor',
        employeeSuffix: 'EMP-0112',
        title: 'Surveyor Supervisor',
        titleAmharic: 'የሰርቬየር ተቆጣጣሪ',
        fullName: 'Samuel Kassahun',
        username: 'surveyorsupervisor',
        department: 'Technical Inspection',
        userGroup: 'Technical',
        roles: ['Surveyor Supervisor'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Surveyor Head',
      },
      {
        id: 'usr-demo-surveyor',
        employeeSuffix: 'EMP-0105',
        title: 'Technical Surveyor',
        titleAmharic: 'የቴክኒክ ሰርቬየር',
        fullName: 'Hanna Bekele',
        username: 'surveyor',
        department: 'Technical Inspection',
        userGroup: 'Technical',
        roles: ['Surveyor'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Surveyor Head',
      },
      {
        id: 'usr-demo-nontech',
        employeeSuffix: 'EMP-0106',
        title: 'Non-Technical Manager',
        titleAmharic: 'የሎጂስቲክስ እና ርክክብ ኃላፊ',
        fullName: 'Mulugeta Kebede',
        username: 'nontech',
        department: 'Fleet & Recovery Logistics',
        userGroup: 'Non-Technical',
        roles: ['Non-Technical Manager'],
        branchId: 'head-office',
        crossBranchAccess: true,
        reportingManager: 'Director of Claims',
      },
      {
        id: 'usr-demo-handover',
        employeeSuffix: 'EMP-0107',
        title: 'Handover Officer',
        titleAmharic: 'የተሽከርካሪ ርክክብ ባለሙያ',
        fullName: 'Tigist Haile',
        username: 'handover',
        department: 'Vehicle Custody & Handover',
        userGroup: 'Non-Technical',
        roles: ['Handover Officer'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Non-Technical Manager',
      },
      {
        id: 'usr-demo-tower',
        employeeSuffix: 'EMP-0108',
        title: 'Towing Supervisor',
        titleAmharic: 'የተሽከርካሪ መጎተቻ ተቆጣጣሪ',
        fullName: 'Robel Tesfaye',
        username: 'tower',
        department: 'Towing & Recovery Dispatch',
        userGroup: 'Non-Technical',
        roles: ['Tower Supervisor'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Non-Technical Manager',
      },
      {
        id: 'usr-demo-secretary',
        employeeSuffix: 'EMP-0109',
        title: 'Bid Committee Secretary',
        titleAmharic: 'የጨረታ ኮሚቴ ጸሐፊ',
        fullName: 'Rahel Desta',
        username: 'secretary',
        department: 'Bid Secretariat',
        userGroup: 'Operational',
        roles: ['Secretary'],
        branchId: 'addis-district-1',
        crossBranchAccess: false,
        reportingManager: 'Claim Manager',
      },
      {
        id: 'usr-demo-auditor',
        employeeSuffix: 'EMP-0110',
        title: 'Internal Auditor',
        titleAmharic: 'የውስጥ ኦዲተር',
        fullName: 'Solomon Hailu',
        username: 'auditor',
        department: 'Internal Audit & Compliance',
        userGroup: 'Operational',
        roles: ['Auditor'],
        branchId: 'head-office',
        crossBranchAccess: true,
        reportingManager: 'Chief Executive Officer',
      },
      {
        id: 'usr-demo-investigator',
        employeeSuffix: 'EMP-0111',
        title: 'Accident Investigator',
        titleAmharic: 'የአደጋ መርማሪ',
        fullName: 'Daniel Worku',
        username: 'investigator',
        department: 'Claims Investigation Unit',
        userGroup: 'Operational',
        roles: ['Investigator'],
        branchId: 'addis-district-1',
        crossBranchAccess: true,
        reportingManager: 'Claim Manager',
      },
    ];

    for (const spec of demoStaffSpecs) {
      if (
        spec.username === adminUsername ||
        this.users.some((u) => u.username === spec.username)
      ) {
        continue;
      }
      this.users.push({
        id: spec.id,
        employeeId: `${idPrefix}${spec.employeeSuffix}`,
        ...(spec.title ? { title: spec.title } : {}),
        ...(spec.titleAmharic ? { titleAmharic: spec.titleAmharic } : {}),
        fullName: spec.fullName,
        username: spec.username,
        email: `${spec.username}@mcms.local`,
        phone: '+251 91 100 2000',
        department: spec.department,
        userGroup: spec.userGroup,
        roles: spec.roles,
        branchId: spec.branchId,
        crossBranchAccess: spec.crossBranchAccess,
        reportingManager: spec.reportingManager,
        status: 'Active',
        portalType: 'staff',
        createdAt: timestamp,
        passwordHash,
      });
    }

    const demoGarages: Array<{
      id: string;
      garageId: string;
      garageName: string;
      username: string;
      tradeLicenseNo: string;
      vehicleTypeServiced: VehicleTypeServiced;
      garageLocation: string;
      garageAddress: string;
      phone: string;
      isDealer: boolean;
    }> = [
      {
        id: 'usr-demo-garage1',
        garageId: 'garage-autocare-01',
        garageName: 'AutoCare Ethiopia Garage',
        username: 'garage1',
        tradeLicenseNo: 'GAR-1042',
        vehicleTypeServiced: 'Both Heavy and Light Vehicles',
        garageLocation: 'Bole, Addis Ababa',
        garageAddress: 'Bole Rwanda Street, Block 14',
        phone: '+251 11 662 8890',
        isDealer: false,
      },
      {
        id: 'usr-demo-garage2',
        garageId: 'garage-abyssinia-02',
        garageName: 'Abyssinia Precision Motors',
        username: 'garage2',
        tradeLicenseNo: 'GAR-2085',
        vehicleTypeServiced: 'Light Vehicles',
        garageLocation: 'Kality, Addis Ababa',
        garageAddress: 'Kality Ring Road Industrial Zone',
        phone: '+251 11 439 7711',
        isDealer: true,
      },
    ];

    for (const gar of demoGarages) {
      if (
        gar.username === adminUsername ||
        this.users.some((u) => u.username === gar.username)
      ) {
        continue;
      }
      this.users.push({
        id: gar.id,
        employeeId: gar.tradeLicenseNo,
        fullName: gar.garageName,
        username: gar.username,
        email: `${gar.username}@garages.mcms.local`,
        phone: gar.phone,
        department: 'Authorized Repair Network',
        userGroup: 'External Garage',
        roles: ['Garage Partner'],
        crossBranchAccess: false,
        reportingManager: 'Garage Supervisor',
        status: 'Active',
        portalType: 'garage',
        garageId: gar.garageId,
        garageName: gar.garageName,
        tradeLicenseNo: gar.tradeLicenseNo,
        vehicleTypeServiced: gar.vehicleTypeServiced,
        garageLocation: gar.garageLocation,
        garageAddress: gar.garageAddress,
        isDealer: gar.isDealer,
        createdAt: timestamp,
        passwordHash,
      });
    }

    const sampleForms: ClaimNotificationFormData[] = [
      {
        branchId: 'addis-district-1',
        notificationDate: '2026-12-01',
        policyNo: 'POL-AA-2026-1042',
        renewalDate: '2027-06-30',
        insuredName: 'Abebe Bikila Logistics PLC',
        insuredAddress: 'Kirkos Sub-City, Woreda 04, Addis Ababa',
        insuredPhone: '+251 91 124 5678',
        insuredEmail: 'claims@abebelogistics.et',
        insuredOccupation: 'Transport & Logistics',
        vehicleMake: 'Toyota Corolla',
        vehicleYear: '2021',
        plateNumber: 'AA-2-B48219',
        engineCC: '1800',
        purposeOfUse: 'Commercial Business Use',
        carryingCapacityAndType: '5 Passengers Sedan',
        drivableStatus: 'drivable',
        towingDestination: '',
        driverName: 'Samuel Tilahun',
        driverPhone: '+251 91 198 3344',
        driverAddress: 'Lideta Sub-City, Addis Ababa',
        driverOccupation: 'Company Driver',
        driverAge: '34',
        licenseNo: 'AA-DL-994821',
        licenseGrade: 'Auto',
        licenseExpiryDate: '2028-04-15',
        accidentDate: '2026-11-30',
        accidentTime: '14:20',
        accidentPlace: 'Mexico Square Roundabout, Addis Ababa',
        vehicleSpeedKmh: '35',
        distanceFromNearSide: '2.5m',
        hornSounded: 'yes',
        insuredInVehicle: 'no',
        accidentDescription:
          'Third-party minibus changed lanes abruptly near the roundabout, causing front-left bumper and fender impact.',
        otherPartyOwnerDriver: 'Kassa Transport / Plate AA-3-11204',
        responsibleOpinion: 'Other party failed to yield when merging lanes.',
        hasOtherInsuredPolicy: 'yes',
        otherInsuredPolicyDetails: 'Comprehensive Motor Policy Active',
        hasOtherDriverPolicy: 'no',
        otherDriverPolicyDetails: '',
        policeParticularsTaken: 'yes',
        policeStation: 'Kirkos Traffic Police Division',
        policeOfficerName: 'Insp. Fikadu Lemma',
        policeOfficerId: 'TP-4412',
        inVehicleWitnesses: 'None',
        independentWitnesses: 'Girma Bekele (+251 91 211 9088)',
        noWitnessReason: '',
        damageToOwnVehicle: 'Front-left bumper, left headlamp assembly, and fender dent.',
        damageToThirdParty: 'Minor right-side door scratch on minibus.',
        injuriesDetails: 'No bodily injuries reported.',
        evidenceFiles: [],
        declarationAccepted: true,
        driverSignatureName: 'Samuel Tilahun',
        insuredSignatureName: 'Abebe Bikila Logistics PLC',
        declarationDate: '2026-12-01',
      },
      {
        branchId: 'bole-sub-branch',
        notificationDate: '2026-12-02',
        policyNo: 'POL-BOL-2026-3318',
        renewalDate: '2027-09-15',
        insuredName: 'Nile Horizon Trading SC',
        insuredAddress: 'Bole Sub-City, Woreda 03, Addis Ababa',
        insuredPhone: '+251 91 155 7890',
        insuredEmail: 'fleet@nilehorizon.et',
        insuredOccupation: 'Wholesale Distribution',
        vehicleMake: 'Isuzu FSR',
        vehicleYear: '2020',
        plateNumber: 'ET-3-71904',
        engineCC: '7790',
        purposeOfUse: 'Cargo & Goods Transport',
        carryingCapacityAndType: '7.5 Ton Cargo Truck',
        drivableStatus: 'non_drivable',
        towingDestination: 'Branch Custody / Approved Garage',
        driverName: 'Daniel Worku',
        driverPhone: '+251 91 344 1122',
        driverAddress: 'Bole Bulbula, Addis Ababa',
        driverOccupation: 'Heavy Truck Driver',
        driverAge: '39',
        licenseNo: 'ET-H3-552190',
        licenseGrade: 'Hizb 3 / Derek 3',
        licenseExpiryDate: '2028-10-01',
        accidentDate: '2026-12-02',
        accidentTime: '09:45',
        accidentPlace: 'Bole Cargo Terminal Ring Road Junction',
        vehicleSpeedKmh: '40',
        distanceFromNearSide: '1.8m',
        hornSounded: 'yes',
        insuredInVehicle: 'no',
        accidentDescription:
          'Truck swerved to avoid a stalled trailer and struck the concrete median, damaging radiator and front axle.',
        otherPartyOwnerDriver: 'Single-vehicle median impact (no third-party collision)',
        responsibleOpinion: 'Road obstruction forced sudden evasive maneuver.',
        hasOtherInsuredPolicy: 'no',
        otherInsuredPolicyDetails: '',
        hasOtherDriverPolicy: 'no',
        otherDriverPolicyDetails: '',
        policeParticularsTaken: 'yes',
        policeStation: 'Bole Traffic Police Division',
        policeOfficerName: 'Sgt. Mesfin Tadesse',
        policeOfficerId: 'TP-7831',
        inVehicleWitnesses: 'Assistant Driver: Dawit Assefa',
        independentWitnesses: 'Terminal Security Officer',
        noWitnessReason: '',
        damageToOwnVehicle: 'Radiator assembly, front grille, front axle alignment, and oil sump.',
        damageToThirdParty: 'None',
        injuriesDetails: 'No injuries; vehicle requires flatbed towing.',
        evidenceFiles: [],
        declarationAccepted: true,
        driverSignatureName: 'Daniel Worku',
        insuredSignatureName: 'Nile Horizon Trading SC',
        declarationDate: '2026-12-02',
      },
    ];

    for (const sampleForm of sampleForms) {
      this.submitPublicClaim(sampleForm);
    }

    this.addAudit(
      adminUsername,
      'Super Admin',
      'system-wide',
      'DEMO_WORKSPACE_SEEDED',
      'MOCK-SEED',
      `Seeded ${demoBranches.length} sample branches, ${demoStaffSpecs.length} staff roles, ${demoGarages.length} garages, and ${sampleForms.length} demo claims.`
    );
    this.persist();
  }

  async connectAndBootstrapAdmin(
    adminInput: {
      companyName?: string;
      companyNameAmharic?: string;
      idPrefix?: string;
      username: string;
      title?: string;
      titleAmharic?: string;
      fullName: string;
      employeeId?: string;
      email?: string;
      branchId?: string;
      password: string;
      policeReportLogoDataUrl?: string;
      policeReportLogoLayout?: 'standard' | 'banner';
      policeReportHeaderAmharic?: string;
      policeReportTitleAmharic?: string;
      policeReportSubjectAmharic?: string;
      policeReportDefaultDepartment?: string;
      policeReportDefaultCity?: string;
      policeReportHeaderSubtitle?: string;
      policeReportAttachmentNote?: string;
      policeReportFormTitleAmharic?: string;
      includePoliceInvestigationForm?: boolean;
      policeReportAttachmentSource?: 'builtin_form' | 'uploaded_file';
      policeReportAttachmentFile?: PoliceReportAttachmentFile | null;
      requirePoliceReportBeforeAssessment?: boolean;
    },
    postgresInput?: PostgresConnectionInput,
    seedDemoData = false
  ): Promise<
    | { restoredExisting: true }
    | { restoredExisting: false; admin: StoredUser }
  > {
    this.validateBootstrapAdminInput(adminInput);
    const hadActivePg = this.pgActive;

    if (!this.pgActive && postgresInput) {
      const connRes = await this.connectPostgresForInstall(postgresInput);
      if (connRes.restoredExisting) {
        return { restoredExisting: true };
      }
    }

    const prevSnapshot = this.buildSnapshot();
    const admin = this.bootstrapAdmin(adminInput);
    if (seedDemoData && this.branches.length === 0 && this.claims.length === 0) {
      this.seedDemoWorkspace(adminInput.password, admin.username);
    }
    try {
      await this.flush();
      return { restoredExisting: false, admin };
    } catch (err) {
      this.installed = prevSnapshot.installed;
      this.installedAt = prevSnapshot.installedAt;
      this.primaryBranchId = prevSnapshot.primaryBranchId;
      if (prevSnapshot.branding) {
        this.branding = prevSnapshot.branding;
      }
      this.branches = prevSnapshot.branches || [];
      this.users = prevSnapshot.users;
      this.claims = prevSnapshot.claims || [];
      this.auditLogs = prevSnapshot.auditLogs;
      this.loginHistory = prevSnapshot.loginHistory;
      this.clientKeyHashes = new Map(prevSnapshot.clientKeyHashes || []);
      if (!hadActivePg) {
        const failedPool = this.pgPool;
        this.pgPool = null;
        this.pgActive = false;
        if (failedPool) {
          await failedPool.end().catch(() => {});
          if (global._mcmsPgPool === failedPool) {
            global._mcmsPgPool = undefined;
          }
        }
      }
      throw err;
    }
  }

  ensureEnvAdminUser(passcode: string): StoredUser {
    let admin = this.users.find(
      (u) =>
        (u.username === 'superadmin' || u.username === 'sysadmin') &&
        this.isAdminUser(u)
    );
    if (!admin) {
      admin = {
        id: 'usr-env-superadmin',
        employeeId: `${this.getIdPrefix()}EMP-0001`,
        fullName: 'Super Administrator',
        username: 'superadmin',
        email: 'superadmin@eic.com.et',
        phone: '+251 11 551 2400',
        department: 'System Administration',
        userGroup: 'System Administration',
        roles: ['Super Admin'],
        crossBranchAccess: true,
        reportingManager: 'Executive Management',
        status: 'Active',
        portalType: 'staff',
        createdAt: nowEat(),
        passwordHash: hashPassword(passcode),
      };
      this.users.push(admin);
      this.installed = true;
      this.installedAt = this.installedAt || nowEat();
      this.persist();
    }
    return admin;
  }

  updateBranding(
    actor: StoredUser,
    patch: Partial<SiteBrandingSettings> & {
      policeReportAttachmentFile?: PoliceReportAttachmentFile | null;
    }
  ): SiteBrandingSettings {
    const organizationName =
      typeof patch.organizationName === 'string' && patch.organizationName.trim()
        ? patch.organizationName.trim()
        : this.branding.organizationName;
    const organizationNameAmharic =
      typeof patch.organizationNameAmharic === 'string'
        ? patch.organizationNameAmharic.trim().slice(0, 160)
        : this.branding.organizationNameAmharic || '';
    const organizationShortName =
      typeof patch.organizationShortName === 'string' && patch.organizationShortName.trim()
        ? patch.organizationShortName.trim()
        : this.branding.organizationShortName;
    const idPrefix =
      patch.idPrefix !== undefined
        ? normalizeIdPrefix(patch.idPrefix, this.getIdPrefix())
        : this.getIdPrefix();
    const logoDataUrl =
      patch.logoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.logoDataUrl)
        : this.branding.logoDataUrl;
    const logoAlt =
      typeof patch.logoAlt === 'string'
        ? patch.logoAlt.trim() || `${organizationName} logo`
        : this.branding.logoAlt;
    const policeReportLogoDataUrl =
      patch.policeReportLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.policeReportLogoDataUrl)
        : this.branding.policeReportLogoDataUrl || '';
    const policeReportLogoLayout: 'standard' | 'banner' =
      patch.policeReportLogoLayout === 'banner'
        ? 'banner'
        : patch.policeReportLogoLayout === 'standard'
        ? 'standard'
        : this.branding.policeReportLogoLayout === 'banner'
        ? 'banner'
        : 'standard';
    const policeReportHeaderAmharic =
      typeof patch.policeReportHeaderAmharic === 'string'
        ? patch.policeReportHeaderAmharic.trim().slice(0, 160)
        : this.branding.policeReportHeaderAmharic || '';
    const policeReportDistrictAmharic =
      typeof patch.policeReportDistrictAmharic === 'string'
        ? patch.policeReportDistrictAmharic.trim().slice(0, 160)
        : this.branding.policeReportDistrictAmharic || '';
    const policeReportTitleAmharic =
      typeof patch.policeReportTitleAmharic === 'string'
        ? (patch.policeReportTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policeReportTitleAmharic)
        : this.branding.policeReportTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.policeReportTitleAmharic;
    const policeReportSubjectAmharic =
      typeof patch.policeReportSubjectAmharic === 'string'
        ? (patch.policeReportSubjectAmharic.trim().slice(0, 200) ||
            DEFAULT_BRANDING_SETTINGS.policeReportSubjectAmharic)
        : this.branding.policeReportSubjectAmharic ||
          DEFAULT_BRANDING_SETTINGS.policeReportSubjectAmharic;
    const policeReportBodyParagraph1 =
      typeof patch.policeReportBodyParagraph1 === 'string'
        ? (patch.policeReportBodyParagraph1.trim().slice(0, 800) ||
            DEFAULT_BRANDING_SETTINGS.policeReportBodyParagraph1)
        : this.branding.policeReportBodyParagraph1 ||
          DEFAULT_BRANDING_SETTINGS.policeReportBodyParagraph1;
    const policeReportBodyParagraph2 =
      typeof patch.policeReportBodyParagraph2 === 'string'
        ? (patch.policeReportBodyParagraph2.trim().slice(0, 800) ||
            DEFAULT_BRANDING_SETTINGS.policeReportBodyParagraph2)
        : this.branding.policeReportBodyParagraph2 ||
          DEFAULT_BRANDING_SETTINGS.policeReportBodyParagraph2;
    const policeReportClosingText =
      typeof patch.policeReportClosingText === 'string'
        ? (patch.policeReportClosingText.trim().slice(0, 120) ||
            DEFAULT_BRANDING_SETTINGS.policeReportClosingText)
        : this.branding.policeReportClosingText ||
          DEFAULT_BRANDING_SETTINGS.policeReportClosingText;
    const policeReportDefaultDepartment =
      typeof patch.policeReportDefaultDepartment === 'string'
        ? (patch.policeReportDefaultDepartment.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policeReportDefaultDepartment)
        : this.branding.policeReportDefaultDepartment ||
          DEFAULT_BRANDING_SETTINGS.policeReportDefaultDepartment;
    const policeReportDefaultCity =
      typeof patch.policeReportDefaultCity === 'string'
        ? (patch.policeReportDefaultCity.trim().slice(0, 100) ||
            DEFAULT_BRANDING_SETTINGS.policeReportDefaultCity)
        : this.branding.policeReportDefaultCity ||
          DEFAULT_BRANDING_SETTINGS.policeReportDefaultCity;
    const policeReportDepartments =
      patch.policeReportDepartments !== undefined
        ? sanitizePoliceDepartments(
            patch.policeReportDepartments,
            [...DEFAULT_POLICE_DEPARTMENTS]
          )
        : sanitizePoliceDepartments(
            this.branding.policeReportDepartments,
            [...DEFAULT_POLICE_DEPARTMENTS]
          );
    const policeReportAttachmentNote =
      typeof patch.policeReportAttachmentNote === 'string'
        ? patch.policeReportAttachmentNote.trim().slice(0, 200)
        : this.branding.policeReportAttachmentNote ??
          DEFAULT_BRANDING_SETTINGS.policeReportAttachmentNote;
    const policeReportFormTitleAmharic =
      typeof patch.policeReportFormTitleAmharic === 'string'
        ? (patch.policeReportFormTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policeReportFormTitleAmharic)
        : this.branding.policeReportFormTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.policeReportFormTitleAmharic;
    const includePoliceInvestigationForm =
      typeof patch.includePoliceInvestigationForm === 'boolean'
        ? patch.includePoliceInvestigationForm
        : this.branding.includePoliceInvestigationForm !== false;
    const policeReportAttachmentSource: 'builtin_form' | 'uploaded_file' =
      patch.policeReportAttachmentSource === 'uploaded_file'
        ? 'uploaded_file'
        : patch.policeReportAttachmentSource === 'builtin_form'
        ? 'builtin_form'
        : this.branding.policeReportAttachmentSource === 'uploaded_file'
        ? 'uploaded_file'
        : 'builtin_form';
    const policeReportAttachmentFile =
      patch.policeReportAttachmentFile === null
        ? undefined
        : patch.policeReportAttachmentFile !== undefined
        ? sanitizePoliceAttachmentFile(patch.policeReportAttachmentFile)
        : this.branding.policeReportAttachmentFile;
    const policeReportRequestDateFormat = normalizeCalendarDateFormat(
      patch.policeReportRequestDateFormat,
      this.branding.policeReportRequestDateFormat || 'both'
    );
    const policeReportAccidentDateFormat = normalizeCalendarDateFormat(
      patch.policeReportAccidentDateFormat,
      this.branding.policeReportAccidentDateFormat || 'both'
    );
    const requirePoliceReportBeforeAssessment =
      typeof patch.requirePoliceReportBeforeAssessment === 'boolean'
        ? patch.requirePoliceReportBeforeAssessment
        : this.branding.requirePoliceReportBeforeAssessment !== false;
    const workOrderLogoDataUrl =
      patch.workOrderLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.workOrderLogoDataUrl)
        : this.branding.workOrderLogoDataUrl || '';
    const workOrderLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.workOrderLogoLayout === 'banner' ||
      patch.workOrderLogoLayout === 'centered' ||
      patch.workOrderLogoLayout === 'standard'
        ? patch.workOrderLogoLayout
        : this.branding.workOrderLogoLayout === 'banner' ||
          this.branding.workOrderLogoLayout === 'centered'
        ? this.branding.workOrderLogoLayout
        : 'standard';
    const workOrderHeaderAmharic =
      typeof patch.workOrderHeaderAmharic === 'string'
        ? patch.workOrderHeaderAmharic.trim().slice(0, 160)
        : this.branding.workOrderHeaderAmharic || '';
    const workOrderHeaderTitle =
      typeof patch.workOrderHeaderTitle === 'string'
        ? patch.workOrderHeaderTitle.trim().slice(0, 160)
        : this.branding.workOrderHeaderTitle || '';
    const workOrderHeaderSubtitle =
      typeof patch.workOrderHeaderSubtitle === 'string'
        ? patch.workOrderHeaderSubtitle.trim().slice(0, 240)
        : this.branding.workOrderHeaderSubtitle || '';
    const workOrderHeaderBorderColor =
      patch.workOrderHeaderBorderColor !== undefined
        ? sanitizeHexColor(
            patch.workOrderHeaderBorderColor,
            'Work order header border color',
            this.branding.workOrderHeaderBorderColor ||
              DEFAULT_BRANDING_SETTINGS.workOrderHeaderBorderColor ||
              '#065f46'
          )
        : this.branding.workOrderHeaderBorderColor ||
          DEFAULT_BRANDING_SETTINGS.workOrderHeaderBorderColor ||
          '#065f46';
    const workOrderHeaderBorderStyle: 'solid' | 'double' | 'none' =
      patch.workOrderHeaderBorderStyle === 'solid' ||
      patch.workOrderHeaderBorderStyle === 'none' ||
      patch.workOrderHeaderBorderStyle === 'double'
        ? patch.workOrderHeaderBorderStyle
        : this.branding.workOrderHeaderBorderStyle === 'solid' ||
          this.branding.workOrderHeaderBorderStyle === 'none'
        ? this.branding.workOrderHeaderBorderStyle
        : 'double';
    const workOrderTitleAmharic =
      typeof patch.workOrderTitleAmharic === 'string'
        ? (patch.workOrderTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.workOrderTitleAmharic)
        : this.branding.workOrderTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.workOrderTitleAmharic;
    const workOrderTitleEnglish =
      typeof patch.workOrderTitleEnglish === 'string'
        ? (patch.workOrderTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.workOrderTitleEnglish)
        : this.branding.workOrderTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.workOrderTitleEnglish;
    const workOrderDealerTitleAmharic =
      typeof patch.workOrderDealerTitleAmharic === 'string'
        ? (patch.workOrderDealerTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.workOrderDealerTitleAmharic)
        : this.branding.workOrderDealerTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.workOrderDealerTitleAmharic;
    const workOrderDealerTitleEnglish =
      typeof patch.workOrderDealerTitleEnglish === 'string'
        ? (patch.workOrderDealerTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.workOrderDealerTitleEnglish)
        : this.branding.workOrderDealerTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.workOrderDealerTitleEnglish;
    const workOrderSubjectAmharic =
      typeof patch.workOrderSubjectAmharic === 'string'
        ? (patch.workOrderSubjectAmharic.trim().slice(0, 200) ||
            DEFAULT_BRANDING_SETTINGS.workOrderSubjectAmharic)
        : this.branding.workOrderSubjectAmharic ||
          DEFAULT_BRANDING_SETTINGS.workOrderSubjectAmharic;
    const workOrderSubjectEnglish =
      typeof patch.workOrderSubjectEnglish === 'string'
        ? (patch.workOrderSubjectEnglish.trim().slice(0, 200) ||
            DEFAULT_BRANDING_SETTINGS.workOrderSubjectEnglish)
        : this.branding.workOrderSubjectEnglish ||
          DEFAULT_BRANDING_SETTINGS.workOrderSubjectEnglish;
    const workOrderBodyAmharic =
      typeof patch.workOrderBodyAmharic === 'string'
        ? (patch.workOrderBodyAmharic.trim().slice(0, 1600) ||
            DEFAULT_BRANDING_SETTINGS.workOrderBodyAmharic)
        : this.branding.workOrderBodyAmharic ||
          DEFAULT_BRANDING_SETTINGS.workOrderBodyAmharic;
    const workOrderBodyEnglish =
      typeof patch.workOrderBodyEnglish === 'string'
        ? (patch.workOrderBodyEnglish.trim().slice(0, 1600) ||
            DEFAULT_BRANDING_SETTINGS.workOrderBodyEnglish)
        : this.branding.workOrderBodyEnglish ||
          DEFAULT_BRANDING_SETTINGS.workOrderBodyEnglish;
    const workOrderTermsNote =
      typeof patch.workOrderTermsNote === 'string'
        ? patch.workOrderTermsNote.trim().slice(0, 800)
        : this.branding.workOrderTermsNote ??
          DEFAULT_BRANDING_SETTINGS.workOrderTermsNote;
    const workOrderShowSeal =
      typeof patch.workOrderShowSeal === 'boolean'
        ? patch.workOrderShowSeal
        : this.branding.workOrderShowSeal !== false;
    const workOrderShowPartsTable =
      typeof patch.workOrderShowPartsTable === 'boolean'
        ? patch.workOrderShowPartsTable
        : this.branding.workOrderShowPartsTable !== false;
    const policeReportHeaderTitle =
      typeof patch.policeReportHeaderTitle === 'string'
        ? patch.policeReportHeaderTitle.trim().slice(0, 160)
        : this.branding.policeReportHeaderTitle || '';
    const policeReportHeaderSubtitle =
      typeof patch.policeReportHeaderSubtitle === 'string'
        ? patch.policeReportHeaderSubtitle.trim().slice(0, 240)
        : this.branding.policeReportHeaderSubtitle || '';
    const preliminarySurveyLogoDataUrl =
      patch.preliminarySurveyLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.preliminarySurveyLogoDataUrl)
        : this.branding.preliminarySurveyLogoDataUrl || '';
    const preliminarySurveyLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.preliminarySurveyLogoLayout === 'banner' ||
      patch.preliminarySurveyLogoLayout === 'centered' ||
      patch.preliminarySurveyLogoLayout === 'standard'
        ? patch.preliminarySurveyLogoLayout
        : this.branding.preliminarySurveyLogoLayout === 'banner' ||
          this.branding.preliminarySurveyLogoLayout === 'centered'
        ? this.branding.preliminarySurveyLogoLayout
        : 'standard';
    const preliminarySurveyHeaderAmharic =
      typeof patch.preliminarySurveyHeaderAmharic === 'string'
        ? patch.preliminarySurveyHeaderAmharic.trim().slice(0, 160)
        : this.branding.preliminarySurveyHeaderAmharic || '';
    const preliminarySurveyHeaderTitle =
      typeof patch.preliminarySurveyHeaderTitle === 'string'
        ? patch.preliminarySurveyHeaderTitle.trim().slice(0, 160)
        : this.branding.preliminarySurveyHeaderTitle || '';
    const preliminarySurveyHeaderSubtitle =
      typeof patch.preliminarySurveyHeaderSubtitle === 'string'
        ? patch.preliminarySurveyHeaderSubtitle.trim().slice(0, 240)
        : this.branding.preliminarySurveyHeaderSubtitle || '';
    const preliminarySurveyReportTitleAmharic =
      typeof patch.preliminarySurveyReportTitleAmharic === 'string'
        ? patch.preliminarySurveyReportTitleAmharic.trim().slice(0, 160)
        : this.branding.preliminarySurveyReportTitleAmharic ??
          DEFAULT_BRANDING_SETTINGS.preliminarySurveyReportTitleAmharic;
    const preliminarySurveyReportTitleEnglish =
      typeof patch.preliminarySurveyReportTitleEnglish === 'string'
        ? patch.preliminarySurveyReportTitleEnglish.trim().slice(0, 160)
        : this.branding.preliminarySurveyReportTitleEnglish ??
          DEFAULT_BRANDING_SETTINGS.preliminarySurveyReportTitleEnglish;
    const preliminarySurveyShowDistrict =
      typeof patch.preliminarySurveyShowDistrict === 'boolean'
        ? patch.preliminarySurveyShowDistrict
        : this.branding.preliminarySurveyShowDistrict !== false;
    const preliminarySurveyShowSeal =
      typeof patch.preliminarySurveyShowSeal === 'boolean'
        ? patch.preliminarySurveyShowSeal
        : this.branding.preliminarySurveyShowSeal !== false;
    const preliminarySurveyHeaderBorderColor =
      patch.preliminarySurveyHeaderBorderColor !== undefined
        ? sanitizeHexColor(
            patch.preliminarySurveyHeaderBorderColor,
            'Preliminary survey header border color',
            this.branding.preliminarySurveyHeaderBorderColor ||
              DEFAULT_BRANDING_SETTINGS.preliminarySurveyHeaderBorderColor ||
              '#0f172a'
          )
        : this.branding.preliminarySurveyHeaderBorderColor ||
          DEFAULT_BRANDING_SETTINGS.preliminarySurveyHeaderBorderColor ||
          '#0f172a';
    const preliminarySurveyHeaderBorderStyle: 'solid' | 'double' | 'none' =
      patch.preliminarySurveyHeaderBorderStyle === 'solid' ||
      patch.preliminarySurveyHeaderBorderStyle === 'none' ||
      patch.preliminarySurveyHeaderBorderStyle === 'double'
        ? patch.preliminarySurveyHeaderBorderStyle
        : this.branding.preliminarySurveyHeaderBorderStyle === 'solid' ||
          this.branding.preliminarySurveyHeaderBorderStyle === 'none'
        ? this.branding.preliminarySurveyHeaderBorderStyle
        : 'double';
    const releaseRequestLogoDataUrl =
      patch.releaseRequestLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.releaseRequestLogoDataUrl)
        : this.branding.releaseRequestLogoDataUrl || '';
    const releaseRequestRightLogoDataUrl =
      patch.releaseRequestRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.releaseRequestRightLogoDataUrl)
        : this.branding.releaseRequestRightLogoDataUrl || '';
    const releaseRequestLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.releaseRequestLogoLayout === 'banner' ||
      patch.releaseRequestLogoLayout === 'centered' ||
      patch.releaseRequestLogoLayout === 'standard'
        ? patch.releaseRequestLogoLayout
        : this.branding.releaseRequestLogoLayout === 'banner' ||
          this.branding.releaseRequestLogoLayout === 'centered'
        ? this.branding.releaseRequestLogoLayout
        : 'standard';
    const releaseRequestHeaderAmharic =
      typeof patch.releaseRequestHeaderAmharic === 'string'
        ? patch.releaseRequestHeaderAmharic.trim().slice(0, 160)
        : this.branding.releaseRequestHeaderAmharic || '';
    const releaseRequestDistrictAmharic =
      typeof patch.releaseRequestDistrictAmharic === 'string'
        ? patch.releaseRequestDistrictAmharic.trim().slice(0, 160)
        : this.branding.releaseRequestDistrictAmharic || '';
    const releaseRequestTitleLine1Amharic =
      typeof patch.releaseRequestTitleLine1Amharic === 'string'
        ? (patch.releaseRequestTitleLine1Amharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.releaseRequestTitleLine1Amharic)
        : this.branding.releaseRequestTitleLine1Amharic ||
          DEFAULT_BRANDING_SETTINGS.releaseRequestTitleLine1Amharic;
    const releaseRequestTitleLine2Amharic =
      typeof patch.releaseRequestTitleLine2Amharic === 'string'
        ? (patch.releaseRequestTitleLine2Amharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.releaseRequestTitleLine2Amharic)
        : this.branding.releaseRequestTitleLine2Amharic ||
          DEFAULT_BRANDING_SETTINGS.releaseRequestTitleLine2Amharic;
    const releaseRequestBodyParagraph1 =
      typeof patch.releaseRequestBodyParagraph1 === 'string'
        ? (patch.releaseRequestBodyParagraph1.trim().slice(0, 1500) ||
            DEFAULT_BRANDING_SETTINGS.releaseRequestBodyParagraph1)
        : this.branding.releaseRequestBodyParagraph1 ||
          DEFAULT_BRANDING_SETTINGS.releaseRequestBodyParagraph1;
    const releaseRequestBodyParagraph2 =
      typeof patch.releaseRequestBodyParagraph2 === 'string'
        ? (patch.releaseRequestBodyParagraph2.trim().slice(0, 1500) ||
            DEFAULT_BRANDING_SETTINGS.releaseRequestBodyParagraph2)
        : this.branding.releaseRequestBodyParagraph2 ||
          DEFAULT_BRANDING_SETTINGS.releaseRequestBodyParagraph2;
    const releaseRequestClosingText =
      typeof patch.releaseRequestClosingText === 'string'
        ? (patch.releaseRequestClosingText.trim().slice(0, 120) ||
            DEFAULT_BRANDING_SETTINGS.releaseRequestClosingText)
        : this.branding.releaseRequestClosingText ||
          DEFAULT_BRANDING_SETTINGS.releaseRequestClosingText;
    const releaseRequestDefaultCity =
      typeof patch.releaseRequestDefaultCity === 'string'
        ? (patch.releaseRequestDefaultCity.trim().slice(0, 100) ||
            DEFAULT_BRANDING_SETTINGS.releaseRequestDefaultCity)
        : this.branding.releaseRequestDefaultCity ||
          DEFAULT_BRANDING_SETTINGS.releaseRequestDefaultCity;
    const releaseRequestDateFormat = normalizeCalendarDateFormat(
      patch.releaseRequestDateFormat,
      this.branding.releaseRequestDateFormat || 'ec'
    );
    const releaseRequestShowLogos =
      typeof patch.releaseRequestShowLogos === 'boolean'
        ? patch.releaseRequestShowLogos
        : this.branding.releaseRequestShowLogos !== false;
    const releaseRequestShowSignatureLine =
      typeof patch.releaseRequestShowSignatureLine === 'boolean'
        ? patch.releaseRequestShowSignatureLine
        : Boolean(this.branding.releaseRequestShowSignatureLine);
    const releaseRequestApprovalLabel =
      typeof patch.releaseRequestApprovalLabel === 'string'
        ? (patch.releaseRequestApprovalLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.releaseRequestApprovalLabel)
        : this.branding.releaseRequestApprovalLabel ||
          DEFAULT_BRANDING_SETTINGS.releaseRequestApprovalLabel;
    const recoveryReleaseLogoDataUrl =
      patch.recoveryReleaseLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.recoveryReleaseLogoDataUrl)
        : this.branding.recoveryReleaseLogoDataUrl || '';
    const recoveryReleaseRightLogoDataUrl =
      patch.recoveryReleaseRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.recoveryReleaseRightLogoDataUrl)
        : this.branding.recoveryReleaseRightLogoDataUrl || '';
    const recoveryReleaseLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.recoveryReleaseLogoLayout === 'banner' ||
      patch.recoveryReleaseLogoLayout === 'centered' ||
      patch.recoveryReleaseLogoLayout === 'standard'
        ? patch.recoveryReleaseLogoLayout
        : this.branding.recoveryReleaseLogoLayout === 'banner' ||
          this.branding.recoveryReleaseLogoLayout === 'centered'
        ? this.branding.recoveryReleaseLogoLayout
        : 'standard';
    const recoveryReleaseHeaderAmharic =
      typeof patch.recoveryReleaseHeaderAmharic === 'string'
        ? patch.recoveryReleaseHeaderAmharic.trim().slice(0, 160)
        : this.branding.recoveryReleaseHeaderAmharic || '';
    const recoveryReleaseDistrictAmharic =
      typeof patch.recoveryReleaseDistrictAmharic === 'string'
        ? patch.recoveryReleaseDistrictAmharic.trim().slice(0, 160)
        : this.branding.recoveryReleaseDistrictAmharic || '';
    const recoveryReleaseTitleAmharic =
      typeof patch.recoveryReleaseTitleAmharic === 'string'
        ? (patch.recoveryReleaseTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.recoveryReleaseTitleAmharic)
        : this.branding.recoveryReleaseTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.recoveryReleaseTitleAmharic;
    const recoveryReleaseTitleEnglish =
      typeof patch.recoveryReleaseTitleEnglish === 'string'
        ? (patch.recoveryReleaseTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.recoveryReleaseTitleEnglish)
        : this.branding.recoveryReleaseTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.recoveryReleaseTitleEnglish;
    const recoveryReleaseBodyParagraph1 =
      typeof patch.recoveryReleaseBodyParagraph1 === 'string'
        ? (patch.recoveryReleaseBodyParagraph1.trim().slice(0, 1500) ||
            DEFAULT_BRANDING_SETTINGS.recoveryReleaseBodyParagraph1)
        : this.branding.recoveryReleaseBodyParagraph1 ||
          DEFAULT_BRANDING_SETTINGS.recoveryReleaseBodyParagraph1;
    const recoveryReleaseBodyParagraph2 =
      typeof patch.recoveryReleaseBodyParagraph2 === 'string'
        ? (patch.recoveryReleaseBodyParagraph2.trim().slice(0, 1500) ||
            DEFAULT_BRANDING_SETTINGS.recoveryReleaseBodyParagraph2)
        : this.branding.recoveryReleaseBodyParagraph2 ||
          DEFAULT_BRANDING_SETTINGS.recoveryReleaseBodyParagraph2;
    const recoveryReleaseClosingText =
      typeof patch.recoveryReleaseClosingText === 'string'
        ? (patch.recoveryReleaseClosingText.trim().slice(0, 120) ||
            DEFAULT_BRANDING_SETTINGS.recoveryReleaseClosingText)
        : this.branding.recoveryReleaseClosingText ||
          DEFAULT_BRANDING_SETTINGS.recoveryReleaseClosingText;
    const recoveryReleaseDefaultCity =
      typeof patch.recoveryReleaseDefaultCity === 'string'
        ? (patch.recoveryReleaseDefaultCity.trim().slice(0, 100) ||
            DEFAULT_BRANDING_SETTINGS.recoveryReleaseDefaultCity)
        : this.branding.recoveryReleaseDefaultCity ||
          DEFAULT_BRANDING_SETTINGS.recoveryReleaseDefaultCity;
    const recoveryReleaseDefaultLocation =
      typeof patch.recoveryReleaseDefaultLocation === 'string'
        ? (patch.recoveryReleaseDefaultLocation.trim().slice(0, 140) ||
            DEFAULT_BRANDING_SETTINGS.recoveryReleaseDefaultLocation)
        : this.branding.recoveryReleaseDefaultLocation ||
          DEFAULT_BRANDING_SETTINGS.recoveryReleaseDefaultLocation;
    const recoveryReleaseDateFormat = normalizeCalendarDateFormat(
      patch.recoveryReleaseDateFormat,
      this.branding.recoveryReleaseDateFormat || 'ec'
    );
    const recoveryReleaseShowLogos =
      typeof patch.recoveryReleaseShowLogos === 'boolean'
        ? patch.recoveryReleaseShowLogos
        : this.branding.recoveryReleaseShowLogos !== false;
    const recoveryReleaseShowSignatureLine =
      typeof patch.recoveryReleaseShowSignatureLine === 'boolean'
        ? patch.recoveryReleaseShowSignatureLine
        : this.branding.recoveryReleaseShowSignatureLine !== false;
    const satisfactionFormLogoDataUrl =
      patch.satisfactionFormLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.satisfactionFormLogoDataUrl)
        : this.branding.satisfactionFormLogoDataUrl || '';
    const satisfactionFormRightLogoDataUrl =
      patch.satisfactionFormRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.satisfactionFormRightLogoDataUrl)
        : this.branding.satisfactionFormRightLogoDataUrl || '';
    const satisfactionFormLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.satisfactionFormLogoLayout === 'banner' ||
      patch.satisfactionFormLogoLayout === 'centered' ||
      patch.satisfactionFormLogoLayout === 'standard'
        ? patch.satisfactionFormLogoLayout
        : this.branding.satisfactionFormLogoLayout === 'banner' ||
          this.branding.satisfactionFormLogoLayout === 'centered'
        ? this.branding.satisfactionFormLogoLayout
        : 'standard';
    const satisfactionFormHeaderAmharic =
      typeof patch.satisfactionFormHeaderAmharic === 'string'
        ? patch.satisfactionFormHeaderAmharic.trim().slice(0, 160)
        : this.branding.satisfactionFormHeaderAmharic || '';
    const satisfactionFormDistrictAmharic =
      typeof patch.satisfactionFormDistrictAmharic === 'string'
        ? patch.satisfactionFormDistrictAmharic.trim().slice(0, 160)
        : this.branding.satisfactionFormDistrictAmharic || '';
    const satisfactionFormTitleAmharic =
      typeof patch.satisfactionFormTitleAmharic === 'string'
        ? (patch.satisfactionFormTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormTitleAmharic)
        : this.branding.satisfactionFormTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormTitleAmharic;
    const satisfactionFormTitleEnglish =
      typeof patch.satisfactionFormTitleEnglish === 'string'
        ? (patch.satisfactionFormTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormTitleEnglish)
        : this.branding.satisfactionFormTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormTitleEnglish;
    const satisfactionFormSubtitleLine1Amharic =
      typeof patch.satisfactionFormSubtitleLine1Amharic === 'string'
        ? (patch.satisfactionFormSubtitleLine1Amharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormSubtitleLine1Amharic)
        : this.branding.satisfactionFormSubtitleLine1Amharic ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormSubtitleLine1Amharic;
    const satisfactionFormSubtitleLine2Amharic =
      typeof patch.satisfactionFormSubtitleLine2Amharic === 'string'
        ? (patch.satisfactionFormSubtitleLine2Amharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormSubtitleLine2Amharic)
        : this.branding.satisfactionFormSubtitleLine2Amharic ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormSubtitleLine2Amharic;
    const satisfactionFormUnchangedPartsHeading =
      typeof patch.satisfactionFormUnchangedPartsHeading === 'string'
        ? (patch.satisfactionFormUnchangedPartsHeading.trim().slice(0, 200) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormUnchangedPartsHeading)
        : this.branding.satisfactionFormUnchangedPartsHeading ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormUnchangedPartsHeading;
    const satisfactionFormEnglishDeclarationText =
      typeof patch.satisfactionFormEnglishDeclarationText === 'string'
        ? (patch.satisfactionFormEnglishDeclarationText.trim().slice(0, 1200) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormEnglishDeclarationText)
        : this.branding.satisfactionFormEnglishDeclarationText ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormEnglishDeclarationText;
    const satisfactionFormShowEnglishSection =
      typeof patch.satisfactionFormShowEnglishSection === 'boolean'
        ? patch.satisfactionFormShowEnglishSection
        : this.branding.satisfactionFormShowEnglishSection !== false;
    const satisfactionFormIntroText =
      typeof patch.satisfactionFormIntroText === 'string'
        ? (patch.satisfactionFormIntroText.trim().slice(0, 1200) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormIntroText)
        : this.branding.satisfactionFormIntroText ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormIntroText;
    const satisfactionFormDeclarationText =
      typeof patch.satisfactionFormDeclarationText === 'string'
        ? (patch.satisfactionFormDeclarationText.trim().slice(0, 1200) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormDeclarationText)
        : this.branding.satisfactionFormDeclarationText ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormDeclarationText;
    const satisfactionFormSignatureLabel =
      typeof patch.satisfactionFormSignatureLabel === 'string'
        ? (patch.satisfactionFormSignatureLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormSignatureLabel)
        : this.branding.satisfactionFormSignatureLabel ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormSignatureLabel;
    const satisfactionFormDefaultCity =
      typeof patch.satisfactionFormDefaultCity === 'string'
        ? (patch.satisfactionFormDefaultCity.trim().slice(0, 100) ||
            DEFAULT_BRANDING_SETTINGS.satisfactionFormDefaultCity)
        : this.branding.satisfactionFormDefaultCity ||
          DEFAULT_BRANDING_SETTINGS.satisfactionFormDefaultCity;
    const satisfactionFormDateFormat = normalizeCalendarDateFormat(
      patch.satisfactionFormDateFormat,
      this.branding.satisfactionFormDateFormat || 'ec'
    );
    const satisfactionFormShowLogos =
      typeof patch.satisfactionFormShowLogos === 'boolean'
        ? patch.satisfactionFormShowLogos
        : this.branding.satisfactionFormShowLogos !== false;
    const satisfactionFormShowSignatureLine =
      typeof patch.satisfactionFormShowSignatureLine === 'boolean'
        ? patch.satisfactionFormShowSignatureLine
        : this.branding.satisfactionFormShowSignatureLine !== false;
    const postRepairAssessmentLogoDataUrl =
      patch.postRepairAssessmentLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.postRepairAssessmentLogoDataUrl)
        : this.branding.postRepairAssessmentLogoDataUrl || '';
    const postRepairAssessmentRightLogoDataUrl =
      patch.postRepairAssessmentRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.postRepairAssessmentRightLogoDataUrl)
        : this.branding.postRepairAssessmentRightLogoDataUrl || '';
    const postRepairAssessmentLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.postRepairAssessmentLogoLayout === 'banner' ||
      patch.postRepairAssessmentLogoLayout === 'centered' ||
      patch.postRepairAssessmentLogoLayout === 'standard'
        ? patch.postRepairAssessmentLogoLayout
        : this.branding.postRepairAssessmentLogoLayout === 'banner' ||
          this.branding.postRepairAssessmentLogoLayout === 'centered'
        ? this.branding.postRepairAssessmentLogoLayout
        : 'standard';
    const postRepairAssessmentHeaderAmharic =
      typeof patch.postRepairAssessmentHeaderAmharic === 'string'
        ? patch.postRepairAssessmentHeaderAmharic.trim().slice(0, 160)
        : this.branding.postRepairAssessmentHeaderAmharic || '';
    const postRepairAssessmentDistrictAmharic =
      typeof patch.postRepairAssessmentDistrictAmharic === 'string'
        ? patch.postRepairAssessmentDistrictAmharic.trim().slice(0, 160)
        : this.branding.postRepairAssessmentDistrictAmharic || '';
    const postRepairAssessmentTitleAmharic =
      typeof patch.postRepairAssessmentTitleAmharic === 'string'
        ? (patch.postRepairAssessmentTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTitleAmharic)
        : this.branding.postRepairAssessmentTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTitleAmharic;
    const postRepairAssessmentTitleEnglish =
      typeof patch.postRepairAssessmentTitleEnglish === 'string'
        ? (patch.postRepairAssessmentTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTitleEnglish)
        : this.branding.postRepairAssessmentTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTitleEnglish;
    const postRepairAssessmentRequestTitle =
      typeof patch.postRepairAssessmentRequestTitle === 'string'
        ? (patch.postRepairAssessmentRequestTitle.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.postRepairAssessmentRequestTitle)
        : this.branding.postRepairAssessmentRequestTitle ||
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentRequestTitle;
    const postRepairAssessmentToLabel =
      typeof patch.postRepairAssessmentToLabel === 'string'
        ? (patch.postRepairAssessmentToLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.postRepairAssessmentToLabel)
        : this.branding.postRepairAssessmentToLabel ||
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentToLabel;
    const postRepairAssessmentFromLabel =
      typeof patch.postRepairAssessmentFromLabel === 'string'
        ? (patch.postRepairAssessmentFromLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.postRepairAssessmentFromLabel)
        : this.branding.postRepairAssessmentFromLabel ||
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentFromLabel;
    const postRepairAssessmentKindLabel =
      typeof patch.postRepairAssessmentKindLabel === 'string'
        ? (patch.postRepairAssessmentKindLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.postRepairAssessmentKindLabel)
        : this.branding.postRepairAssessmentKindLabel ||
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentKindLabel;
    const postRepairAssessmentSurveyReportHeading =
      typeof patch.postRepairAssessmentSurveyReportHeading === 'string'
        ? (patch.postRepairAssessmentSurveyReportHeading.trim().slice(0, 200) ||
            DEFAULT_BRANDING_SETTINGS.postRepairAssessmentSurveyReportHeading)
        : this.branding.postRepairAssessmentSurveyReportHeading ||
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentSurveyReportHeading;
    const postRepairAssessmentIntroNote =
      typeof patch.postRepairAssessmentIntroNote === 'string'
        ? patch.postRepairAssessmentIntroNote.trim().slice(0, 1000)
        : this.branding.postRepairAssessmentIntroNote ??
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentIntroNote;
    const postRepairAssessmentChecklistItems =
      Array.isArray(patch.postRepairAssessmentChecklistItems)
        ? patch.postRepairAssessmentChecklistItems
            .map((s) => String(s || '').trim().slice(0, 220))
            .filter(Boolean)
            .slice(0, 20)
        : Array.isArray(this.branding.postRepairAssessmentChecklistItems)
        ? this.branding.postRepairAssessmentChecklistItems
        : DEFAULT_BRANDING_SETTINGS.postRepairAssessmentChecklistItems || [];
    const postRepairAssessmentTermsNote =
      typeof patch.postRepairAssessmentTermsNote === 'string'
        ? patch.postRepairAssessmentTermsNote.trim().slice(0, 1000)
        : this.branding.postRepairAssessmentTermsNote ??
          DEFAULT_BRANDING_SETTINGS.postRepairAssessmentTermsNote;
    const postRepairAssessmentDateFormat = normalizeCalendarDateFormat(
      patch.postRepairAssessmentDateFormat,
      this.branding.postRepairAssessmentDateFormat || 'ec'
    );
    const postRepairAssessmentShowLogos =
      typeof patch.postRepairAssessmentShowLogos === 'boolean'
        ? patch.postRepairAssessmentShowLogos
        : this.branding.postRepairAssessmentShowLogos !== false;
    const postRepairAssessmentShowSignatureLine =
      typeof patch.postRepairAssessmentShowSignatureLine === 'boolean'
        ? patch.postRepairAssessmentShowSignatureLine
        : this.branding.postRepairAssessmentShowSignatureLine !== false;
    const towingRequestLogoDataUrl =
      patch.towingRequestLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.towingRequestLogoDataUrl)
        : this.branding.towingRequestLogoDataUrl || '';
    const towingRequestRightLogoDataUrl =
      patch.towingRequestRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.towingRequestRightLogoDataUrl)
        : this.branding.towingRequestRightLogoDataUrl || '';
    const towingRequestLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.towingRequestLogoLayout === 'banner' ||
      patch.towingRequestLogoLayout === 'centered' ||
      patch.towingRequestLogoLayout === 'standard'
        ? patch.towingRequestLogoLayout
        : this.branding.towingRequestLogoLayout === 'banner' ||
          this.branding.towingRequestLogoLayout === 'centered'
        ? this.branding.towingRequestLogoLayout
        : 'standard';
    const towingRequestHeaderAmharic =
      typeof patch.towingRequestHeaderAmharic === 'string'
        ? patch.towingRequestHeaderAmharic.trim().slice(0, 160)
        : this.branding.towingRequestHeaderAmharic || '';
    const towingRequestDistrictAmharic =
      typeof patch.towingRequestDistrictAmharic === 'string'
        ? patch.towingRequestDistrictAmharic.trim().slice(0, 160)
        : this.branding.towingRequestDistrictAmharic || '';
    const towingRequestTitleLine1Amharic =
      typeof patch.towingRequestTitleLine1Amharic === 'string'
        ? (patch.towingRequestTitleLine1Amharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestTitleLine1Amharic)
        : this.branding.towingRequestTitleLine1Amharic ||
          DEFAULT_BRANDING_SETTINGS.towingRequestTitleLine1Amharic;
    const towingRequestTitleLine2Amharic =
      typeof patch.towingRequestTitleLine2Amharic === 'string'
        ? patch.towingRequestTitleLine2Amharic.trim().slice(0, 160)
        : this.branding.towingRequestTitleLine2Amharic || '';
    const towingRequestFaxLabel =
      typeof patch.towingRequestFaxLabel === 'string'
        ? (patch.towingRequestFaxLabel.trim().slice(0, 140) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestFaxLabel)
        : this.branding.towingRequestFaxLabel ||
          DEFAULT_BRANDING_SETTINGS.towingRequestFaxLabel;
    const towingRequestFaxNumber =
      typeof patch.towingRequestFaxNumber === 'string'
        ? patch.towingRequestFaxNumber.trim().slice(0, 80)
        : this.branding.towingRequestFaxNumber ??
          DEFAULT_BRANDING_SETTINGS.towingRequestFaxNumber;
    const towingRequestRequesterSectionTitle =
      typeof patch.towingRequestRequesterSectionTitle === 'string'
        ? (patch.towingRequestRequesterSectionTitle.trim().slice(0, 140) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestRequesterSectionTitle)
        : this.branding.towingRequestRequesterSectionTitle ||
          DEFAULT_BRANDING_SETTINGS.towingRequestRequesterSectionTitle;
    const towingRequestRecoverySectionTitle =
      typeof patch.towingRequestRecoverySectionTitle === 'string'
        ? (patch.towingRequestRecoverySectionTitle.trim().slice(0, 140) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestRecoverySectionTitle)
        : this.branding.towingRequestRecoverySectionTitle ||
          DEFAULT_BRANDING_SETTINGS.towingRequestRecoverySectionTitle;
    const towingRequestRequesterRoleCaption =
      typeof patch.towingRequestRequesterRoleCaption === 'string'
        ? (patch.towingRequestRequesterRoleCaption.trim().slice(0, 140) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestRequesterRoleCaption)
        : this.branding.towingRequestRequesterRoleCaption ||
          DEFAULT_BRANDING_SETTINGS.towingRequestRequesterRoleCaption;
    const towingRequestRecoverySupervisorLabel =
      typeof patch.towingRequestRecoverySupervisorLabel === 'string'
        ? (patch.towingRequestRecoverySupervisorLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestRecoverySupervisorLabel)
        : this.branding.towingRequestRecoverySupervisorLabel ||
          DEFAULT_BRANDING_SETTINGS.towingRequestRecoverySupervisorLabel;
    const towingRequestShowRecoverySection =
      typeof patch.towingRequestShowRecoverySection === 'boolean'
        ? patch.towingRequestShowRecoverySection
        : this.branding.towingRequestShowRecoverySection !== false;
    const towingRequestBodyParagraph1 =
      typeof patch.towingRequestBodyParagraph1 === 'string'
        ? patch.towingRequestBodyParagraph1.trim().slice(0, 1500)
        : this.branding.towingRequestBodyParagraph1 || '';
    const towingRequestBodyParagraph2 =
      typeof patch.towingRequestBodyParagraph2 === 'string'
        ? patch.towingRequestBodyParagraph2.trim().slice(0, 1500)
        : this.branding.towingRequestBodyParagraph2 || '';
    const towingRequestClosingText =
      typeof patch.towingRequestClosingText === 'string'
        ? (patch.towingRequestClosingText.trim().slice(0, 120) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestClosingText)
        : this.branding.towingRequestClosingText ||
          DEFAULT_BRANDING_SETTINGS.towingRequestClosingText;
    const towingRequestDefaultCity =
      typeof patch.towingRequestDefaultCity === 'string'
        ? (patch.towingRequestDefaultCity.trim().slice(0, 100) ||
            DEFAULT_BRANDING_SETTINGS.towingRequestDefaultCity)
        : this.branding.towingRequestDefaultCity ||
          DEFAULT_BRANDING_SETTINGS.towingRequestDefaultCity;
    const towingRequestDateFormat = normalizeCalendarDateFormat(
      patch.towingRequestDateFormat,
      this.branding.towingRequestDateFormat || 'ec'
    );
    const towingRequestShowLogos =
      typeof patch.towingRequestShowLogos === 'boolean'
        ? patch.towingRequestShowLogos
        : this.branding.towingRequestShowLogos !== false;
    const towingRequestShowSignatureLine =
      typeof patch.towingRequestShowSignatureLine === 'boolean'
        ? patch.towingRequestShowSignatureLine
        : this.branding.towingRequestShowSignatureLine !== false;
    const towingRequestShowDetailsTable =
      typeof patch.towingRequestShowDetailsTable === 'boolean'
        ? patch.towingRequestShowDetailsTable
        : this.branding.towingRequestShowDetailsTable !== false;
    const handoverFormLogoDataUrl =
      patch.handoverFormLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.handoverFormLogoDataUrl)
        : this.branding.handoverFormLogoDataUrl || '';
    const handoverFormRightLogoDataUrl =
      patch.handoverFormRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.handoverFormRightLogoDataUrl)
        : this.branding.handoverFormRightLogoDataUrl || '';
    const handoverFormLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.handoverFormLogoLayout === 'banner' ||
      patch.handoverFormLogoLayout === 'centered' ||
      patch.handoverFormLogoLayout === 'standard'
        ? patch.handoverFormLogoLayout
        : this.branding.handoverFormLogoLayout === 'banner' ||
          this.branding.handoverFormLogoLayout === 'centered'
        ? this.branding.handoverFormLogoLayout
        : 'standard';
    const handoverFormHeaderAmharic =
      typeof patch.handoverFormHeaderAmharic === 'string'
        ? (patch.handoverFormHeaderAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormHeaderAmharic)
        : this.branding.handoverFormHeaderAmharic ||
          DEFAULT_BRANDING_SETTINGS.handoverFormHeaderAmharic;
    const handoverFormDistrictAmharic =
      typeof patch.handoverFormDistrictAmharic === 'string'
        ? patch.handoverFormDistrictAmharic.trim().slice(0, 160)
        : this.branding.handoverFormDistrictAmharic || '';
    const handoverFormTitleAmharic =
      typeof patch.handoverFormTitleAmharic === 'string'
        ? (patch.handoverFormTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormTitleAmharic)
        : this.branding.handoverFormTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.handoverFormTitleAmharic;
    const handoverFormTitleEnglish =
      typeof patch.handoverFormTitleEnglish === 'string'
        ? (patch.handoverFormTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormTitleEnglish)
        : this.branding.handoverFormTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.handoverFormTitleEnglish;
    const handoverFormSection1Title =
      typeof patch.handoverFormSection1Title === 'string'
        ? (patch.handoverFormSection1Title.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormSection1Title)
        : this.branding.handoverFormSection1Title ||
          DEFAULT_BRANDING_SETTINGS.handoverFormSection1Title;
    const handoverFormSection2Title =
      typeof patch.handoverFormSection2Title === 'string'
        ? (patch.handoverFormSection2Title.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormSection2Title)
        : this.branding.handoverFormSection2Title ||
          DEFAULT_BRANDING_SETTINGS.handoverFormSection2Title;
    const handoverFormDefaultYardLocation =
      typeof patch.handoverFormDefaultYardLocation === 'string'
        ? (patch.handoverFormDefaultYardLocation.trim().slice(0, 140) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormDefaultYardLocation)
        : this.branding.handoverFormDefaultYardLocation ||
          DEFAULT_BRANDING_SETTINGS.handoverFormDefaultYardLocation;
    const handoverFormReceivedByLabel =
      typeof patch.handoverFormReceivedByLabel === 'string'
        ? (patch.handoverFormReceivedByLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormReceivedByLabel)
        : this.branding.handoverFormReceivedByLabel ||
          DEFAULT_BRANDING_SETTINGS.handoverFormReceivedByLabel;
    const handoverFormDeliveredByLabel =
      typeof patch.handoverFormDeliveredByLabel === 'string'
        ? (patch.handoverFormDeliveredByLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormDeliveredByLabel)
        : this.branding.handoverFormDeliveredByLabel ||
          DEFAULT_BRANDING_SETTINGS.handoverFormDeliveredByLabel;
    const handoverFormTermsNote =
      typeof patch.handoverFormTermsNote === 'string'
        ? (patch.handoverFormTermsNote.trim().slice(0, 1000) ||
            DEFAULT_BRANDING_SETTINGS.handoverFormTermsNote)
        : this.branding.handoverFormTermsNote ||
          DEFAULT_BRANDING_SETTINGS.handoverFormTermsNote;
    const handoverFormDateFormat = normalizeCalendarDateFormat(
      patch.handoverFormDateFormat,
      this.branding.handoverFormDateFormat || 'ec'
    );
    const handoverFormShowLogos =
      typeof patch.handoverFormShowLogos === 'boolean'
        ? patch.handoverFormShowLogos
        : this.branding.handoverFormShowLogos !== false;
    const handoverFormShowChecklist =
      typeof patch.handoverFormShowChecklist === 'boolean'
        ? patch.handoverFormShowChecklist
        : this.branding.handoverFormShowChecklist !== false;
    const investigationReportLogoDataUrl =
      patch.investigationReportLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.investigationReportLogoDataUrl)
        : this.branding.investigationReportLogoDataUrl || '';
    const investigationReportRightLogoDataUrl =
      patch.investigationReportRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.investigationReportRightLogoDataUrl)
        : this.branding.investigationReportRightLogoDataUrl || '';
    const investigationReportLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.investigationReportLogoLayout === 'banner' ||
      patch.investigationReportLogoLayout === 'centered' ||
      patch.investigationReportLogoLayout === 'standard'
        ? patch.investigationReportLogoLayout
        : this.branding.investigationReportLogoLayout === 'banner' ||
          this.branding.investigationReportLogoLayout === 'centered'
        ? this.branding.investigationReportLogoLayout
        : 'standard';
    const investigationReportHeaderAmharic =
      typeof patch.investigationReportHeaderAmharic === 'string'
        ? (patch.investigationReportHeaderAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportHeaderAmharic)
        : this.branding.investigationReportHeaderAmharic ||
          DEFAULT_BRANDING_SETTINGS.investigationReportHeaderAmharic;
    const investigationReportDistrictAmharic =
      typeof patch.investigationReportDistrictAmharic === 'string'
        ? patch.investigationReportDistrictAmharic.trim().slice(0, 160)
        : this.branding.investigationReportDistrictAmharic || '';
    const investigationReportTitleAmharic =
      typeof patch.investigationReportTitleAmharic === 'string'
        ? (patch.investigationReportTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportTitleAmharic)
        : this.branding.investigationReportTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.investigationReportTitleAmharic;
    const investigationReportTitleEnglish =
      typeof patch.investigationReportTitleEnglish === 'string'
        ? (patch.investigationReportTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportTitleEnglish)
        : this.branding.investigationReportTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.investigationReportTitleEnglish;
    const investigationReportFrontSectionTitle =
      typeof patch.investigationReportFrontSectionTitle === 'string'
        ? (patch.investigationReportFrontSectionTitle.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportFrontSectionTitle)
        : this.branding.investigationReportFrontSectionTitle ||
          DEFAULT_BRANDING_SETTINGS.investigationReportFrontSectionTitle;
    const investigationReportBackSectionTitle =
      typeof patch.investigationReportBackSectionTitle === 'string'
        ? (patch.investigationReportBackSectionTitle.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportBackSectionTitle)
        : this.branding.investigationReportBackSectionTitle ||
          DEFAULT_BRANDING_SETTINGS.investigationReportBackSectionTitle;
    const investigationReportBackIntroNote =
      typeof patch.investigationReportBackIntroNote === 'string'
        ? patch.investigationReportBackIntroNote.trim().slice(0, 500)
        : this.branding.investigationReportBackIntroNote ??
          DEFAULT_BRANDING_SETTINGS.investigationReportBackIntroNote;
    const investigationReportBackCustomItems =
      patch.investigationReportBackCustomItems !== undefined
        ? normalizeInvestigationBackItems(
            patch.investigationReportBackCustomItems,
            DEFAULT_BRANDING_SETTINGS.investigationReportBackCustomItems || []
          )
        : normalizeInvestigationBackItems(
            this.branding.investigationReportBackCustomItems,
            DEFAULT_BRANDING_SETTINGS.investigationReportBackCustomItems || []
          );
    const investigationReportRecommendationLabel =
      typeof patch.investigationReportRecommendationLabel === 'string'
        ? (patch.investigationReportRecommendationLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportRecommendationLabel)
        : this.branding.investigationReportRecommendationLabel ||
          DEFAULT_BRANDING_SETTINGS.investigationReportRecommendationLabel;
    const investigationReportInvestigatorLabel =
      typeof patch.investigationReportInvestigatorLabel === 'string'
        ? (patch.investigationReportInvestigatorLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportInvestigatorLabel)
        : this.branding.investigationReportInvestigatorLabel ||
          DEFAULT_BRANDING_SETTINGS.investigationReportInvestigatorLabel;
    const investigationReportReviewerLabel =
      typeof patch.investigationReportReviewerLabel === 'string'
        ? (patch.investigationReportReviewerLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportReviewerLabel)
        : this.branding.investigationReportReviewerLabel ||
          DEFAULT_BRANDING_SETTINGS.investigationReportReviewerLabel;
    const investigationReportTermsNote =
      typeof patch.investigationReportTermsNote === 'string'
        ? (patch.investigationReportTermsNote.trim().slice(0, 1000) ||
            DEFAULT_BRANDING_SETTINGS.investigationReportTermsNote)
        : this.branding.investigationReportTermsNote ||
          DEFAULT_BRANDING_SETTINGS.investigationReportTermsNote;
    const investigationReportDateFormat = normalizeCalendarDateFormat(
      patch.investigationReportDateFormat,
      this.branding.investigationReportDateFormat || 'ec'
    );
    const investigationReportShowLogos =
      typeof patch.investigationReportShowLogos === 'boolean'
        ? patch.investigationReportShowLogos
        : this.branding.investigationReportShowLogos !== false;
    const investigationReportIncludeBackPage =
      typeof patch.investigationReportIncludeBackPage === 'boolean'
        ? patch.investigationReportIncludeBackPage
        : this.branding.investigationReportIncludeBackPage !== false;
    const investigationReportShowPhotoGallery =
      typeof patch.investigationReportShowPhotoGallery === 'boolean'
        ? patch.investigationReportShowPhotoGallery
        : this.branding.investigationReportShowPhotoGallery !== false;
    const policyVerificationLogoDataUrl =
      patch.policyVerificationLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.policyVerificationLogoDataUrl)
        : this.branding.policyVerificationLogoDataUrl || '';
    const policyVerificationRightLogoDataUrl =
      patch.policyVerificationRightLogoDataUrl !== undefined
        ? sanitizeLogoUrl(patch.policyVerificationRightLogoDataUrl)
        : this.branding.policyVerificationRightLogoDataUrl || '';
    const policyVerificationLogoLayout: 'standard' | 'centered' | 'banner' =
      patch.policyVerificationLogoLayout === 'banner' ||
      patch.policyVerificationLogoLayout === 'centered' ||
      patch.policyVerificationLogoLayout === 'standard'
        ? patch.policyVerificationLogoLayout
        : this.branding.policyVerificationLogoLayout === 'banner' ||
          this.branding.policyVerificationLogoLayout === 'centered'
        ? this.branding.policyVerificationLogoLayout
        : 'standard';
    const policyVerificationHeaderAmharic =
      typeof patch.policyVerificationHeaderAmharic === 'string'
        ? patch.policyVerificationHeaderAmharic.trim().slice(0, 160)
        : this.branding.policyVerificationHeaderAmharic || '';
    const policyVerificationDistrictAmharic =
      typeof patch.policyVerificationDistrictAmharic === 'string'
        ? patch.policyVerificationDistrictAmharic.trim().slice(0, 160)
        : this.branding.policyVerificationDistrictAmharic || '';
    const policyVerificationTitleAmharic =
      typeof patch.policyVerificationTitleAmharic === 'string'
        ? (patch.policyVerificationTitleAmharic.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policyVerificationTitleAmharic)
        : this.branding.policyVerificationTitleAmharic ||
          DEFAULT_BRANDING_SETTINGS.policyVerificationTitleAmharic;
    const policyVerificationTitleEnglish =
      typeof patch.policyVerificationTitleEnglish === 'string'
        ? (patch.policyVerificationTitleEnglish.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policyVerificationTitleEnglish)
        : this.branding.policyVerificationTitleEnglish ||
          DEFAULT_BRANDING_SETTINGS.policyVerificationTitleEnglish;
    const policyVerificationSectionATitle =
      typeof patch.policyVerificationSectionATitle === 'string'
        ? (patch.policyVerificationSectionATitle.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policyVerificationSectionATitle)
        : this.branding.policyVerificationSectionATitle ||
          DEFAULT_BRANDING_SETTINGS.policyVerificationSectionATitle;
    const policyVerificationSectionBTitle =
      typeof patch.policyVerificationSectionBTitle === 'string'
        ? (patch.policyVerificationSectionBTitle.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policyVerificationSectionBTitle)
        : this.branding.policyVerificationSectionBTitle ||
          DEFAULT_BRANDING_SETTINGS.policyVerificationSectionBTitle;
    const policyVerificationSectionCTitle =
      typeof patch.policyVerificationSectionCTitle === 'string'
        ? (patch.policyVerificationSectionCTitle.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policyVerificationSectionCTitle)
        : this.branding.policyVerificationSectionCTitle ||
          DEFAULT_BRANDING_SETTINGS.policyVerificationSectionCTitle;
    const policyVerificationPreparedByLabel =
      typeof patch.policyVerificationPreparedByLabel === 'string'
        ? (patch.policyVerificationPreparedByLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policyVerificationPreparedByLabel)
        : this.branding.policyVerificationPreparedByLabel ||
          DEFAULT_BRANDING_SETTINGS.policyVerificationPreparedByLabel;
    const policyVerificationApprovedByLabel =
      typeof patch.policyVerificationApprovedByLabel === 'string'
        ? (patch.policyVerificationApprovedByLabel.trim().slice(0, 160) ||
            DEFAULT_BRANDING_SETTINGS.policyVerificationApprovedByLabel)
        : this.branding.policyVerificationApprovedByLabel ||
          DEFAULT_BRANDING_SETTINGS.policyVerificationApprovedByLabel;
    const policyVerificationTermsNote =
      typeof patch.policyVerificationTermsNote === 'string'
        ? patch.policyVerificationTermsNote.trim().slice(0, 1000)
        : this.branding.policyVerificationTermsNote ??
          DEFAULT_BRANDING_SETTINGS.policyVerificationTermsNote;
    const policyVerificationDateFormat = normalizeCalendarDateFormat(
      patch.policyVerificationDateFormat,
      this.branding.policyVerificationDateFormat || 'both'
    );
    const policyVerificationShowLogos =
      typeof patch.policyVerificationShowLogos === 'boolean'
        ? patch.policyVerificationShowLogos
        : this.branding.policyVerificationShowLogos !== false;
    const policyVerificationShowThirdPartyLimits =
      typeof patch.policyVerificationShowThirdPartyLimits === 'boolean'
        ? patch.policyVerificationShowThirdPartyLimits
        : this.branding.policyVerificationShowThirdPartyLimits !== false;
    const policyVerificationShowSignatureLine =
      typeof patch.policyVerificationShowSignatureLine === 'boolean'
        ? patch.policyVerificationShowSignatureLine
        : this.branding.policyVerificationShowSignatureLine !== false;
    const footerHeadline =
      typeof patch.footerHeadline === 'string' && patch.footerHeadline.trim()
        ? patch.footerHeadline.trim()
        : this.branding.footerHeadline;
    const footerContactLine =
      typeof patch.footerContactLine === 'string'
        ? patch.footerContactLine.trim()
        : this.branding.footerContactLine;
    const footerCopyright =
      typeof patch.footerCopyright === 'string'
        ? patch.footerCopyright.trim()
        : this.branding.footerCopyright;
    const sidebarBgColor =
      patch.sidebarBgColor !== undefined
        ? sanitizeHexColor(
            patch.sidebarBgColor,
            'Sidebar background color',
            this.branding.sidebarBgColor || DEFAULT_BRANDING_SETTINGS.sidebarBgColor
          )
        : this.branding.sidebarBgColor || DEFAULT_BRANDING_SETTINGS.sidebarBgColor;
    const sidebarTextColor =
      patch.sidebarTextColor !== undefined
        ? sanitizeHexColor(
            patch.sidebarTextColor,
            'Sidebar foreground color',
            this.branding.sidebarTextColor || DEFAULT_BRANDING_SETTINGS.sidebarTextColor
          )
        : this.branding.sidebarTextColor || DEFAULT_BRANDING_SETTINGS.sidebarTextColor;
    const buttonBgColor =
      patch.buttonBgColor !== undefined
        ? sanitizeHexColor(
            patch.buttonBgColor,
            'Button background color',
            this.branding.buttonBgColor || DEFAULT_BRANDING_SETTINGS.buttonBgColor
          )
        : this.branding.buttonBgColor || DEFAULT_BRANDING_SETTINGS.buttonBgColor;
    const buttonTextColor =
      patch.buttonTextColor !== undefined
        ? sanitizeHexColor(
            patch.buttonTextColor,
            'Button foreground color',
            this.branding.buttonTextColor || DEFAULT_BRANDING_SETTINGS.buttonTextColor
          )
        : this.branding.buttonTextColor || DEFAULT_BRANDING_SETTINGS.buttonTextColor;

    this.branding = {
      organizationName,
      organizationNameAmharic,
      organizationShortName,
      idPrefix,
      logoDataUrl,
      logoAlt,
      policeReportLogoDataUrl,
      policeReportLogoLayout,
      policeReportHeaderAmharic,
      policeReportDistrictAmharic,
      policeReportTitleAmharic,
      policeReportSubjectAmharic,
      policeReportBodyParagraph1,
      policeReportBodyParagraph2,
      policeReportClosingText,
      policeReportDefaultDepartment,
      policeReportDefaultCity,
      policeReportDepartments,
      policeReportAttachmentNote,
      policeReportFormTitleAmharic,
      includePoliceInvestigationForm,
      policeReportAttachmentSource,
      ...(policeReportAttachmentFile ? { policeReportAttachmentFile } : {}),
      policeReportRequestDateFormat,
      policeReportAccidentDateFormat,
      requirePoliceReportBeforeAssessment,
      workOrderLogoDataUrl,
      workOrderLogoLayout,
      workOrderHeaderAmharic,
      workOrderHeaderTitle,
      workOrderHeaderSubtitle,
      workOrderHeaderBorderColor,
      workOrderHeaderBorderStyle,
      workOrderTitleAmharic,
      workOrderTitleEnglish,
      workOrderDealerTitleAmharic,
      workOrderDealerTitleEnglish,
      workOrderSubjectAmharic,
      workOrderSubjectEnglish,
      workOrderBodyAmharic,
      workOrderBodyEnglish,
      workOrderTermsNote,
      workOrderShowSeal,
      workOrderShowPartsTable,
      policeReportHeaderTitle,
      policeReportHeaderSubtitle,
      preliminarySurveyLogoDataUrl,
      preliminarySurveyLogoLayout,
      preliminarySurveyHeaderAmharic,
      preliminarySurveyHeaderTitle,
      preliminarySurveyHeaderSubtitle,
      preliminarySurveyReportTitleAmharic,
      preliminarySurveyReportTitleEnglish,
      preliminarySurveyShowDistrict,
      preliminarySurveyShowSeal,
      preliminarySurveyHeaderBorderColor,
      preliminarySurveyHeaderBorderStyle,
      releaseRequestLogoDataUrl,
      releaseRequestRightLogoDataUrl,
      releaseRequestLogoLayout,
      releaseRequestHeaderAmharic,
      releaseRequestDistrictAmharic,
      releaseRequestTitleLine1Amharic,
      releaseRequestTitleLine2Amharic,
      releaseRequestBodyParagraph1,
      releaseRequestBodyParagraph2,
      releaseRequestClosingText,
      releaseRequestDefaultCity,
      releaseRequestDateFormat,
      releaseRequestShowLogos,
      releaseRequestShowSignatureLine,
      releaseRequestApprovalLabel,
      recoveryReleaseLogoDataUrl,
      recoveryReleaseRightLogoDataUrl,
      recoveryReleaseLogoLayout,
      recoveryReleaseHeaderAmharic,
      recoveryReleaseDistrictAmharic,
      recoveryReleaseTitleAmharic,
      recoveryReleaseTitleEnglish,
      recoveryReleaseBodyParagraph1,
      recoveryReleaseBodyParagraph2,
      recoveryReleaseClosingText,
      recoveryReleaseDefaultCity,
      recoveryReleaseDefaultLocation,
      recoveryReleaseDateFormat,
      recoveryReleaseShowLogos,
      recoveryReleaseShowSignatureLine,
      satisfactionFormLogoDataUrl,
      satisfactionFormRightLogoDataUrl,
      satisfactionFormLogoLayout,
      satisfactionFormHeaderAmharic,
      satisfactionFormDistrictAmharic,
      satisfactionFormTitleAmharic,
      satisfactionFormTitleEnglish,
      satisfactionFormSubtitleLine1Amharic,
      satisfactionFormSubtitleLine2Amharic,
      satisfactionFormUnchangedPartsHeading,
      satisfactionFormEnglishDeclarationText,
      satisfactionFormShowEnglishSection,
      satisfactionFormIntroText,
      satisfactionFormDeclarationText,
      satisfactionFormSignatureLabel,
      satisfactionFormDefaultCity,
      satisfactionFormDateFormat,
      satisfactionFormShowLogos,
      satisfactionFormShowSignatureLine,
      postRepairAssessmentLogoDataUrl,
      postRepairAssessmentRightLogoDataUrl,
      postRepairAssessmentLogoLayout,
      postRepairAssessmentHeaderAmharic,
      postRepairAssessmentDistrictAmharic,
      postRepairAssessmentTitleAmharic,
      postRepairAssessmentTitleEnglish,
      postRepairAssessmentRequestTitle,
      postRepairAssessmentToLabel,
      postRepairAssessmentFromLabel,
      postRepairAssessmentKindLabel,
      postRepairAssessmentSurveyReportHeading,
      postRepairAssessmentIntroNote,
      postRepairAssessmentChecklistItems,
      postRepairAssessmentTermsNote,
      postRepairAssessmentDateFormat,
      postRepairAssessmentShowLogos,
      postRepairAssessmentShowSignatureLine,
      towingRequestLogoDataUrl,
      towingRequestRightLogoDataUrl,
      towingRequestLogoLayout,
      towingRequestHeaderAmharic,
      towingRequestDistrictAmharic,
      towingRequestTitleLine1Amharic,
      towingRequestTitleLine2Amharic,
      towingRequestFaxLabel,
      towingRequestFaxNumber,
      towingRequestRequesterSectionTitle,
      towingRequestRecoverySectionTitle,
      towingRequestRequesterRoleCaption,
      towingRequestRecoverySupervisorLabel,
      towingRequestShowRecoverySection,
      towingRequestBodyParagraph1,
      towingRequestBodyParagraph2,
      towingRequestClosingText,
      towingRequestDefaultCity,
      towingRequestDateFormat,
      towingRequestShowLogos,
      towingRequestShowSignatureLine,
      towingRequestShowDetailsTable,
      handoverFormLogoDataUrl,
      handoverFormRightLogoDataUrl,
      handoverFormLogoLayout,
      handoverFormHeaderAmharic,
      handoverFormDistrictAmharic,
      handoverFormTitleAmharic,
      handoverFormTitleEnglish,
      handoverFormSection1Title,
      handoverFormSection2Title,
      handoverFormDefaultYardLocation,
      handoverFormReceivedByLabel,
      handoverFormDeliveredByLabel,
      handoverFormTermsNote,
      handoverFormDateFormat,
      handoverFormShowLogos,
      handoverFormShowChecklist,
      investigationReportLogoDataUrl,
      investigationReportRightLogoDataUrl,
      investigationReportLogoLayout,
      investigationReportHeaderAmharic,
      investigationReportDistrictAmharic,
      investigationReportTitleAmharic,
      investigationReportTitleEnglish,
      investigationReportFrontSectionTitle,
      investigationReportBackSectionTitle,
      investigationReportBackIntroNote,
      investigationReportBackCustomItems,
      investigationReportRecommendationLabel,
      investigationReportInvestigatorLabel,
      investigationReportReviewerLabel,
      investigationReportTermsNote,
      investigationReportDateFormat,
      investigationReportShowLogos,
      investigationReportIncludeBackPage,
      investigationReportShowPhotoGallery,
      policyVerificationLogoDataUrl,
      policyVerificationRightLogoDataUrl,
      policyVerificationLogoLayout,
      policyVerificationHeaderAmharic,
      policyVerificationDistrictAmharic,
      policyVerificationTitleAmharic,
      policyVerificationTitleEnglish,
      policyVerificationSectionATitle,
      policyVerificationSectionBTitle,
      policyVerificationSectionCTitle,
      policyVerificationPreparedByLabel,
      policyVerificationApprovedByLabel,
      policyVerificationTermsNote,
      policyVerificationDateFormat,
      policyVerificationShowLogos,
      policyVerificationShowThirdPartyLimits,
      policyVerificationShowSignatureLine,
      footerHeadline,
      footerContactLine,
      footerCopyright,
      sidebarBgColor,
      sidebarTextColor,
      buttonBgColor,
      buttonTextColor,
      updatedAt: nowEat(),
      updatedBy: actor.username,
    };

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || 'system-wide',
      'DYNAMIC_BRANDING_UPDATED',
      'SITE-SETTINGS',
      `Updated site logo, document headers, sidebar & button colors, and footer settings (${organizationShortName}).`
    );
    this.persist();
    return this.branding;
  }

  resetBranding(actor: StoredUser): SiteBrandingSettings {
    this.branding = {
      ...DEFAULT_BRANDING_SETTINGS,
      updatedAt: nowEat(),
      updatedBy: actor.username,
    };
    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || 'system-wide',
      'DYNAMIC_BRANDING_RESET',
      'SITE-SETTINGS',
      'Reset site logo and footer settings to defaults.'
    );
    this.persist();
    return this.branding;
  }

  authenticate(
    portalType: 'staff' | 'garage',
    usernameRaw: string,
    password: string
  ): { user: StoredUser } | { error: string; status: number } {
    const username = usernameRaw.trim().toLowerCase();
    if (!username || !password) {
      return { error: 'Username and password are required.', status: 400 };
    }

    const lock = this.lockouts.get(username);
    if (lock && lock.lockedUntilMs > Date.now()) {
      this.addLoginHistory(username, portalType, 'Locked', 'Account temporarily locked after repeated failures.');
      return {
        error: 'Account temporarily locked due to repeated failed attempts. Try again in a few minutes.',
        status: 423,
      };
    }

    // Check configured env override for superadmin / sysadmin
    const envAdminPass = this.getEnvAdminPasscode();
    if (
      portalType === 'staff' &&
      (username === 'superadmin' || username === 'sysadmin') &&
      envAdminPass
    ) {
      const a = Buffer.from(password, 'utf8');
      const b = Buffer.from(envAdminPass, 'utf8');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const envUser = this.ensureEnvAdminUser(envAdminPass);
        envUser.lastLoginAt = nowEat();
        this.lockouts.delete(username);
        this.addLoginHistory(username, portalType, 'Success', 'Authenticated via configured admin secret.');
        return { user: envUser };
      }
    }

    const user = this.users.find((u) => u.username === username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      const prevFailures = lock?.failures || 0;
      const nextFailures = prevFailures + 1;
      if (nextFailures >= MAX_FAILED_LOGINS) {
        this.lockouts.set(username, {
          failures: nextFailures,
          lockedUntilMs: Date.now() + LOCKOUT_DURATION_MS,
        });
        this.addLoginHistory(username, portalType, 'Locked', '5 consecutive invalid password attempts.');
        return {
          error: 'Too many failed login attempts. Account temporarily locked for 5 minutes.',
          status: 423,
        };
      }
      this.lockouts.set(username, { failures: nextFailures, lockedUntilMs: 0 });
      this.addLoginHistory(username, portalType, 'Denied', 'Invalid username or password.');
      return { error: 'Invalid username or password.', status: 401 };
    }

    if (user.portalType !== portalType) {
      this.addLoginHistory(
        username,
        portalType,
        'Denied',
        `Attempted ${portalType} portal login with ${user.portalType} credentials.`
      );
      return {
        error:
          user.portalType === 'garage'
            ? 'This account belongs to a Registered Garage. Please sign in on the Garage Portal tab.'
            : 'This account belongs to Internal Staff. Please sign in on the Staff Portal tab.',
        status: 403,
      };
    }

    if (user.status !== 'Active') {
      this.addLoginHistory(username, portalType, 'Denied', `Account status is ${user.status}.`);
      return {
        error:
          user.status === 'Pending Approval'
            ? 'Garage registration is pending System Admin approval.'
            : `Account is currently ${user.status.toLowerCase()}. Contact System Administration.`,
        status: 403,
      };
    }

    this.lockouts.delete(username);
    user.lastLoginAt = nowEat();
    this.addLoginHistory(username, portalType, 'Success', 'Session authenticated.');
    this.persist();
    return { user };
  }

  createGarageByAdmin(
    actor: StoredUser,
    input: {
      garageName: string;
      vehicleTypeServiced: VehicleTypeServiced;
      location: string;
      address: string;
      email: string;
      phone: string;
      username: string;
      password: string;
      tradeLicenseNo?: string;
      status?: AccountStatus;
      isDealer?: boolean;
    }
  ): PortalUserPublic {
    const garageName = (input.garageName || '').trim();
    const location = (input.location || '').trim();
    const address = (input.address || '').trim();
    const email = (input.email || '').trim();
    const phone = (input.phone || '').trim();
    const username = (input.username || '').trim().toLowerCase();
    const password = input.password || '';
    const tradeLicenseNo = (input.tradeLicenseNo || '').trim() || `GAR-${Math.floor(1000 + Math.random() * 9000)}`;
    const isDealer = Boolean(input.isDealer);

    if (!garageName) {
      throw new Error('Garage Name is required.');
    }
    if (!isValidVehicleType(input.vehicleTypeServiced)) {
      throw new Error('Select a valid Vehicle Type Serviced.');
    }
    if (!location) {
      throw new Error('Location (city, town, or area) is required.');
    }
    if (!address) {
      throw new Error('Full physical address is required.');
    }
    if (!email || !email.includes('@')) {
      throw new Error('A valid official email address is required.');
    }
    if (!phone) {
      throw new Error('Primary contact phone number is required.');
    }
    if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      throw new Error('Username must be at least 3 characters (letters, numbers, dots, underscores, or hyphens).');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    if (this.users.some((u) => u.username === username)) {
      throw new Error('Duplicate username rejected (UM-008).');
    }

    const garageId = `garage-${username}-${Date.now().toString().slice(-4)}`;

    const newGarage: StoredUser = {
      id: `usr-gar-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      employeeId: tradeLicenseNo,
      fullName: garageName,
      username,
      email,
      phone,
      department: 'Authorized Repair Network',
      userGroup: 'External Garage',
      roles: ['Garage Partner'],
      crossBranchAccess: false,
      reportingManager: 'Garage Supervisor',
      status: input.status === 'Pending Approval' ? 'Pending Approval' : 'Active',
      portalType: 'garage',
      garageId,
      garageName,
      tradeLicenseNo,
      vehicleTypeServiced: input.vehicleTypeServiced,
      garageLocation: location,
      garageAddress: address,
      isDealer,
      createdAt: nowEat(),
      passwordHash: hashPassword(password),
    };

    this.users.push(newGarage);
    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || 'system-wide',
      'GARAGE_REGISTERED_BY_ADMIN',
      newGarage.username,
      `Registered ${isDealer ? 'authorized dealer' : 'independent garage'} "${garageName}" (${input.vehicleTypeServiced}) at ${location}.`
    );
    this.persist();
    return this.toPublicUser(newGarage);
  }

  bulkCreateGaragesByAdmin(
    actor: StoredUser,
    rows: Array<{
      rowNumber?: number;
      garageName?: string;
      vehicleTypeServiced?: string;
      location?: string;
      address?: string;
      email?: string;
      phone?: string;
      username?: string;
      password?: string;
      tradeLicenseNo?: string;
      status?: string;
      isDealer?: string | boolean;
    }>,
    defaultPassword?: string
  ): {
    createdCount: number;
    failedCount: number;
    results: Array<{
      rowNumber: number;
      status: 'created' | 'failed';
      label: string;
      error?: string;
    }>;
    garages: PortalUserPublic[];
  } {
    const normalizeVehicleType = (raw?: string): VehicleTypeServiced => {
      const val = String(raw || '').trim().toLowerCase();
      if (val === 'heavy' || val === 'heavy vehicles' || val === 'heavy vehicle') {
        return 'Heavy Vehicles';
      }
      if (val === 'light' || val === 'light vehicles' || val === 'light vehicle') {
        return 'Light Vehicles';
      }
      if (
        val === 'both' ||
        val === 'both heavy and light' ||
        val === 'both heavy and light vehicles' ||
        val === 'heavy and light'
      ) {
        return 'Both Heavy and Light Vehicles';
      }
      throw new Error(
        `Invalid Vehicle Type "${raw || ''}". Use Heavy Vehicles, Light Vehicles, or Both Heavy and Light Vehicles.`
      );
    };

    const normalizeIsDealer = (raw?: string | boolean): boolean => {
      if (typeof raw === 'boolean') return raw;
      const val = String(raw || '').trim().toLowerCase();
      if (
        !val ||
        val === 'no' ||
        val === 'n' ||
        val === 'false' ||
        val === '0' ||
        val === 'not dealer' ||
        val === 'non-dealer' ||
        val === 'non dealer' ||
        val === 'independent' ||
        val === 'independent garage'
      ) {
        return false;
      }
      if (
        val === 'yes' ||
        val === 'y' ||
        val === 'true' ||
        val === '1' ||
        val === 'dealer' ||
        val === 'authorized dealer'
      ) {
        return true;
      }
      throw new Error(
        `Invalid Dealer value "${raw || ''}". Use Yes / Dealer or No / Not Dealer.`
      );
    };

    const results: Array<{
      rowNumber: number;
      status: 'created' | 'failed';
      label: string;
      error?: string;
    }> = [];
    const createdGarages: PortalUserPublic[] = [];

    rows.forEach((row, idx) => {
      const rowNumber = typeof row.rowNumber === 'number' ? row.rowNumber : idx + 2;
      const garageName = String(row.garageName || '').trim();
      const username = String(row.username || '').trim().toLowerCase();
      const label = garageName || username || `Row ${rowNumber}`;
      try {
        const vehicleTypeServiced = normalizeVehicleType(row.vehicleTypeServiced);
        const isDealer = normalizeIsDealer(row.isDealer);
        const rawStatus = String(row.status || '').trim().toLowerCase();
        const status: AccountStatus =
          rawStatus === 'pending' || rawStatus === 'pending approval'
            ? 'Pending Approval'
            : 'Active';
        const password = String(row.password || defaultPassword || '');

        const created = this.createGarageByAdmin(actor, {
          garageName,
          vehicleTypeServiced,
          location: String(row.location || ''),
          address: String(row.address || ''),
          email: String(row.email || ''),
          phone: String(row.phone || ''),
          username,
          password,
          tradeLicenseNo: row.tradeLicenseNo ? String(row.tradeLicenseNo) : undefined,
          status,
          isDealer,
        });
        createdGarages.push(created);
        results.push({
          rowNumber,
          status: 'created',
          label: `${created.garageName || label} (${created.username})`,
        });
      } catch (err) {
        results.push({
          rowNumber,
          status: 'failed',
          label,
          error: err instanceof Error ? err.message : 'Unable to register garage.',
        });
      }
    });

    if (createdGarages.length > 0) {
      this.addAudit(
        actor.username,
        actor.roles.join(', '),
        actor.branchId || 'system-wide',
        'GARAGE_BULK_IMPORT',
        `${createdGarages.length} garages`,
        `Bulk imported ${createdGarages.length} garage account(s) from Excel (${results.length - createdGarages.length} failed).`
      );
      this.persist();
    }

    return {
      createdCount: createdGarages.length,
      failedCount: results.length - createdGarages.length,
      results,
      garages: createdGarages,
    };
  }

  createStaffByAdmin(
    actor: StoredUser,
    input: {
      employeeId: string;
      title?: string;
      titleAmharic?: string;
      fullName: string;
      fullNameAmharic?: string;
      username: string;
      email: string;
      phone: string;
      department: string;
      userGroup: UserGroup;
      roles: StaffRole[];
      branchId: string;
      crossBranchAccess: boolean;
      reportingManager: string;
      password: string;
    }
  ): PortalUserPublic {
    const username = (input.username || '').trim().toLowerCase();
    const title = (input.title || '').trim().slice(0, 60);
    const titleAmharic = (input.titleAmharic || '').trim().slice(0, 100);
    const fullName = (input.fullName || '').trim();
    const fullNameAmharic = (input.fullNameAmharic || '').trim().slice(0, 140);
    const password = input.password || '';
    if (!fullName || username.length < 3 || password.length < 8) {
      throw new Error('Full name, username (min 3 chars), and password (min 8 chars) are required.');
    }
    if (this.users.some((u) => u.username === username)) {
      throw new Error('Duplicate username rejected (UM-008).');
    }

    const validRoles = Array.from(
      new Set(
        (input.roles || [])
          .map((r) => String(r).trim() as StaffRole)
          .filter(
            (r) =>
              Boolean(r) &&
              r !== 'Garage Partner' &&
              this.roleMatrix.some((entry) => entry.role === r)
          )
      )
    );
    if (validRoles.length === 0) {
      throw new Error('Select at least one registered internal staff role.');
    }

    const hasAdminRole = validRoles.some(
      (r) => r === 'Super Admin' || r === 'System Admin'
    );
    const hasBusinessRole = validRoles.some(
      (r) => r !== 'Super Admin' && r !== 'System Admin'
    );
    if (hasAdminRole && hasBusinessRole) {
      throw new Error(
        'Separation of duties violation: Super Admin / System Admin roles cannot be combined with operational or underwriting roles.'
      );
    }

    const staffGroup: UserGroup =
      input.userGroup === 'External Garage' ? 'Operational' : input.userGroup;
    const isAdminAccount = validRoles.every(
      (r) => r === 'Super Admin' || r === 'System Admin'
    );
    const requestedBranchId = (input.branchId || '').trim();
    const matchedBranch = requestedBranchId
      ? this.branches.find((b) => b.id === requestedBranchId)
      : undefined;

    if (this.branches.length === 0 && !isAdminAccount) {
      throw new Error(
        'Create at least one branch in Branch Management before registering branch staff.'
      );
    }
    if (requestedBranchId && !matchedBranch) {
      throw new Error('Selected branch does not exist.');
    }
    if (!matchedBranch && !isAdminAccount) {
      throw new Error('Select a valid assigned branch for this staff member.');
    }
    const branchId = matchedBranch?.id;

    const user: StoredUser = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      employeeId:
        (input.employeeId || '').trim() ||
        `${this.getIdPrefix()}${Math.floor(1000 + Math.random() * 9000)}`,
      ...(title ? { title } : {}),
      ...(titleAmharic ? { titleAmharic } : {}),
      fullName,
      ...(fullNameAmharic ? { fullNameAmharic } : {}),
      username,
      email: (input.email || '').trim() || `${username}@eic.com.et`,
      phone: (input.phone || '').trim() || '+251 11 551 2400',
      department: (input.department || '').trim() || 'Motor Claims Operations',
      userGroup: staffGroup,
      roles: validRoles,
      ...(branchId ? { branchId } : {}),
      crossBranchAccess: isAdminAccount ? true : Boolean(input.crossBranchAccess),
      reportingManager: (input.reportingManager || '').trim() || 'Branch Manager',
      status: 'Active',
      portalType: 'staff',
      createdAt: nowEat(),
      passwordHash: hashPassword(password),
    };

    this.users.push(user);
    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || 'system-wide',
      'STAFF_USER_CREATED',
      user.username,
      `Registered staff user ${title ? `${title} ` : ''}${user.fullName} (${user.roles.join(', ')}) in branch ${user.branchId || 'system-wide'}.`
    );
    this.persist();
    return this.toPublicUser(user);
  }

  bulkCreateStaffByAdmin(
    actor: StoredUser,
    rows: Array<{
      rowNumber?: number;
      employeeId?: string;
      title?: string;
      titleAmharic?: string;
      fullName?: string;
      fullNameAmharic?: string;
      username?: string;
      email?: string;
      phone?: string;
      department?: string;
      userGroup?: string;
      roles?: string[] | string;
      branch?: string;
      branchId?: string;
      crossBranchAccess?: boolean | string;
      reportingManager?: string;
      password?: string;
    }>,
    defaultPassword?: string
  ): {
    createdCount: number;
    failedCount: number;
    results: Array<{
      rowNumber: number;
      status: 'created' | 'failed';
      label: string;
      error?: string;
    }>;
    users: PortalUserPublic[];
  } {
    const resolveBranchId = (rawBranch?: string): string => {
      const ref = String(rawBranch || '').trim();
      if (!ref) return '';
      const lower = ref.toLowerCase();
      const matched = this.branches.find(
        (b) =>
          b.id.toLowerCase() === lower ||
          b.code.toLowerCase() === lower ||
          b.name.toLowerCase() === lower
      );
      if (!matched) {
        throw new Error(`Assigned branch "${ref}" was not found.`);
      }
      return matched.id;
    };

    const resolveRoles = (rawRoles?: string[] | string): StaffRole[] => {
      const parts = Array.isArray(rawRoles)
        ? rawRoles
        : String(rawRoles || '')
            .split(/[,;|]+/)
            .map((s) => s.trim())
            .filter(Boolean);
      const resolved: StaffRole[] = [];
      for (const p of parts) {
        const entry = this.roleMatrix.find(
          (r) => r.role !== 'Garage Partner' && r.role.toLowerCase() === p.toLowerCase()
        );
        if (!entry) {
          throw new Error(`Unknown staff role "${p}".`);
        }
        resolved.push(entry.role);
      }
      if (resolved.length === 0) {
        throw new Error('At least one valid staff role is required.');
      }
      return resolved;
    };

    const resolveUserGroup = (rawGroup: string | undefined, primaryRole: StaffRole): UserGroup => {
      const g = String(rawGroup || '').trim().toLowerCase();
      if (g === 'operational') return 'Operational';
      if (g === 'technical') return 'Technical';
      if (g === 'non-technical' || g === 'nontechnical') return 'Non-Technical';
      if (g === 'system administration' || g === 'admin') return 'System Administration';
      if (g) {
        throw new Error(`Invalid User Group "${rawGroup}".`);
      }
      const matchedMatrix = this.roleMatrix.find((r) => r.role === primaryRole);
      if (matchedMatrix && matchedMatrix.userGroup !== 'External Garage') {
        return matchedMatrix.userGroup;
      }
      return 'Operational';
    };

    const parseBool = (val?: boolean | string): boolean => {
      if (typeof val === 'boolean') return val;
      const s = String(val || '').trim().toLowerCase();
      return s === 'true' || s === 'yes' || s === '1' || s === 'y';
    };

    const results: Array<{
      rowNumber: number;
      status: 'created' | 'failed';
      label: string;
      error?: string;
    }> = [];
    const createdUsers: PortalUserPublic[] = [];

    rows.forEach((row, idx) => {
      const rowNumber = typeof row.rowNumber === 'number' ? row.rowNumber : idx + 2;
      const fullName = String(row.fullName || '').trim();
      const username = String(row.username || '').trim().toLowerCase();
      const label = fullName || username || `Row ${rowNumber}`;
      try {
        if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
          throw new Error(
            'Username must be at least 3 characters (letters, numbers, dots, underscores, or hyphens).'
          );
        }
        const roles = resolveRoles(row.roles);
        const userGroup = resolveUserGroup(row.userGroup, roles[0]);
        const branchId = resolveBranchId(row.branchId || row.branch);
        const password = String(row.password || defaultPassword || '');

        const created = this.createStaffByAdmin(actor, {
          employeeId: String(row.employeeId || ''),
          title: row.title ? String(row.title) : undefined,
          titleAmharic: row.titleAmharic ? String(row.titleAmharic) : undefined,
          fullName,
          fullNameAmharic: row.fullNameAmharic ? String(row.fullNameAmharic) : undefined,
          username,
          email: String(row.email || ''),
          phone: String(row.phone || ''),
          department: String(row.department || ''),
          userGroup,
          roles,
          branchId,
          crossBranchAccess: parseBool(row.crossBranchAccess),
          reportingManager: String(row.reportingManager || ''),
          password,
        });
        createdUsers.push(created);
        results.push({
          rowNumber,
          status: 'created',
          label: `${created.fullName} (${created.username})`,
        });
      } catch (err) {
        results.push({
          rowNumber,
          status: 'failed',
          label,
          error: err instanceof Error ? err.message : 'Unable to register staff account.',
        });
      }
    });

    if (createdUsers.length > 0) {
      this.addAudit(
        actor.username,
        actor.roles.join(', '),
        actor.branchId || 'system-wide',
        'STAFF_BULK_IMPORT',
        `${createdUsers.length} staff accounts`,
        `Bulk imported ${createdUsers.length} internal staff account(s) from Excel (${results.length - createdUsers.length} failed).`
      );
      this.persist();
    }

    return {
      createdCount: createdUsers.length,
      failedCount: results.length - createdUsers.length,
      results,
      users: createdUsers,
    };
  }

  createUserByAdmin(
    actor: StoredUser,
    input: {
      employeeId?: string;
      title?: string;
      titleAmharic?: string;
      fullName?: string;
      fullNameAmharic?: string;
      username: string;
      email: string;
      phone: string;
      department?: string;
      userGroup?: UserGroup;
      roles?: StaffRole[];
      branchId?: string;
      crossBranchAccess?: boolean;
      reportingManager?: string;
      portalType: 'staff' | 'garage';
      garageName?: string;
      tradeLicenseNo?: string;
      vehicleTypeServiced?: VehicleTypeServiced;
      location?: string;
      address?: string;
      isDealer?: boolean;
      password: string;
    }
  ): PortalUserPublic {
    if (input.portalType === 'garage') {
      return this.createGarageByAdmin(actor, {
        garageName: input.garageName || input.fullName || '',
        vehicleTypeServiced: input.vehicleTypeServiced || 'Both Heavy and Light Vehicles',
        location: input.location || '',
        address: input.address || '',
        email: input.email,
        phone: input.phone,
        username: input.username,
        password: input.password,
        tradeLicenseNo: input.tradeLicenseNo,
        isDealer: Boolean(input.isDealer),
      });
    }
    return this.createStaffByAdmin(actor, {
      employeeId: input.employeeId || '',
      title: input.title || '',
      titleAmharic: input.titleAmharic || '',
      fullName: input.fullName || '',
      fullNameAmharic: input.fullNameAmharic || '',
      username: input.username,
      email: input.email,
      phone: input.phone,
      department: input.department || 'Motor Claims Operations',
      userGroup: input.userGroup || 'Operational',
      roles: input.roles || ['Claim Adjuster'],
      branchId: input.branchId || '',
      crossBranchAccess: Boolean(input.crossBranchAccess),
      reportingManager: input.reportingManager || 'Branch Manager',
      password: input.password,
    });
  }

  updateUserByAdmin(
    actor: StoredUser,
    userId: string,
    patch: {
      status?: AccountStatus;
      title?: string;
      titleAmharic?: string;
      fullName?: string;
      fullNameAmharic?: string;
      branchId?: string;
      userGroup?: UserGroup;
      roles?: StaffRole[];
      crossBranchAccess?: boolean;
      newPassword?: string;
      garageName?: string;
      vehicleTypeServiced?: VehicleTypeServiced;
      garageLocation?: string;
      garageAddress?: string;
      isDealer?: boolean;
      email?: string;
      phone?: string;
    }
  ): PortalUserPublic {
    const target = this.users.find((u) => u.id === userId);
    if (!target) {
      throw new Error('User not found.');
    }

    const remainingActiveAdmins = this.users.filter(
      (u) => u.id !== target.id && u.status === 'Active' && this.isAdminUser(u)
    );

    if (patch.status) {
      if (
        patch.status !== 'Active' &&
        this.isAdminUser(target) &&
        remainingActiveAdmins.length === 0
      ) {
        throw new Error('Cannot deactivate or suspend the last active admin account.');
      }
      target.status = patch.status;
    }

    if (target.portalType === 'staff') {
      if (patch.title !== undefined) {
        const trimmedTitle = String(patch.title || '').trim().slice(0, 60);
        if (trimmedTitle) {
          target.title = trimmedTitle;
        } else {
          delete target.title;
        }
      }

      if (patch.titleAmharic !== undefined) {
        const trimmedTitleAmharic = String(patch.titleAmharic || '').trim().slice(0, 100);
        if (trimmedTitleAmharic) {
          target.titleAmharic = trimmedTitleAmharic;
        } else {
          delete target.titleAmharic;
        }
      }

      if (patch.fullName !== undefined) {
        const trimmedName = String(patch.fullName || '').trim();
        if (!trimmedName) {
          throw new Error('Staff full name cannot be empty.');
        }
        target.fullName = trimmedName;
      }

      if (patch.fullNameAmharic !== undefined) {
        const trimmedAmharicName = String(patch.fullNameAmharic || '').trim().slice(0, 140);
        if (trimmedAmharicName) {
          target.fullNameAmharic = trimmedAmharicName;
        } else {
          delete target.fullNameAmharic;
        }
      }

      if (patch.branchId !== undefined) {
        const trimmedBranch = patch.branchId.trim();
        if (trimmedBranch === '') {
          const effectiveRoles = patch.roles ?? target.roles;
          const willBeAdmin = effectiveRoles.some(
            (r) => r === 'Super Admin' || r === 'System Admin'
          );
          if (!willBeAdmin) {
            throw new Error('Select a valid assigned branch for this staff member.');
          }
          delete target.branchId;
        } else {
          const branchExists = this.branches.some((b) => b.id === trimmedBranch);
          if (!branchExists) {
            throw new Error('Selected branch does not exist.');
          }
          target.branchId = trimmedBranch;
        }
      }

      if (patch.roles !== undefined) {
        if (!Array.isArray(patch.roles) || patch.roles.length === 0) {
          throw new Error('At least one staff role is required.');
        }
        const cleanedRoles = Array.from(
          new Set(patch.roles.map((r) => String(r).trim()).filter(Boolean))
        ) as StaffRole[];
        if (cleanedRoles.length === 0) {
          throw new Error('At least one staff role is required.');
        }
        for (const role of cleanedRoles) {
          if (role === 'Garage Partner' || !this.roleMatrix.some((m) => m.role === role)) {
            throw new Error(`Invalid or unregistered staff role: "${role}".`);
          }
        }
        const hasAdminRole = cleanedRoles.some(
          (r) => r === 'Super Admin' || r === 'System Admin'
        );
        const hasBusinessRole = cleanedRoles.some(
          (r) => r !== 'Super Admin' && r !== 'System Admin'
        );
        if (hasAdminRole && hasBusinessRole) {
          throw new Error(
            'Separation of duties violation: Super Admin / System Admin roles cannot be combined with operational or underwriting roles.'
          );
        }
        const resolvedGroupFromPrimary = this.roleMatrix.find(
          (m) => m.role === cleanedRoles[0]
        )?.userGroup;
        const nextUserGroup =
          patch.userGroup ||
          (resolvedGroupFromPrimary && resolvedGroupFromPrimary !== 'External Garage'
            ? resolvedGroupFromPrimary
            : target.userGroup);
        const nextIsAdmin =
          cleanedRoles.includes('Super Admin') ||
          cleanedRoles.includes('System Admin') ||
          nextUserGroup === 'System Administration';
        if (this.isAdminUser(target) && !nextIsAdmin && remainingActiveAdmins.length === 0) {
          throw new Error('Cannot remove administrative role from the last active admin account.');
        }
        target.roles = cleanedRoles;

        if (!patch.userGroup) {
          const primaryMatrix = this.roleMatrix.find((m) => m.role === cleanedRoles[0]);
          if (primaryMatrix && primaryMatrix.userGroup !== 'External Garage') {
            target.userGroup = primaryMatrix.userGroup;
          }
        }
      }

      if (
        patch.userGroup &&
        (patch.userGroup === 'Operational' ||
          patch.userGroup === 'Technical' ||
          patch.userGroup === 'Non-Technical' ||
          patch.userGroup === 'System Administration')
      ) {
        target.userGroup = patch.userGroup;
      }

      if (typeof patch.crossBranchAccess === 'boolean') {
        target.crossBranchAccess = patch.crossBranchAccess;
      }
    }

    if (patch.email && patch.email.trim()) target.email = patch.email.trim();
    if (patch.phone && patch.phone.trim()) target.phone = patch.phone.trim();

    if (target.portalType === 'garage') {
      if (patch.garageName && patch.garageName.trim()) {
        target.garageName = patch.garageName.trim();
        target.fullName = patch.garageName.trim();
      }
      if (patch.vehicleTypeServiced && isValidVehicleType(patch.vehicleTypeServiced)) {
        target.vehicleTypeServiced = patch.vehicleTypeServiced;
      }
      if (patch.garageLocation && patch.garageLocation.trim()) {
        target.garageLocation = patch.garageLocation.trim();
      }
      if (patch.garageAddress && patch.garageAddress.trim()) {
        target.garageAddress = patch.garageAddress.trim();
      }
      if (typeof patch.isDealer === 'boolean') {
        target.isDealer = patch.isDealer;
      }
      delete target.branchId;
    }

    if (patch.newPassword !== undefined) {
      if (typeof patch.newPassword !== 'string' || patch.newPassword.length < 8) {
        throw new Error('New password must be at least 8 characters.');
      }
      target.passwordHash = hashPassword(patch.newPassword);
      this.lockouts.delete(target.username);
    }

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || 'system-wide',
      patch.newPassword ? 'USER_PASSWORD_RESET' : 'USER_UPDATED',
      target.username,
      patch.newPassword
        ? `Reset password for ${target.username} (status=${target.status}).`
        : target.portalType === 'garage'
        ? `Updated garage ${target.username}: status=${target.status}.`
        : `Updated staff ${target.username}: role=${target.roles.join(', ')}, branch=${target.branchId || 'system-wide'}, status=${target.status}.`
    );
    this.persist();
    return this.toPublicUser(target);
  }

  changeOwnPassword(
    user: StoredUser,
    currentPassword: string,
    newPassword: string
  ): void {
    if (!currentPassword || !verifyPassword(currentPassword, user.passwordHash)) {
      throw new Error('Current password is incorrect.');
    }
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters.');
    }
    user.passwordHash = hashPassword(newPassword);
    this.lockouts.delete(user.username);
    this.addAudit(
      user.username,
      user.roles.join(', '),
      user.branchId || 'external',
      'PASSWORD_CHANGED',
      user.username,
      `User ${user.username} updated their account password.`
    );
    this.persist();
  }

  createBranchByAdmin(
    actor: StoredUser,
    input: {
      name: string;
      code: string;
      amharicName?: string;
      region: 'Addis Ababa' | 'Regional';
      parentBranchId?: string;
      address: string;
      phone: string;
      fax?: string;
      email: string;
      adjusterDesk?: string;
      hours?: string;
    }
  ): BranchInfo {
    const name = (input.name || '').trim();
    const code = (input.code || '').trim().toUpperCase();
    const region = input.region === 'Addis Ababa' ? 'Addis Ababa' : 'Regional';
    const rawParentId = (input.parentBranchId || '').trim();
    const address = (input.address || '').trim();
    const phone = (input.phone || '').trim();
    const email = (input.email || '').trim();

    if (name.length < 3) {
      throw new Error('Branch name must be at least 3 characters.');
    }
    if (!/^[A-Z0-9-]{2,16}$/.test(code)) {
      throw new Error('Branch code must be 2–16 uppercase letters, numbers, or hyphens (e.g. REG-MK).');
    }
    if (this.branches.some((b) => b.code.toUpperCase() === code)) {
      throw new Error(`Branch code "${code}" already exists.`);
    }
    let parentBranch: BranchInfo | undefined;
    if (rawParentId) {
      parentBranch = this.branches.find((b) => b.id === rawParentId);
      if (!parentBranch) {
        throw new Error('Selected parent branch does not exist.');
      }
    }
    if (!address || !phone) {
      throw new Error('Branch physical address and phone number are required.');
    }
    if (!email || !email.includes('@')) {
      throw new Error('A valid branch official email is required.');
    }

    const baseSlug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `branch-${Date.now()}`;
    let id = baseSlug;
    let suffix = 2;
    while (this.branches.some((b) => b.id === id)) {
      id = `${baseSlug}-${suffix++}`;
    }

    const branch: BranchInfo = {
      id,
      code,
      name,
      amharicName: (input.amharicName || '').trim() || name,
      region,
      parentBranchId: parentBranch?.id,
      address,
      phone,
      fax: (input.fax || '').trim() || undefined,
      email,
      adjusterDesk: (input.adjusterDesk || '').trim() || `${name} Claims Desk`,
      hours: (input.hours || '').trim() || 'Mon–Fri 08:00–17:00 · Sat 08:00–12:30',
    };

    this.branches.push(branch);
    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || branch.id,
      'BRANCH_CREATED',
      branch.code,
      `Created branch "${branch.name}" (${branch.code}, ${branch.region}${
        parentBranch ? `, parent=${parentBranch.name}` : ', top-level'
      }).`
    );
    this.persist();
    return branch;
  }

  bulkCreateBranchesByAdmin(
    actor: StoredUser,
    rows: Array<{
      rowNumber?: number;
      name?: string;
      code?: string;
      amharicName?: string;
      region?: string;
      parentBranch?: string;
      parentBranchId?: string;
      address?: string;
      phone?: string;
      fax?: string;
      email?: string;
      adjusterDesk?: string;
      hours?: string;
    }>
  ): {
    createdCount: number;
    failedCount: number;
    results: Array<{
      rowNumber: number;
      status: 'created' | 'failed';
      label: string;
      error?: string;
    }>;
    branches: BranchInfo[];
  } {
    const normalizeRegion = (raw?: string): 'Addis Ababa' | 'Regional' => {
      const val = String(raw || '').trim().toLowerCase();
      if (val === 'addis ababa' || val === 'addis' || val === 'aa') {
        return 'Addis Ababa';
      }
      if (!val || val === 'regional' || val === 'region') {
        return 'Regional';
      }
      throw new Error(`Invalid Region "${raw}". Use Addis Ababa or Regional.`);
    };

    const resolveParentId = (rawParent?: string): string | undefined => {
      const ref = String(rawParent || '').trim();
      if (!ref) return undefined;
      const lower = ref.toLowerCase();
      const matched = this.branches.find(
        (b) =>
          b.id.toLowerCase() === lower ||
          b.code.toLowerCase() === lower ||
          b.name.toLowerCase() === lower
      );
      if (!matched) {
        throw new Error(`Parent branch "${ref}" not found.`);
      }
      return matched.id;
    };

    const results: Array<{
      rowNumber: number;
      status: 'created' | 'failed';
      label: string;
      error?: string;
    }> = [];
    const createdBranches: BranchInfo[] = [];

    rows.forEach((row, idx) => {
      const rowNumber = typeof row.rowNumber === 'number' ? row.rowNumber : idx + 2;
      const name = String(row.name || '').trim();
      const code = String(row.code || '').trim().toUpperCase();
      const label = name ? `${name}${code ? ` (${code})` : ''}` : code || `Row ${rowNumber}`;
      try {
        const region = normalizeRegion(row.region);
        const parentBranchId = resolveParentId(row.parentBranchId || row.parentBranch);
        const created = this.createBranchByAdmin(actor, {
          name,
          code,
          amharicName: row.amharicName ? String(row.amharicName) : undefined,
          region,
          parentBranchId,
          address: String(row.address || ''),
          phone: String(row.phone || ''),
          fax: row.fax ? String(row.fax) : undefined,
          email: String(row.email || ''),
          adjusterDesk: row.adjusterDesk ? String(row.adjusterDesk) : undefined,
          hours: row.hours ? String(row.hours) : undefined,
        });
        createdBranches.push(created);
        results.push({
          rowNumber,
          status: 'created',
          label: `${created.name} (${created.code})`,
        });
      } catch (err) {
        results.push({
          rowNumber,
          status: 'failed',
          label,
          error: err instanceof Error ? err.message : 'Unable to create branch.',
        });
      }
    });

    if (createdBranches.length > 0) {
      this.addAudit(
        actor.username,
        actor.roles.join(', '),
        actor.branchId || 'system-wide',
        'BRANCH_BULK_IMPORT',
        `${createdBranches.length} branches`,
        `Bulk imported ${createdBranches.length} branch(es) from Excel (${results.length - createdBranches.length} failed).`
      );
      this.persist();
    }

    return {
      createdCount: createdBranches.length,
      failedCount: results.length - createdBranches.length,
      results,
      branches: createdBranches,
    };
  }

  updateBranchByAdmin(
    actor: StoredUser,
    branchId: string,
    input: {
      name: string;
      code: string;
      amharicName?: string;
      region: 'Addis Ababa' | 'Regional';
      parentBranchId?: string;
      address: string;
      phone: string;
      fax?: string;
      email: string;
      adjusterDesk?: string;
      hours?: string;
    }
  ): BranchInfo {
    const branch = this.branches.find((b) => b.id === branchId);
    if (!branch) {
      throw new Error('Branch not found.');
    }

    const name = (input.name || '').trim();
    const code = (input.code || '').trim().toUpperCase();
    const region = input.region === 'Addis Ababa' ? 'Addis Ababa' : 'Regional';
    const rawParentId = (input.parentBranchId || '').trim();
    const address = (input.address || '').trim();
    const phone = (input.phone || '').trim();
    const email = (input.email || '').trim();

    if (name.length < 3) {
      throw new Error('Branch name must be at least 3 characters.');
    }
    if (!/^[A-Z0-9-]{2,16}$/.test(code)) {
      throw new Error('Branch code must be 2–16 uppercase letters, numbers, or hyphens (e.g. REG-MK).');
    }
    if (this.branches.some((b) => b.id !== branch.id && b.code.toUpperCase() === code)) {
      throw new Error(`Branch code "${code}" already exists.`);
    }

    let parentBranch: BranchInfo | undefined;
    if (rawParentId) {
      if (rawParentId === branch.id) {
        throw new Error('A branch cannot be its own parent.');
      }
      parentBranch = this.branches.find((b) => b.id === rawParentId);
      if (!parentBranch) {
        throw new Error('Selected parent branch does not exist.');
      }
      const seen = new Set<string>([branch.id]);
      let cursor: BranchInfo | undefined = parentBranch;
      while (cursor) {
        if (seen.has(cursor.id)) {
          throw new Error('Invalid parent branch: circular branch hierarchy is not allowed.');
        }
        seen.add(cursor.id);
        cursor = cursor.parentBranchId
          ? this.branches.find((b) => b.id === cursor?.parentBranchId)
          : undefined;
      }
    }

    if (!address || !phone) {
      throw new Error('Branch physical address and phone number are required.');
    }
    if (!email || !email.includes('@')) {
      throw new Error('A valid branch official email is required.');
    }

    branch.code = code;
    branch.name = name;
    branch.amharicName = (input.amharicName || '').trim() || name;
    branch.region = region;
    branch.parentBranchId = parentBranch?.id;
    branch.address = address;
    branch.phone = phone;
    branch.fax = (input.fax || '').trim() || undefined;
    branch.email = email;
    branch.adjusterDesk = (input.adjusterDesk || '').trim() || `${name} Claims Desk`;
    branch.hours = (input.hours || '').trim() || 'Mon–Fri 08:00–17:00 · Sat 08:00–12:30';

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || branch.id,
      'BRANCH_UPDATED',
      branch.code,
      `Updated branch "${branch.name}" (${branch.code}, ${branch.region}${
        parentBranch ? `, parent=${parentBranch.name}` : ', top-level'
      }).`
    );
    this.persist();
    return branch;
  }

  createRoleByAdmin(
    actor: StoredUser,
    input: {
      roleName: string;
      userGroup: UserGroup;
      view?: boolean;
      createEdit?: boolean;
      assign?: boolean;
      approve?: boolean;
      acceptSealedBids?: boolean;
    }
  ): RolePermissionEntry {
    const roleName = (input.roleName || '').trim();
    if (!/^[A-Za-z0-9 &/-]{3,50}$/.test(roleName)) {
      throw new Error('Role name must be 3–50 characters (letters, numbers, spaces, &, /, or -).');
    }
    if (
      this.roleMatrix.some(
        (r) => r.role.toLowerCase() === roleName.toLowerCase()
      )
    ) {
      throw new Error(`Role "${roleName}" already exists in the RBAC matrix.`);
    }

    const allowedGroups: UserGroup[] = [
      'Operational',
      'Technical',
      'Non-Technical',
      'System Administration',
    ];
    if (!allowedGroups.includes(input.userGroup)) {
      throw new Error('Select a valid internal staff User Group.');
    }

    const entry: RolePermissionEntry = {
      role: roleName,
      userGroup: input.userGroup,
      view: input.view !== undefined ? Boolean(input.view) : true,
      createEdit: Boolean(input.createEdit),
      assign: Boolean(input.assign),
      approve:
        input.userGroup === 'System Administration'
          ? false
          : Boolean(input.approve),
      acceptSealedBids:
        input.userGroup === 'System Administration'
          ? false
          : Boolean(input.acceptSealedBids),
      isCustom: true,
    };

    this.roleMatrix.push(entry);
    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      actor.branchId || 'system-wide',
      'ROLE_CREATED',
      entry.role,
      `Created role "${entry.role}" in group ${entry.userGroup}.`
    );
    this.persist();
    return entry;
  }

  submitPublicClaim(
    form: ClaimNotificationFormData
  ): { claim: ExtendedClaimRecord; clientAccessKey: string } {
    const fallbackNotificationDate = new Date().toISOString().slice(0, 10);
    const rawNotificationDate =
      form.notificationDate === undefined
        ? fallbackNotificationDate
        : form.notificationDate;
    const dateValidation = validateNotificationAndAccidentDates(
      rawNotificationDate,
      form.accidentDate
    );
    if (!dateValidation.ok || !dateValidation.notificationDate || !dateValidation.accidentDate) {
      throw new Error(
        dateValidation.message ||
          'Claim Notification Date cannot be earlier than the Accident Date.'
      );
    }
    const normalizedTowing =
      form.drivableStatus === 'non_drivable'
        ? normalizeTowingDestination(form.towingDestination) ||
          (form.towingDestination || '').trim()
        : '';
    const normalizedNames = normalizeInsuredNamesInput(form);
    const normalizedForm: ClaimNotificationFormData = {
      ...form,
      insuredName: normalizedNames.insuredName,
      insuredNameEnglish: normalizedNames.insuredNameEnglish,
      insuredNameAmharic: normalizedNames.insuredNameAmharic,
      towingDestination: normalizedTowing,
      notificationDate: dateValidation.notificationDate,
      accidentDate: dateValidation.accidentDate,
    };
    const branch = this.branches.find((b) => b.id === normalizedForm.branchId) || this.branches[0];
    const branchId = branch?.id || 'unassigned';
    const branchName = branch?.name || 'Central Intake (Pending Branch Setup)';
    const branchCode = branch?.code || 'CENTRAL';
    const adjusterDesk = branch?.adjusterDesk || 'Central Claims Desk';
    const randomNum = Math.floor(20000 + Math.random() * 79000);
    const idPrefix = this.getIdPrefix();
    const referenceNumber = `${idPrefix}MC-2026-${randomNum}`;
    const timestamp = nowEat();
    const isNonDrivable = form.drivableStatus === 'non_drivable';

    const licenseEvidence = (form.evidenceFiles || []).find(
      (f) => f.category === 'Driver License' && Boolean(f.previewUrl)
    );
    const initialDrivingLicenseFile: AttachedDrivingLicenseFile | undefined =
      licenseEvidence && licenseEvidence.previewUrl
        ? {
            name: licenseEvidence.name,
            size: licenseEvidence.size,
            mimeType: licenseEvidence.type || 'image/jpeg',
            dataUrl: licenseEvidence.previewUrl,
            ...(form.licenseNo ? { licenseNo: form.licenseNo } : {}),
            ...(form.licenseGrade ? { licenseGrade: form.licenseGrade } : {}),
            ...(form.licenseExpiryDate
              ? { licenseExpiryDate: form.licenseExpiryDate }
              : {}),
            submittedByUserId: 'client-portal',
            submittedByName: form.driverName || form.insuredName,
            submittedByRole: 'Client Portal',
            submittedAt: timestamp,
          }
        : undefined;

    const newClaim: ExtendedClaimRecord = {
      referenceNumber,
      submittedAt: timestamp,
      status: 'Open',
      statusUpdatedAt: timestamp,
      lastTrackedStatus: 'Open',
      statusHistory: [{ status: 'Open', enteredAt: timestamp }],
      branchName,
      branchCode,
      assignedAdjuster: `${adjusterDesk} (Pending Assignment)`,
      policyVerificationStatus: 'Pending',
      policeRequestStatus: form.policeStation ? 'Submitted' : 'Not Requested',
      drivingLicenseStatus: initialDrivingLicenseFile
        ? 'Pending Acceptance'
        : 'Not Submitted',
      ...(initialDrivingLicenseFile
        ? { drivingLicenseFile: initialDrivingLicenseFile }
        : {}),
      assessmentRequestStatus: 'None',
      bidInvitationStatus: 'None',
      invitedGarageIds: [],
      bids: [],
      additionalRepairs: [],
      form: { ...normalizedForm, branchId },
      milestones: [
        {
          step: 1,
          title: 'Accident Notification Submitted',
          responsibleRole: 'Client Portal',
          description: form.sketchDataUrl
            ? 'Digital notification, accident sketch, and evidence logged.'
            : 'Digital notification and evidence logged.',
          state: 'completed',
          updatedAt: timestamp,
        },
        {
          step: 2,
          title: isNonDrivable
            ? 'Claim Registration & Immediate Towing Request'
            : 'Claim Registration & Policy Verification',
          responsibleRole: isNonDrivable
            ? 'Claim Adjuster / Tower Supervisor'
            : 'Claim Adjuster / Underwriter',
          description: isNonDrivable
            ? 'Adjuster registers claim and forwards towing request to Tower Supervisor. Underwriter verification activates after claim registration.'
            : 'Claim Adjuster registers the official Claim No. first, activating Underwriter policy verification before survey assignment.',
          state: 'active',
          updatedAt: timestamp,
        },
        {
          step: 3,
          title: isNonDrivable
            ? 'Vehicle Handover & Investigation'
            : 'Survey Assignment & Inspection',
          responsibleRole: isNonDrivable
            ? 'Handover Officer / Adjuster'
            : 'Survey Supervisor / Surveyor',
          description: isNonDrivable
            ? 'Handover Officer documents receipt, keys, mileage, and storage.'
            : 'Surveyor conducts vehicle damage inspection and prepares report.',
          state: 'upcoming',
        },
        {
          step: 4,
          title: 'Technical Approval & Client Review',
          responsibleRole: 'Surveyor Head / Client',
          description: 'Approved assessment shared with policyholder for acceptance.',
          state: 'upcoming',
        },
        {
          step: 5,
          title: 'Garage Bidding & Work Order',
          responsibleRole: 'Bid Committee / Claim Manager',
          description: 'Competitive garage bids evaluated and work order approved.',
          state: 'upcoming',
        },
        {
          step: 6,
          title: 'Final Inspection & Vehicle Release',
          responsibleRole: 'Surveyor / Non-Technical Manager',
          description: 'Repairs verified, confirmed by client, and vehicle released.',
          state: 'upcoming',
        },
      ],
      notifications: [
        {
          id: `notif-${Date.now()}-1`,
          channel: 'In-App',
          eventTitle: 'Motor Accident Notification Registered',
          message: `Reference ${referenceNumber} assigned to ${branchName} (${branchCode}).`,
          timestamp,
          status: 'Delivered',
          actionLabel: 'View Progress',
          recipientRole: 'Client',
          recipientRoles: ['Client'],
        },
        {
          id: `notif-${Date.now()}-2`,
          channel: 'SMS',
          eventTitle: 'Reference Confirmation SMS',
          message: `${this.branding.organizationShortName || 'MCS'} MCMS: Claim ${referenceNumber} received for plate ${form.plateNumber}.`,
          timestamp,
          status: 'Sent',
          recipientRole: 'Client',
          recipientRoles: ['Client'],
        },
      ],
    };

    const clientAccessKey = this.issueClientKeyForClaim(referenceNumber, form.insuredName || 'Client');
    this.claims.unshift(newClaim);
    this.addAudit(
      form.insuredName || 'Client',
      'Client',
      branchId,
      'CLAIM_NOTIFICATION_SUBMITTED',
      referenceNumber,
      `Client submitted notification for plate ${form.plateNumber} (${form.drivableStatus}).`
    );
    this.persist();
    return { claim: newClaim, clientAccessKey };
  }

  issueClientKeyForClaim(referenceNumber: string, actorName: string): string {
    const key = generateClientAccessKey(this.getIdPrefix());
    this.clientKeyHashes.set(referenceNumber.toUpperCase(), hashPassword(key));
    this.addAudit(
      actorName,
      'Client Key Service',
      'system-wide',
      'CLIENT_ACCESS_KEY_ISSUED',
      referenceNumber,
      `Issued new Client Access Key for claim ${referenceNumber}.`
    );
    this.persist();
    return key;
  }

  authenticateClientByKey(
    referenceNumberRaw: string,
    accessKeyRaw: string
  ): { claim: ExtendedClaimRecord; token: string; expiresAt: string } | { error: string; status: number } {
    const refUpper = referenceNumberRaw.trim().toUpperCase();
    const keyTrimmed = accessKeyRaw.trim().toUpperCase();
    if (!refUpper || !keyTrimmed) {
      return { error: 'Claim Reference Number and Client Access Key are required.', status: 400 };
    }

    const lockKey = `client:${refUpper}`;
    const lock = this.lockouts.get(lockKey);
    if (lock && lock.lockedUntilMs > Date.now()) {
      this.addLoginHistory(refUpper, 'client', 'Locked', 'Repeated invalid Client Access Key attempts.');
      return {
        error: 'Client access temporarily locked due to repeated invalid keys. Try again in a few minutes.',
        status: 423,
      };
    }

    const claim = this.claims.find(
      (c) =>
        c.referenceNumber.toUpperCase() === refUpper ||
        (c.claimNumber && c.claimNumber.toUpperCase() === refUpper)
    );
    const storedHash = claim
      ? this.clientKeyHashes.get(claim.referenceNumber.toUpperCase())
      : undefined;

    if (!claim || !storedHash || !verifyPassword(keyTrimmed, storedHash)) {
      const nextFailures = (lock?.failures || 0) + 1;
      if (nextFailures >= MAX_FAILED_LOGINS) {
        this.lockouts.set(lockKey, {
          failures: nextFailures,
          lockedUntilMs: Date.now() + LOCKOUT_DURATION_MS,
        });
        this.addLoginHistory(refUpper, 'client', 'Locked', '5 consecutive invalid access key attempts.');
        return {
          error: 'Too many invalid access key attempts. Locked temporarily for 5 minutes.',
          status: 423,
        };
      }
      this.lockouts.set(lockKey, { failures: nextFailures, lockedUntilMs: 0 });
      this.addLoginHistory(refUpper, 'client', 'Denied', 'Invalid Claim Reference or Client Access Key.');
      return {
        error: 'Invalid Claim Reference Number or Client Access Key. Contact your branch adjuster if you need a replacement key.',
        status: 401,
      };
    }

    this.lockouts.delete(lockKey);
    const { token, expiresAt } = signClientToken(claim.referenceNumber);
    this.addLoginHistory(claim.referenceNumber, 'client', 'Success', 'Client authenticated with Access Key.');
    return {
      claim: {
        ...claim,
        bids: [],
        sealedBidReceipts: [],
        notifications: filterClientNotifications(claim.notifications),
        allSealedBidsDelivered: undefined,
        bidAnalysis: undefined,
        bidAnalysisHistory: undefined,
      },
      token,
      expiresAt,
    };
  }

  /**
   * Returns `null` when the user has system-wide cross-branch visibility,
   * or the explicit set of allowed branch IDs for branch-scoped staff.
   * All internal staff inherit visibility across their own branch plus all direct
   * and nested descendant sub-branches (role permissions still govern actions).
   * Staff in the Operational User Group additionally inherit access to their branch's
   * immediate parent branch.
   */
  getUserScopedBranchIds(user: StoredUser): Set<string> | null {
    if (
      user.crossBranchAccess ||
      this.isAdminUser(user) ||
      isRecoveryDirectorRole(user.roles) ||
      this.hasHeadOfficeSurveyScope(user) ||
      this.isCrossBranchCenterStaff(user) ||
      (isAuditorRole(user.roles) && this.isHeadOfficeBranch(user.branchId))
    ) {
      return null;
    }
    if (!user.branchId) {
      return new Set<string>();
    }
    return new Set(
      getStaffBranchScopeIds(user.branchId, user.userGroup, this.branches)
    );
  }

  hasBranchScopeAccess(user: StoredUser, claimBranchId?: string): boolean {
    const scopedIds = this.getUserScopedBranchIds(user);
    if (scopedIds === null) return true;
    return Boolean(claimBranchId && scopedIds.has(claimBranchId));
  }

  getClaimsForUser(user: StoredUser): ExtendedClaimRecord[] {
    this.syncBidEndDateArrivedNotifications();
    if (user.portalType === 'garage') {
      const gid = user.garageId || '';
      return this.claims
        .filter(
          (c) =>
            ((c.bidInvitationStatus === 'Open for Bids' ||
              c.bidInvitationStatus === 'Awarded') &&
              c.invitedGarageIds.includes(gid)) ||
            c.winningGarageId === gid ||
            ((c.assessmentType || c.preliminaryReport?.assessmentType) === 'Joint' &&
              c.jointDealerId === gid &&
              (c.assessmentRequestStatus === 'Approved' ||
                Boolean(c.workOrder) ||
                Boolean(c.jointInvoice)))
        )
        .map((c) => ({
          ...c,
          // BR-007: Garages cannot access competitors' bids, sealed-box receipts, internal bid analysis, or internal notification logs
          bids: c.bids.filter((b) => b.garageId === gid),
          sealedBidReceipts: (c.sealedBidReceipts || []).filter((r) => r.garageId === gid),
          notifications: [],
          allSealedBidsDelivered: undefined,
          bidAnalysis: undefined,
          bidAnalysisHistory: undefined,
        }));
    }

    const projectClaimForStaff = (
      list: ExtendedClaimRecord[]
    ): ExtendedClaimRecord[] =>
      list.map((c) => this.projectClaimForStaffUser(user, c));

    const visibilityMode = this.getStaffClaimVisibilityMode(user);
    const isRecoveryTechInsuredOnly =
      visibilityMode === 'recovery_center_technical_insured';

    if (this.isScopedSurveyorOnly(user)) {
      return projectClaimForStaff(
        this.claims.filter((c) => {
          if (!this.canStaffUserAccessClaimLifecycle(user, c).allowed) {
            return false;
          }
          const primaryParty =
            c.assessmentRequests?.[0]?.partyType ||
            c.assessmentPartyType ||
            'Insured';
          const matchesPrimaryAssigned =
            c.assignedSurveyorId === user.id &&
            (!isRecoveryTechInsuredOnly || primaryParty === 'Insured');
          const matchesRequestAssigned = Boolean(
            c.assessmentRequests?.some(
              (ar) =>
                ar.assignedSurveyorId === user.id &&
                (!isRecoveryTechInsuredOnly || ar.partyType === 'Insured')
            )
          );
          const isAssignedInvestigator = c.assignedInvestigatorId === user.id;
          return (
            isAssignedInvestigator ||
            matchesPrimaryAssigned ||
            matchesRequestAssigned ||
            Boolean(c.bidCommittee?.members.some((m) => m.userId === user.id)) ||
            (c.invitedGarageIds || []).includes(`surveyor:${user.id}`) ||
            (((c.invitedGarageIds || []).includes('bidder-surveyor') ||
              (!c.assignedSurveyorId &&
                (c.bidInvitationStatus === 'Pending Approval' ||
                  c.bidInvitationStatus === 'Open for Bids' ||
                  c.bidInvitationStatus === 'Awarded'))) &&
              (!user.branchId || this.hasBranchScopeAccess(user, c.form.branchId)))
          );
        })
      );
    }

    const scopedBranchIds = this.getUserScopedBranchIds(user);
    if (scopedBranchIds === null) {
      return projectClaimForStaff(
        this.claims.filter(
          (c) => this.canStaffUserAccessClaimLifecycle(user, c).allowed
        )
      );
    }
    return projectClaimForStaff(
      this.claims.filter(
        (c) => {
          const isInvBranchManager = Boolean(
            c.assignedInvestigatorBranchId &&
              scopedBranchIds.has(c.assignedInvestigatorBranchId) &&
              hasEffectiveRole(
                user.roles,
                'Branch Supervisor',
                'Claim Manager',
                'Underwriting Manager',
                'Director',
                'Vice Director'
              )
          );
          return (
            this.canStaffUserAccessClaimLifecycle(user, c).allowed &&
            (scopedBranchIds.has(c.form.branchId) ||
              c.assignedInvestigatorId === user.id ||
              isInvBranchManager ||
              c.readyForAssessment?.assignedMechanicUserId === user.id ||
              Boolean(c.bidCommittee?.members.some((m) => m.userId === user.id)))
          );
        }
      )
    );
  }

  canUserViewAllBranchesDailyReport(user: StoredUser): boolean {
    if (user.portalType !== 'staff') return false;
    if (this.isAdminUser(user)) return false;
    if (
      isExecutiveDirectorRole(user.roles) ||
      isRecoveryDirectorRole(user.roles) ||
      isAuditorRole(user.roles) ||
      Boolean(user.crossBranchAccess) ||
      this.hasHeadOfficeSurveyScope(user)
    ) {
      return true;
    }
    const inCenterBranch =
      this.isRecoveryCenterBranch(user.branchId) ||
      this.isTechnicCenterBranch(user.branchId);
    if (!inCenterBranch) return false;
    return (
      hasEffectiveRole(
        user.roles,
        'Claim Manager',
        'Non-Technical Manager',
        'Underwriting Manager',
        'Surveyor Head',
        'Surveyor Supervisor',
        'Tower Supervisor',
        'Garage Supervisor',
        'Branch Supervisor'
      ) || user.roles.some((r) => /\b(manager|head|supervisor)\b/i.test(r))
    );
  }

  getDailyReportForUser(
    user: StoredUser,
    options?: {
      period?: ReportPeriodType;
      date?: string;
      fromDate?: string;
      toDate?: string;
      drivable?: DailyReportDrivableFilter;
      branchId?: string;
      search?: string;
    }
  ): DailyReportResponse {
    const todayDate = new Date().toISOString().slice(0, 10);
    const validPeriods: ReportPeriodType[] = [
      'daily',
      'weekly',
      'monthly',
      'quarterly',
      'yearly',
      'custom',
    ];
    const period: ReportPeriodType =
      options?.period && validPeriods.includes(options.period)
        ? options.period
        : 'daily';

    const isValidIsoDate = (val?: string): val is string => {
      if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
      const d = new Date(`${val}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === val;
    };
    const fmtUtcDate = (d: Date): string => d.toISOString().slice(0, 10);
    const pad2 = (n: number): string => String(n).padStart(2, '0');

    const rawDate = typeof options?.date === 'string' ? options.date.trim() : '';
    const rawFrom =
      typeof options?.fromDate === 'string' ? options.fromDate.trim() : '';
    const rawTo = typeof options?.toDate === 'string' ? options.toDate.trim() : '';

    let selectedDate = '';
    let fromDate = '';
    let toDate = '';

    if (period === 'daily') {
      if (options?.date === '') {
        selectedDate = '';
        fromDate = '';
        toDate = '';
      } else {
        const picked = isValidIsoDate(rawDate)
          ? rawDate
          : isValidIsoDate(rawFrom)
          ? rawFrom
          : todayDate;
        selectedDate = picked;
        fromDate = picked;
        toDate = picked;
      }
    } else if (period === 'weekly') {
      if (isValidIsoDate(rawFrom) && isValidIsoDate(rawTo)) {
        fromDate = rawFrom <= rawTo ? rawFrom : rawTo;
        toDate = rawFrom <= rawTo ? rawTo : rawFrom;
        selectedDate = isValidIsoDate(rawDate) ? rawDate : fromDate;
      } else {
        const anchor = isValidIsoDate(rawDate)
          ? rawDate
          : isValidIsoDate(rawFrom)
          ? rawFrom
          : todayDate;
        const d = new Date(`${anchor}T00:00:00Z`);
        const dayOffset = (d.getUTCDay() + 6) % 7; // Monday = 0, Sunday = 6
        const monday = new Date(d);
        monday.setUTCDate(d.getUTCDate() - dayOffset);
        const sunday = new Date(monday);
        sunday.setUTCDate(monday.getUTCDate() + 6);
        fromDate = fmtUtcDate(monday);
        toDate = fmtUtcDate(sunday);
        selectedDate = anchor;
      }
    } else if (period === 'monthly') {
      if (/^\d{4}-\d{2}$/.test(rawDate)) {
        const [yStr, mStr] = rawDate.split('-');
        const y = Number(yStr);
        const m = Number(mStr);
        const safeMonth = Math.min(12, Math.max(1, m));
        fromDate = `${y}-${pad2(safeMonth)}-01`;
        toDate = fmtUtcDate(new Date(Date.UTC(y, safeMonth, 0)));
        selectedDate = fromDate;
      } else if (isValidIsoDate(rawFrom) && isValidIsoDate(rawTo)) {
        fromDate = rawFrom <= rawTo ? rawFrom : rawTo;
        toDate = rawFrom <= rawTo ? rawTo : rawFrom;
        selectedDate = fromDate;
      } else {
        const anchor = isValidIsoDate(rawDate)
          ? rawDate
          : isValidIsoDate(rawFrom)
          ? rawFrom
          : todayDate;
        const y = Number(anchor.slice(0, 4));
        const m = Number(anchor.slice(5, 7));
        fromDate = `${y}-${pad2(m)}-01`;
        toDate = fmtUtcDate(new Date(Date.UTC(y, m, 0)));
        selectedDate = fromDate;
      }
    } else if (period === 'quarterly') {
      if (isValidIsoDate(rawFrom) && isValidIsoDate(rawTo)) {
        fromDate = rawFrom <= rawTo ? rawFrom : rawTo;
        toDate = rawFrom <= rawTo ? rawTo : rawFrom;
        selectedDate = fromDate;
      } else {
        const anchor = isValidIsoDate(rawDate)
          ? rawDate
          : isValidIsoDate(rawFrom)
          ? rawFrom
          : todayDate;
        const y = Number(anchor.slice(0, 4));
        const m = Number(anchor.slice(5, 7));
        const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
        fromDate = `${y}-${pad2(qStartMonth)}-01`;
        toDate = fmtUtcDate(new Date(Date.UTC(y, qStartMonth + 2, 0)));
        selectedDate = fromDate;
      }
    } else if (period === 'yearly') {
      if (/^\d{4}$/.test(rawDate)) {
        fromDate = `${rawDate}-01-01`;
        toDate = `${rawDate}-12-31`;
        selectedDate = fromDate;
      } else if (isValidIsoDate(rawFrom) && isValidIsoDate(rawTo)) {
        fromDate = rawFrom <= rawTo ? rawFrom : rawTo;
        toDate = rawFrom <= rawTo ? rawTo : rawFrom;
        selectedDate = fromDate;
      } else {
        const anchor = isValidIsoDate(rawDate)
          ? rawDate
          : isValidIsoDate(rawFrom)
          ? rawFrom
          : todayDate;
        const y = anchor.slice(0, 4);
        fromDate = `${y}-01-01`;
        toDate = `${y}-12-31`;
        selectedDate = fromDate;
      }
    } else {
      // custom ("From – To")
      const f = isValidIsoDate(rawFrom)
        ? rawFrom
        : isValidIsoDate(rawDate)
        ? rawDate
        : '';
      const t = isValidIsoDate(rawTo) ? rawTo : f ? todayDate : '';
      if (!f && !t) {
        fromDate = todayDate;
        toDate = todayDate;
      } else if (f && !t) {
        fromDate = f;
        toDate = f;
      } else if (!f && t) {
        fromDate = t;
        toDate = t;
      } else if (f <= t) {
        fromDate = f;
        toDate = t;
      } else {
        fromDate = t;
        toDate = f;
      }
      selectedDate = fromDate;
    }

    const drivableFilter: DailyReportDrivableFilter =
      options?.drivable === 'drivable' || options?.drivable === 'non_drivable'
        ? options.drivable
        : 'all';
    const requestedBranchId =
      typeof options?.branchId === 'string' && options.branchId.trim()
        ? options.branchId.trim()
        : 'All';
    const searchQuery =
      typeof options?.search === 'string'
        ? options.search.trim().toLowerCase()
        : '';

    const canViewAllBranches = this.canUserViewAllBranchesDailyReport(user);
    const scopeMode = canViewAllBranches ? 'all_branches' : 'branch_scoped';
    const scopedBranchIdSet = canViewAllBranches
      ? null
      : new Set(
          getStaffBranchScopeIds(user.branchId, user.userGroup, this.branches)
        );

    const ownBranchObj = user.branchId
      ? this.branches.find((b) => b.id === user.branchId)
      : undefined;
    const scopeLabel = canViewAllBranches
      ? isAuditorRole(user.roles)
        ? 'All Branches — Audit Oversight'
        : isExecutiveDirectorRole(user.roles)
        ? 'All Branches — Executive Directors'
        : 'All Branches — Recovery / Technic Center Management'
      : ownBranchObj
      ? scopedBranchIdSet && scopedBranchIdSet.size > 1
        ? `${ownBranchObj.name} & Sub-Branches`
        : ownBranchObj.name
      : 'Assigned Branch';

    const extractIsoDate = (raw?: string | null): string => {
      const trimmed = typeof raw === 'string' ? raw.trim() : '';
      if (!trimmed) return '';
      if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
        return trimmed.slice(0, 10);
      }
      return extractNotificationDate(trimmed);
    };

    const isAddisDestination = (val?: string): boolean => {
      const n = normalizeTowingDestination(val);
      return n === 'Addis Ababa';
    };

    const isVehicleInRecoveryCenter = (claim: ExtendedClaimRecord): boolean => {
      if (claim.status === 'Released' || claim.status === 'Closed') {
        return false;
      }
      if (
        claim.workOrder?.vehicleReleasedAt ||
        claim.workOrder?.status === 'Vehicle Released'
      ) {
        return false;
      }
      const activeGarageStatuses = new Set([
        'Approved',
        'In Repair',
        'Completion Announced',
        'Final Inspection Passed',
        'Release Authorized',
      ]);
      if (claim.workOrder && activeGarageStatuses.has(claim.workOrder.status)) {
        return false;
      }
      if (claim.handoverDetails) {
        const loc = (claim.handoverDetails.storageLocation || '')
          .trim()
          .toLowerCase();
        const isExplicitExternalOutlying =
          loc.includes('outlying') && !loc.includes('recovery');
        return !isExplicitExternalOutlying;
      }
      if (
        claim.readyForAssessment?.locationType === 'Inside Garage' &&
        claim.form?.drivableStatus === 'non_drivable' &&
        isAddisDestination(claim.form?.towingDestination)
      ) {
        return true;
      }
      return false;
    };

    const branchMap = new Map<
      string,
      { id: string; code: string; name: string; region: string }
    >();
    for (const b of this.branches) {
      if (scopedBranchIdSet === null || scopedBranchIdSet.has(b.id)) {
        branchMap.set(b.id, {
          id: b.id,
          code: b.code,
          name: b.name,
          region: b.region,
        });
      }
    }

    const userClaimsScope = this.getUserScopedBranchIds(user);

    // Filter claims by branch scope + optional branch filter + drivable filter + search query
    const filteredClaims: ExtendedClaimRecord[] = [];
    for (const c of this.claims) {
      const claimBranchId = c.form?.branchId || 'unassigned';
      if (scopedBranchIdSet !== null && !scopedBranchIdSet.has(claimBranchId)) {
        continue;
      }
      if (!branchMap.has(claimBranchId)) {
        branchMap.set(claimBranchId, {
          id: claimBranchId,
          code: c.branchCode || claimBranchId,
          name: c.branchName || claimBranchId,
          region: 'Branch',
        });
      }
      if (requestedBranchId !== 'All' && claimBranchId !== requestedBranchId) {
        continue;
      }
      const claimDrivable: 'drivable' | 'non_drivable' =
        c.form?.drivableStatus === 'non_drivable' ? 'non_drivable' : 'drivable';
      if (drivableFilter !== 'all' && claimDrivable !== drivableFilter) {
        continue;
      }
      if (searchQuery) {
        const branchMeta = branchMap.get(claimBranchId);
        const drivableWords =
          claimDrivable === 'non_drivable'
            ? 'non-drivable non drivable immobilized towed'
            : 'drivable';
        const haystack = [
          c.referenceNumber,
          c.claimNumber || '',
          c.form?.plateNumber || '',
          c.form?.insuredName || '',
          c.form?.vehicleMake || '',
          c.branchName || branchMeta?.name || '',
          c.branchCode || branchMeta?.code || '',
          c.status,
          drivableWords,
          c.handoverDetails?.storageLocation || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchQuery)) {
          continue;
        }
      }
      filteredClaims.push(c);
    }

    const availableBranches = Array.from(branchMap.values()).sort((a, b) => {
      if (a.id === user.branchId) return -1;
      if (b.id === user.branchId) return 1;
      return a.name.localeCompare(b.name);
    });

    const createEmptyMetrics = (): DailyReportMetrics => ({
      dailyNotifications: 0,
      dailyTowingRequests: 0,
      dailyHandovers: 0,
      dailyAssessmentRequests: 0,
      dailyPreliminaryReports: 0,
      dailyReleasedVehicles: 0,
      totalInRecoveryCenter: 0,
      totalActiveClaims: 0,
    });

    const branchRowMap = new Map<string, DailyReportBranchRow>();
    for (const b of availableBranches) {
      if (requestedBranchId !== 'All' && b.id !== requestedBranchId) {
        continue;
      }
      branchRowMap.set(b.id, {
        branchId: b.id,
        branchCode: b.code,
        branchName: b.name,
        region: b.region,
        isOwnBranch: b.id === user.branchId,
        drivableCount: 0,
        nonDrivableCount: 0,
        ...createEmptyMetrics(),
      });
    }

    const daySeriesMap = new Map<string, DailyReportDayRow>();
    const getOrInitDayRow = (dateStr: string): DailyReportDayRow => {
      let existing = daySeriesMap.get(dateStr);
      if (!existing) {
        existing = {
          date: dateStr,
          dailyNotifications: 0,
          dailyTowingRequests: 0,
          dailyHandovers: 0,
          dailyAssessmentRequests: 0,
          dailyPreliminaryReports: 0,
          dailyReleasedVehicles: 0,
        };
        daySeriesMap.set(dateStr, existing);
      }
      return existing;
    };

    const matchesDateFilter = (dateStr?: string): boolean => {
      if (!dateStr) return false;
      if (!fromDate && !toDate) return true;
      if (fromDate && dateStr < fromDate) return false;
      if (toDate && dateStr > toDate) return false;
      return true;
    };

    const summary = createEmptyMetrics();
    const matchingClaims: DailyReportClaimItem[] = [];

    for (const c of filteredClaims) {
      const claimBranchId = c.form?.branchId || 'unassigned';
      let branchRow = branchRowMap.get(claimBranchId);
      if (!branchRow) {
        const meta = branchMap.get(claimBranchId);
        branchRow = {
          branchId: claimBranchId,
          branchCode: meta?.code || c.branchCode || claimBranchId,
          branchName: meta?.name || c.branchName || claimBranchId,
          region: meta?.region || 'Branch',
          isOwnBranch: claimBranchId === user.branchId,
          drivableCount: 0,
          nonDrivableCount: 0,
          ...createEmptyMetrics(),
        };
        branchRowMap.set(claimBranchId, branchRow);
      }

      const drivableStatus: 'drivable' | 'non_drivable' =
        c.form?.drivableStatus === 'non_drivable' ? 'non_drivable' : 'drivable';
      if (drivableStatus === 'non_drivable') {
        branchRow.nonDrivableCount += 1;
      } else {
        branchRow.drivableCount += 1;
      }

      const notificationDate =
        extractIsoDate(c.submittedAt) ||
        extractIsoDate(c.form?.notificationDate);

      const towingRequestDate =
        c.towingRequest || (c.towingProvider && c.towingProvider.trim())
          ? extractIsoDate(c.towingRequest?.preparedAt) ||
            extractIsoDate(c.towingRequest?.requestDate) ||
            extractIsoDate(c.submittedAt)
          : '';

      const handoverDate = c.handoverDetails
        ? extractIsoDate(c.handoverDetails.receivedAt) ||
          extractIsoDate(c.handoverDetails.receivedDate) ||
          extractIsoDate(c.handoverDetails.updatedAt)
        : '';

      const assessmentRequestDates: string[] = [];
      if (Array.isArray(c.assessmentRequests) && c.assessmentRequests.length > 0) {
        for (const req of c.assessmentRequests) {
          const d = extractIsoDate(req.preparedAt) || extractIsoDate(req.approvedAt);
          if (d) assessmentRequestDates.push(d);
        }
      } else if (
        c.assessmentRequestStatus &&
        c.assessmentRequestStatus !== 'None'
      ) {
        const d =
          extractIsoDate(c.assessmentRequestModifiedAt) ||
          extractIsoDate(c.assessmentRequestApprovedAt) ||
          extractIsoDate(c.investigationReport?.preparedAt) ||
          extractIsoDate(c.preliminaryReport?.preparedAt) ||
          extractIsoDate(c.submittedAt);
        if (d) assessmentRequestDates.push(d);
      }

      const preliminaryReportDates: string[] = [];
      if (c.preliminaryReport) {
        const d =
          extractIsoDate(c.preliminaryReport.preparedAt) ||
          extractIsoDate(c.preliminaryReport.approvedAt);
        if (d) preliminaryReportDates.push(d);
      }
      if (Array.isArray(c.assessmentRequests) && c.assessmentRequests.length > 0) {
        c.assessmentRequests.forEach((req, idx) => {
          if (idx === 0 && c.preliminaryReport) return;
          if (
            req.preliminaryReportStatus === 'Submitted' ||
            req.preliminaryReportStatus === 'Approved'
          ) {
            const d = extractIsoDate(req.preliminaryUpdatedAt);
            if (d) preliminaryReportDates.push(d);
          }
        });
      }

      const releasedDatesSet = new Set<string>();
      if (c.workOrder?.vehicleReleasedAt) {
        const d = extractIsoDate(c.workOrder.vehicleReleasedAt);
        if (d) releasedDatesSet.add(d);
      }
      if (Array.isArray(c.workOrders)) {
        for (const wo of c.workOrders) {
          if (wo.vehicleReleasedAt) {
            const d = extractIsoDate(wo.vehicleReleasedAt);
            if (d) releasedDatesSet.add(d);
          }
        }
      }
      if (releasedDatesSet.size === 0) {
        const releasedHist = (c.statusHistory || []).find(
          (h) => h.status === 'Released'
        );
        if (releasedHist?.enteredAt) {
          const d = extractIsoDate(releasedHist.enteredAt);
          if (d) releasedDatesSet.add(d);
        } else if (c.status === 'Released') {
          const d =
            extractIsoDate(c.statusUpdatedAt) ||
            extractIsoDate(c.releaseRequest?.preparedAt) ||
            extractIsoDate(c.submittedAt);
          if (d) releasedDatesSet.add(d);
        }
      }
      const releasedVehicleDate = Array.from(releasedDatesSet)[0] || '';

      // Populate dailySeries across all dates
      if (notificationDate) {
        getOrInitDayRow(notificationDate).dailyNotifications += 1;
      }
      if (towingRequestDate) {
        getOrInitDayRow(towingRequestDate).dailyTowingRequests += 1;
      }
      if (handoverDate) {
        getOrInitDayRow(handoverDate).dailyHandovers += 1;
      }
      for (const d of assessmentRequestDates) {
        getOrInitDayRow(d).dailyAssessmentRequests += 1;
      }
      for (const d of preliminaryReportDates) {
        getOrInitDayRow(d).dailyPreliminaryReports += 1;
      }
      for (const d of releasedDatesSet) {
        getOrInitDayRow(d).dailyReleasedVehicles += 1;
      }

      const matchedMetrics: DailyReportMetricKey[] = [];

      if (matchesDateFilter(notificationDate)) {
        summary.dailyNotifications += 1;
        branchRow.dailyNotifications += 1;
        matchedMetrics.push('notifications');
      }
      if (matchesDateFilter(towingRequestDate)) {
        summary.dailyTowingRequests += 1;
        branchRow.dailyTowingRequests += 1;
        matchedMetrics.push('towing');
      }
      if (matchesDateFilter(handoverDate)) {
        summary.dailyHandovers += 1;
        branchRow.dailyHandovers += 1;
        matchedMetrics.push('handovers');
      }

      const matchedAssessments = assessmentRequestDates.filter((d) =>
        matchesDateFilter(d)
      );
      if (matchedAssessments.length > 0) {
        summary.dailyAssessmentRequests += matchedAssessments.length;
        branchRow.dailyAssessmentRequests += matchedAssessments.length;
        matchedMetrics.push('assessments');
      }

      const matchedPrelims = preliminaryReportDates.filter((d) =>
        matchesDateFilter(d)
      );
      if (matchedPrelims.length > 0) {
        summary.dailyPreliminaryReports += matchedPrelims.length;
        branchRow.dailyPreliminaryReports += matchedPrelims.length;
        matchedMetrics.push('preliminary');
      }

      const matchedReleases = Array.from(releasedDatesSet).filter((d) =>
        matchesDateFilter(d)
      );
      if (matchedReleases.length > 0) {
        summary.dailyReleasedVehicles += matchedReleases.length;
        branchRow.dailyReleasedVehicles += matchedReleases.length;
        matchedMetrics.push('released');
      }

      const inRecoveryCenter = isVehicleInRecoveryCenter(c);
      if (inRecoveryCenter) {
        summary.totalInRecoveryCenter += 1;
        branchRow.totalInRecoveryCenter += 1;
        matchedMetrics.push('recovery_center');
      }

      const isActiveClaim = c.status !== 'Closed';
      if (isActiveClaim) {
        summary.totalActiveClaims += 1;
        branchRow.totalActiveClaims += 1;
        matchedMetrics.push('active_claims');
      }

      const canInspectInClaimsPanel =
        this.canStaffUserAccessClaimLifecycle(user, c).allowed &&
        (userClaimsScope === null ||
          userClaimsScope.has(claimBranchId) ||
          c.readyForAssessment?.assignedMechanicUserId === user.id ||
          Boolean(c.bidCommittee?.members.some((m) => m.userId === user.id)));

      matchingClaims.push({
        referenceNumber: c.referenceNumber,
        ...(c.claimNumber ? { claimNumber: c.claimNumber } : {}),
        branchId: claimBranchId,
        branchCode: branchRow.branchCode,
        branchName: branchRow.branchName,
        plateNumber: c.form?.plateNumber || '',
        insuredName: c.form?.insuredName || '',
        drivableStatus,
        status: c.status,
        ...(c.statusUpdatedAt ? { statusUpdatedAt: c.statusUpdatedAt } : {}),
        submittedAt: c.submittedAt,
        notificationDate,
        ...(towingRequestDate ? { towingRequestDate } : {}),
        ...(handoverDate ? { handoverDate } : {}),
        assessmentRequestDates,
        preliminaryReportDates,
        ...(releasedVehicleDate ? { releasedVehicleDate } : {}),
        inRecoveryCenter,
        ...(inRecoveryCenter && c.handoverDetails?.storageLocation
          ? { recoveryYardLocation: c.handoverDetails.storageLocation }
          : {}),
        isActiveClaim,
        matchedMetrics,
        canInspectInClaimsPanel,
      });
    }

    if (selectedDate && !daySeriesMap.has(selectedDate)) {
      getOrInitDayRow(selectedDate);
    } else if (!daySeriesMap.has(todayDate) && (!fromDate || (todayDate >= fromDate && todayDate <= (toDate || todayDate)))) {
      getOrInitDayRow(todayDate);
    }

    const byBranch = Array.from(branchRowMap.values()).sort((a, b) => {
      if (a.isOwnBranch && !b.isOwnBranch) return -1;
      if (!a.isOwnBranch && b.isOwnBranch) return 1;
      const aActivity =
        a.dailyNotifications +
        a.dailyTowingRequests +
        a.dailyHandovers +
        a.dailyAssessmentRequests +
        a.dailyPreliminaryReports +
        a.dailyReleasedVehicles;
      const bActivity =
        b.dailyNotifications +
        b.dailyTowingRequests +
        b.dailyHandovers +
        b.dailyAssessmentRequests +
        b.dailyPreliminaryReports +
        b.dailyReleasedVehicles;
      if (bActivity !== aActivity) return bActivity - aActivity;
      if (b.totalActiveClaims !== a.totalActiveClaims) {
        return b.totalActiveClaims - a.totalActiveClaims;
      }
      return a.branchName.localeCompare(b.branchName);
    });

    const dailySeries = Array.from(daySeriesMap.values())
      .filter((row) => {
        if (period === 'daily') return true;
        if (fromDate && row.date < fromDate) return false;
        if (toDate && row.date > toDate) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    matchingClaims.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

    return {
      scopeMode,
      scopeLabel,
      period,
      fromDate,
      toDate,
      selectedDate,
      todayDate,
      drivableFilter,
      summary,
      byBranch,
      dailySeries,
      availableBranches,
      matchingClaims,
      totalMatchedClaims: matchingClaims.length,
    };
  }

  getStaffForBidCommittee(user: StoredUser): StaffDirectoryOption[] {
    if (user.portalType !== 'staff') {
      return [];
    }
    const isBranchScopedAdjuster =
      user.roles.includes('Claim Adjuster') &&
      !isExecutiveDirectorRole(user.roles) &&
      !this.isAdminUser(user);
    const scopedBranchIds = this.getUserScopedBranchIds(user);
    const canSeeAllBranches =
      !isBranchScopedAdjuster &&
      (scopedBranchIds === null ||
        user.crossBranchAccess ||
        this.isAdminUser(user) ||
        this.hasHeadOfficeSurveyScope(user));
    return this.users
      .filter((u) => {
        if (
          u.portalType !== 'staff' ||
          u.status !== 'Active' ||
          u.userGroup !== 'Operational' ||
          !u.roles.some((r) => r !== 'Super Admin' && r !== 'System Admin')
        ) {
          return false;
        }
        if (u.roles.includes('Investigator')) {
          return true;
        }
        if (isBranchScopedAdjuster) {
          return Boolean(user.branchId && u.branchId === user.branchId);
        }
        return (
          canSeeAllBranches ||
          u.crossBranchAccess ||
          !u.branchId ||
          Boolean(scopedBranchIds && scopedBranchIds.has(u.branchId))
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        ...(u.fullNameAmharic ? { fullNameAmharic: u.fullNameAmharic } : {}),
        title: u.title,
        titleAmharic: u.titleAmharic,
        username: u.username,
        employeeId: u.employeeId,
        department: u.department,
        userGroup: u.userGroup,
        phone: u.phone,
        branchId: u.branchId,
        crossBranchAccess: u.crossBranchAccess,
        roles: u.roles,
      }));
  }

  getSurveyorsForPortal(user: StoredUser): SurveyorOption[] {
    if (user.portalType !== 'staff' || this.isScopedSurveyorOnly(user)) {
      return [];
    }
    const isBranchRestrictedSurveyLead =
      (user.roles.includes('Surveyor Head') ||
        user.roles.includes('Surveyor Supervisor')) &&
      !isExecutiveDirectorRole(user.roles) &&
      !this.isAdminUser(user);
    const scopedBranchIds = this.getUserScopedBranchIds(user);
    const canSeeAllBranches =
      !isBranchRestrictedSurveyLead &&
      (scopedBranchIds === null ||
        user.crossBranchAccess ||
        this.isAdminUser(user));

    return this.users
      .filter((u) => {
        if (u.portalType !== 'staff' || u.status !== 'Active') return false;
        const isEligibleRole =
          u.roles.includes('Surveyor') ||
          u.roles.includes('Surveyor Supervisor') ||
          u.roles.includes('Surveyor Head') ||
          u.roles.includes('Branch Supervisor');
        if (!isEligibleRole) return false;

        if (isBranchRestrictedSurveyLead) {
          return Boolean(user.branchId && u.branchId === user.branchId);
        }

        return (
          canSeeAllBranches ||
          u.crossBranchAccess ||
          this.isCrossBranchCenterStaff(u) ||
          Boolean(u.branchId && scopedBranchIds && scopedBranchIds.has(u.branchId))
        );
      })
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        ...(u.fullNameAmharic ? { fullNameAmharic: u.fullNameAmharic } : {}),
        ...(u.titleAmharic ? { titleAmharic: u.titleAmharic } : {}),
        username: u.username,
        employeeId: u.employeeId,
        branchId: u.branchId,
        userGroup: u.userGroup,
        crossBranchAccess: u.crossBranchAccess,
        roles: u.roles,
      }));
  }

  getGaragesForPortal(user: StoredUser): PortalUserPublic[] {
    const activeGarages = this.users.filter(
      (u) => u.portalType === 'garage' && u.status === 'Active'
    );
    if (user.portalType === 'garage') {
      return activeGarages
        .filter((g) => g.id === user.id)
        .map((g) => this.toPublicUser(g));
    }
    return activeGarages.map((g) => this.toPublicUser(g));
  }

  findGarageById(garageId: string): StoredUser | undefined {
    const id = String(garageId || '').trim();
    if (!id) return undefined;
    return this.users.find(
      (u) => u.portalType === 'garage' && u.garageId === id
    );
  }

  findActiveDealerByGarageId(garageId: string): StoredUser | undefined {
    const id = String(garageId || '').trim();
    if (!id) return undefined;
    return this.users.find(
      (u) =>
        u.portalType === 'garage' &&
        u.status === 'Active' &&
        u.isDealer === true &&
        u.garageId === id
    );
  }

  private sanitizeTransferFile(
    raw: unknown,
    label: string
  ): BranchDocumentTransferFile | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const rec = raw as {
      name?: unknown;
      size?: unknown;
      dataUrl?: unknown;
    };
    const name = String(rec.name || '').trim().slice(0, 180);
    const size = Number(rec.size || 0);
    const dataUrl = String(rec.dataUrl || '').trim();
    if (!name && !dataUrl) return undefined;

    const allowedPrefixes = [
      'data:application/pdf;base64,',
      'data:image/png;base64,',
      'data:image/jpeg;base64,',
      'data:image/webp;base64,',
    ];
    const matchedPrefix = allowedPrefixes.find((p) => dataUrl.startsWith(p));
    if (!name || !matchedPrefix) {
      throw new Error(
        `${label} must be a valid PDF, PNG, JPG, or WEBP file.`
      );
    }
    if (!Number.isFinite(size) || size <= 0 || size > 5 * 1024 * 1024) {
      throw new Error(`${label} must be 5 MB or smaller.`);
    }
    const base64Body = dataUrl.slice(matchedPrefix.length);
    if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
      throw new Error(`${label} contains invalid file encoding.`);
    }
    const mimeType = matchedPrefix.slice(5, matchedPrefix.indexOf(';'));
    return {
      name,
      size,
      mimeType,
      dataUrl,
    };
  }

  private isTransferVisibleToTechnicalUser(
    user: StoredUser,
    transfer: BranchDocumentTransferRecord
  ): boolean {
    const initiatedClaims = this.getClaimsForUser(user);
    const candidates = [
      transfer.attachedClaimRef,
      transfer.claimRef,
    ]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean);
    if (candidates.length > 0) {
      return initiatedClaims.some((c) =>
        candidates.includes(c.referenceNumber.toLowerCase())
      );
    }
    const claimNoCandidate = String(
      transfer.attachedClaimNumber || transfer.claimNumber || ''
    )
      .trim()
      .toLowerCase();
    if (claimNoCandidate) {
      return initiatedClaims.some(
        (c) => (c.claimNumber || '').trim().toLowerCase() === claimNoCandidate
      );
    }
    const plateKey = this.normalizePlateKey(transfer.plateNumber);
    if (plateKey) {
      return initiatedClaims.some(
        (c) => this.normalizePlateKey(c.form.plateNumber) === plateKey
      );
    }
    return false;
  }

  getBranchTransfersForUser(user: StoredUser): BranchDocumentTransferRecord[] {
    if (user.portalType !== 'staff') {
      return [];
    }
    const scopedIds = this.getUserScopedBranchIds(user);
    const base =
      scopedIds === null
        ? [...this.branchTransfers]
        : this.branchTransfers.filter(
            (t) =>
              scopedIds.has(t.targetBranchId) ||
              scopedIds.has(t.fromBranchId) ||
              t.sentByUserId === user.id
          );
    if (this.hasLifecycleClaimRestriction(user)) {
      return base.filter((t) => this.isTransferVisibleToTechnicalUser(user, t));
    }
    return base;
  }

  private normalizePlateKey(plate?: string): string {
    return String(plate || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  private findMatchingClaimForTransfer(
    actor: StoredUser,
    transfer: BranchDocumentTransferRecord,
    explicitClaimRef?: string
  ): ExtendedClaimRecord | undefined {
    const trimmedExplicit = String(explicitClaimRef || '').trim();
    if (trimmedExplicit) {
      const explicitMatch = this.claims.find(
        (c) => c.referenceNumber.toLowerCase() === trimmedExplicit.toLowerCase()
      );
      if (!explicitMatch) {
        throw new Error(`Claim ${trimmedExplicit} was not found.`);
      }
      if (!this.hasBranchScopeAccess(actor, explicitMatch.form.branchId)) {
        throw new Error(
          `You do not have branch scope access to attach files to claim ${explicitMatch.referenceNumber}.`
        );
      }
      const gate = this.canStaffUserAccessClaimLifecycle(actor, explicitMatch);
      if (!gate.allowed) {
        throw new Error(
          gate.reason || this.getLifecycleRestrictionMessage(actor)
        );
      }
      return explicitMatch;
    }

    const accessibleClaims = this.claims.filter(
      (c) =>
        this.hasBranchScopeAccess(actor, c.form.branchId) &&
        this.canStaffUserAccessClaimLifecycle(actor, c).allowed
    );
    const refCandidate = String(transfer.claimRef || '').trim().toLowerCase();
    if (refCandidate) {
      const byRef = accessibleClaims.find(
        (c) => c.referenceNumber.toLowerCase() === refCandidate
      );
      if (byRef) return byRef;
    }
    const claimNoCandidate = String(transfer.claimNumber || '')
      .trim()
      .toLowerCase();
    if (claimNoCandidate) {
      const byClaimNo = accessibleClaims.find(
        (c) => (c.claimNumber || '').trim().toLowerCase() === claimNoCandidate
      );
      if (byClaimNo) return byClaimNo;
    }
    const plateKey = this.normalizePlateKey(transfer.plateNumber);
    if (plateKey) {
      const plateMatches = accessibleClaims.filter(
        (c) => this.normalizePlateKey(c.form.plateNumber) === plateKey
      );
      if (plateMatches.length > 0) {
        return (
          plateMatches.find(
            (c) =>
              c.status !== 'Closed' &&
              ((transfer.policeReportFile && !c.receivedPoliceReportFile) ||
                (transfer.drivingLicenseFile &&
                  c.drivingLicenseStatus !== 'Accepted'))
          ) ||
          plateMatches.find((c) => c.status !== 'Closed') ||
          plateMatches[0]
        );
      }
    }
    return undefined;
  }

  private normalizePoliceReportAccountableParty(
    value: unknown
  ): PoliceReportAccountableParty | undefined {
    if (value === 'Insured' || value === 'Third Party') return value;
    const normalized = String(value || '').trim().toLowerCase();
    if (normalized === 'insured') return 'Insured';
    if (
      normalized === 'third party' ||
      normalized === 'third_party' ||
      normalized === 'thirdparty'
    ) {
      return 'Third Party';
    }
    return undefined;
  }

  private attachPoliceReportFromTransfer(
    actor: StoredUser,
    transfer: BranchDocumentTransferRecord,
    explicitClaimRef?: string,
    note?: string,
    accountablePartyRaw?: unknown
  ): ExtendedClaimRecord | undefined {
    if (!transfer.policeReportFile) return undefined;
    const claim = this.findMatchingClaimForTransfer(
      actor,
      transfer,
      explicitClaimRef
    );
    if (!claim) return undefined;
    if (
      claim.policeRequestStatus === 'Received & Verified' &&
      Boolean(claim.receivedPoliceReportFile) &&
      !isExecutiveDirectorRole(actor.roles)
    ) {
      throw new Error(
        'After Traffic Police Report attachment and verification, replacing or editing the police report can only be done by Director or Vice Director.'
      );
    }
    const accountableParty =
      this.normalizePoliceReportAccountableParty(accountablePartyRaw) ??
      this.normalizePoliceReportAccountableParty(
        transfer.policeReportAccountableParty
      );
    if (!accountableParty) {
      throw new Error(
        'Please select who is accountable on the Traffic Police Report (Insured or Third Party) before accepting and attaching.'
      );
    }

    const timestamp = nowEat();
    const receivedDate = new Date().toISOString().slice(0, 10);
    const sourceLabel =
      transfer.fromBranchId === transfer.targetBranchId
        ? `${transfer.sentByName} (${transfer.sentByRole})`
        : `${transfer.fromBranchName} (${transfer.fromBranchCode}) · ${transfer.sentByName} (${transfer.sentByRole})`;
    const remarksParts = [
      note ? note : null,
      `Accepted via ${transfer.transferNumber} from ${sourceLabel}`,
    ].filter(Boolean);

    transfer.policeReportAccountableParty = accountableParty;
    const transferTpCheck = sanitizePoliceReportThirdPartyDamageDetails(
      transfer.policeReportThirdPartyDamageDetails,
      accountableParty
    );
    const resolvedTpDetails = transferTpCheck.ok ? transferTpCheck.value : undefined;
    if (resolvedTpDetails) {
      transfer.policeReportThirdPartyDamageDetails = resolvedTpDetails;
    }
    claim.receivedPoliceReportFile = {
      name: transfer.policeReportFile.name,
      size: transfer.policeReportFile.size,
      mimeType: transfer.policeReportFile.mimeType,
      dataUrl: transfer.policeReportFile.dataUrl,
      receivedDate,
      policeReportNo: transfer.transferNumber,
      accountableParty,
      ...(resolvedTpDetails ? { thirdPartyDamageDetails: resolvedTpDetails } : {}),
      remarks: remarksParts.join(' · ').slice(0, 400),
      uploadedByUserId: actor.id,
      uploadedByName: actor.fullName,
      uploadedByRole: actor.roles.join(', '),
      uploadedAt: timestamp,
    };
    claim.policeRequestStatus = 'Received & Verified';
    if (claim.policeReportRequest) {
      claim.policeReportRequest = {
        ...claim.policeReportRequest,
        verifiedByName: actor.fullName,
        verifiedAt: timestamp,
      };
    }
    if (
      claim.pendingPoliceReport &&
      claim.pendingPoliceReport.status === 'Pending Acceptance'
    ) {
      claim.pendingPoliceReport = {
        ...claim.pendingPoliceReport,
        status: 'Accepted',
        reviewedByUserId: actor.id,
        reviewedByName: actor.fullName,
        reviewedByRole: actor.roles.join(', '),
        reviewedAt: timestamp,
      };
    }
    if (claim.status === 'Open') {
      claim.status = 'In Progress';
    }
    const assessmentReady =
      Boolean(claim.underwritingDetails) &&
      claim.policyVerificationStatus === 'Verified' &&
      claim.drivingLicenseStatus === 'Accepted' &&
      Boolean(claim.drivingLicenseFile) &&
      (claim.assessmentRequestStatus === 'None' ||
        claim.assessmentRequestStatus === 'Returned');
    claim.notifications.unshift({
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channel: 'In-App',
      eventTitle: 'Police Report Accepted & Attached to Claim',
      message: `Traffic police report (${transfer.policeReportFile.name}, Accountable: ${accountableParty}) via ${transfer.transferNumber} from ${sourceLabel} accepted by ${actor.fullName}.${
        assessmentReady ? ' Damage Assessment Request is now active and ready.' : ''
      }`,
      timestamp,
      status: 'Delivered',
    });

    transfer.attachedClaimRef = claim.referenceNumber;
    if (claim.claimNumber) {
      transfer.attachedClaimNumber = claim.claimNumber;
    }

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      claim.form.branchId || transfer.targetBranchId,
      'CLAIM_POLICE_REPORT_ATTACHED_FROM_TRANSFER',
      claim.claimNumber || claim.referenceNumber,
      `Accepted Police Report (${transfer.policeReportFile.name}, Accountable: ${accountableParty}) from transfer ${transfer.transferNumber} and attached to claim ${claim.referenceNumber}.`
    );

    return claim;
  }

  private attachDrivingLicenseFromTransfer(
    actor: StoredUser,
    transfer: BranchDocumentTransferRecord,
    explicitClaimRef?: string,
    note?: string
  ): ExtendedClaimRecord | undefined {
    if (!transfer.drivingLicenseFile) return undefined;
    const claim = this.findMatchingClaimForTransfer(
      actor,
      transfer,
      explicitClaimRef
    );
    if (!claim) return undefined;
    if (
      claim.drivingLicenseStatus === 'Accepted' &&
      Boolean(claim.drivingLicenseFile) &&
      !isExecutiveDirectorRole(actor.roles)
    ) {
      throw new Error(
        'After Driving Licence acceptance, replacing or editing the Driving Licence can only be done by Director or Vice Director.'
      );
    }

    const timestamp = nowEat();
    const sourceLabel =
      transfer.fromBranchId === transfer.targetBranchId
        ? `${transfer.sentByName} (${transfer.sentByRole})`
        : `${transfer.fromBranchName} (${transfer.fromBranchCode}) · ${transfer.sentByName} (${transfer.sentByRole})`;
    const remarksParts = [
      note ? note : null,
      `Accepted via ${transfer.transferNumber} from ${sourceLabel}`,
    ].filter(Boolean);

    claim.drivingLicenseFile = {
      name: transfer.drivingLicenseFile.name,
      size: transfer.drivingLicenseFile.size,
      mimeType: transfer.drivingLicenseFile.mimeType,
      dataUrl: transfer.drivingLicenseFile.dataUrl,
      ...(claim.form.licenseNo ? { licenseNo: claim.form.licenseNo } : {}),
      ...(claim.form.licenseGrade ? { licenseGrade: claim.form.licenseGrade } : {}),
      ...(claim.form.licenseExpiryDate
        ? { licenseExpiryDate: claim.form.licenseExpiryDate }
        : {}),
      remarks: remarksParts.join(' · ').slice(0, 400),
      submittedByUserId: transfer.sentByUserId,
      submittedByName: transfer.sentByName,
      submittedByRole: transfer.sentByRole,
      submittedAt: transfer.sentAt,
    };
    claim.drivingLicenseStatus = 'Accepted';
    claim.drivingLicenseReviewedByUserId = actor.id;
    claim.drivingLicenseReviewedByName = actor.fullName;
    claim.drivingLicenseReviewedByRole = actor.roles.join(', ');
    claim.drivingLicenseReviewedAt = timestamp;
    delete claim.drivingLicenseDeclineReason;

    if (claim.status === 'Open') {
      claim.status = 'In Progress';
    }
    const assessmentReady =
      Boolean(claim.underwritingDetails) &&
      claim.policyVerificationStatus === 'Verified' &&
      claim.policeRequestStatus === 'Received & Verified' &&
      Boolean(claim.receivedPoliceReportFile) &&
      (claim.assessmentRequestStatus === 'None' ||
        claim.assessmentRequestStatus === 'Returned');

    claim.notifications.unshift({
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channel: 'In-App',
      eventTitle: 'Driving Licence Accepted & Attached to Claim',
      message: `Driving Licence (${transfer.drivingLicenseFile.name}) via ${transfer.transferNumber} from ${sourceLabel} accepted by ${actor.fullName}.${
        assessmentReady ? ' All assessment prerequisites satisfied — Damage Assessment Request is now active and ready.' : ''
      }`,
      timestamp,
      status: 'Delivered',
    });

    transfer.attachedClaimRef = claim.referenceNumber;
    if (claim.claimNumber) {
      transfer.attachedClaimNumber = claim.claimNumber;
    }

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      claim.form.branchId || transfer.targetBranchId,
      'CLAIM_DRIVING_LICENSE_ATTACHED_FROM_TRANSFER',
      claim.claimNumber || claim.referenceNumber,
      `Accepted Driving Licence (${transfer.drivingLicenseFile.name}) from transfer ${transfer.transferNumber} and attached to claim ${claim.referenceNumber}.`
    );

    return claim;
  }

  getClaimBranchTransfersForUser(user: StoredUser): ClaimBranchTransferEntry[] {
    if (user.portalType !== 'staff') {
      return [];
    }
    const scopedIds = this.getUserScopedBranchIds(user);
    const hasRestrictedLifecycle = this.hasLifecycleClaimRestriction(user);
    const allowedRefs = hasRestrictedLifecycle
      ? new Set(this.getClaimsForUser(user).map((c) => c.referenceNumber))
      : null;

    const entries: ClaimBranchTransferEntry[] = [];
    for (const claim of this.claims) {
      if (!Array.isArray(claim.branchTransferHistory)) continue;
      if (allowedRefs && !allowedRefs.has(claim.referenceNumber)) continue;
      for (const entry of claim.branchTransferHistory) {
        if (
          scopedIds === null ||
          scopedIds.has(entry.fromBranchId) ||
          scopedIds.has(entry.toBranchId) ||
          entry.transferredByUserId === user.id
        ) {
          entries.push(entry);
        }
      }
    }
    return entries.sort(
      (a, b) =>
        (Date.parse(b.transferredAt) || 0) - (Date.parse(a.transferredAt) || 0)
    );
  }

  getPendingClaimBranchTransfersForUser(
    user: StoredUser
  ): PendingClaimBranchTransferRecord[] {
    if (user.portalType !== 'staff') {
      return [];
    }
    const scopedIds = this.getUserScopedBranchIds(user);
    const hasRestrictedLifecycle = this.hasLifecycleClaimRestriction(user);
    const allowedRefs = hasRestrictedLifecycle
      ? new Set(this.getClaimsForUser(user).map((c) => c.referenceNumber))
      : null;

    const pending: PendingClaimBranchTransferRecord[] = [];
    for (const claim of this.claims) {
      const item = claim.pendingBranchTransfer;
      if (!item) continue;
      if (allowedRefs && !allowedRefs.has(claim.referenceNumber)) continue;
      if (
        scopedIds === null ||
        scopedIds.has(item.fromBranchId) ||
        scopedIds.has(item.toBranchId) ||
        scopedIds.has(claim.form.branchId) ||
        item.requestedByUserId === user.id
      ) {
        pending.push(item);
      }
    }
    return pending.sort(
      (a, b) =>
        (Date.parse(b.requestedAt) || 0) - (Date.parse(a.requestedAt) || 0)
    );
  }

  transferClaimToBranch(
    actor: StoredUser,
    claimIdentifier: string,
    input: { targetBranchId: string; reason?: string }
  ): {
    claim: ExtendedClaimRecord;
    pendingTransfer: PendingClaimBranchTransferRecord;
  } {
    if (actor.portalType !== 'staff') {
      throw new Error('Only internal staff members can transfer claim files.');
    }
    if (this.isAdminUser(actor)) {
      throw new Error(
        'System Administration accounts may only perform tasks under the System Administrator menu.'
      );
    }
    if (isAuditorRole(actor.roles)) {
      throw new Error('Auditor accounts have read-only access.');
    }
    if (this.isScopedSurveyorOnly(actor)) {
      throw new Error(
        'Assigned-only Surveyor accounts cannot initiate claim file transfers.'
      );
    }
    if (!hasEffectiveRole(actor.roles, 'Claim Adjuster')) {
      throw new Error(
        'Access denied: Only a Claim Adjuster (or Director / Vice Director) may initiate a Claim File Transfer.'
      );
    }

    const needle = String(claimIdentifier || '').trim().toLowerCase();
    if (!needle) {
      throw new Error('Select or enter a Claim Ref / Claim No. to transfer.');
    }
    const claim = this.claims.find(
      (c) =>
        c.referenceNumber.toLowerCase() === needle ||
        (c.claimNumber || '').trim().toLowerCase() === needle
    );
    if (!claim) {
      throw new Error(`Claim "${claimIdentifier}" was not found.`);
    }

    const isBidCommitteeMember = Boolean(
      claim.bidCommittee?.members.some((m) => m.userId === actor.id)
    );
    if (
      !this.hasBranchScopeAccess(actor, claim.form.branchId) &&
      !isBidCommitteeMember
    ) {
      throw new Error(
        `Access denied: Claim ${claim.claimNumber || claim.referenceNumber} belongs to another branch (${claim.branchName || claim.form.branchId}).`
      );
    }
    const lifecycleGate = this.canStaffUserAccessClaimLifecycle(actor, claim);
    if (!lifecycleGate.allowed) {
      throw new Error(
        lifecycleGate.reason ||
          'Access denied: You do not currently have visibility into this claim.'
      );
    }

    const stageEval = evaluateClaimFileTransferStages(claim);
    if (!stageEval.eligible) {
      throw new Error(
        'Claim File Transfer is available only once the claim status is Verified (and on Towing Requested, Towing Assigned, Handover Finished, Police Report & Driving Licence, Assessment Requested, or Preliminary Submitted).'
      );
    }

    if (claim.pendingBranchTransfer?.status === 'Pending Approval') {
      throw new Error(
        `A Claim File Transfer request to ${claim.pendingBranchTransfer.toBranchName} is already awaiting Claim Manager approval.`
      );
    }

    const targetBranchId = String(input.targetBranchId || '').trim();
    if (!targetBranchId) {
      throw new Error('Select a destination branch for this claim file.');
    }
    const targetBranch = this.branches.find((b) => b.id === targetBranchId);
    if (!targetBranch) {
      throw new Error('Selected destination branch was not found.');
    }
    if (targetBranch.id === claim.form.branchId) {
      throw new Error(
        `Claim ${claim.claimNumber || claim.referenceNumber} is already owned by ${targetBranch.name}.`
      );
    }

    const fromBranchObj = this.branches.find((b) => b.id === claim.form.branchId);
    const fromBranchId = claim.form.branchId;
    const fromBranchName = fromBranchObj?.name || claim.branchName || fromBranchId;
    const fromBranchCode = fromBranchObj?.code || claim.branchCode || fromBranchId;

    const reason = String(input.reason || '').trim().slice(0, 500);
    const timestamp = nowEat();
    const matchedRole = resolveMatchedRoleLabel(
      actor.roles,
      ['Claim Adjuster', 'Director', 'Vice Director'],
      actor.roles[0] || 'Claim Adjuster'
    );

    const pendingTransfer: PendingClaimBranchTransferRecord = {
      id: `clm-trf-req-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      claimRef: claim.referenceNumber,
      ...(claim.claimNumber ? { claimNumber: claim.claimNumber } : {}),
      ...(claim.form.plateNumber ? { plateNumber: claim.form.plateNumber } : {}),
      ...(claim.form.insuredName ? { insuredName: claim.form.insuredName } : {}),
      claimStatus: claim.status,
      fromBranchId,
      fromBranchName,
      fromBranchCode,
      toBranchId: targetBranch.id,
      toBranchName: targetBranch.name,
      toBranchCode: targetBranch.code,
      ...(reason ? { reason } : {}),
      currentStageKey: stageEval.currentStageKey,
      currentStageLabel: stageEval.currentStageLabel,
      stages: stageEval.stages,
      status: 'Pending Approval',
      requestedByUserId: actor.id,
      requestedByName: actor.fullName,
      requestedByRole: matchedRole,
      requestedAt: timestamp,
    };

    claim.pendingBranchTransfer = pendingTransfer;

    claim.notifications.unshift({
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channel: 'In-App',
      eventTitle: 'Claim File Transfer Approval Requested',
      message: `Claim File Transfer (${claim.claimNumber ? `${claim.claimNumber} (${claim.referenceNumber})` : claim.referenceNumber}) from ${fromBranchName} (${fromBranchCode}) to ${targetBranch.name} (${targetBranch.code}) at stage "${stageEval.currentStageLabel}" requested by ${actor.fullName} (${matchedRole})${reason ? ` — Reason: "${reason}"` : ''}. Awaiting Claim Manager approval.`,
      timestamp,
      status: 'Delivered',
    });

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      fromBranchId,
      'CLAIM_BRANCH_TRANSFER_REQUESTED',
      claim.claimNumber || claim.referenceNumber,
      `Requested claim file transfer for ${claim.referenceNumber} from ${fromBranchName} to ${targetBranch.name} at stage "${stageEval.currentStageLabel}"${reason ? ` — ${reason}` : ''}.`
    );

    this.persist();
    return { claim, pendingTransfer };
  }

  reviewClaimBranchTransfer(
    actor: StoredUser,
    claimIdentifier: string,
    input: { decision: 'approve' | 'reject'; note?: string }
  ): {
    claim: ExtendedClaimRecord;
    transfer?: ClaimBranchTransferEntry;
    pendingTransfer?: PendingClaimBranchTransferRecord;
  } {
    if (actor.portalType !== 'staff') {
      throw new Error('Only internal staff members can review claim file transfers.');
    }
    if (this.isAdminUser(actor)) {
      throw new Error(
        'System Administration accounts may only perform tasks under the System Administrator menu.'
      );
    }
    if (isAuditorRole(actor.roles)) {
      throw new Error('Auditor accounts have read-only access.');
    }
    if (!hasEffectiveRole(actor.roles, 'Claim Manager')) {
      throw new Error(
        'Access denied: Only a Claim Manager (or Director / Vice Director) may approve or decline a Claim File Transfer.'
      );
    }

    const needle = String(claimIdentifier || '').trim().toLowerCase();
    if (!needle) {
      throw new Error('Claim reference is required.');
    }
    const claim = this.claims.find(
      (c) =>
        c.referenceNumber.toLowerCase() === needle ||
        (c.claimNumber || '').trim().toLowerCase() === needle
    );
    if (!claim) {
      throw new Error(`Claim "${claimIdentifier}" was not found.`);
    }

    const isBidCommitteeMember = Boolean(
      claim.bidCommittee?.members.some((m) => m.userId === actor.id)
    );
    if (
      !this.hasBranchScopeAccess(actor, claim.form.branchId) &&
      !isBidCommitteeMember
    ) {
      throw new Error(
        `Access denied: Claim ${claim.claimNumber || claim.referenceNumber} belongs to another branch (${claim.branchName || claim.form.branchId}).`
      );
    }
    const lifecycleGate = this.canStaffUserAccessClaimLifecycle(actor, claim);
    if (!lifecycleGate.allowed) {
      throw new Error(
        lifecycleGate.reason ||
          'Access denied: You do not currently have visibility into this claim.'
      );
    }

    const pending = claim.pendingBranchTransfer;
    if (!pending || pending.status !== 'Pending Approval') {
      throw new Error(
        'No pending Claim File Transfer request requires approval on this claim.'
      );
    }

    const decision = input.decision === 'reject' ? 'reject' : 'approve';
    const note = String(input.note || '').trim().slice(0, 500);
    const timestamp = nowEat();
    const matchedRole = resolveMatchedRoleLabel(
      actor.roles,
      ['Claim Manager', 'Director', 'Vice Director'],
      actor.roles[0] || 'Claim Manager'
    );

    if (decision === 'approve' && pending.requestedByUserId === actor.id) {
      throw new Error(
        'Access denied: Separation of duties violation — the Claim Adjuster who requested this file transfer cannot approve it.'
      );
    }

    if (decision === 'reject') {
      if (!note) {
        throw new Error(
          'Enter a reason before declining the Claim File Transfer request.'
        );
      }
      const rejectedRecord: PendingClaimBranchTransferRecord = {
        ...pending,
        status: 'Rejected',
        rejectedByUserId: actor.id,
        rejectedByName: actor.fullName,
        rejectedByRole: matchedRole,
        rejectedAt: timestamp,
        rejectionReason: note,
      };
      claim.pendingBranchTransfer = rejectedRecord;

      claim.notifications.unshift({
        id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        channel: 'In-App',
        eventTitle: 'Claim File Transfer Declined',
        message: `Claim File Transfer request (${claim.claimNumber ? `${claim.claimNumber} (${claim.referenceNumber})` : claim.referenceNumber}) to ${pending.toBranchName} was declined by ${actor.fullName} (${matchedRole}): "${note}".`,
        timestamp,
        status: 'Delivered',
      });

      this.addAudit(
        actor.username,
        actor.roles.join(', '),
        claim.form.branchId,
        'CLAIM_BRANCH_TRANSFER_REJECTED',
        claim.claimNumber || claim.referenceNumber,
        `Declined claim file transfer for ${claim.referenceNumber} to ${pending.toBranchName} — ${note}.`
      );

      this.persist();
      return { claim, pendingTransfer: rejectedRecord };
    }

    const targetBranch = this.branches.find((b) => b.id === pending.toBranchId);
    if (!targetBranch) {
      throw new Error('Destination branch for this transfer request no longer exists.');
    }

    const stageEval = evaluateClaimFileTransferStages(claim);
    const transfer: ClaimBranchTransferEntry = {
      id: `clm-trf-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      claimRef: claim.referenceNumber,
      ...(claim.claimNumber ? { claimNumber: claim.claimNumber } : {}),
      ...(claim.form.plateNumber ? { plateNumber: claim.form.plateNumber } : {}),
      ...(claim.form.insuredName ? { insuredName: claim.form.insuredName } : {}),
      claimStatus: claim.status,
      fromBranchId: pending.fromBranchId,
      fromBranchName: pending.fromBranchName,
      fromBranchCode: pending.fromBranchCode,
      toBranchId: targetBranch.id,
      toBranchName: targetBranch.name,
      toBranchCode: targetBranch.code,
      ...(pending.reason ? { reason: pending.reason } : {}),
      transferStageKey: stageEval.currentStageKey,
      transferStageLabel: stageEval.currentStageLabel,
      transferStages: stageEval.stages,
      requestedByUserId: pending.requestedByUserId,
      requestedByName: pending.requestedByName,
      requestedByRole: pending.requestedByRole,
      requestedAt: pending.requestedAt,
      approvedByUserId: actor.id,
      approvedByName: actor.fullName,
      approvedByRole: matchedRole,
      approvedAt: timestamp,
      ...(note ? { approvalNote: note } : {}),
      transferredByUserId: pending.requestedByUserId,
      transferredByName: pending.requestedByName,
      transferredByRole: pending.requestedByRole,
      transferredAt: timestamp,
    };

    claim.form.branchId = targetBranch.id;
    claim.branchName = targetBranch.name;
    claim.branchCode = targetBranch.code;
    claim.branchTransferHistory = [transfer, ...(claim.branchTransferHistory || [])];
    delete claim.pendingBranchTransfer;

    claim.notifications.unshift({
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channel: 'In-App',
      eventTitle: 'Claim File Transfer Approved',
      message: `Claim File Transfer (${claim.claimNumber ? `${claim.claimNumber} (${claim.referenceNumber})` : claim.referenceNumber}) from ${pending.fromBranchName} to ${targetBranch.name} (Stage: ${stageEval.currentStageLabel}) initiated by ${pending.requestedByName} was approved by ${actor.fullName} (${matchedRole})${note ? ` — Note: "${note}"` : '.'}`,
      timestamp,
      status: 'Delivered',
    });

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      pending.fromBranchId,
      'CLAIM_BRANCH_TRANSFERRED',
      claim.claimNumber || claim.referenceNumber,
      `Approved claim file transfer for ${claim.referenceNumber} from ${pending.fromBranchName} (${pending.fromBranchCode}) to ${targetBranch.name} (${targetBranch.code}) at stage "${stageEval.currentStageLabel}". Requested by ${pending.requestedByName}, approved by ${actor.fullName}.`
    );

    this.persist();
    return { claim, transfer };
  }

  createBranchTransfer(
    actor: StoredUser,
    input: {
      fromBranchId?: string;
      targetBranchId: string;
      targetRole?: string;
      claimRef?: string;
      claimNumber?: string;
      plateNumber?: string;
      insuredName?: string;
      driverName?: string;
      notes?: string;
      policeReportFile?: unknown;
      policeReportAccountableParty?: unknown;
      policeReportThirdPartyDamageDetails?: unknown;
      drivingLicenseFile?: unknown;
    }
  ): BranchDocumentTransferRecord {
    if (actor.portalType !== 'staff') {
      throw new Error('Only internal staff members can send inter-branch files.');
    }
    if (isAuditorRole(actor.roles)) {
      throw new Error('Auditor accounts have read-only access.');
    }
    const scopedIds = this.getUserScopedBranchIds(actor);
    const requestedFromId = String(input.fromBranchId || actor.branchId || '').trim();
    if (!requestedFromId) {
      throw new Error('Source branch is required.');
    }
    const fromBranch = this.branches.find((b) => b.id === requestedFromId);
    if (!fromBranch) {
      throw new Error('Selected source branch was not found.');
    }
    if (scopedIds !== null && !scopedIds.has(fromBranch.id)) {
      throw new Error(
        `You can only send files from your authorized branch scope (${actor.branchId || 'unassigned'}).`
      );
    }

    const targetBranchId = String(input.targetBranchId || '').trim();
    if (!targetBranchId) {
      throw new Error('Target branch is required.');
    }
    const targetBranch = this.branches.find((b) => b.id === targetBranchId);
    if (!targetBranch) {
      throw new Error('Selected target branch was not found.');
    }

    const targetRole = String(input.targetRole || '').trim().slice(0, 60);
    const claimRef = String(input.claimRef || '').trim().slice(0, 80);
    const claimNumber = String(input.claimNumber || '').trim().slice(0, 80);
    const plateNumber = String(input.plateNumber || '').trim().slice(0, 40);
    const hasClaimLink = Boolean(claimRef || claimNumber || plateNumber);

    if (this.hasLifecycleClaimRestriction(actor)) {
      const initiatedClaims = this.getClaimsForUser(actor);
      const matchesInitiated =
        (claimRef &&
          initiatedClaims.some(
            (c) => c.referenceNumber.toLowerCase() === claimRef.toLowerCase()
          )) ||
        (claimNumber &&
          initiatedClaims.some(
            (c) => (c.claimNumber || '').trim().toLowerCase() === claimNumber.toLowerCase()
          )) ||
        (plateNumber &&
          initiatedClaims.some(
            (c) =>
              this.normalizePlateKey(c.form.plateNumber) ===
              this.normalizePlateKey(plateNumber)
          ));
      if (!matchesInitiated) {
        throw new Error(this.getLifecycleRestrictionMessage(actor));
      }
    }

    if (targetBranch.id === fromBranch.id && !targetRole && !hasClaimLink) {
      throw new Error(
        'Select a different target branch, or specify a Target Role / Claim link for same-branch role handoff.'
      );
    }

    const policeReportFile = this.sanitizeTransferFile(
      input.policeReportFile,
      'Police Report file'
    );
    const drivingLicenseFile = this.sanitizeTransferFile(
      input.drivingLicenseFile,
      'Driving License file'
    );
    if (!policeReportFile && !drivingLicenseFile) {
      throw new Error(
        'Attach at least one file (Police Report or Driving License — both are not mandatory) before sending.'
      );
    }
    const policeReportAccountableParty = policeReportFile
      ? this.normalizePoliceReportAccountableParty(
          input.policeReportAccountableParty
        )
      : undefined;
    if (policeReportFile && !policeReportAccountableParty) {
      throw new Error(
        'Select who is accountable on the attached Traffic Police Report (Insured or Third Party).'
      );
    }
    let policeReportThirdPartyDamageDetails: PoliceReportThirdPartyDamageDetails | undefined;
    if (policeReportFile && policeReportAccountableParty === 'Insured') {
      const tpRes = sanitizePoliceReportThirdPartyDamageDetails(
        input.policeReportThirdPartyDamageDetails,
        policeReportAccountableParty
      );
      if (!tpRes.ok) {
        throw new Error(tpRes.error);
      }
      policeReportThirdPartyDamageDetails = tpRes.value;
    }

    const insuredName = String(input.insuredName || '').trim().slice(0, 140);
    const driverName = String(input.driverName || '').trim().slice(0, 140);
    const notes = String(input.notes || '').trim().slice(0, 500);

    const year = new Date().getFullYear();
    const seq = String(this.branchTransfers.length + 1).padStart(4, '0');
    const prefix = this.getIdPrefix();
    const transferNumber = `${prefix}TRF-${year}-${seq}`;
    const timestamp = nowEat();

    const record: BranchDocumentTransferRecord = {
      id: `trf-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      transferNumber,
      fromBranchId: fromBranch.id,
      fromBranchName: fromBranch.name,
      fromBranchCode: fromBranch.code,
      targetBranchId: targetBranch.id,
      targetBranchName: targetBranch.name,
      targetBranchCode: targetBranch.code,
      ...(targetRole ? { targetRole: targetRole as StaffRole } : {}),
      ...(claimRef ? { claimRef } : {}),
      ...(claimNumber ? { claimNumber } : {}),
      ...(plateNumber ? { plateNumber } : {}),
      ...(insuredName ? { insuredName } : {}),
      ...(driverName ? { driverName } : {}),
      ...(policeReportFile ? { policeReportFile } : {}),
      ...(policeReportAccountableParty ? { policeReportAccountableParty } : {}),
      ...(policeReportThirdPartyDamageDetails
        ? { policeReportThirdPartyDamageDetails }
        : {}),
      ...(drivingLicenseFile ? { drivingLicenseFile } : {}),
      ...(notes ? { notes } : {}),
      sentByUserId: actor.id,
      sentByName: actor.fullName,
      sentByRole: actor.roles.join(', '),
      sentAt: timestamp,
      status: 'Pending Acceptance',
    };

    this.branchTransfers.unshift(record);

    const attachedDocs = [
      policeReportFile
        ? `Police Report (${policeReportFile.name}${policeReportAccountableParty ? `, Accountable: ${policeReportAccountableParty}` : ''})`
        : null,
      drivingLicenseFile ? `Driving License (${drivingLicenseFile.name})` : null,
    ]
      .filter(Boolean)
      .join(' & ');

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      fromBranch.id,
      'BRANCH_FILE_TRANSFER_SENT',
      transferNumber,
      `Sent ${attachedDocs} from ${fromBranch.name} (${fromBranch.code}) to ${targetBranch.name} (${targetBranch.code})${targetRole ? ` [${targetRole}]` : ''}${plateNumber ? ` for plate ${plateNumber}` : ''}.`
    );
    this.persist();
    return record;
  }

  decideBranchTransfer(
    actor: StoredUser,
    transferId: string,
    decision: 'accept' | 'reject',
    noteRaw?: string,
    linkClaimRef?: string,
    policeReportAccountablePartyRaw?: unknown,
    policeReportThirdPartyDamageDetailsRaw?: unknown
  ): BranchDocumentTransferRecord {
    if (actor.portalType !== 'staff') {
      throw new Error('Only internal staff members can review inter-branch transfers.');
    }
    if (isAuditorRole(actor.roles)) {
      throw new Error('Auditor accounts have read-only access.');
    }
    const transfer = this.branchTransfers.find((t) => t.id === transferId);
    if (!transfer) {
      throw new Error('Branch file transfer record was not found.');
    }

    const scopedIds = this.getUserScopedBranchIds(actor);
    if (scopedIds !== null && !scopedIds.has(transfer.targetBranchId)) {
      throw new Error(
        `Only authorized staff in the target branch (${transfer.targetBranchName}) can accept or decline this transfer.`
      );
    }
    if (
      this.hasLifecycleClaimRestriction(actor) &&
      !this.isTransferVisibleToTechnicalUser(actor, transfer)
    ) {
      throw new Error(this.getLifecycleRestrictionMessage(actor));
    }

    if (transfer.status !== 'Pending Acceptance') {
      throw new Error(
        `Transfer ${transfer.transferNumber} has already been marked as ${transfer.status}.`
      );
    }

    const note = String(noteRaw || '').trim().slice(0, 400);
    const timestamp = nowEat();

    if (decision === 'reject') {
      if (!note) {
        throw new Error('Please provide a reason when declining or returning files.');
      }
      transfer.status = 'Rejected';
      transfer.rejectedByUserId = actor.id;
      transfer.rejectedByName = actor.fullName;
      transfer.rejectedByRole = actor.roles.join(', ');
      transfer.rejectedAt = timestamp;
      transfer.rejectionReason = note;

      this.addAudit(
        actor.username,
        actor.roles.join(', '),
        transfer.targetBranchId,
        'BRANCH_FILE_TRANSFER_REJECTED',
        transfer.transferNumber,
        `Declined inter-branch transfer from ${transfer.fromBranchName} to ${transfer.targetBranchName}: ${note}`
      );
    } else {
      const resolvedTransferAccountableParty = transfer.policeReportFile
        ? this.normalizePoliceReportAccountableParty(
            policeReportAccountablePartyRaw
          ) ??
          this.normalizePoliceReportAccountableParty(
            transfer.policeReportAccountableParty
          )
        : undefined;
      if (transfer.policeReportFile && resolvedTransferAccountableParty) {
        transfer.policeReportAccountableParty = resolvedTransferAccountableParty;
        if (
          resolvedTransferAccountableParty === 'Insured' &&
          policeReportThirdPartyDamageDetailsRaw !== undefined
        ) {
          const tpDecideRes = sanitizePoliceReportThirdPartyDamageDetails(
            policeReportThirdPartyDamageDetailsRaw,
            resolvedTransferAccountableParty
          );
          if (!tpDecideRes.ok) {
            throw new Error(tpDecideRes.error);
          }
          transfer.policeReportThirdPartyDamageDetails = tpDecideRes.value;
        } else if (resolvedTransferAccountableParty !== 'Insured') {
          delete transfer.policeReportThirdPartyDamageDetails;
        }
      }
      const attachedPoliceClaim = transfer.policeReportFile
        ? this.attachPoliceReportFromTransfer(
            actor,
            transfer,
            linkClaimRef,
            note,
            resolvedTransferAccountableParty
          )
        : undefined;
      const attachedLicenseClaim = transfer.drivingLicenseFile
        ? this.attachDrivingLicenseFromTransfer(
            actor,
            transfer,
            attachedPoliceClaim?.referenceNumber || linkClaimRef,
            note
          )
        : undefined;
      const attachedClaim = attachedPoliceClaim || attachedLicenseClaim;
      const attachedDocTypes = [
        attachedPoliceClaim ? 'Police Report' : null,
        attachedLicenseClaim ? 'Driving Licence' : null,
      ]
        .filter(Boolean)
        .join(' & ');

      transfer.status = 'Accepted';
      transfer.acceptedByUserId = actor.id;
      transfer.acceptedByName = actor.fullName;
      transfer.acceptedByRole = actor.roles.join(', ');
      transfer.acceptedAt = timestamp;
      if (note) {
        transfer.acceptanceNote = note;
      }

      this.addAudit(
        actor.username,
        actor.roles.join(', '),
        transfer.targetBranchId,
        'BRANCH_FILE_TRANSFER_ACCEPTED',
        transfer.transferNumber,
        `Target branch ${transfer.targetBranchName} accepted files from ${transfer.fromBranchName}${attachedClaim ? ` and attached ${attachedDocTypes || 'files'} to ${attachedClaim.claimNumber || attachedClaim.referenceNumber}` : ''}${note ? ` (${note})` : ''}.`
      );
    }

    this.persist();
    return transfer;
  }

  private getRecoverySettlementMeta(claim: ExtendedClaimRecord): {
    settled: boolean;
    settlementLabel: string;
    settledDate?: string;
    settledAmountETB: number;
  } {
    const workOrders =
      Array.isArray(claim.workOrders) && claim.workOrders.length > 0
        ? claim.workOrders
        : claim.workOrder
        ? [claim.workOrder]
        : [];
    const woTotal = workOrders.reduce(
      (sum, wo) => sum + (Number(wo.authorizedAmountETB) || 0),
      0
    );
    const linkedReqIds = new Set(
      workOrders.map((wo) => wo.assessmentRequestId).filter(Boolean)
    );
    let unlinkedInvoiceTotal = 0;
    let approvedInvoiceDate = '';
    if (
      Array.isArray(claim.assessmentRequests) &&
      claim.assessmentRequests.length > 0
    ) {
      for (const ar of claim.assessmentRequests) {
        if (ar.jointInvoice?.status === 'Approved') {
          if (!approvedInvoiceDate && ar.jointInvoice.approvedAt) {
            approvedInvoiceDate = ar.jointInvoice.approvedAt.slice(0, 10);
          }
          if (!linkedReqIds.has(ar.id) && !ar.workOrderId) {
            unlinkedInvoiceTotal += Number(ar.jointInvoice.totalAmountETB) || 0;
          }
        }
      }
    } else if (
      claim.jointInvoice?.status === 'Approved' &&
      workOrders.length === 0
    ) {
      unlinkedInvoiceTotal += Number(claim.jointInvoice.totalAmountETB) || 0;
      approvedInvoiceDate = claim.jointInvoice.approvedAt?.slice(0, 10) || '';
    }

    const addRepairsTotal = (claim.additionalRepairs || [])
      .filter((r) => r.status === 'Approved')
      .reduce((sum, r) => sum + (Number(r.estimatedCostETB) || 0), 0);
    const towingTotal = Number(claim.towingRequest?.estimatedCostETB) || 0;
    const settledAmountETB = Math.max(
      0,
      Math.round(woTotal + unlinkedInvoiceTotal + addRepairsTotal + towingTotal)
    );

    const releasedWo = workOrders.find(
      (wo) => wo.status === 'Vehicle Released' || Boolean(wo.vehicleReleasedAt)
    );
    const hasApprovedInvoice =
      claim.jointInvoice?.status === 'Approved' ||
      (claim.assessmentRequests || []).some(
        (ar) => ar.jointInvoice?.status === 'Approved'
      );

    const settled =
      claim.status === 'Closed' ||
      claim.status === 'Released' ||
      Boolean(releasedWo) ||
      hasApprovedInvoice;

    let settlementLabel = 'Not Settled';
    if (claim.status === 'Closed') {
      settlementLabel = 'Claim Closed';
    } else if (claim.status === 'Released' || releasedWo) {
      settlementLabel = 'Vehicle Released';
    } else if (hasApprovedInvoice) {
      settlementLabel = 'Joint Invoice Approved';
    }

    const settledDate =
      releasedWo?.vehicleReleasedAt?.slice(0, 10) ||
      approvedInvoiceDate ||
      (claim.status === 'Closed' || claim.status === 'Released'
        ? claim.statusUpdatedAt?.slice(0, 10)
        : undefined);

    return {
      settled,
      settlementLabel,
      ...(settledDate ? { settledDate } : {}),
      settledAmountETB,
    };
  }

  private canUserViewAllBranchesRecovery(user: StoredUser): boolean {
    if (this.canUserViewAllBranchesDailyReport(user)) return true;
    return (
      user.roles.includes('Recovery Collector') &&
      (Boolean(user.crossBranchAccess) ||
        this.isHeadOfficeBranch(user.branchId) ||
        this.isRecoveryCenterBranch(user.branchId))
    );
  }

  canUserManageRecoveryCollection(user: StoredUser): boolean {
    if (user.portalType !== 'staff') return false;
    if (this.isAdminUser(user)) return false;
    if (isAuditorRole(user.roles)) return false;
    if (user.userGroup === 'Operational') return true;
    return hasEffectiveRole(
      user.roles,
      'Recovery Collector',
      'Claim Adjuster',
      'Claim Manager',
      'Branch Supervisor',
      'Underwriting Manager',
      'Director',
      'Vice Director'
    );
  }

  getRecoveryCollectionForUser(
    user: StoredUser,
    options?: {
      status?: RecoveryCollectionFilterStatus;
      branchId?: string;
      search?: string;
    }
  ): RecoveryCollectionResponse {
    const canViewAll = this.canUserViewAllBranchesRecovery(user);
    const scopeMode = canViewAll ? 'all_branches' : 'branch_scoped';
    const scopedBranchIdSet = canViewAll
      ? null
      : new Set(
          getStaffBranchScopeIds(user.branchId, user.userGroup, this.branches)
        );
    const userClaimsScope = this.getUserScopedBranchIds(user);
    const canManage = this.canUserManageRecoveryCollection(user);

    const ownBranchObj = user.branchId
      ? this.branches.find((b) => b.id === user.branchId)
      : undefined;
    const scopeLabel = canViewAll
      ? isAuditorRole(user.roles)
        ? 'All Branches — Audit Oversight'
        : isExecutiveDirectorRole(user.roles)
        ? 'All Branches — Executive Directors'
        : 'All Branches — Recovery Collection Scope'
      : ownBranchObj
      ? scopedBranchIdSet && scopedBranchIdSet.size > 1
        ? `${ownBranchObj.name} & Sub-Branches`
        : ownBranchObj.name
      : 'Assigned Branch';

    const statusFilter: RecoveryCollectionFilterStatus =
      options?.status === 'ready_for_transfer' ||
      options?.status === 'transferred' ||
      options?.status === 'in_collection' ||
      options?.status === 'settled'
        ? options.status
        : 'all';
    const requestedBranchId =
      typeof options?.branchId === 'string' && options.branchId.trim()
        ? options.branchId.trim()
        : 'All';
    const searchQuery =
      typeof options?.search === 'string'
        ? options.search.trim().toLowerCase()
        : '';

    const branchMap = new Map<
      string,
      { id: string; code: string; name: string; region: string }
    >();
    for (const b of this.branches) {
      if (scopedBranchIdSet === null || scopedBranchIdSet.has(b.id)) {
        branchMap.set(b.id, {
          id: b.id,
          code: b.code,
          name: b.name,
          region: b.region,
        });
      }
    }

    const summary: RecoveryCollectionSummary = {
      totalCases: 0,
      readyForTransferCount: 0,
      transferredOpenCount: 0,
      inCollectionCount: 0,
      settledCount: 0,
      totalRecoverableETB: 0,
      totalCollectedETB: 0,
      totalOutstandingETB: 0,
    };

    const items: RecoveryCollectionItem[] = [];

    for (const c of this.claims) {
      const settlement = this.getRecoverySettlementMeta(c);
      const accountableParty: PoliceReportAccountableParty | 'Unspecified' =
        c.receivedPoliceReportFile?.accountableParty === 'Third Party'
          ? 'Third Party'
          : c.receivedPoliceReportFile?.accountableParty === 'Insured'
          ? 'Insured'
          : 'Unspecified';
      const hasRecoveryCase = Boolean(c.recoveryCase);
      const isEligible =
        (settlement.settled && accountableParty === 'Third Party') ||
        hasRecoveryCase;
      if (!isEligible) continue;

      const originBranchId = c.form?.branchId || 'unassigned';
      const originBranchObj = this.branches.find((b) => b.id === originBranchId);
      const originBranchCode = originBranchObj?.code || c.branchCode || originBranchId;
      const originBranchName = originBranchObj?.name || c.branchName || originBranchId;

      const currentBranchId = c.recoveryCase?.currentBranchId || originBranchId;
      const currentBranchObj = this.branches.find((b) => b.id === currentBranchId);
      const currentBranchCode = currentBranchObj?.code || originBranchCode;
      const currentBranchName =
        c.recoveryCase?.currentBranchName ||
        currentBranchObj?.name ||
        originBranchName;

      const inUserScope =
        scopedBranchIdSet === null ||
        scopedBranchIdSet.has(originBranchId) ||
        scopedBranchIdSet.has(currentBranchId) ||
        c.recoveryCase?.assignedCollectorUserId === user.id;
      if (!inUserScope) continue;

      if (!branchMap.has(originBranchId)) {
        branchMap.set(originBranchId, {
          id: originBranchId,
          code: originBranchCode,
          name: originBranchName,
          region: originBranchObj?.region || 'Branch',
        });
      }
      if (!branchMap.has(currentBranchId)) {
        branchMap.set(currentBranchId, {
          id: currentBranchId,
          code: currentBranchCode,
          name: currentBranchName,
          region: currentBranchObj?.region || 'Branch',
        });
      }

      if (
        requestedBranchId !== 'All' &&
        originBranchId !== requestedBranchId &&
        currentBranchId !== requestedBranchId
      ) {
        continue;
      }

      const transferred = Boolean(
        c.recoveryCase?.transferred ||
          (c.recoveryCase?.transferHistory &&
            c.recoveryCase.transferHistory.length > 0) ||
          (c.recoveryCase &&
            (c.recoveryCase.collectedETB > 0 ||
              c.recoveryCase.status === 'In Collection' ||
              c.recoveryCase.status === 'Settled'))
      );

      const collectionStatus: RecoveryCollectionItem['collectionStatus'] =
        c.recoveryCase?.status === 'Settled'
          ? 'Settled'
          : c.recoveryCase?.status === 'In Collection'
          ? 'In Collection'
          : transferred
          ? 'Open'
          : 'Ready for Transfer';

      const recoverableAmountETB = Math.max(
        0,
        Math.round(
          c.recoveryCase && c.recoveryCase.amountETB > 0
            ? c.recoveryCase.amountETB
            : settlement.settledAmountETB
        )
      );
      const collectedAmountETB = Math.max(
        0,
        Math.round(c.recoveryCase?.collectedETB || 0)
      );
      const outstandingAmountETB = Math.max(
        0,
        recoverableAmountETB - collectedAmountETB
      );

      const thirdPartyName =
        c.recoveryCase?.responsibleParty ||
        c.form?.otherPartyOwnerDriver?.trim() ||
        'Accountable Third Party';
      const thirdPartyPolicyDetails =
        c.recoveryCase?.thirdPartyInsurer ||
        c.form?.otherInsuredPolicyDetails?.trim() ||
        c.form?.otherDriverPolicyDetails?.trim() ||
        undefined;

      if (searchQuery) {
        const haystack = [
          c.referenceNumber,
          c.claimNumber || '',
          originBranchName,
          originBranchCode,
          currentBranchName,
          currentBranchCode,
          c.form?.plateNumber || '',
          c.form?.insuredName || '',
          thirdPartyName,
          thirdPartyPolicyDetails || '',
          c.receivedPoliceReportFile?.policeReportNo || '',
          c.recoveryCase?.assignedCollectorName || '',
          collectionStatus,
          settlement.settlementLabel,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchQuery)) {
          continue;
        }
      }

      // Summary counts reflect scope + branch + search (before status tab filter)
      summary.totalCases += 1;
      if (collectionStatus === 'Ready for Transfer') {
        summary.readyForTransferCount += 1;
      } else if (collectionStatus === 'Open') {
        summary.transferredOpenCount += 1;
      } else if (collectionStatus === 'In Collection') {
        summary.inCollectionCount += 1;
      } else {
        summary.settledCount += 1;
      }
      summary.totalRecoverableETB += recoverableAmountETB;
      summary.totalCollectedETB += collectedAmountETB;
      summary.totalOutstandingETB += outstandingAmountETB;

      if (
        (statusFilter === 'ready_for_transfer' &&
          collectionStatus !== 'Ready for Transfer') ||
        (statusFilter === 'transferred' && !transferred) ||
        (statusFilter === 'in_collection' &&
          collectionStatus !== 'In Collection') ||
        (statusFilter === 'settled' && collectionStatus !== 'Settled')
      ) {
        continue;
      }

      const canInspectInClaimsPanel =
        this.canStaffUserAccessClaimLifecycle(user, c).allowed &&
        (userClaimsScope === null ||
          userClaimsScope.has(originBranchId) ||
          c.readyForAssessment?.assignedMechanicUserId === user.id ||
          Boolean(c.bidCommittee?.members.some((m) => m.userId === user.id)));

      items.push({
        referenceNumber: c.referenceNumber,
        ...(c.claimNumber ? { claimNumber: c.claimNumber } : {}),
        originBranchId,
        originBranchCode,
        originBranchName,
        currentBranchId,
        currentBranchCode,
        currentBranchName,
        plateNumber: c.form?.plateNumber || '',
        insuredName: c.form?.insuredName || '',
        thirdPartyName,
        ...(thirdPartyPolicyDetails ? { thirdPartyPolicyDetails } : {}),
        claimStatus: c.status,
        settlementLabel: settlement.settlementLabel,
        ...(settlement.settledDate ? { settledDate: settlement.settledDate } : {}),
        settledAmountETB: settlement.settledAmountETB,
        ...(c.receivedPoliceReportFile?.policeReportNo
          ? { policeReportNo: c.receivedPoliceReportFile.policeReportNo }
          : {}),
        accountableParty,
        transferred,
        collectionStatus,
        recoverableAmountETB,
        collectedAmountETB,
        outstandingAmountETB,
        ...(c.recoveryCase?.assignedCollectorUserId
          ? { assignedCollectorUserId: c.recoveryCase.assignedCollectorUserId }
          : {}),
        ...(c.recoveryCase?.assignedCollectorName
          ? { assignedCollectorName: c.recoveryCase.assignedCollectorName }
          : {}),
        ...(c.recoveryCase?.transferredByName
          ? { transferredByName: c.recoveryCase.transferredByName }
          : {}),
        ...(c.recoveryCase?.transferredAt
          ? { transferredAt: c.recoveryCase.transferredAt }
          : {}),
        ...(c.recoveryCase?.transferNote
          ? { transferNote: c.recoveryCase.transferNote }
          : {}),
        transferHistory: c.recoveryCase?.transferHistory || [],
        collectionHistory: c.recoveryCase?.collectionHistory || [],
        ...(c.recoveryCase?.updatedAt
          ? { updatedAt: c.recoveryCase.updatedAt }
          : c.statusUpdatedAt
          ? { updatedAt: c.statusUpdatedAt }
          : {}),
        canTransfer: canManage,
        canCollect: canManage,
        canInspectInClaimsPanel,
      });
    }

    items.sort((a, b) => {
      if (a.collectionStatus === 'Ready for Transfer' && b.collectionStatus !== 'Ready for Transfer') {
        return -1;
      }
      if (b.collectionStatus === 'Ready for Transfer' && a.collectionStatus !== 'Ready for Transfer') {
        return 1;
      }
      return (b.updatedAt || b.settledDate || '').localeCompare(
        a.updatedAt || a.settledDate || ''
      );
    });

    const collectors: RecoveryCollectorOption[] = this.users
      .filter(
        (u) =>
          u.portalType === 'staff' &&
          u.status === 'Active' &&
          !this.isAdminUser(u) &&
          !isAuditorRole(u.roles) &&
          (u.roles.includes('Recovery Collector') ||
            u.userGroup === 'Operational')
      )
      .map((u) => {
        const b = u.branchId
          ? this.branches.find((br) => br.id === u.branchId)
          : undefined;
        return {
          id: u.id,
          fullName: u.fullName,
          username: u.username,
          employeeId: u.employeeId,
          ...(u.branchId ? { branchId: u.branchId } : {}),
          ...(b ? { branchName: b.name } : {}),
          roles: u.roles,
          isDedicatedCollector: u.roles.includes('Recovery Collector'),
        };
      })
      .sort((a, b) => {
        if (a.isDedicatedCollector && !b.isDedicatedCollector) return -1;
        if (!a.isDedicatedCollector && b.isDedicatedCollector) return 1;
        return a.fullName.localeCompare(b.fullName);
      });

    const availableBranches = Array.from(branchMap.values()).sort((a, b) => {
      if (a.id === user.branchId) return -1;
      if (b.id === user.branchId) return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      scopeMode,
      scopeLabel,
      canManage,
      summary,
      items,
      collectors,
      availableBranches,
    };
  }

  transferRecoveryCollectionClaim(
    actor: StoredUser,
    claimRef: string,
    input: {
      toBranchId: string;
      assignedCollectorUserId?: string;
      responsibleParty?: string;
      thirdPartyPlate?: string;
      thirdPartyInsurer?: string;
      amountETB?: number;
      note?: string;
    }
  ): ExtendedClaimRecord {
    if (!this.canUserManageRecoveryCollection(actor)) {
      throw new Error(
        'Access denied: Your role is not authorized to transfer claims in Recovery Collection.'
      );
    }
    const claim = this.claims.find((c) => c.referenceNumber === claimRef);
    if (!claim) {
      throw new Error('Claim not found.');
    }

    const settlement = this.getRecoverySettlementMeta(claim);
    const isThirdPartyAccountable =
      claim.receivedPoliceReportFile?.accountableParty === 'Third Party';
    if ((!settlement.settled || !isThirdPartyAccountable) && !claim.recoveryCase) {
      throw new Error(
        'Only settled claims with Accountable Party = Third Party can be transferred in Recovery Collection.'
      );
    }

    const canViewAll = this.canUserViewAllBranchesRecovery(actor);
    if (!canViewAll) {
      const scopedIds = new Set(
        getStaffBranchScopeIds(actor.branchId, actor.userGroup, this.branches)
      );
      const originBranchId = claim.form?.branchId || '';
      const currentRecoveryBranchId = claim.recoveryCase?.currentBranchId || '';
      if (
        !scopedIds.has(originBranchId) &&
        !scopedIds.has(currentRecoveryBranchId) &&
        claim.recoveryCase?.assignedCollectorUserId !== actor.id
      ) {
        throw new Error(
          'Access denied: This claim is outside your authorized branch scope.'
        );
      }
    }

    const toBranchId = String(input.toBranchId || '').trim();
    const targetBranch = this.branches.find((b) => b.id === toBranchId);
    if (!targetBranch) {
      throw new Error('Select a valid target branch for Recovery Collection transfer.');
    }

    const assignedCollectorId = String(
      input.assignedCollectorUserId || ''
    ).trim();
    let collectorUser: StoredUser | undefined;
    if (assignedCollectorId) {
      collectorUser = this.users.find(
        (u) =>
          u.id === assignedCollectorId &&
          u.portalType === 'staff' &&
          u.status === 'Active' &&
          !this.isAdminUser(u)
      );
      if (!collectorUser) {
        throw new Error('Selected Recovery Collector account was not found or is inactive.');
      }
    }

    const fromBranchId =
      claim.recoveryCase?.currentBranchId || claim.form?.branchId || 'unassigned';
    const fromBranchObj = this.branches.find((b) => b.id === fromBranchId);
    const fromBranchName =
      claim.recoveryCase?.currentBranchName ||
      fromBranchObj?.name ||
      claim.branchName ||
      fromBranchId;

    const parsedAmount = Number(input.amountETB);
    const defaultAmount =
      claim.recoveryCase && claim.recoveryCase.amountETB > 0
        ? claim.recoveryCase.amountETB
        : settlement.settledAmountETB;
    const amountETB =
      Number.isFinite(parsedAmount) && parsedAmount >= 0
        ? Math.round(parsedAmount)
        : defaultAmount;

    const responsibleParty =
      String(input.responsibleParty || '').trim().slice(0, 160) ||
      claim.recoveryCase?.responsibleParty ||
      claim.form?.otherPartyOwnerDriver?.trim() ||
      'Accountable Third Party';
    const thirdPartyPlate =
      String(input.thirdPartyPlate || '').trim().slice(0, 40) ||
      claim.recoveryCase?.thirdPartyPlate ||
      undefined;
    const thirdPartyInsurer =
      String(input.thirdPartyInsurer || '').trim().slice(0, 200) ||
      claim.recoveryCase?.thirdPartyInsurer ||
      claim.form?.otherInsuredPolicyDetails?.trim() ||
      claim.form?.otherDriverPolicyDetails?.trim() ||
      undefined;
    const note = String(input.note || '').trim().slice(0, 500);
    const timestamp = nowEat();

    const historyEntry: RecoveryTransferHistoryEntry = {
      id: `rec-trf-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      fromBranchId,
      fromBranchName,
      toBranchId: targetBranch.id,
      toBranchName: targetBranch.name,
      ...(collectorUser
        ? {
            assignedCollectorUserId: collectorUser.id,
            assignedCollectorName: collectorUser.fullName,
          }
        : {}),
      transferredByUserId: actor.id,
      transferredByName: actor.fullName,
      transferredByRole: actor.roles.join(', '),
      transferredAt: timestamp,
      ...(note ? { note } : {}),
    };

    const prevCollected = Math.max(0, Math.round(claim.recoveryCase?.collectedETB || 0));
    const prevStatus = claim.recoveryCase?.status;
    const nextStatus: 'Open' | 'In Collection' | 'Settled' =
      prevStatus === 'Settled' || (amountETB > 0 && prevCollected >= amountETB)
        ? 'Settled'
        : prevCollected > 0 || prevStatus === 'In Collection'
        ? 'In Collection'
        : 'Open';

    claim.recoveryCase = {
      responsibleParty,
      ...(thirdPartyPlate ? { thirdPartyPlate } : {}),
      ...(thirdPartyInsurer ? { thirdPartyInsurer } : {}),
      amountETB,
      collectedETB: prevCollected,
      status: nextStatus,
      transferred: true,
      currentBranchId: targetBranch.id,
      currentBranchName: targetBranch.name,
      ...(collectorUser
        ? {
            assignedCollectorUserId: collectorUser.id,
            assignedCollectorName: collectorUser.fullName,
          }
        : {}),
      transferredByUserId: actor.id,
      transferredByName: actor.fullName,
      transferredAt: timestamp,
      ...(note ? { transferNote: note } : {}),
      transferHistory: [
        historyEntry,
        ...(claim.recoveryCase?.transferHistory || []),
      ],
      collectionHistory: claim.recoveryCase?.collectionHistory || [],
      updatedAt: timestamp,
      updatedByName: actor.fullName,
    };

    claim.notifications.unshift({
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channel: 'In-App',
      eventTitle: 'Recovery Collection Case Transferred',
      message: `Settled third-party recovery case (${claim.claimNumber || claim.referenceNumber}, Recoverable: ${amountETB.toLocaleString()} ETB) transferred from ${fromBranchName} to ${targetBranch.name}${collectorUser ? ` (Collector: ${collectorUser.fullName})` : ''} by ${actor.fullName}.${note ? ` Note: ${note}` : ''}`,
      timestamp,
      status: 'Delivered',
    });

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      targetBranch.id,
      'RECOVERY_COLLECTION_TRANSFERRED',
      claim.claimNumber || claim.referenceNumber,
      `Transferred recovery case for ${claim.referenceNumber} from ${fromBranchName} to ${targetBranch.name}${collectorUser ? ` (Collector: ${collectorUser.fullName})` : ''}, recoverable amount ${amountETB} ETB.`
    );

    this.persist();
    return claim;
  }

  recordRecoveryCollectionPayment(
    actor: StoredUser,
    claimRef: string,
    input: {
      paymentAmountETB?: number;
      paymentDate?: string;
      receiptRef?: string;
      amountETB?: number;
      responsibleParty?: string;
      thirdPartyPlate?: string;
      thirdPartyInsurer?: string;
      status?: 'Open' | 'In Collection' | 'Settled';
      note?: string;
    }
  ): ExtendedClaimRecord {
    if (!this.canUserManageRecoveryCollection(actor)) {
      throw new Error(
        'Access denied: Your role is not authorized to record Recovery Collection updates.'
      );
    }
    const claim = this.claims.find((c) => c.referenceNumber === claimRef);
    if (!claim) {
      throw new Error('Claim not found.');
    }

    const settlement = this.getRecoverySettlementMeta(claim);
    const isThirdPartyAccountable =
      claim.receivedPoliceReportFile?.accountableParty === 'Third Party';
    if ((!settlement.settled || !isThirdPartyAccountable) && !claim.recoveryCase) {
      throw new Error(
        'Only settled claims with Accountable Party = Third Party can be updated in Recovery Collection.'
      );
    }

    const canViewAll = this.canUserViewAllBranchesRecovery(actor);
    if (!canViewAll) {
      const scopedIds = new Set(
        getStaffBranchScopeIds(actor.branchId, actor.userGroup, this.branches)
      );
      const originBranchId = claim.form?.branchId || '';
      const currentRecoveryBranchId = claim.recoveryCase?.currentBranchId || '';
      if (
        !scopedIds.has(originBranchId) &&
        !scopedIds.has(currentRecoveryBranchId) &&
        claim.recoveryCase?.assignedCollectorUserId !== actor.id
      ) {
        throw new Error(
          'Access denied: This claim is outside your authorized branch scope.'
        );
      }
    }

    const timestamp = nowEat();
    const paymentAmount = Number(input.paymentAmountETB) || 0;
    if (paymentAmount < 0) {
      throw new Error('Collected payment amount cannot be negative.');
    }

    const existingAmount =
      claim.recoveryCase && claim.recoveryCase.amountETB > 0
        ? claim.recoveryCase.amountETB
        : settlement.settledAmountETB;
    const requestedAmount = Number(input.amountETB);
    const amountETB =
      Number.isFinite(requestedAmount) && requestedAmount >= 0
        ? Math.round(requestedAmount)
        : existingAmount;

    const prevCollected = Math.max(0, Math.round(claim.recoveryCase?.collectedETB || 0));
    const collectedETB = Math.round(prevCollected + paymentAmount);
    const note = String(input.note || '').trim().slice(0, 500);
    const receiptRef = String(input.receiptRef || '').trim().slice(0, 80);
    const paymentDate =
      typeof input.paymentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate.trim())
        ? input.paymentDate.trim()
        : new Date().toISOString().slice(0, 10);

    const collectionHistory = [...(claim.recoveryCase?.collectionHistory || [])];
    if (paymentAmount > 0) {
      const entry: RecoveryCollectionPaymentEntry = {
        id: `rec-pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        amountETB: Math.round(paymentAmount),
        paymentDate,
        ...(receiptRef ? { receiptRef } : {}),
        ...(note ? { note } : {}),
        recordedByUserId: actor.id,
        recordedByName: actor.fullName,
        recordedByRole: actor.roles.join(', '),
        recordedAt: timestamp,
      };
      collectionHistory.unshift(entry);
    }

    let nextStatus: 'Open' | 'In Collection' | 'Settled';
    if (
      input.status === 'Settled' ||
      (amountETB > 0 && collectedETB >= amountETB)
    ) {
      nextStatus = 'Settled';
    } else if (input.status === 'In Collection' || collectedETB > 0) {
      nextStatus = 'In Collection';
    } else {
      nextStatus = 'Open';
    }

    const originBranchId = claim.form?.branchId || 'unassigned';
    const originBranchObj = this.branches.find((b) => b.id === originBranchId);
    const currentBranchId = claim.recoveryCase?.currentBranchId || originBranchId;
    const currentBranchName =
      claim.recoveryCase?.currentBranchName ||
      originBranchObj?.name ||
      claim.branchName ||
      originBranchId;

    claim.recoveryCase = {
      ...(claim.recoveryCase || {}),
      responsibleParty:
        String(input.responsibleParty || '').trim().slice(0, 160) ||
        claim.recoveryCase?.responsibleParty ||
        claim.form?.otherPartyOwnerDriver?.trim() ||
        'Accountable Third Party',
      ...(String(input.thirdPartyPlate || '').trim()
        ? { thirdPartyPlate: String(input.thirdPartyPlate).trim().slice(0, 40) }
        : claim.recoveryCase?.thirdPartyPlate
        ? { thirdPartyPlate: claim.recoveryCase.thirdPartyPlate }
        : {}),
      ...(String(input.thirdPartyInsurer || '').trim()
        ? { thirdPartyInsurer: String(input.thirdPartyInsurer).trim().slice(0, 200) }
        : claim.recoveryCase?.thirdPartyInsurer
        ? { thirdPartyInsurer: claim.recoveryCase.thirdPartyInsurer }
        : claim.form?.otherInsuredPolicyDetails?.trim()
        ? { thirdPartyInsurer: claim.form.otherInsuredPolicyDetails.trim() }
        : {}),
      amountETB,
      collectedETB,
      status: nextStatus,
      transferred: Boolean(claim.recoveryCase?.transferred ?? true),
      currentBranchId,
      currentBranchName,
      collectionHistory,
      transferHistory: claim.recoveryCase?.transferHistory || [],
      updatedAt: timestamp,
      updatedByName: actor.fullName,
    };

    claim.notifications.unshift({
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      channel: 'In-App',
      eventTitle:
        nextStatus === 'Settled'
          ? 'Recovery Collection Settled'
          : 'Recovery Collection Updated',
      message: `${actor.fullName} updated third-party recovery on ${claim.claimNumber || claim.referenceNumber}${paymentAmount > 0 ? `: recorded payment ${Math.round(paymentAmount).toLocaleString()} ETB` : ''} (Collected ${collectedETB.toLocaleString()} / ${amountETB.toLocaleString()} ETB · Status: ${nextStatus}).${receiptRef ? ` Receipt: ${receiptRef}.` : ''}`,
      timestamp,
      status: 'Delivered',
    });

    this.addAudit(
      actor.username,
      actor.roles.join(', '),
      currentBranchId,
      'RECOVERY_COLLECTION_UPDATED',
      claim.claimNumber || claim.referenceNumber,
      `Recovery collection updated by ${actor.fullName}: payment ${Math.round(paymentAmount)} ETB, total collected ${collectedETB}/${amountETB} ETB (${nextStatus}).`
    );

    this.persist();
    return claim;
  }
}

export const mcmsStore = new McmsStore();
