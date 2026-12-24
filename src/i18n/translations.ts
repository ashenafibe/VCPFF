export type AppLanguage = 'en' | 'am' | 'om';

export const LANGUAGE_OPTIONS: ReadonlyArray<{
  code: AppLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'am', label: 'Amharic', nativeLabel: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromo', nativeLabel: 'Afaan Oromo' },
];

export interface TranslationBundle {
  languageName: string;
  common: {
    selectLanguage: string;
    checkingInstall: string;
    installIncompleteBanner: string;
    completeInstallBtn: string;
    yes: string;
    no: string;
    notApplicable: string;
    cancel: string;
  };
  nav: {
    claimProcess: string;
    accidentForm: string;
    trackClaim: string;
    branches: string;
    staffAndGarages: string;
    staffAndGarageLogin: string;
    notifyAccident: string;
    openMenu: string;
    closeMenu: string;
  };
  hero: {
    systemLabel: string;
    headline: string;
    description: string;
    startNotification: string;
    trackExistingClaim: string;
    headOfficeLabel: string;
    clientPortalIntake: string;
    mediaFallbackTitle: string;
    mediaFallbackSubtitle: string;
    overlayTag: string;
    overlayText: string;
    metric1Value: string;
    metric1Desc: string;
    metric2Value: string;
    metric2Desc: string;
    metric3Value: string;
    metric3Desc: string;
    metric4Value: string;
    metric4Desc: string;
  };
  workflow: {
    section1Tag: string;
    section1Title: string;
    section1DescPrefix: string;
    section1DescSuffix: string;
    directives: Array<{ number: string; title: string; subtitle: string; body: string }>;
    section2Tag: string;
    section2Title: string;
    drivableTab: string;
    nonDrivableTab: string;
    drivableRouteTag: string;
    nonDrivableRouteTag: string;
    drivableRouteTitle: string;
    nonDrivableRouteTitle: string;
    drivableRouteDesc: string;
    nonDrivableRouteDesc: string;
    notifyDrivableCta: string;
    notifyTowingCta: string;
    stagePrefix: string;
    drivableSteps: Array<{ step: number; title: string; role: string; detail: string }>;
    nonDrivableSteps: Array<{ step: number; title: string; role: string; detail: string }>;
  };
  form: {
    sectionTag: string;
    sectionTitle: string;
    stepPrefix: string;
    doneLabel: string;
    stepTitles: [string, string, string, string];
    stepSubtitles: [string, string, string, string];
    step1Heading: string;
    step1DescPrefix: string;
    step1DescSuffix: string;
    branchLabel: string;
    noBranchesOption: string;
    notificationDateLabel: string;
    policyNoLabel: string;
    policyNoPlaceholder: string;
    renewalDateLabel: string;
    insuredNameLabel: string;
    insuredNamePlaceholder: string;
    insuredNameGroupLabel: string;
    insuredNameEnglishLabel: string;
    insuredNameEnglishPlaceholder: string;
    insuredNameAmharicLabel: string;
    insuredNameAmharicPlaceholder: string;
    insuredNameHint: string;
    insuredPhoneLabel: string;
    insuredEmailLabel: string;
    insuredOccupationLabel: string;
    insuredOccupationPlaceholder: string;
    insuredAddressLabel: string;
    insuredAddressPlaceholder: string;
    step2VehicleHeading: string;
    vehicleMakeLabel: string;
    vehicleYearLabel: string;
    plateNumberLabel: string;
    engineCCLabel: string;
    purposeOfUseLabel: string;
    purposeOptions: {
      privatePassenger: string;
      commercialBusiness: string;
      publicTransport: string;
      freightGoods: string;
    };
    carryingCapacityLabel: string;
    carryingCapacityPlaceholder: string;
    drivableQuestion: string;
    drivableYesTitle: string;
    drivableYesDesc: string;
    drivableNoTitle: string;
    drivableNoDesc: string;
    towingDestinationLabel: string;
    towingDestinationPlaceholderPrefix: string;
    towingDestinationPlaceholderSuffix: string;
    towingDestinationSelectPlaceholder: string;
    towingDestinationAddisAbabaOption: string;
    towingDestinationOutlyingOption: string;
    step2DriverHeading: string;
    driverNameLabel: string;
    driverPhoneLabel: string;
    driverAgeLabel: string;
    licenseNoLabel: string;
    licenseGradeLabel: string;
    licenseExpiryLabel: string;
    step3Heading: string;
    accidentDateLabel: string;
    accidentTimeLabel: string;
    speedLabel: string;
    accidentPlaceLabel: string;
    accidentPlacePlaceholder: string;
    distanceNearSideLabel: string;
    hornSoundedLabel: string;
    insuredInVehicleLabel: string;
    accidentDescLabel: string;
    accidentDescPlaceholder: string;
    step3OtherHeading: string;
    otherPartyLabel: string;
    otherPartyPlaceholder: string;
    responsibleOpinionLabel: string;
    policeStationLabel: string;
    policeStationPlaceholder: string;
    officerNameLabel: string;
    officerIdLabel: string;
    inVehicleWitnessesLabel: string;
    inVehicleWitnessesPlaceholder: string;
    independentWitnessesLabel: string;
    independentWitnessesPlaceholder: string;
    step4Heading: string;
    ownVehicleDamageLabel: string;
    ownVehicleDamagePlaceholder: string;
    thirdPartyDamageLabel: string;
    thirdPartyDamagePlaceholder: string;
    injuriesLabel: string;
    injuriesPlaceholder: string;
    evidenceTitle: string;
    evidenceDesc: string;
    attachFiles: string;
    noFilesYet: string;
    evidenceCategories: {
      accidentPhoto: string;
      driverLicense: string;
      policyDocument: string;
      policeReport: string;
      other: string;
    };
    declarationText: string;
    declarationCheckbox: string;
    driverSignatureLabel: string;
    insuredSignatureLabel: string;
    declarationDateLabel: string;
    previousBtn: string;
    stepCountPrefix: string;
    stepCountOf: string;
    continueBtn: string;
    submitBtn: string;
    submittingBtn: string;
    errors: {
      policyNo: string;
      insuredName: string;
      insuredPhone: string;
      insuredAddress: string;
      vehicleMake: string;
      plateNumber: string;
      driverName: string;
      licenseNo: string;
      towingDestinationPrefix: string;
      notificationDate: string;
      notificationBeforeAccident: string;
      accidentDate: string;
      accidentPlace: string;
      accidentDescription: string;
      damageToOwnVehicle: string;
      declarationAccepted: string;
      insuredSignatureName: string;
      submitFailed: string;
      networkError: string;
    };
    submitted: {
      bannerTitle: string;
      bannerDesc: string;
      downloadNotification: string;
      generatingPdf: string;
      printForm: string;
      openMyClaimPortal: string;
      docTitle: string;
      notificationRefLabel: string;
      claimNoLabel: string;
      assignedByAdjuster: string;
      clientPortalAccessTitle: string;
      refNumberLabel: string;
      accessKeyLabel: string;
      accessKeyHelp: string;
      copyKey: string;
      copiedKey: string;
      reportAnotherPrompt: string;
      submitAnother: string;
    };
  };
  sketch: {
    title: string;
    optional: string;
    collapsedDesc: string;
    openBtn: string;
    openDesc: string;
    fourWay: string;
    twoWay: string;
    placeCarA: string;
    placeCarB: string;
    skipSketch: string;
    penLabel: string;
    ink: string;
    insuredPath: string;
    impactThirdParty: string;
    undo: string;
    reset: string;
  };
  calendar: {
    monthPlaceholder: string;
    dayPlaceholder: string;
    yearPlaceholder: string;
    gcTitle: string;
    ecTitle: string;
  };
  tracker: {
    sectionTag: string;
    sectionTitle: string;
    lockClaimView: string;
    unlockTitle: string;
    unlockDesc: string;
    refOrClaimLabel: string;
    accessKeyLabel: string;
    unlockBtn: string;
    verifyingBtn: string;
    howTitle: string;
    how1Title: string;
    how1Desc: string;
    how2Title: string;
    how2Desc: string;
    how3Title: string;
    how3Desc: string;
    fileNewBtn: string;
    authErrorFallback: string;
    networkError: string;
    claimNoPrefix: string;
    refPrefix: string;
    drivableRoute: string;
    nonDrivableRoute: string;
    insuredLabel: string;
    adjusterLabel: string;
    claimStatusLabel: string;
    printForm: string;
    downloadNotification: string;
    generatingPdf: string;
    notificationDateLabel: string;
    accidentDateLabel: string;
    licenseExpiryLabel: string;
    credentialsTitle: string;
    copyAccessKey: string;
    copiedKey: string;
    actionRequiredTag: string;
    approvedReportTag: string;
    viewDetailsForm: string;
    viewPdf: string;
    downloadPdf: string;
    approveAndProceedBtn: string;
    requestReassessmentBtn: string;
    reassessmentPlaceholder: string;
    sendComplaintBtn: string;
    finalInspectionPassedTag: string;
    finalInspectionDescPrefix: string;
    confirmCompletedRepairBtn: string;
    clientResponseRecorded: string;
    responsibleLabel: string;
    completedLabel: string;
    inProgressLabel: string;
    pendingLabel: string;
  };
  branches: {
    sectionTag: string;
    sectionTitle: string;
    allTab: string;
    addisTab: string;
    regionalTab: string;
    emptyTitle: string;
    emptyDesc: string;
    parentLabel: string;
    telLabel: string;
    faxLabel: string;
    notifyBranchBtn: string;
    footerNotice: string;
    footerForm: string;
    footerTrack: string;
    footerClientKey: string;
    footerStaffLogin: string;
    footerGarageLogin: string;
  };
  login: {
    backToLanding: string;
    systemTag: string;
    headline: string;
    subtitle: string;
    clientAccessTitle: string;
    clientAccessDesc: string;
    staffPortalTitle: string;
    staffPortalDesc: string;
    garagePortalTitle: string;
    garagePortalDesc: string;
    securityTitle: string;
    securityDesc: string;
    tabStaff: string;
    tabGarage: string;
    tabClient: string;
    checkingStatus: string;
    bootstrapTitle: string;
    bootstrapDesc: string;
    companyNameLabel: string;
    idPrefixLabel: string;
    adminUsernameLabel: string;
    fullNameLabel: string;
    choosePasswordLabel: string;
    confirmPasswordLabel: string;
    initializeBtn: string;
    initializingBtn: string;
    staffSignInTitle: string;
    staffSignInDesc: string;
    usernameLabel: string;
    passwordLabel: string;
    signInStaffBtn: string;
    signingInBtn: string;
    staffNote: string;
    garageSignInTitle: string;
    garageSignInDesc: string;
    garageUsernameLabel: string;
    signInGarageBtn: string;
    garageNotePrefix: string;
    garageNoteSuffix: string;
    clientPortalTitle: string;
    clientPortalDesc: string;
    claimRefLabel: string;
    clientAccessKeyLabel: string;
    unlockClaimBtn: string;
    verifyingKeyBtn: string;
    showPassword: string;
    hidePassword: string;
  };
  workspace: {
    garagePortal: string;
    systemAdministration: string;
    staffPortal: string;
    registeredGarageGroup: string;
    systemWideScope: string;
    independentRepairNetwork: string;
    allBranchesHeadOffice: string;
    openSidebar: string;
    closeSidebar: string;
    publicLandingBtn: string;
    signOutBtn: string;
    incomingBranchFiles: string;
    allSealedBidsDelivered: string;
    sealedBidAlertTitle: string;
    readyForOpening: string;
    openClaimBtn: string;
    acknowledgeBtn: string;
    approvalRequestsBadge: string;
    approvalAlertTitle: string;
    approvalWaitingCount: string;
    reviewApprovalBtn: string;
    dismissBtn: string;
    technicalAssessmentBadge: string;
    technicalAssessmentTitle: string;
    technicalAssessmentReadyCount: string;
    nextTasksBadge: string;
    nextTasksTitle: string;
    nextTasksReadyCount: string;
    nav: {
      overview: string;
      operationGroup: string;
      claims: string;
      branchTransfers: string;
      recoveryCollection: string;
      vehiclesInGarage: string;
      notificationLog: string;
      dailyReport: string;
      reportGroup: string;
      reportDaily: string;
      reportWeekly: string;
      reportMonthly: string;
      reportQuarterly: string;
      reportYearly: string;
      reportFromTo: string;
      surveyBidders: string;
      garage: string;
      sysAdminGroup: string;
      users: string;
      garagesAdmin: string;
      branchesAdmin: string;
      roles: string;
      settings: string;
      audit: string;
      changePassword: string;
    };
    userGroups: Record<string, string>;
    dashboard: {
      invitedClaims: string;
      assignedSurveys: string;
      branchScopedClaims: string;
      pendingAction: string;
      totalManagedAccounts: string;
      activeWorkOrders: string;
      vehicleTypesServiced: string;
      accessScope: string;
      assignedTasksOnly: string;
      roleResponsibilities: string;
      garageResp: string;
      adminResp: string;
      surveyorResp: string;
      directorResp: string;
      auditorResp: string;
      defaultStaffResp: string;
    };
    passwordModal: {
      title: string;
      signedInAs: string;
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
      updateBtn: string;
      updatingBtn: string;
      minLengthError: string;
      mismatchError: string;
      successMsg: string;
      networkError: string;
    };
  };
}

export const TRANSLATIONS: Record<AppLanguage, TranslationBundle> = {
  en: {
    languageName: 'English',
    common: {
      selectLanguage: 'Select language',
      checkingInstall: 'Checking MCMS installation status...',
      installIncompleteBanner:
        'First-time installation is incomplete: no Super Admin account has been created yet.',
      completeInstallBtn: 'Complete Super Admin Installation',
      yes: 'Yes',
      no: 'No',
      notApplicable: 'Not Applicable',
      cancel: 'Cancel',
    },
    nav: {
      claimProcess: 'Claim Process',
      accidentForm: 'Accident Form',
      trackClaim: 'Track Claim',
      branches: 'Branches',
      staffAndGarages: 'Staff & Garages',
      staffAndGarageLogin: 'Staff & Garage Login',
      notifyAccident: 'Notify Accident',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
    },
    hero: {
      systemLabel: 'Motor Claim System',
      headline: 'Report a motor accident and receive your claim reference immediately.',
      description:
        'Submit your official Notification of Motor Accident (የመኪና አደጋ ማስታወቂያ) online, attach accident photographs and an optional scene sketch, and route drivable or towing claims directly to your assigned district branch.',
      startNotification: 'Start Accident Notification',
      trackExistingClaim: 'Track Existing Claim',
      headOfficeLabel: 'Head Office Addis Ababa: +251 11 551 2400',
      clientPortalIntake: 'Client Portal Intake',
      mediaFallbackTitle: 'Central Motor Claims Assessment',
      mediaFallbackSubtitle: 'Addis Ababa & Regional District Intake Network',
      overlayTag: 'Centralized Motor Claim Management System',
      overlayText:
        'Direct intake to Claim Adjuster, Towing Dispatch, and Technical Survey Teams',
      metric1Value: '24 / 7',
      metric1Desc: 'Online accident notification & evidence intake',
      metric2Value: 'Instant',
      metric2Desc: 'Unique claim reference number generated on submission',
      metric3Value: '8 Districts',
      metric3Desc: 'Addis Ababa & regional branches connected live',
      metric4Value: '2 Routes',
      metric4Desc: 'Automated Drivable Survey or Non-Drivable Towing dispatch',
    },
    workflow: {
      section1Tag: '01. Dear Policy Holder · ለደንበኞቻችን',
      section1Title: 'Essential instructions before you submit your accident notice.',
      section1DescPrefix:
        'Our aim is not only to pay valid claims promptly, but also to protect and assist you legally. Please observe these three rules from the official',
      section1DescSuffix: 'motor notice.',
      directives: [
        {
          number: '01',
          title: 'Report Promptly & Accurately',
          subtitle: 'ትክክለኛ መረጃ በአስቸኳይ ያቅርቡ',
          body: 'Complete every section accurately, whether the facts appear in your favour or otherwise. Prompt disclosure enables rapid policy verification and protects your coverage rights.',
        },
        {
          number: '02',
          title: 'Do Not Admit Liability or Offer Payment',
          subtitle: 'የክፍያ ቃል ወይም ጥፋተኝነት አይቀበሉ',
          body: 'Never make any payment offer, promise of payment, or admission of liability at the scene or afterward. Doing so may prejudice your position and complicate settlement.',
        },
        {
          number: '03',
          title: 'Forward Third-Party Communications',
          subtitle: 'የደረሱዎትን ደብዳቤዎች ወዲያውኑ ያስተላልፉ',
          body: 'Forward any verbal or written claim, summons, or correspondence from third parties directly to MCS without replying. Issuing this form is not an admission of liability.',
        },
      ],
      section2Tag: '02. End-to-End Claim Routing',
      section2Title: 'How your vehicle condition determines the next stage.',
      drivableTab: 'Drivable Vehicle',
      nonDrivableTab: 'Non-Drivable (Towing)',
      drivableRouteTag: 'Direct Inspection Route',
      nonDrivableRouteTag: 'Towing & Custody Route',
      drivableRouteTitle: 'Vehicle can be driven safely to inspection',
      nonDrivableRouteTitle: 'Vehicle is immobilized and requires recovery',
      drivableRouteDesc:
        'After Claim Adjuster registration and Underwriter policy verification, Survey Supervisor assigns a Surveyor directly for joint or non-joint inspection before garage bidding.',
      nonDrivableRouteDesc:
        'Claim Adjuster requests immediate towing, Tower Supervisor dispatches an authorized recovery truck, and Handover Officer records vehicle custody before technical assessment.',
      notifyDrivableCta: 'Notify Drivable Claim',
      notifyTowingCta: 'Notify Claim & Request Towing',
      stagePrefix: 'Stage 0',
      drivableSteps: [
        {
          step: 1,
          title: 'Claim Notification & Registration',
          role: 'Client & Claim Adjuster',
          detail:
            'Policyholder submits notification with photos and sketch; unique reference issued and registered to branch.',
        },
        {
          step: 2,
          title: 'Policy & Police Verification',
          role: 'Underwriter & Claim Adjuster',
          detail:
            'Policy validity, vehicle registration, coverage limits, and police station incident records are verified.',
        },
        {
          step: 3,
          title: 'Survey Assignment & Inspection',
          role: 'Survey Supervisor & Surveyor',
          detail:
            'Survey Supervisor assigns a Surveyor for joint or non-joint vehicle inspection and damage assessment.',
        },
        {
          step: 4,
          title: 'Report Approval & Client Acceptance',
          role: 'Survey Supervisor & Client',
          detail:
            'Approved damage assessment report is shared with the policyholder for acceptance or reassessment request.',
        },
        {
          step: 5,
          title: 'Garage Bidding & Work Order',
          role: 'Bid Committee & Claim Manager',
          detail:
            'Registered garages submit sealed repair bids; Bid Committee selects the winner and Claim Manager approves the work order.',
        },
        {
          step: 6,
          title: 'Final Inspection & Vehicle Release',
          role: 'Surveyor, Client & Garage',
          detail:
            'Completed repairs pass Surveyor final inspection and Client confirmation before formal release authorization.',
        },
      ],
      nonDrivableSteps: [
        {
          step: 1,
          title: 'Emergency Notification & Towing Request',
          role: 'Client & Claim Adjuster',
          detail:
            'Client flags the vehicle as non-drivable; Claim Adjuster initiates an immediate towing request.',
        },
        {
          step: 2,
          title: 'Towing Assignment & Vehicle Handover',
          role: 'Tower Supervisor & Handover Officer',
          detail:
            'Tower Supervisor dispatches an authorized towing provider; Handover Officer logs receipt, keys, mileage, and storage.',
        },
        {
          step: 3,
          title: 'Investigation & Damage Assessment Request',
          role: 'Claim Adjuster & Claim Manager',
          detail:
            'Adjuster compiles police and witness findings, and Claim Manager approves formal technical assessment.',
        },
        {
          step: 4,
          title: 'Technical Assessment & Client Review',
          role: 'Surveyor Head, Surveyor & Client',
          detail:
            'Surveyor inspects the immobilized vehicle; Surveyor Head approves the report and routes it to the policyholder.',
        },
        {
          step: 5,
          title: 'Garage Bidding, Work Order & Repairs',
          role: 'Bid Committee & Registered Garage',
          detail:
            'Winning garage executes authorized repairs; any additional damage requires Adjuster, Manager, and Surveyor approval.',
        },
        {
          step: 6,
          title: 'Release Authorization & Handover Collection',
          role: 'Non-Technical Manager & Garage',
          detail:
            'After final inspection and client confirmation, Claim Manager and Non-Technical Manager authorize final vehicle release.',
        },
      ],
    },
    form: {
      sectionTag: '03. Notification of Motor Accident · የመኪና አደጋ ማስታወቂያ',
      sectionTitle: 'Complete your official motor accident report.',
      stepPrefix: 'Step 0',
      doneLabel: 'Done',
      stepTitles: ['Policy & Insured', 'Vehicle & Driver', 'Accident & Police', 'Damages & Sign'],
      stepSubtitles: ['መድን የገባው ሰው', 'መኪናና ሹፌር', 'ስለ አደጋው ዝርዝር', 'ጉዳትና ፊርማ'],
      step1Heading: 'District Branch & Insured Particulars · ዲስትሪክት / መድን የገባው ሰው',
      step1DescPrefix: 'Enter the policyholder and policy details exactly as printed on your',
      step1DescSuffix: 'motor certificate.',
      branchLabel: 'District / Branch · ዲስትሪክት / ቅርንጫፍ',
      noBranchesOption: 'Central Intake (No branches configured yet)',
      notificationDateLabel: 'Notification Date · የማስታወቂያ ቀን (GC & Ethiopian Calendar)',
      policyNoLabel: 'Policy No. · የፖሊሲው ቁጥር *',
      policyNoPlaceholder: 'POL-AA-2026-88412',
      renewalDateLabel: 'Renewal Date · የሚታደስበት ጊዜ',
      insuredNameLabel: 'Insured Name in Full · ሙሉ ስም *',
      insuredNamePlaceholder: 'Full legal name of insured',
      insuredNameGroupLabel:
        'Insured Full Name (at least one of English or Amharic is mandatory) *',
      insuredNameEnglishLabel: 'Insured Full Name (English)',
      insuredNameEnglishPlaceholder: 'Full legal name in English',
      insuredNameAmharicLabel: 'የመድን ገቢ ሙሉ ስም (በአማርኛ)',
      insuredNameAmharicPlaceholder: 'ሙሉ ስም በአማርኛ',
      insuredNameHint:
        'Enter at least one name (English, Amharic, or both). If you enter one language, our Claim Adjuster will complete the other.',
      insuredPhoneLabel: 'Phone No. · የስልክ ቁጥር *',
      insuredEmailLabel: 'Email Address (for claim updates)',
      insuredOccupationLabel: 'Occupation · ሥራው ወይም ሙያው',
      insuredOccupationPlaceholder: 'Occupation or business',
      insuredAddressLabel: 'Address · አድራሻ *',
      insuredAddressPlaceholder: 'Sub-city, Woreda, House No., City',
      step2VehicleHeading: 'Insured Vehicle · የመድን ዋስትና የተሰጠው መኪና',
      vehicleMakeLabel: 'Make · ዓይነቱ *',
      vehicleYearLabel: 'Year of Manufacture · የተሠራበት ዓ.ም',
      plateNumberLabel: 'Registered Letter & No. · የሰሌዳ ቁጥር *',
      engineCCLabel: 'C.C. · የፈረስ ጉልበት',
      purposeOfUseLabel: 'Purpose of Use · የተሸከርካሪው አገልግሎት',
      purposeOptions: {
        privatePassenger: 'Private Passenger',
        commercialBusiness: 'Commercial / Business',
        publicTransport: 'Public Transport',
        freightGoods: 'Freight / Goods',
      },
      carryingCapacityLabel: 'Carrying Capacity & Type · የመጫን መጠን',
      carryingCapacityPlaceholder: 'e.g. 5 Passengers · Sedan',
      drivableQuestion:
        'Is the vehicle currently drivable? (Determines Survey vs. Towing Dispatch)',
      drivableYesTitle: 'Yes — Vehicle is Drivable',
      drivableYesDesc: 'Routes directly to Survey Supervisor & Inspection Bay after policy check.',
      drivableNoTitle: 'No — Non-Drivable (Requires Towing)',
      drivableNoDesc: 'Initiates Tower Supervisor dispatch and Handover Officer receipt.',
      towingDestinationLabel: 'Towing Destination / Holding Yard *',
      towingDestinationPlaceholderPrefix: 'e.g.',
      towingDestinationPlaceholderSuffix: 'Kaliti Central Holding Yard or Nearest Authorized Garage',
      towingDestinationSelectPlaceholder: '-- Select Towing Destination --',
      towingDestinationAddisAbabaOption: 'Addis Ababa',
      towingDestinationOutlyingOption: 'Outlying',
      step2DriverHeading: "Driver's Particulars · የሹፌሩ (መኪናውን ይነዳው የነበረው ሰው)",
      driverNameLabel: 'Driver Name in Full · ሙሉ ስም *',
      driverPhoneLabel: 'Phone No. · የስልክ ቁጥር',
      driverAgeLabel: 'Age · ዕድሜው',
      licenseNoLabel: 'License No. · የመንጃ ፈቃድ ቁጥር *',
      licenseGradeLabel: 'Grade · ደረጃው',
      licenseExpiryLabel: 'Expiry Date · ፈቃዱ የሚያልቅበት ጊዜ (GC & Ethiopian Calendar)',
      step3Heading: 'Details of Accident · ስለ አደጋው ዝርዝር መግለጫ',
      accidentDateLabel: 'Accident Date · የአደጋው ቀን * (GC & Ethiopian Calendar)',
      accidentTimeLabel: 'Time · ሰዓት',
      speedLabel: 'Speed (km/h) · መኪናው የነበረው ፍጥነት',
      accidentPlaceLabel: 'Place / Location · ቦታው *',
      accidentPlacePlaceholder: 'Street, junction, sub-city, or highway km marker',
      distanceNearSideLabel: 'Distance from Near Side · ከመንገዱ ጠርዝ የነበረው ርቀት',
      hornSoundedLabel: 'Was horn sounded properly? · ጥሩንባ በደንብ ይሰማ ነበር?',
      insuredInVehicleLabel: 'Were you in the vehicle? · በመኪናው ውስጥ ነበሩ?',
      accidentDescLabel: 'Description of Accident (Road, Weather & Visibility) · የአደጋው መግለጫ *',
      accidentDescPlaceholder:
        'Explain road surface, weather conditions, visibility, and how the collision occurred...',
      step3OtherHeading: 'Other Parties, Police & Witnesses · ፖሊስና ምስክሮች',
      otherPartyLabel: 'Other Vehicle Owner & Driver · የተጋጨው ተሽከርካሪ ባለቤትና ሹፌር',
      otherPartyPlaceholder: 'Name, plate number, and address if known',
      responsibleOpinionLabel: 'Who in your opinion is responsible? · ጥፋቱ የማን ይመስልዎታል?',
      policeStationLabel: 'Police Station (if taken by police) · የፖሊስ ጣቢያ',
      policeStationPlaceholder: 'Police station name',
      officerNameLabel: 'Officer Name',
      officerIdLabel: 'Officer ID No.',
      inVehicleWitnessesLabel: 'Passengers / In-Vehicle Witnesses · መኪናው ውስጥ የነበሩ ምስክሮች',
      inVehicleWitnessesPlaceholder: 'Names and addresses',
      independentWitnessesLabel:
        'Independent Witnesses · ከተሳፋሪዎች በስተቀር የነበሩ ምስክሮች',
      independentWitnessesPlaceholder: 'Names and phone numbers (or state why none)',
      step4Heading: 'Damages & Injuries · በንብረትና በሕይወት ላይ የደረሰ ጉዳት',
      ownVehicleDamageLabel: 'Detail of damage to your vehicle(s) · በተሽከርካሪዎ ላይ የደረሰው ጉዳት *',
      ownVehicleDamagePlaceholder:
        'List damaged body panels, lights, glass, suspension, or mechanical parts',
      thirdPartyDamageLabel: 'Damage to Third Party Property / Vehicle',
      thirdPartyDamagePlaceholder: 'Describe third-party property or vehicle damage, if any',
      injuriesLabel: 'Details of Injuries to Persons · በሰዎች ላይ የደረሰ ጉዳት',
      injuriesPlaceholder: "Names, addresses, and nature of injury (or state 'None')",
      evidenceTitle: 'Accident Photographs & Supporting Documents',
      evidenceDesc: 'Upload scene photos, driver license, policy certificate, or police slip.',
      attachFiles: 'Attach Files',
      noFilesYet: 'No files attached yet. Photos help Claim Adjusters and Surveyors accelerate verification.',
      evidenceCategories: {
        accidentPhoto: 'Accident Photo',
        driverLicense: 'Driver License',
        policyDocument: 'Policy Document',
        policeReport: 'Police Report',
        other: 'Other',
      },
      declarationText:
        'I/we declare the foregoing particulars to be true and correct in every respect, and undertake to render the Corporation every assistance in my/our power in dealing with the matter.',
      declarationCheckbox: 'I confirm all statements and attached evidence are accurate and truthful.',
      driverSignatureLabel: "Driver's Signature (Full Name) · የነጂው ፊርማ",
      insuredSignatureLabel: "Insured's Signature (Full Name) · መድን የገባው ፊርማ *",
      declarationDateLabel: 'Declaration Date · ቀን',
      previousBtn: 'Previous',
      stepCountPrefix: 'Step',
      stepCountOf: 'of 4',
      continueBtn: 'Continue',
      submitBtn: 'Submit Motor Claim Notice',
      submittingBtn: 'Submitting Notice...',
      errors: {
        policyNo: 'Policy number is required.',
        insuredName:
          'At least one of Insured Full Name (English) or የመድን ገቢ ሙሉ ስም (በአማርኛ) is mandatory.',
        insuredPhone: 'Phone number is required.',
        insuredAddress: 'Address is required.',
        vehicleMake: 'Vehicle make is required.',
        plateNumber: 'Plate / registered number is required.',
        driverName: 'Driver full name is required.',
        licenseNo: 'Driver license number is required.',
        towingDestinationPrefix: 'Specify preferred holding yard or destination for',
        notificationDate: 'Claim notification date is required and must be a valid date.',
        notificationBeforeAccident:
          'Claim Notification Date cannot be earlier than the Accident Date.',
        accidentDate: 'Accident date is required.',
        accidentPlace: 'Accident location is required.',
        accidentDescription: 'Provide road, weather, visibility, and event details.',
        damageToOwnVehicle: 'Describe visible damage to your vehicle.',
        declarationAccepted: 'You must confirm the truthfulness declaration.',
        insuredSignatureName: 'Insured signature name is required.',
        submitFailed: 'Unable to submit motor claim notification. Please verify your details and try again.',
        networkError: 'Network or database error while submitting your notification. Please try again.',
      },
      submitted: {
        bannerTitle: 'Notification Submitted · የመኪና አደጋ ማስታወቂያ ተመዝግቧል',
        bannerDesc:
          'Review your complete official Motor Accident Notification form below or print a copy for your records.',
        downloadNotification: 'Download Notification',
        generatingPdf: 'Generating PDF...',
        printForm: 'Print Notification Form',
        openMyClaimPortal: 'Open My Claim Portal',
        docTitle: 'Notification of Motor Accident · የመኪና አደጋ ማስታወቂያ ቅጽ',
        notificationRefLabel: 'Notification Reference No.',
        claimNoLabel: 'Claim No.:',
        assignedByAdjuster: 'Assigned by Claim Adjuster',
        clientPortalAccessTitle: 'Client Portal Access Details (Keep Safe for Claim Tracking)',
        refNumberLabel: 'Reference Number',
        accessKeyLabel: 'Client Access Key',
        accessKeyHelp:
          'Use your Claim Reference Number and this Client Access Key on My Claim Portal to track claim milestones, approve survey estimates, or print updates (BR-006).',
        copyKey: 'Copy Key',
        copiedKey: 'Copied Key',
        reportAnotherPrompt: 'Need to report another vehicle incident?',
        submitAnother: 'Submit Another Notification',
      },
    },
    sketch: {
      title: 'Sketch of Accident · የአደጋው ሁኔታ ንድፍ',
      optional: '(Optional)',
      collapsedDesc:
        'Skip this section or open the drawing pad if you want to sketch vehicle positions and point of impact.',
      openBtn: 'Add Accident Sketch (Optional)',
      openDesc:
        'Draw vehicle paths, road edges, and point of impact directly below, or skip this optional sketch.',
      fourWay: '4-Way Junction',
      twoWay: 'Two-Way Road',
      placeCarA: '+ Place Car A',
      placeCarB: '+ Place Car B',
      skipSketch: 'Skip Sketch',
      penLabel: 'Pen:',
      ink: 'Ink',
      insuredPath: 'Insured Path',
      impactThirdParty: 'Impact / 3rd Party',
      undo: 'Undo',
      reset: 'Reset',
    },
    calendar: {
      monthPlaceholder: 'Month (ወር)',
      dayPlaceholder: 'Day',
      yearPlaceholder: 'Year',
      gcTitle: 'Gregorian Calendar',
      ecTitle: 'Ethiopian Calendar (ዓ.ም)',
    },
    tracker: {
      sectionTag: '04. Client Key Access & Notifications (BR-006)',
      sectionTitle: 'Access your claim privately with your Client Access Key.',
      lockClaimView: 'Lock Claim View',
      unlockTitle: 'Unlock Your Claim Record',
      unlockDesc:
        'Enter your Claim Reference Number and the private Client Access Key issued when you submitted your accident notification or provided by your District Claim Adjuster.',
      refOrClaimLabel: 'Reference or Claim Number',
      accessKeyLabel: 'Client Access Key',
      unlockBtn: 'Unlock My Claim',
      verifyingBtn: 'Verifying Key...',
      howTitle: 'How Client Key Access Protects Your Claim',
      how1Title: '1. Isolated Access:',
      how1Desc:
        'Each key unlocks only your own claim file, assessment reports, and repair updates (BR-006).',
      how2Title: '2. Instant Issuance:',
      how2Desc:
        'Submitting the Motor Accident Notification above automatically generates your Reference Number and Access Key.',
      how3Title: '3. Branch Reissue:',
      how3Desc:
        'If you misplaced your key or filed in person at a branch, your Claim Adjuster can issue a fresh Access Key from the Staff Portal.',
      fileNewBtn: 'File a New Accident Notification',
      authErrorFallback: 'Unable to verify Client Access Key.',
      networkError: 'Network error verifying Client Access Key.',
      claimNoPrefix: 'Claim No:',
      refPrefix: 'Ref:',
      drivableRoute: 'Drivable (Inspection Route)',
      nonDrivableRoute: 'Non-Drivable (Towing Route)',
      insuredLabel: 'Insured:',
      adjusterLabel: 'Adjuster:',
      claimStatusLabel: 'Claim Status',
      printForm: 'Print Notification Form',
      downloadNotification: 'Download Notification',
      generatingPdf: 'Generating PDF...',
      notificationDateLabel: 'Notification Date (GC / EC)',
      accidentDateLabel: 'Accident Date (GC / EC)',
      licenseExpiryLabel: 'License Expiry Date (GC / EC)',
      credentialsTitle: 'Client Portal Access Credentials',
      copyAccessKey: 'Copy Access Key',
      copiedKey: 'Copied Key',
      actionRequiredTag: 'Client Action Required · Assessment Report Ready',
      approvedReportTag: 'Approved Technical Assessment Report',
      viewDetailsForm: 'View Details Form',
      viewPdf: 'View PDF',
      downloadPdf: 'Download PDF',
      approveAndProceedBtn: 'Approve Assessment & Proceed to Bidding',
      requestReassessmentBtn: 'Submit Complaint / Request Reassessment',
      reassessmentPlaceholder:
        'State reason for reassessment (routed directly to Surveyor Head for reassignment)...',
      sendComplaintBtn: 'Send Reassessment Complaint',
      finalInspectionPassedTag: 'Final Inspection Passed · Confirm Completed Repairs',
      finalInspectionDescPrefix: 'Surveyor verified repairs completed by',
      confirmCompletedRepairBtn: 'Confirm Completed Repair',
      clientResponseRecorded: 'Client Response Recorded',
      responsibleLabel: 'Responsible:',
      completedLabel: 'Completed',
      inProgressLabel: 'In Progress',
      pendingLabel: 'Pending',
    },
    branches: {
      sectionTag: '05. Multi-Branch Claims Network',
      sectionTitle: 'District and regional claims intake offices.',
      allTab: 'All',
      addisTab: 'Addis Ababa',
      regionalTab: 'Regional',
      emptyTitle: 'No district or regional branches configured yet.',
      emptyDesc:
        'Super Admin creates branches inside the Staff Portal under Branch Management after initial installation.',
      parentLabel: 'Parent:',
      telLabel: 'Tel:',
      faxLabel: 'Fax:',
      notifyBranchBtn: 'Notify at This Branch',
      footerNotice: 'Policyholder Notice',
      footerForm: 'Motor Accident Form',
      footerTrack: 'Track Claim',
      footerClientKey: 'Client Key Access',
      footerStaffLogin: 'Staff Login',
      footerGarageLogin: 'Garage Login',
    },
    login: {
      backToLanding: 'Back to Public Claim Notification',
      systemTag: 'Motor Claim Management System · MCS',
      headline: 'Role-Based Access for Staff, Garages, and Key-Verified Clients.',
      subtitle:
        'Authorized staff members, approved repair garages, and policyholders holding a Claim Reference and Client Access Key sign in here.',
      clientAccessTitle: 'Client Key Access',
      clientAccessDesc:
        'Policyholders unlock only their own claim file using the Claim Reference Number and private Client Access Key issued at notification intake (BR-006).',
      staffPortalTitle: 'Internal Staff Portal',
      staffPortalDesc:
        'Covers System Admin, Underwriting, Claim Adjusters & Managers, Surveyors, Tower Supervisors, Handover Officers, Non-Technical Managers, and Recovery Collectors with branch-scoped RBAC and separation of duties.',
      garagePortalTitle: 'Registered Garage Portal',
      garagePortalDesc:
        'Garages are registered exclusively by System Administration and operate independently across branches. Access is restricted strictly to invited bid requests, approved work orders, repair progress updates, and additional repair submissions.',
      securityTitle: 'Security & Audit Enforcement',
      securityDesc:
        'All login attempts, account status checks, and approval decisions are recorded in the system audit trail. Deactivated or suspended accounts are blocked immediately.',
      tabStaff: 'Staff Portal',
      tabGarage: 'Garage Portal',
      tabClient: 'Client Key',
      checkingStatus: 'Checking workspace authentication status...',
      bootstrapTitle: 'First-Run System & Super Admin Setup',
      bootstrapDesc:
        'Use built-in local storage (with optional sample mock data) or connect PostgreSQL, then set your company name and initial Super Admin credentials.',
      companyNameLabel: 'Company / Organization Name *',
      idPrefixLabel: 'ID / Reference Prefix *',
      adminUsernameLabel: 'Admin Username',
      fullNameLabel: 'Full Name',
      choosePasswordLabel: 'Choose Password (min 8 chars)',
      confirmPasswordLabel: 'Confirm Password',
      initializeBtn: 'Initialize Super Admin & Sign In',
      initializingBtn: 'Initializing...',
      staffSignInTitle: 'Internal Staff Sign In',
      staffSignInDesc: 'Sign in with your assigned Employee Username and Password.',
      usernameLabel: 'Username',
      passwordLabel: 'Password',
      signInStaffBtn: 'Sign In to Staff Portal',
      signingInBtn: 'Signing In...',
      staffNote:
        'Internal staff accounts are registered exclusively by System Administration (no public staff self-registration). External repair centers register under the Garage Portal tab.',
      garageSignInTitle: 'Registered Garage Sign In',
      garageSignInDesc:
        'Access bid invitations, approved work orders, and repair progress using credentials registered by System Administration.',
      garageUsernameLabel: 'Garage Username',
      signInGarageBtn: 'Sign In to Garage Portal',
      garageNotePrefix: 'Authorized garages are registered and managed exclusively by System Administration and do not belong to a specific',
      garageNoteSuffix: 'branch.',
      clientPortalTitle: 'Policyholder Client Access Key',
      clientPortalDesc:
        'Enter your Claim Reference Number and the private Access Key issued upon notification submission or by your District Claim Adjuster.',
      claimRefLabel: 'Claim Reference Number',
      clientAccessKeyLabel: 'Client Access Key',
      unlockClaimBtn: 'Unlock My Claim',
      verifyingKeyBtn: 'Verifying Key...',
      showPassword: 'Show password',
      hidePassword: 'Hide password',
    },
    workspace: {
      garagePortal: 'Garage Portal',
      systemAdministration: 'System Administration',
      staffPortal: 'MCMS Staff Portal',
      registeredGarageGroup: 'Registered Garage',
      systemWideScope: 'System-Wide (All Branches)',
      independentRepairNetwork: 'Independent Repair Network',
      allBranchesHeadOffice: 'All Branches (Head Office)',
      openSidebar: 'Open sidebar menu',
      closeSidebar: 'Close sidebar menu',
      publicLandingBtn: 'Public Notification Page',
      signOutBtn: 'Sign Out',
      incomingBranchFiles: 'Incoming Branch Files',
      allSealedBidsDelivered: 'All Sealed Bids Delivered',
      sealedBidAlertTitle:
        'Sealed Bid Delivery Notification (Claim Adjuster · Claim Manager · Director · Vice Director)',
      readyForOpening: 'Ready for Opening',
      openClaimBtn: 'Open Claim',
      acknowledgeBtn: 'Acknowledge',
      approvalRequestsBadge: 'Approval Requested',
      approvalAlertTitle: 'Pending Approval Requests',
      approvalWaitingCount: 'Awaiting Approval',
      reviewApprovalBtn: 'Review & Approve',
      dismissBtn: 'Dismiss',
      technicalAssessmentBadge: 'Assessment Approved',
      technicalAssessmentTitle:
        'Technical Team Notification — Approved Assessment Requests',
      technicalAssessmentReadyCount: 'Ready for Technical Survey',
      nextTasksBadge: 'Next Tasks Ready',
      nextTasksTitle: 'Next Task Ready — Previous Step Completed',
      nextTasksReadyCount: 'Ready for Your Role',
      nav: {
        overview: 'Role Dashboard',
        operationGroup: 'Operation',
        claims: 'Claims & Workflow',
        branchTransfers: 'Branch File Transfers',
        recoveryCollection: 'Recovery Collection',
        vehiclesInGarage: 'Vehicles in Garage',
        notificationLog: 'Claim Notification Log',
        dailyReport: 'Daily Operations Report',
        reportGroup: 'Report',
        reportDaily: 'Daily Report',
        reportWeekly: 'Weekly',
        reportMonthly: 'Monthly',
        reportQuarterly: 'Quarterly',
        reportYearly: 'Yearly',
        reportFromTo: 'From – To',
        surveyBidders: 'Survey List & Bidders',
        garage: 'Bids & Work Orders',
        sysAdminGroup: 'System Administrator',
        users: 'Staff Registration',
        garagesAdmin: 'Garage Registration',
        branchesAdmin: 'Branch Management',
        roles: 'RBAC Permissions',
        settings: 'Dynamic Settings',
        audit: 'Login & Audit Logs',
        changePassword: 'Change Password',
      },
      userGroups: {
        'System Administration': 'System Administration',
        Operational: 'Operational',
        Technical: 'Technical',
        'Non-Technical': 'Non-Technical',
        'External Garage': 'External Garage',
      },
      dashboard: {
        invitedClaims: 'Invited / Assigned Claims',
        assignedSurveys: 'Assigned Survey Tasks',
        branchScopedClaims: 'Branch-Scoped Claims',
        pendingAction: 'Pending Action / Approval',
        totalManagedAccounts: 'Total Managed Accounts',
        activeWorkOrders: 'Active Work Orders',
        vehicleTypesServiced: 'Vehicle Types Serviced',
        accessScope: 'Access Scope',
        assignedTasksOnly: 'Assigned Survey Tasks Only',
        roleResponsibilities: 'Role Responsibilities',
        garageResp:
          'Submit sealed repair bids on invited claims, execute approved work orders, submit additional damage requests, and release vehicles upon management authorization.',
        adminResp:
          'Manage employee and garage accounts, branch assignments, RBAC permissions, dynamic site settings, and review protected login and audit logs. Administrative privileges are separated from claim approval authority.',
        surveyorResp:
          'View and inspect only the motor claims assigned to your account by a Surveyor Head or Surveyor Supervisor in Head Office or your branch Surveyor Supervisor, submit damage assessment reports, and conduct final repair inspections.',
        directorResp:
          'Exercise combined Claim (Adjuster & Manager) and Underwriting (Underwriter & Manager) privileges within your authorized branch scope, and audit Claim Notification Logs across claims.',
        auditorResp:
          'Review Claim Notification Logs and inspect claim records across your authorized branch scope with read-only audit oversight.',
        defaultStaffResp:
          'Process claims within your authorized branch scope according to your assigned operational, technical, or non-technical role.',
      },
      passwordModal: {
        title: 'Change Password',
        signedInAs: 'Signed in as',
        currentPassword: 'Current Password *',
        newPassword: 'New Password (min 8 chars) *',
        confirmPassword: 'Confirm New Password *',
        updateBtn: 'Update Password',
        updatingBtn: 'Updating...',
        minLengthError: 'New password must be at least 8 characters.',
        mismatchError: 'New password and confirmation do not match.',
        successMsg: 'Your password has been updated.',
        networkError: 'Network error updating password.',
      },
    },
  },

  am: {
    languageName: 'አማርኛ',
    common: {
      selectLanguage: 'ቋንቋ ይምረጡ',
      checkingInstall: 'የMCMS የመጫኛ ሁኔታ በመፈተሽ ላይ...',
      installIncompleteBanner:
        'የመጀመሪያ ጭነት አልተጠናቀቀም፡ እስካሁን ሱፐር አድሚን መለያ አልተፈጠረም።',
      completeInstallBtn: 'የሱፐር አድሚን ጭነትን ያጠናቅቁ',
      yes: 'አዎ',
      no: 'አይ',
      notApplicable: 'አይመለከትም',
      cancel: 'ሰርዝ',
    },
    nav: {
      claimProcess: 'የካሳ ሂደት',
      accidentForm: 'የአደጋ ቅጽ',
      trackClaim: 'ካሳ ይከታተሉ',
      branches: 'ቅርንጫፎች',
      staffAndGarages: 'ሰራተኞች እና ጋራዦች',
      staffAndGarageLogin: 'የሰራተኞች እና ጋራዥ መግቢያ',
      notifyAccident: 'አደጋ ያሳውቁ',
      openMenu: 'ማውጫውን ክፈት',
      closeMenu: 'ማውጫውን ዝጋ',
    },
    hero: {
      systemLabel: 'የተሽከርካሪ ካሳ አስተዳደር ስርዓት',
      headline: 'የተሽከርካሪ አደጋን ያሳውቁ እና የካሳ መለያ ቁጥርዎን ወዲያውኑ ይቀበሉ።',
      description:
        'ይፋዊ የመኪና አደጋ ማስታወቂያዎን በመስመር ላይ ያቅርቡ፣ የአደጋ ፎቶዎችን እና የአደጋ ሁኔታ ንድፍን ያያይዙ፣ እንዲሁም የሚነዳ ወይም የመጎተቻ አገልግሎት የሚያስፈልገው ተሽከርካሪ ጉዳይ በቀጥታ ወደ ቅርንጫፍዎ እንዲላክ ያድርጉ።',
      startNotification: 'የአደጋ ማስታወቂያ ጀምር',
      trackExistingClaim: 'ያለውን ካሳ ይከታተሉ',
      headOfficeLabel: 'ዋና መሥሪያ ቤት አዲስ አበባ፡ +251 11 551 2400',
      clientPortalIntake: 'የደንበኞች መግቢያ',
      mediaFallbackTitle: 'ማዕከላዊ የተሽከርካሪ ካሳ ግምገማ',
      mediaFallbackSubtitle: 'የአዲስ አበባ እና የክልል ቅርንጫፎች መረብ',
      overlayTag: 'ማዕከላዊ የተሽከርካሪ ካሳ አስተዳደር ስርዓት',
      overlayText:
        'ወደ ካሳ አስተካካይ፣ የመጎተቻ ክፍል እና የቴክኒክ መሐንዲሶች በቀጥታ የሚተላለፍ',
      metric1Value: '24 / 7',
      metric1Desc: 'በመስመር ላይ የአደጋ ማስታወቂያ እና ማስረጃ መቀበያ',
      metric2Value: 'ወዲያውኑ',
      metric2Desc: 'ሲቀርብ ልዩ የካሳ መለያ ቁጥር ይሰጣል',
      metric3Value: '8 ዲስትሪክቶች',
      metric3Desc: 'የአዲስ አበባ እና የክልል ቅርንጫፎች በቀጥታ የተገናኙ',
      metric4Value: '2 መስመሮች',
      metric4Desc: 'ለሚነዳ ተሽከርካሪ ምርመራ ወይም ለማይነዳ የመጎተቻ አገልግሎት',
    },
    workflow: {
      section1Tag: '01. ለደንበኞቻችን · Dear Policy Holder',
      section1Title: 'የአደጋ ማስታወቂያ ከማቅረብዎ በፊት አስፈላጊ መመሪያዎች።',
      section1DescPrefix:
        'ዓላማችን ትክክለኛ የካሳ ጥያቄዎችን በፍጥነት መክፈል ብቻ ሳይሆን በሕግም እርስዎን መጠበቅና መርዳት ነው። እባክዎ እነዚህን ሦስት የ',
      section1DescSuffix: 'ይፋዊ የተሽከርካሪ አደጋ መመሪያዎችን ይከተሉ።',
      directives: [
        {
          number: '01',
          title: 'ትክክለኛ መረጃ በአስቸኳይ ያቅርቡ',
          subtitle: 'Report Promptly & Accurately',
          body: 'ሁኔታው ለእርስዎ ቢመችም ባይመችም እያንዳንዱን ክፍል በትክክል ይሙሉ። ፈጣን ማሳወቂያ የፖሊሲ ማረጋገጫን ያፋጥናል፣ የመድን መብትዎንም ይጠብቃል።',
        },
        {
          number: '02',
          title: 'የክፍያ ቃል ወይም ጥፋተኝነት አይቀበሉ',
          subtitle: 'Do Not Admit Liability or Offer Payment',
          body: 'በአደጋው ቦታም ሆነ ከዚያ በኋላ ምንም ዓይነት የክፍያ ቃል፣ ስምምነት ወይም የጥፋተኝነት እውቅና አይስጡ። ይህ የካሳ አፈጻጸምን ሊጎዳ ይችላል።',
        },
        {
          number: '03',
          title: 'የደረሱዎትን ደብዳቤዎች ወዲያውኑ ያስተላልፉ',
          subtitle: 'Forward Third-Party Communications',
          body: 'ከሦስተኛ ወገን የሚመጡ የቃል ወይም የጽሑፍ ጥያቄዎችን እና መጥሪያዎችን ምላሽ ሳይሰጡ በቀጥታ ወደ MCS ያስተላልፉ። ይህ ቅጽ መስጠት ጥፋተኝነትን መቀበል አይደለም።',
        },
      ],
      section2Tag: '02. ከመጀመሪያ እስከ መጨረሻ የካሳ ሂደት',
      section2Title: 'የተሽከርካሪው ሁኔታ የሚቀጥለውን እርምጃ እንዴት እንደሚወስን።',
      drivableTab: 'የሚነዳ ተሽከርካሪ',
      nonDrivableTab: 'የማይነዳ (መጎተቻ)',
      drivableRouteTag: 'ቀጥተኛ የምርመራ መስመር',
      nonDrivableRouteTag: 'የመጎተቻና የርክክብ መስመር',
      drivableRouteTitle: 'ተሽከርካሪው በደህና ወደ ምርመራ ቦታ መነዳት ይችላል',
      nonDrivableRouteTitle: 'ተሽከርካሪው መንቀሳቀስ ስለማይችል መጎተቻ ያስፈልገዋል',
      drivableRouteDesc:
        'የካሳ አስተካካይ ከመዘገበ እና የአንደርራይተር ክፍል ፖሊሲውን ካረጋገጠ በኋላ፣ የሰርቬይ ተቆጣጣሪ ለጋራዥ ጨረታ በፊት መሐንዲስ ይመድባል።',
      nonDrivableRouteDesc:
        'የካሳ አስተካካይ አስቸኳይ መጎተቻ ይጠይቃል፣ የታወር ተቆጣጣሪ መጎተቻ ይልካል፣ የርክክብ ባለሙያም ተሽከርካሪውን ተረክቦ ከቴክኒክ ግምገማ በፊት ይመዘግባል።',
      notifyDrivableCta: 'የሚነዳ ተሽከርካሪ አሳውቅ',
      notifyTowingCta: 'አደጋ አሳውቅና መጎተቻ ጠይቅ',
      stagePrefix: 'ደረጃ 0',
      drivableSteps: [
        {
          step: 1,
          title: 'የአደጋ ማስታወቂያ እና ምዝገባ',
          role: 'ደንበኛ እና የካሳ አስተካካይ',
          detail: 'ባለንብረቱ ማስታወቂያውን ከፎቶና ንድፍ ጋር ያቀርባል፤ ልዩ መለያ ቁጥር ተሰጥቶ በቅርንጫፍ ይመዘገባል።',
        },
        {
          step: 2,
          title: 'የፖሊሲ እና የፖሊስ ማረጋገጫ',
          role: 'አንደርራይተር እና የካሳ አስተካካይ',
          detail: 'የፖሊሲው ትክክለኛነት፣ የተሽከርካሪ መረጃ፣ የሽፋን ወሰን እና የፖሊስ ጣቢያ መዝገብ ይረጋገጣሉ።',
        },
        {
          step: 3,
          title: 'የሰርቬየር ምደባ እና ምርመራ',
          role: 'የሰርቬይ ተቆጣጣሪ እና ሰርቬየር',
          detail: 'የሰርቬይ ተቆጣጣሪ ለጋራ ወይም ለግል የተሽከርካሪ ጉዳት ግምገማ መሐንዲስ ይመድባል።',
        },
        {
          step: 4,
          title: 'የሪፖርት ማጽደቅ እና የደንበኛ ስምምነት',
          role: 'የሰርቬይ ተቆጣጣሪ እና ደንበኛ',
          detail: 'የጸደቀው የጉዳት ግምገማ ሪፖርት ለደንበኛው እንዲያረጋግጥ ወይም ዳግም ምርመራ እንዲጠይቅ ይጋራል።',
        },
        {
          step: 5,
          title: 'የጋራዥ ጨረታ እና የስራ ትእዛዝ',
          role: 'የጨረታ ኮሚቴ እና የካሳ ስራ አስኪያጅ',
          detail: 'የተመዘገቡ ጋራዦች የታሸገ ጨረታ ያቀርባሉ፤ ኮሚቴው አሸናፊውን ይመርጣል፣ ስራ አስኪያጁም የስራ ትእዛዝ ያጸድቃል።',
        },
        {
          step: 6,
          title: 'የመጨረሻ ምርመራ እና የተሽከርካሪ መልቀቂያ',
          role: 'ሰርቬየር፣ ደንበኛ እና ጋራዥ',
          detail: 'ጥገናው ሲጠናቀቅ የመጨረሻ ምርመራ እና የደንበኛ ማረጋገጫ ካለፈ በኋላ የተሽከርካሪ መልቀቂያ ይፈቀዳል።',
        },
      ],
      nonDrivableSteps: [
        {
          step: 1,
          title: 'አስቸኳይ ማስታወቂያ እና የመጎተቻ ጥያቄ',
          role: 'ደንበኛ እና የካሳ አስተካካይ',
          detail: 'ደንበኛው ተሽከርካሪው እንደማይነዳ ያመለክታል፤ የካሳ አስተካካይ ወዲያውኑ መጎተቻ ይጠይቃል።',
        },
        {
          step: 2,
          title: 'የመጎተቻ ምደባ እና ርክክብ',
          role: 'የታወር ተቆጣጣሪ እና የርክክብ ባለሙያ',
          detail: 'የታወር ተቆጣጣሪ መጎተቻ ይልካል፤ የርክክብ ባለሙያ ቁልፍ፣ ኪሎሜትር እና ማቆያ ቦታ ይመዘግባል።',
        },
        {
          step: 3,
          title: 'ምርመራ እና የጉዳት ግምገማ ጥያቄ',
          role: 'የካሳ አስተካካይ እና የካሳ ስራ አስኪያጅ',
          detail: 'አስተካካዩ የፖሊስና የምስክር መረጃዎችን ያጠናቅራል፣ ስራ አስኪያጁም ቴክኒካዊ ግምገማን ያጸድቃል።',
        },
        {
          step: 4,
          title: 'ቴክኒካዊ ግምገማ እና የደንበኛ እይታ',
          role: 'የሰርቬየር ኃላፊ፣ ሰርቬየር እና ደንበኛ',
          detail: 'ሰርቬየር የተጎዳውን ተሽከርካሪ ይመረምራል፤ ኃላፊው ሪፖርቱን አጽድቆ ለደንበኛው ይልካል።',
        },
        {
          step: 5,
          title: 'የጋራዥ ጨረታ፣ የስራ ትእዛዝ እና ጥገና',
          role: 'የጨረታ ኮሚቴ እና የተመዘገበ ጋራዥ',
          detail: 'አሸናፊው ጋራዥ ጥገናውን ያከናውናል፤ ተጨማሪ ጉዳት ካለ በአስተካካይ፣ ስራ አስኪያጅ እና ሰርቬየር ይጸድቃል።',
        },
        {
          step: 6,
          title: 'የመልቀቂያ ፈቃድ እና ርክክብ',
          role: 'የቴክኒክ ያልሆነ ስራ አስኪያጅ እና ጋራዥ',
          detail: 'ከመጨረሻ ምርመራ እና ከደንበኛ ማረጋገጫ በኋላ የተሽከርካሪ መልቀቂያ ፈቃድ ይሰጣል።',
        },
      ],
    },
    form: {
      sectionTag: '03. የመኪና አደጋ ማስታወቂያ · Notification of Motor Accident',
      sectionTitle: 'ይፋዊ የመኪና አደጋ ማስታወቂያ ቅጽዎን ይሙሉ።',
      stepPrefix: 'ደረጃ 0',
      doneLabel: 'ተጠናቋል',
      stepTitles: ['መድን የገባው ሰው', 'መኪናና ሹፌር', 'ስለ አደጋው ዝርዝር', 'ጉዳትና ፊርማ'],
      stepSubtitles: ['Policy & Insured', 'Vehicle & Driver', 'Accident & Police', 'Damages & Sign'],
      step1Heading: 'ዲስትሪክት / ቅርንጫፍ እና መድን የገባው ሰው መረጃ',
      step1DescPrefix: 'የመድን ውሉ ላይ እንደተጻፈው የባለንብረቱን እና የፖሊሲውን ዝርዝር በትክክል ያስገቡ (',
      step1DescSuffix: ')።',
      branchLabel: 'ዲስትሪክት / ቅርንጫፍ *',
      noBranchesOption: 'ማዕከላዊ መቀበያ (እስካሁን ቅርንጫፍ አልተዋቀረም)',
      notificationDateLabel: 'የማስታወቂያ ቀን (በአውሮፓዊ እና በኢትዮጵያ አቆጣጠር)',
      policyNoLabel: 'የፖሊሲው ቁጥር *',
      policyNoPlaceholder: 'POL-AA-2026-88412',
      renewalDateLabel: 'የሚታደስበት ጊዜ',
      insuredNameLabel: 'የመድን ገቢ ሙሉ ስም *',
      insuredNamePlaceholder: 'ሕጋዊ ሙሉ ስም',
      insuredNameGroupLabel:
        'የመድን ገቢ ሙሉ ስም (በእንግሊዝኛ ወይም በአማርኛ ቢያንስ አንዱ መሞላት አለበት) *',
      insuredNameEnglishLabel: 'የመድን ገቢ ሙሉ ስም (በእንግሊዝኛ)',
      insuredNameEnglishPlaceholder: 'ሙሉ ስም በእንግሊዝኛ (English)',
      insuredNameAmharicLabel: 'የመድን ገቢ ሙሉ ስም (በአማርኛ)',
      insuredNameAmharicPlaceholder: 'ሕጋዊ ሙሉ ስም በአማርኛ',
      insuredNameHint:
        'ቢያንስ አንዱን (በአማርኛ ወይም በእንግሊዝኛ) ወይም ሁለቱንም ማስገባት ይችላሉ። አንዱን ብቻ ካስገቡ የካሳ ባለሙያው (Adjuster) ቀሪውን ይሞላል።',
      insuredPhoneLabel: 'የስልክ ቁጥር *',
      insuredEmailLabel: 'ኢሜይል (ለካሳ መረጃ ማሳወቂያ)',
      insuredOccupationLabel: 'ሥራው ወይም ሙያው',
      insuredOccupationPlaceholder: 'ሙያ ወይም የሥራ ዘርፍ',
      insuredAddressLabel: 'አድራሻ *',
      insuredAddressPlaceholder: 'ክፍለ ከተማ፣ ወረዳ፣ የቤት ቁጥር፣ ከተማ',
      step2VehicleHeading: 'የመድን ዋስትና የተሰጠው መኪና',
      vehicleMakeLabel: 'ዓይነቱ (Make & Model) *',
      vehicleYearLabel: 'የተሠራበት ዓ.ም',
      plateNumberLabel: 'የሰሌዳ ቁጥር *',
      engineCCLabel: 'የፈረስ ጉልበት (C.C.)',
      purposeOfUseLabel: 'የተሽከርካሪው አገልግሎት',
      purposeOptions: {
        privatePassenger: 'የግል ተሳፋሪ',
        commercialBusiness: 'የንግድ / ቢዝነስ',
        publicTransport: 'የሕዝብ ትራንስፖርት',
        freightGoods: 'የጭነት / ዕቃ',
      },
      carryingCapacityLabel: 'የመጫን መጠንና ዓይነት',
      carryingCapacityPlaceholder: 'ምሳሌ፡ 5 ተሳፋሪ · ሴዳን',
      drivableQuestion: 'ተሽከርካሪው በአሁኑ ጊዜ መነዳት ይችላል? (የምርመራ ወይም የመጎተቻ መስመርን ይወስናል)',
      drivableYesTitle: 'አዎ — ተሽከርካሪው ይነዳል',
      drivableYesDesc: 'ከፖሊሲ ማረጋገጫ በኋላ በቀጥታ ወደ ሰርቬይ ምርመራ ይላካል።',
      drivableNoTitle: 'አይ — አይነዳም (መጎተቻ ያስፈልገዋል)',
      drivableNoDesc: 'የታወር ተቆጣጣሪ መጎተቻ እና የርክክብ ባለሙያ ደረሰኝ ያስጀምራል።',
      towingDestinationLabel: 'የመጎተቻ መድረሻ / ማቆያ ቦታ *',
      towingDestinationPlaceholderPrefix: 'ምሳሌ፡',
      towingDestinationPlaceholderSuffix: 'ቃሊቲ ማዕከላዊ ማቆያ ወይም በቅርብ የሚገኝ የተፈቀደ ጋራዥ',
      towingDestinationSelectPlaceholder: '-- የመጎተቻ መድረሻ ይምረጡ --',
      towingDestinationAddisAbabaOption: 'አዲስ አበባ (Addis Ababa)',
      towingDestinationOutlyingOption: 'ከአዲስ አበባ ውጭ (Outlying)',
      step2DriverHeading: 'የሹፌሩ መረጃ (መኪናውን ይነዳው የነበረው ሰው)',
      driverNameLabel: 'የሹፌሩ ሙሉ ስም *',
      driverPhoneLabel: 'የስልክ ቁጥር',
      driverAgeLabel: 'ዕድሜው',
      licenseNoLabel: 'የመንጃ ፈቃድ ቁጥር *',
      licenseGradeLabel: 'ደረጃው',
      licenseExpiryLabel: 'ፈቃዱ የሚያልቅበት ጊዜ (GC እና ኢትዮጵያዊ አቆጣጠር)',
      step3Heading: 'ስለ አደጋው ዝርዝር መግለጫ',
      accidentDateLabel: 'የአደጋው ቀን * (GC እና ኢትዮጵያዊ አቆጣጠር)',
      accidentTimeLabel: 'ሰዓት',
      speedLabel: 'መኪናው የነበረው ፍጥነት (ኪ.ሜ/ሰ)',
      accidentPlaceLabel: 'አደጋው የደረሰበት ቦታ *',
      accidentPlacePlaceholder: 'መንገድ፣ መገናኛ፣ ክፍለ ከተማ ወይም የሀይዌይ ምልክት',
      distanceNearSideLabel: 'ከመንገዱ ጠርዝ የነበረው ርቀት',
      hornSoundedLabel: 'ጥሩንባ በደንብ ይሰማ ነበር?',
      insuredInVehicleLabel: 'በመኪናው ውስጥ ነበሩ?',
      accidentDescLabel: 'የአደጋው መግለጫ (መንገድ፣ የአየር ሁኔታ እና ታይነት) *',
      accidentDescPlaceholder: 'የመንገዱን ሁኔታ፣ የአየር ንብረትን፣ ታይነትን እና ግጭቱ እንዴት እንደደረሰ ያብራሩ...',
      step3OtherHeading: 'ሌሎች ወገኖች፣ ፖሊስ እና ምስክሮች',
      otherPartyLabel: 'የተጋጨው ተሽከርካሪ ባለቤትና ሹፌር',
      otherPartyPlaceholder: 'ስም፣ የሰሌዳ ቁጥር እና አድራሻ (ከታወቀ)',
      responsibleOpinionLabel: 'በእርስዎ አስተያየት ጥፋቱ የማን ይመስልዎታል?',
      policeStationLabel: 'የፖሊስ ጣቢያ (ፖሊስ ከያዘው)',
      policeStationPlaceholder: 'የፖሊስ ጣቢያ ስም',
      officerNameLabel: 'የፖሊስ አባል ስም',
      officerIdLabel: 'የመለያ ቁጥር',
      inVehicleWitnessesLabel: 'መኪናው ውስጥ የነበሩ ተሳፋሪዎች / ምስክሮች',
      inVehicleWitnessesPlaceholder: 'ስም እና አድራሻ',
      independentWitnessesLabel: 'ከተሳፋሪዎች በስተቀር የነበሩ ምስክሮች',
      independentWitnessesPlaceholder: 'ስምና ስልክ ቁጥር (ወይም ከሌለ ምክንያቱን ይግለጹ)',
      step4Heading: 'በንብረትና በሕይወት ላይ የደረሰ ጉዳት',
      ownVehicleDamageLabel: 'በተሽከርካሪዎ ላይ የደረሰው ጉዳት ዝርዝር *',
      ownVehicleDamagePlaceholder: 'የተጎዱ የሰውነት ክፍሎች፣ መብራቶች፣ መስታወት ወይም ሜካኒካል ክፍሎች ይዘርዝሩ',
      thirdPartyDamageLabel: 'በሦስተኛ ወገን ንብረት / ተሽከርካሪ ላይ የደረሰ ጉዳት',
      thirdPartyDamagePlaceholder: 'በሦስተኛ ወገን ንብረት ላይ የደረሰ ጉዳት ካለ ይግለጹ',
      injuriesLabel: 'በሰዎች ላይ የደረሰ ጉዳት',
      injuriesPlaceholder: "ስም፣ አድራሻ እና የጉዳቱ ሁኔታ (ወይም 'የለም' ይበሉ)",
      evidenceTitle: 'የአደጋ ፎቶዎች እና ደጋፊ ሰነዶች',
      evidenceDesc: 'የአደጋው ቦታ ፎቶዎችን፣ መንጃ ፈቃድ፣ ፖሊሲ ወይም የፖሊስ ወረቀት ይጫኑ።',
      attachFiles: 'ፋይሎችን ያያይዙ',
      noFilesYet: 'እስካሁን የተያያዘ ፋይል የለም። ፎቶዎች ማረጋገጫውን ያፋጥናሉ።',
      evidenceCategories: {
        accidentPhoto: 'የአደጋ ፎቶ',
        driverLicense: 'መንጃ ፈቃድ',
        policyDocument: 'የፖሊሲ ሰነድ',
        policeReport: 'የፖሊስ ሪፖርት',
        other: 'ሌላ',
      },
      declarationText:
        'እኔ/እኛ ከዚህ በላይ የተገለጹት መረጃዎች በሁሉም ረገድ እውነተኛና ትክክለኛ መሆናቸውን አረጋግጣለሁ/እናረጋግጣለን፤ ጉዳዩን በማጣራት ረገድም ተገቢውን ትብብር ሁሉ ለማድረግ ቃል እንገባለን።',
      declarationCheckbox: 'ሁሉም መግለጫዎች እና የተያያዙ ማስረጃዎች ትክክለኛ እና እውነተኛ መሆናቸውን አረጋግጣለሁ።',
      driverSignatureLabel: 'የነጂው ፊርማ (ሙሉ ስም)',
      insuredSignatureLabel: 'መድን የገባው ፊርማ (ሙሉ ስም) *',
      declarationDateLabel: 'ቀን',
      previousBtn: 'ወደ ኋላ',
      stepCountPrefix: 'ደረጃ',
      stepCountOf: 'ከ 4',
      continueBtn: 'ቀጥል',
      submitBtn: 'የአደጋ ማስታወቂያውን አስገባ',
      submittingBtn: 'በማስገባት ላይ...',
      errors: {
        policyNo: 'የፖሊሲ ቁጥር ያስፈልጋል።',
        insuredName:
          'ቢያንስ አንዱ የመድን ገቢ ሙሉ ስም (በእንግሊዝኛ ወይም በአማርኛ) መሞላት አለበት።',
        insuredPhone: 'የስልክ ቁጥር ያስፈልጋል።',
        insuredAddress: 'አድራሻ ያስፈልጋል።',
        vehicleMake: 'የተሽከርካሪው ዓይነት ያስፈልጋል።',
        plateNumber: 'የሰሌዳ ቁጥር ያስፈልጋል።',
        driverName: 'የሹፌሩ ሙሉ ስም ያስፈልጋል።',
        licenseNo: 'የመንጃ ፈቃድ ቁጥር ያስፈልጋል።',
        towingDestinationPrefix: 'የመጎተቻ ማቆያ ቦታ ወይም መድረሻ ይግለጹ ለ',
        notificationDate: 'የካሳ ማስታወቂያ ቀን ትክክለኛ ቀን መሆን አለበት።',
        notificationBeforeAccident:
          'የካሳ ማስታወቂያ ቀን ከአደጋው ቀን መቅደም አይችልም።',
        accidentDate: 'የአደጋው ቀን ያስፈልጋል።',
        accidentPlace: 'አደጋው የደረሰበት ቦታ ያስፈልጋል።',
        accidentDescription: 'የመንገዱን፣ የአየር ሁኔታውን እና የአደጋውን ዝርዝር ይግለጹ።',
        damageToOwnVehicle: 'በተሽከርካሪዎ ላይ የደረሰውን ጉዳት ይግለጹ።',
        declarationAccepted: 'የእውነተኛነት ማረጋገጫውን መስማማት አለብዎት።',
        insuredSignatureName: 'መድን የገባው ፊርማ ስም ያስፈልጋል።',
        submitFailed: 'ማስታወቂያውን ማስገባት አልተቻለም። እባክዎ መረጃውን አረጋግጠው እንደገና ይሞክሩ።',
        networkError: 'የኔትወርክ ወይም የዳታቤዝ ስህተት ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።',
      },
      submitted: {
        bannerTitle: 'የመኪና አደጋ ማስታወቂያ ተመዝግቧል',
        bannerDesc: 'ይፋዊ የመኪና አደጋ ማስታወቂያ ቅጽዎን ከዚህ በታች ይገምግሙ ወይም ቅጂ ያትሙ።',
        downloadNotification: 'ማስታወቂያውን አውርድ (PDF)',
        generatingPdf: 'PDF በማዘጋጀት ላይ...',
        printForm: 'ቅጹን አትም',
        openMyClaimPortal: 'የካሳ መከታተያዬን ክፈት',
        docTitle: 'የመኪና አደጋ ማስታወቂያ ቅጽ · Notification of Motor Accident',
        notificationRefLabel: 'የማስታወቂያ መለያ ቁጥር',
        claimNoLabel: 'የካሳ ቁጥር፡',
        assignedByAdjuster: 'በካሳ አስተካካይ የሚመደብ',
        clientPortalAccessTitle: 'የደንበኛ መግቢያ ቁልፎች (ካሳዎን ለመከታተል በጥንቃቄ ያስቀምጡ)',
        refNumberLabel: 'የማጣቀሻ ቁጥር',
        accessKeyLabel: 'የደንበኛ መግቢያ ቁልፍ',
        accessKeyHelp:
          'የካሳዎን ደረጃዎች ለመከታተል፣ ግምገማዎችን ለማጽደቅ ወይም መረጃዎችን ለማተም እነዚህን ቁጥሮች ይጠቀሙ (BR-006)።',
        copyKey: 'ቁልፉን ቅዳ',
        copiedKey: 'ተቀድቷል',
        reportAnotherPrompt: 'ሌላ የተሽከርካሪ አደጋ ማሳወቅ ይፈልጋሉ?',
        submitAnother: 'ሌላ ማስታወቂያ አስገባ',
      },
    },
    sketch: {
      title: 'የአደጋው ሁኔታ ንድፍ · Sketch of Accident',
      optional: '(አማራጭ)',
      collapsedDesc: 'ይህን ክፍል መዝለል ወይም የተሽከርካሪዎችን አቀማመጥ ለመሳል መክፈት ይችላሉ።',
      openBtn: 'የአደጋ ንድፍ ጨምር (አማራጭ)',
      openDesc: 'የተሽከርካሪ መንገዶችንና የግጭት ቦታን ይሳሉ ወይም ይህን አማራጭ ክፍል ይዝለሉ።',
      fourWay: 'ባለ 4 አቅጣጫ መስቀለኛ',
      twoWay: 'ባለ ሁለት መስመር መንገድ',
      placeCarA: '+ መኪና A አስቀምጥ',
      placeCarB: '+ መኪና B አስቀምጥ',
      skipSketch: 'ንድፉን ዝለል',
      penLabel: 'ብዕር፡',
      ink: 'ቀለም',
      insuredPath: 'የመድን ገቢ መስመር',
      impactThirdParty: 'ግጭት / 3ኛ ወገን',
      undo: 'መልስ',
      reset: 'አጽዳ',
    },
    calendar: {
      monthPlaceholder: 'ወር (Month)',
      dayPlaceholder: 'ቀን',
      yearPlaceholder: 'ዓ.ም',
      gcTitle: 'የአውሮፓዊ አቆጣጠር',
      ecTitle: 'የኢትዮጵያ አቆጣጠር (ዓ.ም)',
    },
    tracker: {
      sectionTag: '04. የደንበኛ መግቢያ ቁልፍ እና ማሳወቂያዎች (BR-006)',
      sectionTitle: 'ካሳዎን በግል የደንበኛ መግቢያ ቁልፍዎ ይከታተሉ።',
      lockClaimView: 'የካሳ እይታን ዝጋ',
      unlockTitle: 'የካሳ መዝገብዎን ይክፈቱ',
      unlockDesc:
        'የአደጋ ማስታወቂያ ሲያስገቡ የተሰጠዎትን ወይም ከቅርንጫፍ የካሳ አስተካካይ የተቀበሉትን የማጣቀሻ ቁጥር እና የደንበኛ መግቢያ ቁልፍ ያስገቡ።',
      refOrClaimLabel: 'የማጣቀሻ ወይም የካሳ ቁጥር',
      accessKeyLabel: 'የደንበኛ መግቢያ ቁልፍ',
      unlockBtn: 'ካሳዬን ክፈት',
      verifyingBtn: 'ቁልፉን በማረጋገጥ ላይ...',
      howTitle: 'የደንበኛ ቁልፍ ካሳዎን እንዴት እንደሚጠብቅ',
      how1Title: '1. የተለየ የግል መግቢያ፡',
      how1Desc: 'እያንዳንዱ ቁልፍ የእርስዎን የካሳ ፋይል፣ የግምገማ ሪፖርት እና የጥገና ሁኔታ ብቻ ይከፍታል (BR-006)።',
      how2Title: '2. ፈጣን መለያ መስጠት፡',
      how2Desc: 'ከላይ ያለውን የአደጋ ማስታወቂያ ቅጽ ሲያስገቡ የማጣቀሻ ቁጥር እና የመግቢያ ቁልፍ ወዲያውኑ ይፈጠራሉ።',
      how3Title: '3. በቅርንጫፍ እንደገና መስጠት፡',
      how3Desc: 'ቁልፍዎ ከጠፋብዎ ወይም በቅርንጫፍ በአካል ካመለከቱ፣ የካሳ አስተካካይዎ አዲስ ቁልፍ ሊሰጥዎት ይችላል።',
      fileNewBtn: 'አዲስ የአደጋ ማስታወቂያ አስገባ',
      authErrorFallback: 'የደንበኛ መግቢያ ቁልፉን ማረጋገጥ አልተቻለም።',
      networkError: 'የደንበኛ ቁልፍ በማረጋገጥ ላይ የኔትወርክ ስህተት ተፈጥሯል።',
      claimNoPrefix: 'የካሳ ቁጥር፡',
      refPrefix: 'ማጣቀሻ፡',
      drivableRoute: 'የሚነዳ (የምርመራ መስመር)',
      nonDrivableRoute: 'የማይነዳ (የመጎተቻ መስመር)',
      insuredLabel: 'መድን ገቢ፡',
      adjusterLabel: 'አስተካካይ፡',
      claimStatusLabel: 'የካሳ ሁኔታ',
      printForm: 'ቅጹን አትም',
      downloadNotification: 'ማስታወቂያ አውርድ',
      generatingPdf: 'PDF በማዘጋጀት ላይ...',
      notificationDateLabel: 'የማስታወቂያ ቀን (GC / EC)',
      accidentDateLabel: 'የአደጋው ቀን (GC / EC)',
      licenseExpiryLabel: 'የመንጃ ፈቃድ ማብቂያ ቀን (GC / EC)',
      credentialsTitle: 'የደንበኛ መግቢያ መረጃዎች',
      copyAccessKey: 'ቁልፉን ቅዳ',
      copiedKey: 'ተቀድቷል',
      actionRequiredTag: 'የደንበኛ እርምጃ ያስፈልጋል · የግምገማ ሪፖርት ዝግጁ ነው',
      approvedReportTag: 'የጸደቀ የቴክኒክ ግምገማ ሪፖርት',
      viewDetailsForm: 'ዝርዝር ቅጽ ይመልከቱ',
      viewPdf: 'PDF ይመልከቱ',
      downloadPdf: 'PDF አውርድ',
      approveAndProceedBtn: 'ግምገማውን አጽድቅ እና ወደ ጨረታ ቀጥል',
      requestReassessmentBtn: 'ቅሬታ አቅርብ / ዳግም ግምገማ ጠይቅ',
      reassessmentPlaceholder: 'ዳግም ግምገማ የሚጠይቁበትን ምክንያት ይጻፉ (ወደ ሰርቬየር ኃላፊ ይላካል)...',
      sendComplaintBtn: 'የዳግም ግምገማ ጥያቄ ላክ',
      finalInspectionPassedTag: 'የመጨረሻ ምርመራ አልፏል · የተጠናቀቀውን ጥገና ያረጋግጡ',
      finalInspectionDescPrefix: 'ሰርቬየር የተጠናቀቀውን ጥገና አረጋግጧል በ',
      confirmCompletedRepairBtn: 'የተጠናቀቀውን ጥገና አረጋግጥ',
      clientResponseRecorded: 'የደንበኛ ምላሽ ተመዝግቧል',
      responsibleLabel: 'ኃላፊ፡',
      completedLabel: 'ተጠናቋል',
      inProgressLabel: 'በሂደት ላይ',
      pendingLabel: 'በመጠባበቅ ላይ',
    },
    branches: {
      sectionTag: '05. የቅርንጫፎች የካሳ መረብ',
      sectionTitle: 'የዲስትሪክት እና የክልል የካሳ መቀበያ ቢሮዎች።',
      allTab: 'ሁሉም',
      addisTab: 'አዲስ አበባ',
      regionalTab: 'ክልላዊ',
      emptyTitle: 'እስካሁን የተዋቀረ ዲስትሪክት ወይም ክልላዊ ቅርንጫፍ የለም።',
      emptyDesc:
        'ሱፐር አድሚን ከመጀመሪያው ጭነት በኋላ በሰራተኞች መግቢያ ውስጥ ቅርንጫፎችን ይፈጥራል።',
      parentLabel: 'ዋና ቅርንጫፍ፡',
      telLabel: 'ስልክ፡',
      faxLabel: 'ፋክስ፡',
      notifyBranchBtn: 'በዚህ ቅርንጫፍ አሳውቅ',
      footerNotice: 'የደንበኛ መመሪያ',
      footerForm: 'የአደጋ ማስታወቂያ ቅጽ',
      footerTrack: 'ካሳ ይከታተሉ',
      footerClientKey: 'የደንበኛ ቁልፍ መግቢያ',
      footerStaffLogin: 'የሰራተኞች መግቢያ',
      footerGarageLogin: 'የጋራዥ መግቢያ',
    },
    login: {
      backToLanding: 'ወደ ይፋዊ የአደጋ ማስታወቂያ ገጽ ተመለስ',
      systemTag: 'የተሽከርካሪ ካሳ አስተዳደር ስርዓት · MCS',
      headline: 'ለሰራተኞች፣ ለጋራዦች እና በቁልፍ ለተረጋገጡ ደንበኞች መግቢያ።',
      subtitle:
        'የተፈቀደላቸው ሰራተኞች፣ የተመዘገቡ የጥገና ጋራዦች እና የካሳ ማጣቀሻና የመግቢያ ቁልፍ ያላቸው ደንበኞች እዚህ ይግቡ።',
      clientAccessTitle: 'የደንበኛ ቁልፍ መግቢያ',
      clientAccessDesc:
        'ደንበኞች በማስታወቂያ ወቅት የተሰጣቸውን የካሳ ማጣቀሻ እና የግል መግቢያ ቁልፍ በመጠቀም የራሳቸውን የካሳ ፋይል ብቻ ይከፍታሉ (BR-006)።',
      staffPortalTitle: 'የውስጥ ሰራተኞች መግቢያ',
      staffPortalDesc:
        'ሲስተም አድሚን፣ አንደርራይቲንግ፣ የካሳ አስተካካዮችና ስራ አስኪያጆች፣ ሰርቬየሮች፣ የታወር እና የርክክብ ባለሙያዎች በቅርንጫፍ ወሰን ይገባሉ።',
      garagePortalTitle: 'የተመዘገቡ ጋራዦች መግቢያ',
      garagePortalDesc:
        'ጋራዦች በሲስተም አስተዳደር ብቻ የሚመዘገቡ ሲሆን ለተጋበዙ የጨረታ ጥያቄዎች እና ለጸደቁ የስራ ትእዛዞች ብቻ መዳረሻ አላቸው።',
      securityTitle: 'ደህንነት እና የኦዲት ቁጥጥር',
      securityDesc:
        'ሁሉም የመግቢያ ሙከራዎች እና የማጽደቅ ውሳኔዎች በኦዲት መዝገብ ውስጥ ይቀመጣሉ። የታገዱ መለያዎች ወዲያውኑ ይቆማሉ።',
      tabStaff: 'የሰራተኞች መግቢያ',
      tabGarage: 'የጋራዥ መግቢያ',
      tabClient: 'የደንበኛ ቁልፍ',
      checkingStatus: 'የስራ ቦታ ማረጋገጫ ሁኔታ በመፈተሽ ላይ...',
      bootstrapTitle: 'የመጀመሪያ ጊዜ ስርዓት እና ሱፐር አድሚን ማዋቀር',
      bootstrapDesc:
        'አብሮ የተሰራ የአካባቢ ማከማቻ (ከምሳሌ መረጃ ጋር) ይጠቀሙ ወይም PostgreSQL ያገናኙና የድርጅትዎን ስም እና የመጀመሪያ ሱፐር አድሚን መለያ ያዘጋጁ።',
      companyNameLabel: 'የኩባንያ / ድርጅት ስም *',
      idPrefixLabel: 'የመለያ ቅድመ ቅጥያ *',
      adminUsernameLabel: 'የአድሚን የተጠቃሚ ስም',
      fullNameLabel: 'ሙሉ ስም',
      choosePasswordLabel: 'የይለፍ ቃል ይምረጡ (ቢያንስ 8 ፊደላት)',
      confirmPasswordLabel: 'የይለፍ ቃል ያረጋግጡ',
      initializeBtn: 'ሱፐር አድሚንን ጀምር እና ግባ',
      initializingBtn: 'በመጀመር ላይ...',
      staffSignInTitle: 'የውስጥ ሰራተኞች መግቢያ',
      staffSignInDesc: 'በተመደበልዎ የሰራተኛ የተጠቃሚ ስም እና የይለፍ ቃል ይግቡ።',
      usernameLabel: 'የተጠቃሚ ስም',
      passwordLabel: 'የይለፍ ቃል',
      signInStaffBtn: 'ወደ ሰራተኞች መግቢያ ግባ',
      signingInBtn: 'በመግባት ላይ...',
      staffNote:
        'የውስጥ ሰራተኛ መለያዎች በሲስተም አስተዳደር ብቻ ይመዘገባሉ። ጋራዦች በጋራዥ መግቢያ በኩል ይገባሉ።',
      garageSignInTitle: 'የተመዘገበ ጋራዥ መግቢያ',
      garageSignInDesc:
        'በሲስተም አስተዳደር በተሰጥዎት መለያ የጨረታ ግብዣዎችን እና የስራ ትእዛዞችን ይመልከቱ።',
      garageUsernameLabel: 'የጋራዥ የተጠቃሚ ስም',
      signInGarageBtn: 'ወደ ጋራዥ መግቢያ ግባ',
      garageNotePrefix: 'የተፈቀደላቸው ጋራዦች የሚመዘገቡት በሲስተም አስተዳደር ብቻ ሲሆን ለተወሰነ',
      garageNoteSuffix: 'ቅርንጫፍ አይገደቡም።',
      clientPortalTitle: 'የደንበኛ ካሳ መግቢያ ቁልፍ',
      clientPortalDesc:
        'የካሳ ማጣቀሻ ቁጥርዎን እና የግል መግቢያ ቁልፍዎን ያስገቡ።',
      claimRefLabel: 'የካሳ ማጣቀሻ ቁጥር',
      clientAccessKeyLabel: 'የደንበኛ መግቢያ ቁልፍ',
      unlockClaimBtn: 'ካሳዬን ክፈት',
      verifyingKeyBtn: 'ቁልፉን በማረጋገጥ ላይ...',
      showPassword: 'የይለፍ ቃል አሳይ',
      hidePassword: 'የይለፍ ቃል ደብቅ',
    },
    workspace: {
      garagePortal: 'የጋራዥ መግቢያ',
      systemAdministration: 'የሲስተም አስተዳደር',
      staffPortal: 'የMCMS ሰራተኞች መግቢያ',
      registeredGarageGroup: 'የተመዘገበ ጋራዥ',
      systemWideScope: 'ስርዓት-አቀፍ (ሁሉም ቅርንጫፎች)',
      independentRepairNetwork: 'ነጻ የጥገና መረብ',
      allBranchesHeadOffice: 'ሁሉም ቅርንጫፎች (ዋና መሥሪያ ቤት)',
      openSidebar: 'የጎን ማውጫውን ክፈት',
      closeSidebar: 'የጎን ማውጫውን ዝጋ',
      publicLandingBtn: 'ይፋዊ የአደጋ ማስታወቂያ ገጽ',
      signOutBtn: 'ውጣ',
      incomingBranchFiles: 'የገቡ የቅርንጫፍ ፋይሎች',
      allSealedBidsDelivered: 'ሁሉም የታሸጉ ጨረታዎች ደርሰዋል',
      sealedBidAlertTitle: 'የታሸገ ጨረታ ማሳወቂያ (አስተካካይ · ስራ አስኪያጅ · ዳይሬክተር)',
      readyForOpening: 'ለመክፈት ዝግጁ',
      openClaimBtn: 'ካሳውን ክፈት',
      acknowledgeBtn: 'አረጋግጥ',
      approvalRequestsBadge: 'ማጽደቅ የተጠየቀ',
      approvalAlertTitle: 'በመጠባበቅ ላይ ያሉ የማጽደቅ ጥያቄዎች',
      approvalWaitingCount: 'ማጽደቅን በመጠባበቅ ላይ',
      reviewApprovalBtn: 'ገምግም እና አጽድቅ',
      dismissBtn: 'አሰናብት',
      technicalAssessmentBadge: 'የጉዳት ግምገማ ጸድቋል',
      technicalAssessmentTitle:
        'የቴክኒክ ቡድን ማሳወቂያ — የጸደቁ የግምገማ ጥያቄዎች',
      technicalAssessmentReadyCount: 'ለቴክኒክ ሰርቬይ ዝግጁ',
      nextTasksBadge: 'ቀጣይ ተግባራት ዝግጁ',
      nextTasksTitle: 'ቀጣይ ተግባር ዝግጁ ነው — የቀደመው ደረጃ ተጠናቋል',
      nextTasksReadyCount: 'ለእርስዎ ሚና ዝግጁ',
      nav: {
        overview: 'የሚና ዳሽቦርድ',
        operationGroup: 'የሥራ ክንውን',
        claims: 'ካሳዎች እና የስራ ሂደት',
        branchTransfers: 'የቅርንጫፍ ፋይል ዝውውር',
        recoveryCollection: 'የሪከቨሪ ክፍያ አሰባሰብ',
        vehiclesInGarage: 'ጋራዥ ውስጥ ያሉ ተሽከርካሪዎች',
        notificationLog: 'የካሳ ማሳወቂያ መዝገብ',
        dailyReport: 'ዕለታዊ የሥራ ሪፖርት',
        reportGroup: 'ሪፖርት',
        reportDaily: 'ዕለታዊ ሪፖርት',
        reportWeekly: 'ሳምንታዊ',
        reportMonthly: 'ወርሃዊ',
        reportQuarterly: 'የሩብ ዓመት',
        reportYearly: 'ዓመታዊ',
        reportFromTo: 'ከ – እስከ',
        surveyBidders: 'የሰርቬይ ዝርዝር እና ተጫራቾች',
        garage: 'ጨረታዎች እና የስራ ትእዛዞች',
        sysAdminGroup: 'የሲስተም አስተዳዳሪ',
        users: 'የሰራተኞች ምዝገባ',
        garagesAdmin: 'የጋራዥ ምዝገባ',
        branchesAdmin: 'የቅርንጫፍ አስተዳደር',
        roles: 'የRBAC ፈቃዶች',
        settings: 'ተለዋዋጭ ቅንብሮች',
        audit: 'የመግቢያ እና ኦዲት መዝገቦች',
        changePassword: 'የይለፍ ቃል ቀይር',
      },
      userGroups: {
        'System Administration': 'የሲስተም አስተዳደር',
        Operational: 'የሥራ ሂደት (Operational)',
        Technical: 'ቴክኒካል (Technical)',
        'Non-Technical': 'ቴክኒካል ያልሆነ (Non-Technical)',
        'External Garage': 'ውጫዊ ጋራዥ',
      },
      dashboard: {
        invitedClaims: 'የተጋበዙ / የተመደቡ ካሳዎች',
        assignedSurveys: 'የተመደቡ የሰርቬይ ስራዎች',
        branchScopedClaims: 'በቅርንጫፍ ወሰን ያሉ ካሳዎች',
        pendingAction: 'በመጠባበቅ ላይ ያለ እርምጃ / ማጽደቅ',
        totalManagedAccounts: 'ጠቅላላ የሚተዳደሩ መለያዎች',
        activeWorkOrders: 'ንቁ የስራ ትእዛዞች',
        vehicleTypesServiced: 'የሚስተናገዱ የተሽከርካሪ ዓይነቶች',
        accessScope: 'የመዳረሻ ወሰን',
        assignedTasksOnly: 'የተመደቡ የሰርቬይ ስራዎች ብቻ',
        roleResponsibilities: 'የሚና ኃላፊነቶች',
        garageResp:
          'በተጋበዙ ካሳዎች ላይ የታሸጉ የጥገና ጨረታዎችን ያቅርቡ፣ የጸደቁ የስራ ትእዛዞችን ያከናውኑ፣ ተጨማሪ የጉዳት ጥያቄዎችን ያቅርቡ።',
        adminResp:
          'የሰራተኛና የጋራዥ መለያዎችን፣ የቅርንጫፍ ምደባዎችን፣ የRBAC ፈቃዶችን፣ የጣቢያ ቅንብሮችን እና የኦዲት መዝገቦችን ያስተዳድሩ።',
        surveyorResp:
          'በሰርቬየር ኃላፊ ወይም ተቆጣጣሪ የተመደቡልዎትን የተሽከርካሪ ካሳዎች ብቻ ይመልከቱ፣ የጉዳት ግምገማ ሪፖርት ያቅርቡ።',
        directorResp:
          'በተፈቀደልዎ ቅርንጫፍ ወሰን ውስጥ የካሳ እና የአንደርራይቲንግ ኃላፊነቶችን ያከናውኑ እንዲሁም የማሳወቂያ መዝገቦችን ይመርምሩ።',
        auditorResp:
          'በተፈቀደልዎ ቅርንጫፍ ወሰን ውስጥ የካሳ ማሳወቂያ መዝገቦችን እና የካሳ ሰነዶችን በንባብ-ብቻ ይቆጣጠሩ።',
        defaultStaffResp:
          'በተመደበልዎ የሥራ ሚና እና የቅርንጫፍ ወሰን መሠረት ካሳዎችን ያስተናግዱ።',
      },
      passwordModal: {
        title: 'የይለፍ ቃል ቀይር',
        signedInAs: 'የገቡት በ',
        currentPassword: 'የአሁኑ የይለፍ ቃል *',
        newPassword: 'አዲስ የይለፍ ቃል (ቢያንስ 8 ፊደላት) *',
        confirmPassword: 'አዲሱን የይለፍ ቃል ያረጋግጡ *',
        updateBtn: 'የይለፍ ቃል አዘምን',
        updatingBtn: 'በማዘመን ላይ...',
        minLengthError: 'አዲሱ የይለፍ ቃል ቢያንስ 8 ቁምፊዎች መሆን አለበት።',
        mismatchError: 'አዲሱ የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም።',
        successMsg: 'የይለፍ ቃልዎ ተዘምኗል።',
        networkError: 'የይለፍ ቃል በማዘመን ላይ የኔትወርክ ስህተት ተፈጥሯል።',
      },
    },
  },

  om: {
    languageName: 'Afaan Oromo',
    common: {
      selectLanguage: 'Afaan filadhu',
      checkingInstall: "Haala fe'umsaa MCMS mirkaneessaa jira...",
      installIncompleteBanner:
        'Qindaa’inni jalqabaa hin xumuramne: hanga ammaatti herregni Super Admin hin uumamne.',
      completeInstallBtn: 'Qindaa’ina Super Admin Xumuri',
      yes: 'Eeyyee',
      no: 'Lakki',
      notApplicable: 'Hin ilaallatu',
      cancel: 'Haqi',
    },
    nav: {
      claimProcess: 'Adeemsa Beenyaa',
      accidentForm: 'Unka Balaa',
      trackClaim: 'Himata Hordofi',
      branches: 'Dameewwan',
      staffAndGarages: 'Hojjettoota & Garaajii',
      staffAndGarageLogin: 'Seensa Hojjettootaa & Garaajii',
      notifyAccident: 'Balaa Beeksisi',
      openMenu: 'Baafata bani',
      closeMenu: 'Baafata cufi',
    },
    hero: {
      systemLabel: 'Sirna Bulchiinsa Beenyaa Konkolaataa',
      headline: 'Balaa konkolaataa beeksisaatii lakkoofsa eenyummeessaa keessan battalumatti fudhadhaa.',
      description:
        'Beeksisa Balaa Konkolaataa (የመኪና አደጋ ማስታወቂያ) toora interneetii irratti dhiyeessaa, suuraalee balaa fi saxaxa iddoo balaa itti dabalaa, akkasumas himata konkolaataa oofamuu danda’uu ykn harkifamuu gara damee keessaniitti kallattiin ergaa.',
      startNotification: 'Beeksisa Balaa Jalqabi',
      trackExistingClaim: 'Himata Jiru Hordofi',
      headOfficeLabel: 'Waajjira Muummee Finfinnee: +251 11 551 2400',
      clientPortalIntake: 'Fudhattoota Maamiltootaa',
      mediaFallbackTitle: 'Madaallii Beenyaa Konkolaataa Giddugaleessaa',
      mediaFallbackSubtitle: 'Neetworkii Fudhattootaa Finfinnee fi Dameewwan Naannoo',
      overlayTag: 'Sirna Bulchiinsa Beenyaa Konkolaataa Giddugaleessaa',
      overlayText:
        'Kallattiin gara Qindeessaa Beenyaa, Ergaa Harkisaa fi Garee Sakatta’iinsa Teeknikaa',
      metric1Value: '24 / 7',
      metric1Desc: 'Beeksisa balaa toora interneetii fi ragaa fudhachuu',
      metric2Value: 'Battalumatti',
      metric2Desc: 'Akkuma dhiyaateen lakkoofsi eenyummeessaa addaa ni kennama',
      metric3Value: 'Damee 8',
      metric3Desc: 'Dameewwan Finfinnee fi naannoo kallattiin walitti hidhaman',
      metric4Value: 'Karaa 2',
      metric4Desc: 'Sakatta’iinsa konkolaataa oofamuu ykn tajaajila harkisaa',
    },
    workflow: {
      section1Tag: '01. Kabajamoo Maamiltoota Keenyaa · Dear Policy Holder',
      section1Title: 'Beeksisa balaa dhiyeessuun dura qajeelfamoota barbaachisoo.',
      section1DescPrefix:
        'Kaayyoon keenya himata sirrii ta’eef kaffaltii saffisaa raawwachuu qofa osoo hin taane seeraanis isin eeguu fi gargaaruu dha. Maaloo seerota sadii beeksisa',
      section1DescSuffix: 'irraa kennaman kana hordofaa.',
      directives: [
        {
          number: '01',
          title: 'Saffisaanii fi Sirriitti Gabaasaa',
          subtitle: 'Report Promptly & Accurately',
          body: 'Dhimmichi faayidaa keessaniif ta’us ta’uu baatus kutaa hunda sirriitti guutaa. Saffisaan beeksisuun mirkaneessa poolisii ni ariifachiisa, mirga keessanis ni eega.',
        },
        {
          number: '02',
          title: 'Balleessaa Hin Amaninaa Kaffaltiis Hin Waadaaminaa',
          subtitle: 'Do Not Admit Liability or Offer Payment',
          body: 'Iddoo balaa irrattis ta’e sana booda waadaa kaffaltii, kaffaltii dhiyeessuu ykn balleessaa amanuu hin raawwatinaa. Kun adeemsa furmaataa ni miidha.',
        },
        {
          number: '03',
          title: 'Xalayaa Qaama Sadaffaa Battalumatti Dabarsaa',
          subtitle: 'Forward Third-Party Communications',
          body: 'Gaaffii afaanii ykn barreeffamaa, waamicha ykn xalayaa qaama sadaffaa irraa dhufu deebii osoo hin kennin kallattiin gara MCStti dabarsaa. Unka kana kennuun balleessaa amanuu miti.',
        },
      ],
      section2Tag: '02. Adeemsa Himataa Jalqabaa Hanga Xumuraatti',
      section2Title: 'Haalli konkolaataa keessanii tarkaanfii itti aanu akkamitti akka murteessu.',
      drivableTab: 'Konkolaataa Oofamu',
      nonDrivableTab: 'Kan Hin Oofamne (Harkisaa)',
      drivableRouteTag: 'Karaa Sakatta’iinsa Kallattii',
      nonDrivableRouteTag: 'Karaa Harkisaa fi Eegumsaa',
      drivableRouteTitle: 'Konkolaataan nagumaan gara iddoo sakatta’iinsaatti oofamuu danda’a',
      nonDrivableRouteTitle: 'Konkolaataan socho’uu hin danda’u, harkisaa barbaada',
      drivableRouteDesc:
        'Qindeessaan Beenyaa erga galmeessee fi Qorataan Poolisii erga mirkaneessee booda, To’ataan Sakatta’iinsaa caalbaasii garaajii dura ogeessa sakatta’iinsaa ramada.',
      nonDrivableRouteDesc:
        'Qindeessaan Beenyaa battalumatti harkisaa gaafata, To’ataan Taaworii konkolaataa harkisaa erga, Ogeessi Walharkaa Fuudhiinsaa immoo madaallii teeknikaa dura konkolaataa fuudhee galmeessa.',
      notifyDrivableCta: 'Konkolaataa Oofamu Beeksisi',
      notifyTowingCta: 'Balaa Beeksisi & Harkisaa Gaafadhu',
      stagePrefix: 'Sadarkaa 0',
      drivableSteps: [
        {
          step: 1,
          title: 'Beeksisa Balaa fi Galmee',
          role: 'Maamila & Qindeessaa Beenyaa',
          detail:
            'Maamilli beeksisa suuraa fi saxaxa waliin dhiyeessa; lakkoofsi addaa kennamee damee irratti galmaa’a.',
        },
        {
          step: 2,
          title: 'Mirkaneessa Poolisii fi Poolisii Tiraafikaa',
          role: 'Andarraayitara & Qindeessaa Beenyaa',
          detail:
            'Sirrummaan poolisii, galmeen konkolaataa, daangaan uwwisaa fi galmeen buufata poolisii ni mirkaneeffamu.',
        },
        {
          step: 3,
          title: 'Ramaddii Sakatta’iinsaa fi Qorannoo',
          role: 'To’ataa Sakatta’iinsaa & Sakatta’aa',
          detail:
            'To’ataan Sakatta’iinsaa madaallii miidhaa konkolaataatiif sakatta’aa waliinii ykn kophaa ni ramada.',
        },
        {
          step: 4,
          title: 'Raggaasisuu Gabaasaa fi Fudhannaa Maamilaa',
          role: 'To’ataa Sakatta’iinsaa & Maamila',
          detail:
            'Gabaasni madaallii miidhaa ragga’e akka fudhatu ykn irra deebi’ee akka sakatta’amu maamilaaf ni qoodama.',
        },
        {
          step: 5,
          title: 'Caalbaasii Garaajii fi Ajaja Hojii',
          role: 'Koree Caalbaasii & Hogganaa Beenyaa',
          detail:
            'Garaajonni galmaa’an caalbaasii saamsame dhiyeessu; koreen mo’ataa filatee hogganaan ajaja hojii raggaasisa.',
        },
        {
          step: 6,
          title: 'Sakatta’iinsa Xumuraa fi Gadi Lakkisuu',
          role: 'Sakatta’aa, Maamila & Garaajii',
          detail:
            'Suphaan erga xumuramee sakatta’iinsa xumuraa fi mirkaneessa maamilaa booda hayyamni gadi lakkisuu ni kennama.',
        },
      ],
      nonDrivableSteps: [
        {
          step: 1,
          title: 'Beeksisa Ariifachiisaa fi Gaaffii Harkisaa',
          role: 'Maamila & Qindeessaa Beenyaa',
          detail:
            'Maamilli konkolaataan akka hin oofamne ibsa; Qindeessaan Beenyaa battalumatti harkisaa gaafata.',
        },
        {
          step: 2,
          title: 'Ramaddii Harkisaa fi Walharkaa Fuudhiinsa',
          role: 'To’ataa Taaworii & Ogeessa Walharkaa Fuudhiinsaa',
          detail:
            'To’ataan Taaworii konkolaataa harkisaa erga; ogeessi walharkaa fuudhiinsaa furtuu, kiiloo meetiraa fi kuusaa galmeessa.',
        },
        {
          step: 3,
          title: 'Qorannoo fi Gaaffii Madaallii Miidhaa',
          role: 'Qindeessaa Beenyaa & Hogganaa Beenyaa',
          detail:
            'Qindeessaan ragaalee poolisii fi ragaa bahaa walitti qaba; hogganaan madaallii teeknikaa hayyama.',
        },
        {
          step: 4,
          title: 'Madaallii Teeknikaa fi Ilaalcha Maamilaa',
          role: 'Hogganaa Sakatta’iinsaa, Sakatta’aa & Maamila',
          detail:
            'Sakatta’aan konkolaataa hin sochoone qorata; hogganaan gabaasicha raggaasisee maamilaaf erga.',
        },
        {
          step: 5,
          title: 'Caalbaasii Garaajii, Ajaja Hojii fi Suphaa',
          role: 'Koree Caalbaasii & Garaajii Galmaa’e',
          detail:
            'Garaajiin mo’ate suphaa hayyamame raawwata; miidhaan dabalataa yoo jiraate hayyama qaamolee dhimmi ilaallatuun mirkanaa’a.',
        },
        {
          step: 6,
          title: 'Hayyama Gadi Lakkisuu fi Fudhannaa',
          role: 'Hogganaa Teeknikaa Alaa & Garaajii',
          detail:
            'Sakatta’iinsa xumuraa fi mirkaneessa maamilaa booda hayyamni gadi lakkisuu ni kennama.',
        },
      ],
    },
    form: {
      sectionTag: '03. Beeksisa Balaa Konkolaataa · Notification of Motor Accident',
      sectionTitle: 'Gabaasa balaa konkolaataa seera-qabeessa guutaa.',
      stepPrefix: 'Sadarkaa 0',
      doneLabel: 'Xumurameera',
      stepTitles: ['Poolisii & Maamila', 'Konkolaataa & Konkolaachisaa', 'Balaa & Poolisii', 'Miidhaa & Mallattoo'],
      stepSubtitles: ['Policy & Insured', 'Vehicle & Driver', 'Accident & Police', 'Damages & Sign'],
      step1Heading: 'Damee fi Odeeffannoo Abbaa Poolisii',
      step1DescPrefix: 'Odeeffannoo abbaa inshuraansii fi poolisii akkuma waraqaa',
      step1DescSuffix: 'irratti barreeffameen sirriitti galchaa.',
      branchLabel: 'Aanaa / Damee *',
      noBranchesOption: 'Fudhattoota Giddugaleessaa (Dameen hin qindaa’in)',
      notificationDateLabel: 'Guyyaa Beeksisa (Kalaandarii GC & Itoophiyaa)',
      policyNoLabel: 'Lakkoofsa Poolisii *',
      policyNoPlaceholder: 'POL-AA-2026-88412',
      renewalDateLabel: 'Guyyaa Haaromsaa',
      insuredNameLabel: 'Maqaa Guutuu Abbaa Poolisii *',
      insuredNamePlaceholder: 'Maqaa guutuu seera-qabeessa',
      insuredNameGroupLabel:
        'Maqaa Guutuu Abbaa Poolisii (Ingliffaan ykn Amaariffaan yoo xiqqaate tokko dirqama) *',
      insuredNameEnglishLabel: 'Maqaa Guutuu (Ingliffaan / English)',
      insuredNameEnglishPlaceholder: 'Maqaa guutuu qubee Ingliffaan',
      insuredNameAmharicLabel: 'Maqaa Guutuu (Amaariffaan / በአማርኛ)',
      insuredNameAmharicPlaceholder: 'ሙሉ ስም በአማርኛ',
      insuredNameHint:
        'Yoo xiqqaate tokko (Ingliffaan, Amaariffaan ykn lamaanuu) galchaa. Tokko qofa yoo galchitan Adjuster kan hafe ni guuta.',
      insuredPhoneLabel: 'Lakkoofsa Bilbilaa *',
      insuredEmailLabel: 'Teessoo Iimeelii (odeeffannoo himataatiif)',
      insuredOccupationLabel: 'Hojii ykn Ogummaa',
      insuredOccupationPlaceholder: 'Ogummaa ykn hojii',
      insuredAddressLabel: 'Teessoo *',
      insuredAddressPlaceholder: 'Kutaa magaalaa, Aanaa, Lakk. Manaa, Magaalaa',
      step2VehicleHeading: 'Konkolaataa Inshuraansii Qabu',
      vehicleMakeLabel: 'Gosa Konkolaataa (Make & Model) *',
      vehicleYearLabel: 'Bara Oomishaa',
      plateNumberLabel: 'Lakkoofsa Gabatee *',
      engineCCLabel: 'Humna Mootoraa (C.C.)',
      purposeOfUseLabel: 'Tajaajila Konkolaataa',
      purposeOptions: {
        privatePassenger: 'Imaltoota Dhuunfaa',
        commercialBusiness: 'Daldala / Bizinasii',
        publicTransport: 'Geejjiba Uummataa',
        freightGoods: 'Fe’umsaa / Meeshaa',
      },
      carryingCapacityLabel: 'Humna Fe’umsaa fi Gosa',
      carryingCapacityPlaceholder: 'Fkn. Imaltoota 5 · Sedan',
      drivableQuestion:
        'Konkolaataan yeroo ammaa oofamuu ni danda’aa? (Karaa Sakatta’iinsaa ykn Harkisaa murteessa)',
      drivableYesTitle: 'Eeyyee — Konkolaataan ni oofama',
      drivableYesDesc: 'Mirkaneessa poolisii booda kallattiin gara sakatta’iinsaatti ergama.',
      drivableNoTitle: 'Lakki — Hin oofamu (Harkisaa barbaada)',
      drivableNoDesc: 'Ergaa To’ataa Taaworii fi nagahee Walharkaa Fuudhiinsaa jalqabsiisa.',
      towingDestinationLabel: 'Iddoo Geessii Harkisaa / Mooraa Qabannaa *',
      towingDestinationPlaceholderPrefix: 'Fkn.',
      towingDestinationPlaceholderSuffix: 'Mooraa Giddugaleessaa Qaallittii ykn Garaajii Hayyamame',
      towingDestinationSelectPlaceholder: '-- Iddoo Geessii Harkisaa Filadhaa --',
      towingDestinationAddisAbabaOption: 'Finfinnee (Addis Ababa)',
      towingDestinationOutlyingOption: 'Naannoo / Outlying',
      step2DriverHeading: 'Odeeffannoo Konkolaachisaa',
      driverNameLabel: 'Maqaa Guutuu Konkolaachisaa *',
      driverPhoneLabel: 'Lakkoofsa Bilbilaa',
      driverAgeLabel: 'Umurii',
      licenseNoLabel: 'Lakkoofsa Hayyama Konkolaachisummaa *',
      licenseGradeLabel: 'Sadarkaa Hayyamaa',
      licenseExpiryLabel: 'Guyyaa Hayyamni Itti Dhumatu (GC & Itoophiyaa)',
      step3Heading: 'Odeeffannoo Bal’aa Balaa',
      accidentDateLabel: 'Guyyaa Balaa * (GC & Itoophiyaa)',
      accidentTimeLabel: 'Sa’aatii',
      speedLabel: 'Saffisa Konkolaataa (km/h)',
      accidentPlaceLabel: 'Iddoo Balaa *',
      accidentPlacePlaceholder: 'Daandii, walqunnamtii daandii, kutaa magaalaa',
      distanceNearSideLabel: 'Fageenya Qarqara Daandii Irraa',
      hornSoundedLabel: 'Xurumbaan sirriitti dhaga’ameeraa?',
      insuredInVehicleLabel: 'Konkolaataa keessa turtanii?',
      accidentDescLabel: 'Ibsa Balaa (Haala Daandii, Qilleensaa fi Mul’annaa) *',
      accidentDescPlaceholder:
        'Haala daandii, qilleensaa, mul’annaa fi akkaataa walitti bu’iinsi itti uumame ibsaa...',
      step3OtherHeading: 'Qaamolee Biroo, Poolisii fi Ragaa Bahaa',
      otherPartyLabel: 'Abbaa fi Konkolaachisaa Konkolaataa Biraa',
      otherPartyPlaceholder: 'Maqaa, lakkoofsa gabatee fi teessoo yoo beekame',
      responsibleOpinionLabel: 'Akka yaada keessaniitti eenyutu itti gaafatama?',
      policeStationLabel: 'Buufata Poolisii (yoo poolisiin qabame)',
      policeStationPlaceholder: 'Maqaa buufata poolisii',
      officerNameLabel: 'Maqaa Miseensa Poolisii',
      officerIdLabel: 'Lakkoofsa Eenyummeessaa Poolisii',
      inVehicleWitnessesLabel: 'Imaltoota / Ragaa Bahaa Konkolaataa Keessaa',
      inVehicleWitnessesPlaceholder: 'Maqaa fi teessoo',
      independentWitnessesLabel: 'Ragaa Bahaa Alaa (Imaltootaan Ala)',
      independentWitnessesPlaceholder: 'Maqaa fi bilbila (ykn sababa hin jirreef ibsaa)',
      step4Heading: 'Miidhaa Qabeenyaa fi Namaa',
      ownVehicleDamageLabel: 'Tarreeffama miidhaa konkolaataa keessan irra gahe *',
      ownVehicleDamagePlaceholder: 'Qaamolee miidhaman, ibsaa, daawwitii ykn mekaanikaa tarreessaa',
      thirdPartyDamageLabel: 'Miidhaa Qabeenya / Konkolaataa Qaama Sadaffaa',
      thirdPartyDamagePlaceholder: 'Miidhaan qabeenya qaama sadaffaa yoo jiraate ibsaa',
      injuriesLabel: 'Ibsa Miidhaa Namoota Irra Gahe',
      injuriesPlaceholder: "Maqaa, teessoo fi gosa miidhaa (ykn 'Hin jiru' jedhaa)",
      evidenceTitle: 'Suuraalee Balaa fi Sanadoota Deeggarsaa',
      evidenceDesc: 'Suuraa iddoo balaa, hayyama konkolaachisummaa, poolisii ykn waraqaa poolisii fe’aa.',
      attachFiles: 'Faayiloota Hidhi',
      noFilesYet: 'Hanga ammaatti faayiliin hin hidhamne. Suuraan mirkaneessa ni ariifachiisa.',
      evidenceCategories: {
        accidentPhoto: 'Suuraa Balaa',
        driverLicense: 'Hayyama Konkolaachisaa',
        policyDocument: 'Sanada Poolisii',
        policeReport: 'Gabaasa Poolisii',
        other: 'Kan Biraa',
      },
      declarationText:
        'Ani/Nuyi odeeffannoon armaan olitti kenname gama hundaanuu dhugaa fi sirrii ta’uu isaa nan mirkaneessa/ni mirkaneessina; dhimma kana irrattis tumsa barbaachisu hunda gochuuf waadaa nan gala/ni galla.',
      declarationCheckbox:
        'Ibsi koo fi ragaan hidhame hundi sirrii fi dhugaa ta’uu isaa nan mirkaneessa.',
      driverSignatureLabel: 'Mallattoo Konkolaachisaa (Maqaa Guutuu)',
      insuredSignatureLabel: 'Mallattoo Abbaa Poolisii (Maqaa Guutuu) *',
      declarationDateLabel: 'Guyyaa',
      previousBtn: 'Duubatti',
      stepCountPrefix: 'Sadarkaa',
      stepCountOf: 'keessaa 4',
      continueBtn: 'Itti Fufi',
      submitBtn: 'Beeksisa Balaa Ergi',
      submittingBtn: 'Ergaa jira...',
      errors: {
        policyNo: 'Lakkoofsi poolisii ni barbaachisa.',
        insuredName:
          'Maqaan guutuun abbaa poolisii (Ingliffaan ykn Amaariffaan) yoo xiqqaate tokko dirqama.',
        insuredPhone: 'Lakkoofsi bilbilaa ni barbaachisa.',
        insuredAddress: 'Teessoon ni barbaachisa.',
        vehicleMake: 'Gosti konkolaataa ni barbaachisa.',
        plateNumber: 'Lakkoofsi gabatee ni barbaachisa.',
        driverName: 'Maqaan guutuun konkolaachisaa ni barbaachisa.',
        licenseNo: 'Lakkoofsi hayyama konkolaachisaa ni barbaachisa.',
        towingDestinationPrefix: 'Mooraa qabannaa ykn bakka geessii filatamaa ibsaa kan',
        notificationDate: 'Guyyaan beeksisa himataa sirrii ta’uu fi guutamuu qaba.',
        notificationBeforeAccident:
          'Guyyaan Beeksisa Himataa guyyaa balaa dura ta’uu hin danda’u.',
        accidentDate: 'Guyyaan balaa ni barbaachisa.',
        accidentPlace: 'Iddoon balaa ni barbaachisa.',
        accidentDescription: 'Haala daandii, qilleensaa fi balaa bal’inaan ibsaa.',
        damageToOwnVehicle: 'Miidhaa konkolaataa keessan irra gahe ibsaa.',
        declarationAccepted: 'Mirkaneessa dhugummaa waliigaluu qabdu.',
        insuredSignatureName: 'Maqaan mallattoo abbaa poolisii ni barbaachisa.',
        submitFailed: 'Beeksisa erguu hin dandeenye. Odeeffannoo keessan mirkaneessaa irra deebi’aa yaalaa.',
        networkError: 'Dogoggora neetworkii ykn kuusaa deetaa uumameera. Maaloo irra deebi’aa yaalaa.',
      },
      submitted: {
        bannerTitle: 'Beeksisni Balaa Konkolaataa Galmaa’eera',
        bannerDesc:
          'Unka Beeksisa Balaa Konkolaataa guutuu armaan gaditti ilaalaa ykn waraabii maxxansaa.',
        downloadNotification: 'Beeksisa Buusi (PDF)',
        generatingPdf: 'PDF qopheessaa jira...',
        printForm: 'Unka Maxxansi',
        openMyClaimPortal: 'Poortaala Himata Koo Bani',
        docTitle: 'Unka Beeksisa Balaa Konkolaataa · Notification of Motor Accident',
        notificationRefLabel: 'Lakk. Eenyummeessaa Beeksisa',
        claimNoLabel: 'Lakk. Himataa:',
        assignedByAdjuster: 'Qindeessaa Beenyaatiin kan kennamu',
        clientPortalAccessTitle: 'Odeeffannoo Seensa Maamilaa (Hordoffii Himataatiif Eegaa)',
        refNumberLabel: 'Lakkoofsa Eenyummeessaa',
        accessKeyLabel: 'Furtuu Seensa Maamilaa',
        accessKeyHelp:
          'Sadarkaa himataa hordofuu, tilmaama raggaasisuu ykn odeeffannoo maxxansuuf lakkoofsa eenyummeessaa fi furtuu kana fayyadamaa (BR-006).',
        copyKey: 'Furtuu Garagalchi',
        copiedKey: 'Garagalchameera',
        reportAnotherPrompt: 'Balaa konkolaataa biraa gabaasuu barbaadduu?',
        submitAnother: 'Beeksisa Biraa Ergi',
      },
    },
    sketch: {
      title: 'Saxaxa Haala Balaa · Sketch of Accident',
      optional: '(Dirqama miti)',
      collapsedDesc:
        'Kutaa kana darbuu ykn bakka konkolaatotaa fi tuqaa walitti bu’iinsaa saxaxuuf banuu dandeessu.',
      openBtn: 'Saxaxa Balaa Dabali (Dirqama miti)',
      openDesc:
        'Sarara konkolaataa, qarqara daandii fi iddoo walitti bu’iinsaa armaan gaditti kaasaa ykn darbaa.',
      fourWay: 'Walqunnamtii 4',
      twoWay: 'Daandii Kallattii 2',
      placeCarA: '+ Konkolaataa A Kaa’i',
      placeCarB: '+ Konkolaataa B Kaa’i',
      skipSketch: 'Saxaxa Darbi',
      penLabel: 'Qalama:',
      ink: 'Qalama Gurraacha',
      insuredPath: 'Karaa Abbaa Poolisii',
      impactThirdParty: 'Walitti Bu’iinsa / Qaama 3ffaa',
      undo: 'Deebisi',
      reset: 'Haqi',
    },
    calendar: {
      monthPlaceholder: 'Ji’a (Month)',
      dayPlaceholder: 'Guyyaa',
      yearPlaceholder: 'Bara',
      gcTitle: 'Kalaandarii Giriigooriyaanii',
      ecTitle: 'Kalaandarii Itoophiyaa (ዓ.ም)',
    },
    tracker: {
      sectionTag: '04. Seensa Furtuu Maamilaa fi Beeksisawwan (BR-006)',
      sectionTitle: 'Furtuu Seensa Maamilaa keessaniin himata keessan dhuunfaan hordofaa.',
      lockClaimView: 'Ilaalcha Himataa Cufi',
      unlockTitle: 'Galmee Himata Keessanii Banaa',
      unlockDesc:
        'Lakkoofsa Eenyummeessaa Himataa fi Furtuu Seensa Maamilaa yeroo beeksisa ergitan isiniif kenname ykn Qindeessaa Beenyaa irraa fudhattan galchaa.',
      refOrClaimLabel: 'Lakkoofsa Eenyummeessaa ykn Himataa',
      accessKeyLabel: 'Furtuu Seensa Maamilaa',
      unlockBtn: 'Himata Koo Bani',
      verifyingBtn: 'Furtuu Mirkaneessaa jira...',
      howTitle: 'Furtuun Seensa Maamilaa Himata Keessan Akkamitti Eega',
      how1Title: '1. Seensa Qophaa’e:',
      how1Desc:
        'Furtuun tokkoon tokkoon faayila himata keessanii, gabaasa madaallii fi suphaa qofa bana (BR-006).',
      how2Title: '2. Kenninsa Battalaa:',
      how2Desc:
        'Beeksisa Balaa Konkolaataa erguun battalumatti Lakkoofsa Eenyummeessaa fi Furtuu Seensaa uuma.',
      how3Title: '3. Irra Deebiin Damee Irraa Kennuu:',
      how3Desc:
        'Furtuun yoo isin jalaa bade ykn qaamaan dameetti dhiyeessitan, Qindeessaan Beenyaa furtuu haaraa isiniif kennuu danda’a.',
      fileNewBtn: 'Beeksisa Balaa Haaraa Galchi',
      authErrorFallback: 'Furtuu Seensa Maamilaa mirkaneessuu hin dandeenye.',
      networkError: 'Furtuu Seensaa mirkaneessuu irratti dogoggorri neetworkii uumameera.',
      claimNoPrefix: 'Lakk. Himataa:',
      refPrefix: 'Eenyummeessaa:',
      drivableRoute: 'Kan Oofamu (Karaa Sakatta’iinsaa)',
      nonDrivableRoute: 'Kan Hin Oofamne (Karaa Harkisaa)',
      insuredLabel: 'Abbaa Poolisii:',
      adjusterLabel: 'Qindeessaa:',
      claimStatusLabel: 'Haala Himataa',
      printForm: 'Unka Maxxansi',
      downloadNotification: 'Beeksisa Buusi',
      generatingPdf: 'PDF qopheessaa jira...',
      notificationDateLabel: 'Guyyaa Beeksisa (GC / EC)',
      accidentDateLabel: 'Guyyaa Balaa (GC / EC)',
      licenseExpiryLabel: 'Guyyaa Dhumaa Hayyamaa (GC / EC)',
      credentialsTitle: 'Odeeffannoo Seensa Poortaala Maamilaa',
      copyAccessKey: 'Furtuu Garagalchi',
      copiedKey: 'Garagalchameera',
      actionRequiredTag: 'Tarkaanfii Maamilaa Barbaachisa · Gabaasni Madaallii Qophaa’eera',
      approvedReportTag: 'Gabaasa Madaallii Teeknikaa Ragga’e',
      viewDetailsForm: 'Unka Bal’aa Ilaali',
      viewPdf: 'PDF Ilaali',
      downloadPdf: 'PDF Buusi',
      approveAndProceedBtn: 'Madaallii Raggaasisi & Gara Caalbaasiitti Darbi',
      requestReassessmentBtn: 'Komii Dhiyeessi / Madaallii Irra Deebii Gaafadhu',
      reassessmentPlaceholder:
        'Sababa madaallii irra deebii barreessaa (kallattiin gara Hogganaa Sakatta’iinsaatti ergama)...',
      sendComplaintBtn: 'Komii Madaallii Irra Deebii Ergi',
      finalInspectionPassedTag: 'Sakatta’iinsi Xumuraa Darbeera · Suphaa Xumurame Mirkaneessi',
      finalInspectionDescPrefix: 'Sakatta’aan suphaan akka xumurame mirkaneesseera kan hojjetame',
      confirmCompletedRepairBtn: 'Suphaa Xumurame Mirkaneessi',
      clientResponseRecorded: 'Deebiin Maamilaa Galmaa’eera',
      responsibleLabel: 'Itti Gaafatamaa:',
      completedLabel: 'Xumurame',
      inProgressLabel: 'Adeemsa Irra',
      pendingLabel: 'Eegaa Jira',
    },
    branches: {
      sectionTag: '05. Neetworkii Dameewwan Beenyaa',
      sectionTitle: 'Waajjiraalee fudhattoota himataa aanaa fi naannoo.',
      allTab: 'Hunda',
      addisTab: 'Finfinnee',
      regionalTab: 'Naannoo',
      emptyTitle: 'Hanga ammaatti dameen aanaa ykn naannoo hin qindaa’in.',
      emptyDesc:
        'Super Admin qindaa’ina jalqabaa booda Poortaala Hojjettootaa keessatti dameewwan uuma.',
      parentLabel: 'Damee Olaanaa:',
      telLabel: 'Bilbila:',
      faxLabel: 'Faaksii:',
      notifyBranchBtn: 'Damee Kanatti Beeksisi',
      footerNotice: 'Qajeelfama Maamilaa',
      footerForm: 'Unka Balaa Konkolaataa',
      footerTrack: 'Himata Hordofi',
      footerClientKey: 'Seensa Furtuu Maamilaa',
      footerStaffLogin: 'Seensa Hojjettootaa',
      footerGarageLogin: 'Seensa Garaajii',
    },
    login: {
      backToLanding: 'Gara Fuula Beeksisa Balaa Uummataatti Deebi’i',
      systemTag: 'Sirna Bulchiinsa Beenyaa Konkolaataa · MCS',
      headline: 'Seensa Gahee Hojii Hojjettootaa, Garaajotaa fi Maamiltoota Furtuu Qabaniif.',
      subtitle:
        'Hojjettoonni hayyamaman, garaajonni suphaa ragga’an fi maamiltoonni Lakkoofsa Himataa fi Furtuu Seensaa qaban asitti seenu.',
      clientAccessTitle: 'Seensa Furtuu Maamilaa',
      clientAccessDesc:
        'Maamiltoonni Lakkoofsa Eenyummeessaa fi Furtuu Seensa dhuunfaa fayyadamuun faayila himata isaanii qofa banu (BR-006).',
      staffPortalTitle: 'Poortaala Hojjettoota Keessaa',
      staffPortalDesc:
        'System Admin, Andarraayitingii, Qindeessitoota Beenyaa fi Hoggantoota, Sakatta’oota fi ogeessota biroo daangaa dameetiin hammata.',
      garagePortalTitle: 'Poortaala Garaajota Galmaa’anii',
      garagePortalDesc:
        'Garaajonni Bulchiinsa Sirnaatiin qofa galmaa’u; seensi isaanii affeerraa caalbaasii fi ajaja hojii ragga’eef qofa daangeffama.',
      securityTitle: 'Eegumsa Nageenyaa fi Odiitii',
      securityDesc:
        'Yaaliiwwan seensaa fi murtoowwan raggaasisuu hundi galmee odiitii keessatti galmaa’u. Herregoonni cufaman battalumatti ni dhorkamu.',
      tabStaff: 'Poortaala Hojjettootaa',
      tabGarage: 'Poortaala Garaajii',
      tabClient: 'Furtuu Maamilaa',
      checkingStatus: 'Haala mirkaneessa bakka hojii sakatta’aa jira...',
      bootstrapTitle: 'Qindaa’ina Sirnaa fi Super Admin Jalqabaa',
      bootstrapDesc:
        'Kuusaa naannoo of-keessaa (deetaa fakkeenyaa waliin) fayyadamaa yookiin PostgreSQL walqabsiisaatii maqaa dhaabbataa fi eenyummeessaa Super Admin qindeessaa.',
      companyNameLabel: 'Maqaa Dhaabbataa / Kampaanii *',
      idPrefixLabel: 'Dura-buutuu Eenyummeessaa *',
      adminUsernameLabel: 'Maqaa Fayyadamaa Admin',
      fullNameLabel: 'Maqaa Guutuu',
      choosePasswordLabel: 'Jecha Iccitii Filadhu (yoo xiqqaate qubee 8)',
      confirmPasswordLabel: 'Jecha Iccitii Mirkaneessi',
      initializeBtn: 'Super Admin Jalqabi & Seeni',
      initializingBtn: 'Jalqabaa jira...',
      staffSignInTitle: 'Seensa Hojjettoota Keessaa',
      staffSignInDesc: 'Maqaa Fayyadamaa Hojjetaa fi Jecha Iccitii isiniif kennameen seenaa.',
      usernameLabel: 'Maqaa Fayyadamaa',
      passwordLabel: 'Jecha Iccitii',
      signInStaffBtn: 'Gara Poortaala Hojjettootaatti Seeni',
      signingInBtn: 'Seenaa jira...',
      staffNote:
        'Herregni hojjettoota keessaa Bulchiinsa Sirnaatiin qofa galmaa’a. Garaajonni taabii Poortaala Garaajii jalatti seenu.',
      garageSignInTitle: 'Seensa Garaajii Galmaa’ee',
      garageSignInDesc:
        'Affeerraa caalbaasii fi ajaja hojii ragga’e ilaaluf eenyummeessaa Bulchiinsa Sirnaatiin kennameen seenaa.',
      garageUsernameLabel: 'Maqaa Fayyadamaa Garaajii',
      signInGarageBtn: 'Gara Poortaala Garaajiitti Seeni',
      garageNotePrefix:
        'Garaajonni hayyamaman Bulchiinsa Sirnaatiin qofa galmaa’u, damee murtaa’aa',
      garageNoteSuffix: 'tokko jalatti hin ramadaman.',
      clientPortalTitle: 'Furtuu Seensa Maamilaa',
      clientPortalDesc:
        'Lakkoofsa Eenyummeessaa Himataa fi Furtuu Seensaa dhuunfaa keessan galchaa.',
      claimRefLabel: 'Lakkoofsa Eenyummeessaa Himataa',
      clientAccessKeyLabel: 'Furtuu Seensa Maamilaa',
      unlockClaimBtn: 'Himata Koo Bani',
      verifyingKeyBtn: 'Furtuu Mirkaneessaa jira...',
      showPassword: 'Jecha iccitii agarsiisi',
      hidePassword: 'Jecha iccitii dhoksi',
    },
    workspace: {
      garagePortal: 'Poortaala Garaajii',
      systemAdministration: 'Bulchiinsa Sirnaa',
      staffPortal: 'Poortaala Hojjettootaa MCMS',
      registeredGarageGroup: 'Garaajii Galmaa’e',
      systemWideScope: 'Sirna-Guutuu (Dameewwan Hunda)',
      independentRepairNetwork: 'Neetworkii Suphaa Bilisaa',
      allBranchesHeadOffice: 'Dameewwan Hunda (Waajjira Muummee)',
      openSidebar: 'Baafata cinaa bani',
      closeSidebar: 'Baafata cinaa cufi',
      publicLandingBtn: 'Fuula Beeksisa Uummataa',
      signOutBtn: 'Ba’i',
      incomingBranchFiles: 'Faayiloota Damee Dhufan',
      allSealedBidsDelivered: 'Caalbaasiin Saamsame Hundi Ga’eera',
      sealedBidAlertTitle:
        'Beeksisa Ga’umsa Caalbaasii Saamsamee (Qindeessaa · Hogganaa · Daayirektara)',
      readyForOpening: 'Banamuuf Qophaa’aa',
      openClaimBtn: 'Himata Bani',
      acknowledgeBtn: 'Mirkaneessi',
      approvalRequestsBadge: 'Mirkaneeffannaa Gaafatame',
      approvalAlertTitle: 'Gaaffiiwwan Mirkaneeffannaa Eegaa Jiran',
      approvalWaitingCount: 'Mirkaneeffannaa Eegaa Jira',
      reviewApprovalBtn: 'Gamaaggami & Mirkanessi',
      dismissBtn: 'Balleessi',
      technicalAssessmentBadge: 'Sakatta’iinsi Mirkanaa’e',
      technicalAssessmentTitle:
        'Beeksisa Garee Teeknikaa — Gaaffiiwwan Sakatta’iinsaa Mirkanaa’an',
      technicalAssessmentReadyCount: 'Sakatta’iinsa Teeknikaaf Qophaa’aa',
      nextTasksBadge: 'Hojii Itti Aanu',
      nextTasksTitle: 'Hojiin Itti Aanu Qophaa’eera — Sadarkaan Duraa Xumurameera',
      nextTasksReadyCount: 'Gahee Keessaniif Qophaa’aa',
      nav: {
        overview: 'Daashboordii Gahee',
        operationGroup: 'Hojiiwwan',
        claims: 'Himatoota & Adeemsa Hojii',
        branchTransfers: 'Dabarsa Faayilaa Damee',
        recoveryCollection: 'Walitti Qabama Deebisuu',
        vehiclesInGarage: 'Konkolaattota Gaaraajii Keessaa',
        notificationLog: 'Galmee Beeksisa Himataa',
        dailyReport: 'Gabaasa Hojii Guyyaa',
        reportGroup: 'Gabaasa',
        reportDaily: 'Gabaasa Guyyaa',
        reportWeekly: 'Torbanii',
        reportMonthly: 'Ji’aa',
        reportQuarterly: 'Kurmaanaa',
        reportYearly: 'Wagaa',
        reportFromTo: 'Irraa – Hanga',
        surveyBidders: 'Tarree Sakatta’iinsaa & Caalbaasii',
        garage: 'Caalbaasii & Ajaja Hojii',
        sysAdminGroup: 'Bulchaa Sirnaa',
        users: 'Galmee Hojjettootaa',
        garagesAdmin: 'Galmee Garaajii',
        branchesAdmin: 'Bulchiinsa Damee',
        roles: 'Hayyama RBAC',
        settings: 'Qindaa’ina Jijjiiramaa',
        audit: 'Galmee Seensaa & Odiitii',
        changePassword: 'Jecha Iccitii Jijjiiri',
      },
      userGroups: {
        'System Administration': 'Bulchiinsa Sirnaa',
        Operational: 'Hojii Raawwachiisaa (Operational)',
        Technical: 'Teeknikaa (Technical)',
        'Non-Technical': 'Teeknikaa Alaa (Non-Technical)',
        'External Garage': 'Garaajii Alaa',
      },
      dashboard: {
        invitedClaims: 'Himatoota Affeeraman / Ramadaman',
        assignedSurveys: 'Hojiiwwan Sakatta’iinsaa Ramadaman',
        branchScopedClaims: 'Himatoota Daangaa Damee',
        pendingAction: 'Tarkaanfii / Raggaasisuu Eeggatu',
        totalManagedAccounts: 'Herregota Bulchaman Waliigalaa',
        activeWorkOrders: 'Ajaja Hojii Hojii Irra Jiran',
        vehicleTypesServiced: 'Gosa Konkolaataa Tajaajilaman',
        accessScope: 'Daangaa Seensaa',
        assignedTasksOnly: 'Hojiiwwan Sakatta’iinsaa Ramadaman Qofa',
        roleResponsibilities: 'Itti Gaafatamummaa Gahee',
        garageResp:
          'Himatoota affeeraman irratti caalbaasii suphaa dhiyeessaa, ajaja hojii ragga’e raawwadhaa, gaaffii miidhaa dabalataa ergaa.',
        adminResp:
          'Herregota hojjettootaa fi garaajii, ramaddii damee, hayyama RBAC, qindaa’ina weebsaayitii fi galmee odiitii bulchaa.',
        surveyorResp:
          'Himatoota konkolaataa isiniif ramadaman qofa ilaalaa fi qoradhaa, gabaasa madaallii miidhaa dhiyeessaa.',
        directorResp:
          'Daangaa damee keessan keessatti mirga Qindeessaa fi Andarraayitarii raawwadhaa akkasumas galmee beeksisa himataa odiitii godhaa.',
        auditorResp:
          'Daangaa damee keessan keessatti galmee beeksisa himataa fi sanadoota himataa dubbisa-qofaan to’adhaa.',
        defaultStaffResp:
          'Gahee keessanii fi daangaa damee keessan irratti hundaa’uun himatoota keessummeessaa.',
      },
      passwordModal: {
        title: 'Jecha Iccitii Jijjiiri',
        signedInAs: 'Kan seene',
        currentPassword: 'Jecha Iccitii Ammaa *',
        newPassword: 'Jecha Iccitii Haaraa (yoo xiqqaate qubee 8) *',
        confirmPassword: 'Jecha Iccitii Haaraa Mirkaneessi *',
        updateBtn: 'Jecha Iccitii Haaromsi',
        updatingBtn: 'Haaromsaa jira...',
        minLengthError: 'Jechi iccitii haaraan yoo xiqqaate arfiiwwan 8 qabaachuu qaba.',
        mismatchError: 'Jechi iccitii haaraan fi mirkaneessi wal hin siman.',
        successMsg: 'Jechi iccitii keessan haaromfameera.',
        networkError: 'Jecha iccitii haaromsuu irratti dogoggorri neetworkii uumameera.',
      },
    },
  },
};
