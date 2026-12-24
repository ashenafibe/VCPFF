/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { BranchesAndFooter } from './components/BranchesAndFooter';
import { ClaimNotificationForm } from './components/ClaimNotificationForm';
import { ClaimTrackerSection } from './components/ClaimTrackerSection';
import { FirstInstallView } from './components/FirstInstallView';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import { PortalLoginView } from './components/PortalLoginView';
import { PortalWorkspace } from './components/PortalWorkspace';
import { WorkflowAndNoticeSection } from './components/WorkflowAndNoticeSection';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { BranchInfo, ClaimRecord, DrivableStatus } from './types/claim';
import { AuthSession, ClientAuthSession, SiteBrandingSettings } from './types/portal';

type AppView = 'landing' | 'login' | 'workspace';

const DEFAULT_BRANDING: SiteBrandingSettings = {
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
  policeReportDepartments: [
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
  ],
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
  investigationReportFrontSectionTitle: 'ክፍል 1 · የአደጋና የተሽከርካሪ ምርመራ መግለጫ (Front Report)',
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
  investigationReportRecommendationLabel: 'የመርማሪው ማጠቃለያ እና የውሳኔ ሐሳብ (Findings Recommendation)',
  investigationReportInvestigatorLabel: 'የመርማሪው ስምና ፊርማ (Investigator)',
  investigationReportReviewerLabel: 'የክሌምስ / ዲስትሪክት ኃላፊ ማረጋገጫ (Reviewer / Manager)',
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

function AppContent() {
  const { t } = useLanguage();
  const [view, setView] = useState<AppView>('landing');
  const [loginPortalTab, setLoginPortalTab] = useState<'staff' | 'garage' | 'client'>('staff');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [branding, setBranding] = useState<SiteBrandingSettings>(DEFAULT_BRANDING);
  const [branches, setBranches] = useState<BranchInfo[]>([]);

  const [checkingInstall, setCheckingInstall] = useState(true);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [postgresConnected, setPostgresConnected] = useState(false);
  const [postgresConfigured, setPostgresConfigured] = useState(false);
  const [postgresInitError, setPostgresInitError] = useState<string | null>(null);
  const [previewLandingDuringInstall, setPreviewLandingDuringInstall] = useState(false);

  const [clientSession, setClientSession] = useState<ClientAuthSession | null>(null);
  const [clientClaim, setClientClaim] = useState<ClaimRecord | null>(null);
  const [prefillRef, setPrefillRef] = useState<string>('');
  const [prefillKey, setPrefillKey] = useState<string>('');

  const [preselectedBranchId, setPreselectedBranchId] = useState<string | undefined>();
  const [preselectedDrivable, setPreselectedDrivable] = useState<DrivableStatus | undefined>();

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/auth/bootstrap-status').then((res) => res.json()),
      fetch('/api/settings/public')
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch('/api/branches')
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ])
      .then(
        ([statusData, settingsData, branchesData]: [
          {
            bootstrapRequired?: boolean;
            postgresConnected?: boolean;
            postgresConfigured?: boolean;
            postgresInitError?: string | null;
          },
          { branding?: Partial<SiteBrandingSettings> } | null,
          { branches?: BranchInfo[] } | null,
        ]) => {
          if (!active) return;
          setBootstrapRequired(Boolean(statusData?.bootstrapRequired));
          setPostgresConnected(Boolean(statusData?.postgresConnected));
          setPostgresConfigured(Boolean(statusData?.postgresConfigured));
          setPostgresInitError(statusData?.postgresInitError ?? null);
          if (settingsData?.branding) {
            setBranding({
              ...DEFAULT_BRANDING,
              ...settingsData.branding,
            });
          }
          if (Array.isArray(branchesData?.branches)) {
            setBranches(branchesData.branches);
          }
          setCheckingInstall(false);
        }
      )
      .catch(() => {
        if (active) setCheckingInstall(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const hexRe = /^#[0-9a-fA-F]{6}$/;
    const btnBg = hexRe.test(branding.buttonBgColor || '')
      ? branding.buttonBgColor
      : '#065f46';
    const btnText = hexRe.test(branding.buttonTextColor || '')
      ? branding.buttonTextColor
      : '#ffffff';
    const root = document.documentElement;
    root.style.setProperty('--mcms-btn-bg', btnBg);
    root.style.setProperty('--mcms-btn-text', btnText);
  }, [branding.buttonBgColor, branding.buttonTextColor]);

  useEffect(() => {
    const titleBrand =
      branding.organizationShortName || branding.organizationName || 'MCS';
    document.title = `${titleBrand} — Motor Claim Notification`;
  }, [branding.organizationShortName, branding.organizationName]);

  const scrollToSection = (id: string) => {
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  };

  const handleOpenPortal = (portalType: 'staff' | 'garage' | 'client' = 'staff') => {
    if (portalType !== 'client' && session) {
      setView('workspace');
      window.scrollTo({ top: 0 });
      return;
    }
    setLoginPortalTab(portalType);
    setView('login');
    window.scrollTo({ top: 0 });
  };

  const handleAuthenticated = (nextSession: AuthSession) => {
    setSession(nextSession);
    setView('workspace');
    window.scrollTo({ top: 0 });
  };

  const handleFirstInstallCompleted = (
    nextSession: AuthSession,
    updatedBranding?: SiteBrandingSettings,
    updatedBranches?: BranchInfo[],
    nextPostgresConnected?: boolean
  ) => {
    setBootstrapRequired(false);
    setPostgresConnected(Boolean(nextPostgresConnected));
    setPreviewLandingDuringInstall(false);
    if (updatedBranding) {
      setBranding(updatedBranding);
    }
    if (Array.isArray(updatedBranches)) {
      setBranches(updatedBranches);
    }
    setSession(nextSession);
    setView('workspace');
    window.scrollTo({ top: 0 });
  };

  const handleExistingDatabaseRestored = (payload: {
    branding?: SiteBrandingSettings;
    branches?: BranchInfo[];
  }) => {
    setBootstrapRequired(false);
    setPostgresConnected(true);
    setPreviewLandingDuringInstall(false);
    if (payload.branding) {
      setBranding({ ...DEFAULT_BRANDING, ...payload.branding });
    }
    if (Array.isArray(payload.branches)) {
      setBranches(payload.branches);
    }
    setLoginPortalTab('staff');
    setView('login');
    window.scrollTo({ top: 0 });
  };

  const handleClientAuthenticated = (
    nextClientSession: ClientAuthSession,
    claim: ClaimRecord
  ) => {
    setClientSession(nextClientSession);
    setClientClaim(claim);
    setView('landing');
    scrollToSection('track-claim');
  };

  const handleClientSignOut = async () => {
    if (clientSession?.token) {
      fetch('/api/client/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${clientSession.token}` },
      }).catch(() => {});
    }
    setClientSession(null);
    setClientClaim(null);
  };

  const handleSignOut = async () => {
    if (session?.token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      }).catch(() => {});
    }
    setSession(null);
    setView('login');
    window.scrollTo({ top: 0 });
  };

  const handleClaimSubmitted = (
    record: ClaimRecord,
    issuedKey?: string,
    nextClientSession?: ClientAuthSession
  ) => {
    setPrefillRef(record.referenceNumber);
    if (issuedKey) setPrefillKey(issuedKey);
    if (nextClientSession) {
      setClientSession(nextClientSession);
      setClientClaim(record);
    }
  };

  const handleClientDecision = async (
    decision: 'Approved' | 'Reassessment Requested' | 'Repair Confirmed',
    note: string,
    dispatchId?: string
  ) => {
    if (!clientSession?.token) return;
    const res = await fetch('/api/client/claim/feedback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientSession.token}`,
      },
      body: JSON.stringify({
        decision,
        note,
        ...(dispatchId ? { dispatchId } : {}),
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { claim?: ClaimRecord };
      if (data.claim) {
        setClientClaim(data.claim);
      }
    }
  };

  const handleClientSatisfactionSubmit = async (payload: {
    overallSatisfaction: 'Very Satisfied' | 'Satisfied' | 'Neutral' | 'Dissatisfied';
    repairQualityRating: 'Very Satisfied' | 'Satisfied' | 'Neutral' | 'Dissatisfied';
    timelinessRating: 'Very Satisfied' | 'Satisfied' | 'Neutral' | 'Dissatisfied';
    serviceCommunicationRating: 'Very Satisfied' | 'Satisfied' | 'Neutral' | 'Dissatisfied';
    vehicleCleanAndComplete: boolean;
    satisfiedConfirmed: boolean;
    comments: string;
    unchangedDamagedParts?: string;
    receiverName?: string;
    signatureName: string;
    submissionDate: string;
    submissionDateFormat: 'gc' | 'ec' | 'both';
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!clientSession?.token) {
      return { ok: false, error: 'Client session expired. Please unlock your claim again.' };
    }
    const res = await fetch('/api/client/claim/satisfaction', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientSession.token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { claim?: ClaimRecord; error?: string };
    if (!res.ok || !data.claim) {
      return { ok: false, error: data.error || 'Could not submit satisfaction form.' };
    }
    setClientClaim(data.claim);
    return { ok: true };
  };

  const handleClientExcessPaymentSubmit = async (payload: {
    paymentReference: string;
    paymentDate: string;
    paidAmountETB: number;
    clientNote?: string;
    bankInvoiceAttachment: {
      name: string;
      size: number;
      mimeType: string;
      dataUrl: string;
    };
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!clientSession?.token) {
      return { ok: false, error: 'Client session expired. Please unlock your claim again.' };
    }
    const res = await fetch('/api/client/claim/excess-payment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientSession.token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { claim?: ClaimRecord; error?: string };
    if (!res.ok || !data.claim) {
      return { ok: false, error: data.error || 'Could not submit payment and bank invoice.' };
    }
    setClientClaim(data.claim);
    return { ok: true };
  };

  const handleClientWorkAccomplishmentSubmit = async (payload: {
    note?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!clientSession?.token) {
      return { ok: false, error: 'Client session expired. Please unlock your claim again.' };
    }
    const res = await fetch('/api/client/claim/work-accomplishment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientSession.token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { claim?: ClaimRecord; error?: string };
    if (!res.ok || !data.claim) {
      return {
        ok: false,
        error: data.error || 'Could not raise work accomplishment request.',
      };
    }
    setClientClaim(data.claim);
    return { ok: true };
  };

  if (checkingInstall) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-slate-700">
        <p className="text-sm font-medium">{t.common.checkingInstall}</p>
      </div>
    );
  }

  if (
    bootstrapRequired &&
    !previewLandingDuringInstall &&
    view !== 'login' &&
    view !== 'workspace'
  ) {
    return (
      <FirstInstallView
        branding={branding}
        postgresConnected={postgresConnected}
        postgresConfigured={postgresConfigured}
        postgresInitError={postgresInitError}
        onPostgresConnected={() => {
          setPostgresConnected(true);
          setPostgresInitError(null);
        }}
        onInstalled={handleFirstInstallCompleted}
        onExistingDatabaseRestored={handleExistingDatabaseRestored}
        onPreviewLanding={() => setPreviewLandingDuringInstall(true)}
      />
    );
  }

  if (view === 'login') {
    return (
      <PortalLoginView
        branding={branding}
        initialPortal={loginPortalTab}
        onAuthenticated={handleAuthenticated}
        onClientAuthenticated={handleClientAuthenticated}
        onBootstrapCompleted={(updatedBranding, updatedBranches, nextPostgresConnected) => {
          setBootstrapRequired(false);
          setPostgresConnected(Boolean(nextPostgresConnected));
          setPreviewLandingDuringInstall(false);
          if (updatedBranding) {
            setBranding(updatedBranding);
          }
          if (Array.isArray(updatedBranches)) {
            setBranches(updatedBranches);
          }
        }}
        onExistingDatabaseRestored={(payload) => {
          setBootstrapRequired(false);
          setPostgresConnected(true);
          setPreviewLandingDuringInstall(false);
          if (payload.branding) {
            setBranding({ ...DEFAULT_BRANDING, ...payload.branding });
          }
          if (Array.isArray(payload.branches)) {
            setBranches(payload.branches);
          }
        }}
        onBackToLanding={() => setView('landing')}
      />
    );
  }

  if (view === 'workspace' && session) {
    return (
      <PortalWorkspace
        session={session}
        branding={branding}
        branches={branches}
        onBranchesUpdated={setBranches}
        onBrandingUpdated={setBranding}
        onSignOut={handleSignOut}
        onViewPublicLanding={() => setView('landing')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {bootstrapRequired && (
        <div className="no-print border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-xs text-amber-950">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>{t.common.installIncompleteBanner}</span>
            <button
              type="button"
              onClick={() => setPreviewLandingDuringInstall(false)}
              className="font-semibold text-emerald-900 underline underline-offset-2 hover:text-emerald-700 whitespace-nowrap shrink-0"
            >
              {t.common.completeInstallBtn}
            </button>
          </div>
        </div>
      )}

      <Navbar
        branding={branding}
        onStartNotification={() => scrollToSection('notify-form')}
        onOpenPortal={handleOpenPortal}
      />

      <main>
        <HeroSection
          branding={branding}
          onStartNotification={() => scrollToSection('notify-form')}
          onTrackClaim={() => scrollToSection('track-claim')}
        />

        <WorkflowAndNoticeSection
          branding={branding}
          onSelectPathAndNotify={(path) => {
            setPreselectedDrivable(path);
            scrollToSection('notify-form');
          }}
        />

        <ClaimNotificationForm
          branding={branding}
          branches={branches}
          preselectedBranchId={preselectedBranchId}
          preselectedDrivable={preselectedDrivable}
          onClaimSubmitted={handleClaimSubmitted}
          onTrackReference={() => scrollToSection('track-claim')}
        />

        <ClaimTrackerSection
          branding={branding}
          branches={branches}
          clientSession={clientSession}
          activeClaim={clientClaim}
          prefillReference={prefillRef}
          prefillKey={prefillKey}
          onClientAuthenticated={handleClientAuthenticated}
          onClientSignOut={handleClientSignOut}
          onClientDecision={handleClientDecision}
          onSubmitSatisfactionForm={handleClientSatisfactionSubmit}
          onSubmitExcessPayment={handleClientExcessPaymentSubmit}
          onRaiseWorkAccomplishment={handleClientWorkAccomplishmentSubmit}
        />
      </main>

      <BranchesAndFooter
        branding={branding}
        branches={branches}
        onSelectBranchAndNotify={(branchId) => {
          setPreselectedBranchId(branchId);
          scrollToSection('notify-form');
        }}
        onOpenPortal={handleOpenPortal}
      />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
