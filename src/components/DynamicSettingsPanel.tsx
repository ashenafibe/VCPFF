import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileText,
  FileUp,
  ImagePlus,
  LayoutDashboard,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CalendarDateFormat,
  PoliceReportAttachmentFile,
  SiteBrandingSettings,
} from '../types/portal';
import {
  formatDateByPreference,
  normalizeCalendarDateFormat,
} from '../utils/ethiopianCalendar';
import {
  DEFAULT_PRELIM_SURVEY_TITLE_AMHARIC,
  DEFAULT_PRELIM_SURVEY_TITLE_ENGLISH,
  downloadPreliminarySurveyPdf,
  PreliminarySurveyHeaderBlock,
  PreliminarySurveySheetData,
} from './PreliminarySurveyPrintModal';
import {
  DEFAULT_WORK_ORDER_BODY_AMHARIC,
  DEFAULT_WORK_ORDER_BODY_ENGLISH,
  DEFAULT_WORK_ORDER_BORDER_COLOR,
  DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC,
  DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH,
  DEFAULT_WORK_ORDER_SUBJECT_AMHARIC,
  DEFAULT_WORK_ORDER_SUBJECT_ENGLISH,
  DEFAULT_WORK_ORDER_TERMS_NOTE,
  DEFAULT_WORK_ORDER_TITLE_AMHARIC,
  DEFAULT_WORK_ORDER_TITLE_ENGLISH,
  downloadWorkOrderPdf,
  renderWorkOrderTemplateText,
  WorkOrderHeaderBlock,
  WorkOrderSheetData,
} from './WorkOrderPrintModal';
import {
  DEFAULT_RELEASE_BODY_1,
  DEFAULT_RELEASE_BODY_2,
  DEFAULT_RELEASE_CITY,
  DEFAULT_RELEASE_CLOSING,
  DEFAULT_RELEASE_TITLE_LINE_1,
  DEFAULT_RELEASE_TITLE_LINE_2,
  downloadReleaseRequestPdf,
  formatReleaseDateDisplay,
  ReleaseRequestHeaderBlock,
  ReleaseRequestSheetData,
  renderPlainReleaseParagraph,
  renderReleaseBodyParagraph1Jsx,
} from './ReleaseRequestPrintModal';
import {
  DEFAULT_TOWING_CITY,
  DEFAULT_TOWING_FAX_LABEL,
  DEFAULT_TOWING_FAX_NUMBER,
  DEFAULT_TOWING_ORG_AMHARIC,
  DEFAULT_TOWING_RECOVERY_SECTION_TITLE,
  DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL,
  DEFAULT_TOWING_REQUESTER_ROLE_CAPTION,
  DEFAULT_TOWING_REQUESTER_SECTION_TITLE,
  DEFAULT_TOWING_TITLE_LINE_1,
  DEFAULT_TOWING_TITLE_LINE_2,
  downloadTowingRequestPdf,
  resolveTowingTitles,
  TowingRequestDocumentSheet,
  TowingRequestSheetData,
} from './TowingRequestPrintModal';
import {
  DEFAULT_HANDOVER_DELIVERED_BY_LABEL,
  DEFAULT_HANDOVER_ORG_AMHARIC,
  DEFAULT_HANDOVER_RECEIVED_BY_LABEL,
  DEFAULT_HANDOVER_SECTION_1_TITLE,
  DEFAULT_HANDOVER_SECTION_2_TITLE,
  DEFAULT_HANDOVER_TERMS_NOTE,
  DEFAULT_HANDOVER_TITLE_AMHARIC,
  DEFAULT_HANDOVER_TITLE_ENGLISH,
  DEFAULT_HANDOVER_YARD_LOCATION,
  downloadHandoverFormPdf,
  HandoverFormDocumentSheet,
  HandoverFormSheetData,
} from './HandoverFormPrintModal';
import {
  DEFAULT_INVESTIGATION_BACK_CUSTOM_ITEMS,
  DEFAULT_INVESTIGATION_BACK_INTRO_NOTE,
  DEFAULT_INVESTIGATION_BACK_SECTION_TITLE,
  DEFAULT_INVESTIGATION_FRONT_SECTION_TITLE,
  DEFAULT_INVESTIGATION_INVESTIGATOR_LABEL,
  DEFAULT_INVESTIGATION_ORG_AMHARIC,
  DEFAULT_INVESTIGATION_RECOMMENDATION_LABEL,
  DEFAULT_INVESTIGATION_REVIEWER_LABEL,
  DEFAULT_INVESTIGATION_TERMS_NOTE,
  DEFAULT_INVESTIGATION_TITLE_AMHARIC,
  DEFAULT_INVESTIGATION_TITLE_ENGLISH,
  downloadInvestigationReportPdf,
  InvestigationPreviewPage,
  InvestigationReportDocumentSheet,
  InvestigationReportSheetData,
} from './InvestigationReportPrintModal';
import {
  DEFAULT_RECOVERY_RELEASE_BODY_1,
  DEFAULT_RECOVERY_RELEASE_BODY_2,
  DEFAULT_RECOVERY_RELEASE_CITY,
  DEFAULT_RECOVERY_RELEASE_CLOSING,
  DEFAULT_RECOVERY_RELEASE_LOCATION,
  DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC,
  DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH,
  downloadRecoveryReleasePdf,
  formatRecoveryReleaseDateDisplay,
  RecoveryReleaseHeaderBlock,
  RecoveryReleaseSheetData,
  renderRecoveryParagraphJsx,
} from './RecoveryReleasePrintModal';
import {
  ClientSatisfactionHeaderBlock,
  ClientSatisfactionSheetData,
  DEFAULT_SATISFACTION_CITY,
  DEFAULT_SATISFACTION_DECLARATION,
  DEFAULT_SATISFACTION_ENGLISH_DECLARATION,
  DEFAULT_SATISFACTION_INTRO,
  DEFAULT_SATISFACTION_SIGNATURE_LABEL,
  DEFAULT_SATISFACTION_SUBTITLE_LINE1,
  DEFAULT_SATISFACTION_SUBTITLE_LINE2,
  DEFAULT_SATISFACTION_TITLE_AMHARIC,
  DEFAULT_SATISFACTION_TITLE_ENGLISH,
  DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING,
  downloadClientSatisfactionPdf,
  formatSatisfactionDateDisplay,
} from './ClientSatisfactionFormModal';
import {
  DEFAULT_POST_REPAIR_CHECKLIST_LABELS,
  DEFAULT_POST_REPAIR_FROM_LABEL,
  DEFAULT_POST_REPAIR_INTRO,
  DEFAULT_POST_REPAIR_KIND_LABEL,
  DEFAULT_POST_REPAIR_REQUEST_TITLE,
  DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING,
  DEFAULT_POST_REPAIR_TERMS,
  DEFAULT_POST_REPAIR_TITLE_AMHARIC,
  DEFAULT_POST_REPAIR_TITLE_ENGLISH,
  DEFAULT_POST_REPAIR_TO_LABEL,
  downloadPostRepairAssessmentPdf,
  formatPostRepairDateDisplay,
  PostRepairAssessmentHeaderBlock,
  PostRepairAssessmentSheetData,
} from './PostRepairAssessmentModal';
import {
  DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL,
  DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC,
  DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL,
  DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE,
  DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE,
  DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE,
  DEFAULT_POLICY_VERIFICATION_TERMS_NOTE,
  DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC,
  DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH,
  downloadPolicyVerificationPdf,
  PolicyVerificationDocumentSheet,
  PolicyVerificationSheetData,
} from './PolicyVerificationPrintModal';

const DEFAULT_RELEASE_APPROVAL_LABEL =
  'የክሌምስ ማናጀር ማረጋገጫ (Claim Manager Approval)';

interface DynamicSettingsPanelProps {
  token: string;
  branding: SiteBrandingSettings;
  onBrandingUpdated: (next: SiteBrandingSettings) => void;
}

const MAX_LOGO_BYTES = 1_500_000;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_SIDEBAR_BG = '#ffffff';
const DEFAULT_SIDEBAR_TEXT = '#334155';
const DEFAULT_BUTTON_BG = '#065f46';
const DEFAULT_BUTTON_TEXT = '#ffffff';

const SIDEBAR_COLOR_PRESETS: Array<{
  label: string;
  bg: string;
  text: string;
}> = [
  { label: 'Classic White', bg: '#ffffff', text: '#334155' },
  { label: 'Soft Slate', bg: '#f1f5f9', text: '#1e293b' },
  { label: 'Dark Navy', bg: '#0f172a', text: '#f8fafc' },
  { label: 'Classic Emerald', bg: '#064e3b', text: '#ecfdf5' },
];

const BUTTON_COLOR_PRESETS: Array<{
  label: string;
  bg: string;
  text: string;
}> = [
  { label: 'Classic Emerald', bg: '#065f46', text: '#ffffff' },
  { label: 'Royal Navy', bg: '#1e3a8a', text: '#ffffff' },
  { label: 'Deep Slate', bg: '#0f172a', text: '#ffffff' },
  { label: 'Warm Amber', bg: '#b45309', text: '#ffffff' },
];

const DEFAULT_PRELIM_BORDER_COLOR = '#0f172a';
const PRELIM_BORDER_COLOR_PRESETS: Array<{ label: string; color: string }> = [
  { label: 'Classic Ink', color: '#0f172a' },
  { label: 'Emerald', color: '#065f46' },
  { label: 'Royal Navy', color: '#1e3a8a' },
  { label: 'Slate Gray', color: '#475569' },
];
const WORK_ORDER_BORDER_COLOR_PRESETS: Array<{ label: string; color: string }> = [
  { label: 'Emerald', color: '#065f46' },
  { label: 'Classic Ink', color: '#0f172a' },
  { label: 'Royal Navy', color: '#1e3a8a' },
  { label: 'Warm Amber', color: '#b45309' },
];

function getRelativeLuminance(hex: string): number {
  const clean = hex.slice(1);
  const channels = [0, 2, 4].map((offset) => {
    const val = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return val <= 0.03928 ? val / 12.92 : ((val + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function getContrastRatio(hexA: string, hexB: string): number | null {
  if (!HEX_COLOR_RE.test(hexA) || !HEX_COLOR_RE.test(hexB)) return null;
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

const DEFAULT_POLICE_TITLE_AMHARIC = 'የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ';
const DEFAULT_POLICE_SUBJECT_AMHARIC = 'የትራፊክ ፖሊስ ሪፖርት ስለመጠየቅ';
const DEFAULT_POLICE_BODY_1 =
  'በድርጅታችን የመድን ዋስትና ያለው የሠሌዳ ቁጥሩ {{plateNumber}} የሆነ ተሽከርካሪ {{accidentDate}} የግጭት አደጋ እንዳጋጠመው በደንበኛችን ተገልፆልናል፡፡';
const DEFAULT_POLICE_BODY_2 =
  'ስለዚህም የደረሰውን አደጋ ከመድን ውላችን ጋር አገናዝበን አስፈላጊውን ሁሉ በወቅቱ ለመፈጸም ይረዳን ዘንድ ከዚህ ደብዳቤ ጋር አባሪ በሆነው ቅጽ ለተጠቀሱት ጥያቄዎች ምላሽ እንዲሰጠን እየጠየቅን ለሚደረግልን የሥራ ትብብር ሁሉ በቅድሚያ እናመሰግናለን፡፡';
const DEFAULT_POLICE_CLOSING = 'ከሠላምታ ጋር';
const DEFAULT_POLICE_DEPARTMENT = 'ቦሌ ክ/ከተማ ፖሊስ መምሪያ';
const DEFAULT_POLICE_CITY = 'አዲስ አበባ';
const DEFAULT_POLICE_ATTACHMENT_NOTE =
  'አባሪ፡ 2 ገጽ ጉዳዩን በያዘ ትራፊክ የሚሞላ ቅጽ';
const DEFAULT_POLICE_FORM_TITLE_AMHARIC = 'የትራፊክ አደጋ ምርመራ ሪፖርት';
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

export function DynamicSettingsPanel({
  token,
  branding,
  onBrandingUpdated,
}: DynamicSettingsPanelProps) {
  const [organizationName, setOrganizationName] = useState(branding.organizationName);
  const [organizationNameAmharic, setOrganizationNameAmharic] = useState(
    branding.organizationNameAmharic || ''
  );
  const [organizationShortName, setOrganizationShortName] = useState(
    branding.organizationShortName
  );
  const [idPrefix, setIdPrefix] = useState(branding.idPrefix || 'EIC-');
  const [logoDataUrl, setLogoDataUrl] = useState(branding.logoDataUrl);
  const [logoAlt, setLogoAlt] = useState(branding.logoAlt);
  const [policeReportLogoDataUrl, setPoliceReportLogoDataUrl] = useState(
    branding.policeReportLogoDataUrl || ''
  );
  const [policeReportLogoLayout, setPoliceReportLogoLayout] = useState<
    'standard' | 'banner'
  >(branding.policeReportLogoLayout === 'banner' ? 'banner' : 'standard');
  const [policeReportHeaderAmharic, setPoliceReportHeaderAmharic] = useState(
    branding.policeReportHeaderAmharic || ''
  );
  const [policeReportDistrictAmharic, setPoliceReportDistrictAmharic] = useState(
    branding.policeReportDistrictAmharic || ''
  );
  const [policeReportTitleAmharic, setPoliceReportTitleAmharic] = useState(
    branding.policeReportTitleAmharic || DEFAULT_POLICE_TITLE_AMHARIC
  );
  const [policeReportSubjectAmharic, setPoliceReportSubjectAmharic] = useState(
    branding.policeReportSubjectAmharic || DEFAULT_POLICE_SUBJECT_AMHARIC
  );
  const [policeReportBodyParagraph1, setPoliceReportBodyParagraph1] = useState(
    branding.policeReportBodyParagraph1 || DEFAULT_POLICE_BODY_1
  );
  const [policeReportBodyParagraph2, setPoliceReportBodyParagraph2] = useState(
    branding.policeReportBodyParagraph2 || DEFAULT_POLICE_BODY_2
  );
  const [policeReportClosingText, setPoliceReportClosingText] = useState(
    branding.policeReportClosingText || DEFAULT_POLICE_CLOSING
  );
  const [policeReportDefaultDepartment, setPoliceReportDefaultDepartment] = useState(
    branding.policeReportDefaultDepartment || DEFAULT_POLICE_DEPARTMENT
  );
  const [policeReportDefaultCity, setPoliceReportDefaultCity] = useState(
    branding.policeReportDefaultCity || DEFAULT_POLICE_CITY
  );
  const [policeReportDepartmentsText, setPoliceReportDepartmentsText] = useState(
    (branding.policeReportDepartments?.length
      ? branding.policeReportDepartments
      : DEFAULT_POLICE_DEPARTMENTS
    ).join('\n')
  );
  const [policeReportAttachmentNote, setPoliceReportAttachmentNote] = useState(
    branding.policeReportAttachmentNote ?? DEFAULT_POLICE_ATTACHMENT_NOTE
  );
  const [policeReportFormTitleAmharic, setPoliceReportFormTitleAmharic] = useState(
    branding.policeReportFormTitleAmharic || DEFAULT_POLICE_FORM_TITLE_AMHARIC
  );
  const [includePoliceInvestigationForm, setIncludePoliceInvestigationForm] =
    useState(branding.includePoliceInvestigationForm !== false);
  const [policeReportAttachmentSource, setPoliceReportAttachmentSource] =
    useState<'builtin_form' | 'uploaded_file'>(
      branding.policeReportAttachmentSource === 'uploaded_file'
        ? 'uploaded_file'
        : 'builtin_form'
    );
  const [policeReportAttachmentFile, setPoliceReportAttachmentFile] = useState<
    PoliceReportAttachmentFile | undefined
  >(branding.policeReportAttachmentFile);
  const [policePreviewTab, setPolicePreviewTab] = useState<
    'page1' | 'page2' | 'page3' | 'reference'
  >('page1');
  const [policeReportRequestDateFormat, setPoliceReportRequestDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.policeReportRequestDateFormat, 'both')
    );
  const [policeReportAccidentDateFormat, setPoliceReportAccidentDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.policeReportAccidentDateFormat, 'both')
    );
  const [requirePoliceReportBeforeAssessment, setRequirePoliceReportBeforeAssessment] =
    useState(branding.requirePoliceReportBeforeAssessment !== false);
  const [workOrderLogoDataUrl, setWorkOrderLogoDataUrl] = useState(
    branding.workOrderLogoDataUrl || ''
  );
  const [workOrderLogoLayout, setWorkOrderLogoLayout] = useState<
    'standard' | 'centered' | 'banner'
  >(
    branding.workOrderLogoLayout === 'banner'
      ? 'banner'
      : branding.workOrderLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [workOrderHeaderAmharic, setWorkOrderHeaderAmharic] = useState(
    branding.workOrderHeaderAmharic || ''
  );
  const [workOrderHeaderTitle, setWorkOrderHeaderTitle] = useState(
    branding.workOrderHeaderTitle || ''
  );
  const [workOrderHeaderSubtitle, setWorkOrderHeaderSubtitle] = useState(
    branding.workOrderHeaderSubtitle || ''
  );
  const [workOrderHeaderBorderColor, setWorkOrderHeaderBorderColor] =
    useState(
      branding.workOrderHeaderBorderColor || DEFAULT_WORK_ORDER_BORDER_COLOR
    );
  const [workOrderHeaderBorderStyle, setWorkOrderHeaderBorderStyle] = useState<
    'solid' | 'double' | 'none'
  >(
    branding.workOrderHeaderBorderStyle === 'solid' ||
      branding.workOrderHeaderBorderStyle === 'none'
      ? branding.workOrderHeaderBorderStyle
      : 'double'
  );
  const [workOrderTitleAmharic, setWorkOrderTitleAmharic] = useState(
    branding.workOrderTitleAmharic || DEFAULT_WORK_ORDER_TITLE_AMHARIC
  );
  const [workOrderTitleEnglish, setWorkOrderTitleEnglish] = useState(
    branding.workOrderTitleEnglish || DEFAULT_WORK_ORDER_TITLE_ENGLISH
  );
  const [workOrderDealerTitleAmharic, setWorkOrderDealerTitleAmharic] =
    useState(
      branding.workOrderDealerTitleAmharic ||
        DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC
    );
  const [workOrderDealerTitleEnglish, setWorkOrderDealerTitleEnglish] =
    useState(
      branding.workOrderDealerTitleEnglish ||
        DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH
    );
  const [workOrderSubjectAmharic, setWorkOrderSubjectAmharic] = useState(
    branding.workOrderSubjectAmharic || DEFAULT_WORK_ORDER_SUBJECT_AMHARIC
  );
  const [workOrderSubjectEnglish, setWorkOrderSubjectEnglish] = useState(
    branding.workOrderSubjectEnglish || DEFAULT_WORK_ORDER_SUBJECT_ENGLISH
  );
  const [workOrderBodyAmharic, setWorkOrderBodyAmharic] = useState(
    branding.workOrderBodyAmharic || DEFAULT_WORK_ORDER_BODY_AMHARIC
  );
  const [workOrderBodyEnglish, setWorkOrderBodyEnglish] = useState(
    branding.workOrderBodyEnglish || DEFAULT_WORK_ORDER_BODY_ENGLISH
  );
  const [workOrderTermsNote, setWorkOrderTermsNote] = useState(
    branding.workOrderTermsNote !== undefined
      ? branding.workOrderTermsNote
      : DEFAULT_WORK_ORDER_TERMS_NOTE
  );
  const [workOrderShowSeal, setWorkOrderShowSeal] = useState(
    branding.workOrderShowSeal !== false
  );
  const [workOrderShowPartsTable, setWorkOrderShowPartsTable] = useState(
    branding.workOrderShowPartsTable !== false
  );
  const [policeReportHeaderTitle, setPoliceReportHeaderTitle] = useState(
    branding.policeReportHeaderTitle || ''
  );
  const [policeReportHeaderSubtitle, setPoliceReportHeaderSubtitle] = useState(
    branding.policeReportHeaderSubtitle || ''
  );
  const [preliminarySurveyLogoDataUrl, setPreliminarySurveyLogoDataUrl] = useState(
    branding.preliminarySurveyLogoDataUrl || ''
  );
  const [preliminarySurveyLogoLayout, setPreliminarySurveyLogoLayout] = useState<
    'standard' | 'centered' | 'banner'
  >(
    branding.preliminarySurveyLogoLayout === 'banner'
      ? 'banner'
      : branding.preliminarySurveyLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [preliminarySurveyHeaderAmharic, setPreliminarySurveyHeaderAmharic] =
    useState(branding.preliminarySurveyHeaderAmharic || '');
  const [preliminarySurveyHeaderTitle, setPreliminarySurveyHeaderTitle] = useState(
    branding.preliminarySurveyHeaderTitle || ''
  );
  const [preliminarySurveyHeaderSubtitle, setPreliminarySurveyHeaderSubtitle] =
    useState(branding.preliminarySurveyHeaderSubtitle || '');
  const [
    preliminarySurveyReportTitleAmharic,
    setPreliminarySurveyReportTitleAmharic,
  ] = useState(
    branding.preliminarySurveyReportTitleAmharic !== undefined
      ? branding.preliminarySurveyReportTitleAmharic
      : DEFAULT_PRELIM_SURVEY_TITLE_AMHARIC
  );
  const [
    preliminarySurveyReportTitleEnglish,
    setPreliminarySurveyReportTitleEnglish,
  ] = useState(
    branding.preliminarySurveyReportTitleEnglish !== undefined
      ? branding.preliminarySurveyReportTitleEnglish
      : DEFAULT_PRELIM_SURVEY_TITLE_ENGLISH
  );
  const [preliminarySurveyShowDistrict, setPreliminarySurveyShowDistrict] =
    useState(branding.preliminarySurveyShowDistrict !== false);
  const [preliminarySurveyShowSeal, setPreliminarySurveyShowSeal] = useState(
    branding.preliminarySurveyShowSeal !== false
  );
  const [
    preliminarySurveyHeaderBorderColor,
    setPreliminarySurveyHeaderBorderColor,
  ] = useState(
    branding.preliminarySurveyHeaderBorderColor || DEFAULT_PRELIM_BORDER_COLOR
  );
  const [
    preliminarySurveyHeaderBorderStyle,
    setPreliminarySurveyHeaderBorderStyle,
  ] = useState<'solid' | 'double' | 'none'>(
    branding.preliminarySurveyHeaderBorderStyle === 'solid' ||
      branding.preliminarySurveyHeaderBorderStyle === 'none'
      ? branding.preliminarySurveyHeaderBorderStyle
      : 'double'
  );
  const [releaseRequestLogoDataUrl, setReleaseRequestLogoDataUrl] = useState(
    branding.releaseRequestLogoDataUrl || ''
  );
  const [releaseRequestRightLogoDataUrl, setReleaseRequestRightLogoDataUrl] =
    useState(branding.releaseRequestRightLogoDataUrl || '');
  const [releaseRequestLogoLayout, setReleaseRequestLogoLayout] = useState<
    'standard' | 'centered' | 'banner'
  >(
    branding.releaseRequestLogoLayout === 'banner'
      ? 'banner'
      : branding.releaseRequestLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [releaseRequestHeaderAmharic, setReleaseRequestHeaderAmharic] =
    useState(branding.releaseRequestHeaderAmharic || '');
  const [releaseRequestDistrictAmharic, setReleaseRequestDistrictAmharic] =
    useState(branding.releaseRequestDistrictAmharic || '');
  const [releaseRequestTitleLine1Amharic, setReleaseRequestTitleLine1Amharic] =
    useState(
      branding.releaseRequestTitleLine1Amharic || DEFAULT_RELEASE_TITLE_LINE_1
    );
  const [releaseRequestTitleLine2Amharic, setReleaseRequestTitleLine2Amharic] =
    useState(
      branding.releaseRequestTitleLine2Amharic || DEFAULT_RELEASE_TITLE_LINE_2
    );
  const [releaseRequestBodyParagraph1, setReleaseRequestBodyParagraph1] =
    useState(branding.releaseRequestBodyParagraph1 || DEFAULT_RELEASE_BODY_1);
  const [releaseRequestBodyParagraph2, setReleaseRequestBodyParagraph2] =
    useState(branding.releaseRequestBodyParagraph2 || DEFAULT_RELEASE_BODY_2);
  const [releaseRequestClosingText, setReleaseRequestClosingText] = useState(
    branding.releaseRequestClosingText || DEFAULT_RELEASE_CLOSING
  );
  const [releaseRequestDefaultCity, setReleaseRequestDefaultCity] = useState(
    branding.releaseRequestDefaultCity || DEFAULT_RELEASE_CITY
  );
  const [releaseRequestDateFormat, setReleaseRequestDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.releaseRequestDateFormat, 'ec')
    );
  const [releaseRequestShowLogos, setReleaseRequestShowLogos] = useState(
    branding.releaseRequestShowLogos !== false
  );
  const [releaseRequestShowSignatureLine, setReleaseRequestShowSignatureLine] =
    useState(Boolean(branding.releaseRequestShowSignatureLine));
  const [releaseRequestApprovalLabel, setReleaseRequestApprovalLabel] =
    useState(
      branding.releaseRequestApprovalLabel || DEFAULT_RELEASE_APPROVAL_LABEL
    );
  const [recoveryReleaseLogoDataUrl, setRecoveryReleaseLogoDataUrl] = useState(
    branding.recoveryReleaseLogoDataUrl || ''
  );
  const [recoveryReleaseRightLogoDataUrl, setRecoveryReleaseRightLogoDataUrl] =
    useState(branding.recoveryReleaseRightLogoDataUrl || '');
  const [recoveryReleaseLogoLayout, setRecoveryReleaseLogoLayout] = useState<
    'standard' | 'centered' | 'banner'
  >(
    branding.recoveryReleaseLogoLayout === 'banner'
      ? 'banner'
      : branding.recoveryReleaseLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [recoveryReleaseHeaderAmharic, setRecoveryReleaseHeaderAmharic] =
    useState(branding.recoveryReleaseHeaderAmharic || 'የኢትዮጵያ መድን ድርጅት');
  const [recoveryReleaseDistrictAmharic, setRecoveryReleaseDistrictAmharic] =
    useState(branding.recoveryReleaseDistrictAmharic || '');
  const [recoveryReleaseTitleAmharic, setRecoveryReleaseTitleAmharic] =
    useState(
      branding.recoveryReleaseTitleAmharic ||
        DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC
    );
  const [recoveryReleaseTitleEnglish, setRecoveryReleaseTitleEnglish] =
    useState(
      branding.recoveryReleaseTitleEnglish ||
        DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH
    );
  const [recoveryReleaseBodyParagraph1, setRecoveryReleaseBodyParagraph1] =
    useState(
      branding.recoveryReleaseBodyParagraph1 || DEFAULT_RECOVERY_RELEASE_BODY_1
    );
  const [recoveryReleaseBodyParagraph2, setRecoveryReleaseBodyParagraph2] =
    useState(
      branding.recoveryReleaseBodyParagraph2 || DEFAULT_RECOVERY_RELEASE_BODY_2
    );
  const [recoveryReleaseClosingText, setRecoveryReleaseClosingText] = useState(
    branding.recoveryReleaseClosingText || DEFAULT_RECOVERY_RELEASE_CLOSING
  );
  const [recoveryReleaseDefaultCity, setRecoveryReleaseDefaultCity] = useState(
    branding.recoveryReleaseDefaultCity || DEFAULT_RECOVERY_RELEASE_CITY
  );
  const [recoveryReleaseDefaultLocation, setRecoveryReleaseDefaultLocation] =
    useState(
      branding.recoveryReleaseDefaultLocation ||
        DEFAULT_RECOVERY_RELEASE_LOCATION
    );
  const [recoveryReleaseDateFormat, setRecoveryReleaseDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.recoveryReleaseDateFormat, 'ec')
    );
  const [recoveryReleaseShowLogos, setRecoveryReleaseShowLogos] = useState(
    branding.recoveryReleaseShowLogos !== false
  );
  const [recoveryReleaseShowSignatureLine, setRecoveryReleaseShowSignatureLine] =
    useState(branding.recoveryReleaseShowSignatureLine !== false);

  const [satisfactionFormLogoDataUrl, setSatisfactionFormLogoDataUrl] = useState(
    branding.satisfactionFormLogoDataUrl || ''
  );
  const [satisfactionFormRightLogoDataUrl, setSatisfactionFormRightLogoDataUrl] =
    useState(branding.satisfactionFormRightLogoDataUrl || '');
  const [satisfactionFormLogoLayout, setSatisfactionFormLogoLayout] = useState<
    'standard' | 'centered' | 'banner'
  >(
    branding.satisfactionFormLogoLayout === 'banner'
      ? 'banner'
      : branding.satisfactionFormLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [satisfactionFormHeaderAmharic, setSatisfactionFormHeaderAmharic] =
    useState(branding.satisfactionFormHeaderAmharic || 'የኢትዮጵያ መድን ድርጅት');
  const [satisfactionFormDistrictAmharic, setSatisfactionFormDistrictAmharic] =
    useState(branding.satisfactionFormDistrictAmharic || '');
  const [satisfactionFormTitleAmharic, setSatisfactionFormTitleAmharic] =
    useState(
      branding.satisfactionFormTitleAmharic || DEFAULT_SATISFACTION_TITLE_AMHARIC
    );
  const [satisfactionFormTitleEnglish, setSatisfactionFormTitleEnglish] =
    useState(
      branding.satisfactionFormTitleEnglish || DEFAULT_SATISFACTION_TITLE_ENGLISH
    );
  const [
    satisfactionFormSubtitleLine1Amharic,
    setSatisfactionFormSubtitleLine1Amharic,
  ] = useState(
    branding.satisfactionFormSubtitleLine1Amharic ||
      DEFAULT_SATISFACTION_SUBTITLE_LINE1
  );
  const [
    satisfactionFormSubtitleLine2Amharic,
    setSatisfactionFormSubtitleLine2Amharic,
  ] = useState(
    branding.satisfactionFormSubtitleLine2Amharic ||
      DEFAULT_SATISFACTION_SUBTITLE_LINE2
  );
  const [
    satisfactionFormUnchangedPartsHeading,
    setSatisfactionFormUnchangedPartsHeading,
  ] = useState(
    branding.satisfactionFormUnchangedPartsHeading ||
      DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING
  );
  const [
    satisfactionFormEnglishDeclarationText,
    setSatisfactionFormEnglishDeclarationText,
  ] = useState(
    branding.satisfactionFormEnglishDeclarationText ||
      DEFAULT_SATISFACTION_ENGLISH_DECLARATION
  );
  const [
    satisfactionFormShowEnglishSection,
    setSatisfactionFormShowEnglishSection,
  ] = useState(branding.satisfactionFormShowEnglishSection !== false);
  const [satisfactionFormIntroText, setSatisfactionFormIntroText] = useState(
    branding.satisfactionFormIntroText || DEFAULT_SATISFACTION_INTRO
  );
  const [satisfactionFormDeclarationText, setSatisfactionFormDeclarationText] =
    useState(
      branding.satisfactionFormDeclarationText || DEFAULT_SATISFACTION_DECLARATION
    );
  const [satisfactionFormSignatureLabel, setSatisfactionFormSignatureLabel] =
    useState(
      branding.satisfactionFormSignatureLabel ||
        DEFAULT_SATISFACTION_SIGNATURE_LABEL
    );
  const [satisfactionFormDefaultCity, setSatisfactionFormDefaultCity] =
    useState(branding.satisfactionFormDefaultCity || DEFAULT_SATISFACTION_CITY);
  const [satisfactionFormDateFormat, setSatisfactionFormDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.satisfactionFormDateFormat, 'ec')
    );
  const [satisfactionFormShowLogos, setSatisfactionFormShowLogos] = useState(
    branding.satisfactionFormShowLogos !== false
  );
  const [
    satisfactionFormShowSignatureLine,
    setSatisfactionFormShowSignatureLine,
  ] = useState(branding.satisfactionFormShowSignatureLine !== false);

  const [
    postRepairAssessmentLogoDataUrl,
    setPostRepairAssessmentLogoDataUrl,
  ] = useState(branding.postRepairAssessmentLogoDataUrl || '');
  const [
    postRepairAssessmentRightLogoDataUrl,
    setPostRepairAssessmentRightLogoDataUrl,
  ] = useState(branding.postRepairAssessmentRightLogoDataUrl || '');
  const [
    postRepairAssessmentLogoLayout,
    setPostRepairAssessmentLogoLayout,
  ] = useState<'standard' | 'centered' | 'banner'>(
    branding.postRepairAssessmentLogoLayout === 'banner'
      ? 'banner'
      : branding.postRepairAssessmentLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [
    postRepairAssessmentHeaderAmharic,
    setPostRepairAssessmentHeaderAmharic,
  ] = useState(
    branding.postRepairAssessmentHeaderAmharic || 'የኢትዮጵያ መድን ድርጅት'
  );
  const [
    postRepairAssessmentDistrictAmharic,
    setPostRepairAssessmentDistrictAmharic,
  ] = useState(branding.postRepairAssessmentDistrictAmharic || '');
  const [
    postRepairAssessmentTitleAmharic,
    setPostRepairAssessmentTitleAmharic,
  ] = useState(
    branding.postRepairAssessmentTitleAmharic ||
      DEFAULT_POST_REPAIR_TITLE_AMHARIC
  );
  const [
    postRepairAssessmentTitleEnglish,
    setPostRepairAssessmentTitleEnglish,
  ] = useState(
    branding.postRepairAssessmentTitleEnglish ||
      DEFAULT_POST_REPAIR_TITLE_ENGLISH
  );
  const [
    postRepairAssessmentRequestTitle,
    setPostRepairAssessmentRequestTitle,
  ] = useState(
    branding.postRepairAssessmentRequestTitle ||
      DEFAULT_POST_REPAIR_REQUEST_TITLE
  );
  const [postRepairAssessmentToLabel, setPostRepairAssessmentToLabel] =
    useState(
      branding.postRepairAssessmentToLabel || DEFAULT_POST_REPAIR_TO_LABEL
    );
  const [postRepairAssessmentFromLabel, setPostRepairAssessmentFromLabel] =
    useState(
      branding.postRepairAssessmentFromLabel || DEFAULT_POST_REPAIR_FROM_LABEL
    );
  const [postRepairAssessmentKindLabel, setPostRepairAssessmentKindLabel] =
    useState(
      branding.postRepairAssessmentKindLabel || DEFAULT_POST_REPAIR_KIND_LABEL
    );
  const [
    postRepairAssessmentSurveyReportHeading,
    setPostRepairAssessmentSurveyReportHeading,
  ] = useState(
    branding.postRepairAssessmentSurveyReportHeading ||
      DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING
  );
  const [postRepairAssessmentIntroNote, setPostRepairAssessmentIntroNote] =
    useState(
      branding.postRepairAssessmentIntroNote ?? DEFAULT_POST_REPAIR_INTRO
    );
  const [
    postRepairAssessmentChecklistItemsText,
    setPostRepairAssessmentChecklistItemsText,
  ] = useState(
    (branding.postRepairAssessmentChecklistItems !== undefined
      ? branding.postRepairAssessmentChecklistItems
      : DEFAULT_POST_REPAIR_CHECKLIST_LABELS
    ).join('\n')
  );
  const [postRepairAssessmentTermsNote, setPostRepairAssessmentTermsNote] =
    useState(
      branding.postRepairAssessmentTermsNote ?? DEFAULT_POST_REPAIR_TERMS
    );
  const [postRepairAssessmentDateFormat, setPostRepairAssessmentDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.postRepairAssessmentDateFormat, 'ec')
    );
  const [postRepairAssessmentShowLogos, setPostRepairAssessmentShowLogos] =
    useState(branding.postRepairAssessmentShowLogos !== false);
  const [
    postRepairAssessmentShowSignatureLine,
    setPostRepairAssessmentShowSignatureLine,
  ] = useState(branding.postRepairAssessmentShowSignatureLine !== false);
  const [policyVerificationLogoDataUrl, setPolicyVerificationLogoDataUrl] =
    useState(branding.policyVerificationLogoDataUrl || '');
  const [
    policyVerificationRightLogoDataUrl,
    setPolicyVerificationRightLogoDataUrl,
  ] = useState(branding.policyVerificationRightLogoDataUrl || '');
  const [policyVerificationLogoLayout, setPolicyVerificationLogoLayout] =
    useState<'standard' | 'centered' | 'banner'>(
      branding.policyVerificationLogoLayout === 'banner'
        ? 'banner'
        : branding.policyVerificationLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
  const [
    policyVerificationHeaderAmharic,
    setPolicyVerificationHeaderAmharic,
  ] = useState(
    branding.policyVerificationHeaderAmharic ||
      DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC
  );
  const [
    policyVerificationDistrictAmharic,
    setPolicyVerificationDistrictAmharic,
  ] = useState(branding.policyVerificationDistrictAmharic || '');
  const [policyVerificationTitleAmharic, setPolicyVerificationTitleAmharic] =
    useState(
      branding.policyVerificationTitleAmharic ||
        DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC
    );
  const [policyVerificationTitleEnglish, setPolicyVerificationTitleEnglish] =
    useState(
      branding.policyVerificationTitleEnglish ||
        DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH
    );
  const [policyVerificationSectionATitle, setPolicyVerificationSectionATitle] =
    useState(
      branding.policyVerificationSectionATitle ||
        DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE
    );
  const [policyVerificationSectionBTitle, setPolicyVerificationSectionBTitle] =
    useState(
      branding.policyVerificationSectionBTitle ||
        DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE
    );
  const [policyVerificationSectionCTitle, setPolicyVerificationSectionCTitle] =
    useState(
      branding.policyVerificationSectionCTitle ||
        DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE
    );
  const [
    policyVerificationPreparedByLabel,
    setPolicyVerificationPreparedByLabel,
  ] = useState(
    branding.policyVerificationPreparedByLabel ||
      DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL
  );
  const [
    policyVerificationApprovedByLabel,
    setPolicyVerificationApprovedByLabel,
  ] = useState(
    branding.policyVerificationApprovedByLabel ||
      DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL
  );
  const [policyVerificationTermsNote, setPolicyVerificationTermsNote] =
    useState(
      branding.policyVerificationTermsNote ??
        DEFAULT_POLICY_VERIFICATION_TERMS_NOTE
    );
  const [policyVerificationDateFormat, setPolicyVerificationDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.policyVerificationDateFormat, 'both')
    );
  const [policyVerificationShowLogos, setPolicyVerificationShowLogos] =
    useState(branding.policyVerificationShowLogos !== false);
  const [
    policyVerificationShowThirdPartyLimits,
    setPolicyVerificationShowThirdPartyLimits,
  ] = useState(branding.policyVerificationShowThirdPartyLimits !== false);
  const [
    policyVerificationShowSignatureLine,
    setPolicyVerificationShowSignatureLine,
  ] = useState(branding.policyVerificationShowSignatureLine !== false);
  const [towingRequestLogoDataUrl, setTowingRequestLogoDataUrl] = useState(
    branding.towingRequestLogoDataUrl || ''
  );
  const [towingRequestRightLogoDataUrl, setTowingRequestRightLogoDataUrl] =
    useState(branding.towingRequestRightLogoDataUrl || '');
  const [towingRequestLogoLayout, setTowingRequestLogoLayout] = useState<
    'standard' | 'centered' | 'banner'
  >(
    branding.towingRequestLogoLayout === 'banner'
      ? 'banner'
      : branding.towingRequestLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [towingRequestHeaderAmharic, setTowingRequestHeaderAmharic] = useState(
    branding.towingRequestHeaderAmharic || DEFAULT_TOWING_ORG_AMHARIC
  );
  const [towingRequestDistrictAmharic, setTowingRequestDistrictAmharic] =
    useState(branding.towingRequestDistrictAmharic || '');
  const [towingRequestTitleLine1Amharic, setTowingRequestTitleLine1Amharic] =
    useState(() => resolveTowingTitles(branding).titleLine1);
  const [towingRequestTitleLine2Amharic, setTowingRequestTitleLine2Amharic] =
    useState(() => resolveTowingTitles(branding).titleLine2);
  const [towingRequestFaxLabel, setTowingRequestFaxLabel] = useState(
    branding.towingRequestFaxLabel || DEFAULT_TOWING_FAX_LABEL
  );
  const [towingRequestFaxNumber, setTowingRequestFaxNumber] = useState(
    branding.towingRequestFaxNumber ?? DEFAULT_TOWING_FAX_NUMBER
  );
  const [
    towingRequestRequesterSectionTitle,
    setTowingRequestRequesterSectionTitle,
  ] = useState(
    branding.towingRequestRequesterSectionTitle ||
      DEFAULT_TOWING_REQUESTER_SECTION_TITLE
  );
  const [
    towingRequestRecoverySectionTitle,
    setTowingRequestRecoverySectionTitle,
  ] = useState(
    branding.towingRequestRecoverySectionTitle ||
      DEFAULT_TOWING_RECOVERY_SECTION_TITLE
  );
  const [
    towingRequestRequesterRoleCaption,
    setTowingRequestRequesterRoleCaption,
  ] = useState(
    branding.towingRequestRequesterRoleCaption ||
      DEFAULT_TOWING_REQUESTER_ROLE_CAPTION
  );
  const [
    towingRequestRecoverySupervisorLabel,
    setTowingRequestRecoverySupervisorLabel,
  ] = useState(
    branding.towingRequestRecoverySupervisorLabel ||
      DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL
  );
  const [towingRequestShowRecoverySection, setTowingRequestShowRecoverySection] =
    useState(branding.towingRequestShowRecoverySection !== false);
  const [towingRequestDateFormat, setTowingRequestDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.towingRequestDateFormat, 'ec')
    );
  const [towingRequestShowLogos, setTowingRequestShowLogos] = useState(
    branding.towingRequestShowLogos !== false
  );
  const [towingPreviewMode, setTowingPreviewMode] = useState<'blank' | 'sample'>(
    'blank'
  );
  const [handoverFormLogoDataUrl, setHandoverFormLogoDataUrl] = useState(
    branding.handoverFormLogoDataUrl || ''
  );
  const [handoverFormRightLogoDataUrl, setHandoverFormRightLogoDataUrl] =
    useState(branding.handoverFormRightLogoDataUrl || '');
  const [handoverFormLogoLayout, setHandoverFormLogoLayout] = useState<
    'standard' | 'centered' | 'banner'
  >(
    branding.handoverFormLogoLayout === 'banner'
      ? 'banner'
      : branding.handoverFormLogoLayout === 'centered'
      ? 'centered'
      : 'standard'
  );
  const [handoverFormHeaderAmharic, setHandoverFormHeaderAmharic] = useState(
    branding.handoverFormHeaderAmharic || DEFAULT_HANDOVER_ORG_AMHARIC
  );
  const [handoverFormDistrictAmharic, setHandoverFormDistrictAmharic] =
    useState(branding.handoverFormDistrictAmharic || '');
  const [handoverFormTitleAmharic, setHandoverFormTitleAmharic] = useState(
    branding.handoverFormTitleAmharic || DEFAULT_HANDOVER_TITLE_AMHARIC
  );
  const [handoverFormTitleEnglish, setHandoverFormTitleEnglish] = useState(
    branding.handoverFormTitleEnglish || DEFAULT_HANDOVER_TITLE_ENGLISH
  );
  const [handoverFormSection1Title, setHandoverFormSection1Title] = useState(
    branding.handoverFormSection1Title || DEFAULT_HANDOVER_SECTION_1_TITLE
  );
  const [handoverFormSection2Title, setHandoverFormSection2Title] = useState(
    branding.handoverFormSection2Title || DEFAULT_HANDOVER_SECTION_2_TITLE
  );
  const [handoverFormDefaultYardLocation, setHandoverFormDefaultYardLocation] =
    useState(
      branding.handoverFormDefaultYardLocation ||
        DEFAULT_HANDOVER_YARD_LOCATION
    );
  const [handoverFormReceivedByLabel, setHandoverFormReceivedByLabel] =
    useState(
      branding.handoverFormReceivedByLabel ||
        DEFAULT_HANDOVER_RECEIVED_BY_LABEL
    );
  const [handoverFormDeliveredByLabel, setHandoverFormDeliveredByLabel] =
    useState(
      branding.handoverFormDeliveredByLabel ||
        DEFAULT_HANDOVER_DELIVERED_BY_LABEL
    );
  const [handoverFormTermsNote, setHandoverFormTermsNote] = useState(
    branding.handoverFormTermsNote ?? DEFAULT_HANDOVER_TERMS_NOTE
  );
  const [handoverFormDateFormat, setHandoverFormDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.handoverFormDateFormat, 'ec')
    );
  const [handoverFormShowLogos, setHandoverFormShowLogos] = useState(
    branding.handoverFormShowLogos !== false
  );
  const [handoverFormShowChecklist, setHandoverFormShowChecklist] = useState(
    branding.handoverFormShowChecklist !== false
  );
  const [handoverPreviewMode, setHandoverPreviewMode] = useState<
    'blank' | 'sample'
  >('sample');
  const [
    investigationReportLogoDataUrl,
    setInvestigationReportLogoDataUrl,
  ] = useState(branding.investigationReportLogoDataUrl || '');
  const [
    investigationReportRightLogoDataUrl,
    setInvestigationReportRightLogoDataUrl,
  ] = useState(branding.investigationReportRightLogoDataUrl || '');
  const [investigationReportLogoLayout, setInvestigationReportLogoLayout] =
    useState<'standard' | 'centered' | 'banner'>(
      branding.investigationReportLogoLayout === 'banner'
        ? 'banner'
        : branding.investigationReportLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
  const [
    investigationReportHeaderAmharic,
    setInvestigationReportHeaderAmharic,
  ] = useState(
    branding.investigationReportHeaderAmharic ||
      DEFAULT_INVESTIGATION_ORG_AMHARIC
  );
  const [
    investigationReportDistrictAmharic,
    setInvestigationReportDistrictAmharic,
  ] = useState(branding.investigationReportDistrictAmharic || '');
  const [investigationReportTitleAmharic, setInvestigationReportTitleAmharic] =
    useState(
      branding.investigationReportTitleAmharic ||
        DEFAULT_INVESTIGATION_TITLE_AMHARIC
    );
  const [investigationReportTitleEnglish, setInvestigationReportTitleEnglish] =
    useState(
      branding.investigationReportTitleEnglish ||
        DEFAULT_INVESTIGATION_TITLE_ENGLISH
    );
  const [
    investigationReportFrontSectionTitle,
    setInvestigationReportFrontSectionTitle,
  ] = useState(
    branding.investigationReportFrontSectionTitle ||
      DEFAULT_INVESTIGATION_FRONT_SECTION_TITLE
  );
  const [
    investigationReportBackSectionTitle,
    setInvestigationReportBackSectionTitle,
  ] = useState(
    branding.investigationReportBackSectionTitle ||
      DEFAULT_INVESTIGATION_BACK_SECTION_TITLE
  );
  const [
    investigationReportBackIntroNote,
    setInvestigationReportBackIntroNote,
  ] = useState(
    branding.investigationReportBackIntroNote ??
      DEFAULT_INVESTIGATION_BACK_INTRO_NOTE
  );
  const [
    investigationReportBackCustomItemsText,
    setInvestigationReportBackCustomItemsText,
  ] = useState(
    (branding.investigationReportBackCustomItems !== undefined
      ? branding.investigationReportBackCustomItems
      : DEFAULT_INVESTIGATION_BACK_CUSTOM_ITEMS
    ).join('\n')
  );
  const [
    investigationReportRecommendationLabel,
    setInvestigationReportRecommendationLabel,
  ] = useState(
    branding.investigationReportRecommendationLabel ||
      DEFAULT_INVESTIGATION_RECOMMENDATION_LABEL
  );
  const [
    investigationReportInvestigatorLabel,
    setInvestigationReportInvestigatorLabel,
  ] = useState(
    branding.investigationReportInvestigatorLabel ||
      DEFAULT_INVESTIGATION_INVESTIGATOR_LABEL
  );
  const [
    investigationReportReviewerLabel,
    setInvestigationReportReviewerLabel,
  ] = useState(
    branding.investigationReportReviewerLabel ||
      DEFAULT_INVESTIGATION_REVIEWER_LABEL
  );
  const [investigationReportTermsNote, setInvestigationReportTermsNote] =
    useState(
      branding.investigationReportTermsNote ?? DEFAULT_INVESTIGATION_TERMS_NOTE
    );
  const [investigationReportDateFormat, setInvestigationReportDateFormat] =
    useState<CalendarDateFormat>(
      normalizeCalendarDateFormat(branding.investigationReportDateFormat, 'ec')
    );
  const [investigationReportShowLogos, setInvestigationReportShowLogos] =
    useState(branding.investigationReportShowLogos !== false);
  const [
    investigationReportIncludeBackPage,
    setInvestigationReportIncludeBackPage,
  ] = useState(branding.investigationReportIncludeBackPage !== false);
  const [
    investigationReportShowPhotoGallery,
    setInvestigationReportShowPhotoGallery,
  ] = useState(branding.investigationReportShowPhotoGallery !== false);
  const [investigationPreviewMode, setInvestigationPreviewMode] = useState<
    'blank' | 'sample'
  >('sample');
  const [investigationPreviewPage, setInvestigationPreviewPage] =
    useState<InvestigationPreviewPage>('both');
  const [footerHeadline, setFooterHeadline] = useState(branding.footerHeadline);
  const [footerContactLine, setFooterContactLine] = useState(
    branding.footerContactLine
  );
  const [footerCopyright, setFooterCopyright] = useState(branding.footerCopyright);
  const [sidebarBgColor, setSidebarBgColor] = useState(
    branding.sidebarBgColor || DEFAULT_SIDEBAR_BG
  );
  const [sidebarTextColor, setSidebarTextColor] = useState(
    branding.sidebarTextColor || DEFAULT_SIDEBAR_TEXT
  );
  const [buttonBgColor, setButtonBgColor] = useState(
    branding.buttonBgColor || DEFAULT_BUTTON_BG
  );
  const [buttonTextColor, setButtonTextColor] = useState(
    branding.buttonTextColor || DEFAULT_BUTTON_TEXT
  );

  const [logoPreviewFailed, setLogoPreviewFailed] = useState(false);
  const [policeLogoPreviewFailed, setPoliceLogoPreviewFailed] = useState(false);
  const [prelimLogoPreviewFailed, setPrelimLogoPreviewFailed] = useState(false);
  const [workOrderLogoPreviewFailed, setWorkOrderLogoPreviewFailed] =
    useState(false);
  const [releaseLogoPreviewFailed, setReleaseLogoPreviewFailed] =
    useState(false);
  const [releaseRightLogoPreviewFailed, setReleaseRightLogoPreviewFailed] =
    useState(false);
  const [towingLogoPreviewFailed, setTowingLogoPreviewFailed] = useState(false);
  const [towingRightLogoPreviewFailed, setTowingRightLogoPreviewFailed] =
    useState(false);
  const [handoverLogoPreviewFailed, setHandoverLogoPreviewFailed] =
    useState(false);
  const [handoverRightLogoPreviewFailed, setHandoverRightLogoPreviewFailed] =
    useState(false);
  const [investigationLogoPreviewFailed, setInvestigationLogoPreviewFailed] =
    useState(false);
  const [
    investigationRightLogoPreviewFailed,
    setInvestigationRightLogoPreviewFailed,
  ] = useState(false);
  const [
    recoveryReleaseLogoPreviewFailed,
    setRecoveryReleaseLogoPreviewFailed,
  ] = useState(false);
  const [
    recoveryReleaseRightLogoPreviewFailed,
    setRecoveryReleaseRightLogoPreviewFailed,
  ] = useState(false);
  const [satisfactionLogoPreviewFailed, setSatisfactionLogoPreviewFailed] =
    useState(false);
  const [
    satisfactionRightLogoPreviewFailed,
    setSatisfactionRightLogoPreviewFailed,
  ] = useState(false);
  const [postRepairLogoPreviewFailed, setPostRepairLogoPreviewFailed] =
    useState(false);
  const [
    postRepairRightLogoPreviewFailed,
    setPostRepairRightLogoPreviewFailed,
  ] = useState(false);
  const [
    policyVerificationLogoPreviewFailed,
    setPolicyVerificationLogoPreviewFailed,
  ] = useState(false);
  const [
    policyVerificationRightLogoPreviewFailed,
    setPolicyVerificationRightLogoPreviewFailed,
  ] = useState(false);
  const [workOrderPreviewDealerMode, setWorkOrderPreviewDealerMode] =
    useState(false);
  const [releasePreviewTab, setReleasePreviewTab] = useState<
    'letter' | 'reference'
  >('letter');
  const [downloadingSamplePrelimPdf, setDownloadingSamplePrelimPdf] =
    useState(false);
  const [downloadingSampleWorkOrderPdf, setDownloadingSampleWorkOrderPdf] =
    useState(false);
  const [downloadingSampleReleasePdf, setDownloadingSampleReleasePdf] =
    useState(false);
  const [downloadingSampleTowingPdf, setDownloadingSampleTowingPdf] =
    useState(false);
  const [downloadingSampleHandoverPdf, setDownloadingSampleHandoverPdf] =
    useState(false);
  const [
    downloadingSampleInvestigationPdf,
    setDownloadingSampleInvestigationPdf,
  ] = useState(false);
  const [
    downloadingSampleRecoveryReleasePdf,
    setDownloadingSampleRecoveryReleasePdf,
  ] = useState(false);
  const [
    downloadingSampleSatisfactionPdf,
    setDownloadingSampleSatisfactionPdf,
  ] = useState(false);
  const [
    downloadingSamplePostRepairPdf,
    setDownloadingSamplePostRepairPdf,
  ] = useState(false);
  const [
    downloadingSamplePolicyVerificationPdf,
    setDownloadingSamplePolicyVerificationPdf,
  ] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const policeFileInputRef = useRef<HTMLInputElement | null>(null);
  const policeAttachmentInputRef = useRef<HTMLInputElement | null>(null);
  const prelimFileInputRef = useRef<HTMLInputElement | null>(null);
  const workOrderFileInputRef = useRef<HTMLInputElement | null>(null);
  const releaseFileInputRef = useRef<HTMLInputElement | null>(null);
  const releaseRightFileInputRef = useRef<HTMLInputElement | null>(null);
  const towingFileInputRef = useRef<HTMLInputElement | null>(null);
  const towingRightFileInputRef = useRef<HTMLInputElement | null>(null);
  const handoverFileInputRef = useRef<HTMLInputElement | null>(null);
  const handoverRightFileInputRef = useRef<HTMLInputElement | null>(null);
  const investigationFileInputRef = useRef<HTMLInputElement | null>(null);
  const investigationRightFileInputRef = useRef<HTMLInputElement | null>(null);
  const recoveryReleaseFileInputRef = useRef<HTMLInputElement | null>(null);
  const recoveryReleaseRightFileInputRef = useRef<HTMLInputElement | null>(null);
  const satisfactionFileInputRef = useRef<HTMLInputElement | null>(null);
  const satisfactionRightFileInputRef = useRef<HTMLInputElement | null>(null);
  const postRepairFileInputRef = useRef<HTMLInputElement | null>(null);
  const postRepairRightFileInputRef = useRef<HTMLInputElement | null>(null);
  const policyVerificationFileInputRef = useRef<HTMLInputElement | null>(null);
  const policyVerificationRightFileInputRef =
    useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setOrganizationName(branding.organizationName);
    setOrganizationNameAmharic(branding.organizationNameAmharic || '');
    setOrganizationShortName(branding.organizationShortName);
    setIdPrefix(branding.idPrefix || 'EIC-');
    setLogoDataUrl(branding.logoDataUrl);
    setLogoAlt(branding.logoAlt);
    setPoliceReportLogoDataUrl(branding.policeReportLogoDataUrl || '');
    setPoliceReportLogoLayout(
      branding.policeReportLogoLayout === 'banner' ? 'banner' : 'standard'
    );
    setPoliceReportHeaderAmharic(branding.policeReportHeaderAmharic || '');
    setPoliceReportDistrictAmharic(branding.policeReportDistrictAmharic || '');
    setPoliceReportTitleAmharic(
      branding.policeReportTitleAmharic || DEFAULT_POLICE_TITLE_AMHARIC
    );
    setPoliceReportSubjectAmharic(
      branding.policeReportSubjectAmharic || DEFAULT_POLICE_SUBJECT_AMHARIC
    );
    setPoliceReportBodyParagraph1(
      branding.policeReportBodyParagraph1 || DEFAULT_POLICE_BODY_1
    );
    setPoliceReportBodyParagraph2(
      branding.policeReportBodyParagraph2 || DEFAULT_POLICE_BODY_2
    );
    setPoliceReportClosingText(
      branding.policeReportClosingText || DEFAULT_POLICE_CLOSING
    );
    setPoliceReportDefaultDepartment(
      branding.policeReportDefaultDepartment || DEFAULT_POLICE_DEPARTMENT
    );
    setPoliceReportDefaultCity(
      branding.policeReportDefaultCity || DEFAULT_POLICE_CITY
    );
    setPoliceReportDepartmentsText(
      (branding.policeReportDepartments?.length
        ? branding.policeReportDepartments
        : DEFAULT_POLICE_DEPARTMENTS
      ).join('\n')
    );
    setPoliceReportAttachmentNote(
      branding.policeReportAttachmentNote ?? DEFAULT_POLICE_ATTACHMENT_NOTE
    );
    setPoliceReportFormTitleAmharic(
      branding.policeReportFormTitleAmharic || DEFAULT_POLICE_FORM_TITLE_AMHARIC
    );
    setIncludePoliceInvestigationForm(
      branding.includePoliceInvestigationForm !== false
    );
    setPoliceReportAttachmentSource(
      branding.policeReportAttachmentSource === 'uploaded_file'
        ? 'uploaded_file'
        : 'builtin_form'
    );
    setPoliceReportAttachmentFile(branding.policeReportAttachmentFile);
    setPoliceReportRequestDateFormat(
      normalizeCalendarDateFormat(branding.policeReportRequestDateFormat, 'both')
    );
    setPoliceReportAccidentDateFormat(
      normalizeCalendarDateFormat(branding.policeReportAccidentDateFormat, 'both')
    );
    setRequirePoliceReportBeforeAssessment(
      branding.requirePoliceReportBeforeAssessment !== false
    );
    setWorkOrderLogoDataUrl(branding.workOrderLogoDataUrl || '');
    setWorkOrderLogoLayout(
      branding.workOrderLogoLayout === 'banner'
        ? 'banner'
        : branding.workOrderLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setWorkOrderHeaderAmharic(branding.workOrderHeaderAmharic || '');
    setWorkOrderHeaderTitle(branding.workOrderHeaderTitle || '');
    setWorkOrderHeaderSubtitle(branding.workOrderHeaderSubtitle || '');
    setWorkOrderHeaderBorderColor(
      branding.workOrderHeaderBorderColor || DEFAULT_WORK_ORDER_BORDER_COLOR
    );
    setWorkOrderHeaderBorderStyle(
      branding.workOrderHeaderBorderStyle === 'solid' ||
        branding.workOrderHeaderBorderStyle === 'none'
        ? branding.workOrderHeaderBorderStyle
        : 'double'
    );
    setWorkOrderTitleAmharic(
      branding.workOrderTitleAmharic || DEFAULT_WORK_ORDER_TITLE_AMHARIC
    );
    setWorkOrderTitleEnglish(
      branding.workOrderTitleEnglish || DEFAULT_WORK_ORDER_TITLE_ENGLISH
    );
    setWorkOrderDealerTitleAmharic(
      branding.workOrderDealerTitleAmharic ||
        DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC
    );
    setWorkOrderDealerTitleEnglish(
      branding.workOrderDealerTitleEnglish ||
        DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH
    );
    setWorkOrderSubjectAmharic(
      branding.workOrderSubjectAmharic || DEFAULT_WORK_ORDER_SUBJECT_AMHARIC
    );
    setWorkOrderSubjectEnglish(
      branding.workOrderSubjectEnglish || DEFAULT_WORK_ORDER_SUBJECT_ENGLISH
    );
    setWorkOrderBodyAmharic(
      branding.workOrderBodyAmharic || DEFAULT_WORK_ORDER_BODY_AMHARIC
    );
    setWorkOrderBodyEnglish(
      branding.workOrderBodyEnglish || DEFAULT_WORK_ORDER_BODY_ENGLISH
    );
    setWorkOrderTermsNote(
      branding.workOrderTermsNote !== undefined
        ? branding.workOrderTermsNote
        : DEFAULT_WORK_ORDER_TERMS_NOTE
    );
    setWorkOrderShowSeal(branding.workOrderShowSeal !== false);
    setWorkOrderShowPartsTable(branding.workOrderShowPartsTable !== false);
    setPoliceReportHeaderTitle(branding.policeReportHeaderTitle || '');
    setPoliceReportHeaderSubtitle(branding.policeReportHeaderSubtitle || '');
    setPreliminarySurveyLogoDataUrl(branding.preliminarySurveyLogoDataUrl || '');
    setPreliminarySurveyLogoLayout(
      branding.preliminarySurveyLogoLayout === 'banner'
        ? 'banner'
        : branding.preliminarySurveyLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setPreliminarySurveyHeaderAmharic(
      branding.preliminarySurveyHeaderAmharic || ''
    );
    setPreliminarySurveyHeaderTitle(branding.preliminarySurveyHeaderTitle || '');
    setPreliminarySurveyHeaderSubtitle(
      branding.preliminarySurveyHeaderSubtitle || ''
    );
    setPreliminarySurveyReportTitleAmharic(
      branding.preliminarySurveyReportTitleAmharic !== undefined
        ? branding.preliminarySurveyReportTitleAmharic
        : DEFAULT_PRELIM_SURVEY_TITLE_AMHARIC
    );
    setPreliminarySurveyReportTitleEnglish(
      branding.preliminarySurveyReportTitleEnglish !== undefined
        ? branding.preliminarySurveyReportTitleEnglish
        : DEFAULT_PRELIM_SURVEY_TITLE_ENGLISH
    );
    setPreliminarySurveyShowDistrict(
      branding.preliminarySurveyShowDistrict !== false
    );
    setPreliminarySurveyShowSeal(branding.preliminarySurveyShowSeal !== false);
    setPreliminarySurveyHeaderBorderColor(
      branding.preliminarySurveyHeaderBorderColor || DEFAULT_PRELIM_BORDER_COLOR
    );
    setPreliminarySurveyHeaderBorderStyle(
      branding.preliminarySurveyHeaderBorderStyle === 'solid' ||
        branding.preliminarySurveyHeaderBorderStyle === 'none'
        ? branding.preliminarySurveyHeaderBorderStyle
        : 'double'
    );
    setReleaseRequestLogoDataUrl(branding.releaseRequestLogoDataUrl || '');
    setReleaseRequestRightLogoDataUrl(
      branding.releaseRequestRightLogoDataUrl || ''
    );
    setReleaseRequestLogoLayout(
      branding.releaseRequestLogoLayout === 'banner'
        ? 'banner'
        : branding.releaseRequestLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setReleaseRequestHeaderAmharic(branding.releaseRequestHeaderAmharic || '');
    setReleaseRequestDistrictAmharic(
      branding.releaseRequestDistrictAmharic || ''
    );
    setReleaseRequestTitleLine1Amharic(
      branding.releaseRequestTitleLine1Amharic || DEFAULT_RELEASE_TITLE_LINE_1
    );
    setReleaseRequestTitleLine2Amharic(
      branding.releaseRequestTitleLine2Amharic || DEFAULT_RELEASE_TITLE_LINE_2
    );
    setReleaseRequestBodyParagraph1(
      branding.releaseRequestBodyParagraph1 || DEFAULT_RELEASE_BODY_1
    );
    setReleaseRequestBodyParagraph2(
      branding.releaseRequestBodyParagraph2 || DEFAULT_RELEASE_BODY_2
    );
    setReleaseRequestClosingText(
      branding.releaseRequestClosingText || DEFAULT_RELEASE_CLOSING
    );
    setReleaseRequestDefaultCity(
      branding.releaseRequestDefaultCity || DEFAULT_RELEASE_CITY
    );
    setReleaseRequestDateFormat(
      normalizeCalendarDateFormat(branding.releaseRequestDateFormat, 'ec')
    );
    setReleaseRequestShowLogos(branding.releaseRequestShowLogos !== false);
    setReleaseRequestShowSignatureLine(
      Boolean(branding.releaseRequestShowSignatureLine)
    );
    setReleaseRequestApprovalLabel(
      branding.releaseRequestApprovalLabel || DEFAULT_RELEASE_APPROVAL_LABEL
    );
    setRecoveryReleaseLogoDataUrl(branding.recoveryReleaseLogoDataUrl || '');
    setRecoveryReleaseRightLogoDataUrl(
      branding.recoveryReleaseRightLogoDataUrl || ''
    );
    setRecoveryReleaseLogoLayout(
      branding.recoveryReleaseLogoLayout === 'banner'
        ? 'banner'
        : branding.recoveryReleaseLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setRecoveryReleaseHeaderAmharic(
      branding.recoveryReleaseHeaderAmharic || 'የኢትዮጵያ መድን ድርጅት'
    );
    setRecoveryReleaseDistrictAmharic(
      branding.recoveryReleaseDistrictAmharic || ''
    );
    setRecoveryReleaseTitleAmharic(
      branding.recoveryReleaseTitleAmharic ||
        DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC
    );
    setRecoveryReleaseTitleEnglish(
      branding.recoveryReleaseTitleEnglish ||
        DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH
    );
    setRecoveryReleaseBodyParagraph1(
      branding.recoveryReleaseBodyParagraph1 || DEFAULT_RECOVERY_RELEASE_BODY_1
    );
    setRecoveryReleaseBodyParagraph2(
      branding.recoveryReleaseBodyParagraph2 || DEFAULT_RECOVERY_RELEASE_BODY_2
    );
    setRecoveryReleaseClosingText(
      branding.recoveryReleaseClosingText || DEFAULT_RECOVERY_RELEASE_CLOSING
    );
    setRecoveryReleaseDefaultCity(
      branding.recoveryReleaseDefaultCity || DEFAULT_RECOVERY_RELEASE_CITY
    );
    setRecoveryReleaseDefaultLocation(
      branding.recoveryReleaseDefaultLocation ||
        DEFAULT_RECOVERY_RELEASE_LOCATION
    );
    setRecoveryReleaseDateFormat(
      normalizeCalendarDateFormat(branding.recoveryReleaseDateFormat, 'ec')
    );
    setRecoveryReleaseShowLogos(branding.recoveryReleaseShowLogos !== false);
    setRecoveryReleaseShowSignatureLine(
      branding.recoveryReleaseShowSignatureLine !== false
    );
    setSatisfactionFormLogoDataUrl(branding.satisfactionFormLogoDataUrl || '');
    setSatisfactionFormRightLogoDataUrl(
      branding.satisfactionFormRightLogoDataUrl || ''
    );
    setSatisfactionFormLogoLayout(
      branding.satisfactionFormLogoLayout === 'banner'
        ? 'banner'
        : branding.satisfactionFormLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setSatisfactionFormHeaderAmharic(
      branding.satisfactionFormHeaderAmharic || 'የኢትዮጵያ መድን ድርጅት'
    );
    setSatisfactionFormDistrictAmharic(
      branding.satisfactionFormDistrictAmharic || ''
    );
    setSatisfactionFormTitleAmharic(
      branding.satisfactionFormTitleAmharic ||
        DEFAULT_SATISFACTION_TITLE_AMHARIC
    );
    setSatisfactionFormTitleEnglish(
      branding.satisfactionFormTitleEnglish ||
        DEFAULT_SATISFACTION_TITLE_ENGLISH
    );
    setSatisfactionFormSubtitleLine1Amharic(
      branding.satisfactionFormSubtitleLine1Amharic ||
        DEFAULT_SATISFACTION_SUBTITLE_LINE1
    );
    setSatisfactionFormSubtitleLine2Amharic(
      branding.satisfactionFormSubtitleLine2Amharic ||
        DEFAULT_SATISFACTION_SUBTITLE_LINE2
    );
    setSatisfactionFormUnchangedPartsHeading(
      branding.satisfactionFormUnchangedPartsHeading ||
        DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING
    );
    setSatisfactionFormEnglishDeclarationText(
      branding.satisfactionFormEnglishDeclarationText ||
        DEFAULT_SATISFACTION_ENGLISH_DECLARATION
    );
    setSatisfactionFormShowEnglishSection(
      branding.satisfactionFormShowEnglishSection !== false
    );
    setSatisfactionFormIntroText(
      branding.satisfactionFormIntroText || DEFAULT_SATISFACTION_INTRO
    );
    setSatisfactionFormDeclarationText(
      branding.satisfactionFormDeclarationText ||
        DEFAULT_SATISFACTION_DECLARATION
    );
    setSatisfactionFormSignatureLabel(
      branding.satisfactionFormSignatureLabel ||
        DEFAULT_SATISFACTION_SIGNATURE_LABEL
    );
    setSatisfactionFormDefaultCity(
      branding.satisfactionFormDefaultCity || DEFAULT_SATISFACTION_CITY
    );
    setSatisfactionFormDateFormat(
      normalizeCalendarDateFormat(branding.satisfactionFormDateFormat, 'ec')
    );
    setSatisfactionFormShowLogos(branding.satisfactionFormShowLogos !== false);
    setSatisfactionFormShowSignatureLine(
      branding.satisfactionFormShowSignatureLine !== false
    );
    setPostRepairAssessmentLogoDataUrl(
      branding.postRepairAssessmentLogoDataUrl || ''
    );
    setPostRepairAssessmentRightLogoDataUrl(
      branding.postRepairAssessmentRightLogoDataUrl || ''
    );
    setPostRepairAssessmentLogoLayout(
      branding.postRepairAssessmentLogoLayout === 'banner'
        ? 'banner'
        : branding.postRepairAssessmentLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
  );
    setPostRepairAssessmentHeaderAmharic(
      branding.postRepairAssessmentHeaderAmharic || 'የኢትዮጵያ መድን ድርጅት'
    );
    setPostRepairAssessmentDistrictAmharic(
      branding.postRepairAssessmentDistrictAmharic || ''
    );
    setPostRepairAssessmentTitleAmharic(
      branding.postRepairAssessmentTitleAmharic ||
        DEFAULT_POST_REPAIR_TITLE_AMHARIC
    );
    setPostRepairAssessmentTitleEnglish(
      branding.postRepairAssessmentTitleEnglish ||
        DEFAULT_POST_REPAIR_TITLE_ENGLISH
    );
    setPostRepairAssessmentRequestTitle(
      branding.postRepairAssessmentRequestTitle ||
        DEFAULT_POST_REPAIR_REQUEST_TITLE
    );
    setPostRepairAssessmentToLabel(
      branding.postRepairAssessmentToLabel || DEFAULT_POST_REPAIR_TO_LABEL
    );
    setPostRepairAssessmentFromLabel(
      branding.postRepairAssessmentFromLabel || DEFAULT_POST_REPAIR_FROM_LABEL
    );
    setPostRepairAssessmentKindLabel(
      branding.postRepairAssessmentKindLabel || DEFAULT_POST_REPAIR_KIND_LABEL
    );
    setPostRepairAssessmentSurveyReportHeading(
      branding.postRepairAssessmentSurveyReportHeading ||
        DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING
    );
    setPostRepairAssessmentIntroNote(
      branding.postRepairAssessmentIntroNote ?? DEFAULT_POST_REPAIR_INTRO
    );
    setPostRepairAssessmentChecklistItemsText(
      (branding.postRepairAssessmentChecklistItems !== undefined
        ? branding.postRepairAssessmentChecklistItems
        : DEFAULT_POST_REPAIR_CHECKLIST_LABELS
      ).join('\n')
    );
    setPostRepairAssessmentTermsNote(
      branding.postRepairAssessmentTermsNote ?? DEFAULT_POST_REPAIR_TERMS
    );
    setPostRepairAssessmentDateFormat(
      normalizeCalendarDateFormat(branding.postRepairAssessmentDateFormat, 'ec')
    );
    setPostRepairAssessmentShowLogos(
      branding.postRepairAssessmentShowLogos !== false
    );
    setPostRepairAssessmentShowSignatureLine(
      branding.postRepairAssessmentShowSignatureLine !== false
    );
    setPolicyVerificationLogoDataUrl(
      branding.policyVerificationLogoDataUrl || ''
    );
    setPolicyVerificationRightLogoDataUrl(
      branding.policyVerificationRightLogoDataUrl || ''
    );
    setPolicyVerificationLogoLayout(
      branding.policyVerificationLogoLayout === 'banner'
        ? 'banner'
        : branding.policyVerificationLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setPolicyVerificationHeaderAmharic(
      branding.policyVerificationHeaderAmharic ||
        DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC
    );
    setPolicyVerificationDistrictAmharic(
      branding.policyVerificationDistrictAmharic || ''
    );
    setPolicyVerificationTitleAmharic(
      branding.policyVerificationTitleAmharic ||
        DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC
    );
    setPolicyVerificationTitleEnglish(
      branding.policyVerificationTitleEnglish ||
        DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH
    );
    setPolicyVerificationSectionATitle(
      branding.policyVerificationSectionATitle ||
        DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE
    );
    setPolicyVerificationSectionBTitle(
      branding.policyVerificationSectionBTitle ||
        DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE
    );
    setPolicyVerificationSectionCTitle(
      branding.policyVerificationSectionCTitle ||
        DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE
    );
    setPolicyVerificationPreparedByLabel(
      branding.policyVerificationPreparedByLabel ||
        DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL
    );
    setPolicyVerificationApprovedByLabel(
      branding.policyVerificationApprovedByLabel ||
        DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL
    );
    setPolicyVerificationTermsNote(
      branding.policyVerificationTermsNote ??
        DEFAULT_POLICY_VERIFICATION_TERMS_NOTE
    );
    setPolicyVerificationDateFormat(
      normalizeCalendarDateFormat(branding.policyVerificationDateFormat, 'both')
    );
    setPolicyVerificationShowLogos(
      branding.policyVerificationShowLogos !== false
    );
    setPolicyVerificationShowThirdPartyLimits(
      branding.policyVerificationShowThirdPartyLimits !== false
    );
    setPolicyVerificationShowSignatureLine(
      branding.policyVerificationShowSignatureLine !== false
    );
    setTowingRequestLogoDataUrl(branding.towingRequestLogoDataUrl || '');
    setTowingRequestRightLogoDataUrl(
      branding.towingRequestRightLogoDataUrl || ''
    );
    setTowingRequestLogoLayout(
      branding.towingRequestLogoLayout === 'banner'
        ? 'banner'
        : branding.towingRequestLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setTowingRequestHeaderAmharic(
      branding.towingRequestHeaderAmharic || DEFAULT_TOWING_ORG_AMHARIC
    );
    setTowingRequestDistrictAmharic(
      branding.towingRequestDistrictAmharic || ''
    );
    const resolvedTowing = resolveTowingTitles(branding);
    setTowingRequestTitleLine1Amharic(resolvedTowing.titleLine1);
    setTowingRequestTitleLine2Amharic(resolvedTowing.titleLine2);
    setTowingRequestFaxLabel(
      branding.towingRequestFaxLabel || DEFAULT_TOWING_FAX_LABEL
    );
    setTowingRequestFaxNumber(
      branding.towingRequestFaxNumber ?? DEFAULT_TOWING_FAX_NUMBER
    );
    setTowingRequestRequesterSectionTitle(
      branding.towingRequestRequesterSectionTitle ||
        DEFAULT_TOWING_REQUESTER_SECTION_TITLE
    );
    setTowingRequestRecoverySectionTitle(
      branding.towingRequestRecoverySectionTitle ||
        DEFAULT_TOWING_RECOVERY_SECTION_TITLE
    );
    setTowingRequestRequesterRoleCaption(
      branding.towingRequestRequesterRoleCaption ||
        DEFAULT_TOWING_REQUESTER_ROLE_CAPTION
    );
    setTowingRequestRecoverySupervisorLabel(
      branding.towingRequestRecoverySupervisorLabel ||
        DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL
    );
    setTowingRequestShowRecoverySection(
      branding.towingRequestShowRecoverySection !== false
    );
    setTowingRequestDateFormat(
      normalizeCalendarDateFormat(branding.towingRequestDateFormat, 'ec')
    );
    setTowingRequestShowLogos(branding.towingRequestShowLogos !== false);
    setHandoverFormLogoDataUrl(branding.handoverFormLogoDataUrl || '');
    setHandoverFormRightLogoDataUrl(
      branding.handoverFormRightLogoDataUrl || ''
    );
    setHandoverFormLogoLayout(
      branding.handoverFormLogoLayout === 'banner'
        ? 'banner'
        : branding.handoverFormLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setHandoverFormHeaderAmharic(
      branding.handoverFormHeaderAmharic || DEFAULT_HANDOVER_ORG_AMHARIC
    );
    setHandoverFormDistrictAmharic(branding.handoverFormDistrictAmharic || '');
    setHandoverFormTitleAmharic(
      branding.handoverFormTitleAmharic || DEFAULT_HANDOVER_TITLE_AMHARIC
    );
    setHandoverFormTitleEnglish(
      branding.handoverFormTitleEnglish || DEFAULT_HANDOVER_TITLE_ENGLISH
    );
    setHandoverFormSection1Title(
      branding.handoverFormSection1Title || DEFAULT_HANDOVER_SECTION_1_TITLE
    );
    setHandoverFormSection2Title(
      branding.handoverFormSection2Title || DEFAULT_HANDOVER_SECTION_2_TITLE
    );
    setHandoverFormDefaultYardLocation(
      branding.handoverFormDefaultYardLocation ||
        DEFAULT_HANDOVER_YARD_LOCATION
    );
    setHandoverFormReceivedByLabel(
      branding.handoverFormReceivedByLabel ||
        DEFAULT_HANDOVER_RECEIVED_BY_LABEL
    );
    setHandoverFormDeliveredByLabel(
      branding.handoverFormDeliveredByLabel ||
        DEFAULT_HANDOVER_DELIVERED_BY_LABEL
    );
    setHandoverFormTermsNote(
      branding.handoverFormTermsNote ?? DEFAULT_HANDOVER_TERMS_NOTE
    );
    setHandoverFormDateFormat(
      normalizeCalendarDateFormat(branding.handoverFormDateFormat, 'ec')
    );
    setHandoverFormShowLogos(branding.handoverFormShowLogos !== false);
    setHandoverFormShowChecklist(branding.handoverFormShowChecklist !== false);
    setInvestigationReportLogoDataUrl(
      branding.investigationReportLogoDataUrl || ''
    );
    setInvestigationReportRightLogoDataUrl(
      branding.investigationReportRightLogoDataUrl || ''
    );
    setInvestigationReportLogoLayout(
      branding.investigationReportLogoLayout === 'banner'
        ? 'banner'
        : branding.investigationReportLogoLayout === 'centered'
        ? 'centered'
        : 'standard'
    );
    setInvestigationReportHeaderAmharic(
      branding.investigationReportHeaderAmharic ||
        DEFAULT_INVESTIGATION_ORG_AMHARIC
    );
    setInvestigationReportDistrictAmharic(
      branding.investigationReportDistrictAmharic || ''
    );
    setInvestigationReportTitleAmharic(
      branding.investigationReportTitleAmharic ||
        DEFAULT_INVESTIGATION_TITLE_AMHARIC
    );
    setInvestigationReportTitleEnglish(
      branding.investigationReportTitleEnglish ||
        DEFAULT_INVESTIGATION_TITLE_ENGLISH
    );
    setInvestigationReportFrontSectionTitle(
      branding.investigationReportFrontSectionTitle ||
        DEFAULT_INVESTIGATION_FRONT_SECTION_TITLE
    );
    setInvestigationReportBackSectionTitle(
      branding.investigationReportBackSectionTitle ||
        DEFAULT_INVESTIGATION_BACK_SECTION_TITLE
    );
    setInvestigationReportBackIntroNote(
      branding.investigationReportBackIntroNote ??
        DEFAULT_INVESTIGATION_BACK_INTRO_NOTE
    );
    setInvestigationReportBackCustomItemsText(
      (branding.investigationReportBackCustomItems !== undefined
        ? branding.investigationReportBackCustomItems
        : DEFAULT_INVESTIGATION_BACK_CUSTOM_ITEMS
      ).join('\n')
    );
    setInvestigationReportRecommendationLabel(
      branding.investigationReportRecommendationLabel ||
        DEFAULT_INVESTIGATION_RECOMMENDATION_LABEL
    );
    setInvestigationReportInvestigatorLabel(
      branding.investigationReportInvestigatorLabel ||
        DEFAULT_INVESTIGATION_INVESTIGATOR_LABEL
    );
    setInvestigationReportReviewerLabel(
      branding.investigationReportReviewerLabel ||
        DEFAULT_INVESTIGATION_REVIEWER_LABEL
    );
    setInvestigationReportTermsNote(
      branding.investigationReportTermsNote ?? DEFAULT_INVESTIGATION_TERMS_NOTE
    );
    setInvestigationReportDateFormat(
      normalizeCalendarDateFormat(branding.investigationReportDateFormat, 'ec')
    );
    setInvestigationReportShowLogos(
      branding.investigationReportShowLogos !== false
    );
    setInvestigationReportIncludeBackPage(
      branding.investigationReportIncludeBackPage !== false
    );
    setInvestigationReportShowPhotoGallery(
      branding.investigationReportShowPhotoGallery !== false
    );
    setFooterHeadline(branding.footerHeadline);
    setFooterContactLine(branding.footerContactLine);
    setFooterCopyright(branding.footerCopyright);
    setSidebarBgColor(branding.sidebarBgColor || DEFAULT_SIDEBAR_BG);
    setSidebarTextColor(branding.sidebarTextColor || DEFAULT_SIDEBAR_TEXT);
    setButtonBgColor(branding.buttonBgColor || DEFAULT_BUTTON_BG);
    setButtonTextColor(branding.buttonTextColor || DEFAULT_BUTTON_TEXT);
    setLogoPreviewFailed(false);
    setPoliceLogoPreviewFailed(false);
    setPrelimLogoPreviewFailed(false);
    setWorkOrderLogoPreviewFailed(false);
    setReleaseLogoPreviewFailed(false);
    setReleaseRightLogoPreviewFailed(false);
    setTowingLogoPreviewFailed(false);
    setTowingRightLogoPreviewFailed(false);
    setHandoverLogoPreviewFailed(false);
    setHandoverRightLogoPreviewFailed(false);
    setInvestigationLogoPreviewFailed(false);
    setInvestigationRightLogoPreviewFailed(false);
    setRecoveryReleaseLogoPreviewFailed(false);
    setRecoveryReleaseRightLogoPreviewFailed(false);
    setSatisfactionLogoPreviewFailed(false);
    setSatisfactionRightLogoPreviewFailed(false);
    setPostRepairLogoPreviewFailed(false);
    setPostRepairRightLogoPreviewFailed(false);
    setPolicyVerificationLogoPreviewFailed(false);
    setPolicyVerificationRightLogoPreviewFailed(false);
  }, [branding]);

  useEffect(() => {
    const root = document.documentElement;
    const safeBg = HEX_COLOR_RE.test(sidebarBgColor.trim())
      ? sidebarBgColor.trim()
      : DEFAULT_SIDEBAR_BG;
    const safeText = HEX_COLOR_RE.test(sidebarTextColor.trim())
      ? sidebarTextColor.trim()
      : DEFAULT_SIDEBAR_TEXT;
    const safeBtnBg = HEX_COLOR_RE.test(buttonBgColor.trim())
      ? buttonBgColor.trim()
      : DEFAULT_BUTTON_BG;
    const safeBtnText = HEX_COLOR_RE.test(buttonTextColor.trim())
      ? buttonTextColor.trim()
      : DEFAULT_BUTTON_TEXT;
    root.style.setProperty('--mcms-sidebar-preview-bg', safeBg);
    root.style.setProperty('--mcms-sidebar-preview-text', safeText);
    root.style.setProperty('--mcms-btn-preview-bg', safeBtnBg);
    root.style.setProperty('--mcms-btn-preview-text', safeBtnText);
    return () => {
      root.style.setProperty('--mcms-sidebar-preview-bg', DEFAULT_SIDEBAR_BG);
      root.style.setProperty('--mcms-sidebar-preview-text', DEFAULT_SIDEBAR_TEXT);
      root.style.setProperty('--mcms-btn-preview-bg', DEFAULT_BUTTON_BG);
      root.style.setProperty('--mcms-btn-preview-text', DEFAULT_BUTTON_TEXT);
    };
  }, [sidebarBgColor, sidebarTextColor, buttonBgColor, buttonTextColor]);

  const contrastRatio = getContrastRatio(
    sidebarBgColor.trim(),
    sidebarTextColor.trim()
  );
  const buttonContrastRatio = getContrastRatio(
    buttonBgColor.trim(),
    buttonTextColor.trim()
  );

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError('Unsupported image format. Upload a PNG, JPG, or WebP logo.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError('Logo file size must not exceed 1.5 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handlePoliceLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the police report header.'
      );
      if (policeFileInputRef.current) policeFileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError('Police report header logo file size must not exceed 1.5 MB.');
      if (policeFileInputRef.current) policeFileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPoliceReportLogoDataUrl(reader.result);
        setPoliceLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected police report header logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handlePoliceAttachmentFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported attachment format. Upload a PDF, PNG, JPG, or WebP file.'
      );
      if (policeAttachmentInputRef.current) {
        policeAttachmentInputRef.current.value = '';
      }
      return;
    }

    if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
      setError('Police report attachment file size must not exceed 5 MB.');
      if (policeAttachmentInputRef.current) {
        policeAttachmentInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPoliceReportAttachmentFile({
          name: file.name.slice(0, 180),
          size: file.size,
          mimeType: file.type,
          dataUrl: reader.result,
        });
        setPoliceReportAttachmentSource('uploaded_file');
        setIncludePoliceInvestigationForm(true);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected police report attachment file.');
    };
    reader.readAsDataURL(file);
  };

  const handlePrelimLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the preliminary survey header.'
      );
      if (prelimFileInputRef.current) prelimFileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError('Preliminary survey header logo file size must not exceed 1.5 MB.');
      if (prelimFileInputRef.current) prelimFileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreliminarySurveyLogoDataUrl(reader.result);
        setPrelimLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected preliminary survey header logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleWorkOrderLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the Work Order header.'
      );
      if (workOrderFileInputRef.current) {
        workOrderFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError('Work Order header logo file size must not exceed 1.5 MB.');
      if (workOrderFileInputRef.current) {
        workOrderFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setWorkOrderLogoDataUrl(reader.result);
        setWorkOrderLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Work Order header logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleReleaseLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the Release Request header.'
      );
      if (releaseFileInputRef.current) {
        releaseFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Release Request header logo file size must not exceed 1.5 MB.'
      );
      if (releaseFileInputRef.current) {
        releaseFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReleaseRequestLogoDataUrl(reader.result);
        setReleaseLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Release Request header logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleReleaseRightLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP right emblem for the Release Request header.'
      );
      if (releaseRightFileInputRef.current) {
        releaseRightFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Release Request right emblem file size must not exceed 1.5 MB.'
      );
      if (releaseRightFileInputRef.current) {
        releaseRightFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReleaseRequestRightLogoDataUrl(reader.result);
        setReleaseRightLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Release Request right emblem file.');
    };
    reader.readAsDataURL(file);
  };

  const handleTowingLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the Towing Request header.'
      );
      if (towingFileInputRef.current) {
        towingFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Towing Request header logo file size must not exceed 1.5 MB.'
      );
      if (towingFileInputRef.current) {
        towingFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTowingRequestLogoDataUrl(reader.result);
        setTowingLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Towing Request header logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleTowingRightLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP right emblem for the Towing Request header.'
      );
      if (towingRightFileInputRef.current) {
        towingRightFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Towing Request right emblem file size must not exceed 1.5 MB.'
      );
      if (towingRightFileInputRef.current) {
        towingRightFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTowingRequestRightLogoDataUrl(reader.result);
        setTowingRightLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Towing Request right emblem file.');
    };
    reader.readAsDataURL(file);
  };

  const handleHandoverLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the Vehicle Handover form header.'
      );
      if (handoverFileInputRef.current) {
        handoverFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Vehicle Handover form logo file size must not exceed 1.5 MB.'
      );
      if (handoverFileInputRef.current) {
        handoverFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setHandoverFormLogoDataUrl(reader.result);
        setHandoverLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Vehicle Handover form logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleHandoverRightLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP right emblem for the Vehicle Handover form header.'
      );
      if (handoverRightFileInputRef.current) {
        handoverRightFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Vehicle Handover right emblem file size must not exceed 1.5 MB.'
      );
      if (handoverRightFileInputRef.current) {
        handoverRightFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setHandoverFormRightLogoDataUrl(reader.result);
        setHandoverRightLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Vehicle Handover right emblem file.');
    };
    reader.readAsDataURL(file);
  };

  const handleInvestigationLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP logo for the Investigation Report header.'
      );
      if (investigationFileInputRef.current) {
        investigationFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Investigation Report logo file size must not exceed 1.5 MB.'
      );
      if (investigationFileInputRef.current) {
        investigationFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setInvestigationReportLogoDataUrl(reader.result);
        setInvestigationLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError('Failed to read selected Investigation Report logo file.');
    };
    reader.readAsDataURL(file);
  };

  const handleInvestigationRightLogoFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        'Unsupported image format. Upload a PNG, JPG, or WebP right emblem for the Investigation Report header.'
      );
      if (investigationRightFileInputRef.current) {
        investigationRightFileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(
        'Investigation Report right emblem file size must not exceed 1.5 MB.'
      );
      if (investigationRightFileInputRef.current) {
        investigationRightFileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setInvestigationReportRightLogoDataUrl(reader.result);
        setInvestigationRightLogoPreviewFailed(false);
      }
    };
    reader.onerror = () => {
      setError(
        'Failed to read selected Investigation Report right emblem file.'
      );
    };
    reader.readAsDataURL(file);
  };

  const readFormLogoImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    label: string,
    inputEl: HTMLInputElement | null,
    onLoaded: (dataUrl: string) => void
  ) => {
    setError('');
    setFeedback('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(`Unsupported image format. Upload a PNG, JPG, or WebP ${label}.`);
      if (inputEl) inputEl.value = '';
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setError(`${label} file size must not exceed 1.5 MB.`);
      if (inputEl) inputEl.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result);
      }
    };
    reader.onerror = () => {
      setError(`Failed to read selected ${label} file.`);
    };
    reader.readAsDataURL(file);
  };

  const isValidCustomLogoValue = (rawValue: string): boolean => {
    const trimmed = rawValue.trim();
    if (!trimmed) return true;
    const isSafeDataUrl =
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
    const isAssetPath =
      trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/');
    if (isSafeDataUrl || isAssetPath) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    const normalizedBg = sidebarBgColor.trim();
    const normalizedText = sidebarTextColor.trim();
    const normalizedBtnBg = buttonBgColor.trim();
    const normalizedBtnText = buttonTextColor.trim();
    if (!HEX_COLOR_RE.test(normalizedBg)) {
      setError('Sidebar background color must be a valid 6-digit hex color (e.g. #ffffff).');
      return;
    }
    if (!HEX_COLOR_RE.test(normalizedText)) {
      setError('Sidebar foreground color must be a valid 6-digit hex color (e.g. #334155).');
      return;
    }
    if (!HEX_COLOR_RE.test(normalizedBtnBg)) {
      setError('Button background color must be a valid 6-digit hex color (e.g. #065f46).');
      return;
    }
    if (!HEX_COLOR_RE.test(normalizedBtnText)) {
      setError('Button foreground color must be a valid 6-digit hex color (e.g. #ffffff).');
      return;
    }

    const trimmedLogo = logoDataUrl.trim();
    if (trimmedLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmedLogo);
      const isAssetPath = trimmedLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedPoliceLogo = policeReportLogoDataUrl.trim();
    if (trimmedPoliceLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedPoliceLogo
        );
      const isAssetPath = trimmedPoliceLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedPoliceLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Police report header logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedPrelimLogo = preliminarySurveyLogoDataUrl.trim();
    if (trimmedPrelimLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedPrelimLogo
        );
      const isAssetPath = trimmedPrelimLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedPrelimLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Preliminary survey header logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const normalizedPrelimBorderColor = preliminarySurveyHeaderBorderColor.trim();
    if (!HEX_COLOR_RE.test(normalizedPrelimBorderColor)) {
      setError(
        'Preliminary survey header border color must be a valid 6-digit hex color (e.g. #0f172a).'
      );
      return;
    }

    const trimmedWorkOrderLogo = workOrderLogoDataUrl.trim();
    if (trimmedWorkOrderLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedWorkOrderLogo
        );
      const isAssetPath = trimmedWorkOrderLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedWorkOrderLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Work Order header logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const normalizedWorkOrderBorderColor = workOrderHeaderBorderColor.trim();
    if (!HEX_COLOR_RE.test(normalizedWorkOrderBorderColor)) {
      setError(
        'Work Order header accent color must be a valid 6-digit hex color (e.g. #065f46).'
      );
      return;
    }

    const trimmedReleaseLogo = releaseRequestLogoDataUrl.trim();
    if (trimmedReleaseLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedReleaseLogo
        );
      const isAssetPath =
        trimmedReleaseLogo.startsWith('/src/assets/') ||
        trimmedReleaseLogo.startsWith('/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedReleaseLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Release Request left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedReleaseRightLogo = releaseRequestRightLogoDataUrl.trim();
    if (trimmedReleaseRightLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedReleaseRightLogo
        );
      const isAssetPath =
        trimmedReleaseRightLogo.startsWith('/src/assets/') ||
        trimmedReleaseRightLogo.startsWith('/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedReleaseRightLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Release Request right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedTowingLogo = towingRequestLogoDataUrl.trim();
    if (trimmedTowingLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedTowingLogo
        );
      const isAssetPath = trimmedTowingLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedTowingLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Towing Request left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedTowingRightLogo = towingRequestRightLogoDataUrl.trim();
    if (trimmedTowingRightLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedTowingRightLogo
        );
      const isAssetPath = trimmedTowingRightLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedTowingRightLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Towing Request right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedHandoverLogo = handoverFormLogoDataUrl.trim();
    if (trimmedHandoverLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedHandoverLogo
        );
      const isAssetPath = trimmedHandoverLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedHandoverLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Vehicle Handover left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedHandoverRightLogo = handoverFormRightLogoDataUrl.trim();
    if (trimmedHandoverRightLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedHandoverRightLogo
        );
      const isAssetPath = trimmedHandoverRightLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedHandoverRightLogo);
          isHttpUrl = parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Vehicle Handover right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedInvestigationLogo = investigationReportLogoDataUrl.trim();
    if (trimmedInvestigationLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedInvestigationLogo
        );
      const isAssetPath =
        trimmedInvestigationLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedInvestigationLogo);
          isHttpUrl =
            parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Investigation Report left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedInvestigationRightLogo =
      investigationReportRightLogoDataUrl.trim();
    if (trimmedInvestigationRightLogo) {
      const isSafeDataUrl =
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          trimmedInvestigationRightLogo
        );
      const isAssetPath =
        trimmedInvestigationRightLogo.startsWith('/src/assets/');
      let isHttpUrl = false;
      if (!isSafeDataUrl && !isAssetPath) {
        try {
          const parsed = new URL(trimmedInvestigationRightLogo);
          isHttpUrl =
            parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          isHttpUrl = false;
        }
      }
      if (!isSafeDataUrl && !isAssetPath && !isHttpUrl) {
        setError(
          'Investigation Report right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
        );
        return;
      }
    }

    const trimmedRecoveryReleaseLogo = recoveryReleaseLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedRecoveryReleaseLogo)) {
      setError(
        'Recovery Release left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }
    const trimmedRecoveryReleaseRightLogo =
      recoveryReleaseRightLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedRecoveryReleaseRightLogo)) {
      setError(
        'Recovery Release right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }
    const trimmedSatisfactionLogo = satisfactionFormLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedSatisfactionLogo)) {
      setError(
        'Client Satisfaction left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }
    const trimmedSatisfactionRightLogo =
      satisfactionFormRightLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedSatisfactionRightLogo)) {
      setError(
        'Client Satisfaction right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }
    const trimmedPostRepairLogo = postRepairAssessmentLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedPostRepairLogo)) {
      setError(
        'Post-Repair Assessment left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }
    const trimmedPostRepairRightLogo =
      postRepairAssessmentRightLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedPostRepairRightLogo)) {
      setError(
        'Post-Repair Assessment right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }
    const trimmedPolicyVerificationLogo =
      policyVerificationLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedPolicyVerificationLogo)) {
      setError(
        'Policy Verification left logo must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }
    const trimmedPolicyVerificationRightLogo =
      policyVerificationRightLogoDataUrl.trim();
    if (!isValidCustomLogoValue(trimmedPolicyVerificationRightLogo)) {
      setError(
        'Policy Verification right emblem must be an uploaded PNG/JPG/WebP image or a valid https:// image URL.'
      );
      return;
    }

    const cleanPrefixBody = idPrefix.trim().toUpperCase().replace(/-+$/, '');
    if (!/^[A-Z0-9]{2,10}$/.test(cleanPrefixBody)) {
      setError('ID prefix must be 2 to 10 letters or numbers (e.g. EIC-).');
      return;
    }
    const normalizedPrefix = `${cleanPrefixBody}-`;

    if (
      includePoliceInvestigationForm &&
      policeReportAttachmentSource === 'uploaded_file' &&
      !policeReportAttachmentFile?.dataUrl
    ) {
      setError(
        'Please upload a Police Report attachment file (PDF / image) or switch back to the Built-in 2-Page Investigation Form.'
      );
      return;
    }

    setSaving(true);
    try {
      const parsedPoliceDepartments = Array.from(
        new Set(
          policeReportDepartmentsText
            .split(/\r?\n|,/)
            .map((item) => item.trim())
            .filter(Boolean)
        )
      ).slice(0, 40);
      const parsedInvestigationBackItems = investigationReportBackCustomItemsText
        .split(/\r?\n/)
        .map((item) => item.trim().slice(0, 240))
        .filter(Boolean)
        .slice(0, 25);
      const parsedPostRepairChecklistItems =
        postRepairAssessmentChecklistItemsText
          .split(/\r?\n/)
          .map((item) => item.trim().slice(0, 220))
          .filter(Boolean)
          .slice(0, 20);

      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          organizationName: organizationName.trim(),
          organizationNameAmharic: organizationNameAmharic.trim(),
          organizationShortName: organizationShortName.trim(),
          idPrefix: normalizedPrefix,
          logoDataUrl: trimmedLogo,
          logoAlt: logoAlt.trim(),
          policeReportLogoDataUrl: trimmedPoliceLogo,
          policeReportLogoLayout,
          policeReportHeaderAmharic: policeReportHeaderAmharic.trim(),
          policeReportDistrictAmharic: policeReportDistrictAmharic.trim(),
          policeReportTitleAmharic: policeReportTitleAmharic.trim(),
          policeReportSubjectAmharic: policeReportSubjectAmharic.trim(),
          policeReportBodyParagraph1: policeReportBodyParagraph1.trim(),
          policeReportBodyParagraph2: policeReportBodyParagraph2.trim(),
          policeReportClosingText: policeReportClosingText.trim(),
          policeReportDefaultDepartment: policeReportDefaultDepartment.trim(),
          policeReportDefaultCity: policeReportDefaultCity.trim(),
          policeReportDepartments: parsedPoliceDepartments,
          policeReportAttachmentNote: policeReportAttachmentNote.trim(),
          policeReportFormTitleAmharic: policeReportFormTitleAmharic.trim(),
          includePoliceInvestigationForm,
          policeReportAttachmentSource,
          policeReportAttachmentFile: policeReportAttachmentFile ?? null,
          policeReportRequestDateFormat,
          policeReportAccidentDateFormat,
          requirePoliceReportBeforeAssessment,
          workOrderLogoDataUrl: trimmedWorkOrderLogo,
          workOrderLogoLayout,
          workOrderHeaderAmharic: workOrderHeaderAmharic.trim(),
          workOrderHeaderTitle: workOrderHeaderTitle.trim(),
          workOrderHeaderSubtitle: workOrderHeaderSubtitle.trim(),
          workOrderHeaderBorderColor:
            normalizedWorkOrderBorderColor.toLowerCase(),
          workOrderHeaderBorderStyle,
          workOrderTitleAmharic: workOrderTitleAmharic.trim(),
          workOrderTitleEnglish: workOrderTitleEnglish.trim(),
          workOrderDealerTitleAmharic: workOrderDealerTitleAmharic.trim(),
          workOrderDealerTitleEnglish: workOrderDealerTitleEnglish.trim(),
          workOrderSubjectAmharic: workOrderSubjectAmharic.trim(),
          workOrderSubjectEnglish: workOrderSubjectEnglish.trim(),
          workOrderBodyAmharic: workOrderBodyAmharic.trim(),
          workOrderBodyEnglish: workOrderBodyEnglish.trim(),
          workOrderTermsNote: workOrderTermsNote.trim(),
          workOrderShowSeal,
          workOrderShowPartsTable,
          policeReportHeaderTitle: policeReportHeaderTitle.trim(),
          policeReportHeaderSubtitle: policeReportHeaderSubtitle.trim(),
          preliminarySurveyLogoDataUrl: trimmedPrelimLogo,
          preliminarySurveyLogoLayout,
          preliminarySurveyHeaderAmharic: preliminarySurveyHeaderAmharic.trim(),
          preliminarySurveyHeaderTitle: preliminarySurveyHeaderTitle.trim(),
          preliminarySurveyHeaderSubtitle: preliminarySurveyHeaderSubtitle.trim(),
          preliminarySurveyReportTitleAmharic:
            preliminarySurveyReportTitleAmharic.trim(),
          preliminarySurveyReportTitleEnglish:
            preliminarySurveyReportTitleEnglish.trim(),
          preliminarySurveyShowDistrict,
          preliminarySurveyShowSeal,
          preliminarySurveyHeaderBorderColor:
            normalizedPrelimBorderColor.toLowerCase(),
          preliminarySurveyHeaderBorderStyle,
          releaseRequestLogoDataUrl: trimmedReleaseLogo,
          releaseRequestRightLogoDataUrl: trimmedReleaseRightLogo,
          releaseRequestLogoLayout,
          releaseRequestHeaderAmharic: releaseRequestHeaderAmharic.trim(),
          releaseRequestDistrictAmharic: releaseRequestDistrictAmharic.trim(),
          releaseRequestTitleLine1Amharic:
            releaseRequestTitleLine1Amharic.trim(),
          releaseRequestTitleLine2Amharic:
            releaseRequestTitleLine2Amharic.trim(),
          releaseRequestBodyParagraph1: releaseRequestBodyParagraph1.trim(),
          releaseRequestBodyParagraph2: releaseRequestBodyParagraph2.trim(),
          releaseRequestClosingText: releaseRequestClosingText.trim(),
          releaseRequestDefaultCity: releaseRequestDefaultCity.trim(),
          releaseRequestDateFormat,
          releaseRequestShowLogos,
          releaseRequestShowSignatureLine,
          releaseRequestApprovalLabel: releaseRequestApprovalLabel.trim(),
          recoveryReleaseLogoDataUrl: trimmedRecoveryReleaseLogo,
          recoveryReleaseRightLogoDataUrl: trimmedRecoveryReleaseRightLogo,
          recoveryReleaseLogoLayout,
          recoveryReleaseHeaderAmharic: recoveryReleaseHeaderAmharic.trim(),
          recoveryReleaseDistrictAmharic: recoveryReleaseDistrictAmharic.trim(),
          recoveryReleaseTitleAmharic: recoveryReleaseTitleAmharic.trim(),
          recoveryReleaseTitleEnglish: recoveryReleaseTitleEnglish.trim(),
          recoveryReleaseBodyParagraph1: recoveryReleaseBodyParagraph1.trim(),
          recoveryReleaseBodyParagraph2: recoveryReleaseBodyParagraph2.trim(),
          recoveryReleaseClosingText: recoveryReleaseClosingText.trim(),
          recoveryReleaseDefaultCity: recoveryReleaseDefaultCity.trim(),
          recoveryReleaseDefaultLocation: recoveryReleaseDefaultLocation.trim(),
          recoveryReleaseDateFormat,
          recoveryReleaseShowLogos,
          recoveryReleaseShowSignatureLine,
          satisfactionFormLogoDataUrl: trimmedSatisfactionLogo,
          satisfactionFormRightLogoDataUrl: trimmedSatisfactionRightLogo,
          satisfactionFormLogoLayout,
          satisfactionFormHeaderAmharic: satisfactionFormHeaderAmharic.trim(),
          satisfactionFormDistrictAmharic:
            satisfactionFormDistrictAmharic.trim(),
          satisfactionFormTitleAmharic: satisfactionFormTitleAmharic.trim(),
          satisfactionFormTitleEnglish: satisfactionFormTitleEnglish.trim(),
          satisfactionFormSubtitleLine1Amharic:
            satisfactionFormSubtitleLine1Amharic.trim(),
          satisfactionFormSubtitleLine2Amharic:
            satisfactionFormSubtitleLine2Amharic.trim(),
          satisfactionFormUnchangedPartsHeading:
            satisfactionFormUnchangedPartsHeading.trim(),
          satisfactionFormEnglishDeclarationText:
            satisfactionFormEnglishDeclarationText.trim(),
          satisfactionFormShowEnglishSection,
          satisfactionFormIntroText: satisfactionFormIntroText.trim(),
          satisfactionFormDeclarationText:
            satisfactionFormDeclarationText.trim(),
          satisfactionFormSignatureLabel: satisfactionFormSignatureLabel.trim(),
          satisfactionFormDefaultCity: satisfactionFormDefaultCity.trim(),
          satisfactionFormDateFormat,
          satisfactionFormShowLogos,
          satisfactionFormShowSignatureLine,
          postRepairAssessmentLogoDataUrl: trimmedPostRepairLogo,
          postRepairAssessmentRightLogoDataUrl: trimmedPostRepairRightLogo,
          postRepairAssessmentLogoLayout,
          postRepairAssessmentHeaderAmharic:
            postRepairAssessmentHeaderAmharic.trim(),
          postRepairAssessmentDistrictAmharic:
            postRepairAssessmentDistrictAmharic.trim(),
          postRepairAssessmentTitleAmharic:
            postRepairAssessmentTitleAmharic.trim(),
          postRepairAssessmentTitleEnglish:
            postRepairAssessmentTitleEnglish.trim(),
          postRepairAssessmentRequestTitle:
            postRepairAssessmentRequestTitle.trim(),
          postRepairAssessmentToLabel: postRepairAssessmentToLabel.trim(),
          postRepairAssessmentFromLabel: postRepairAssessmentFromLabel.trim(),
          postRepairAssessmentKindLabel: postRepairAssessmentKindLabel.trim(),
          postRepairAssessmentSurveyReportHeading:
            postRepairAssessmentSurveyReportHeading.trim(),
          postRepairAssessmentIntroNote: postRepairAssessmentIntroNote.trim(),
          postRepairAssessmentChecklistItems: parsedPostRepairChecklistItems,
          postRepairAssessmentTermsNote: postRepairAssessmentTermsNote.trim(),
          postRepairAssessmentDateFormat,
          postRepairAssessmentShowLogos,
          postRepairAssessmentShowSignatureLine,
          policyVerificationLogoDataUrl: trimmedPolicyVerificationLogo,
          policyVerificationRightLogoDataUrl: trimmedPolicyVerificationRightLogo,
          policyVerificationLogoLayout,
          policyVerificationHeaderAmharic:
            policyVerificationHeaderAmharic.trim(),
          policyVerificationDistrictAmharic:
            policyVerificationDistrictAmharic.trim(),
          policyVerificationTitleAmharic:
            policyVerificationTitleAmharic.trim(),
          policyVerificationTitleEnglish:
            policyVerificationTitleEnglish.trim(),
          policyVerificationSectionATitle:
            policyVerificationSectionATitle.trim(),
          policyVerificationSectionBTitle:
            policyVerificationSectionBTitle.trim(),
          policyVerificationSectionCTitle:
            policyVerificationSectionCTitle.trim(),
          policyVerificationPreparedByLabel:
            policyVerificationPreparedByLabel.trim(),
          policyVerificationApprovedByLabel:
            policyVerificationApprovedByLabel.trim(),
          policyVerificationTermsNote: policyVerificationTermsNote.trim(),
          policyVerificationDateFormat,
          policyVerificationShowLogos,
          policyVerificationShowThirdPartyLimits,
          policyVerificationShowSignatureLine,
          towingRequestLogoDataUrl: trimmedTowingLogo,
          towingRequestRightLogoDataUrl: trimmedTowingRightLogo,
          towingRequestLogoLayout,
          towingRequestHeaderAmharic: towingRequestHeaderAmharic.trim(),
          towingRequestDistrictAmharic: towingRequestDistrictAmharic.trim(),
          towingRequestTitleLine1Amharic:
            towingRequestTitleLine1Amharic.trim(),
          towingRequestTitleLine2Amharic:
            towingRequestTitleLine2Amharic.trim(),
          towingRequestFaxLabel: towingRequestFaxLabel.trim(),
          towingRequestFaxNumber: towingRequestFaxNumber.trim(),
          towingRequestRequesterSectionTitle:
            towingRequestRequesterSectionTitle.trim(),
          towingRequestRecoverySectionTitle:
            towingRequestRecoverySectionTitle.trim(),
          towingRequestRequesterRoleCaption:
            towingRequestRequesterRoleCaption.trim(),
          towingRequestRecoverySupervisorLabel:
            towingRequestRecoverySupervisorLabel.trim(),
          towingRequestShowRecoverySection,
          towingRequestDateFormat,
          towingRequestShowLogos,
          handoverFormLogoDataUrl: trimmedHandoverLogo,
          handoverFormRightLogoDataUrl: trimmedHandoverRightLogo,
          handoverFormLogoLayout,
          handoverFormHeaderAmharic: handoverFormHeaderAmharic.trim(),
          handoverFormDistrictAmharic: handoverFormDistrictAmharic.trim(),
          handoverFormTitleAmharic: handoverFormTitleAmharic.trim(),
          handoverFormTitleEnglish: handoverFormTitleEnglish.trim(),
          handoverFormSection1Title: handoverFormSection1Title.trim(),
          handoverFormSection2Title: handoverFormSection2Title.trim(),
          handoverFormDefaultYardLocation:
            handoverFormDefaultYardLocation.trim(),
          handoverFormReceivedByLabel: handoverFormReceivedByLabel.trim(),
          handoverFormDeliveredByLabel: handoverFormDeliveredByLabel.trim(),
          handoverFormTermsNote: handoverFormTermsNote.trim(),
          handoverFormDateFormat,
          handoverFormShowLogos,
          handoverFormShowChecklist,
          investigationReportLogoDataUrl: trimmedInvestigationLogo,
          investigationReportRightLogoDataUrl: trimmedInvestigationRightLogo,
          investigationReportLogoLayout,
          investigationReportHeaderAmharic:
            investigationReportHeaderAmharic.trim(),
          investigationReportDistrictAmharic:
            investigationReportDistrictAmharic.trim(),
          investigationReportTitleAmharic:
            investigationReportTitleAmharic.trim(),
          investigationReportTitleEnglish:
            investigationReportTitleEnglish.trim(),
          investigationReportFrontSectionTitle:
            investigationReportFrontSectionTitle.trim(),
          investigationReportBackSectionTitle:
            investigationReportBackSectionTitle.trim(),
          investigationReportBackIntroNote:
            investigationReportBackIntroNote.trim(),
          investigationReportBackCustomItems: parsedInvestigationBackItems,
          investigationReportRecommendationLabel:
            investigationReportRecommendationLabel.trim(),
          investigationReportInvestigatorLabel:
            investigationReportInvestigatorLabel.trim(),
          investigationReportReviewerLabel:
            investigationReportReviewerLabel.trim(),
          investigationReportTermsNote: investigationReportTermsNote.trim(),
          investigationReportDateFormat,
          investigationReportShowLogos,
          investigationReportIncludeBackPage,
          investigationReportShowPhotoGallery,
          footerHeadline: footerHeadline.trim(),
          footerContactLine: footerContactLine.trim(),
          footerCopyright: footerCopyright.trim(),
          sidebarBgColor: normalizedBg.toLowerCase(),
          sidebarTextColor: normalizedText.toLowerCase(),
          buttonBgColor: normalizedBtnBg.toLowerCase(),
          buttonTextColor: normalizedBtnText.toLowerCase(),
        }),
      });
      const data = (await res.json()) as {
        branding?: SiteBrandingSettings;
        error?: string;
      };
      if (!res.ok || !data.branding) {
        setError(data.error || 'Unable to save dynamic settings.');
        return;
      }
      onBrandingUpdated(data.branding);
      setFeedback(
        'Dynamic site logo, police, survey, work order, release, towing, handover & investigation templates, sidebar & button colors, and footer settings saved and applied.'
      );
    } catch {
      setError('Network error saving dynamic settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setError('');
    setFeedback('');
    setResetting(true);
    try {
      const res = await fetch('/api/admin/branding/reset', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json()) as {
        branding?: SiteBrandingSettings;
        error?: string;
      };
      if (!res.ok || !data.branding) {
        setError(data.error || 'Unable to reset settings to defaults.');
        return;
      }
      onBrandingUpdated(data.branding);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (policeFileInputRef.current) policeFileInputRef.current.value = '';
      if (policeAttachmentInputRef.current) policeAttachmentInputRef.current.value = '';
      if (prelimFileInputRef.current) prelimFileInputRef.current.value = '';
      if (workOrderFileInputRef.current) workOrderFileInputRef.current.value = '';
      if (releaseFileInputRef.current) releaseFileInputRef.current.value = '';
      if (releaseRightFileInputRef.current) releaseRightFileInputRef.current.value = '';
      if (towingFileInputRef.current) towingFileInputRef.current.value = '';
      if (towingRightFileInputRef.current) towingRightFileInputRef.current.value = '';
      if (handoverFileInputRef.current) handoverFileInputRef.current.value = '';
      if (handoverRightFileInputRef.current) handoverRightFileInputRef.current.value = '';
      if (investigationFileInputRef.current) investigationFileInputRef.current.value = '';
      if (investigationRightFileInputRef.current) investigationRightFileInputRef.current.value = '';
      if (recoveryReleaseFileInputRef.current) recoveryReleaseFileInputRef.current.value = '';
      if (recoveryReleaseRightFileInputRef.current) recoveryReleaseRightFileInputRef.current.value = '';
      if (satisfactionFileInputRef.current) satisfactionFileInputRef.current.value = '';
      if (satisfactionRightFileInputRef.current) satisfactionRightFileInputRef.current.value = '';
      if (postRepairFileInputRef.current) postRepairFileInputRef.current.value = '';
      if (postRepairRightFileInputRef.current) postRepairRightFileInputRef.current.value = '';
      if (policyVerificationFileInputRef.current) {
        policyVerificationFileInputRef.current.value = '';
      }
      if (policyVerificationRightFileInputRef.current) {
        policyVerificationRightFileInputRef.current.value = '';
      }
      setFeedback(
        'Site logo, document headers, sidebar & button colors, and footer settings restored to MCS defaults.'
      );
    } catch {
      setError('Network error resetting dynamic settings.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Dynamic Site Logo, Sidebar &amp; Footer Settings
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Configure the official organization logo, workspace sidebar colors, navigation brand title, and public footer details persisted across the landing page and authenticated portals.
            </p>
          </div>
          {branding.updatedAt && (
            <span className="font-mono text-xs tabular-nums text-slate-500">
              Last updated: {branding.updatedAt}
              {branding.updatedBy ? ` by ${branding.updatedBy}` : ''}
            </span>
          )}
        </div>

        {/* Logo Configuration + Live Preview */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h4 className="text-sm font-semibold text-slate-900">
              1. Header &amp; Portal Logo
            </h4>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                <ImagePlus className="h-4 w-4 text-[#0d1b2a]" />
                Upload Logo (PNG / JPG / WebP, max 1.5 MB)
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoFileChange}
                  className="sr-only"
                />
              </label>

              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoDataUrl('');
                    setLogoPreviewFailed(false);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#0d1b2a]" />
                  Remove Logo
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Or Logo Image URL (https:// or /src/assets/...)
              </label>
              <input
                type="text"
                value={logoDataUrl.startsWith('data:') ? '' : logoDataUrl}
                placeholder={
                  logoDataUrl.startsWith('data:')
                    ? 'Uploaded image file active (clear or type an https:// URL to replace)'
                    : 'https://example.com/logo.png'
                }
                onChange={(e) => {
                  setLogoDataUrl(e.target.value);
                  setLogoPreviewFailed(false);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Organization Name *
                </label>
                <input
                  type="text"
                  required
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Company Name (Amharic)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={organizationNameAmharic}
                  onChange={(e) => setOrganizationNameAmharic(e.target.value)}
                  placeholder="e.g. የኢትዮጵያ መድን ድርጅት"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Navbar Short Name *
                </label>
                <input
                  type="text"
                  required
                  value={organizationShortName}
                  onChange={(e) => setOrganizationShortName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  ID / Reference Prefix *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={11}
                  placeholder="EIC-"
                  value={idPrefix}
                  onChange={(e) =>
                    setIdPrefix(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '')
                    )
                  }
                  onBlur={() => {
                    const body = idPrefix.trim().toUpperCase().replace(/-+$/, '');
                    setIdPrefix(body ? `${body}-` : 'EIC-');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Logo Alt Text
                </label>
                <input
                  type="text"
                  value={logoAlt}
                  onChange={(e) => setLogoAlt(e.target.value)}
                  placeholder="MCS logo"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Live Header, Sidebar & Footer Preview */}
          <div className="lg:col-span-5">
            <h4 className="text-sm font-semibold text-slate-900">
              Live Header, Sidebar &amp; Footer Preview
            </h4>
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {/* Navbar Preview */}
              <div className="border-b border-slate-200 bg-white px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Navbar Lockup
                </p>
                <div className="mt-2 flex items-center gap-2.5">
                  {logoDataUrl && !logoPreviewFailed ? (
                    <img
                      src={logoDataUrl}
                      alt={logoAlt || organizationShortName}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoPreviewFailed(true)}
                      className="h-7 w-auto max-w-[120px] object-contain shrink-0"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <span className="block font-display text-base font-bold tracking-tight text-slate-900 truncate">
                      {organizationShortName || 'MCS'}
                    </span>
                    {organizationNameAmharic.trim() && (
                      <span className="block text-[11px] font-semibold text-slate-600 truncate">
                        {organizationNameAmharic.trim()}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Sidebar Preview */}
              <div className="border-b border-slate-200 bg-[var(--mcms-sidebar-preview-bg)] p-4 text-[var(--mcms-sidebar-preview-text)] transition-colors">
                <p className="text-[11px] font-medium uppercase tracking-wider opacity-70">
                  Sidebar Menu Preview
                </p>
                <div className="mt-2 space-y-1">
                  <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium opacity-90">
                    <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                    <span>Role Dashboard</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium opacity-95">
                    <span className="flex items-center gap-2">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>System Administrator</span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 rotate-180 opacity-70" />
                  </div>
                  <div className="pl-3">
                    <div className="flex items-center gap-2 rounded-lg bg-[var(--mcms-btn-preview-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--mcms-btn-preview-text)]">
                      <Users className="h-3.5 w-3.5 shrink-0" />
                      <span>Staff Registration</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Primary Button Preview */}
              <div className="border-b border-slate-200 bg-white px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Primary Button
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-preview-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mcms-btn-preview-text)]">
                    <Save className="h-3.5 w-3.5" />
                    Primary Action
                  </span>
                  <span className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
                    Secondary Action
                  </span>
                </div>
              </div>

              {/* Footer Preview */}
              <div className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Public Footer
                </p>
                <div className="mt-2 flex items-start gap-3">
                  {logoDataUrl && !logoPreviewFailed ? (
                    <img
                      src={logoDataUrl}
                      alt={logoAlt || footerHeadline}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoPreviewFailed(true)}
                      className="h-8 w-auto max-w-[120px] object-contain shrink-0"
                    />
                  ) : null}
                  <div className="min-w-0">
                    {organizationNameAmharic.trim() && (
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {organizationNameAmharic.trim()}
                      </p>
                    )}
                    <p className="font-display text-sm font-bold text-slate-900 truncate">
                      {footerHeadline || 'MCS'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 break-words">
                      {footerContactLine || 'Head Office contact line'}
                    </p>
                    <p className="mt-2 text-xs text-slate-500 break-words">
                      {footerCopyright || '© 2026 MCS.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Police Report Header & Logo */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  2. Police Report Letterhead &amp; Template (Amharic Titles &amp; Logo)
                </h4>
                <p className="mt-0.5 text-xs text-slate-600">
                  Configure the official letterhead logo, Organization Amharic Title, and template wording displayed on Traffic Police Report Request letters.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                  <ImagePlus className="h-4 w-4 text-[#0d1b2a]" />
                  Upload Letterhead Logo (PNG / JPG / WebP, max 1.5 MB)
                  <input
                    ref={policeFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePoliceLogoFileChange}
                    className="sr-only"
                  />
                </label>

                {policeReportLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPoliceReportLogoDataUrl('');
                      setPoliceLogoPreviewFailed(false);
                      if (policeFileInputRef.current) {
                        policeFileInputRef.current.value = '';
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    Remove Letterhead Logo
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Or Letterhead Logo URL (https:// or /src/assets/...)
                </label>
                <input
                  type="text"
                  value={
                    policeReportLogoDataUrl.startsWith('data:')
                      ? ''
                      : policeReportLogoDataUrl
                  }
                  placeholder={
                    policeReportLogoDataUrl.startsWith('data:')
                      ? 'Uploaded letterhead image active (remove or paste https:// URL to replace)'
                      : 'Leave blank to use Portal Logo, or paste https://example.com/letterhead-logo.png'
                  }
                  onChange={(e) => {
                    setPoliceReportLogoDataUrl(e.target.value);
                    setPoliceLogoPreviewFailed(false);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Logo Layout
                  </label>
                  <select
                    value={policeReportLogoLayout}
                    onChange={(e) =>
                      setPoliceReportLogoLayout(
                        e.target.value === 'banner' ? 'banner' : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">
                      Standard Letterhead (Logo + Title + Seal)
                    </option>
                    <option value="banner">
                      Full-Width Header Banner Logo
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Title (Police Report Letterhead)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policeReportHeaderAmharic}
                    onChange={(e) => setPoliceReportHeaderAmharic(e.target.value)}
                    placeholder="e.g. የኢትዮጵያ መድን ድርጅት"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default District / Branch Header (Amharic)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policeReportDistrictAmharic}
                    onChange={(e) =>
                      setPoliceReportDistrictAmharic(e.target.value)
                    }
                    placeholder="Defaults to Claim Branch (e.g. ምስራቅ አዲስ ዲስትሪክት)"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Police Report Title in Amharic *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policeReportTitleAmharic}
                    onChange={(e) => setPoliceReportTitleAmharic(e.target.value)}
                    placeholder="የትራፊክ ፖሊስ ሪፖርት መጠየቂያ ደብዳቤ"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header English Title (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policeReportHeaderTitle}
                    onChange={(e) => setPoliceReportHeaderTitle(e.target.value)}
                    placeholder={organizationName || 'Defaults to Organization Name'}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Subtitle / Contact (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={policeReportHeaderSubtitle}
                    onChange={(e) => setPoliceReportHeaderSubtitle(e.target.value)}
                    placeholder="e.g. Motor Claims Directorate · Tel: +251 11 ..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Police Department (ለ ...)
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={policeReportDefaultDepartment}
                    onChange={(e) => setPoliceReportDefaultDepartment(e.target.value)}
                    placeholder={DEFAULT_POLICE_DEPARTMENT}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default City / Location
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={policeReportDefaultCity}
                    onChange={(e) => setPoliceReportDefaultCity(e.target.value)}
                    placeholder={DEFAULT_POLICE_CITY}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Police Report Subject Line (ጉዳዩ፡-)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={policeReportSubjectAmharic}
                    onChange={(e) => setPoliceReportSubjectAmharic(e.target.value)}
                    placeholder={DEFAULT_POLICE_SUBJECT_AMHARIC}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Closing Salutation
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={policeReportClosingText}
                    onChange={(e) => setPoliceReportClosingText(e.target.value)}
                    placeholder={DEFAULT_POLICE_CLOSING}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Letter Body Paragraph 1 (Amharic Template)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={policeReportBodyParagraph1}
                    onChange={(e) => setPoliceReportBodyParagraph1(e.target.value)}
                    placeholder={DEFAULT_POLICE_BODY_1}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Supported placeholders: <code className="font-mono">{'{{plateNumber}}'}</code> and <code className="font-mono">{'{{accidentDate}}'}</code>
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Letter Body Paragraph 2 (Closing Request)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={policeReportBodyParagraph2}
                    onChange={(e) => setPoliceReportBodyParagraph2(e.target.value)}
                    placeholder={DEFAULT_POLICE_BODY_2}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Attachment Line Note (አባሪ፡)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={policeReportAttachmentNote}
                    onChange={(e) => setPoliceReportAttachmentNote(e.target.value)}
                    placeholder={DEFAULT_POLICE_ATTACHMENT_NOTE}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Investigation Form Title (Pages 2–3)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policeReportFormTitleAmharic}
                    onChange={(e) =>
                      setPoliceReportFormTitleAmharic(e.target.value)
                    }
                    placeholder={DEFAULT_POLICE_FORM_TITLE_AMHARIC}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Request Date Format (ቀን)
                  </label>
                  <select
                    value={policeReportRequestDateFormat}
                    onChange={(e) =>
                      setPoliceReportRequestDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'both')
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="both">Both (GC &amp; EC) — Default</option>
                    <option value="ec">Ethiopian Calendar Only (EC)</option>
                    <option value="gc">Gregorian Calendar Only (GC)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Accident Date Format (የአደጋው ቀን)
                  </label>
                  <select
                    value={policeReportAccidentDateFormat}
                    onChange={(e) =>
                      setPoliceReportAccidentDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'both')
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="both">Both (GC &amp; EC) — Default</option>
                    <option value="ec">Ethiopian Calendar Only (EC)</option>
                    <option value="gc">Gregorian Calendar Only (GC)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Traffic Police Department Presets (One per line)
                  </label>
                  <textarea
                    rows={3}
                    value={policeReportDepartmentsText}
                    onChange={(e) => setPoliceReportDepartmentsText(e.target.value)}
                    placeholder={DEFAULT_POLICE_DEPARTMENTS.slice(0, 4).join('\n')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Quick suggestions shown to claim officers when preparing Police Report Request letters.
                  </p>
                </div>

                <div className="sm:col-span-2 space-y-2.5">
                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePoliceInvestigationForm}
                      onChange={(e) =>
                        setIncludePoliceInvestigationForm(e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Include Attached Form / Template Pages with Cover Letter (Pages 2+)
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Appends either the built-in 2-page 16-question form or your uploaded attachment PDF/image after the cover letter when printing or downloading Police Report Requests.
                      </span>
                    </span>
                  </label>

                  {includePoliceInvestigationForm && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Police Report Attachment Source (Pages 2+)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Choose the built-in 2-page Traffic Accident Investigation Questionnaire or upload your own official PDF/image template to merge into every Police Report packet.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                            policeReportAttachmentSource === 'builtin_form'
                              ? 'border-emerald-800 bg-emerald-50/60 text-slate-900'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="radio"
                            name="police-attachment-source"
                            value="builtin_form"
                            checked={policeReportAttachmentSource === 'builtin_form'}
                            onChange={() =>
                              setPoliceReportAttachmentSource('builtin_form')
                            }
                            className="mt-0.5 text-emerald-800 focus:ring-emerald-800"
                          />
                          <span>
                            <span className="font-semibold block">
                              Built-in 2-Page Form
                            </span>
                            <span className="text-[11px] text-slate-600">
                              16-question Amharic form (Pages 2–3)
                            </span>
                          </span>
                        </label>

                        <label
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                            policeReportAttachmentSource === 'uploaded_file'
                              ? 'border-emerald-800 bg-emerald-50/60 text-slate-900'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="radio"
                            name="police-attachment-source"
                            value="uploaded_file"
                            checked={
                              policeReportAttachmentSource === 'uploaded_file'
                            }
                            onChange={() =>
                              setPoliceReportAttachmentSource('uploaded_file')
                            }
                            className="mt-0.5 text-emerald-800 focus:ring-emerald-800"
                          />
                          <span>
                            <span className="font-semibold block">
                              Uploaded Attachment File
                            </span>
                            <span className="text-[11px] text-slate-600">
                              Custom PDF or image merged as Pages 2+
                            </span>
                          </span>
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0">
                          <FileUp className="h-3.5 w-3.5 text-[#0d1b2a]" />
                          {policeReportAttachmentFile
                            ? 'Replace Attachment File (PDF / Image, max 5 MB)'
                            : 'Upload Attachment File (PDF / Image, max 5 MB)'}
                          <input
                            ref={policeAttachmentInputRef}
                            type="file"
                            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                            onChange={handlePoliceAttachmentFileChange}
                            className="sr-only"
                          />
                        </label>

                        {policeReportAttachmentFile && (
                          <button
                            type="button"
                            onClick={() => {
                              setPoliceReportAttachmentFile(undefined);
                              if (policeReportAttachmentSource === 'uploaded_file') {
                                setPoliceReportAttachmentSource('builtin_form');
                              }
                              if (policeAttachmentInputRef.current) {
                                policeAttachmentInputRef.current.value = '';
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove Attachment
                          </button>
                        )}
                      </div>

                      {policeReportAttachmentFile ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="h-4 w-4 text-emerald-900 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {policeReportAttachmentFile.name}
                              </p>
                              <p className="font-mono text-[11px] text-slate-600">
                                {policeReportAttachmentFile.mimeType} ·{' '}
                                {(policeReportAttachmentFile.size / 1024).toFixed(1)} KB
                              </p>
                            </div>
                          </div>
                          <a
                            href={policeReportAttachmentFile.dataUrl}
                            download={policeReportAttachmentFile.name}
                            className="font-medium text-emerald-900 underline hover:text-emerald-700 whitespace-nowrap shrink-0"
                          >
                            Download File
                          </a>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          No custom attachment file uploaded yet. Upload any multi-page PDF or scanned form image up to 5 MB.
                        </p>
                      )}
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requirePoliceReportBeforeAssessment}
                      onChange={(e) =>
                        setRequirePoliceReportBeforeAssessment(e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Require attached Traffic Police Report before Damage Assessment Request
                      </span>
                      <span className="text-[11px] text-slate-600">
                        When enabled, Claim Adjusters must upload and verify the received Traffic Police Report before submitting a Damage Assessment Request.
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Live Police Report & Non-Dealer Work Order Header Preview */}
            <div className="lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  Live Full Template Preview
                </h4>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium">
                  {(
                    [
                      ['page1', 'Page 1'],
                      ['page2', 'Page 2 (1–8)'],
                      ['page3', 'Page 3 (9–16)'],
                      ['reference', 'Design PDF'],
                    ] as const
                  ).map(([tabKey, tabLabel]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setPolicePreviewTab(tabKey)}
                      className={`rounded-md px-2 py-1 transition-colors whitespace-nowrap ${
                        policePreviewTab === tabKey
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tabLabel}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
                {(() => {
                  const previewLogo =
                    (policeReportLogoDataUrl && !policeLogoPreviewFailed
                      ? policeReportLogoDataUrl
                      : '') ||
                    (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');
                  const previewTitle =
                    policeReportHeaderTitle.trim() || organizationName || 'MCS';
                  const previewAmharic =
                    policeReportHeaderAmharic.trim() ||
                    organizationNameAmharic.trim();
                  const previewSubtitle = policeReportHeaderSubtitle.trim();

                  if (policeReportLogoLayout === 'banner' && previewLogo) {
                    return (
                      <div className="border-b-2 border-slate-500 pb-3 text-center">
                        <img
                          src={previewLogo}
                          alt={`${previewTitle} Police Report Header`}
                          referrerPolicy="no-referrer"
                          onError={() => {
                            if (policeReportLogoDataUrl) {
                              setPoliceLogoPreviewFailed(true);
                            } else {
                              setLogoPreviewFailed(true);
                            }
                          }}
                          className="mx-auto max-h-20 w-full object-contain"
                        />
                        {previewSubtitle && (
                          <p className="mt-1.5 text-[11px] text-slate-600">
                            {previewSubtitle}
                          </p>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div className="flex items-center justify-between gap-3 border-b-2 border-slate-500 pb-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center">
                        {previewLogo ? (
                          <img
                            src={previewLogo}
                            alt={`${previewTitle} Logo`}
                            referrerPolicy="no-referrer"
                            onError={() => {
                              if (policeReportLogoDataUrl) {
                                setPoliceLogoPreviewFailed(true);
                              } else {
                                setLogoPreviewFailed(true);
                              }
                            }}
                            className="h-11 w-11 object-contain"
                          />
                        ) : (
                          <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-slate-400 font-serif text-[10px] font-bold text-slate-600">
                            {(organizationShortName || 'MCS').slice(0, 6)}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 text-center">
                        {previewAmharic && previewAmharic !== previewTitle && (
                          <p className="truncate text-sm font-bold text-slate-600">
                            {previewAmharic}
                          </p>
                        )}
                        <p className="truncate font-serif text-sm font-bold text-slate-700">
                          {previewTitle}
                        </p>
                        {policeReportDistrictAmharic.trim() && (
                          <p className="truncate text-xs font-semibold text-slate-700">
                            {policeReportDistrictAmharic.trim()}
                          </p>
                        )}
                        {previewSubtitle && (
                          <p className="mt-0.5 truncate text-[10px] text-slate-500">
                            {previewSubtitle}
                          </p>
                        )}
                      </div>
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-slate-400 font-serif text-[9px] font-bold text-slate-600">
                          SEAL
                        </div>
                      </div>
                    </div>
                  );
                })()}
                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  {policePreviewTab === 'reference' ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-700">
                          Reference 3-Page Police Report Design
                        </span>
                        <a
                          href="/assets/aistudio/Police_report_new__1__5760f2b6.pdf"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-emerald-800 underline hover:text-emerald-950"
                        >
                          Open Full PDF
                        </a>
                      </div>
                      <iframe
                        title="Reference Police Report Template PDF"
                        src="/assets/aistudio/Police_report_new__1__5760f2b6.pdf"
                        className="h-[360px] w-full rounded border border-slate-300 bg-white"
                      />
                    </div>
                  ) : policePreviewTab === 'page2' ? (
                    policeReportAttachmentSource === 'uploaded_file' &&
                    policeReportAttachmentFile?.dataUrl ? (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-slate-800">
                          Attached File Preview: {policeReportAttachmentFile.name}
                        </p>
                        {policeReportAttachmentFile.mimeType === 'application/pdf' ||
                        policeReportAttachmentFile.dataUrl.startsWith(
                          'data:application/pdf'
                        ) ? (
                          <iframe
                            title="Uploaded Police Report Attachment Preview"
                            src={policeReportAttachmentFile.dataUrl}
                            className="h-[340px] w-full rounded border border-slate-300 bg-white"
                          />
                        ) : (
                          <img
                            src={policeReportAttachmentFile.dataUrl}
                            alt={policeReportAttachmentFile.name}
                            className="max-h-[340px] w-full rounded border border-slate-300 bg-white object-contain"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1.5 text-[11px] text-slate-800">
                        <p className="text-center font-bold underline text-slate-900">
                          {policeReportFormTitleAmharic.trim() ||
                            DEFAULT_POLICE_FORM_TITLE_AMHARIC}
                        </p>
                        <p className="text-[10px] text-slate-500 text-center">
                          Page 2 · Questionnaire Items 1–8
                        </p>
                        <ul className="space-y-1 border-t border-slate-200 pt-2 leading-snug">
                          <li>1. የደንበኛችሁ ተሽከርካሪ የሠሌዳ ቁጥር ............</li>
                          <li>2. የአደጋው ቦታ ............</li>
                          <li>3. የአደጋው ቀንና ሰዓት ............</li>
                          <li>4. የደንበኛችሁ ተሽከርካሪ ሹፌር ስም (4.1–4.3) ............</li>
                          <li>5. አደጋው ሊደርስ የቻለበት ዋና ምክንያት (መንስኤ) ............</li>
                          <li>6. ከደንበኛችሁ ተሽከርካሪ ጋር የተጋጨው (6.1–6.4.1) ............</li>
                          <li>7. በአደጋው ጊዜ አሳፍሮት የነበረው የሰው ብዛት ............</li>
                          <li>8. የጭነት ዓይነት እና መጠን ............</li>
                        </ul>
                      </div>
                    )
                  ) : policePreviewTab === 'page3' ? (
                    policeReportAttachmentSource === 'uploaded_file' &&
                    policeReportAttachmentFile?.dataUrl ? (
                      <div className="space-y-2 text-[11px] text-slate-700">
                        <p className="font-semibold text-slate-900">
                          Custom Attachment Active
                        </p>
                        <p>
                          Your uploaded file{' '}
                          <span className="font-mono font-semibold">
                            {policeReportAttachmentFile.name}
                          </span>{' '}
                          will replace the built-in 2-page questionnaire when generating Police Report packets.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1.5 text-[11px] text-slate-800">
                        <p className="text-center font-bold underline text-slate-900">
                          {policeReportFormTitleAmharic.trim() ||
                            DEFAULT_POLICE_FORM_TITLE_AMHARIC}
                        </p>
                        <p className="text-[10px] text-slate-500 text-center">
                          Page 3 · Questionnaire Items 9–16
                        </p>
                        <ul className="space-y-1 border-t border-slate-200 pt-2 leading-snug">
                          <li>9. በግጭቱ ምክንያት የሞተ ሰው ካለ (5 rows) ............</li>
                          <li>10. የአካል ጉዳት የደረሰባቸው ሰዎች ካሉ (5 rows) ............</li>
                          <li>11. በንብረት ላይ የደረሰ ጉዳት ካለ (11.1–11.2) ............</li>
                          <li>12. የቴክኒክ ምርመራ ውጤት (የቴክኒክ ብቃት) ............</li>
                          <li>13. በጥፋተኝነት የተመዘገበው እና ስለመቀጣታቸው ............</li>
                          <li>14. ጉዳዩ የሚገኝበት ደረጃ ............</li>
                          <li>15. ምርመራን የያዘው መርማሪ ስምና አድራሻ ............</li>
                          <li>16. ተጨማሪ ማብራሪያ (መረጃ) ካለ ............</li>
                        </ul>
                      </div>
                    )
                  ) : (
                    <>
                      <div className="text-center">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                          Police Report Title (AM)
                        </p>
                        <p className="text-xs font-bold text-slate-900">
                          {policeReportTitleAmharic.trim() ||
                            DEFAULT_POLICE_TITLE_AMHARIC}
                        </p>
                      </div>
                      <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-800 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold">
                            ለ{' '}
                            {policeReportDefaultDepartment.trim() ||
                              DEFAULT_POLICE_DEPARTMENT}{' '}
                            ({policeReportDefaultCity.trim() || DEFAULT_POLICE_CITY})
                          </p>
                          <p className="font-mono text-[10px] font-semibold text-slate-700">
                            ቀን{' '}
                            {formatDateByPreference(
                              '2026-04-12',
                              policeReportRequestDateFormat,
                              { compact: true, amharicEc: true }
                            )}
                          </p>
                        </div>
                        {policeReportSubjectAmharic.trim() && (
                          <p className="text-center font-bold">
                            ጉዳዩ፡- {policeReportSubjectAmharic.trim()}
                          </p>
                        )}
                        <p className="leading-relaxed text-slate-700">
                          {(policeReportBodyParagraph1.trim() || DEFAULT_POLICE_BODY_1)
                            .replace(/\{\{plateNumber\}\}/g, '03-A71233AA')
                            .replace(
                              /\{\{accidentDate\}\}/g,
                              formatDateByPreference(
                                '2026-04-12',
                                policeReportAccidentDateFormat,
                                { compact: true, amharicEc: true }
                              )
                            )}
                        </p>
                        <p className="leading-relaxed text-slate-700">
                          {policeReportBodyParagraph2.trim() || DEFAULT_POLICE_BODY_2}
                        </p>
                        <p className="text-right font-semibold text-slate-800">
                          {policeReportClosingText.trim() || DEFAULT_POLICE_CLOSING}
                        </p>
                        {(policeReportAttachmentNote.trim() ||
                          includePoliceInvestigationForm) && (
                          <p className="border-t border-slate-200 pt-1.5 font-semibold text-slate-800">
                            {policeReportAttachmentNote.trim() ||
                              DEFAULT_POLICE_ATTACHMENT_NOTE}
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    {!includePoliceInvestigationForm
                      ? '1-page cover letter only'
                      : policeReportAttachmentSource === 'uploaded_file' &&
                        policeReportAttachmentFile
                      ? `Cover letter + uploaded attachment (${policeReportAttachmentFile.name})`
                      : 'Full 3-page packet (cover + 16-item form)'}
                  </span>
                  <span
                    className={`font-semibold ${
                      requirePoliceReportBeforeAssessment
                        ? 'text-emerald-800'
                        : 'text-amber-800'
                    }`}
                  >
                    {requirePoliceReportBeforeAssessment
                      ? 'Mandatory before assessment'
                      : 'Optional before assessment'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Preliminary Survey Report Header Designer */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    3. Preliminary Survey Report Header Designer
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Design the letterhead, logo layout, bilingual titles, official seal, and divider styling rendered on printable Preliminary Survey Sheets and exported A4 PDFs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreliminarySurveyLogoDataUrl('');
                    setPreliminarySurveyLogoLayout('standard');
                    setPreliminarySurveyHeaderAmharic('');
                    setPreliminarySurveyHeaderTitle('');
                    setPreliminarySurveyHeaderSubtitle('');
                    setPreliminarySurveyReportTitleAmharic(
                      DEFAULT_PRELIM_SURVEY_TITLE_AMHARIC
                    );
                    setPreliminarySurveyReportTitleEnglish(
                      DEFAULT_PRELIM_SURVEY_TITLE_ENGLISH
                    );
                    setPreliminarySurveyShowDistrict(true);
                    setPreliminarySurveyShowSeal(true);
                    setPreliminarySurveyHeaderBorderColor(
                      DEFAULT_PRELIM_BORDER_COLOR
                    );
                    setPreliminarySurveyHeaderBorderStyle('double');
                    setPrelimLogoPreviewFailed(false);
                    if (prelimFileInputRef.current) {
                      prelimFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Header Fields
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                  <ImagePlus className="h-4 w-4 text-[#0d1b2a]" />
                  Upload Survey Header Logo (PNG / JPG / WebP, max 1.5 MB)
                  <input
                    ref={prelimFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePrelimLogoFileChange}
                    className="sr-only"
                  />
                </label>

                {(policeReportLogoDataUrl || logoDataUrl) &&
                  preliminarySurveyLogoDataUrl !==
                    (policeReportLogoDataUrl || logoDataUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPreliminarySurveyLogoDataUrl(
                          policeReportLogoDataUrl || logoDataUrl
                        );
                        setPrelimLogoPreviewFailed(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      Use Letterhead Logo
                    </button>
                  )}

                {preliminarySurveyLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreliminarySurveyLogoDataUrl('');
                      setPrelimLogoPreviewFailed(false);
                      if (prelimFileInputRef.current) {
                        prelimFileInputRef.current.value = '';
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    Remove Survey Logo
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Or Survey Header Logo URL (https:// or /src/assets/...)
                </label>
                <input
                  type="text"
                  value={
                    preliminarySurveyLogoDataUrl.startsWith('data:')
                      ? ''
                      : preliminarySurveyLogoDataUrl
                  }
                  placeholder={
                    preliminarySurveyLogoDataUrl.startsWith('data:')
                      ? 'Uploaded survey header image active (remove or paste https:// URL to replace)'
                      : 'Leave blank to inherit Police Letterhead / Portal Logo, or paste https://...'
                  }
                  onChange={(e) => {
                    setPreliminarySurveyLogoDataUrl(e.target.value);
                    setPrelimLogoPreviewFailed(false);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Layout Style
                  </label>
                  <select
                    value={preliminarySurveyLogoLayout}
                    onChange={(e) =>
                      setPreliminarySurveyLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">
                      Standard Letterhead (Logo + Titles + Seal)
                    </option>
                    <option value="centered">
                      Centered Emblem Header
                    </option>
                    <option value="banner">
                      Full-Width Header Banner Logo
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Divider Border Style
                  </label>
                  <select
                    value={preliminarySurveyHeaderBorderStyle}
                    onChange={(e) =>
                      setPreliminarySurveyHeaderBorderStyle(
                        e.target.value === 'solid'
                          ? 'solid'
                          : e.target.value === 'none'
                          ? 'none'
                          : 'double'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="double">Double Rule Divider</option>
                    <option value="solid">Solid Line Divider</option>
                    <option value="none">Clean (No Divider)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={preliminarySurveyHeaderAmharic}
                    onChange={(e) =>
                      setPreliminarySurveyHeaderAmharic(e.target.value)
                    }
                    placeholder={
                      organizationNameAmharic.trim() ||
                      policeReportHeaderAmharic.trim() ||
                      'Defaults to Company Name (Amharic)'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header English Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={preliminarySurveyHeaderTitle}
                    onChange={(e) =>
                      setPreliminarySurveyHeaderTitle(e.target.value)
                    }
                    placeholder={
                      organizationName || 'Defaults to Organization Name'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Header Subtitle / Directorate &amp; Contact Line (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={preliminarySurveyHeaderSubtitle}
                    onChange={(e) =>
                      setPreliminarySurveyHeaderSubtitle(e.target.value)
                    }
                    placeholder={
                      policeReportHeaderSubtitle.trim() ||
                      'e.g. Motor Claims Engineering & Survey Directorate · Tel: +251 11 ...'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Report Document Title (Amharic)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={preliminarySurveyReportTitleAmharic}
                    onChange={(e) =>
                      setPreliminarySurveyReportTitleAmharic(e.target.value)
                    }
                    placeholder={DEFAULT_PRELIM_SURVEY_TITLE_AMHARIC}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Report Document Title (English)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={preliminarySurveyReportTitleEnglish}
                    onChange={(e) =>
                      setPreliminarySurveyReportTitleEnglish(e.target.value)
                    }
                    placeholder={DEFAULT_PRELIM_SURVEY_TITLE_ENGLISH}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="prelim-header-border-color"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Header Accent &amp; Divider Color *
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRELIM_BORDER_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setPreliminarySurveyHeaderBorderColor(preset.color)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Preliminary survey header border color picker"
                      value={
                        HEX_COLOR_RE.test(
                          preliminarySurveyHeaderBorderColor.trim()
                        )
                          ? preliminarySurveyHeaderBorderColor.trim()
                          : DEFAULT_PRELIM_BORDER_COLOR
                      }
                      onChange={(e) =>
                        setPreliminarySurveyHeaderBorderColor(e.target.value)
                      }
                      className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 shrink-0"
                    />
                    <input
                      id="prelim-header-border-color"
                      type="text"
                      maxLength={7}
                      value={preliminarySurveyHeaderBorderColor}
                      onChange={(e) =>
                        setPreliminarySurveyHeaderBorderColor(e.target.value)
                      }
                      placeholder="#0f172a"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preliminarySurveyShowDistrict}
                      onChange={(e) =>
                        setPreliminarySurveyShowDistrict(e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Show Branch / District Label
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Displays the claim branch Amharic district name below organization title
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preliminarySurveyShowSeal}
                      onChange={(e) =>
                        setPreliminarySurveyShowSeal(e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Show Official Survey Seal
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Renders the circular official survey seal in Standard &amp; Centered headers
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Live Preliminary Survey Sheet Header Preview */}
            <div className="lg:col-span-5">
              {(() => {
                const resolvedLogo =
                  (preliminarySurveyLogoDataUrl && !prelimLogoPreviewFailed
                    ? preliminarySurveyLogoDataUrl
                    : '') ||
                  (policeReportLogoDataUrl && !policeLogoPreviewFailed
                    ? policeReportLogoDataUrl
                    : '') ||
                  (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');

                const sampleSheetData: PreliminarySurveySheetData = {
                  organizationAmharicName:
                    preliminarySurveyHeaderAmharic.trim() ||
                    organizationNameAmharic.trim() ||
                    policeReportHeaderAmharic.trim() ||
                    '',
                  organizationEnglishName:
                    preliminarySurveyHeaderTitle.trim() ||
                    organizationName ||
                    'MCS',
                  organizationShortName:
                    organizationShortName || organizationName || 'MCS',
                  headerSubtitle:
                    preliminarySurveyHeaderSubtitle.trim() ||
                    policeReportHeaderSubtitle.trim() ||
                    '',
                  headerLogoLayout: preliminarySurveyLogoLayout,
                  safeLogoUrl: resolvedLogo || undefined,
                  reportTitleAmharic:
                    preliminarySurveyReportTitleAmharic.trim(),
                  reportTitleEnglish:
                    preliminarySurveyReportTitleEnglish.trim(),
                  showDistrictInHeader: preliminarySurveyShowDistrict,
                  showSealInHeader: preliminarySurveyShowSeal,
                  headerBorderColor: HEX_COLOR_RE.test(
                    preliminarySurveyHeaderBorderColor.trim()
                  )
                    ? preliminarySurveyHeaderBorderColor.trim()
                    : DEFAULT_PRELIM_BORDER_COLOR,
                  headerBorderStyle: preliminarySurveyHeaderBorderStyle,
                  districtLabel: 'ደቡብ ምስራቅ ዲስትሪክት',
                  inspectionDate: '2026-04-12',
                  insuredPlateNo: '03-A71233AA',
                  vehicleType: 'Toyota Hilux Pick-Up',
                  thirdPartyPlateNo: '02-B40119AA',
                  chassisNo: 'MR0FR22G000512894',
                  claimFileNo: `${
                    (idPrefix || 'EIC-').trim() || 'EIC-'
                  }CLM-2026-0042`,
                  yearOfManufacture: '2022',
                  partsToReplace: ['Front Bumper Assembly', 'RH Headlamp'],
                  partsToRepair: ['Front Hood Panel', 'RH Fender Alignment'],
                  surveyedBy: 'Abebe Bekele',
                  surveyedBySignature: 'A. Bekele',
                  checkedBy: 'Dawit Tadesse',
                  checkedBySignature: 'D. Tadesse',
                  claimRef: 'SAMPLE-0042',
                };

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Preliminary Survey Header Preview
                      </h4>
                      <button
                        type="button"
                        disabled={downloadingSamplePrelimPdf}
                        onClick={async () => {
                          if (downloadingSamplePrelimPdf) return;
                          setDownloadingSamplePrelimPdf(true);
                          try {
                            await downloadPreliminarySurveyPdf(sampleSheetData);
                          } finally {
                            setDownloadingSamplePrelimPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3 w-3" />
                        {downloadingSamplePrelimPdf
                          ? 'Generating PDF...'
                          : 'Download Sample PDF'}
                      </button>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
                      <PreliminarySurveyHeaderBlock
                        data={sampleSheetData}
                        compact
                      />

                      <div className="mt-3 border-t border-slate-100 pt-2.5 text-[10px] text-slate-800 space-y-1.5">
                        <div className="flex justify-end">
                          <span className="font-mono">
                            ቀን፡{' '}
                            <span className="border-b border-slate-700 px-1.5">
                              {sampleSheetData.inspectionDate}
                            </span>
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                          <p className="truncate">
                            የሰሌዳ ቁጥር:{' '}
                            <span className="font-mono font-semibold">
                              {sampleSheetData.insuredPlateNo}
                            </span>
                          </p>
                          <p className="truncate">
                            የካሳ ማህደር ቁ.:{' '}
                            <span className="font-mono font-semibold">
                              {sampleSheetData.claimFileNo}
                            </span>
                          </p>
                        </div>

                        <table className="mt-1.5 w-full border-collapse border border-slate-800 text-[9px]">
                          <thead>
                            <tr className="border-b border-slate-800 bg-slate-50">
                              <th className="w-6 border-r border-slate-800 py-1 text-center">
                                ተ.ቁ
                              </th>
                              <th className="border-r-2 border-slate-800 px-1.5 py-1 text-center">
                                የሚለወጡ ዕቃዎች ዝርዝር
                              </th>
                              <th className="w-6 border-r border-slate-800 py-1 text-center">
                                ተ.ቁ
                              </th>
                              <th className="px-1.5 py-1 text-center">
                                የሚስተካከሉ ዕቃዎች ዝርዝር
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="border-b border-slate-300">
                              <td className="border-r border-slate-800 py-0.5 text-center font-mono">
                                1
                              </td>
                              <td className="border-r-2 border-slate-800 px-1.5 py-0.5">
                                Front Bumper Assembly
                              </td>
                              <td className="border-r border-slate-800 py-0.5 text-center font-mono">
                                1
                              </td>
                              <td className="px-1.5 py-0.5">
                                Front Hood Panel
                              </td>
                            </tr>
                            <tr>
                              <td className="border-r border-slate-800 py-0.5 text-center font-mono">
                                2
                              </td>
                              <td className="border-r-2 border-slate-800 px-1.5 py-0.5">
                                RH Headlamp
                              </td>
                              <td className="border-r border-slate-800 py-0.5 text-center font-mono">
                                2
                              </td>
                              <td className="px-1.5 py-0.5">
                                RH Fender Alignment
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Layout: <span className="font-medium text-slate-700 capitalize">{preliminarySurveyLogoLayout}</span> · Divider:{' '}
                          <span className="font-medium text-slate-700 capitalize">{preliminarySurveyHeaderBorderStyle}</span>
                        </span>
                        <span className="text-slate-600">
                          {preliminarySurveyLogoDataUrl
                            ? 'Custom Survey Logo'
                            : policeReportLogoDataUrl
                            ? 'Using Letterhead Logo'
                            : logoDataUrl
                            ? 'Using Portal Logo'
                            : 'Official Seal Emblem'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 4. Repair Work Order Template & Header Designer */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    4. Repair Work Order Template &amp; Header Designer (Amharic EC / English GC)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Design the letterhead, Non-Dealer &amp; Authorized Dealer bilingual titles, Amharic (EC) &amp; English (GC) body templates, repair scope table, and printable A4 PDF layout for Repair Work Orders.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWorkOrderLogoDataUrl('');
                    setWorkOrderLogoLayout('standard');
                    setWorkOrderHeaderAmharic('');
                    setWorkOrderHeaderTitle('');
                    setWorkOrderHeaderSubtitle('');
                    setWorkOrderHeaderBorderColor(
                      DEFAULT_WORK_ORDER_BORDER_COLOR
                    );
                    setWorkOrderHeaderBorderStyle('double');
                    setWorkOrderTitleAmharic(DEFAULT_WORK_ORDER_TITLE_AMHARIC);
                    setWorkOrderTitleEnglish(DEFAULT_WORK_ORDER_TITLE_ENGLISH);
                    setWorkOrderDealerTitleAmharic(
                      DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC
                    );
                    setWorkOrderDealerTitleEnglish(
                      DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH
                    );
                    setWorkOrderSubjectAmharic(
                      DEFAULT_WORK_ORDER_SUBJECT_AMHARIC
                    );
                    setWorkOrderSubjectEnglish(
                      DEFAULT_WORK_ORDER_SUBJECT_ENGLISH
                    );
                    setWorkOrderBodyAmharic(DEFAULT_WORK_ORDER_BODY_AMHARIC);
                    setWorkOrderBodyEnglish(DEFAULT_WORK_ORDER_BODY_ENGLISH);
                    setWorkOrderTermsNote(DEFAULT_WORK_ORDER_TERMS_NOTE);
                    setWorkOrderShowSeal(true);
                    setWorkOrderShowPartsTable(true);
                    setWorkOrderLogoPreviewFailed(false);
                    if (workOrderFileInputRef.current) {
                      workOrderFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Work Order Fields
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                  <ImagePlus className="h-4 w-4 text-[#0d1b2a]" />
                  Upload Work Order Logo (PNG / JPG / WebP, max 1.5 MB)
                  <input
                    ref={workOrderFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleWorkOrderLogoFileChange}
                    className="sr-only"
                  />
                </label>

                {(policeReportLogoDataUrl || logoDataUrl) &&
                  workOrderLogoDataUrl !==
                    (policeReportLogoDataUrl || logoDataUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setWorkOrderLogoDataUrl(
                          policeReportLogoDataUrl || logoDataUrl
                        );
                        setWorkOrderLogoPreviewFailed(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      Use Letterhead Logo
                    </button>
                  )}

                {workOrderLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setWorkOrderLogoDataUrl('');
                      setWorkOrderLogoPreviewFailed(false);
                      if (workOrderFileInputRef.current) {
                        workOrderFileInputRef.current.value = '';
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    Remove Work Order Logo
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Or Work Order Logo URL (https:// or /src/assets/...)
                </label>
                <input
                  type="text"
                  value={
                    workOrderLogoDataUrl.startsWith('data:')
                      ? ''
                      : workOrderLogoDataUrl
                  }
                  placeholder={
                    workOrderLogoDataUrl.startsWith('data:')
                      ? 'Uploaded work order logo active (remove or paste https:// URL to replace)'
                      : 'Leave blank to inherit Letterhead / Portal Logo, or paste https://...'
                  }
                  onChange={(e) => {
                    setWorkOrderLogoDataUrl(e.target.value);
                    setWorkOrderLogoPreviewFailed(false);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Layout Style
                  </label>
                  <select
                    value={workOrderLogoLayout}
                    onChange={(e) =>
                      setWorkOrderLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">
                      Standard Letterhead (Logo + Titles + Seal)
                    </option>
                    <option value="centered">Centered Emblem Header</option>
                    <option value="banner">
                      Full-Width Header Banner Logo
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Divider Border Style
                  </label>
                  <select
                    value={workOrderHeaderBorderStyle}
                    onChange={(e) =>
                      setWorkOrderHeaderBorderStyle(
                        e.target.value === 'solid'
                          ? 'solid'
                          : e.target.value === 'none'
                          ? 'none'
                          : 'double'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="double">Double Rule Divider</option>
                    <option value="solid">Solid Line Divider</option>
                    <option value="none">Clean (No Divider)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={workOrderHeaderAmharic}
                    onChange={(e) => setWorkOrderHeaderAmharic(e.target.value)}
                    placeholder={
                      organizationNameAmharic.trim() ||
                      policeReportHeaderAmharic.trim() ||
                      'Defaults to Company Name (Amharic)'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header English Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={workOrderHeaderTitle}
                    onChange={(e) => setWorkOrderHeaderTitle(e.target.value)}
                    placeholder={
                      organizationName || 'Defaults to Organization Name'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Header Subtitle / Directorate &amp; Contact Line (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={workOrderHeaderSubtitle}
                    onChange={(e) =>
                      setWorkOrderHeaderSubtitle(e.target.value)
                    }
                    placeholder={
                      policeReportHeaderSubtitle.trim() ||
                      'e.g. Motor Claims Management Directorate · Tel: +251 11 ...'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Non-Dealer Garage Title (Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={workOrderTitleAmharic}
                    onChange={(e) => setWorkOrderTitleAmharic(e.target.value)}
                    placeholder={DEFAULT_WORK_ORDER_TITLE_AMHARIC}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Non-Dealer Garage Title (English) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={workOrderTitleEnglish}
                    onChange={(e) => setWorkOrderTitleEnglish(e.target.value)}
                    placeholder={DEFAULT_WORK_ORDER_TITLE_ENGLISH}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Authorized Dealer Title (Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={workOrderDealerTitleAmharic}
                    onChange={(e) =>
                      setWorkOrderDealerTitleAmharic(e.target.value)
                    }
                    placeholder={DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Authorized Dealer Title (English) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={workOrderDealerTitleEnglish}
                    onChange={(e) =>
                      setWorkOrderDealerTitleEnglish(e.target.value)
                    }
                    placeholder={DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Amharic Subject Line (ጉዳዩ፡-)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={workOrderSubjectAmharic}
                    onChange={(e) => setWorkOrderSubjectAmharic(e.target.value)}
                    placeholder={DEFAULT_WORK_ORDER_SUBJECT_AMHARIC}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    English Subject Line (Subject:)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={workOrderSubjectEnglish}
                    onChange={(e) => setWorkOrderSubjectEnglish(e.target.value)}
                    placeholder={DEFAULT_WORK_ORDER_SUBJECT_ENGLISH}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Amharic Authorization Body Template (uses EC Date)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={workOrderBodyAmharic}
                    onChange={(e) => setWorkOrderBodyAmharic(e.target.value)}
                    placeholder={DEFAULT_WORK_ORDER_BODY_AMHARIC}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    English Authorization Body Template (uses GC Date)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={workOrderBodyEnglish}
                    onChange={(e) => setWorkOrderBodyEnglish(e.target.value)}
                    placeholder={DEFAULT_WORK_ORDER_BODY_ENGLISH}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Supported placeholders:{' '}
                    <code className="font-mono">{'{{ecDate}}'}</code>,{' '}
                    <code className="font-mono">{'{{gcDate}}'}</code>,{' '}
                    <code className="font-mono">{'{{plateNumber}}'}</code>,{' '}
                    <code className="font-mono">{'{{vehicleMake}}'}</code>,{' '}
                    <code className="font-mono">{'{{garageName}}'}</code>,{' '}
                    <code className="font-mono">{'{{amountETB}}'}</code>,{' '}
                    <code className="font-mono">{'{{days}}'}</code>,{' '}
                    <code className="font-mono">{'{{claimNumber}}'}</code>,{' '}
                    <code className="font-mono">{'{{insuredName}}'}</code>
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Work Order Footer Terms &amp; Instructions (Amharic / English)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={800}
                    value={workOrderTermsNote}
                    onChange={(e) => setWorkOrderTermsNote(e.target.value)}
                    placeholder={DEFAULT_WORK_ORDER_TERMS_NOTE}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="work-order-header-border-color"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Work Order Accent &amp; Divider Color *
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {WORK_ORDER_BORDER_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setWorkOrderHeaderBorderColor(preset.color)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Work order header accent color picker"
                      value={
                        HEX_COLOR_RE.test(workOrderHeaderBorderColor.trim())
                          ? workOrderHeaderBorderColor.trim()
                          : DEFAULT_WORK_ORDER_BORDER_COLOR
                      }
                      onChange={(e) =>
                        setWorkOrderHeaderBorderColor(e.target.value)
                      }
                      className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 shrink-0"
                    />
                    <input
                      id="work-order-header-border-color"
                      type="text"
                      maxLength={7}
                      value={workOrderHeaderBorderColor}
                      onChange={(e) =>
                        setWorkOrderHeaderBorderColor(e.target.value)
                      }
                      placeholder="#065f46"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={workOrderShowSeal}
                      onChange={(e) => setWorkOrderShowSeal(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Show Official Seal &amp; Watermark
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Displays the circular Work Order seal in the header and faint watermark on the letter
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={workOrderShowPartsTable}
                      onChange={(e) =>
                        setWorkOrderShowPartsTable(e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Include Approved Repair Scope Table
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Prints the itemized parts to replace &amp; repair table inside the Work Order
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Live Work Order Template Preview */}
            <div className="lg:col-span-5">
              {(() => {
                const resolvedLogo =
                  (workOrderLogoDataUrl && !workOrderLogoPreviewFailed
                    ? workOrderLogoDataUrl
                    : '') ||
                  (policeReportLogoDataUrl && !policeLogoPreviewFailed
                    ? policeReportLogoDataUrl
                    : '') ||
                  (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');

                const sampleDateGc = '2026-04-12';
                const sampleEcDate = formatDateByPreference(sampleDateGc, 'ec', {
                  amharicEc: true,
                  fallback: sampleDateGc,
                });
                const sampleGcDate = formatDateByPreference(sampleDateGc, 'gc', {
                  fallback: sampleDateGc,
                });
                const safeAccentColor = HEX_COLOR_RE.test(
                  workOrderHeaderBorderColor.trim()
                )
                  ? workOrderHeaderBorderColor.trim()
                  : DEFAULT_WORK_ORDER_BORDER_COLOR;

                const sampleWorkOrderData: WorkOrderSheetData = {
                  workOrderId: 'WO-SAMPLE-0042',
                  claimNumber: `${(idPrefix || 'EIC-').trim() || 'EIC-'}CLM-2026-0042`,
                  referenceNumber: `${(idPrefix || 'EIC-').trim() || 'EIC-'}2026-0042`,
                  organizationAmharicName:
                    workOrderHeaderAmharic.trim() ||
                    organizationNameAmharic.trim() ||
                    policeReportHeaderAmharic.trim() ||
                    '',
                  organizationEnglishName:
                    workOrderHeaderTitle.trim() ||
                    organizationName ||
                    'MCS',
                  organizationShortName:
                    organizationShortName || organizationName || 'MCS',
                  headerSubtitle:
                    workOrderHeaderSubtitle.trim() ||
                    policeReportHeaderSubtitle.trim() ||
                    '',
                  headerLogoLayout: workOrderLogoLayout,
                  headerBorderColor: safeAccentColor,
                  headerBorderStyle: workOrderHeaderBorderStyle,
                  showSealInHeader: workOrderShowSeal,
                  showPartsTable: workOrderShowPartsTable,
                  safeLogoUrl: resolvedLogo || undefined,
                  isDealerGarage: workOrderPreviewDealerMode,
                  garageSource: 'bidder',
                  selectedByClient: false,
                  workOrderTitleAmharic: workOrderPreviewDealerMode
                    ? workOrderDealerTitleAmharic.trim() ||
                      DEFAULT_WORK_ORDER_DEALER_TITLE_AMHARIC
                    : workOrderTitleAmharic.trim() ||
                      DEFAULT_WORK_ORDER_TITLE_AMHARIC,
                  workOrderSubtitleEnglish: workOrderPreviewDealerMode
                    ? workOrderDealerTitleEnglish.trim() ||
                      DEFAULT_WORK_ORDER_DEALER_TITLE_ENGLISH
                    : workOrderTitleEnglish.trim() ||
                      DEFAULT_WORK_ORDER_TITLE_ENGLISH,
                  subjectAmharic:
                    workOrderSubjectAmharic.trim() ||
                    DEFAULT_WORK_ORDER_SUBJECT_AMHARIC,
                  subjectEnglish:
                    workOrderSubjectEnglish.trim() ||
                    DEFAULT_WORK_ORDER_SUBJECT_ENGLISH,
                  bodyTemplateAmharic:
                    workOrderBodyAmharic.trim() ||
                    DEFAULT_WORK_ORDER_BODY_AMHARIC,
                  bodyTemplateEnglish:
                    workOrderBodyEnglish.trim() ||
                    DEFAULT_WORK_ORDER_BODY_ENGLISH,
                  termsNote: workOrderTermsNote.trim(),
                  garageName: workOrderPreviewDealerMode
                    ? 'MOENCO Authorized Dealer Garage'
                    : 'AutoCare Ethiopia Garage',
                  garageLocation: 'Addis Ababa, Bole Sub-City',
                  garagePhone: '+251 11 662 0000',
                  branchName: 'Head Office Motor Branch',
                  commencementDate: sampleDateGc,
                  expectedCompletionDays: 12,
                  authorizedAmountETB: 48500,
                  partsCostETB: 32000,
                  laborCostETB: 16500,
                  status: 'Approved',
                  insuredName: 'Abebe Kebede',
                  plateNumber: '03-A71233AA',
                  vehicleMake: 'Toyota Corolla',
                  vehicleYear: '2022',
                  chassisNo: 'MR0FR22G000512894',
                  repairNotes: 'Use genuine OEM parts and confirm paint match.',
                  partsToReplace: ['Front Bumper Assembly', 'RH Headlamp'],
                  partsToRepair: ['Front Hood Panel', 'RH Fender Alignment'],
                  preparedByName: 'Mekdes Alemu',
                  approvedByName: 'Yenatfanta Alemayehu',
                };

                const tokens = {
                  ecDate: `${sampleEcDate} (EC)`,
                  gcDate: sampleGcDate,
                  plateNumber: sampleWorkOrderData.plateNumber,
                  vehicleMake: sampleWorkOrderData.vehicleMake,
                  garageName: sampleWorkOrderData.garageName,
                  amountETB: sampleWorkOrderData.authorizedAmountETB.toLocaleString(),
                  days: String(sampleWorkOrderData.expectedCompletionDays),
                  claimNumber: sampleWorkOrderData.claimNumber,
                  insuredName: sampleWorkOrderData.insuredName,
                };

                const previewBodyAmharic = renderWorkOrderTemplateText(
                  sampleWorkOrderData.bodyTemplateAmharic,
                  tokens
                );
                const previewBodyEnglish = renderWorkOrderTemplateText(
                  sampleWorkOrderData.bodyTemplateEnglish,
                  tokens
                );

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Bilingual Work Order Preview
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium">
                          <button
                            type="button"
                            onClick={() => setWorkOrderPreviewDealerMode(false)}
                            className={`rounded-md px-2 py-0.5 transition-colors whitespace-nowrap ${
                              !workOrderPreviewDealerMode
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Non-Dealer
                          </button>
                          <button
                            type="button"
                            onClick={() => setWorkOrderPreviewDealerMode(true)}
                            className={`rounded-md px-2 py-0.5 transition-colors whitespace-nowrap ${
                              workOrderPreviewDealerMode
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Authorized Dealer
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingSampleWorkOrderPdf}
                          onClick={async () => {
                            if (downloadingSampleWorkOrderPdf) return;
                            setDownloadingSampleWorkOrderPdf(true);
                            try {
                              await downloadWorkOrderPdf(sampleWorkOrderData);
                            } finally {
                              setDownloadingSampleWorkOrderPdf(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Download className="h-3 w-3" />
                          {downloadingSampleWorkOrderPdf
                            ? 'Generating PDF...'
                            : 'Download Sample PDF'}
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                      <WorkOrderHeaderBlock data={sampleWorkOrderData} compact />

                      <div className="grid grid-cols-2 gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[10px] text-slate-800">
                        <div className="space-y-0.5 border-r border-slate-200 pr-2">
                          <p className="font-semibold truncate">
                            ለ፡ {sampleWorkOrderData.garageName}
                          </p>
                          <p className="font-mono font-bold">
                            ቀን (EC):{' '}
                            <span style={{ color: safeAccentColor }}>
                              {sampleEcDate} (EC)
                            </span>
                          </p>
                        </div>
                        <div className="space-y-0.5 pl-1">
                          <p className="font-semibold truncate">
                            To: {sampleWorkOrderData.garageName}
                          </p>
                          <p className="font-mono font-bold">
                            Date (GC):{' '}
                            <span style={{ color: safeAccentColor }}>
                              {sampleGcDate}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="rounded border border-slate-200 bg-white p-2.5 text-[10.5px] space-y-1">
                        <p className="font-bold text-slate-900">
                          ጉዳዩ፡- {sampleWorkOrderData.subjectAmharic}
                        </p>
                        <p className="leading-relaxed text-slate-700">
                          {previewBodyAmharic}
                        </p>
                      </div>

                      <div className="rounded border border-slate-200 bg-white p-2.5 text-[10.5px] space-y-1">
                        <p className="font-bold text-slate-900">
                          Subject: {sampleWorkOrderData.subjectEnglish}
                        </p>
                        <p className="leading-relaxed text-slate-700">
                          {previewBodyEnglish}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-800">
                        <p className="font-mono">
                          Claim:{' '}
                          <span className="font-bold">
                            {sampleWorkOrderData.claimNumber}
                          </span>
                        </p>
                        <p className="font-mono">
                          Authorized:{' '}
                          <span className="font-bold">
                            {sampleWorkOrderData.authorizedAmountETB.toLocaleString()}{' '}
                            ETB
                          </span>
                        </p>
                      </div>

                      {workOrderShowPartsTable && (
                        <table className="w-full border-collapse border border-slate-800 text-[9px]">
                          <thead>
                            <tr className="border-b border-slate-800 bg-slate-50">
                              <th className="border-r border-slate-800 px-1.5 py-1 text-left">
                                Parts to Replace
                              </th>
                              <th className="px-1.5 py-1 text-left">
                                Parts to Repair
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="border-b border-slate-200">
                              <td className="border-r border-slate-800 px-1.5 py-0.5">
                                1. Front Bumper Assembly
                              </td>
                              <td className="px-1.5 py-0.5">
                                1. Front Hood Panel
                              </td>
                            </tr>
                            <tr>
                              <td className="border-r border-slate-800 px-1.5 py-0.5">
                                2. RH Headlamp
                              </td>
                              <td className="px-1.5 py-0.5">
                                2. RH Fender Alignment
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      )}

                      {workOrderTermsNote.trim() && (
                        <p className="rounded border border-dashed border-slate-300 bg-slate-50/60 px-2 py-1.5 text-[9.5px] leading-snug text-slate-600">
                          {workOrderTermsNote.trim()}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-3 pt-2 text-[9.5px] text-slate-700">
                        <div className="border-t border-slate-400 pt-1">
                          <p className="font-semibold">Prepared By (Adjuster)</p>
                          <p>{sampleWorkOrderData.preparedByName}</p>
                        </div>
                        <div className="border-t border-slate-400 pt-1">
                          <p className="font-semibold">Approved By (Manager)</p>
                          <p>{sampleWorkOrderData.approvedByName}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                        <span>
                          Layout:{' '}
                          <span className="font-medium capitalize text-slate-700">
                            {workOrderLogoLayout}
                          </span>{' '}
                          · Divider:{' '}
                          <span className="font-medium capitalize text-slate-700">
                            {workOrderHeaderBorderStyle}
                          </span>
                        </span>
                        <span className="text-slate-600">
                          {workOrderLogoDataUrl
                            ? 'Custom Work Order Logo'
                            : policeReportLogoDataUrl
                            ? 'Using Letterhead Logo'
                            : logoDataUrl
                            ? 'Using Portal Logo'
                            : 'Official Seal Emblem'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 5. Vehicle Release Request Letter Design (Amharic) */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    5. Vehicle Release Request Letter Design (የተጠገኑ ተሽከርካሪዎች ማስረከቢያ ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Design the letterhead emblems (left seal &amp; right anniversary emblem), district header, Amharic release title, body paragraphs, date format, and signature block for the Vehicle Release Request letter.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReleaseRequestLogoDataUrl('');
                    setReleaseRequestRightLogoDataUrl('');
                    setReleaseRequestLogoLayout('standard');
                    setReleaseRequestHeaderAmharic('');
                    setReleaseRequestDistrictAmharic('');
                    setReleaseRequestTitleLine1Amharic(
                      DEFAULT_RELEASE_TITLE_LINE_1
                    );
                    setReleaseRequestTitleLine2Amharic(
                      DEFAULT_RELEASE_TITLE_LINE_2
                    );
                    setReleaseRequestBodyParagraph1(DEFAULT_RELEASE_BODY_1);
                    setReleaseRequestBodyParagraph2(DEFAULT_RELEASE_BODY_2);
                    setReleaseRequestClosingText(DEFAULT_RELEASE_CLOSING);
                    setReleaseRequestDefaultCity(DEFAULT_RELEASE_CITY);
                    setReleaseRequestDateFormat('ec');
                    setReleaseRequestShowLogos(true);
                    setReleaseRequestShowSignatureLine(false);
                    setReleaseRequestApprovalLabel(
                      DEFAULT_RELEASE_APPROVAL_LABEL
                    );
                    setReleaseLogoPreviewFailed(false);
                    setReleaseRightLogoPreviewFailed(false);
                    if (releaseFileInputRef.current) {
                      releaseFileInputRef.current.value = '';
                    }
                    if (releaseRightFileInputRef.current) {
                      releaseRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Release Fields
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Left Organization Logo
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Left Logo
                      <input
                        ref={releaseFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleReleaseLogoFileChange}
                        className="sr-only"
                      />
                    </label>
                    {(policeReportLogoDataUrl || logoDataUrl) &&
                      releaseRequestLogoDataUrl !==
                        (policeReportLogoDataUrl || logoDataUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            setReleaseRequestLogoDataUrl(
                              policeReportLogoDataUrl || logoDataUrl
                            );
                            setReleaseLogoPreviewFailed(false);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          Use Letterhead Logo
                        </button>
                      )}
                    {releaseRequestLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setReleaseRequestLogoDataUrl('');
                          setReleaseLogoPreviewFailed(false);
                          if (releaseFileInputRef.current) {
                            releaseFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      releaseRequestLogoDataUrl.startsWith('data:')
                        ? ''
                        : releaseRequestLogoDataUrl
                    }
                    placeholder={
                      releaseRequestLogoDataUrl.startsWith('data:')
                        ? 'Uploaded left logo active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setReleaseRequestLogoDataUrl(e.target.value);
                      setReleaseLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Right Secondary Emblem (e.g. Anniversary Badge)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Right Emblem
                      <input
                        ref={releaseRightFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleReleaseRightLogoFileChange}
                        className="sr-only"
                      />
                    </label>
                    {releaseRequestRightLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setReleaseRequestRightLogoDataUrl('');
                          setReleaseRightLogoPreviewFailed(false);
                          if (releaseRightFileInputRef.current) {
                            releaseRightFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      releaseRequestRightLogoDataUrl.startsWith('data:')
                        ? ''
                        : releaseRequestRightLogoDataUrl
                    }
                    placeholder={
                      releaseRequestRightLogoDataUrl.startsWith('data:')
                        ? 'Uploaded right emblem active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setReleaseRequestRightLogoDataUrl(e.target.value);
                      setReleaseRightLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Layout Style
                  </label>
                  <select
                    value={releaseRequestLogoLayout}
                    onChange={(e) =>
                      setReleaseRequestLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">
                      Standard 3-Column (Left Logo + Center Titles + Right Emblem)
                    </option>
                    <option value="centered">Centered Emblem Header</option>
                    <option value="banner">Full-Width Header Banner Logo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Letter Date Format (ቀን)
                  </label>
                  <select
                    value={releaseRequestDateFormat}
                    onChange={(e) =>
                      setReleaseRequestDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="ec">
                      Ethiopian Calendar Numeric (DD-MM-YYYY ዓ.ም) — Default
                    </option>
                    <option value="both">Both (GC &amp; EC)</option>
                    <option value="gc">Gregorian Calendar Only (GC)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={releaseRequestHeaderAmharic}
                    onChange={(e) =>
                      setReleaseRequestHeaderAmharic(e.target.value)
                    }
                    placeholder={
                      organizationNameAmharic.trim() ||
                      policeReportHeaderAmharic.trim() ||
                      'የኢትዮጵያ መድን ድርጅት'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default District / Branch Amharic Label
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={releaseRequestDistrictAmharic}
                    onChange={(e) =>
                      setReleaseRequestDistrictAmharic(e.target.value)
                    }
                    placeholder="Defaults to Claim Branch (e.g. ደቡብ ምስራቅ ዲስትሪክት)"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Document Title Line 1 (Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={releaseRequestTitleLine1Amharic}
                    onChange={(e) =>
                      setReleaseRequestTitleLine1Amharic(e.target.value)
                    }
                    placeholder={DEFAULT_RELEASE_TITLE_LINE_1}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Document Title Line 2 (Underlined, Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={releaseRequestTitleLine2Amharic}
                    onChange={(e) =>
                      setReleaseRequestTitleLine2Amharic(e.target.value)
                    }
                    placeholder={DEFAULT_RELEASE_TITLE_LINE_2}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Addressee City (ከተማ)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={releaseRequestDefaultCity}
                    onChange={(e) =>
                      setReleaseRequestDefaultCity(e.target.value)
                    }
                    placeholder={DEFAULT_RELEASE_CITY}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Closing Salutation (መዝጊያ)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={releaseRequestClosingText}
                    onChange={(e) =>
                      setReleaseRequestClosingText(e.target.value)
                    }
                    placeholder={DEFAULT_RELEASE_CLOSING}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Body Paragraph 1 Template (Amharic)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={releaseRequestBodyParagraph1}
                    onChange={(e) =>
                      setReleaseRequestBodyParagraph1(e.target.value)
                    }
                    placeholder={DEFAULT_RELEASE_BODY_1}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Supported placeholders:{' '}
                    <code className="font-mono">{'{{plateNumber}}'}</code>,{' '}
                    <code className="font-mono">{'{{insuredName}}'}</code>,{' '}
                    <code className="font-mono">{'{{districtName}}'}</code>,{' '}
                    <code className="font-mono">{'{{claimNumber}}'}</code>,{' '}
                    <code className="font-mono">{'{{garageName}}'}</code>
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Body Paragraph 2 Template (Amharic)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={releaseRequestBodyParagraph2}
                    onChange={(e) =>
                      setReleaseRequestBodyParagraph2(e.target.value)
                    }
                    placeholder={DEFAULT_RELEASE_BODY_2}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Claim Manager Approval Stamp Label (Release from Garage)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={releaseRequestApprovalLabel}
                    onChange={(e) =>
                      setReleaseRequestApprovalLabel(e.target.value)
                    }
                    placeholder={DEFAULT_RELEASE_APPROVAL_LABEL}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Printed on the Garage Release Request letter when the Claim Manager approves the Claim Adjuster&apos;s release request.
                  </p>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={releaseRequestShowLogos}
                      onChange={(e) =>
                        setReleaseRequestShowLogos(e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Show Header Logos
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Displays the left organization seal and optional right emblem
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={releaseRequestShowSignatureLine}
                      onChange={(e) =>
                        setReleaseRequestShowSignatureLine(e.target.checked)
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span>
                      <span className="font-semibold text-slate-900 block">
                        Include Officer Signature Block
                      </span>
                      <span className="text-[11px] text-slate-600">
                        Adds a prepared-by signature line below the closing salutation
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Live Release Request Letter Preview */}
            <div className="lg:col-span-5">
              {(() => {
                const resolvedLeftLogo =
                  (releaseRequestLogoDataUrl && !releaseLogoPreviewFailed
                    ? releaseRequestLogoDataUrl
                    : '') ||
                  (policeReportLogoDataUrl && !policeLogoPreviewFailed
                    ? policeReportLogoDataUrl
                    : '') ||
                  (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');
                const resolvedRightLogo =
                  releaseRequestRightLogoDataUrl &&
                  !releaseRightLogoPreviewFailed
                    ? releaseRequestRightLogoDataUrl
                    : '';

                const sampleReleaseData: ReleaseRequestSheetData = {
                  organizationAmharicName:
                    releaseRequestHeaderAmharic.trim() ||
                    organizationNameAmharic.trim() ||
                    policeReportHeaderAmharic.trim() ||
                    'የኢትዮጵያ መድን ድርጅት',
                  organizationEnglishName: organizationName || 'MCS',
                  organizationShortName:
                    organizationShortName || organizationName || 'MCS',
                  districtAmharicName:
                    releaseRequestDistrictAmharic.trim() ||
                    'ደቡብ ምስራቅ ዲስትሪክት',
                  headerLogoLayout: releaseRequestLogoLayout,
                  safeLogoUrl: resolvedLeftLogo || undefined,
                  safeRightLogoUrl: resolvedRightLogo || undefined,
                  showLogos: releaseRequestShowLogos,
                  showSignatureLine: releaseRequestShowSignatureLine,
                  titleLine1Amharic:
                    releaseRequestTitleLine1Amharic.trim() ||
                    DEFAULT_RELEASE_TITLE_LINE_1,
                  titleLine2Amharic:
                    releaseRequestTitleLine2Amharic.trim() ||
                    DEFAULT_RELEASE_TITLE_LINE_2,
                  claimFileNo: '04063112010002626',
                  requestDate: '2026-12-01',
                  requestDateFormat: releaseRequestDateFormat,
                  garageName: 'ታምሪን ሞተርስ',
                  cityLocation:
                    releaseRequestDefaultCity.trim() || DEFAULT_RELEASE_CITY,
                  plateNumber: '2-B88956አአ',
                  insuredName: 'ሰለማዊት አለቀ',
                  bodyParagraph1:
                    releaseRequestBodyParagraph1.trim() ||
                    DEFAULT_RELEASE_BODY_1,
                  bodyParagraph2:
                    releaseRequestBodyParagraph2.trim() ||
                    DEFAULT_RELEASE_BODY_2,
                  closingText:
                    releaseRequestClosingText.trim() || DEFAULT_RELEASE_CLOSING,
                  preparedByName: 'Mekdes Alemu',
                  preparedByRole: 'Claim Adjuster',
                  approvalStatus: 'Approved',
                  approvalLabel:
                    releaseRequestApprovalLabel.trim() ||
                    DEFAULT_RELEASE_APPROVAL_LABEL,
                  approvedByName: 'Tigist Hailu',
                  approvedByRole: 'Claim Manager',
                  approvedAt: '2026-12-01',
                  branchName: 'ደቡብ ምስራቅ ዲስትሪክት',
                  claimRef: '04063112010002626',
                };

                const sampleTokens = {
                  plateNumber: sampleReleaseData.plateNumber,
                  insuredName: sampleReleaseData.insuredName,
                  districtName: sampleReleaseData.districtAmharicName,
                  claimNumber: sampleReleaseData.claimFileNo,
                  garageName: sampleReleaseData.garageName,
                };

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Release Letter Preview
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium">
                          <button
                            type="button"
                            onClick={() => setReleasePreviewTab('letter')}
                            className={`rounded-md px-2 py-0.5 transition-colors whitespace-nowrap ${
                              releasePreviewTab === 'letter'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Live Letter
                          </button>
                          <button
                            type="button"
                            onClick={() => setReleasePreviewTab('reference')}
                            className={`rounded-md px-2 py-0.5 transition-colors whitespace-nowrap ${
                              releasePreviewTab === 'reference'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Reference Design
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingSampleReleasePdf}
                          onClick={async () => {
                            if (downloadingSampleReleasePdf) return;
                            setDownloadingSampleReleasePdf(true);
                            try {
                              await downloadReleaseRequestPdf(sampleReleaseData);
                            } finally {
                              setDownloadingSampleReleasePdf(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Download className="h-3 w-3" />
                          {downloadingSampleReleasePdf
                            ? 'Generating PDF...'
                            : 'Download Sample PDF'}
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                      {releasePreviewTab === 'reference' ? (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-slate-700">
                            Reference Release Request Design
                          </p>
                          <img
                            src="/assets/aistudio/image_7857003c.png"
                            alt="Reference Vehicle Release Request Letter Design"
                            className="w-full rounded border border-slate-200 bg-white object-contain"
                          />
                        </div>
                      ) : (
                        <>
                          <ReleaseRequestHeaderBlock
                            data={sampleReleaseData}
                            compact
                          />

                          <div className="pt-2 text-center">
                            <p className="text-xs font-bold text-slate-900">
                              {sampleReleaseData.titleLine1Amharic}
                            </p>
                            <p className="mt-1">
                              <span className="inline-block border-b border-slate-900 px-1 text-xs font-bold text-slate-900">
                                {sampleReleaseData.titleLine2Amharic}
                              </span>
                            </p>
                          </div>

                          <div className="pr-4 text-center text-[11px] font-bold text-slate-900">
                            ቀን፡{' '}
                            <span className="font-mono">
                              {formatReleaseDateDisplay(
                                sampleReleaseData.requestDate,
                                sampleReleaseData.requestDateFormat
                              )}
                            </span>
                          </div>

                          <div className="text-right text-[11px] font-bold text-slate-900">
                            የካሣ ማ.ቁጥር:-{' '}
                            <span className="border-b border-slate-900 px-0.5 font-mono">
                              {sampleReleaseData.claimFileNo}
                            </span>
                          </div>

                          <div className="space-y-0.5 pt-1 text-[11px] font-bold text-slate-900">
                            <p>
                              <span className="border-b border-slate-900 px-0.5">
                                ለ {sampleReleaseData.garageName}
                              </span>
                            </p>
                            <p>{sampleReleaseData.cityLocation}</p>
                          </div>

                          <div className="space-y-2 pt-1 text-[10.5px] leading-relaxed text-slate-900">
                            <p>
                              {renderReleaseBodyParagraph1Jsx(
                                sampleReleaseData.bodyParagraph1,
                                sampleTokens
                              )}
                            </p>
                            <p>
                              {renderPlainReleaseParagraph(
                                sampleReleaseData.bodyParagraph2,
                                sampleTokens
                              )}
                            </p>
                          </div>

                          <p className="pt-1 text-[10.5px] font-medium text-slate-900">
                            {sampleReleaseData.closingText}
                          </p>

                          <div className="flex flex-wrap items-end justify-between gap-2 pt-3">
                            <div className="rounded border border-emerald-700 bg-emerald-50/70 px-2.5 py-1.5 text-[9.5px] text-emerald-950">
                              <p className="font-bold text-emerald-800">
                                {sampleReleaseData.approvalLabel}
                              </p>
                              <p className="font-semibold text-slate-900">
                                {sampleReleaseData.approvedByName} · Approved
                              </p>
                            </div>
                            {releaseRequestShowSignatureLine && (
                              <div className="min-w-[140px] border-t border-slate-500 pt-1 text-[9.5px] text-slate-700">
                                <p className="font-semibold">
                                  {sampleReleaseData.preparedByName}
                                </p>
                                <p>{sampleReleaseData.preparedByRole}</p>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                            <span>
                              Layout:{' '}
                              <span className="font-medium capitalize text-slate-700">
                                {releaseRequestLogoLayout}
                              </span>{' '}
                              · Date:{' '}
                              <span className="font-medium uppercase text-slate-700">
                                {releaseRequestDateFormat}
                              </span>
                            </span>
                            <span className="text-slate-600">
                              {releaseRequestLogoDataUrl
                                ? 'Custom Left Logo'
                                : policeReportLogoDataUrl
                                ? 'Using Letterhead Logo'
                                : logoDataUrl
                                ? 'Using Portal Logo'
                                : 'Default Seal'}
                              {releaseRequestRightLogoDataUrl
                                ? ' + Right Emblem'
                                : ''}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 6. Towing Request Form Design (Amharic) */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    6. Towing Request Form Design (የመጎተቻና ማንሻ አገልግሎት መጠየቂያ ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Customize the official Amharic Towing &amp; Lifting Service Request form letterhead logos, title, Recovery Division fax number, section headings, signature labels, and calendar format.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTowingRequestLogoDataUrl('');
                    setTowingRequestRightLogoDataUrl('');
                    setTowingRequestLogoLayout('standard');
                    setTowingRequestHeaderAmharic(DEFAULT_TOWING_ORG_AMHARIC);
                    setTowingRequestDistrictAmharic('');
                    setTowingRequestTitleLine1Amharic(
                      DEFAULT_TOWING_TITLE_LINE_1
                    );
                    setTowingRequestTitleLine2Amharic(
                      DEFAULT_TOWING_TITLE_LINE_2
                    );
                    setTowingRequestFaxLabel(DEFAULT_TOWING_FAX_LABEL);
                    setTowingRequestFaxNumber(DEFAULT_TOWING_FAX_NUMBER);
                    setTowingRequestRequesterSectionTitle(
                      DEFAULT_TOWING_REQUESTER_SECTION_TITLE
                    );
                    setTowingRequestRecoverySectionTitle(
                      DEFAULT_TOWING_RECOVERY_SECTION_TITLE
                    );
                    setTowingRequestRequesterRoleCaption(
                      DEFAULT_TOWING_REQUESTER_ROLE_CAPTION
                    );
                    setTowingRequestRecoverySupervisorLabel(
                      DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL
                    );
                    setTowingRequestShowRecoverySection(true);
                    setTowingRequestDateFormat('ec');
                    setTowingRequestShowLogos(true);
                    setTowingLogoPreviewFailed(false);
                    setTowingRightLogoPreviewFailed(false);
                    if (towingFileInputRef.current) {
                      towingFileInputRef.current.value = '';
                    }
                    if (towingRightFileInputRef.current) {
                      towingRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Default Form
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Left Seal / Organization Logo
                    </label>
                    <div className="flex items-center gap-1.5">
                      {releaseRequestLogoDataUrl &&
                        towingRequestLogoDataUrl !== releaseRequestLogoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setTowingRequestLogoDataUrl(
                                releaseRequestLogoDataUrl
                              );
                              setTowingLogoPreviewFailed(false);
                            }}
                            className="text-[11px] font-medium text-emerald-800 hover:underline"
                          >
                            Copy Release
                          </button>
                        )}
                      {towingRequestLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setTowingRequestLogoDataUrl('');
                            setTowingLogoPreviewFailed(false);
                            if (towingFileInputRef.current) {
                              towingFileInputRef.current.value = '';
                            }
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] text-rose-700 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={towingFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleTowingLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => towingFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Logo
                    </button>
                    <input
                      type="text"
                      value={
                        towingRequestLogoDataUrl.startsWith('data:')
                          ? ''
                          : towingRequestLogoDataUrl
                      }
                      placeholder={
                        towingRequestLogoDataUrl.startsWith('data:')
                          ? 'Uploaded image active'
                          : 'Or paste https:// image URL'
                      }
                      onChange={(e) => {
                        setTowingRequestLogoDataUrl(e.target.value);
                        setTowingLogoPreviewFailed(false);
                      }}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Right Secondary Emblem (Optional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      {releaseRequestRightLogoDataUrl &&
                        towingRequestRightLogoDataUrl !==
                          releaseRequestRightLogoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setTowingRequestRightLogoDataUrl(
                                releaseRequestRightLogoDataUrl
                              );
                              setTowingRightLogoPreviewFailed(false);
                            }}
                            className="text-[11px] font-medium text-emerald-800 hover:underline"
                          >
                            Copy Release
                          </button>
                        )}
                      {towingRequestRightLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setTowingRequestRightLogoDataUrl('');
                            setTowingRightLogoPreviewFailed(false);
                            if (towingRightFileInputRef.current) {
                              towingRightFileInputRef.current.value = '';
                            }
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] text-rose-700 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={towingRightFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleTowingRightLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => towingRightFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Emblem
                    </button>
                    <input
                      type="text"
                      value={
                        towingRequestRightLogoDataUrl.startsWith('data:')
                          ? ''
                          : towingRequestRightLogoDataUrl
                      }
                      placeholder={
                        towingRequestRightLogoDataUrl.startsWith('data:')
                          ? 'Uploaded emblem active'
                          : 'Or paste https:// image URL'
                      }
                      onChange={(e) => {
                        setTowingRequestRightLogoDataUrl(e.target.value);
                        setTowingRightLogoPreviewFailed(false);
                      }}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Logo Layout
                  </label>
                  <select
                    value={towingRequestLogoLayout}
                    onChange={(e) =>
                      setTowingRequestLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="standard">
                      Standard (Left Seal · Center Title)
                    </option>
                    <option value="centered">Centered Logos Above Title</option>
                    <option value="banner">Full-Width Header Banner</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Date Calendar Format
                  </label>
                  <select
                    value={towingRequestDateFormat}
                    onChange={(e) =>
                      setTowingRequestDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ec">Ethiopian Calendar (EC — ዓ.ም)</option>
                    <option value="gc">Gregorian Calendar (GC)</option>
                    <option value="both">Dual (EC &amp; GC)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Name (Amharic)
                  </label>
                  <input
                    type="text"
                    value={towingRequestHeaderAmharic}
                    onChange={(e) =>
                      setTowingRequestHeaderAmharic(e.target.value)
                    }
                    placeholder={DEFAULT_TOWING_ORG_AMHARIC}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (Amharic)
                  </label>
                  <input
                    type="text"
                    value={towingRequestTitleLine1Amharic}
                    onChange={(e) =>
                      setTowingRequestTitleLine1Amharic(e.target.value)
                    }
                    placeholder={DEFAULT_TOWING_TITLE_LINE_1}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Optional Sub-Header (District)
                  </label>
                  <input
                    type="text"
                    value={towingRequestDistrictAmharic}
                    onChange={(e) =>
                      setTowingRequestDistrictAmharic(e.target.value)
                    }
                    placeholder="Optional"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Optional Title Line 2
                  </label>
                  <input
                    type="text"
                    value={towingRequestTitleLine2Amharic}
                    onChange={(e) =>
                      setTowingRequestTitleLine2Amharic(e.target.value)
                    }
                    placeholder="Optional"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Fax Label (Amharic)
                  </label>
                  <input
                    type="text"
                    value={towingRequestFaxLabel}
                    onChange={(e) => setTowingRequestFaxLabel(e.target.value)}
                    placeholder={DEFAULT_TOWING_FAX_LABEL}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Recovery Fax Number
                  </label>
                  <input
                    type="text"
                    value={towingRequestFaxNumber}
                    onChange={(e) => setTowingRequestFaxNumber(e.target.value)}
                    placeholder={DEFAULT_TOWING_FAX_NUMBER}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Part I Section Heading
                  </label>
                  <input
                    type="text"
                    value={towingRequestRequesterSectionTitle}
                    onChange={(e) =>
                      setTowingRequestRequesterSectionTitle(e.target.value)
                    }
                    placeholder={DEFAULT_TOWING_REQUESTER_SECTION_TITLE}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Requester Team Caption
                  </label>
                  <input
                    type="text"
                    value={towingRequestRequesterRoleCaption}
                    onChange={(e) =>
                      setTowingRequestRequesterRoleCaption(e.target.value)
                    }
                    placeholder={DEFAULT_TOWING_REQUESTER_ROLE_CAPTION}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Part II Section Heading
                  </label>
                  <input
                    type="text"
                    value={towingRequestRecoverySectionTitle}
                    onChange={(e) =>
                      setTowingRequestRecoverySectionTitle(e.target.value)
                    }
                    placeholder={DEFAULT_TOWING_RECOVERY_SECTION_TITLE}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Recovery Supervisor Line Label
                  </label>
                  <input
                    type="text"
                    value={towingRequestRecoverySupervisorLabel}
                    onChange={(e) =>
                      setTowingRequestRecoverySupervisorLabel(e.target.value)
                    }
                    placeholder={DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={towingRequestShowLogos}
                    onChange={(e) =>
                      setTowingRequestShowLogos(e.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  Show letterhead logo / seal
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={towingRequestShowRecoverySection}
                    onChange={(e) =>
                      setTowingRequestShowRecoverySection(e.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  Include &ldquo;{towingRequestRecoverySectionTitle || DEFAULT_TOWING_RECOVERY_SECTION_TITLE}&rdquo; dispatch block (Part II)
                </label>
              </div>
            </div>

            <div className="lg:col-span-7">
              {(() => {
                const resolvedLeft =
                  towingRequestLogoDataUrl && !towingLogoPreviewFailed
                    ? towingRequestLogoDataUrl
                    : releaseRequestLogoDataUrl && !releaseLogoPreviewFailed
                    ? releaseRequestLogoDataUrl
                    : policeReportLogoDataUrl && !policeLogoPreviewFailed
                    ? policeReportLogoDataUrl
                    : logoDataUrl && !logoPreviewFailed
                    ? logoDataUrl
                    : undefined;
                const resolvedRight =
                  towingRequestRightLogoDataUrl && !towingRightLogoPreviewFailed
                    ? towingRequestRightLogoDataUrl
                    : releaseRequestRightLogoDataUrl &&
                      !releaseRightLogoPreviewFailed
                    ? releaseRequestRightLogoDataUrl
                    : undefined;
                const isSample = towingPreviewMode === 'sample';
                const todayIso = new Date().toISOString().slice(0, 10);
                const previewTowingData: TowingRequestSheetData = {
                  organizationAmharicName:
                    towingRequestHeaderAmharic.trim() ||
                    DEFAULT_TOWING_ORG_AMHARIC,
                  organizationEnglishName:
                    organizationName.trim() || 'Ethiopian Insurance Corporation',
                  organizationShortName:
                    organizationShortName.trim() || 'MCS',
                  districtAmharicName: towingRequestDistrictAmharic.trim(),
                  headerLogoLayout: towingRequestLogoLayout,
                  safeLogoUrl: resolvedLeft,
                  safeRightLogoUrl: resolvedRight,
                  showLogos: towingRequestShowLogos,
                  showRecoverySection: towingRequestShowRecoverySection,
                  titleLine1Amharic:
                    towingRequestTitleLine1Amharic.trim() ||
                    DEFAULT_TOWING_TITLE_LINE_1,
                  titleLine2Amharic: towingRequestTitleLine2Amharic.trim(),
                  faxLabelAmharic:
                    towingRequestFaxLabel.trim() || DEFAULT_TOWING_FAX_LABEL,
                  recoveryFaxNumber: towingRequestFaxNumber.trim(),
                  requesterSectionTitle:
                    towingRequestRequesterSectionTitle.trim() ||
                    DEFAULT_TOWING_REQUESTER_SECTION_TITLE,
                  recoverySectionTitle:
                    towingRequestRecoverySectionTitle.trim() ||
                    DEFAULT_TOWING_RECOVERY_SECTION_TITLE,
                  requesterRoleCaption:
                    towingRequestRequesterRoleCaption.trim() ||
                    DEFAULT_TOWING_REQUESTER_ROLE_CAPTION,
                  recoverySupervisorLabel:
                    towingRequestRecoverySupervisorLabel.trim() ||
                    DEFAULT_TOWING_RECOVERY_SUPERVISOR_LABEL,
                  requestDate: isSample ? todayIso : '',
                  requestDateFormat: towingRequestDateFormat,
                  mainBranchName: isSample ? 'ደቡብ ምስራቅ ዲስትሪክት' : '',
                  claimFileNo: isSample ? '04063112010002626' : '',
                  insuredName: isSample ? 'ሰላማዊት አለቀ' : '',
                  plateNumber: isSample ? '3-A88956ኢት' : '',
                  vehicleCategory: isSample ? 'dry_cargo' : '',
                  vehicleCategoryOther: '',
                  mainVehicleAxleCount: isSample ? '3' : '',
                  mainVehicleTireCount: isSample ? '10' : '',
                  trailerType: isSample ? 'standard' : '',
                  trailerAxleCount: isSample ? '2' : '',
                  trailerTireCount: isSample ? '8' : '',
                  accidentType: isSample ? 'overturn' : '',
                  accidentDate: isSample ? todayIso : '',
                  pickupLocation: isSample ? 'ሞጆ መግቢያ ዋና መንገድ' : '',
                  destinationLocation: isSample ? 'ሪከቨሪ ዋና ክፍል' : '',
                  distanceFromAddisKm: isSample ? '72 ኪ.ሜ' : '',
                  siteTerrainCondition: isSample ? 'አስፋልት ዳር ዝቅተኛ ቦታ' : '',
                  tiresPresentAndCondition: isSample
                    ? 'ሁሉም ጐማዎች የተሟሉና ጤነኛ ናቸው'
                    : '',
                  forkliftRequired: isSample ? 'አያስፈልግም' : '',
                  cargoUnloadedStatus: isSample ? 'ሙሉ በሙሉ ተራግፏል' : '',
                  policeTechnicalInspectionStatus: isSample ? 'ተደርጓል' : '',
                  guardFeePaidStatus: isSample ? 'ተፈጽሟል' : '',
                  handoverRepresentativeName: isSample ? 'አበበ ከበደ' : '',
                  handoverWoreda: isSample ? '04' : '',
                  handoverKebele: isSample ? '02' : '',
                  handoverHouseNo: isSample ? '118' : '',
                  handoverPhone: isSample ? '0911-23-45-67' : '',
                  investigatorName: isSample ? 'ዳዊት መንግስቱ' : '',
                  investigatorDistrictBranch: isSample ? 'ደቡብ ምስራቅ' : '',
                  requesterNameAndTitle: isSample ? 'ሰላማዊት ታደሰ' : '',
                  leadClaimsTeamName: isSample ? 'ታደለ በቀለ' : '',
                  recoveryReceivedDate: isSample ? todayIso : '',
                  recoveryRegisterNo: isSample ? 'RC-2019/0412' : '',
                  assignedCranePlateNo: isSample ? '3-09214አአ' : '',
                  assignedCraneDate: isSample ? todayIso : '',
                  craneOwnership: isSample ? 'company' : '',
                  craneOwnershipDetail: isSample ? 'ክሬን ክፍል #02' : '',
                  driverName: isSample ? 'ጌታቸው አለሙ' : '',
                  driverDate: isSample ? todayIso : '',
                  driverPhone: isSample ? '0912-88-77-66' : '',
                  driverSignatureDate: isSample ? todayIso : '',
                  driverSignatureTime: isSample ? '4:30 ጠዋት' : '',
                  assignedCranes: isSample
                    ? [
                        {
                          id: 'crane-1',
                          plateNumber: '3-09214አአ',
                          assignedDate: todayIso,
                          craneOwnership: 'company',
                          craneOwnershipDetail: 'ክሬን ክፍል #02',
                          driverName: 'ጌታቸው አለሙ',
                          driverDate: todayIso,
                          driverPhone: '0912-88-77-66',
                          driverSignatureDate: todayIso,
                          driverSignatureTime: '4:30 ጠዋት',
                        },
                      ]
                    : [],
                  recoverySupervisorName: isSample ? 'ተስፋዬ ኃይሉ' : '',
                  towingProvider: isSample ? 'ክሬን ክፍል #02' : '',
                  cityLocation: DEFAULT_TOWING_CITY,
                  vehicleType: '',
                  contactPhone: isSample ? '0911-23-45-67' : '',
                  notes: '',
                  preparedByName: isSample ? 'ሰላማዊት ታደሰ' : '',
                  preparedByRole: 'Claim Adjuster',
                  branchName: 'South East District',
                  claimRef: isSample ? 'EIC-2026-0042' : 'blank-towing-form',
                };
                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-800">
                        Live Towing Request Preview
                      </span>
                      <div className="flex items-center gap-1.5">
                        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => setTowingPreviewMode('blank')}
                            className={`rounded px-2 py-0.5 font-medium ${
                              towingPreviewMode === 'blank'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Blank Form
                          </button>
                          <button
                            type="button"
                            onClick={() => setTowingPreviewMode('sample')}
                            className={`rounded px-2 py-0.5 font-medium ${
                              towingPreviewMode === 'sample'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Sample Filled
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingSampleTowingPdf}
                          onClick={async () => {
                            if (downloadingSampleTowingPdf) return;
                            setDownloadingSampleTowingPdf(true);
                            try {
                              await downloadTowingRequestPdf(previewTowingData);
                            } finally {
                              setDownloadingSampleTowingPdf(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Download className="h-3 w-3" />
                          {downloadingSampleTowingPdf
                            ? 'Generating...'
                            : isSample
                            ? 'Sample PDF'
                            : 'Blank PDF'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white shadow-xs">
                      <div className="min-w-[500px]">
                        <TowingRequestDocumentSheet
                          data={previewTowingData}
                          compact
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[10px] text-slate-500">
                      <span>
                        Layout:{' '}
                        <span className="font-medium capitalize text-slate-700">
                          {towingRequestLogoLayout}
                        </span>{' '}
                        · Date:{' '}
                        <span className="font-medium uppercase text-slate-700">
                          {towingRequestDateFormat}
                        </span>{' '}
                        · Fax:{' '}
                        <span className="font-mono font-medium text-slate-700">
                          {towingRequestFaxNumber || '—'}
                        </span>
                      </span>
                      <span className="text-slate-600">
                        {towingRequestLogoDataUrl
                          ? 'Custom Left Logo'
                          : releaseRequestLogoDataUrl
                          ? 'Using Release Logo'
                          : policeReportLogoDataUrl
                          ? 'Using Letterhead Logo'
                          : logoDataUrl
                          ? 'Using Portal Logo'
                          : 'Default Seal'}
                        {towingRequestRightLogoDataUrl
                          ? ' + Right Emblem'
                          : ''}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 7. Vehicle Handover Form Design */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    7. Vehicle Handover Form Design (የተሽከርካሪ መረከቢያና ቁጥጥር ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Customize the official Vehicle Handover &amp; Custody Receipt form letterhead logos, bilingual titles, default storage yard, checklist visibility, signature captions, and calendar format.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHandoverFormLogoDataUrl('');
                    setHandoverFormRightLogoDataUrl('');
                    setHandoverFormLogoLayout('standard');
                    setHandoverFormHeaderAmharic(DEFAULT_HANDOVER_ORG_AMHARIC);
                    setHandoverFormDistrictAmharic('');
                    setHandoverFormTitleAmharic(DEFAULT_HANDOVER_TITLE_AMHARIC);
                    setHandoverFormTitleEnglish(DEFAULT_HANDOVER_TITLE_ENGLISH);
                    setHandoverFormSection1Title(
                      DEFAULT_HANDOVER_SECTION_1_TITLE
                    );
                    setHandoverFormSection2Title(
                      DEFAULT_HANDOVER_SECTION_2_TITLE
                    );
                    setHandoverFormDefaultYardLocation(
                      DEFAULT_HANDOVER_YARD_LOCATION
                    );
                    setHandoverFormReceivedByLabel(
                      DEFAULT_HANDOVER_RECEIVED_BY_LABEL
                    );
                    setHandoverFormDeliveredByLabel(
                      DEFAULT_HANDOVER_DELIVERED_BY_LABEL
                    );
                    setHandoverFormTermsNote(DEFAULT_HANDOVER_TERMS_NOTE);
                    setHandoverFormDateFormat('ec');
                    setHandoverFormShowLogos(true);
                    setHandoverFormShowChecklist(true);
                    setHandoverLogoPreviewFailed(false);
                    setHandoverRightLogoPreviewFailed(false);
                    if (handoverFileInputRef.current) {
                      handoverFileInputRef.current.value = '';
                    }
                    if (handoverRightFileInputRef.current) {
                      handoverRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Default Form
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Left Seal / Organization Logo
                    </label>
                    <div className="flex items-center gap-1.5">
                      {towingRequestLogoDataUrl &&
                        handoverFormLogoDataUrl !== towingRequestLogoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setHandoverFormLogoDataUrl(
                                towingRequestLogoDataUrl
                              );
                              setHandoverLogoPreviewFailed(false);
                            }}
                            className="text-[11px] font-medium text-emerald-800 hover:underline"
                          >
                            Copy Towing
                          </button>
                        )}
                      {handoverFormLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setHandoverFormLogoDataUrl('');
                            setHandoverLogoPreviewFailed(false);
                            if (handoverFileInputRef.current) {
                              handoverFileInputRef.current.value = '';
                            }
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] text-rose-700 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={handoverFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleHandoverLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => handoverFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Logo
                    </button>
                    <input
                      type="text"
                      value={
                        handoverFormLogoDataUrl.startsWith('data:')
                          ? ''
                          : handoverFormLogoDataUrl
                      }
                      placeholder={
                        handoverFormLogoDataUrl.startsWith('data:')
                          ? 'Uploaded image active'
                          : 'Or paste https:// image URL'
                      }
                      onChange={(e) => {
                        setHandoverFormLogoDataUrl(e.target.value);
                        setHandoverLogoPreviewFailed(false);
                      }}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Right Secondary Emblem (Optional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      {towingRequestRightLogoDataUrl &&
                        handoverFormRightLogoDataUrl !==
                          towingRequestRightLogoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setHandoverFormRightLogoDataUrl(
                                towingRequestRightLogoDataUrl
                              );
                              setHandoverRightLogoPreviewFailed(false);
                            }}
                            className="text-[11px] font-medium text-emerald-800 hover:underline"
                          >
                            Copy Towing
                          </button>
                        )}
                      {handoverFormRightLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setHandoverFormRightLogoDataUrl('');
                            setHandoverRightLogoPreviewFailed(false);
                            if (handoverRightFileInputRef.current) {
                              handoverRightFileInputRef.current.value = '';
                            }
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] text-rose-700 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={handoverRightFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleHandoverRightLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => handoverRightFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Emblem
                    </button>
                    <input
                      type="text"
                      value={
                        handoverFormRightLogoDataUrl.startsWith('data:')
                          ? ''
                          : handoverFormRightLogoDataUrl
                      }
                      placeholder={
                        handoverFormRightLogoDataUrl.startsWith('data:')
                          ? 'Uploaded emblem active'
                          : 'Or paste https:// image URL'
                      }
                      onChange={(e) => {
                        setHandoverFormRightLogoDataUrl(e.target.value);
                        setHandoverRightLogoPreviewFailed(false);
                      }}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Logo Layout
                  </label>
                  <select
                    value={handoverFormLogoLayout}
                    onChange={(e) =>
                      setHandoverFormLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="standard">
                      Standard (Left Seal · Center Title)
                    </option>
                    <option value="centered">Centered Logos Above Title</option>
                    <option value="banner">Full-Width Header Banner</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Date Calendar Format
                  </label>
                  <select
                    value={handoverFormDateFormat}
                    onChange={(e) =>
                      setHandoverFormDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ec">Ethiopian Calendar (EC — ዓ.ም)</option>
                    <option value="gc">Gregorian Calendar (GC)</option>
                    <option value="both">Dual (EC &amp; GC)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Name (Amharic)
                  </label>
                  <input
                    type="text"
                    value={handoverFormHeaderAmharic}
                    onChange={(e) =>
                      setHandoverFormHeaderAmharic(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_ORG_AMHARIC}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Optional Sub-Header (District / Recovery Division)
                  </label>
                  <input
                    type="text"
                    value={handoverFormDistrictAmharic}
                    onChange={(e) =>
                      setHandoverFormDistrictAmharic(e.target.value)
                    }
                    placeholder="e.g. ሪከቨሪና ተሽከርካሪ መረከቢያ ክፍል"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (Amharic)
                  </label>
                  <input
                    type="text"
                    value={handoverFormTitleAmharic}
                    onChange={(e) =>
                      setHandoverFormTitleAmharic(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_TITLE_AMHARIC}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (English)
                  </label>
                  <input
                    type="text"
                    value={handoverFormTitleEnglish}
                    onChange={(e) =>
                      setHandoverFormTitleEnglish(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_TITLE_ENGLISH}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Part I Section Heading
                  </label>
                  <input
                    type="text"
                    value={handoverFormSection1Title}
                    onChange={(e) =>
                      setHandoverFormSection1Title(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_SECTION_1_TITLE}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Part II Section Heading
                  </label>
                  <input
                    type="text"
                    value={handoverFormSection2Title}
                    onChange={(e) =>
                      setHandoverFormSection2Title(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_SECTION_2_TITLE}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Default Custody Yard / Storage Location
                  </label>
                  <input
                    type="text"
                    value={handoverFormDefaultYardLocation}
                    onChange={(e) =>
                      setHandoverFormDefaultYardLocation(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_YARD_LOCATION}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Received By Signature Label
                  </label>
                  <input
                    type="text"
                    value={handoverFormReceivedByLabel}
                    onChange={(e) =>
                      setHandoverFormReceivedByLabel(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_RECEIVED_BY_LABEL}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Delivered By Signature Label
                  </label>
                  <input
                    type="text"
                    value={handoverFormDeliveredByLabel}
                    onChange={(e) =>
                      setHandoverFormDeliveredByLabel(e.target.value)
                    }
                    placeholder={DEFAULT_HANDOVER_DELIVERED_BY_LABEL}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Handover Terms &amp; Custody Confirmation Note
                  </label>
                  <textarea
                    rows={3}
                    value={handoverFormTermsNote}
                    onChange={(e) => setHandoverFormTermsNote(e.target.value)}
                    placeholder={DEFAULT_HANDOVER_TERMS_NOTE}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={handoverFormShowLogos}
                    onChange={(e) =>
                      setHandoverFormShowLogos(e.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  Show letterhead logo / seal
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={handoverFormShowChecklist}
                    onChange={(e) =>
                      setHandoverFormShowChecklist(e.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  Include Vehicle Custody &amp; Equipment Inspection Checklist
                </label>
              </div>
            </div>

            <div className="lg:col-span-7">
              {(() => {
                const resolvedLeft =
                  handoverFormLogoDataUrl && !handoverLogoPreviewFailed
                    ? handoverFormLogoDataUrl
                    : towingRequestLogoDataUrl && !towingLogoPreviewFailed
                    ? towingRequestLogoDataUrl
                    : releaseRequestLogoDataUrl && !releaseLogoPreviewFailed
                    ? releaseRequestLogoDataUrl
                    : policeReportLogoDataUrl && !policeLogoPreviewFailed
                    ? policeReportLogoDataUrl
                    : logoDataUrl && !logoPreviewFailed
                    ? logoDataUrl
                    : undefined;
                const resolvedRight =
                  handoverFormRightLogoDataUrl &&
                  !handoverRightLogoPreviewFailed
                    ? handoverFormRightLogoDataUrl
                    : towingRequestRightLogoDataUrl &&
                      !towingRightLogoPreviewFailed
                    ? towingRequestRightLogoDataUrl
                    : releaseRequestRightLogoDataUrl &&
                      !releaseRightLogoPreviewFailed
                    ? releaseRequestRightLogoDataUrl
                    : undefined;
                const isSample = handoverPreviewMode === 'sample';
                const todayIso = new Date().toISOString().slice(0, 10);
                const previewHandoverData: HandoverFormSheetData = {
                  organizationAmharicName:
                    handoverFormHeaderAmharic.trim() ||
                    DEFAULT_HANDOVER_ORG_AMHARIC,
                  organizationEnglishName:
                    organizationName.trim() ||
                    'Ethiopian Insurance Corporation',
                  organizationShortName:
                    organizationShortName.trim() || 'MCS',
                  districtAmharicName: handoverFormDistrictAmharic.trim(),
                  headerLogoLayout: handoverFormLogoLayout,
                  safeLogoUrl: resolvedLeft,
                  safeRightLogoUrl: resolvedRight,
                  showLogos: handoverFormShowLogos,
                  showChecklist: handoverFormShowChecklist,
                  titleAmharic:
                    handoverFormTitleAmharic.trim() ||
                    DEFAULT_HANDOVER_TITLE_AMHARIC,
                  titleEnglish:
                    handoverFormTitleEnglish.trim() ||
                    DEFAULT_HANDOVER_TITLE_ENGLISH,
                  section1Title:
                    handoverFormSection1Title.trim() ||
                    DEFAULT_HANDOVER_SECTION_1_TITLE,
                  section2Title:
                    handoverFormSection2Title.trim() ||
                    DEFAULT_HANDOVER_SECTION_2_TITLE,
                  receivedByLabel:
                    handoverFormReceivedByLabel.trim() ||
                    DEFAULT_HANDOVER_RECEIVED_BY_LABEL,
                  deliveredByLabel:
                    handoverFormDeliveredByLabel.trim() ||
                    DEFAULT_HANDOVER_DELIVERED_BY_LABEL,
                  termsNote: handoverFormTermsNote.trim(),
                  branchName: 'South East District',
                  claimRef: isSample ? 'EIC-2026-0042' : 'blank-handover-form',
                  claimFileNo: isSample ? '04063112010002626' : '',
                  plateNumber: isSample ? '3-A88956ኢት' : '',
                  insuredName: isSample ? 'ሰላማዊት አለቀ' : '',
                  vehicleType: isSample ? 'ISUZU FSR Cargo' : '',
                  receivedDate: isSample ? todayIso : '',
                  receivedDateFormat: handoverFormDateFormat,
                  storageLocation: isSample
                    ? handoverFormDefaultYardLocation.trim() ||
                      DEFAULT_HANDOVER_YARD_LOCATION
                    : '',
                  mileage: isSample ? '48,120 km' : '',
                  keysCount: isSample ? '1 Ignition Key' : '',
                  fuelLevel: isSample ? '1/4 Tank' : '',
                  towingProvider: isSample ? 'ክሬን ክፍል #02 (3-09214አአ)' : '',
                  deliveredByName: isSample ? 'ጌታቸው አለሙ' : '',
                  deliveredByPhone: isSample ? '0912-88-77-66' : '',
                  officerName: isSample ? 'ሀብታሙ በቀለ' : '',
                  exteriorCondition: isSample
                    ? 'Front bumper & hood dented; tires intact and locked inside yard bay #4.'
                    : '',
                  notes: isSample
                    ? 'Signed towing slip & vehicle key tag verified upon yard entry.'
                    : '',
                  checklist: {
                    spareTire: isSample,
                    jackAndTools: isSample,
                    battery: isSample,
                    radioAudio: isSample,
                    sideMirrors: isSample,
                    windshieldIntact: false,
                    lightsIntact: false,
                    registrationDocs: isSample,
                  },
                  attachments: isSample
                    ? [
                        {
                          id: 'sample-att-1',
                          name: 'signed-handover-gatepass.pdf',
                          mimeType: 'application/pdf',
                          size: 245760,
                          dataUrl: '',
                          uploadedAt: todayIso,
                          uploadedByName: 'ሀብታሙ በቀለ',
                        },
                        {
                          id: 'sample-att-2',
                          name: 'yard-intake-front-photo.jpg',
                          mimeType: 'image/jpeg',
                          size: 412000,
                          dataUrl: '',
                          uploadedAt: todayIso,
                          uploadedByName: 'ሀብታሙ በቀለ',
                        },
                      ]
                    : [],
                };
                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-800">
                        Live Vehicle Handover Form Preview
                      </span>
                      <div className="flex items-center gap-1.5">
                        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => setHandoverPreviewMode('blank')}
                            className={`rounded px-2 py-0.5 font-medium ${
                              handoverPreviewMode === 'blank'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Blank Form
                          </button>
                          <button
                            type="button"
                            onClick={() => setHandoverPreviewMode('sample')}
                            className={`rounded px-2 py-0.5 font-medium ${
                              handoverPreviewMode === 'sample'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Sample Filled
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingSampleHandoverPdf}
                          onClick={async () => {
                            if (downloadingSampleHandoverPdf) return;
                            setDownloadingSampleHandoverPdf(true);
                            try {
                              await downloadHandoverFormPdf(
                                previewHandoverData
                              );
                            } finally {
                              setDownloadingSampleHandoverPdf(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Download className="h-3 w-3" />
                          {downloadingSampleHandoverPdf
                            ? 'Generating...'
                            : isSample
                            ? 'Sample PDF'
                            : 'Blank PDF'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white shadow-xs">
                      <div className="min-w-[500px]">
                        <HandoverFormDocumentSheet
                          data={previewHandoverData}
                          compact
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[10px] text-slate-500">
                      <span>
                        Layout:{' '}
                        <span className="font-medium capitalize text-slate-700">
                          {handoverFormLogoLayout}
                        </span>{' '}
                        · Date:{' '}
                        <span className="font-medium uppercase text-slate-700">
                          {handoverFormDateFormat}
                        </span>{' '}
                        · Yard:{' '}
                        <span className="font-medium text-slate-700">
                          {handoverFormDefaultYardLocation ||
                            DEFAULT_HANDOVER_YARD_LOCATION}
                        </span>
                      </span>
                      <span className="text-slate-600">
                        {handoverFormLogoDataUrl
                          ? 'Custom Left Logo'
                          : towingRequestLogoDataUrl
                          ? 'Using Towing Logo'
                          : releaseRequestLogoDataUrl
                          ? 'Using Release Logo'
                          : policeReportLogoDataUrl
                          ? 'Using Letterhead Logo'
                          : logoDataUrl
                          ? 'Using Portal Logo'
                          : 'Default Seal'}
                        {handoverFormRightLogoDataUrl
                          ? ' + Right Emblem'
                          : ''}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 8. Investigation Report Form Design */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    8. Investigation Report Form Design (የአደጋ ምርመራ ሪፖርት ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Design the bilingual Investigation Report front page and customizable back page (custom checklist items, optional photo gallery, and optional attached report summary).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInvestigationReportLogoDataUrl('');
                    setInvestigationReportRightLogoDataUrl('');
                    setInvestigationReportLogoLayout('standard');
                    setInvestigationReportHeaderAmharic(
                      DEFAULT_INVESTIGATION_ORG_AMHARIC
                    );
                    setInvestigationReportDistrictAmharic('');
                    setInvestigationReportTitleAmharic(
                      DEFAULT_INVESTIGATION_TITLE_AMHARIC
                    );
                    setInvestigationReportTitleEnglish(
                      DEFAULT_INVESTIGATION_TITLE_ENGLISH
                    );
                    setInvestigationReportFrontSectionTitle(
                      DEFAULT_INVESTIGATION_FRONT_SECTION_TITLE
                    );
                    setInvestigationReportBackSectionTitle(
                      DEFAULT_INVESTIGATION_BACK_SECTION_TITLE
                    );
                    setInvestigationReportBackIntroNote(
                      DEFAULT_INVESTIGATION_BACK_INTRO_NOTE
                    );
                    setInvestigationReportBackCustomItemsText(
                      DEFAULT_INVESTIGATION_BACK_CUSTOM_ITEMS.join('\n')
                    );
                    setInvestigationReportRecommendationLabel(
                      DEFAULT_INVESTIGATION_RECOMMENDATION_LABEL
                    );
                    setInvestigationReportInvestigatorLabel(
                      DEFAULT_INVESTIGATION_INVESTIGATOR_LABEL
                    );
                    setInvestigationReportReviewerLabel(
                      DEFAULT_INVESTIGATION_REVIEWER_LABEL
                    );
                    setInvestigationReportTermsNote(
                      DEFAULT_INVESTIGATION_TERMS_NOTE
                    );
                    setInvestigationReportDateFormat('ec');
                    setInvestigationReportShowLogos(true);
                    setInvestigationReportIncludeBackPage(true);
                    setInvestigationReportShowPhotoGallery(true);
                    setInvestigationLogoPreviewFailed(false);
                    setInvestigationRightLogoPreviewFailed(false);
                    if (investigationFileInputRef.current) {
                      investigationFileInputRef.current.value = '';
                    }
                    if (investigationRightFileInputRef.current) {
                      investigationRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Default Form
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Left Seal / Organization Logo
                    </label>
                    <div className="flex items-center gap-1.5">
                      {handoverFormLogoDataUrl &&
                        investigationReportLogoDataUrl !==
                          handoverFormLogoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setInvestigationReportLogoDataUrl(
                                handoverFormLogoDataUrl
                              );
                              setInvestigationLogoPreviewFailed(false);
                            }}
                            className="text-[11px] font-medium text-emerald-800 hover:underline"
                          >
                            Copy Handover
                          </button>
                        )}
                      {investigationReportLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setInvestigationReportLogoDataUrl('');
                            setInvestigationLogoPreviewFailed(false);
                            if (investigationFileInputRef.current) {
                              investigationFileInputRef.current.value = '';
                            }
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] text-rose-700 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={investigationFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleInvestigationLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => investigationFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Logo
                    </button>
                    <input
                      type="text"
                      value={
                        investigationReportLogoDataUrl.startsWith('data:')
                          ? ''
                          : investigationReportLogoDataUrl
                      }
                      placeholder={
                        investigationReportLogoDataUrl.startsWith('data:')
                          ? 'Uploaded image active'
                          : 'Or paste https:// image URL'
                      }
                      onChange={(e) => {
                        setInvestigationReportLogoDataUrl(e.target.value);
                        setInvestigationLogoPreviewFailed(false);
                      }}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Right Secondary Emblem (Optional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      {handoverFormRightLogoDataUrl &&
                        investigationReportRightLogoDataUrl !==
                          handoverFormRightLogoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setInvestigationReportRightLogoDataUrl(
                                handoverFormRightLogoDataUrl
                              );
                              setInvestigationRightLogoPreviewFailed(false);
                            }}
                            className="text-[11px] font-medium text-emerald-800 hover:underline"
                          >
                            Copy Handover
                          </button>
                        )}
                      {investigationReportRightLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setInvestigationReportRightLogoDataUrl('');
                            setInvestigationRightLogoPreviewFailed(false);
                            if (investigationRightFileInputRef.current) {
                              investigationRightFileInputRef.current.value = '';
                            }
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] text-rose-700 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={investigationRightFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleInvestigationRightLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        investigationRightFileInputRef.current?.click()
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload Emblem
                    </button>
                    <input
                      type="text"
                      value={
                        investigationReportRightLogoDataUrl.startsWith('data:')
                          ? ''
                          : investigationReportRightLogoDataUrl
                      }
                      placeholder={
                        investigationReportRightLogoDataUrl.startsWith('data:')
                          ? 'Uploaded emblem active'
                          : 'Or paste https:// image URL'
                      }
                      onChange={(e) => {
                        setInvestigationReportRightLogoDataUrl(e.target.value);
                        setInvestigationRightLogoPreviewFailed(false);
                      }}
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Logo Layout
                  </label>
                  <select
                    value={investigationReportLogoLayout}
                    onChange={(e) =>
                      setInvestigationReportLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="standard">Left Logo · Center Title · Right Emblem</option>
                    <option value="centered">Centered Seal Above Title</option>
                    <option value="banner">Wide Banner Above Title</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Report Date Calendar Format
                  </label>
                  <select
                    value={investigationReportDateFormat}
                    onChange={(e) =>
                      setInvestigationReportDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="ec">Ethiopian Calendar (EC — ዓ.ም)</option>
                    <option value="both">Both (GC &amp; EC)</option>
                    <option value="gc">Gregorian Calendar (GC)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Header (Amharic)
                  </label>
                  <input
                    type="text"
                    value={investigationReportHeaderAmharic}
                    onChange={(e) =>
                      setInvestigationReportHeaderAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    District / Branch Override (Optional)
                  </label>
                  <input
                    type="text"
                    value={investigationReportDistrictAmharic}
                    onChange={(e) =>
                      setInvestigationReportDistrictAmharic(e.target.value)
                    }
                    placeholder="Uses claim branch name if blank"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Report Title (Amharic)
                  </label>
                  <input
                    type="text"
                    value={investigationReportTitleAmharic}
                    onChange={(e) =>
                      setInvestigationReportTitleAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Report Title (English)
                  </label>
                  <input
                    type="text"
                    value={investigationReportTitleEnglish}
                    onChange={(e) =>
                      setInvestigationReportTitleEnglish(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Front Page Section Title (Page 1)
                  </label>
                  <input
                    type="text"
                    value={investigationReportFrontSectionTitle}
                    onChange={(e) =>
                      setInvestigationReportFrontSectionTitle(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Recommendation Box Label
                  </label>
                  <input
                    type="text"
                    value={investigationReportRecommendationLabel}
                    onChange={(e) =>
                      setInvestigationReportRecommendationLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              {/* Customizable Back Page Designer */}
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-emerald-950">
                    Back Page (Page 2) — Customizable Section &amp; Checklist Rows
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setInvestigationReportBackCustomItemsText(
                        DEFAULT_INVESTIGATION_BACK_CUSTOM_ITEMS.join('\n')
                      )
                    }
                    className="text-[11px] font-medium text-emerald-800 hover:underline"
                  >
                    Restore Default Items
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Back Page Heading (Page 2 Title)
                  </label>
                  <input
                    type="text"
                    value={investigationReportBackSectionTitle}
                    onChange={(e) =>
                      setInvestigationReportBackSectionTitle(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Back Page Intro Instruction (Optional)
                  </label>
                  <input
                    type="text"
                    value={investigationReportBackIntroNote}
                    onChange={(e) =>
                      setInvestigationReportBackIntroNote(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700">
                    Customizable Back-Page Verification Items (One per line, max 25)
                  </label>
                  <textarea
                    rows={5}
                    value={investigationReportBackCustomItemsText}
                    onChange={(e) =>
                      setInvestigationReportBackCustomItemsText(e.target.value)
                    }
                    placeholder="Enter one verification question or field per line..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Investigator Signature Label
                  </label>
                  <input
                    type="text"
                    value={investigationReportInvestigatorLabel}
                    onChange={(e) =>
                      setInvestigationReportInvestigatorLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Reviewer Signature Label
                  </label>
                  <input
                    type="text"
                    value={investigationReportReviewerLabel}
                    onChange={(e) =>
                      setInvestigationReportReviewerLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Confidentiality &amp; Declaration Note (Back Page Footer)
                </label>
                <textarea
                  rows={2}
                  value={investigationReportTermsNote}
                  onChange={(e) =>
                    setInvestigationReportTermsNote(e.target.value)
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={investigationReportShowLogos}
                    onChange={(e) =>
                      setInvestigationReportShowLogos(e.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  Show letterhead logo / seal on Investigation Report
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={investigationReportIncludeBackPage}
                    onChange={(e) =>
                      setInvestigationReportIncludeBackPage(e.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  Include Customizable Back Page (Page 2) by default
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={investigationReportShowPhotoGallery}
                    onChange={(e) =>
                      setInvestigationReportShowPhotoGallery(e.target.checked)
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                  />
                  Show Optional Photo Evidence Gallery section on Back Page
                </label>
              </div>
            </div>

            <div className="lg:col-span-7">
              {(() => {
                const resolvedLeft =
                  investigationReportLogoDataUrl &&
                  !investigationLogoPreviewFailed
                    ? investigationReportLogoDataUrl
                    : handoverFormLogoDataUrl && !handoverLogoPreviewFailed
                    ? handoverFormLogoDataUrl
                    : towingRequestLogoDataUrl && !towingLogoPreviewFailed
                    ? towingRequestLogoDataUrl
                    : releaseRequestLogoDataUrl && !releaseLogoPreviewFailed
                    ? releaseRequestLogoDataUrl
                    : policeReportLogoDataUrl && !policeLogoPreviewFailed
                    ? policeReportLogoDataUrl
                    : logoDataUrl && !logoPreviewFailed
                    ? logoDataUrl
                    : undefined;
                const resolvedRight =
                  investigationReportRightLogoDataUrl &&
                  !investigationRightLogoPreviewFailed
                    ? investigationReportRightLogoDataUrl
                    : handoverFormRightLogoDataUrl &&
                      !handoverRightLogoPreviewFailed
                    ? handoverFormRightLogoDataUrl
                    : towingRequestRightLogoDataUrl &&
                      !towingRightLogoPreviewFailed
                    ? towingRequestRightLogoDataUrl
                    : releaseRequestRightLogoDataUrl &&
                      !releaseRightLogoPreviewFailed
                    ? releaseRequestRightLogoDataUrl
                    : undefined;
                const isSample = investigationPreviewMode === 'sample';
                const todayIso = new Date().toISOString().slice(0, 10);
                const parsedItems = investigationReportBackCustomItemsText
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .slice(0, 25);

                const previewInvestigationData: InvestigationReportSheetData = {
                  organizationAmharicName:
                    investigationReportHeaderAmharic.trim() ||
                    DEFAULT_INVESTIGATION_ORG_AMHARIC,
                  organizationEnglishName:
                    organizationName.trim() ||
                    'Ethiopian Insurance Corporation',
                  organizationShortName:
                    organizationShortName.trim() || 'MCS',
                  districtAmharicName:
                    investigationReportDistrictAmharic.trim(),
                  headerLogoLayout: investigationReportLogoLayout,
                  safeLogoUrl: resolvedLeft,
                  safeRightLogoUrl: resolvedRight,
                  showLogos: investigationReportShowLogos,
                  showPhotoGallery: investigationReportShowPhotoGallery,
                  titleAmharic:
                    investigationReportTitleAmharic.trim() ||
                    DEFAULT_INVESTIGATION_TITLE_AMHARIC,
                  titleEnglish:
                    investigationReportTitleEnglish.trim() ||
                    DEFAULT_INVESTIGATION_TITLE_ENGLISH,
                  frontSectionTitle:
                    investigationReportFrontSectionTitle.trim() ||
                    DEFAULT_INVESTIGATION_FRONT_SECTION_TITLE,
                  recommendationLabel:
                    investigationReportRecommendationLabel.trim() ||
                    DEFAULT_INVESTIGATION_RECOMMENDATION_LABEL,
                  investigatorLabel:
                    investigationReportInvestigatorLabel.trim() ||
                    DEFAULT_INVESTIGATION_INVESTIGATOR_LABEL,
                  reviewerLabel:
                    investigationReportReviewerLabel.trim() ||
                    DEFAULT_INVESTIGATION_REVIEWER_LABEL,
                  termsNote: investigationReportTermsNote.trim(),
                  branchName: 'South East District',
                  claimRef: isSample ? 'EIC-2026-0042' : 'blank-investigation',
                  reportRefNo: isSample ? 'INV-2026-0042' : '',
                  reportDate: isSample ? todayIso : '',
                  reportDateFormat: investigationReportDateFormat,
                  claimFileNo: isSample ? '04063112010002626' : '',
                  plateNumber: isSample ? '3-A88956ኢት' : '',
                  insuredName: isSample ? 'ሰላማዊት አለቀ' : '',
                  driverName: isSample ? 'ብርሃኑ ተስፋዬ' : '',
                  vehicleType: isSample ? 'ISUZU FSR Cargo' : '',
                  accidentDate: isSample ? todayIso : '',
                  accidentLocation: isSample ? 'አዲስ አበባ — ቃሊቲ መስቀለኛ' : '',
                  investigatorName: isSample ? 'ዳዊት ኃይሉ' : '',
                  investigatorRole: isSample ? 'Claim Adjuster' : '',
                  investigationFindings: isSample
                    ? 'Site inspection confirmed rear-end collision impacts at Kality junction; skid marks and police sketch align with driver statement.'
                    : '',
                  liabilityAssessment: isSample
                    ? 'Third-party vehicle (3-41209AA) crossed lane marker; insured policy active & driver licence valid.'
                    : '',
                  recommendation: isSample
                    ? 'Proceed to technical damage assessment and initiate subrogation notice against accountable third party.'
                    : '',
                  backPageEnabled: investigationReportIncludeBackPage,
                  backPageTitle:
                    investigationReportBackSectionTitle.trim() ||
                    DEFAULT_INVESTIGATION_BACK_SECTION_TITLE,
                  backPageIntroNote: investigationReportBackIntroNote.trim(),
                  backPageItems: parsedItems.map((label, idx) => ({
                    id: `preview-back-${idx + 1}`,
                    label,
                    answer: isSample
                      ? idx === 4
                        ? 'No'
                        : 'Verified / Yes'
                      : '',
                    remarks: isSample
                      ? idx === 0
                        ? 'Expiry 2029 EC confirmed'
                        : 'Documented in file'
                      : '',
                  })),
                  backPageSummary: isSample
                    ? 'Two scene witness interviews recorded; optional photo evidence and scanned investigation brief attached.'
                    : '',
                  reviewedByName: isSample ? 'መስፍን አበበ (Claim Manager)' : '',
                  photoAttachments: isSample
                    ? [
                        {
                          id: 'sample-inv-photo-1',
                          name: 'scene-junction-overview.jpg',
                          mimeType: 'application/pdf',
                          size: 380000,
                          dataUrl: '',
                          uploadedAt: todayIso,
                          uploadedByName: 'ዳዊት ኃይሉ',
                        },
                      ]
                    : [],
                  reportAttachments: isSample
                    ? [
                        {
                          id: 'sample-inv-doc-1',
                          name: 'field-investigation-signed.pdf',
                          mimeType: 'application/pdf',
                          size: 295000,
                          dataUrl: '',
                          uploadedAt: todayIso,
                          uploadedByName: 'ዳዊት ኃይሉ',
                        },
                      ]
                    : [],
                };

                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-800">
                        Live Investigation Report Preview
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-[10.5px]">
                          {(
                            [
                              { id: 'both', label: 'Both Pages' },
                              { id: 'front', label: 'Front (P1)' },
                              { id: 'back', label: 'Back (P2)' },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setInvestigationPreviewPage(tab.id)}
                              className={`rounded px-2 py-0.5 font-medium ${
                                investigationPreviewPage === tab.id
                                  ? 'bg-emerald-800 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => setInvestigationPreviewMode('blank')}
                            className={`rounded px-2 py-0.5 font-medium ${
                              investigationPreviewMode === 'blank'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Blank Form
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setInvestigationPreviewMode('sample')
                            }
                            className={`rounded px-2 py-0.5 font-medium ${
                              investigationPreviewMode === 'sample'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Sample Filled
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingSampleInvestigationPdf}
                          onClick={async () => {
                            if (downloadingSampleInvestigationPdf) return;
                            setDownloadingSampleInvestigationPdf(true);
                            try {
                              await downloadInvestigationReportPdf(
                                previewInvestigationData,
                                investigationPreviewPage
                              );
                            } finally {
                              setDownloadingSampleInvestigationPdf(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Download className="h-3 w-3" />
                          {downloadingSampleInvestigationPdf
                            ? 'Generating...'
                            : isSample
                            ? 'Sample PDF'
                            : 'Blank PDF'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white shadow-xs">
                      <div className="min-w-[500px]">
                        <InvestigationReportDocumentSheet
                          data={previewInvestigationData}
                          compact
                          previewPage={investigationPreviewPage}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[10px] text-slate-500">
                      <span>
                        Back Page:{' '}
                        <span className="font-medium text-slate-700">
                          {investigationReportIncludeBackPage
                            ? `Enabled (${parsedItems.length} custom rows)`
                            : 'Disabled'}
                        </span>{' '}
                        · Date:{' '}
                        <span className="font-medium uppercase text-slate-700">
                          {investigationReportDateFormat}
                        </span>
                      </span>
                      <span className="text-slate-600">
                        {investigationReportLogoDataUrl
                          ? 'Custom Left Logo'
                          : handoverFormLogoDataUrl
                          ? 'Using Handover Logo'
                          : logoDataUrl
                          ? 'Using Portal Logo'
                          : 'Default Seal'}
                        {investigationReportRightLogoDataUrl
                          ? ' + Right Emblem'
                          : ''}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 9. Release from Recovery Center Form Design */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    9. Release from Recovery Center Form Design (ከሪከቨሪ ማዕከል ተሽከርካሪ መልቀቂያ ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Configure the Release from Recovery form issued after bid analysis for Repairable non-drivable insured vehicles moving from Recovery Center to the winning garage.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryReleaseLogoDataUrl('');
                    setRecoveryReleaseRightLogoDataUrl('');
                    setRecoveryReleaseLogoLayout('standard');
                    setRecoveryReleaseHeaderAmharic('የኢትዮጵያ መድን ድርጅት');
                    setRecoveryReleaseDistrictAmharic('');
                    setRecoveryReleaseTitleAmharic(
                      DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC
                    );
                    setRecoveryReleaseTitleEnglish(
                      DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH
                    );
                    setRecoveryReleaseBodyParagraph1(
                      DEFAULT_RECOVERY_RELEASE_BODY_1
                    );
                    setRecoveryReleaseBodyParagraph2(
                      DEFAULT_RECOVERY_RELEASE_BODY_2
                    );
                    setRecoveryReleaseClosingText(
                      DEFAULT_RECOVERY_RELEASE_CLOSING
                    );
                    setRecoveryReleaseDefaultCity(
                      DEFAULT_RECOVERY_RELEASE_CITY
                    );
                    setRecoveryReleaseDefaultLocation(
                      DEFAULT_RECOVERY_RELEASE_LOCATION
                    );
                    setRecoveryReleaseDateFormat('ec');
                    setRecoveryReleaseShowLogos(true);
                    setRecoveryReleaseShowSignatureLine(true);
                    setRecoveryReleaseLogoPreviewFailed(false);
                    setRecoveryReleaseRightLogoPreviewFailed(false);
                    if (recoveryReleaseFileInputRef.current) {
                      recoveryReleaseFileInputRef.current.value = '';
                    }
                    if (recoveryReleaseRightFileInputRef.current) {
                      recoveryReleaseRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Recovery Release Fields
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Left Organization Logo
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Left Logo
                      <input
                        ref={recoveryReleaseFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Recovery Release left logo',
                            recoveryReleaseFileInputRef.current,
                            (url) => {
                              setRecoveryReleaseLogoDataUrl(url);
                              setRecoveryReleaseLogoPreviewFailed(false);
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {recoveryReleaseLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryReleaseLogoDataUrl('');
                          setRecoveryReleaseLogoPreviewFailed(false);
                          if (recoveryReleaseFileInputRef.current) {
                            recoveryReleaseFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      recoveryReleaseLogoDataUrl.startsWith('data:')
                        ? ''
                        : recoveryReleaseLogoDataUrl
                    }
                    placeholder={
                      recoveryReleaseLogoDataUrl.startsWith('data:')
                        ? 'Uploaded left logo active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setRecoveryReleaseLogoDataUrl(e.target.value);
                      setRecoveryReleaseLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Right Secondary Emblem
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Right Emblem
                      <input
                        ref={recoveryReleaseRightFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Recovery Release right emblem',
                            recoveryReleaseRightFileInputRef.current,
                            (url) => {
                              setRecoveryReleaseRightLogoDataUrl(url);
                              setRecoveryReleaseRightLogoPreviewFailed(false);
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {recoveryReleaseRightLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryReleaseRightLogoDataUrl('');
                          setRecoveryReleaseRightLogoPreviewFailed(false);
                          if (recoveryReleaseRightFileInputRef.current) {
                            recoveryReleaseRightFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      recoveryReleaseRightLogoDataUrl.startsWith('data:')
                        ? ''
                        : recoveryReleaseRightLogoDataUrl
                    }
                    placeholder={
                      recoveryReleaseRightLogoDataUrl.startsWith('data:')
                        ? 'Uploaded right emblem active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setRecoveryReleaseRightLogoDataUrl(e.target.value);
                      setRecoveryReleaseRightLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Layout Style
                  </label>
                  <select
                    value={recoveryReleaseLogoLayout}
                    onChange={(e) =>
                      setRecoveryReleaseLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">Standard 3-Column Header</option>
                    <option value="centered">Centered Emblem Header</option>
                    <option value="banner">Full-Width Banner Logo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Date Format
                  </label>
                  <select
                    value={recoveryReleaseDateFormat}
                    onChange={(e) =>
                      setRecoveryReleaseDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="ec">Ethiopian Calendar Numeric (EC)</option>
                    <option value="both">Both (GC &amp; EC)</option>
                    <option value="gc">Gregorian Calendar Only (GC)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={recoveryReleaseHeaderAmharic}
                    onChange={(e) =>
                      setRecoveryReleaseHeaderAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default District / Branch Header
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={recoveryReleaseDistrictAmharic}
                    onChange={(e) =>
                      setRecoveryReleaseDistrictAmharic(e.target.value)
                    }
                    placeholder="Defaults to active branch"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={recoveryReleaseTitleAmharic}
                    onChange={(e) =>
                      setRecoveryReleaseTitleAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (English) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={recoveryReleaseTitleEnglish}
                    onChange={(e) =>
                      setRecoveryReleaseTitleEnglish(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Recovery Center Location
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={recoveryReleaseDefaultLocation}
                    onChange={(e) =>
                      setRecoveryReleaseDefaultLocation(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default City / Closing Salutation
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={100}
                      value={recoveryReleaseDefaultCity}
                      onChange={(e) =>
                        setRecoveryReleaseDefaultCity(e.target.value)
                      }
                      placeholder={DEFAULT_RECOVERY_RELEASE_CITY}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      value={recoveryReleaseClosingText}
                      onChange={(e) =>
                        setRecoveryReleaseClosingText(e.target.value)
                      }
                      placeholder={DEFAULT_RECOVERY_RELEASE_CLOSING}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Body Paragraph 1 Template
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={recoveryReleaseBodyParagraph1}
                    onChange={(e) =>
                      setRecoveryReleaseBodyParagraph1(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Placeholders: <code className="font-mono">{'{{plateNumber}}'}</code>,{' '}
                    <code className="font-mono">{'{{insuredName}}'}</code>,{' '}
                    <code className="font-mono">{'{{districtName}}'}</code>,{' '}
                    <code className="font-mono">{'{{claimNumber}}'}</code>,{' '}
                    <code className="font-mono">{'{{garageName}}'}</code>,{' '}
                    <code className="font-mono">{'{{recoveryLocation}}'}</code>
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Body Paragraph 2 Template
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={recoveryReleaseBodyParagraph2}
                    onChange={(e) =>
                      setRecoveryReleaseBodyParagraph2(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recoveryReleaseShowLogos}
                      onChange={(e) =>
                        setRecoveryReleaseShowLogos(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Header Logos
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recoveryReleaseShowSignatureLine}
                      onChange={(e) =>
                        setRecoveryReleaseShowSignatureLine(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Prepared-By Signature Block
                    </span>
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              {(() => {
                const resolvedLeftLogo =
                  (recoveryReleaseLogoDataUrl &&
                  !recoveryReleaseLogoPreviewFailed
                    ? recoveryReleaseLogoDataUrl
                    : '') ||
                  (releaseRequestLogoDataUrl && !releaseLogoPreviewFailed
                    ? releaseRequestLogoDataUrl
                    : '') ||
                  (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');
                const resolvedRightLogo =
                  recoveryReleaseRightLogoDataUrl &&
                  !recoveryReleaseRightLogoPreviewFailed
                    ? recoveryReleaseRightLogoDataUrl
                    : '';

                const sampleRecoveryReleaseData: RecoveryReleaseSheetData = {
                  organizationAmharicName:
                    recoveryReleaseHeaderAmharic.trim() ||
                    organizationNameAmharic.trim() ||
                    'የኢትዮጵያ መድን ድርጅት',
                  organizationEnglishName: organizationName || 'MCS',
                  organizationShortName:
                    organizationShortName || organizationName || 'MCS',
                  districtAmharicName:
                    recoveryReleaseDistrictAmharic.trim() ||
                    'ደቡብ ምስራቅ ዲስትሪክት',
                  headerLogoLayout: recoveryReleaseLogoLayout,
                  safeLogoUrl: resolvedLeftLogo || undefined,
                  safeRightLogoUrl: resolvedRightLogo || undefined,
                  showLogos: recoveryReleaseShowLogos,
                  showSignatureLine: recoveryReleaseShowSignatureLine,
                  titleAmharic:
                    recoveryReleaseTitleAmharic.trim() ||
                    DEFAULT_RECOVERY_RELEASE_TITLE_AMHARIC,
                  titleEnglish:
                    recoveryReleaseTitleEnglish.trim() ||
                    DEFAULT_RECOVERY_RELEASE_TITLE_ENGLISH,
                  claimFileNo: '04063112010002626',
                  requestDate: '2026-12-01',
                  requestDateFormat: recoveryReleaseDateFormat,
                  recoveryLocation:
                    recoveryReleaseDefaultLocation.trim() ||
                    DEFAULT_RECOVERY_RELEASE_LOCATION,
                  garageName: 'ታምሪን ሞተርስ',
                  cityLocation:
                    recoveryReleaseDefaultCity.trim() ||
                    DEFAULT_RECOVERY_RELEASE_CITY,
                  plateNumber: '2-B88956አአ',
                  insuredName: 'ሰለማዊት አለቀ',
                  vehicleType: 'Toyota Hilux Pickup',
                  bodyParagraph1:
                    recoveryReleaseBodyParagraph1.trim() ||
                    DEFAULT_RECOVERY_RELEASE_BODY_1,
                  bodyParagraph2:
                    recoveryReleaseBodyParagraph2.trim() ||
                    DEFAULT_RECOVERY_RELEASE_BODY_2,
                  closingText:
                    recoveryReleaseClosingText.trim() ||
                    DEFAULT_RECOVERY_RELEASE_CLOSING,
                  preparedByName: 'Mekdes Alemu',
                  preparedByRole: 'Claim Adjuster',
                  branchName: 'South East District',
                  claimRef: '04063112010002626',
                };

                const sampleTokens = {
                  plateNumber: sampleRecoveryReleaseData.plateNumber,
                  insuredName: sampleRecoveryReleaseData.insuredName,
                  districtName: sampleRecoveryReleaseData.districtAmharicName,
                  claimNumber: sampleRecoveryReleaseData.claimFileNo,
                  garageName: sampleRecoveryReleaseData.garageName,
                  recoveryLocation: sampleRecoveryReleaseData.recoveryLocation,
                };

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Recovery Release Preview
                      </h4>
                      <button
                        type="button"
                        disabled={downloadingSampleRecoveryReleasePdf}
                        onClick={async () => {
                          if (downloadingSampleRecoveryReleasePdf) return;
                          setDownloadingSampleRecoveryReleasePdf(true);
                          try {
                            await downloadRecoveryReleasePdf(
                              sampleRecoveryReleaseData
                            );
                          } finally {
                            setDownloadingSampleRecoveryReleasePdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3 w-3" />
                        {downloadingSampleRecoveryReleasePdf
                          ? 'Generating PDF...'
                          : 'Download Sample PDF'}
                      </button>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                      <RecoveryReleaseHeaderBlock
                        data={sampleRecoveryReleaseData}
                        compact
                      />
                      <div className="border-y border-slate-800 py-1.5 text-center">
                        <p className="text-xs font-bold text-slate-900">
                          {sampleRecoveryReleaseData.titleAmharic}
                        </p>
                        <p className="text-[10px] font-semibold tracking-wider text-slate-700">
                          {sampleRecoveryReleaseData.titleEnglish}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-800">
                        <span>
                          ቀን፡{' '}
                          <span className="font-mono tabular-nums">
                            {formatRecoveryReleaseDateDisplay(
                              sampleRecoveryReleaseData.requestDate,
                              sampleRecoveryReleaseData.requestDateFormat
                            )}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums">
                          ማ.ቁ: {sampleRecoveryReleaseData.claimFileNo}
                        </span>
                      </div>
                      <p className="text-[11px] font-bold text-slate-900">
                        ለ {sampleRecoveryReleaseData.recoveryLocation} (
                        {sampleRecoveryReleaseData.cityLocation})
                      </p>
                      <div className="space-y-1.5 text-[10.5px] leading-relaxed text-slate-900">
                        <p>
                          {renderRecoveryParagraphJsx(
                            sampleRecoveryReleaseData.bodyParagraph1,
                            sampleTokens
                          )}
                        </p>
                        <p>
                          {renderRecoveryParagraphJsx(
                            sampleRecoveryReleaseData.bodyParagraph2,
                            sampleTokens
                          )}
                        </p>
                      </div>
                      <p className="text-[10.5px] font-medium text-slate-900">
                        {sampleRecoveryReleaseData.closingText}
                      </p>
                      {recoveryReleaseShowSignatureLine && (
                        <div className="flex justify-end pt-2">
                          <div className="min-w-[140px] border-t border-slate-500 pt-1 text-[9.5px] text-slate-700">
                            <p className="font-semibold">
                              {sampleRecoveryReleaseData.preparedByName}
                            </p>
                            <p>{sampleRecoveryReleaseData.preparedByRole}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 10. Client Post-Repair Satisfaction Form Design */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    10. Client Post-Repair Satisfaction Form Design (የደንበኛ የጥገና እርካታ መግለጫ ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Design the Client Satisfaction Form filled by the insured client after Surveyor Post-Repair Assessment passes and before Garage Release Request preparation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSatisfactionFormLogoDataUrl('');
                    setSatisfactionFormRightLogoDataUrl('');
                    setSatisfactionFormLogoLayout('standard');
                    setSatisfactionFormHeaderAmharic('የኢትዮጵያ መድን ድርጅት');
                    setSatisfactionFormDistrictAmharic('');
                    setSatisfactionFormTitleAmharic(
                      DEFAULT_SATISFACTION_TITLE_AMHARIC
                    );
                    setSatisfactionFormTitleEnglish(
                      DEFAULT_SATISFACTION_TITLE_ENGLISH
                    );
                    setSatisfactionFormSubtitleLine1Amharic(
                      DEFAULT_SATISFACTION_SUBTITLE_LINE1
                    );
                    setSatisfactionFormSubtitleLine2Amharic(
                      DEFAULT_SATISFACTION_SUBTITLE_LINE2
                    );
                    setSatisfactionFormUnchangedPartsHeading(
                      DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING
                    );
                    setSatisfactionFormEnglishDeclarationText(
                      DEFAULT_SATISFACTION_ENGLISH_DECLARATION
                    );
                    setSatisfactionFormShowEnglishSection(true);
                    setSatisfactionFormIntroText(DEFAULT_SATISFACTION_INTRO);
                    setSatisfactionFormDeclarationText(
                      DEFAULT_SATISFACTION_DECLARATION
                    );
                    setSatisfactionFormSignatureLabel(
                      DEFAULT_SATISFACTION_SIGNATURE_LABEL
                    );
                    setSatisfactionFormDefaultCity(DEFAULT_SATISFACTION_CITY);
                    setSatisfactionFormDateFormat('ec');
                    setSatisfactionFormShowLogos(true);
                    setSatisfactionFormShowSignatureLine(true);
                    setSatisfactionLogoPreviewFailed(false);
                    setSatisfactionRightLogoPreviewFailed(false);
                    if (satisfactionFileInputRef.current) {
                      satisfactionFileInputRef.current.value = '';
                    }
                    if (satisfactionRightFileInputRef.current) {
                      satisfactionRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Satisfaction Fields
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Left Organization Logo
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Left Logo
                      <input
                        ref={satisfactionFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Client Satisfaction left logo',
                            satisfactionFileInputRef.current,
                            (url) => {
                              setSatisfactionFormLogoDataUrl(url);
                              setSatisfactionLogoPreviewFailed(false);
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {satisfactionFormLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setSatisfactionFormLogoDataUrl('');
                          setSatisfactionLogoPreviewFailed(false);
                          if (satisfactionFileInputRef.current) {
                            satisfactionFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      satisfactionFormLogoDataUrl.startsWith('data:')
                        ? ''
                        : satisfactionFormLogoDataUrl
                    }
                    placeholder={
                      satisfactionFormLogoDataUrl.startsWith('data:')
                        ? 'Uploaded left logo active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setSatisfactionFormLogoDataUrl(e.target.value);
                      setSatisfactionLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Right Secondary Emblem
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Right Emblem
                      <input
                        ref={satisfactionRightFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Client Satisfaction right emblem',
                            satisfactionRightFileInputRef.current,
                            (url) => {
                              setSatisfactionFormRightLogoDataUrl(url);
                              setSatisfactionRightLogoPreviewFailed(false);
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {satisfactionFormRightLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setSatisfactionFormRightLogoDataUrl('');
                          setSatisfactionRightLogoPreviewFailed(false);
                          if (satisfactionRightFileInputRef.current) {
                            satisfactionRightFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      satisfactionFormRightLogoDataUrl.startsWith('data:')
                        ? ''
                        : satisfactionFormRightLogoDataUrl
                    }
                    placeholder={
                      satisfactionFormRightLogoDataUrl.startsWith('data:')
                        ? 'Uploaded right emblem active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setSatisfactionFormRightLogoDataUrl(e.target.value);
                      setSatisfactionRightLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Layout Style
                  </label>
                  <select
                    value={satisfactionFormLogoLayout}
                    onChange={(e) =>
                      setSatisfactionFormLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">Standard 3-Column Header</option>
                    <option value="centered">Centered Emblem Header</option>
                    <option value="banner">Full-Width Banner Logo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Date Format
                  </label>
                  <select
                    value={satisfactionFormDateFormat}
                    onChange={(e) =>
                      setSatisfactionFormDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="ec">Ethiopian Calendar Numeric (EC)</option>
                    <option value="both">Both (GC &amp; EC)</option>
                    <option value="gc">Gregorian Calendar Only (GC)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Header
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={satisfactionFormHeaderAmharic}
                    onChange={(e) =>
                      setSatisfactionFormHeaderAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization English Header
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={satisfactionFormTitleEnglish}
                    onChange={(e) =>
                      setSatisfactionFormTitleEnglish(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Certificate Heading Line 1 (Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={satisfactionFormSubtitleLine1Amharic}
                    onChange={(e) =>
                      setSatisfactionFormSubtitleLine1Amharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Certificate Heading Line 2 (Underlined)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={satisfactionFormSubtitleLine2Amharic}
                    onChange={(e) =>
                      setSatisfactionFormSubtitleLine2Amharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default District / Branch Header (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={satisfactionFormDistrictAmharic}
                    onChange={(e) =>
                      setSatisfactionFormDistrictAmharic(e.target.value)
                    }
                    placeholder="Leave blank to match official EIC center header"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Unchanged Damaged Parts Heading
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={satisfactionFormUnchangedPartsHeading}
                    onChange={(e) =>
                      setSatisfactionFormUnchangedPartsHeading(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Amharic Discharge Statement (supports {'{{plateNumber}}'}, {'{{insuredName}}'}, {'{{garageName}}'})
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={satisfactionFormIntroText}
                    onChange={(e) =>
                      setSatisfactionFormIntroText(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    English Discharge Paragraph (supports {'{{plateNumber}}'}, {'{{accidentDate}}'})
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={satisfactionFormEnglishDeclarationText}
                    onChange={(e) =>
                      setSatisfactionFormEnglishDeclarationText(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={satisfactionFormShowLogos}
                      onChange={(e) =>
                        setSatisfactionFormShowLogos(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Header Logos
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={satisfactionFormShowEnglishSection}
                      onChange={(e) =>
                        setSatisfactionFormShowEnglishSection(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show English Discharge Section
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={satisfactionFormShowSignatureLine}
                      onChange={(e) =>
                        setSatisfactionFormShowSignatureLine(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Signature Lines
                    </span>
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              {(() => {
                const resolvedLeftLogo =
                  (satisfactionFormLogoDataUrl &&
                  !satisfactionLogoPreviewFailed
                    ? satisfactionFormLogoDataUrl
                    : '') ||
                  (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');
                const resolvedRightLogo =
                  satisfactionFormRightLogoDataUrl &&
                  !satisfactionRightLogoPreviewFailed
                    ? satisfactionFormRightLogoDataUrl
                    : '';

                const sampleSatisfactionData: ClientSatisfactionSheetData = {
                  organizationAmharicName:
                    satisfactionFormHeaderAmharic.trim() ||
                    organizationNameAmharic.trim() ||
                    'የኢትዮጵያ መድን ድርጅት',
                  organizationEnglishName: organizationName || 'Ethiopian Insurance Corporation',
                  organizationShortName:
                    organizationShortName || organizationName || 'EIC',
                  districtAmharicName: satisfactionFormDistrictAmharic.trim(),
                  headerLogoLayout: satisfactionFormLogoLayout,
                  safeLogoUrl: resolvedLeftLogo || undefined,
                  safeRightLogoUrl: resolvedRightLogo || undefined,
                  showLogos: satisfactionFormShowLogos,
                  showSignatureLine: satisfactionFormShowSignatureLine,
                  titleAmharic:
                    satisfactionFormTitleAmharic.trim() ||
                    DEFAULT_SATISFACTION_TITLE_AMHARIC,
                  titleEnglish:
                    satisfactionFormTitleEnglish.trim() ||
                    DEFAULT_SATISFACTION_TITLE_ENGLISH,
                  subtitleLine1Amharic:
                    satisfactionFormSubtitleLine1Amharic.trim() ||
                    DEFAULT_SATISFACTION_SUBTITLE_LINE1,
                  subtitleLine2Amharic:
                    satisfactionFormSubtitleLine2Amharic.trim() ||
                    DEFAULT_SATISFACTION_SUBTITLE_LINE2,
                  unchangedPartsHeading:
                    satisfactionFormUnchangedPartsHeading.trim() ||
                    DEFAULT_SATISFACTION_UNCHANGED_PARTS_HEADING,
                  englishDeclarationText:
                    satisfactionFormEnglishDeclarationText.trim() ||
                    DEFAULT_SATISFACTION_ENGLISH_DECLARATION,
                  showEnglishSection: satisfactionFormShowEnglishSection,
                  introText:
                    satisfactionFormIntroText.trim() ||
                    DEFAULT_SATISFACTION_INTRO,
                  declarationText:
                    satisfactionFormDeclarationText.trim() ||
                    DEFAULT_SATISFACTION_DECLARATION,
                  signatureLabel:
                    satisfactionFormSignatureLabel.trim() ||
                    DEFAULT_SATISFACTION_SIGNATURE_LABEL,
                  cityLocation:
                    satisfactionFormDefaultCity.trim() ||
                    DEFAULT_SATISFACTION_CITY,
                  claimFileNo: 'GOFA/MT/184/2026',
                  workOrderId: 'WO-2026-0042',
                  garageName: 'ታምሪን ሞተርስ',
                  plateNumber: '03-A11864ET',
                  insuredName: 'ግርማ ቶሌሳ',
                  receiverName: 'ግርማ ቶሌሳ',
                  accidentDate: '2026-11-12',
                  unchangedDamagedParts: '',
                  signedDate: '2026-12-01',
                  dateFormat: satisfactionFormDateFormat,
                  overallSatisfaction: 'Very Satisfied',
                  repairQualityRating: 'Very Satisfied',
                  timelinessRating: 'Satisfied',
                  serviceCommunicationRating: 'Very Satisfied',
                  vehicleCleanAndComplete: true,
                  satisfiedConfirmed: true,
                  comments: '',
                  signatureName: 'ግርማ ቶሌሳ',
                  submittedAt: '2026-12-01',
                  branchName: 'South East District',
                  claimRef: 'GOFA/MT/184/2026',
                };

                const previewAccidentDate = formatSatisfactionDateDisplay(
                  sampleSatisfactionData.accidentDate,
                  sampleSatisfactionData.dateFormat
                );
                const previewSignedDate = formatSatisfactionDateDisplay(
                  sampleSatisfactionData.signedDate,
                  sampleSatisfactionData.dateFormat
                );
                const renderMiniInterpolated = (tpl: string) =>
                  tpl
                    .replace(/\{\{\s*plateNumber\s*\}\}/g, sampleSatisfactionData.plateNumber)
                    .replace(/\{\{\s*insuredName\s*\}\}/g, sampleSatisfactionData.insuredName)
                    .replace(/\{\{\s*garageName\s*\}\}/g, sampleSatisfactionData.garageName)
                    .replace(/\{\{\s*accidentDate\s*\}\}/g, previewAccidentDate);

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Satisfaction Form Preview
                      </h4>
                      <button
                        type="button"
                        disabled={downloadingSampleSatisfactionPdf}
                        onClick={async () => {
                          if (downloadingSampleSatisfactionPdf) return;
                          setDownloadingSampleSatisfactionPdf(true);
                          try {
                            await downloadClientSatisfactionPdf(
                              sampleSatisfactionData
                            );
                          } finally {
                            setDownloadingSampleSatisfactionPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3 w-3" />
                        {downloadingSampleSatisfactionPdf
                          ? 'Generating PDF...'
                          : 'Download Sample PDF'}
                      </button>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                      <ClientSatisfactionHeaderBlock
                        data={sampleSatisfactionData}
                        compact
                      />
                      <div className="text-center pt-1">
                        <p className="text-xs font-bold text-slate-900">
                          {sampleSatisfactionData.subtitleLine1Amharic}
                        </p>
                        <p className="text-xs font-bold text-slate-900 underline underline-offset-2">
                          {sampleSatisfactionData.subtitleLine2Amharic}
                        </p>
                      </div>
                      <p className="text-[10px] leading-relaxed text-slate-800 text-justify">
                        {renderMiniInterpolated(sampleSatisfactionData.introText)}
                      </p>
                      <div className="space-y-0.5 text-[9.5px] text-slate-800">
                        <p>
                          <strong>የመድን ገቢው ስም:</strong> {sampleSatisfactionData.insuredName}
                        </p>
                        <p>
                          <strong>የተረካቢው ስም:</strong> {sampleSatisfactionData.receiverName}
                        </p>
                        <p className="pl-8">
                          <strong>ፊርማ:</strong> ________________ · <strong>ቀን:</strong>{' '}
                          <span className="font-mono">{previewSignedDate}</span>
                        </p>
                      </div>
                      <div className="pt-1">
                        <p className="text-[9.5px] font-bold text-slate-900">
                          {sampleSatisfactionData.unchangedPartsHeading}
                        </p>
                        <div className="mt-1 space-y-1.5">
                          {[0, 1, 2].map((idx) => (
                            <div
                              key={idx}
                              className="h-2.5 border-b border-dashed border-slate-500"
                            />
                          ))}
                        </div>
                      </div>
                      {satisfactionFormShowEnglishSection && (
                        <div className="pt-1 font-serif italic text-[9.5px] leading-relaxed text-slate-800">
                          <p>
                            {renderMiniInterpolated(
                              sampleSatisfactionData.englishDeclarationText
                            )}
                          </p>
                          {satisfactionFormShowSignatureLine && (
                            <div className="mt-1 pl-10 space-y-0.5">
                              <p>Name: {sampleSatisfactionData.receiverName}</p>
                              <p>Signature: ________________</p>
                              <p>Date: {previewSignedDate}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 11. Post-Repair Technical Assessment Form Design */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    11. Post-Repair Technical Assessment Form Design (ከጥገና በኋላ የተሽከርካሪ ምርመራ ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Configure the official EIC Damage Vehicle Request &amp; Survey Report sheet and technical checklist completed by the Surveyor.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPostRepairAssessmentLogoDataUrl('');
                    setPostRepairAssessmentRightLogoDataUrl('');
                    setPostRepairAssessmentLogoLayout('standard');
                    setPostRepairAssessmentHeaderAmharic('የኢትዮጵያ መድን ድርጅት');
                    setPostRepairAssessmentDistrictAmharic('');
                    setPostRepairAssessmentTitleAmharic(
                      DEFAULT_POST_REPAIR_TITLE_AMHARIC
                    );
                    setPostRepairAssessmentTitleEnglish(
                      DEFAULT_POST_REPAIR_TITLE_ENGLISH
                    );
                    setPostRepairAssessmentRequestTitle(
                      DEFAULT_POST_REPAIR_REQUEST_TITLE
                    );
                    setPostRepairAssessmentToLabel(DEFAULT_POST_REPAIR_TO_LABEL);
                    setPostRepairAssessmentFromLabel(
                      DEFAULT_POST_REPAIR_FROM_LABEL
                    );
                    setPostRepairAssessmentKindLabel(
                      DEFAULT_POST_REPAIR_KIND_LABEL
                    );
                    setPostRepairAssessmentSurveyReportHeading(
                      DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING
                    );
                    setPostRepairAssessmentIntroNote(DEFAULT_POST_REPAIR_INTRO);
                    setPostRepairAssessmentChecklistItemsText(
                      DEFAULT_POST_REPAIR_CHECKLIST_LABELS.join('\n')
                    );
                    setPostRepairAssessmentTermsNote(DEFAULT_POST_REPAIR_TERMS);
                    setPostRepairAssessmentDateFormat('ec');
                    setPostRepairAssessmentShowLogos(true);
                    setPostRepairAssessmentShowSignatureLine(true);
                    setPostRepairLogoPreviewFailed(false);
                    setPostRepairRightLogoPreviewFailed(false);
                    if (postRepairFileInputRef.current) {
                      postRepairFileInputRef.current.value = '';
                    }
                    if (postRepairRightFileInputRef.current) {
                      postRepairRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Post-Repair Fields
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Left Organization Logo
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Left Logo
                      <input
                        ref={postRepairFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Post-Repair Assessment left logo',
                            postRepairFileInputRef.current,
                            (url) => {
                              setPostRepairAssessmentLogoDataUrl(url);
                              setPostRepairLogoPreviewFailed(false);
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {postRepairAssessmentLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPostRepairAssessmentLogoDataUrl('');
                          setPostRepairLogoPreviewFailed(false);
                          if (postRepairFileInputRef.current) {
                            postRepairFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      postRepairAssessmentLogoDataUrl.startsWith('data:')
                        ? ''
                        : postRepairAssessmentLogoDataUrl
                    }
                    placeholder={
                      postRepairAssessmentLogoDataUrl.startsWith('data:')
                        ? 'Uploaded left logo active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setPostRepairAssessmentLogoDataUrl(e.target.value);
                      setPostRepairLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Right Secondary Emblem
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Right Emblem
                      <input
                        ref={postRepairRightFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Post-Repair Assessment right emblem',
                            postRepairRightFileInputRef.current,
                            (url) => {
                              setPostRepairAssessmentRightLogoDataUrl(url);
                              setPostRepairRightLogoPreviewFailed(false);
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {postRepairAssessmentRightLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPostRepairAssessmentRightLogoDataUrl('');
                          setPostRepairRightLogoPreviewFailed(false);
                          if (postRepairRightFileInputRef.current) {
                            postRepairRightFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      postRepairAssessmentRightLogoDataUrl.startsWith('data:')
                        ? ''
                        : postRepairAssessmentRightLogoDataUrl
                    }
                    placeholder={
                      postRepairAssessmentRightLogoDataUrl.startsWith('data:')
                        ? 'Uploaded right emblem active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setPostRepairAssessmentRightLogoDataUrl(e.target.value);
                      setPostRepairRightLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Layout Style
                  </label>
                  <select
                    value={postRepairAssessmentLogoLayout}
                    onChange={(e) =>
                      setPostRepairAssessmentLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">Standard 3-Column Header</option>
                    <option value="centered">Centered Emblem Header</option>
                    <option value="banner">Full-Width Banner Logo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Date Format
                  </label>
                  <select
                    value={postRepairAssessmentDateFormat}
                    onChange={(e) =>
                      setPostRepairAssessmentDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'ec')
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="ec">Ethiopian Calendar Numeric (EC)</option>
                    <option value="both">Both (GC &amp; EC)</option>
                    <option value="gc">Gregorian Calendar Only (GC)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentHeaderAmharic}
                    onChange={(e) =>
                      setPostRepairAssessmentHeaderAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default District / Branch Header
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentDistrictAmharic}
                    onChange={(e) =>
                      setPostRepairAssessmentDistrictAmharic(e.target.value)
                    }
                    placeholder="Defaults to active branch"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentTitleAmharic}
                    onChange={(e) =>
                      setPostRepairAssessmentTitleAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (English) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentTitleEnglish}
                    onChange={(e) =>
                      setPostRepairAssessmentTitleEnglish(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Request Banner Title *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentRequestTitle}
                    onChange={(e) =>
                      setPostRepairAssessmentRequestTitle(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default TO:- Recipient
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentToLabel}
                    onChange={(e) =>
                      setPostRepairAssessmentToLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default FROM:- Department
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentFromLabel}
                    onChange={(e) =>
                      setPostRepairAssessmentFromLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default KIND OF SURVEY REQUESTED:-
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={postRepairAssessmentKindLabel}
                    onChange={(e) =>
                      setPostRepairAssessmentKindLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Survey Report Section Heading
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={postRepairAssessmentSurveyReportHeading}
                    onChange={(e) =>
                      setPostRepairAssessmentSurveyReportHeading(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Inspection Intro Note
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={postRepairAssessmentIntroNote}
                    onChange={(e) =>
                      setPostRepairAssessmentIntroNote(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Verification Checklist Items (One per line, max 20)
                  </label>
                  <textarea
                    rows={5}
                    value={postRepairAssessmentChecklistItemsText}
                    onChange={(e) =>
                      setPostRepairAssessmentChecklistItemsText(e.target.value)
                    }
                    placeholder="Enter one post-repair inspection checklist item per line..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Closing / Next-Step Note
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={postRepairAssessmentTermsNote}
                    onChange={(e) =>
                      setPostRepairAssessmentTermsNote(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={postRepairAssessmentShowLogos}
                      onChange={(e) =>
                        setPostRepairAssessmentShowLogos(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Header Logos
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={postRepairAssessmentShowSignatureLine}
                      onChange={(e) =>
                        setPostRepairAssessmentShowSignatureLine(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Surveyor &amp; Garage Signatures
                    </span>
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              {(() => {
                const resolvedLeftLogo =
                  (postRepairAssessmentLogoDataUrl &&
                  !postRepairLogoPreviewFailed
                    ? postRepairAssessmentLogoDataUrl
                    : '') ||
                  (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');
                const resolvedRightLogo =
                  postRepairAssessmentRightLogoDataUrl &&
                  !postRepairRightLogoPreviewFailed
                    ? postRepairAssessmentRightLogoDataUrl
                    : '';
                const parsedChecklist = postRepairAssessmentChecklistItemsText
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .slice(0, 20);
                const checklistItems = (
                  parsedChecklist.length
                    ? parsedChecklist
                    : DEFAULT_POST_REPAIR_CHECKLIST_LABELS
                ).map((label, idx) => ({
                  id: `preview-item-${idx + 1}`,
                  label,
                  status: 'Satisfactory' as const,
                  remarks: 'Verified',
                }));

                const samplePostRepairData: PostRepairAssessmentSheetData = {
                  organizationAmharicName:
                    postRepairAssessmentHeaderAmharic.trim() ||
                    organizationNameAmharic.trim() ||
                    'የኢትዮጵያ መድን ድርጅት',
                  organizationEnglishName:
                    organizationName || 'Ethiopian Insurance Corporation',
                  organizationShortName:
                    organizationShortName || organizationName || 'EIC',
                  districtAmharicName:
                    postRepairAssessmentDistrictAmharic.trim() ||
                    'SOUTH EAST DISTRICT',
                  headerLogoLayout: postRepairAssessmentLogoLayout,
                  safeLogoUrl: resolvedLeftLogo || undefined,
                  safeRightLogoUrl: resolvedRightLogo || undefined,
                  showLogos: postRepairAssessmentShowLogos,
                  showSignatureLine: postRepairAssessmentShowSignatureLine,
                  titleAmharic:
                    postRepairAssessmentTitleAmharic.trim() ||
                    DEFAULT_POST_REPAIR_TITLE_AMHARIC,
                  titleEnglish:
                    postRepairAssessmentTitleEnglish.trim() ||
                    DEFAULT_POST_REPAIR_TITLE_ENGLISH,
                  requestHeaderSubtitle:
                    postRepairAssessmentRequestTitle.trim() ||
                    DEFAULT_POST_REPAIR_REQUEST_TITLE,
                  toRecipient:
                    postRepairAssessmentToLabel.trim() ||
                    DEFAULT_POST_REPAIR_TO_LABEL,
                  fromDepartment:
                    postRepairAssessmentFromLabel.trim() ||
                    DEFAULT_POST_REPAIR_FROM_LABEL,
                  accidentCauseDescription: 'Collision',
                  reportRequiredForPlate: '03-A11864ET',
                  kindOfSurveyRequested:
                    postRepairAssessmentKindLabel.trim() ||
                    DEFAULT_POST_REPAIR_KIND_LABEL,
                  requestedByName: 'Ruthm',
                  placeOfInspection: 'Around Kera 09-17-66-08-65',
                  surveyReportHeading:
                    postRepairAssessmentSurveyReportHeading.trim() ||
                    DEFAULT_POST_REPAIR_SURVEY_REPORT_HEADING,
                  introNote: postRepairAssessmentIntroNote.trim(),
                  termsNote: postRepairAssessmentTermsNote.trim(),
                  claimFileNo: 'GOFA/MT/184/2026',
                  workOrderId: 'WO-2026-0042',
                  garageName: 'ታምሪን ሞተርስ',
                  plateNumber: '03-A11864ET',
                  insuredName: 'Girma Tolesa',
                  vehicleType: 'Toyota Hilux Pickup',
                  assessmentDate: '2026-12-11',
                  assessmentDateFormat: postRepairAssessmentDateFormat,
                  checklistItems,
                  replacedPartsVerified: true,
                  oldPartsReturned: true,
                  paintAndBodyQuality: 'Excellent',
                  mechanicalAndRoadTest: 'Passed',
                  overallResult: 'Accepted',
                  findings:
                    'All authorized repair works completed cleanly and road-tested.',
                  assessedByName: 'Abebe Bekele',
                  assessedByRole: 'Surveyor',
                  branchName: 'South East District',
                  claimRef: 'GOFA/MT/184/2026',
                };

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Post-Repair Assessment Preview
                      </h4>
                      <button
                        type="button"
                        disabled={downloadingSamplePostRepairPdf}
                        onClick={async () => {
                          if (downloadingSamplePostRepairPdf) return;
                          setDownloadingSamplePostRepairPdf(true);
                          try {
                            await downloadPostRepairAssessmentPdf(
                              samplePostRepairData
                            );
                          } finally {
                            setDownloadingSamplePostRepairPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3 w-3" />
                        {downloadingSamplePostRepairPdf
                          ? 'Generating PDF...'
                          : 'Download Sample PDF'}
                      </button>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                      <PostRepairAssessmentHeaderBlock
                        data={samplePostRepairData}
                        compact
                      />
                      <div className="border-b border-slate-800 pb-1 text-center">
                        <p className="text-[9.5px] font-bold text-slate-700">
                          {samplePostRepairData.titleAmharic} ·{' '}
                          {samplePostRepairData.titleEnglish}
                        </p>
                      </div>
                      <div className="flex justify-end text-[9.5px] text-slate-800">
                        <div className="space-y-0.5 text-right">
                          <p>
                            <strong>DATE</strong>{' '}
                            <span className="font-mono tabular-nums">
                              {formatPostRepairDateDisplay(
                                samplePostRepairData.assessmentDate,
                                samplePostRepairData.assessmentDateFormat
                              )}
                            </span>
                          </p>
                          <p>
                            <strong>REF.NO</strong>{' '}
                            <span className="font-mono font-bold">
                              {samplePostRepairData.claimFileNo}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="space-y-0.5 text-[9.5px] text-slate-800">
                        <p>
                          <strong>TO:-</strong> {samplePostRepairData.toRecipient}
                        </p>
                        <p>
                          <strong>FROM:-</strong> {samplePostRepairData.fromDepartment}
                        </p>
                        <p>
                          <strong>INSURED:-</strong> {samplePostRepairData.insuredName}
                        </p>
                        <p>
                          <strong>CLAIM No:-</strong>{' '}
                          <span className="font-mono">{samplePostRepairData.claimFileNo}</span> ·{' '}
                          <strong>PLATE NO.:-</strong>{' '}
                          <span className="font-mono">{samplePostRepairData.plateNumber}</span>
                        </p>
                        <p>
                          <strong>DESCRIPTION AND CAUSE OF ACCIDENT:-</strong>{' '}
                          {samplePostRepairData.accidentCauseDescription}
                        </p>
                        <p>
                          <strong>KIND OF SURVEY REQUESTED:-</strong>{' '}
                          {samplePostRepairData.kindOfSurveyRequested}
                        </p>
                        <p>
                          <strong>REQUESTED BY:</strong> {samplePostRepairData.requestedByName} ·{' '}
                          <strong>PLACE:</strong> {samplePostRepairData.placeOfInspection}
                        </p>
                      </div>
                      <div className="border-t border-slate-800 pt-1.5">
                        <p className="text-[9.5px] font-bold text-slate-900">
                          {samplePostRepairData.surveyReportHeading}
                        </p>
                        <p className="text-[9.5px] text-slate-800">
                          <strong>TYPE OF VEHICLE:</strong>{' '}
                          <span className="underline">{samplePostRepairData.vehicleType}</span>
                        </p>
                        <div className="mt-1 space-y-1.5">
                          <p className="border-b border-slate-400 pb-0.5 text-[9.5px] text-slate-800">
                            {samplePostRepairData.findings}
                          </p>
                          <div className="h-2 border-b border-slate-400" />
                          <div className="h-2 border-b border-slate-400" />
                        </div>
                      </div>
                      <p className="text-[9.5px] font-semibold text-emerald-800">
                        Accepted ({checklistItems.length} verification checkpoints)
                      </p>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* 12. Policy & Claim Verification Form Design */}
        <div className="border-t border-slate-200 pt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    12. Policy &amp; Claim Verification Form Design (የመድን ውልና የካሣ ማረጋገጫ ቅጽ)
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Configure the printable Policy &amp; Claim Verification sheet available after underwriting approval.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPolicyVerificationLogoDataUrl('');
                    setPolicyVerificationRightLogoDataUrl('');
                    setPolicyVerificationLogoLayout('standard');
                    setPolicyVerificationHeaderAmharic(
                      DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC
                    );
                    setPolicyVerificationDistrictAmharic('');
                    setPolicyVerificationTitleAmharic(
                      DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC
                    );
                    setPolicyVerificationTitleEnglish(
                      DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH
                    );
                    setPolicyVerificationSectionATitle(
                      DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE
                    );
                    setPolicyVerificationSectionBTitle(
                      DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE
                    );
                    setPolicyVerificationSectionCTitle(
                      DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE
                    );
                    setPolicyVerificationPreparedByLabel(
                      DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL
                    );
                    setPolicyVerificationApprovedByLabel(
                      DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL
                    );
                    setPolicyVerificationTermsNote(
                      DEFAULT_POLICY_VERIFICATION_TERMS_NOTE
                    );
                    setPolicyVerificationDateFormat('both');
                    setPolicyVerificationShowLogos(true);
                    setPolicyVerificationShowThirdPartyLimits(true);
                    setPolicyVerificationShowSignatureLine(true);
                    setPolicyVerificationLogoPreviewFailed(false);
                    setPolicyVerificationRightLogoPreviewFailed(false);
                    if (policyVerificationFileInputRef.current) {
                      policyVerificationFileInputRef.current.value = '';
                    }
                    if (policyVerificationRightFileInputRef.current) {
                      policyVerificationRightFileInputRef.current.value = '';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Verification Fields
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Left Organization Logo
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Left Logo
                      <input
                        ref={policyVerificationFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Policy Verification left logo',
                            policyVerificationFileInputRef.current,
                            (url) => {
                              setPolicyVerificationLogoDataUrl(url);
                              setPolicyVerificationLogoPreviewFailed(false);
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {policyVerificationLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPolicyVerificationLogoDataUrl('');
                          setPolicyVerificationLogoPreviewFailed(false);
                          if (policyVerificationFileInputRef.current) {
                            policyVerificationFileInputRef.current.value = '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      policyVerificationLogoDataUrl.startsWith('data:')
                        ? ''
                        : policyVerificationLogoDataUrl
                    }
                    placeholder={
                      policyVerificationLogoDataUrl.startsWith('data:')
                        ? 'Uploaded left logo active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setPolicyVerificationLogoDataUrl(e.target.value);
                      setPolicyVerificationLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Right Secondary Emblem
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
                      <ImagePlus className="h-3.5 w-3.5 text-[#0d1b2a]" />
                      Upload Right Emblem
                      <input
                        ref={policyVerificationRightFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readFormLogoImageFile(
                            e,
                            'Policy Verification right emblem',
                            policyVerificationRightFileInputRef.current,
                            (url) => {
                              setPolicyVerificationRightLogoDataUrl(url);
                              setPolicyVerificationRightLogoPreviewFailed(
                                false
                              );
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                    {policyVerificationRightLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPolicyVerificationRightLogoDataUrl('');
                          setPolicyVerificationRightLogoPreviewFailed(false);
                          if (policyVerificationRightFileInputRef.current) {
                            policyVerificationRightFileInputRef.current.value =
                              '';
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={
                      policyVerificationRightLogoDataUrl.startsWith('data:')
                        ? ''
                        : policyVerificationRightLogoDataUrl
                    }
                    placeholder={
                      policyVerificationRightLogoDataUrl.startsWith('data:')
                        ? 'Uploaded right emblem active'
                        : 'Optional https:// or /assets/... URL'
                    }
                    onChange={(e) => {
                      setPolicyVerificationRightLogoDataUrl(e.target.value);
                      setPolicyVerificationRightLogoPreviewFailed(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Header Layout Style
                  </label>
                  <select
                    value={policyVerificationLogoLayout}
                    onChange={(e) =>
                      setPolicyVerificationLogoLayout(
                        e.target.value === 'banner'
                          ? 'banner'
                          : e.target.value === 'centered'
                          ? 'centered'
                          : 'standard'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="standard">Standard 3-Column Header</option>
                    <option value="centered">Centered Emblem Header</option>
                    <option value="banner">Full-Width Banner Logo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default Date Format
                  </label>
                  <select
                    value={policyVerificationDateFormat}
                    onChange={(e) =>
                      setPolicyVerificationDateFormat(
                        normalizeCalendarDateFormat(e.target.value, 'both')
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="both">Both (GC &amp; EC)</option>
                    <option value="ec">Ethiopian Calendar Numeric (EC)</option>
                    <option value="gc">Gregorian Calendar Only (GC)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Organization Amharic Title
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policyVerificationHeaderAmharic}
                    onChange={(e) =>
                      setPolicyVerificationHeaderAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Default District / Branch Header
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policyVerificationDistrictAmharic}
                    onChange={(e) =>
                      setPolicyVerificationDistrictAmharic(e.target.value)
                    }
                    placeholder="Defaults to active branch"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (Amharic) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policyVerificationTitleAmharic}
                    onChange={(e) =>
                      setPolicyVerificationTitleAmharic(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Form Title (English) *
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policyVerificationTitleEnglish}
                    onChange={(e) =>
                      setPolicyVerificationTitleEnglish(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Section A Heading (Policy &amp; Vehicle Particulars)
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={policyVerificationSectionATitle}
                    onChange={(e) =>
                      setPolicyVerificationSectionATitle(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Section B Heading (Third Party Limits)
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={policyVerificationSectionBTitle}
                    onChange={(e) =>
                      setPolicyVerificationSectionBTitle(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Section C–E Heading (Excess, Previous Claim &amp; Remarks)
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={policyVerificationSectionCTitle}
                    onChange={(e) =>
                      setPolicyVerificationSectionCTitle(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Prepared By Signature Label
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policyVerificationPreparedByLabel}
                    onChange={(e) =>
                      setPolicyVerificationPreparedByLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Approved By Signature Label
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={policyVerificationApprovedByLabel}
                    onChange={(e) =>
                      setPolicyVerificationApprovedByLabel(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Verification Footer Note
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={policyVerificationTermsNote}
                    onChange={(e) =>
                      setPolicyVerificationTermsNote(e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyVerificationShowLogos}
                      onChange={(e) =>
                        setPolicyVerificationShowLogos(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Header Logos
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyVerificationShowThirdPartyLimits}
                      onChange={(e) =>
                        setPolicyVerificationShowThirdPartyLimits(
                          e.target.checked
                        )
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Third Party Limits
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyVerificationShowSignatureLine}
                      onChange={(e) =>
                        setPolicyVerificationShowSignatureLine(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-800"
                    />
                    <span className="font-semibold text-slate-900">
                      Show Signatures
                    </span>
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              {(() => {
                const resolvedLeftLogo =
                  (policyVerificationLogoDataUrl &&
                  !policyVerificationLogoPreviewFailed
                    ? policyVerificationLogoDataUrl
                    : '') ||
                  (logoDataUrl && !logoPreviewFailed ? logoDataUrl : '');
                const resolvedRightLogo =
                  policyVerificationRightLogoDataUrl &&
                  !policyVerificationRightLogoPreviewFailed
                    ? policyVerificationRightLogoDataUrl
                    : '';

                const sampleVerificationData: PolicyVerificationSheetData = {
                  organizationAmharicName:
                    policyVerificationHeaderAmharic.trim() ||
                    organizationNameAmharic.trim() ||
                    DEFAULT_POLICY_VERIFICATION_ORG_AMHARIC,
                  organizationEnglishName:
                    organizationName || 'Ethiopian Insurance Corporation',
                  organizationShortName:
                    organizationShortName || organizationName || 'EIC',
                  districtAmharicName:
                    policyVerificationDistrictAmharic.trim() ||
                    'Bole Branch · ቦሌ ቅርንጫፍ',
                  headerLogoLayout: policyVerificationLogoLayout,
                  safeLogoUrl: resolvedLeftLogo || undefined,
                  safeRightLogoUrl: resolvedRightLogo || undefined,
                  showLogos: policyVerificationShowLogos,
                  showThirdPartyLimits: policyVerificationShowThirdPartyLimits,
                  showSignatureLine: policyVerificationShowSignatureLine,
                  titleAmharic:
                    policyVerificationTitleAmharic.trim() ||
                    DEFAULT_POLICY_VERIFICATION_TITLE_AMHARIC,
                  titleEnglish:
                    policyVerificationTitleEnglish.trim() ||
                    DEFAULT_POLICY_VERIFICATION_TITLE_ENGLISH,
                  sectionATitle:
                    policyVerificationSectionATitle.trim() ||
                    DEFAULT_POLICY_VERIFICATION_SECTION_A_TITLE,
                  sectionBTitle:
                    policyVerificationSectionBTitle.trim() ||
                    DEFAULT_POLICY_VERIFICATION_SECTION_B_TITLE,
                  sectionCTitle:
                    policyVerificationSectionCTitle.trim() ||
                    DEFAULT_POLICY_VERIFICATION_SECTION_C_TITLE,
                  preparedByLabel:
                    policyVerificationPreparedByLabel.trim() ||
                    DEFAULT_POLICY_VERIFICATION_PREPARED_BY_LABEL,
                  approvedByLabel:
                    policyVerificationApprovedByLabel.trim() ||
                    DEFAULT_POLICY_VERIFICATION_APPROVED_BY_LABEL,
                  termsNote: policyVerificationTermsNote.trim(),
                  dateFormat: policyVerificationDateFormat,
                  claimFileNo: 'GOFA/MT/184/2026',
                  claimRef: 'EIC-2026-0184',
                  branchName: 'Bole Branch',
                  verificationStatus: 'Verified',
                  verifiedAt: '2026-12-18',
                  insuredNameDisplay: 'Abebe Kebede (አበበ ከበደ)',
                  plateNumber: 'ET-3-B12456',
                  vehicleMakeYear: 'Toyota Hilux · 2022',
                  policyNo: 'POL-AA-2026-009184',
                  periodOfInsuranceFrom: '2026-01-01',
                  periodOfInsuranceTo: '2026-12-31',
                  chassisNo: 'MR0FB22G901234567',
                  engineNo: '2GD-0891452',
                  sumInsuredETB: 1000000,
                  thirdPartyLimitETB: 100000,
                  thirdPartyLimits: {
                    viatpr: {
                      bodilyInjuryPerPersonBirr: 40000,
                      propertyDamageBirr: 100000,
                      deathBirr: 40000,
                      emergencyMedicalExpenseBirr: 10000,
                    },
                    standard: {
                      deathOrBodilyInjuryPerPersonBirr: 50000,
                      perEventBirr: 100000,
                      propertyDamagePerEventBirr: 100000,
                    },
                  },
                  excessETB: 15000,
                  previousClaim: 'None',
                  remark: 'Comprehensive motor policy active and premiums paid in full.',
                  preparedByName: 'Meron Tadesse',
                  preparedAt: '2026-12-17',
                  approvedByName: 'Dawit Bekele',
                  approvedAt: '2026-12-18',
                };

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Live Verification Form Preview
                      </h4>
                      <button
                        type="button"
                        disabled={downloadingSamplePolicyVerificationPdf}
                        onClick={async () => {
                          if (downloadingSamplePolicyVerificationPdf) return;
                          setDownloadingSamplePolicyVerificationPdf(true);
                          try {
                            await downloadPolicyVerificationPdf(
                              sampleVerificationData
                            );
                          } finally {
                            setDownloadingSamplePolicyVerificationPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3 w-3" />
                        {downloadingSamplePolicyVerificationPdf
                          ? 'Generating PDF...'
                          : 'Download Sample PDF'}
                      </button>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
                      <PolicyVerificationDocumentSheet
                        data={sampleVerificationData}
                        compact
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* Dynamic Footer Fields */}
        <div className="border-t border-slate-200 pt-6 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900">
            13. Dynamic Footer Content
          </h4>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Footer Headline *
              </label>
              <input
                type="text"
                required
                value={footerHeadline}
                onChange={(e) => setFooterHeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Footer Copyright Notice *
              </label>
              <input
                type="text"
                required
                value={footerCopyright}
                onChange={(e) => setFooterCopyright(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Footer Contact &amp; Address Line *
              </label>
              <input
                type="text"
                required
                value={footerContactLine}
                onChange={(e) => setFooterContactLine(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Sidebar Menu Colors */}
        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                14. Sidebar Menu Colors
              </h4>
              <p className="mt-0.5 text-xs text-slate-600">
                Customize the workspace sidebar background color and foreground (text &amp; icon) color.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {SIDEBAR_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSidebarBgColor(preset.bg);
                    setSidebarTextColor(preset.text);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sidebar-bg-color-hex"
                className="block text-xs font-medium text-slate-700"
              >
                Sidebar Background Color *
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Sidebar background color picker"
                  value={
                    HEX_COLOR_RE.test(sidebarBgColor.trim())
                      ? sidebarBgColor.trim()
                      : DEFAULT_SIDEBAR_BG
                  }
                  onChange={(e) => setSidebarBgColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 shrink-0"
                />
                <input
                  id="sidebar-bg-color-hex"
                  type="text"
                  required
                  maxLength={7}
                  value={sidebarBgColor}
                  onChange={(e) => setSidebarBgColor(e.target.value)}
                  placeholder="#ffffff"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sidebar-text-color-hex"
                className="block text-xs font-medium text-slate-700"
              >
                Sidebar Foreground (Text) Color *
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Sidebar foreground color picker"
                  value={
                    HEX_COLOR_RE.test(sidebarTextColor.trim())
                      ? sidebarTextColor.trim()
                      : DEFAULT_SIDEBAR_TEXT
                  }
                  onChange={(e) => setSidebarTextColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 shrink-0"
                />
                <input
                  id="sidebar-text-color-hex"
                  type="text"
                  required
                  maxLength={7}
                  value={sidebarTextColor}
                  onChange={(e) => setSidebarTextColor(e.target.value)}
                  placeholder="#334155"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {contrastRatio !== null && contrastRatio < 3 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Low text contrast detected ({contrastRatio.toFixed(1)}:1). Choose a stronger contrast between background and foreground colors for clear sidebar readability.
            </div>
          )}
        </div>

        {/* Primary & Active Button Colors */}
        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                15. Button Colors
              </h4>
              <p className="mt-0.5 text-xs text-slate-600">
                Customize the primary action button and active sidebar item background and text colors across the portal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {BUTTON_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setButtonBgColor(preset.bg);
                    setButtonTextColor(preset.text);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="button-bg-color-hex"
                className="block text-xs font-medium text-slate-700"
              >
                Button Background Color *
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Button background color picker"
                  value={
                    HEX_COLOR_RE.test(buttonBgColor.trim())
                      ? buttonBgColor.trim()
                      : DEFAULT_BUTTON_BG
                  }
                  onChange={(e) => setButtonBgColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 shrink-0"
                />
                <input
                  id="button-bg-color-hex"
                  type="text"
                  required
                  maxLength={7}
                  value={buttonBgColor}
                  onChange={(e) => setButtonBgColor(e.target.value)}
                  placeholder="#065f46"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="button-text-color-hex"
                className="block text-xs font-medium text-slate-700"
              >
                Button Foreground (Text) Color *
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Button foreground color picker"
                  value={
                    HEX_COLOR_RE.test(buttonTextColor.trim())
                      ? buttonTextColor.trim()
                      : DEFAULT_BUTTON_TEXT
                  }
                  onChange={(e) => setButtonTextColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 shrink-0"
                />
                <input
                  id="button-text-color-hex"
                  type="text"
                  required
                  maxLength={7}
                  value={buttonTextColor}
                  onChange={(e) => setButtonTextColor(e.target.value)}
                  placeholder="#ffffff"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {buttonContrastRatio !== null && buttonContrastRatio < 3 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Low button text contrast detected ({buttonContrastRatio.toFixed(1)}:1). Choose a stronger contrast between button background and text colors for legibility.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
          <button
            type="button"
            disabled={resetting || saving}
            onClick={handleReset}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {resetting ? 'Restoring Defaults...' : 'Reset to Defaults'}
          </button>

          <button
            type="submit"
            disabled={saving || resetting}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--mcms-btn-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving Settings...' : 'Save Dynamic Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
