import type {
  BibleImportFormat,
  ImageFitMode,
  LiveOutputMode,
  Locale,
  Permission,
  SongImportFormat,
  SongSectionType,
  ThemeBackgroundType,
  ThemeFontFamily,
  ThemeFontWeight,
  ThemeLetterSpacing,
  ThemeVerticalAlign,
  UserRole,
} from '../../../packages/contracts/src/index';

export interface Messages {
  title: string;
  subtitle: string;
  scaffold: string;
  director: string;
  main: string;
  stage: string;
  waiting: string;
  language: string;
  theme: string;
  dark: string;
  light: string;
  loading: string;
  signOut: string;
  signedInAs: string;
  navLive: string;
  navRemote: string;
  navSongs: string;
  navSchedules: string;
  navBible: string;
  navMedia: string;
  navThemes: string;
  navAdmin: string;
  bootstrapTitle: string;
  bootstrapDescription: string;
  bootstrapSubmit: string;
  bootstrapSuccess: string;
  signInTab: string;
  newAdminTab: string;
  signInTitle: string;
  signInDescription: string;
  signInSubmit: string;
  registerAdminTitle: string;
  registerAdminDescription: string;
  registerAdminSubmit: string;
  workspaceNameLabel: string;
  workspaceNamePlaceholder: string;
  nameLabel: string;
  usernameLabel: string;
  usernamePlaceholder: string;
  usernameHint: string;
  emailLabel: string;
  emailOptionalLabel: string;
  identifierLabel: string;
  identifierPlaceholder: string;
  identityRequiredError: string;
  usernameExistsError: string;
  passwordLabel: string;
  confirmPasswordLabel: string;
  roleLabel: string;
  defaultLanguageLabel: string;
  passwordHint: string;
  passwordMismatch: string;
  invalidCredentials: string;
  genericError: string;
  emailExistsError: string;
  lastAdminError: string;
  cannotDeleteSelfError: string;
  invalidCoSignerError: string;
  invalidCoSignerCredentialsError: string;
  outputsHeading: string;
  outputsHint: string;
  sessionHeading: string;
  permissionsHeading: string;
  activeWorkspaceLabel: string;
  ownWorkspaceBadge: string;
  sharedWorkspaceBadge: string;
  privateIsolationBadge: string;
  workspaceConfigHeading: string;
  workspaceConfigDescription: string;
  defaultThemeLabel: string;
  allowRemoteControlLabel: string;
  stageViewEnabledLabel: string;
  sessionNoteLabel: string;
  sessionNotePlaceholder: string;
  saveConfigSubmit: string;
  configSaved: string;
  sharingHeading: string;
  sharingDescription: string;
  sharingNone: string;
  sharingGroupNameLabel: string;
  sharingGroupNamePlaceholder: string;
  yourAdminPasswordLabel: string;
  coSignerHeading: string;
  coSignerEmailLabel: string;
  coSignerPasswordLabel: string;
  addCoSignerButton: string;
  removeCoSignerButton: string;
  coSignSubmit: string;
  coSignSuccess: string;
  leaveShareGroup: string;
  confirmLeaveShareGroup: string;
  shareGroupLeft: string;
  verifiedByLabel: string;
  usersHeading: string;
  usersDescription: string;
  createUserHeading: string;
  createUserSubmit: string;
  userCreated: string;
  roleUpdated: string;
  userDeleted: string;
  deleteUser: string;
  confirmDelete: string;
  cancel: string;
  youBadge: string;
  noUsers: string;
  songsHeading: string;
  songsSearchPlaceholder: string;
  songsAllTags: string;
  songsShowArchived: string;
  songsNewButton: string;
  songsImportButton: string;
  songsExportJsonButton: string;
  songsEmptyTitle: string;
  songsEmptyDescription: string;
  songsNoMatches: string;
  songsSelectPrompt: string;
  songsCountLabel: string;
  songsSectionsCount: string;
  songsArchivedLabel: string;
  songTitleLabel: string;
  songAuthorLabel: string;
  songLanguageLabel: string;
  songKeyLabel: string;
  songCcliLabel: string;
  songCopyrightLabel: string;
  songTagsLabel: string;
  songTagsPlaceholder: string;
  songNotesLabel: string;
  songSectionsHeading: string;
  songAddSection: string;
  songSectionTypeLabel: string;
  songSectionLabelInput: string;
  songSectionLyricsLabel: string;
  songSectionLyricsPlaceholder: string;
  songAddToOrder: string;
  songMoveUp: string;
  songMoveDown: string;
  songRemoveSection: string;
  songOrderHeading: string;
  songOrderDescription: string;
  songOrderReset: string;
  songSaveButton: string;
  songSavingButton: string;
  songSavedFeedback: string;
  songUnsavedNotice: string;
  songConflictError: string;
  songValidationError: string;
  songDuplicateButton: string;
  songDuplicatedFeedback: string;
  songArchiveButton: string;
  songRestoreButton: string;
  songArchivedFeedback: string;
  songRestoredFeedback: string;
  songReadOnlyNotice: string;
  songImportHeading: string;
  songImportDescription: string;
  songImportFormatLabel: string;
  songImportFileLabel: string;
  songImportContentLabel: string;
  songImportContentPlaceholder: string;
  songImportSubmit: string;
  songImportSuccess: string;
  songImportError: string;
  songImportFormats: Record<SongImportFormat, string>;
  sectionTypes: Record<SongSectionType, string>;
  roles: Record<UserRole, string>;
  roleDescriptions: Record<UserRole, string>;
  permissions: Record<Permission, string>;
  // RF-02 & RF-03: Slide Editor & Schedules
  schedulesHeading: string;
  schedulesSearchPlaceholder: string;
  schedulesShowArchived: string;
  schedulesNewButton: string;
  schedulesEmptyTitle: string;
  schedulesEmptyDescription: string;
  schedulesSelectPrompt: string;
  schedulesCountLabel: string;
  scheduleItemsCountLabel: string;
  scheduleTitleLabel: string;
  scheduleTitlePlaceholder: string;
  scheduleDateLabel: string;
  scheduleNotesLabel: string;
  scheduleSaveButton: string;
  scheduleSavingButton: string;
  scheduleSavedFeedback: string;
  scheduleConflictError: string;
  scheduleValidationError: string;
  scheduleDuplicatedFeedback: string;
  scheduleArchivedFeedback: string;
  scheduleRestoredFeedback: string;
  scheduleReadOnlyNotice: string;
  scheduleItemsHeading: string;
  scheduleAddSongButton: string;
  scheduleAddCustomButton: string;
  scheduleAddBibleButton: string;
  scheduleSongPickerPlaceholder: string;
  scheduleNoSongsAvailable: string;
  scheduleEmptyItems: string;
  scheduleRemoveItem: string;
  scheduleItemKinds: {
    song: string;
    custom_text: string;
    bible: string;
    image: string;
    video: string;
    presentation: string;
    countdown: string;
  };
  schedulePresentationPagesLabel: string;
  scheduleLocalCopyHint: string;
  scheduleSyncFromLibrary: string;
  slidePreviewHeading: string;
  slideCountLabel: string;
  slideNoSlides: string;
  slidePrev: string;
  slideNext: string;
  slideLayoutHeading: string;
  slideMaxLinesLabel: string;
  slideAlignLabel: string;
  slideFontSizeLabel: string;
  slideSplitBlankLineLabel: string;
  slideShowSectionLabel: string;
  slideUppercaseLabel: string;
  slideInsertBreakButton: string;
  slideBreakHint: string;
  slideAlignOptions: {
    left: string;
    center: string;
    right: string;
  };
  slideFontOptions: {
    sm: string;
    md: string;
    lg: string;
    xl: string;
  };
  customSlideTitleLabel: string;
  customSlideSubtitleLabel: string;
  customSlideBodyLabel: string;
  customSlideBodyPlaceholder: string;
  // RF-04, RF-05 & RF-10: Live Control & Multi-Display Sync
  liveHeading: string;
  liveScheduleSelectLabel: string;
  liveNoSchedules: string;
  liveQuickSongsHeading: string;
  liveQuickSongsPlaceholder: string;
  livePreviewTitle: string;
  liveOnAirTitle: string;
  liveGoLiveButton: string;
  liveClearLiveButton: string;
  liveNextSlideLabel: string;
  liveEndOfItemLabel: string;
  liveIdleMessage: string;
  livePreviewEmptyMessage: string;
  liveModeHeading: string;
  liveModes: Record<LiveOutputMode, string>;
  liveStageMessageLabel: string;
  liveStageMessagePlaceholder: string;
  liveStageMessageSend: string;
  liveStageMessageClear: string;
  liveReadOnlyNotice: string;
  liveDisplaysHeading: string;
  liveDisplaysDescription: string;
  liveNoDisplays: string;
  liveOpenMainDisplay: string;
  liveOpenStageDisplay: string;
  liveCopyUrl: string;
  liveUrlCopied: string;
  liveDisplayProfileLabel: string;
  liveShortcutsHeading: string;
  liveShortcutsHint: string;
  liveShortcutsReset: string;
  liveShortcutsToggle: string;
  liveShortcutLabels: {
    goLive: string;
    next: string;
    prev: string;
    black: string;
    clear: string;
    logo: string;
  };
  displayFullscreenEnter: string;
  displayFullscreenExit: string;
  displayReconnecting: string;
  displayStageNextHeading: string;
  displayStageOutputLabel: string;
  // RF-06: Themes
  liveThemeLabel: string;
  liveThemeBuiltinDefault: string;
  liveBackgroundVideoLabel: string;
  liveBackgroundVideoNone: string;
  scheduleAddImageButton: string;
  scheduleItemThemeLabel: string;
  scheduleItemThemeDefault: string;
  scheduleItemBgVideoLabel: string;
  scheduleItemBgVideoNone: string;
  scheduleNoMediaAvailable: string;
  themesHeading: string;
  themesNewButton: string;
  themesEmptyTitle: string;
  themesEmptyDescription: string;
  themePresetsHeading: string;
  themePresetsDescription: string;
  themePresetApplyButton: string;
  themePresetSaveButton: string;
  themeNameLabel: string;
  themeNamePlaceholder: string;
  themeDefaultLabel: string;
  themeSetDefaultButton: string;
  themeSaveButton: string;
  themeSavedFeedback: string;
  themeDeletedFeedback: string;
  themeDeleteButton: string;
  themeMainOutputHeading: string;
  themeStageOutputHeading: string;
  themeBackgroundTypeLabel: string;
  themeBackgroundTypes: Record<ThemeBackgroundType, string>;
  themeBgColorLabel: string;
  themeBgGradientEndLabel: string;
  themeBgImageLabel: string;
  themeBgImageNone: string;
  themeBgVideoLabel: string;
  themeBgVideoNone: string;
  themeOverlayOpacityLabel: string;
  themeTextColorLabel: string;
  themeAccentColorLabel: string;
  themeFontFamilyLabel: string;
  themeFontFamilies: Record<ThemeFontFamily, string>;
  themeFontWeightLabel: string;
  themeFontWeights: Record<ThemeFontWeight, string>;
  themeFontItalicLabel: string;
  themeLetterSpacingLabel: string;
  themeLetterSpacings: Record<ThemeLetterSpacing, string>;
  themeVerticalAlignLabel: string;
  themeVerticalAligns: Record<ThemeVerticalAlign, string>;
  themeFadeDurationLabel: string;
  themeFadeDurations: Record<number, string>;
  themeFontScaleLabel: string;
  themeLineHeightLabel: string;
  themePaddingLabel: string;
  themeTextShadowLabel: string;
  themeShowReferenceLabel: string;
  themeReadOnlyNotice: string;
  themeSampleText: string;
  themeSampleReference: string;
  // RF-07: Bible
  bibleHeading: string;
  bibleTranslationLabel: string;
  bibleBuiltInTag: string;
  bibleCustomTag: string;
  bibleRefPlaceholder: string;
  bibleRefGoButton: string;
  bibleBookLabel: string;
  bibleChapterLabel: string;
  bibleFromVerseLabel: string;
  bibleToVerseLabel: string;
  bibleVersesPerSlideLabel: string;
  bibleShowVerseNumbersLabel: string;
  bibleSearchPlaceholder: string;
  bibleSearchButton: string;
  bibleSearchEmpty: string;
  biblePreviewHeading: string;
  bibleSendLiveButton: string;
  bibleSentLiveFeedback: string;
  bibleAddToScheduleLabel: string;
  bibleAddToScheduleButton: string;
  bibleAddedToScheduleFeedback: string;
  bibleNotFoundError: string;
  bibleImportToggle: string;
  bibleImportHeading: string;
  bibleImportFormatLabel: string;
  bibleImportFormats: Record<BibleImportFormat, string>;
  bibleImportCodeLabel: string;
  bibleImportNameLabel: string;
  bibleImportLanguageLabel: string;
  bibleImportFileLabel: string;
  bibleImportContentLabel: string;
  bibleImportSubmit: string;
  bibleImportSuccess: string;
  bibleImportError: string;
  bibleDeleteTranslation: string;
  // RF-08: Media / Images
  mediaHeading: string;
  mediaSearchPlaceholder: string;
  mediaUploadHeading: string;
  mediaTitleLabel: string;
  mediaTitlePlaceholder: string;
  mediaFileLabel: string;
  mediaFitLabel: string;
  mediaFitModes: Record<ImageFitMode, string>;
  mediaTagsLabel: string;
  mediaUploadButton: string;
  mediaUploadingButton: string;
  mediaUploadedFeedback: string;
  mediaUploadError: string;
  mediaEmptyTitle: string;
  mediaEmptyDescription: string;
  mediaSendLiveButton: string;
  mediaSentLiveFeedback: string;
  mediaAddToScheduleButton: string;
  mediaAddedToScheduleFeedback: string;
  mediaDeleteButton: string;
  mediaReadOnlyNotice: string;
  // RF-09: Remote Control (Mobile & Tablet)
  remoteHeading: string;
  remoteTouchLock: string;
  remoteTouchUnlock: string;
  remoteLockedNotice: string;
  remotePrevItem: string;
  remoteNextItem: string;
  remoteScheduleHeading: string;
  remoteSlidesHeading: string;
  remoteDisabledNotice: string;
  remoteOpenLink: string;
  remoteCopyUrl: string;
  remoteCopiedUrl: string;
  remoteBackToStudio: string;
  remoteSwipeHint: string;
  remoteDisplaysConnected: string;
  // RNF-08: Workspace Backup & Restore
  backupHeading: string;
  backupDescription: string;
  backupExportButton: string;
  backupExportingButton: string;
  backupExportedFeedback: string;
  backupImportLabel: string;
  backupRestoreButton: string;
  backupRestoringButton: string;
  backupRestoredFeedback: string;
  backupInvalidError: string;
  backupSecurityNote: string;
  // RF-11: Advanced Media (Video Playback, PDF Presentations, Countdown, Announcements, OBS Overlay)
  obs: string;
  liveOpenObsDisplay: string;
  liveVideoControlsHeading: string;
  liveVideoPlay: string;
  liveVideoPause: string;
  liveVideoRestart: string;
  liveVideoMute: string;
  liveVideoUnmute: string;
  liveVideoLoopOn: string;
  liveVideoLoopOff: string;
  liveCountdownHeading: string;
  liveCountdownLabelPlaceholder: string;
  liveCountdownDurationLabel: string;
  liveCountdownShowOnMain: string;
  liveCountdownShowOnStage: string;
  liveCountdownStart: string;
  liveCountdownPause: string;
  liveCountdownResume: string;
  liveCountdownReset: string;
  liveCountdownStop: string;
  liveAnnouncementHeading: string;
  liveAnnouncementPlaceholder: string;
  liveAnnouncementStyleLabel: string;
  liveAnnouncementStyles: {
    banner: string;
    ticker: string;
  };
  liveAnnouncementPositionLabel: string;
  liveAnnouncementPositions: {
    bottom: string;
    top: string;
  };
  liveAnnouncementPublish: string;
  liveAnnouncementClear: string;
  mediaPdfBadge: string;
  mediaPagesCountLabel: string;
  liveAutomationHeading: string;
  liveAutomationDescription: string;
  liveAutomationModeLabel: string;
  liveAutomationModes: {
    off: string;
    assist: string;
    auto: string;
  };
  liveAutomationDisableNowButton: string;
  liveAutomationProviderLabel: string;
  liveAutomationProviders: {
    browser_speech: string;
    local_whisper: string;
    gemini_live: string;
    manual_feed: string;
  };
  liveAutomationLanguageLabel: string;
  liveAutomationThresholdLabel: string;
  liveAutomationAllowJumpsLabel: string;
  liveAutomationMicStart: string;
  liveAutomationMicStop: string;
  liveAutomationMicUnsupported: string;
  liveAutomationTranscriptPlaceholder: string;
  liveAutomationSendTranscriptButton: string;
  liveAutomationLastTranscriptLabel: string;
  liveAutomationMatchedSlideLabel: string;
  liveAutomationPredictedNextLabel: string;
  liveAutomationApplyMatchButton: string;
  liveAutomationAutoAdvancedBadge: string;
  // Passo 10: Mobile Lyrics, Multilingual Subtitles & Audio Recording
  lyrics: string;
  liveOpenLyricsDisplay: string;
  liveCopyLyricsUrl: string;
  liveSubtitlesToggleLabel: string;
  liveSubtitlesActive: string;
  liveSubtitlesHidden: string;
  songSectionTranslationLabel: string;
  songSectionTranslationPlaceholder: string;
  songSectionAutoTranslateEn: string;
  songSectionAutoTranslateIt: string;
  bibleSecondaryTranslationLabel: string;
  bibleSecondaryTranslationNone: string;
  customSlideSecondaryBodyLabel: string;
  customSlideSecondaryBodyPlaceholder: string;
  mobileLyricsHeading: string;
  mobileLyricsFollowLive: string;
  liveAudioRecHeading: string;
  liveAudioRecDescription: string;
  liveAudioRecStart: string;
  liveAudioRecPause: string;
  liveAudioRecResume: string;
  liveAudioRecStop: string;
  liveAudioRecDownload: string;
  liveAudioRecClear: string;
  qrOpenModal: string;
  qrOpenButtonShort: string;
  qrModalTitle: string;
  qrModalDescription: string;
  qrTargetLabel: string;
  qrTargetRemote: string;
  qrTargetMain: string;
  qrTargetStage: string;
  qrTargetLyrics: string;
  qrTargetObs: string;
  qrBaseUrlLabel: string;
  qrBaseUrlPlaceholder: string;
  qrBaseUrlApply: string;
  qrDetectedLanLabel: string;
  qrLoopbackWarning: string;
  qrInvalidBaseUrl: string;
  qrCopyUrl: string;
  qrUrlCopied: string;
  qrDownloadSvg: string;
  qrOpenLink: string;
  qrClose: string;
  qrRemoteAuthHint: string;
  liveOrderOfServiceHeading: string;
  liveLibraryTabSongs: string;
  liveLibraryTabBible: string;
  liveLibraryTabImages: string;
  liveQuickBiblePlaceholder: string;
  liveQuickBibleLookup: string;
  liveQuickImagesPlaceholder: string;
  liveQuickImagesEmpty: string;
  liveQuickAddToSchedule: string;
  liveQuickAddedFeedback: string;
  liveCountdownAddToSchedule: string;
  bibleImportLoadedFile: string;
  bibleImportClearFile: string;
  liveCreateScheduleButton: string;
  liveNoScheduleSelectedOption: string;
  liveRemoveScheduleButton: string;
  liveRemoveScheduleItemButton: string;
  liveClearPreviewButton: string;
  favoriteToggleLabel: string;
  favoriteOnlyFilter: string;
  bibleFavoriteToggleLabel: string;
  songImportBatchSelected: string;
  songImportBatchClear: string;
  bibleRenameButton: string;
  bibleRenameSave: string;
  bibleRenameCancel: string;
  bibleRenamedFeedback: string;
  bibleImportMultipleLoaded: string;
  bibleSwitchProjectionLabel: string;
  liveUploadMediaButton: string;
  liveUploadingMedia: string;
  mediaSetAsLogoButton: string;
  mediaSetAsLogoFeedback: string;
  mediaActiveLogoBadge: string;
  mediaClearLogoButton: string;
  mediaLogoClearedFeedback: string;
  dropFilesHint: string;
  liveClearLogoButton: string;
  liveMoveUpItem: string;
  liveMoveDownItem: string;
  liveLibraryTabCountdown: string;
  liveCountdownLaunchLive: string;
  liveCountdownDragHint: string;
  liveQuickBibleDragHint: string;
  bibleExtraTranslationsLabel: string;
  songStyleHeading: string;
  songStyleDescription: string;
  themeQuickUploadVideoLabel: string;
  themeQuickUploadImageLabel: string;
  liveCountdownPositionLabel: string;
  liveCountdownSizeLabel: string;
  liveCountdownFormatLabel: string;
  liveCountdownStyleLabel: string;
  liveCountdownPositions: Record<'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'center', string>;
  liveCountdownSizes: Record<'sm' | 'md' | 'lg' | 'xl', string>;
  liveCountdownFormats: Record<'mm_ss' | 'hh_mm_ss' | 'minutes_only', string>;
  liveCountdownStyles: Record<'card' | 'minimal' | 'pill' | 'banner', string>;
}

export const messages: Record<Locale, Messages> = {
  it: {
    title: 'Cuelia',
    subtitle: 'Regia multimediale',
    scaffold: 'Autenticazione, spazi isolati e libreria canti attivi.',
    director: 'Regia',
    main: 'Display principale',
    stage: 'Monitor palco',
    waiting: 'In attesa di contenuti',
    language: 'Lingua',
    theme: 'Tema',
    dark: 'Scuro',
    light: 'Chiaro',
    loading: 'Verifica sessione in corso…',
    signOut: 'Esci',
    signedInAs: 'Connesso come',
    navLive: 'Regia live',
    navRemote: 'Telecomando',
    navSongs: 'Libreria canti',
    navSchedules: 'Scalette e slide',
    navBible: 'Bibbia',
    navMedia: 'Media',
    navThemes: 'Temi',
    navAdmin: 'Spazio e sicurezza',
    bootstrapTitle: 'Configurazione iniziale amministratore',
    bootstrapDescription:
      'Crea il primo account amministratore e il suo spazio di lavoro privato. Puoi usare un username, un’email o entrambi.',
    bootstrapSubmit: 'Crea amministratore e accedi',
    bootstrapSuccess: 'Account amministratore creato.',
    signInTab: 'Accedi',
    newAdminTab: 'Nuovo amministratore',
    signInTitle: 'Accedi alla regia',
    signInDescription: 'Inserisci il tuo username o la tua email e la password.',
    signInSubmit: 'Accedi',
    registerAdminTitle: 'Crea nuovo amministratore indipendente',
    registerAdminDescription:
      'Crea un nuovo account amministratore con spazio privato e isolato. Utenti, configurazioni e sessioni degli altri amministratori non saranno visibili senza accesso congiunto.',
    registerAdminSubmit: 'Crea nuovo amministratore',
    workspaceNameLabel: 'Nome spazio di lavoro (opzionale)',
    workspaceNamePlaceholder: 'Es. Regia Sala Principale',
    nameLabel: 'Nome',
    usernameLabel: 'Username',
    usernamePlaceholder: 'es. regia.siloe',
    usernameHint: '3–32 caratteri (lettere, numeri, . _ -). Almeno uno tra username o email.',
    emailLabel: 'Email',
    emailOptionalLabel: 'Email (opzionale se usi username)',
    identifierLabel: 'Email o username',
    identifierPlaceholder: 'es. regia.siloe oppure nome@chiesa.it',
    identityRequiredError: 'Inserisci almeno uno tra username o email.',
    usernameExistsError: 'Questo username è già utilizzato da un altro account.',
    passwordLabel: 'Password',
    confirmPasswordLabel: 'Conferma password',
    roleLabel: 'Ruolo',
    defaultLanguageLabel: 'Lingua interfaccia',
    passwordHint: 'Minimo 8 caratteri.',
    passwordMismatch: 'Le password non coincidono.',
    invalidCredentials: 'Credenziali non valide.',
    genericError: 'Operazione non riuscita. Riprova.',
    emailExistsError: 'Esiste già un utente registrato con questa email.',
    lastAdminError: 'Deve rimanere almeno un amministratore attivo in questo spazio.',
    cannotDeleteSelfError: 'Non puoi eliminare il tuo stesso account.',
    invalidCoSignerError:
      'Ogni co-firmatario deve essere un amministratore diverso appartenente a un altro spazio.',
    invalidCoSignerCredentialsError:
      'Credenziali non valide: verifica che email/username e password appartengano a un amministratore attivo.',
    outputsHeading: 'Uscite di proiezione',
    outputsHint: 'Le pagine display sono in sola lettura e apribili in finestre dedicate.',
    sessionHeading: 'Sessione attiva',
    permissionsHeading: 'Permessi assegnati',
    activeWorkspaceLabel: 'Spazio attivo',
    ownWorkspaceBadge: 'Spazio personale',
    sharedWorkspaceBadge: 'Condiviso',
    privateIsolationBadge: 'Isolato (privato)',
    workspaceConfigHeading: 'Configurazione spazio e sessione',
    workspaceConfigDescription:
      'Le impostazioni restano private in questo spazio e vengono condivise solo con gli amministratori collegati tramite doppio accesso.',
    defaultThemeLabel: 'Tema predefinito regia',
    allowRemoteControlLabel: 'Consenti controllo remoto da dispositivi autorizzati',
    stageViewEnabledLabel: 'Abilita Monitor palco (Stage View)',
    sessionNoteLabel: 'Nota configurazione / sessione attiva',
    sessionNotePlaceholder: 'Es. Culto domenicale — microfoni e proiettore principale',
    saveConfigSubmit: 'Salva configurazione',
    configSaved: 'Configurazione salvata.',
    sharingHeading: 'Condivisione tra amministratori (Doppio accesso)',
    sharingDescription:
      'Per condividere configurazioni, sessioni e utenti con altri amministratori è necessaria la verifica simultanea delle credenziali di tutti gli amministratori coinvolti.',
    sharingNone: 'Nessuna condivisione attiva: il tuo spazio è completamente isolato.',
    sharingGroupNameLabel: 'Nome gruppo di condivisione',
    sharingGroupNamePlaceholder: 'Es. Team Regia Condiviso',
    yourAdminPasswordLabel: 'La tua password amministratore (conferma)',
    coSignerHeading: 'Amministratore partner',
    coSignerEmailLabel: 'Email o username amministratore',
    coSignerPasswordLabel: 'Password amministratore',
    addCoSignerButton: '+ Aggiungi altro amministratore',
    removeCoSignerButton: 'Rimuovi',
    coSignSubmit: 'Verifica credenziali e attiva condivisione',
    coSignSuccess: 'Doppio accesso verificato: condivisione attivata.',
    leaveShareGroup: 'Revoca condivisione',
    confirmLeaveShareGroup: 'Conferma revoca',
    shareGroupLeft: 'Condivisione revocata: spazio nuovamente isolato.',
    verifiedByLabel: 'Verificato da',
    usersHeading: 'Utenti e ruoli',
    usersDescription: 'Gestisci gli operatori, i telecomandi remoti e i permessi dello spazio selezionato.',
    createUserHeading: 'Nuovo utente nello spazio',
    createUserSubmit: 'Crea utente',
    userCreated: 'Utente creato correttamente.',
    roleUpdated: 'Ruolo aggiornato.',
    userDeleted: 'Utente rimosso.',
    deleteUser: 'Elimina',
    confirmDelete: 'Conferma eliminazione',
    cancel: 'Annulla',
    youBadge: 'Tu',
    noUsers: 'Nessun utente registrato in questo spazio.',
    songsHeading: 'Libreria canti',
    songsSearchPlaceholder: 'Cerca per titolo, testo, autore o tag…',
    songsAllTags: 'Tutti i tag',
    songsShowArchived: 'Mostra archiviati',
    songsNewButton: 'Nuovo canto',
    songsImportButton: 'Importa',
    songsExportJsonButton: 'Esporta JSON',
    songsEmptyTitle: 'Nessun canto in questo spazio',
    songsEmptyDescription:
      'Crea il primo canto con sezioni strutturate oppure importa un file OpenLyrics XML, ChordPro o JSON.',
    songsNoMatches: 'Nessun canto corrisponde ai filtri di ricerca.',
    songsSelectPrompt: 'Seleziona un canto dalla libreria o creane uno nuovo.',
    songsCountLabel: 'canti',
    songsSectionsCount: 'sezioni',
    songsArchivedLabel: 'Archiviato',
    songTitleLabel: 'Titolo',
    songAuthorLabel: 'Autore',
    songLanguageLabel: 'Lingua contenuto',
    songKeyLabel: 'Tonalità',
    songCcliLabel: 'Numero CCLI',
    songCopyrightLabel: 'Copyright',
    songTagsLabel: 'Tag (separati da virgola)',
    songTagsPlaceholder: 'lode, adorazione, pasqua',
    songNotesLabel: 'Note per la regia',
    songSectionsHeading: 'Sezioni del canto',
    songAddSection: 'Aggiungi sezione',
    songSectionTypeLabel: 'Tipo',
    songSectionLabelInput: 'Etichetta',
    songSectionLyricsLabel: 'Testo',
    songSectionLyricsPlaceholder: 'Scrivi il testo della sezione…',
    songAddToOrder: '+ In sequenza',
    songMoveUp: 'Su',
    songMoveDown: 'Giù',
    songRemoveSection: 'Rimuovi',
    songOrderHeading: 'Ordine predefinito delle sezioni',
    songOrderDescription:
      'Definisci la sequenza di esecuzione senza duplicare i testi (es. Strofa 1 → Ritornello → Strofa 2 → Ritornello).',
    songOrderReset: 'Ripristina ordine sezioni',
    songSaveButton: 'Salva canto',
    songSavingButton: 'Salvataggio…',
    songSavedFeedback: 'Canto salvato correttamente.',
    songUnsavedNotice: 'Modifiche non salvate',
    songConflictError:
      'Il canto è stato modificato da un’altra sessione. Ricarica il canto prima di salvare.',
    songValidationError: 'Inserisci almeno un titolo e una sezione con testo.',
    songDuplicateButton: 'Duplica',
    songDuplicatedFeedback: 'Canto duplicato nella libreria.',
    songArchiveButton: 'Archivia',
    songRestoreButton: 'Ripristina',
    songArchivedFeedback: 'Canto archiviato.',
    songRestoredFeedback: 'Canto ripristinato nella libreria attiva.',
    songReadOnlyNotice: 'Accesso in sola lettura: puoi consultare e cercare i canti di questo spazio.',
    songImportHeading: 'Importa canti',
    songImportDescription:
      'Carica un file o incolla il testo in formato OpenLyrics / Quelea XML (.xml), ChordPro / testo con etichette (.cho, .txt) o Cuelia JSON (.json).',
    songImportFormatLabel: 'Formato',
    songImportFileLabel: 'Carica da file locale',
    songImportContentLabel: 'Contenuto da importare',
    songImportContentPlaceholder:
      '{title: Grazia Sublime}\n{artist: Autore}\n[Strofa 1]\nPrima riga del canto\n\n[Ritornello]\nTesto del ritornello',
    songImportSubmit: 'Importa nella libreria',
    songImportSuccess: 'Importazione completata',
    songImportError: 'Impossibile importare il contenuto. Verifica il formato e riprova.',
    songImportFormats: {
      auto: 'Rileva automaticamente',
      openlyrics_xml: 'OpenLyrics / Quelea XML',
      chordpro: 'ChordPro / Testo strutturato',
      json: 'Cuelia JSON',
    },
    sectionTypes: {
      verse: 'Strofa',
      chorus: 'Ritornello',
      pre_chorus: 'Pre-Chorus',
      bridge: 'Bridge',
      intro: 'Intro',
      outro: 'Outro',
      tag: 'Tag',
    },
    roles: {
      admin: 'Amministratore',
      operator: 'Operatore di regia',
      remote: 'Operatore remoto',
      viewer: 'Visualizzatore',
    },
    roleDescriptions: {
      admin: 'Configura applicazione, utenti, condivisioni, uscite, libreria e regia live.',
      operator: 'Gestisce canti, scalette e proiezione live.',
      remote: 'Controlla la proiezione live e naviga slide e scaletta da remoto.',
      viewer: 'Visualizza le uscite senza poter modificare la regia.',
    },
    permissions: {
      'users:manage': 'Gestione utenti e ruoli',
      'library:write': 'Modifica libreria canti e contenuti',
      'schedule:write': 'Gestione scalette',
      'live:control': 'Controllo proiezione live',
      'display:view': 'Visualizzazione uscite display',
    },
    schedulesHeading: 'Scalette',
    schedulesSearchPlaceholder: 'Cerca scaletta per titolo o data…',
    schedulesShowArchived: 'Mostra archiviate',
    schedulesNewButton: 'Nuova scaletta',
    schedulesEmptyTitle: 'Nessuna scaletta in questo spazio',
    schedulesEmptyDescription:
      'Crea una scaletta per preparare l’ordine di canti, passi e slide personalizzate del culto o evento.',
    schedulesSelectPrompt: 'Seleziona una scaletta oppure creane una nuova.',
    schedulesCountLabel: 'scalette',
    scheduleItemsCountLabel: 'elementi',
    scheduleTitleLabel: 'Titolo scaletta',
    scheduleTitlePlaceholder: 'Es. Culto domenicale',
    scheduleDateLabel: 'Data evento',
    scheduleNotesLabel: 'Note di regia',
    scheduleSaveButton: 'Salva scaletta',
    scheduleSavingButton: 'Salvataggio…',
    scheduleSavedFeedback: 'Scaletta salvata correttamente.',
    scheduleConflictError:
      'La scaletta è stata modificata da un’altra sessione. Ricarica prima di salvare.',
    scheduleValidationError: 'Inserisci almeno un titolo per la scaletta.',
    scheduleDuplicatedFeedback: 'Scaletta duplicata.',
    scheduleArchivedFeedback: 'Scaletta archiviata.',
    scheduleRestoredFeedback: 'Scaletta ripristinata.',
    scheduleReadOnlyNotice: 'Accesso in sola lettura: puoi consultare le scalette e le slide.',
    scheduleItemsHeading: 'Elementi della scaletta',
    scheduleAddSongButton: '+ Aggiungi canto',
    scheduleAddCustomButton: '+ Slide testo / avviso',
    scheduleAddBibleButton: '+ Passo biblico (testo)',
    scheduleSongPickerPlaceholder: 'Filtra canti dalla libreria…',
    scheduleNoSongsAvailable: 'Nessun canto attivo nella libreria di questo spazio.',
    scheduleEmptyItems:
      'La scaletta è vuota. Aggiungi canti dalla libreria o crea una slide personalizzata.',
    scheduleRemoveItem: 'Rimuovi',
    scheduleItemKinds: {
      song: 'Canto',
      custom_text: 'Slide testo',
      bible: 'Bibbia',
      image: 'Immagine',
      video: 'Video',
      presentation: 'Presentazione PDF',
      countdown: 'Timer / Countdown',
    },
    schedulePresentationPagesLabel: 'Numero pagine presentazione PDF',
    scheduleLocalCopyHint:
      'Copia locale nella scaletta: modifiche a testo, interruzioni ---, impaginazione o ordine sezioni non alterano il canto originale in libreria.',
    scheduleSyncFromLibrary: 'Ripristina dalla libreria',
    slidePreviewHeading: 'Anteprima slide',
    slideCountLabel: 'slide',
    slideNoSlides: 'Nessuna slide generata per questo elemento.',
    slidePrev: 'Precedente',
    slideNext: 'Successiva',
    slideLayoutHeading: 'Regole di impaginazione slide',
    slideMaxLinesLabel: 'Righe max per slide',
    slideAlignLabel: 'Allineamento',
    slideFontSizeLabel: 'Dimensione testo',
    slideSplitBlankLineLabel: 'Spezza slide su riga vuota',
    slideShowSectionLabel: 'Mostra etichetta sezione',
    slideUppercaseLabel: 'Tutto maiuscolo',
    slideInsertBreakButton: '+ Interruzione slide (---)',
    slideBreakHint: 'Inserisci --- su una riga da sola per forzare un cambio slide manuale.',
    slideAlignOptions: {
      left: 'Sinistra',
      center: 'Centrato',
      right: 'Destra',
    },
    slideFontOptions: {
      sm: 'Piccolo',
      md: 'Medio',
      lg: 'Grande',
      xl: 'Molto grande',
    },
    customSlideTitleLabel: 'Titolo elemento',
    customSlideSubtitleLabel: 'Riferimento / sottotitolo',
    customSlideBodyLabel: 'Contenuto slide',
    customSlideBodyPlaceholder: 'Scrivi il testo della slide. Usa --- su una riga vuota per creare una nuova slide.',
    liveHeading: 'Regia live',
    liveScheduleSelectLabel: 'Scaletta in regia',
    liveNoSchedules: 'Nessuna scaletta attiva. Puoi comunque inviare canti dalla libreria.',
    liveQuickSongsHeading: 'Invio rapido dalla libreria',
    liveQuickSongsPlaceholder: 'Cerca canto da aprire in Preview…',
    livePreviewTitle: 'Preview',
    liveOnAirTitle: 'Live',
    liveGoLiveButton: 'Invia Live',
    liveClearLiveButton: 'Interrompi Live',
    liveNextSlideLabel: 'Prossima slide',
    liveEndOfItemLabel: 'Fine elemento',
    liveIdleMessage: 'Nessun contenuto in onda. Seleziona un elemento in Preview e premi Invia Live.',
    livePreviewEmptyMessage: 'Seleziona un elemento della scaletta o un canto per prepararlo in Preview.',
    liveModeHeading: 'Modalità uscita',
    liveModes: {
      normal: 'In onda',
      black: 'Nero',
      clear: 'Pulisci testo',
      logo: 'Logo',
    },
    liveStageMessageLabel: 'Messaggio per il monitor palco',
    liveStageMessagePlaceholder: 'Es. Ripeti il ritornello…',
    liveStageMessageSend: 'Invia al palco',
    liveStageMessageClear: 'Rimuovi avviso',
    liveReadOnlyNotice:
      'Accesso in sola lettura: puoi seguire lo stato live senza inviare comandi di proiezione.',
    liveDisplaysHeading: 'Uscite e display connessi',
    liveDisplaysDescription:
      'Apri gli URL su altri monitor, tablet o OBS Browser Source. Ogni display si sincronizza automaticamente e conserva l’ultima slide in caso di breve disconnessione.',
    liveNoDisplays: 'Nessun display collegato al momento per questo spazio.',
    liveOpenMainDisplay: 'Apri Display principale',
    liveOpenStageDisplay: 'Apri Monitor palco',
    liveCopyUrl: 'Copia URL',
    liveUrlCopied: 'URL copiato',
    liveDisplayProfileLabel: 'Profilo uscita',
    liveShortcutsHeading: 'Scorciatoie da tastiera',
    liveShortcutsHint: 'Attive quando non stai scrivendo in un campo di testo.',
    liveShortcutsReset: 'Ripristina predefinite',
    liveShortcutsToggle: 'Scorciatoie',
    liveShortcutLabels: {
      goLive: 'Invia Preview Live',
      next: 'Slide successiva',
      prev: 'Slide precedente',
      black: 'Attiva/disattiva Nero',
      clear: 'Attiva/disattiva Pulisci testo',
      logo: 'Attiva/disattiva Logo',
    },
    displayFullscreenEnter: 'Schermo intero',
    displayFullscreenExit: 'Esci da schermo intero',
    displayReconnecting: 'Riconnessione in corso… (ultima slide mantenuta)',
    displayStageNextHeading: 'Prossima slide',
    displayStageOutputLabel: 'Uscita principale',
    liveThemeLabel: 'Tema attivo',
    liveThemeBuiltinDefault: 'Predefinito Cuelia',
    liveBackgroundVideoLabel: 'Video di sfondo',
    liveBackgroundVideoNone: 'Sfondo del tema (nessun video extra)',
    scheduleAddImageButton: '+ Aggiungi immagine',
    scheduleItemThemeLabel: 'Tema elemento',
    scheduleItemThemeDefault: 'Usa tema predefinito',
    scheduleItemBgVideoLabel: 'Video di sfondo (canto / slide)',
    scheduleItemBgVideoNone: 'Nessun video (usa sfondo del tema)',
    scheduleNoMediaAvailable: 'Nessuna immagine o video caricato in questo spazio.',
    themesHeading: 'Temi grafici',
    themesNewButton: 'Nuovo tema',
    themesEmptyTitle: 'Nessun tema personalizzato',
    themesEmptyDescription:
      'Crea temi riutilizzabili o installa uno dei modelli pronti con stile separato per Display principale e Monitor palco.',
    themePresetsHeading: 'Modelli pronti (Preset)',
    themePresetsDescription:
      'Scegli un modello grafico per aprirlo nell’editor o salvarlo subito nei temi dello spazio.',
    themePresetApplyButton: 'Personalizza',
    themePresetSaveButton: '+ Crea subito',
    themeNameLabel: 'Nome tema',
    themeNamePlaceholder: 'Es. Culto Domenicale Oro',
    themeDefaultLabel: 'Predefinito',
    themeSetDefaultButton: 'Imposta come predefinito',
    themeSaveButton: 'Salva tema',
    themeSavedFeedback: 'Tema salvato correttamente.',
    themeDeletedFeedback: 'Tema eliminato.',
    themeDeleteButton: 'Elimina tema',
    themeMainOutputHeading: 'Stile Display principale',
    themeStageOutputHeading: 'Stile Monitor palco',
    themeBackgroundTypeLabel: 'Tipo sfondo',
    themeBackgroundTypes: {
      solid: 'Colore pieno',
      gradient: 'Sfumatura',
      image: 'Immagine dalla libreria',
      video: 'Video in loop dalla libreria',
    },
    themeBgColorLabel: 'Colore sfondo',
    themeBgGradientEndLabel: 'Secondo colore sfumatura',
    themeBgImageLabel: 'Immagine di sfondo',
    themeBgImageNone: 'Nessuna immagine selezionata',
    themeBgVideoLabel: 'Video di sfondo in loop',
    themeBgVideoNone: 'Nessun video selezionato',
    themeOverlayOpacityLabel: 'Velo scuro leggibilità',
    themeTextColorLabel: 'Colore testo',
    themeAccentColorLabel: 'Colore accento',
    themeFontFamilyLabel: 'Famiglia font',
    themeFontFamilies: {
      sans: 'Sans moderno (Plus Jakarta / System)',
      humanist: 'Umanista limpido (Verdana / Optima)',
      geometric: 'Geometrico cinema (Montserrat / Futura)',
      serif: 'Serif classico (Georgia / Cambria)',
      editorial: 'Editoriale liturgico (Palatino / Garamond)',
      slab: 'Slab acustico (Rockwell / Courier Slab)',
      display: 'Display impatto (Impact / Haettenschweiler)',
      condensed: 'Condensato sala grande (Arial Narrow / DIN)',
      rounded: 'Arrotondato morbido (Trebuchet / Rounded)',
      mono: 'Monospazio tecnico (JetBrains / Consolas)',
    },
    themeFontWeightLabel: 'Peso carattere',
    themeFontWeights: {
      normal: 'Regolare',
      semibold: 'Semigrassetto',
      bold: 'Grassetto forte',
    },
    themeFontItalicLabel: 'Testo in corsivo',
    themeLetterSpacingLabel: 'Spaziatura lettere',
    themeLetterSpacings: {
      tight: 'Compatta',
      normal: 'Normale',
      wide: 'Ampia (arieggiata)',
    },
    themeVerticalAlignLabel: 'Posizione verticale testo',
    themeVerticalAligns: {
      top: 'In alto',
      center: 'Al centro',
      bottom: 'In basso (Sottotitolo / Streaming)',
    },
    themeFadeDurationLabel: 'Dissolvenza (Nero / Logo / Solo sfondo)',
    themeFadeDurations: {
      0: 'Istantanea (0 ms)',
      300: 'Rapida (300 ms)',
      600: 'Morbida (600 ms)',
      1000: 'Lenta cinematografica (1 s)',
    },
    themeFontScaleLabel: 'Scala testo',
    themeLineHeightLabel: 'Interlinea',
    themePaddingLabel: 'Margini (%)',
    themeTextShadowLabel: 'Ombra testo',
    themeShowReferenceLabel: 'Mostra riferimento / sottotitolo',
    themeReadOnlyNotice: 'Accesso in sola lettura: puoi consultare i temi ma non modificarli.',
    themeSampleText: 'Grande è la Tua fedeltà\nOgni mattina nuova è',
    themeSampleReference: 'Lamentazioni 3:23',
    bibleHeading: 'Bibbia offline',
    bibleTranslationLabel: 'Traduzione',
    bibleBuiltInTag: 'Integrata',
    bibleCustomTag: 'Importata',
    bibleRefPlaceholder: 'Vai al passo (es. Giovanni 3:16-18 o Salmi 23)…',
    bibleRefGoButton: 'Apri passo',
    bibleBookLabel: 'Libro',
    bibleChapterLabel: 'Capitolo',
    bibleFromVerseLabel: 'Dal versetto',
    bibleToVerseLabel: 'Al versetto',
    bibleVersesPerSlideLabel: 'Versetti per slide',
    bibleShowVerseNumbersLabel: 'Mostra numeri versetto',
    bibleSearchPlaceholder: 'Cerca parole nel testo biblico…',
    bibleSearchButton: 'Cerca',
    bibleSearchEmpty: 'Nessun versetto trovato per questa ricerca.',
    biblePreviewHeading: 'Anteprima passo',
    bibleSendLiveButton: 'Invia Live',
    bibleSentLiveFeedback: 'Passo biblico inviato al Live.',
    bibleAddToScheduleLabel: 'Scaletta di destinazione',
    bibleAddToScheduleButton: 'Aggiungi alla scaletta',
    bibleAddedToScheduleFeedback: 'Passo aggiunto alla scaletta.',
    bibleNotFoundError: 'Passo non trovato in questa traduzione.',
    bibleImportToggle: 'Importa traduzione',
    bibleImportHeading: 'Importa traduzione biblica (JSON / Zefania XML / OSIS XML)',
    bibleImportFormatLabel: 'Formato',
    bibleImportFormats: {
      auto: 'Rilevamento automatico',
      json: 'JSON Cuelia',
      zefania_xml: 'Zefania XML',
      osis_xml: 'OSIS XML',
    },
    bibleImportCodeLabel: 'Sigla (es. NR06)',
    bibleImportNameLabel: 'Nome traduzione',
    bibleImportLanguageLabel: 'Lingua',
    bibleImportFileLabel: 'Carica file (.json, .xml)',
    bibleImportContentLabel: 'Contenuto',
    bibleImportSubmit: 'Importa traduzione',
    bibleImportSuccess: 'Traduzione biblica importata.',
    bibleImportError: 'Impossibile importare la traduzione. Controlla il formato del file.',
    bibleDeleteTranslation: 'Elimina traduzione',
    mediaHeading: 'Libreria media',
    mediaSearchPlaceholder: 'Filtra immagini o video per titolo o tag…',
    mediaUploadHeading: 'Carica immagine o video di sfondo (PNG, JPG, WebP, GIF, MP4, WebM · max 24 MB)',
    mediaTitleLabel: 'Titolo',
    mediaTitlePlaceholder: 'Es. Sfondo video adorazione',
    mediaFileLabel: 'File (PNG, JPG, WebP, GIF, MP4, WebM, PDF, PPT/PPTX/PPSX/ODP)',
    mediaFitLabel: 'Adattamento schermo',
    mediaFitModes: {
      contain: 'Contieni (intera senza tagli)',
      cover: 'Copri (riempi proporzionato)',
      fill: 'Riempi (adatta ai bordi)',
    },
    mediaTagsLabel: 'Tag (separati da virgola)',
    mediaUploadButton: 'Carica media',
    mediaUploadingButton: 'Caricamento…',
    mediaUploadedFeedback: 'File multimediale caricato correttamente.',
    mediaUploadError: 'Caricamento non riuscito. Usa PNG, JPG, WebP, GIF, MP4 o WebM fino a 24 MB.',
    mediaEmptyTitle: 'Nessun file multimediale caricato',
    mediaEmptyDescription:
      'Carica immagini o video in loop (MP4/WebM) da usare come sfondo ai canti e ai temi.',
    mediaSendLiveButton: 'Invia Live',
    mediaSentLiveFeedback: 'Immagine inviata al Live.',
    mediaAddToScheduleButton: 'Aggiungi alla scaletta',
    mediaAddedToScheduleFeedback: 'Immagine aggiunta alla scaletta.',
    mediaDeleteButton: 'Elimina',
    mediaReadOnlyNotice: 'Accesso in sola lettura: puoi visualizzare le immagini ma non caricarle.',
    remoteHeading: 'Telecomando regia',
    remoteTouchLock: 'Blocca tocco',
    remoteTouchUnlock: 'Sblocca comandi',
    remoteLockedNotice: 'Comandi bloccati per evitare tocchi accidentali. Tocca «Sblocca comandi» per riprendere.',
    remotePrevItem: 'Elemento prec.',
    remoteNextItem: 'Elemento succ.',
    remoteScheduleHeading: 'Scaletta rapida',
    remoteSlidesHeading: 'Slide dell’elemento in onda',
    remoteDisabledNotice:
      'Il controllo remoto è attualmente disabilitato dall’amministratore per questo spazio.',
    remoteOpenLink: 'Apri Telecomando (/remote)',
    remoteCopyUrl: 'Copia URL Telecomando',
    remoteCopiedUrl: 'URL Telecomando copiato',
    remoteBackToStudio: 'Regia completa',
    remoteSwipeHint: 'Scorri a sinistra o destra sulla slide per cambiare',
    remoteDisplaysConnected: 'display connessi',
    backupHeading: 'Backup e ripristino spazio',
    backupDescription:
      'Esporta in un file JSON tutti i canti, le scalette, i temi e le impostazioni di questo spazio oppure ripristina un backup precedente.',
    backupExportButton: 'Scarica backup JSON',
    backupExportingButton: 'Esportazione…',
    backupExportedFeedback: 'Backup JSON scaricato correttamente.',
    backupImportLabel: 'File di backup (.json)',
    backupRestoreButton: 'Ripristina backup',
    backupRestoringButton: 'Ripristino in corso…',
    backupRestoredFeedback: 'Ripristino completato',
    backupInvalidError: 'File di backup non valido o danneggiato. Controlla che sia un JSON Cuelia.',
    backupSecurityNote:
      'Il backup non include mai password, token o credenziali utente. I file immagine locali vanno salvati dal volume media.',
    obs: 'Overlay OBS (Trasparenza)',
    liveOpenObsDisplay: 'Apri Overlay OBS (/display/obs)',
    liveVideoControlsHeading: 'Controlli playback video',
    liveVideoPlay: '▶ Riproduci',
    liveVideoPause: '⏸ Pausa',
    liveVideoRestart: '⏮ Riavvia (0:00)',
    liveVideoMute: '🔇 Muto',
    liveVideoUnmute: '🔊 Audio attivo',
    liveVideoLoopOn: '🔁 Loop attivo',
    liveVideoLoopOff: '➡ Singola riproduzione',
    liveCountdownHeading: 'Timer e Countdown live',
    liveCountdownLabelPlaceholder: 'Etichetta (es. Inizio culto tra…)',
    liveCountdownDurationLabel: 'Durata (minuti)',
    liveCountdownShowOnMain: 'Mostra su Display / OBS',
    liveCountdownShowOnStage: 'Mostra su Monitor palco',
    liveCountdownStart: 'Avvia countdown',
    liveCountdownPause: 'Pausa',
    liveCountdownResume: 'Riprendi',
    liveCountdownReset: 'Azzera',
    liveCountdownStop: 'Nascondi timer',
    liveAnnouncementHeading: 'Banner annunci in sovrimpressione',
    liveAnnouncementPlaceholder: 'Scrivi un avviso urgente o annuncio per la sala e lo streaming…',
    liveAnnouncementStyleLabel: 'Stile',
    liveAnnouncementStyles: {
      banner: 'Fascia fissa',
      ticker: 'Scorrevole (Ticker)',
    },
    liveAnnouncementPositionLabel: 'Posizione',
    liveAnnouncementPositions: {
      bottom: 'In basso',
      top: 'In alto',
    },
    liveAnnouncementPublish: 'Pubblica annuncio',
    liveAnnouncementClear: 'Rimuovi annuncio',
    mediaPdfBadge: 'PDF',
    mediaPagesCountLabel: 'pagine',
    liveAutomationHeading: 'Automazione intelligente slide (Riconoscimento cantato)',
    liveAutomationDescription:
      'Associa in tempo reale il cantato alle sezioni del canto in onda, prevede la prossima sezione e propone o applica il cambio slide.',
    liveAutomationModeLabel: 'Modalità automazione',
    liveAutomationModes: {
      off: 'Disattivata (solo manuale)',
      assist: 'Assistita (suggerisci slide)',
      auto: 'Automatica (cambio slide)',
    },
    liveAutomationDisableNowButton: '⏹ Disattiva subito',
    liveAutomationProviderLabel: 'Motore riconoscimento vocale (STT)',
    liveAutomationProviders: {
      browser_speech: 'Microfono browser (Web Speech)',
      local_whisper: 'Whisper / Agente locale (REST/WS)',
      gemini_live: 'Gemini Live / Motore remoto',
      manual_feed: 'Flusso testuale / Simulazione',
    },
    liveAutomationLanguageLabel: 'Lingua ascolto',
    liveAutomationThresholdLabel: 'Soglia confidenza',
    liveAutomationAllowJumpsLabel:
      'Gestisci ripetizioni, salti di sezione (es. Ritornello) e improvvisazioni',
    liveAutomationMicStart: '🎙 Avvia ascolto microfono',
    liveAutomationMicStop: '⏹ Ferma microfono',
    liveAutomationMicUnsupported:
      'Web Speech API non disponibile in questo browser: usa un motore STT locale/remoto o il flusso testuale.',
    liveAutomationTranscriptPlaceholder:
      'Invia o simula una frase cantata per verificare il riconoscimento della sezione…',
    liveAutomationSendTranscriptButton: 'Analizza cantato',
    liveAutomationLastTranscriptLabel: 'Ultimo cantato ricevuto',
    liveAutomationMatchedSlideLabel: 'Posizione stimata',
    liveAutomationPredictedNextLabel: 'Prossima sezione prevista',
    liveAutomationApplyMatchButton: 'Vai alla slide rilevata',
    liveAutomationAutoAdvancedBadge: 'Cambio automatico applicato',
    lyrics: 'Mobile Lyrics (Smartphone sala)',
    liveOpenLyricsDisplay: 'Apri Mobile Lyrics (/display/lyrics)',
    liveCopyLyricsUrl: 'Copia URL Mobile Lyrics',
    liveSubtitlesToggleLabel: 'Sottotitoli multilingua',
    liveSubtitlesActive: 'Sottotitoli attivi',
    liveSubtitlesHidden: 'Sottotitoli nascosti',
    songSectionTranslationLabel: 'Traduzione / Sottotitolo multilingua (opzionale)',
    songSectionTranslationPlaceholder:
      'Traduzione nella seconda lingua mostrata come sottotitolo sotto il testo principale…',
    songSectionAutoTranslateEn: '+ Traduci bozza EN',
    songSectionAutoTranslateIt: '+ Traduci bozza IT',
    bibleSecondaryTranslationLabel: 'Traduzione secondaria bilingue (Sottotitolo)',
    bibleSecondaryTranslationNone: 'Nessuna (solo traduzione principale)',
    customSlideSecondaryBodyLabel: 'Sottotitolo / Traduzione multilingua (opzionale)',
    customSlideSecondaryBodyPlaceholder:
      'Testo nella seconda lingua (usa --- per separare le slide in parallelo)…',
    mobileLyricsHeading: 'Mobile Lyrics',
    mobileLyricsFollowLive: 'Segui slide in onda',
    liveAudioRecHeading: 'Registrazione audio sessione',
    liveAudioRecDescription:
      'Registra l’audio della sessione dal vivo tramite microfono o ingresso linea e scarica la traccia locale.',
    liveAudioRecStart: '⏺ Avvia registrazione',
    liveAudioRecPause: '⏸ Pausa',
    liveAudioRecResume: '▶ Riprendi',
    liveAudioRecStop: '⏹ Termina registrazione',
    liveAudioRecDownload: '⬇ Scarica registrazione (.wav)',
    liveAudioRecClear: 'Nuova registrazione',
    qrOpenModal: 'QR Code (Telefono / iPad)',
    qrOpenButtonShort: 'QR Code',
    qrModalTitle: 'Apri su telefono o iPad',
    qrModalDescription:
      'Inquadra il QR Code con la fotocamera del telefono o dell’iPad per aprire subito il telecomando o un monitor.',
    qrTargetLabel: 'Destinazione',
    qrTargetRemote: 'Telecomando',
    qrTargetMain: 'Display Principale',
    qrTargetStage: 'Monitor Palco',
    qrTargetLyrics: 'Mobile Lyrics',
    qrTargetObs: 'Overlay OBS',
    qrBaseUrlLabel: 'Indirizzo server raggiungibile in rete',
    qrBaseUrlPlaceholder: 'es. http://192.168.1.50:3000',
    qrBaseUrlApply: 'Aggiorna QR',
    qrDetectedLanLabel: 'Indirizzi LAN rilevati:',
    qrLoopbackWarning:
      'Stai usando localhost: telefono e iPad non possono raggiungerlo. Seleziona un indirizzo IP della rete locale o inserisci l’URL del server.',
    qrInvalidBaseUrl: 'Inserisci un URL valido che inizi con http:// o https://.',
    qrCopyUrl: 'Copia URL',
    qrUrlCopied: 'URL copiato',
    qrDownloadSvg: 'Scarica SVG',
    qrOpenLink: 'Apri link',
    qrClose: 'Chiudi',
    qrRemoteAuthHint:
      'Nota: il Telecomando richiede l’accesso con un utente autorizzato (admin, operator o remote).',
    liveOrderOfServiceHeading: 'Scaletta del culto',
    liveLibraryTabSongs: 'Canti',
    liveLibraryTabBible: 'Bibbia',
    liveLibraryTabImages: 'Media',
    liveQuickBiblePlaceholder: 'Passo (es. Giovanni 3:16-18)…',
    liveQuickBibleLookup: 'Apri',
    liveQuickImagesPlaceholder: 'Cerca immagini, video, PDF o PowerPoint…',
    liveQuickImagesEmpty: 'Nessun file media disponibile.',
    liveQuickAddToSchedule: '+ Scaletta',
    liveQuickAddedFeedback: 'Aggiunto alla scaletta.',
    liveCountdownAddToSchedule: '+ Aggiungi alla scaletta',
    bibleImportLoadedFile: 'File caricato:',
    bibleImportClearFile: 'Rimuovi file',
    liveCreateScheduleButton: '+ Nuova',
    liveNoScheduleSelectedOption: '— Nessuna scaletta —',
    liveRemoveScheduleButton: 'Rimuovi scaletta',
    liveRemoveScheduleItemButton: 'Rimuovi dalla scaletta',
    liveClearPreviewButton: 'Pulisci',
    favoriteToggleLabel: 'Preferito',
    favoriteOnlyFilter: '★ Preferiti',
    bibleFavoriteToggleLabel: 'Versione Bibbia favorita',
    songImportBatchSelected: 'file pronti per importazione multipla (titolo dal nome file):',
    songImportBatchClear: 'Rimuovi file',
    bibleRenameButton: 'Rinomina',
    bibleRenameSave: 'Salva',
    bibleRenameCancel: 'Annulla',
    bibleRenamedFeedback: 'Versione della Bibbia aggiornata.',
    bibleImportMultipleLoaded: 'file Bibbia selezionati:',
    bibleSwitchProjectionLabel: 'Traduzione',
    liveUploadMediaButton: '+ Carica file',
    liveUploadingMedia: 'Caricamento…',
    mediaSetAsLogoButton: 'Imposta come Logo',
    mediaSetAsLogoFeedback: 'Immagine impostata come Logo di proiezione.',
    mediaActiveLogoBadge: 'Logo attivo',
    mediaClearLogoButton: 'Rimuovi Logo',
    mediaLogoClearedFeedback: 'Immagine Logo rimossa (verrà mostrato il testo predefinito).',
    dropFilesHint: 'Trascina qui i file oppure clicca per selezionarli',
    liveClearLogoButton: 'Rimuovi immagine Logo',
    liveMoveUpItem: 'Sposta su',
    liveMoveDownItem: 'Sposta giù',
    liveLibraryTabCountdown: 'Countdown',
    liveCountdownLaunchLive: 'Avvia Live',
    liveCountdownDragHint: 'Trascina in scaletta',
    liveQuickBibleDragHint: 'Trascina il passo nella scaletta o clicca Preview/Live',
    bibleExtraTranslationsLabel: 'Traduzioni sotto il testo',
    songStyleHeading: 'Stile e video di sfondo della canzone',
    songStyleDescription: 'Tema, video di sfondo e formattazione salvati su questa canzone.',
    themeQuickUploadVideoLabel: '+ Carica video sfondo',
    themeQuickUploadImageLabel: '+ Carica immagine sfondo',
    liveCountdownPositionLabel: 'Posizione',
    liveCountdownSizeLabel: 'Grandezza',
    liveCountdownFormatLabel: 'Formato',
    liveCountdownStyleLabel: 'Stile',
    liveCountdownPositions: {
      'top-right': 'In alto a destra',
      'top-left': 'In alto a sinistra',
      'bottom-right': 'In basso a destra',
      'bottom-left': 'In basso a sinistra',
      center: 'Centro',
    },
    liveCountdownSizes: {
      sm: 'Piccolo',
      md: 'Medio',
      lg: 'Grande',
      xl: 'Extra large',
    },
    liveCountdownFormats: {
      mm_ss: 'MM:SS',
      hh_mm_ss: 'HH:MM:SS',
      minutes_only: 'Solo minuti',
    },
    liveCountdownStyles: {
      card: 'Riquadro',
      minimal: 'Minimale',
      pill: 'Pillola',
      banner: 'Fascia',
    },
  },
  en: {
    title: 'Cuelia',
    subtitle: 'Presentation control',
    scaffold: 'Authentication, isolated workspaces, and song library are active.',
    director: 'Control room',
    main: 'Main display',
    stage: 'Stage monitor',
    waiting: 'Waiting for content',
    language: 'Language',
    theme: 'Theme',
    dark: 'Dark',
    light: 'Light',
    loading: 'Checking session…',
    signOut: 'Sign out',
    signedInAs: 'Signed in as',
    navLive: 'Live control',
    navRemote: 'Remote',
    navSongs: 'Song library',
    navSchedules: 'Schedules & slides',
    navBible: 'Bible',
    navMedia: 'Media',
    navThemes: 'Themes',
    navAdmin: 'Workspace & security',
    bootstrapTitle: 'Initial administrator setup',
    bootstrapDescription:
      'Create the first administrator account and its private workspace. You can use a username, an email, or both.',
    bootstrapSubmit: 'Create administrator and sign in',
    bootstrapSuccess: 'Administrator account created.',
    signInTab: 'Sign in',
    newAdminTab: 'New administrator',
    signInTitle: 'Sign in to control room',
    signInDescription: 'Enter your username or email and password to access your workspace.',
    signInSubmit: 'Sign in',
    registerAdminTitle: 'Create independent administrator',
    registerAdminDescription:
      'Create a new administrator account with its own private, isolated workspace. Other administrators’ users, configurations, and sessions stay hidden unless co-signed.',
    registerAdminSubmit: 'Create new administrator',
    workspaceNameLabel: 'Workspace name (optional)',
    workspaceNamePlaceholder: 'e.g. Main Hall Control',
    nameLabel: 'Name',
    usernameLabel: 'Username',
    usernamePlaceholder: 'e.g. control.room',
    usernameHint: '3–32 characters (letters, numbers, . _ -). Provide username or email.',
    emailLabel: 'Email',
    emailOptionalLabel: 'Email (optional if using username)',
    identifierLabel: 'Email or username',
    identifierPlaceholder: 'e.g. control.room or name@church.org',
    identityRequiredError: 'Provide at least a username or an email address.',
    usernameExistsError: 'This username is already taken by another account.',
    passwordLabel: 'Password',
    confirmPasswordLabel: 'Confirm password',
    roleLabel: 'Role',
    defaultLanguageLabel: 'Interface language',
    passwordHint: 'Minimum 8 characters.',
    passwordMismatch: 'Passwords do not match.',
    invalidCredentials: 'Invalid credentials.',
    genericError: 'Operation failed. Please try again.',
    emailExistsError: 'A user with this email already exists.',
    lastAdminError: 'At least one active administrator is required in this workspace.',
    cannotDeleteSelfError: 'You cannot delete your own account.',
    invalidCoSignerError:
      'Each co-signer must be a different administrator belonging to another workspace.',
    invalidCoSignerCredentialsError:
      'Invalid credentials: verify that the email/username and password belong to an active administrator.',
    outputsHeading: 'Projection outputs',
    outputsHint: 'Display pages are read-only and can be opened in dedicated windows.',
    sessionHeading: 'Active session',
    permissionsHeading: 'Granted permissions',
    activeWorkspaceLabel: 'Active workspace',
    ownWorkspaceBadge: 'Personal workspace',
    sharedWorkspaceBadge: 'Shared',
    privateIsolationBadge: 'Isolated (private)',
    workspaceConfigHeading: 'Workspace & session configuration',
    workspaceConfigDescription:
      'Settings stay private to this workspace and are shared only with administrators linked via dual-credential verification.',
    defaultThemeLabel: 'Default control room theme',
    allowRemoteControlLabel: 'Allow remote control from authorized devices',
    stageViewEnabledLabel: 'Enable Stage View monitor',
    sessionNoteLabel: 'Configuration / active session note',
    sessionNotePlaceholder: 'e.g. Sunday service — main projector and stage cues',
    saveConfigSubmit: 'Save configuration',
    configSaved: 'Configuration saved.',
    sharingHeading: 'Multi-admin sharing (Dual authentication)',
    sharingDescription:
      'Sharing configurations, sessions, and users across administrators requires simultaneous credential verification from all participating administrators.',
    sharingNone: 'No active sharing: your workspace is completely isolated.',
    sharingGroupNameLabel: 'Share group name',
    sharingGroupNamePlaceholder: 'e.g. Shared Production Team',
    yourAdminPasswordLabel: 'Your administrator password (confirm)',
    coSignerHeading: 'Partner administrator',
    coSignerEmailLabel: 'Administrator email or username',
    coSignerPasswordLabel: 'Administrator password',
    addCoSignerButton: '+ Add another administrator',
    removeCoSignerButton: 'Remove',
    coSignSubmit: 'Verify credentials and enable sharing',
    coSignSuccess: 'Dual credentials verified: sharing enabled.',
    leaveShareGroup: 'Revoke sharing',
    confirmLeaveShareGroup: 'Confirm revoke',
    shareGroupLeft: 'Sharing revoked: workspace is isolated again.',
    verifiedByLabel: 'Verified by',
    usersHeading: 'Users & roles',
    usersDescription: 'Manage operators, remote controllers, and access permissions for the selected workspace.',
    createUserHeading: 'New user in workspace',
    createUserSubmit: 'Create user',
    userCreated: 'User created successfully.',
    roleUpdated: 'Role updated.',
    userDeleted: 'User removed.',
    deleteUser: 'Delete',
    confirmDelete: 'Confirm delete',
    cancel: 'Cancel',
    youBadge: 'You',
    noUsers: 'No users registered in this workspace.',
    songsHeading: 'Song library',
    songsSearchPlaceholder: 'Search by title, lyrics, author, or tag…',
    songsAllTags: 'All tags',
    songsShowArchived: 'Show archived',
    songsNewButton: 'New song',
    songsImportButton: 'Import',
    songsExportJsonButton: 'Export JSON',
    songsEmptyTitle: 'No songs in this workspace yet',
    songsEmptyDescription:
      'Create your first song with structured sections or import OpenLyrics XML, ChordPro, or JSON files.',
    songsNoMatches: 'No songs match the current search filters.',
    songsSelectPrompt: 'Select a song from the library or create a new one.',
    songsCountLabel: 'songs',
    songsSectionsCount: 'sections',
    songsArchivedLabel: 'Archived',
    songTitleLabel: 'Title',
    songAuthorLabel: 'Author',
    songLanguageLabel: 'Content language',
    songKeyLabel: 'Musical key',
    songCcliLabel: 'CCLI number',
    songCopyrightLabel: 'Copyright',
    songTagsLabel: 'Tags (comma-separated)',
    songTagsPlaceholder: 'praise, worship, easter',
    songNotesLabel: 'Control room notes',
    songSectionsHeading: 'Song sections',
    songAddSection: 'Add section',
    songSectionTypeLabel: 'Type',
    songSectionLabelInput: 'Label',
    songSectionLyricsLabel: 'Lyrics',
    songSectionLyricsPlaceholder: 'Enter section lyrics…',
    songAddToOrder: '+ Add to order',
    songMoveUp: 'Up',
    songMoveDown: 'Down',
    songRemoveSection: 'Remove',
    songOrderHeading: 'Default section order',
    songOrderDescription:
      'Arrange playback sequence without duplicating lyrics (e.g. Verse 1 → Chorus → Verse 2 → Chorus).',
    songOrderReset: 'Reset to section order',
    songSaveButton: 'Save song',
    songSavingButton: 'Saving…',
    songSavedFeedback: 'Song saved successfully.',
    songUnsavedNotice: 'Unsaved changes',
    songConflictError:
      'This song was updated in another session. Reload it before saving again.',
    songValidationError: 'Enter a title and at least one section with lyrics.',
    songDuplicateButton: 'Duplicate',
    songDuplicatedFeedback: 'Song duplicated in the library.',
    songArchiveButton: 'Archive',
    songRestoreButton: 'Restore',
    songArchivedFeedback: 'Song archived.',
    songRestoredFeedback: 'Song restored to active library.',
    songReadOnlyNotice: 'Read-only access: you can browse and search songs in this workspace.',
    songImportHeading: 'Import songs',
    songImportDescription:
      'Upload a local file or paste content in OpenLyrics / Quelea XML (.xml), ChordPro / labeled text (.cho, .txt), or Cuelia JSON (.json).',
    songImportFormatLabel: 'Format',
    songImportFileLabel: 'Load from local file',
    songImportContentLabel: 'Import content',
    songImportContentPlaceholder:
      '{title: Amazing Grace}\n{artist: John Newton}\n[Verse 1]\nAmazing grace how sweet the sound\n\n[Chorus]\nMy chains are gone',
    songImportSubmit: 'Import into library',
    songImportSuccess: 'Import completed',
    songImportError: 'Unable to import content. Check formatting and try again.',
    songImportFormats: {
      auto: 'Auto-detect',
      openlyrics_xml: 'OpenLyrics / Quelea XML',
      chordpro: 'ChordPro / Labeled text',
      json: 'Cuelia JSON',
    },
    sectionTypes: {
      verse: 'Verse',
      chorus: 'Chorus',
      pre_chorus: 'Pre-Chorus',
      bridge: 'Bridge',
      intro: 'Intro',
      outro: 'Outro',
      tag: 'Tag',
    },
    roles: {
      admin: 'Administrator',
      operator: 'Control operator',
      remote: 'Remote operator',
      viewer: 'Viewer',
    },
    roleDescriptions: {
      admin: 'Configures the application, users, sharing, outputs, library, and live control.',
      operator: 'Manages songs, schedules, and live projection.',
      remote: 'Controls live projection and navigates slides and schedules remotely.',
      viewer: 'Views projection outputs without changing control state.',
    },
    permissions: {
      'users:manage': 'Manage users and roles',
      'library:write': 'Edit song library and content',
      'schedule:write': 'Manage schedules',
      'live:control': 'Control live projection',
      'display:view': 'View display outputs',
    },
    schedulesHeading: 'Schedules',
    schedulesSearchPlaceholder: 'Search schedules by title or date…',
    schedulesShowArchived: 'Show archived',
    schedulesNewButton: 'New schedule',
    schedulesEmptyTitle: 'No schedules in this workspace yet',
    schedulesEmptyDescription:
      'Create a schedule to organize songs, passages, and custom slides for your service or event.',
    schedulesSelectPrompt: 'Select a schedule or create a new one.',
    schedulesCountLabel: 'schedules',
    scheduleItemsCountLabel: 'items',
    scheduleTitleLabel: 'Schedule title',
    scheduleTitlePlaceholder: 'e.g. Sunday morning service',
    scheduleDateLabel: 'Event date',
    scheduleNotesLabel: 'Control room notes',
    scheduleSaveButton: 'Save schedule',
    scheduleSavingButton: 'Saving…',
    scheduleSavedFeedback: 'Schedule saved successfully.',
    scheduleConflictError:
      'This schedule was modified in another session. Reload before saving again.',
    scheduleValidationError: 'Enter a schedule title.',
    scheduleDuplicatedFeedback: 'Schedule duplicated.',
    scheduleArchivedFeedback: 'Schedule archived.',
    scheduleRestoredFeedback: 'Schedule restored.',
    scheduleReadOnlyNotice: 'Read-only access: you can browse schedules and preview slides.',
    scheduleItemsHeading: 'Schedule items',
    scheduleAddSongButton: '+ Add song',
    scheduleAddCustomButton: '+ Custom slide',
    scheduleAddBibleButton: '+ Bible passage (text)',
    scheduleSongPickerPlaceholder: 'Filter library songs…',
    scheduleNoSongsAvailable: 'No active songs in this workspace library.',
    scheduleEmptyItems:
      'This schedule is empty. Add songs from your library or create a custom slide.',
    scheduleRemoveItem: 'Remove',
    scheduleItemKinds: {
      song: 'Song',
      custom_text: 'Custom slide',
      bible: 'Bible',
      image: 'Image',
      video: 'Video',
      presentation: 'PDF Presentation',
      countdown: 'Timer / Countdown',
    },
    schedulePresentationPagesLabel: 'PDF presentation page count',
    scheduleLocalCopyHint:
      'Schedule-local copy: edits to lyrics, --- manual breaks, pagination, or section order will not modify the original library song.',
    scheduleSyncFromLibrary: 'Reset from library',
    slidePreviewHeading: 'Slide preview',
    slideCountLabel: 'slides',
    slideNoSlides: 'No slides generated for this item.',
    slidePrev: 'Previous',
    slideNext: 'Next',
    slideLayoutHeading: 'Slide pagination rules',
    slideMaxLinesLabel: 'Max lines per slide',
    slideAlignLabel: 'Alignment',
    slideFontSizeLabel: 'Font size',
    slideSplitBlankLineLabel: 'Split slides on blank lines',
    slideShowSectionLabel: 'Show section label',
    slideUppercaseLabel: 'Uppercase text',
    slideInsertBreakButton: '+ Slide break (---)',
    slideBreakHint: 'Put --- on its own line to force a manual slide break.',
    slideAlignOptions: {
      left: 'Left',
      center: 'Center',
      right: 'Right',
    },
    slideFontOptions: {
      sm: 'Small',
      md: 'Medium',
      lg: 'Large',
      xl: 'Extra large',
    },
    customSlideTitleLabel: 'Item title',
    customSlideSubtitleLabel: 'Reference / subtitle',
    customSlideBodyLabel: 'Slide content',
    customSlideBodyPlaceholder: 'Enter slide text. Put --- on its own line to force a new slide.',
    liveHeading: 'Live control',
    liveScheduleSelectLabel: 'Active schedule',
    liveNoSchedules: 'No active schedules yet. You can still load songs from the library.',
    liveQuickSongsHeading: 'Quick library lookup',
    liveQuickSongsPlaceholder: 'Search song to load in Preview…',
    livePreviewTitle: 'Preview',
    liveOnAirTitle: 'Live',
    liveGoLiveButton: 'Go Live',
    liveClearLiveButton: 'Stop Live',
    liveNextSlideLabel: 'Next slide',
    liveEndOfItemLabel: 'End of item',
    liveIdleMessage: 'Nothing on air yet. Select an item in Preview and press Go Live.',
    livePreviewEmptyMessage: 'Select a schedule item or song to prepare it in Preview.',
    liveModeHeading: 'Output mode',
    liveModes: {
      normal: 'On air',
      black: 'Black',
      clear: 'Clear text',
      logo: 'Logo',
    },
    liveStageMessageLabel: 'Stage monitor alert',
    liveStageMessagePlaceholder: 'e.g. Repeat chorus…',
    liveStageMessageSend: 'Send to stage',
    liveStageMessageClear: 'Clear alert',
    liveReadOnlyNotice:
      'Read-only access: you can monitor the live projection without sending control commands.',
    liveDisplaysHeading: 'Connected displays & outputs',
    liveDisplaysDescription:
      'Open these URLs on secondary monitors, tablets, or OBS Browser Sources. Displays sync automatically and retain the last slide during brief disconnects.',
    liveNoDisplays: 'No displays currently connected for this workspace.',
    liveOpenMainDisplay: 'Open Main display',
    liveOpenStageDisplay: 'Open Stage monitor',
    liveCopyUrl: 'Copy URL',
    liveUrlCopied: 'URL copied',
    liveDisplayProfileLabel: 'Output profile',
    liveShortcutsHeading: 'Keyboard shortcuts',
    liveShortcutsHint: 'Active whenever focus is outside text inputs.',
    liveShortcutsReset: 'Reset defaults',
    liveShortcutsToggle: 'Shortcuts',
    liveShortcutLabels: {
      goLive: 'Send Preview Live',
      next: 'Next slide',
      prev: 'Previous slide',
      black: 'Toggle Black',
      clear: 'Toggle Clear text',
      logo: 'Toggle Logo',
    },
    displayFullscreenEnter: 'Fullscreen',
    displayFullscreenExit: 'Exit fullscreen',
    displayReconnecting: 'Reconnecting… (holding last slide)',
    displayStageNextHeading: 'Next slide',
    displayStageOutputLabel: 'Main output',
    liveThemeLabel: 'Active theme',
    liveThemeBuiltinDefault: 'Cuelia default',
    liveBackgroundVideoLabel: 'Background video',
    liveBackgroundVideoNone: 'Theme background (no extra video)',
    scheduleAddImageButton: '+ Add image',
    scheduleItemThemeLabel: 'Item theme',
    scheduleItemThemeDefault: 'Use workspace default',
    scheduleItemBgVideoLabel: 'Background video (song / slide)',
    scheduleItemBgVideoNone: 'No video (use theme background)',
    scheduleNoMediaAvailable: 'No images or videos uploaded in this workspace yet.',
    themesHeading: 'Presentation themes',
    themesNewButton: 'New theme',
    themesEmptyTitle: 'No custom themes yet',
    themesEmptyDescription:
      'Create reusable themes or install a ready-made preset with separate styling for Main display and Stage monitor.',
    themePresetsHeading: 'Ready-made theme presets',
    themePresetsDescription:
      'Pick a preset to customize in the editor or save it directly to this workspace.',
    themePresetApplyButton: 'Customize',
    themePresetSaveButton: '+ Create now',
    themeNameLabel: 'Theme name',
    themeNamePlaceholder: 'e.g. Sunday Gold',
    themeDefaultLabel: 'Default',
    themeSetDefaultButton: 'Set as default',
    themeSaveButton: 'Save theme',
    themeSavedFeedback: 'Theme saved successfully.',
    themeDeletedFeedback: 'Theme deleted.',
    themeDeleteButton: 'Delete theme',
    themeMainOutputHeading: 'Main display style',
    themeStageOutputHeading: 'Stage monitor style',
    themeBackgroundTypeLabel: 'Background type',
    themeBackgroundTypes: {
      solid: 'Solid color',
      gradient: 'Gradient',
      image: 'Library image',
      video: 'Looping library video',
    },
    themeBgColorLabel: 'Background color',
    themeBgGradientEndLabel: 'Gradient end color',
    themeBgImageLabel: 'Background image',
    themeBgImageNone: 'No image selected',
    themeBgVideoLabel: 'Looping background video',
    themeBgVideoNone: 'No video selected',
    themeOverlayOpacityLabel: 'Readability scrim opacity',
    themeTextColorLabel: 'Text color',
    themeAccentColorLabel: 'Accent color',
    themeFontFamilyLabel: 'Font family',
    themeFontFamilies: {
      sans: 'Modern Sans (Plus Jakarta / System)',
      humanist: 'Humanist Sans (Verdana / Optima)',
      geometric: 'Geometric Cinema (Montserrat / Futura)',
      serif: 'Classic Serif (Georgia / Cambria)',
      editorial: 'Editorial Liturgical (Palatino / Garamond)',
      slab: 'Acoustic Slab (Rockwell / Slab)',
      display: 'High-Impact Display (Impact / Haettenschweiler)',
      condensed: 'Arena Condensed (Arial Narrow / DIN)',
      rounded: 'Soft Rounded (Trebuchet / Rounded)',
      mono: 'Technical Monospace (JetBrains / Consolas)',
    },
    themeFontWeightLabel: 'Font weight',
    themeFontWeights: {
      normal: 'Regular',
      semibold: 'Semibold',
      bold: 'Bold',
    },
    themeFontItalicLabel: 'Italic text',
    themeLetterSpacingLabel: 'Letter spacing',
    themeLetterSpacings: {
      tight: 'Tight',
      normal: 'Normal',
      wide: 'Wide',
    },
    themeVerticalAlignLabel: 'Vertical text position',
    themeVerticalAligns: {
      top: 'Top',
      center: 'Center',
      bottom: 'Bottom (Lower-third / Streaming)',
    },
    themeFadeDurationLabel: 'Fade transition (Black / Logo / Clear)',
    themeFadeDurations: {
      0: 'Instant (0 ms)',
      300: 'Fast (300 ms)',
      600: 'Smooth (600 ms)',
      1000: 'Slow cinematic (1 s)',
    },
    themeFontScaleLabel: 'Font scale',
    themeLineHeightLabel: 'Line height',
    themePaddingLabel: 'Margins (%)',
    themeTextShadowLabel: 'Text shadow',
    themeShowReferenceLabel: 'Show reference / subtitle',
    themeReadOnlyNotice: 'Read-only access: you can browse themes without modifying them.',
    themeSampleText: 'Great is Thy faithfulness\nMorning by morning new mercies',
    themeSampleReference: 'Lamentations 3:23',
    bibleHeading: 'Offline Bible',
    bibleTranslationLabel: 'Translation',
    bibleBuiltInTag: 'Built-in',
    bibleCustomTag: 'Imported',
    bibleRefPlaceholder: 'Go to passage (e.g. John 3:16-18 or Psalms 23)…',
    bibleRefGoButton: 'Open passage',
    bibleBookLabel: 'Book',
    bibleChapterLabel: 'Chapter',
    bibleFromVerseLabel: 'From verse',
    bibleToVerseLabel: 'To verse',
    bibleVersesPerSlideLabel: 'Verses per slide',
    bibleShowVerseNumbersLabel: 'Show verse numbers',
    bibleSearchPlaceholder: 'Search words in Bible text…',
    bibleSearchButton: 'Search',
    bibleSearchEmpty: 'No verses matched this search.',
    biblePreviewHeading: 'Passage preview',
    bibleSendLiveButton: 'Go Live',
    bibleSentLiveFeedback: 'Bible passage sent Live.',
    bibleAddToScheduleLabel: 'Target schedule',
    bibleAddToScheduleButton: 'Add to schedule',
    bibleAddedToScheduleFeedback: 'Passage added to schedule.',
    bibleNotFoundError: 'Passage not found in this translation.',
    bibleImportToggle: 'Import translation',
    bibleImportHeading: 'Import Bible translation (JSON / Zefania XML / OSIS XML)',
    bibleImportFormatLabel: 'Format',
    bibleImportFormats: {
      auto: 'Auto-detect',
      json: 'Cuelia JSON',
      zefania_xml: 'Zefania XML',
      osis_xml: 'OSIS XML',
    },
    bibleImportCodeLabel: 'Code (e.g. KJV)',
    bibleImportNameLabel: 'Translation name',
    bibleImportLanguageLabel: 'Language',
    bibleImportFileLabel: 'Upload file (.json, .xml)',
    bibleImportContentLabel: 'Content',
    bibleImportSubmit: 'Import translation',
    bibleImportSuccess: 'Bible translation imported.',
    bibleImportError: 'Unable to import translation. Check the file format.',
    bibleDeleteTranslation: 'Delete translation',
    mediaHeading: 'Media library',
    mediaSearchPlaceholder: 'Filter images or videos by title or tag…',
    mediaUploadHeading: 'Upload image or background video (PNG, JPG, WebP, GIF, MP4, WebM · max 24 MB)',
    mediaTitleLabel: 'Title',
    mediaTitlePlaceholder: 'e.g. Sunday worship video loop',
    mediaFileLabel: 'File (PNG, JPG, WebP, GIF, MP4, WebM, PDF, PPT/PPTX/PPSX/ODP)',
    mediaFitLabel: 'Screen fit',
    mediaFitModes: {
      contain: 'Contain (full media, no crop)',
      cover: 'Cover (fill proportionally)',
      fill: 'Stretch to fill',
    },
    mediaTagsLabel: 'Tags (comma separated)',
    mediaUploadButton: 'Upload media',
    mediaUploadingButton: 'Uploading…',
    mediaUploadedFeedback: 'Media uploaded successfully.',
    mediaUploadError: 'Upload failed. Use PNG, JPG, WebP, GIF, MP4 or WebM up to 24 MB.',
    mediaEmptyTitle: 'No media uploaded yet',
    mediaEmptyDescription:
      'Upload theme backdrops, looping background videos (MP4/WebM), or full-screen images to project during events.',
    mediaSendLiveButton: 'Go Live',
    mediaSentLiveFeedback: 'Image sent Live.',
    mediaAddToScheduleButton: 'Add to schedule',
    mediaAddedToScheduleFeedback: 'Image added to schedule.',
    mediaDeleteButton: 'Delete',
    mediaReadOnlyNotice: 'Read-only access: you can browse images without uploading.',
    remoteHeading: 'Remote control',
    remoteTouchLock: 'Lock touch',
    remoteTouchUnlock: 'Unlock controls',
    remoteLockedNotice: 'Controls are locked against accidental taps. Tap “Unlock controls” to resume.',
    remotePrevItem: 'Prev item',
    remoteNextItem: 'Next item',
    remoteScheduleHeading: 'Quick schedule',
    remoteSlidesHeading: 'Slides in live item',
    remoteDisabledNotice:
      'Remote control is currently disabled by an administrator for this workspace.',
    remoteOpenLink: 'Open Remote (/remote)',
    remoteCopyUrl: 'Copy Remote URL',
    remoteCopiedUrl: 'Remote URL copied',
    remoteBackToStudio: 'Full control room',
    remoteSwipeHint: 'Swipe left or right on the slide to navigate',
    remoteDisplaysConnected: 'displays connected',
    backupHeading: 'Workspace backup & restore',
    backupDescription:
      'Export all songs, schedules, themes, and workspace settings into a JSON file, or restore a previous backup into this workspace.',
    backupExportButton: 'Download JSON backup',
    backupExportingButton: 'Exporting…',
    backupExportedFeedback: 'JSON backup downloaded successfully.',
    backupImportLabel: 'Backup file (.json)',
    backupRestoreButton: 'Restore backup',
    backupRestoringButton: 'Restoring…',
    backupRestoredFeedback: 'Restore completed',
    backupInvalidError: 'Invalid or corrupted backup file. Make sure it is a Cuelia JSON backup.',
    backupSecurityNote:
      'Backups never include passwords, tokens, or user credentials. Local image files are stored in the media volume.',
    obs: 'OBS Overlay (Transparent)',
    liveOpenObsDisplay: 'Open OBS Overlay (/display/obs)',
    liveVideoControlsHeading: 'Video playback controls',
    liveVideoPlay: '▶ Play',
    liveVideoPause: '⏸ Pause',
    liveVideoRestart: '⏮ Restart (0:00)',
    liveVideoMute: '🔇 Muted',
    liveVideoUnmute: '🔊 Audio on',
    liveVideoLoopOn: '🔁 Loop on',
    liveVideoLoopOff: '➡ Play once',
    liveCountdownHeading: 'Live Timer & Countdown',
    liveCountdownLabelPlaceholder: 'Label (e.g. Service starts in…)',
    liveCountdownDurationLabel: 'Duration (minutes)',
    liveCountdownShowOnMain: 'Show on Main / OBS',
    liveCountdownShowOnStage: 'Show on Stage monitor',
    liveCountdownStart: 'Start countdown',
    liveCountdownPause: 'Pause',
    liveCountdownResume: 'Resume',
    liveCountdownReset: 'Reset',
    liveCountdownStop: 'Hide timer',
    liveAnnouncementHeading: 'Live Announcement Overlay',
    liveAnnouncementPlaceholder: 'Enter an announcement or alert banner for the audience & stream…',
    liveAnnouncementStyleLabel: 'Style',
    liveAnnouncementStyles: {
      banner: 'Fixed banner',
      ticker: 'Scrolling ticker',
    },
    liveAnnouncementPositionLabel: 'Position',
    liveAnnouncementPositions: {
      bottom: 'Bottom',
      top: 'Top',
    },
    liveAnnouncementPublish: 'Publish announcement',
    liveAnnouncementClear: 'Clear announcement',
    mediaPdfBadge: 'PDF',
    mediaPagesCountLabel: 'pages',
    liveAutomationHeading: 'Intelligent Slide Automation (Singing Recognition)',
    liveAutomationDescription:
      'Matches real-time singing transcripts to active song sections, predicts the upcoming section, and suggests or applies slide transitions.',
    liveAutomationModeLabel: 'Automation mode',
    liveAutomationModes: {
      off: 'Disabled (manual only)',
      assist: 'Assisted (suggest slide)',
      auto: 'Automatic (auto-advance)',
    },
    liveAutomationDisableNowButton: '⏹ Disable immediately',
    liveAutomationProviderLabel: 'Speech recognition engine (STT)',
    liveAutomationProviders: {
      browser_speech: 'Browser microphone (Web Speech)',
      local_whisper: 'Whisper / Local agent (REST/WS)',
      gemini_live: 'Gemini Live / Remote engine',
      manual_feed: 'Text feed / Simulation',
    },
    liveAutomationLanguageLabel: 'Listening language',
    liveAutomationThresholdLabel: 'Confidence threshold',
    liveAutomationAllowJumpsLabel:
      'Handle repetitions, section jumps (e.g. Chorus), and improvisations',
    liveAutomationMicStart: '🎙 Start microphone listening',
    liveAutomationMicStop: '⏹ Stop microphone',
    liveAutomationMicUnsupported:
      'Web Speech API is unavailable in this browser: use a local/remote STT engine or the text feed.',
    liveAutomationTranscriptPlaceholder:
      'Send or simulate a sung lyric line to test section matching…',
    liveAutomationSendTranscriptButton: 'Analyze sung line',
    liveAutomationLastTranscriptLabel: 'Last received transcript',
    liveAutomationMatchedSlideLabel: 'Estimated position',
    liveAutomationPredictedNextLabel: 'Predicted next section',
    liveAutomationApplyMatchButton: 'Jump to matched slide',
    liveAutomationAutoAdvancedBadge: 'Auto-advanced',
    lyrics: 'Mobile Lyrics (Audience smartphones)',
    liveOpenLyricsDisplay: 'Open Mobile Lyrics (/display/lyrics)',
    liveCopyLyricsUrl: 'Copy Mobile Lyrics URL',
    liveSubtitlesToggleLabel: 'Multilingual subtitles',
    liveSubtitlesActive: 'Subtitles on',
    liveSubtitlesHidden: 'Subtitles off',
    songSectionTranslationLabel: 'Multilingual Translation / Subtitle (optional)',
    songSectionTranslationPlaceholder:
      'Second-language translation displayed as a subtitle beneath the main lyrics…',
    songSectionAutoTranslateEn: '+ Auto-translate draft EN',
    songSectionAutoTranslateIt: '+ Auto-translate draft IT',
    bibleSecondaryTranslationLabel: 'Secondary bilingual translation (Subtitle)',
    bibleSecondaryTranslationNone: 'None (primary translation only)',
    customSlideSecondaryBodyLabel: 'Multilingual Subtitle / Translation (optional)',
    customSlideSecondaryBodyPlaceholder:
      'Second-language text (use --- to align multiple slides)…',
    mobileLyricsHeading: 'Mobile Lyrics',
    mobileLyricsFollowLive: 'Follow live slide',
    liveAudioRecHeading: 'Live Session Audio Recording',
    liveAudioRecDescription:
      'Record live session audio from your microphone or line-in input and download the local audio track.',
    liveAudioRecStart: '⏺ Start recording',
    liveAudioRecPause: '⏸ Pause',
    liveAudioRecResume: '▶ Resume',
    liveAudioRecStop: '⏹ Stop recording',
    liveAudioRecDownload: '⬇ Download recording (.wav)',
    liveAudioRecClear: 'New recording',
    qrOpenModal: 'QR Code (Phone / iPad)',
    qrOpenButtonShort: 'QR Code',
    qrModalTitle: 'Open on phone or iPad',
    qrModalDescription:
      'Scan the QR Code with your phone or iPad camera to open the remote control or a display directly.',
    qrTargetLabel: 'Target',
    qrTargetRemote: 'Remote Control',
    qrTargetMain: 'Main Display',
    qrTargetStage: 'Stage Monitor',
    qrTargetLyrics: 'Mobile Lyrics',
    qrTargetObs: 'OBS Overlay',
    qrBaseUrlLabel: 'Reachable server address',
    qrBaseUrlPlaceholder: 'e.g. http://192.168.1.50:3000',
    qrBaseUrlApply: 'Update QR',
    qrDetectedLanLabel: 'Detected LAN addresses:',
    qrLoopbackWarning:
      'You are using localhost: phones and iPads cannot reach it. Select a local network IP or enter the server URL.',
    qrInvalidBaseUrl: 'Enter a valid URL starting with http:// or https://.',
    qrCopyUrl: 'Copy URL',
    qrUrlCopied: 'URL copied',
    qrDownloadSvg: 'Download SVG',
    qrOpenLink: 'Open link',
    qrClose: 'Close',
    qrRemoteAuthHint:
      'Note: Remote Control requires signing in with an authorized user (admin, operator, or remote).',
    liveOrderOfServiceHeading: 'Order of Service',
    liveLibraryTabSongs: 'Songs',
    liveLibraryTabBible: 'Bibles',
    liveLibraryTabImages: 'Media',
    liveQuickBiblePlaceholder: 'Passage (e.g. Giovanni 3:16-18)…',
    liveQuickBibleLookup: 'Open',
    liveQuickImagesPlaceholder: 'Search images, videos, PDF, or PowerPoint…',
    liveQuickImagesEmpty: 'No media files available.',
    liveQuickAddToSchedule: '+ Schedule',
    liveQuickAddedFeedback: 'Added to schedule.',
    liveCountdownAddToSchedule: '+ Add to schedule',
    bibleImportLoadedFile: 'Loaded file:',
    bibleImportClearFile: 'Clear file',
    liveCreateScheduleButton: '+ New',
    liveNoScheduleSelectedOption: '— No schedule —',
    liveRemoveScheduleButton: 'Remove schedule',
    liveRemoveScheduleItemButton: 'Remove from schedule',
    liveClearPreviewButton: 'Clear',
    favoriteToggleLabel: 'Favorite',
    favoriteOnlyFilter: '★ Favorites',
    bibleFavoriteToggleLabel: 'Favorite Bible version',
    songImportBatchSelected: 'files ready for batch import (title from filename):',
    songImportBatchClear: 'Clear files',
    bibleRenameButton: 'Rename',
    bibleRenameSave: 'Save',
    bibleRenameCancel: 'Cancel',
    bibleRenamedFeedback: 'Bible version updated.',
    bibleImportMultipleLoaded: 'Bible files selected:',
    bibleSwitchProjectionLabel: 'Translation',
    liveUploadMediaButton: '+ Upload file',
    liveUploadingMedia: 'Uploading…',
    mediaSetAsLogoButton: 'Set as Logo',
    mediaSetAsLogoFeedback: 'Image set as projection Logo.',
    mediaActiveLogoBadge: 'Active Logo',
    mediaClearLogoButton: 'Clear Logo',
    mediaLogoClearedFeedback: 'Logo image cleared (default text will be shown).',
    dropFilesHint: 'Drag and drop files here or click to browse',
    liveClearLogoButton: 'Clear Logo image',
    liveMoveUpItem: 'Move up',
    liveMoveDownItem: 'Move down',
    liveLibraryTabCountdown: 'Countdown',
    liveCountdownLaunchLive: 'Go Live',
    liveCountdownDragHint: 'Drag to schedule',
    liveQuickBibleDragHint: 'Drag passage to schedule or click Preview/Live',
    bibleExtraTranslationsLabel: 'Translations below text',
    songStyleHeading: 'Song style & background video',
    songStyleDescription: 'Theme, background video, and slide formatting saved on this song.',
    themeQuickUploadVideoLabel: '+ Upload background video',
    themeQuickUploadImageLabel: '+ Upload background image',
    liveCountdownPositionLabel: 'Position',
    liveCountdownSizeLabel: 'Size',
    liveCountdownFormatLabel: 'Format',
    liveCountdownStyleLabel: 'Style',
    liveCountdownPositions: {
      'top-right': 'Top right',
      'top-left': 'Top left',
      'bottom-right': 'Bottom right',
      'bottom-left': 'Bottom left',
      center: 'Center',
    },
    liveCountdownSizes: {
      sm: 'Small',
      md: 'Medium',
      lg: 'Large',
      xl: 'Extra large',
    },
    liveCountdownFormats: {
      mm_ss: 'MM:SS',
      hh_mm_ss: 'HH:MM:SS',
      minutes_only: 'Minutes only',
    },
    liveCountdownStyles: {
      card: 'Card',
      minimal: 'Minimal',
      pill: 'Pill',
      banner: 'Banner',
    },
  },
};

export type { Locale };

export function resolveLocale(value: string | null | undefined): Locale {
  return value === 'en' ? 'en' : 'it';
}
