import type {
  Locale,
  Permission,
  SongImportFormat,
  SongSectionType,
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
  navSongs: string;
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
  emailLabel: string;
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
    navSongs: 'Libreria canti',
    navAdmin: 'Spazio e sicurezza',
    bootstrapTitle: 'Configurazione iniziale amministratore',
    bootstrapDescription:
      'Crea il primo account amministratore e il suo spazio di lavoro privato. Potrai creare altri amministratori isolati in seguito.',
    bootstrapSubmit: 'Crea amministratore e accedi',
    bootstrapSuccess: 'Account amministratore creato.',
    signInTab: 'Accedi',
    newAdminTab: 'Nuovo amministratore',
    signInTitle: 'Accedi alla regia',
    signInDescription: 'Inserisci le tue credenziali per entrare nel tuo spazio di lavoro.',
    signInSubmit: 'Accedi',
    registerAdminTitle: 'Crea nuovo amministratore indipendente',
    registerAdminDescription:
      'Crea un nuovo account amministratore con spazio privato e isolato. Utenti, configurazioni e sessioni degli altri amministratori non saranno visibili senza accesso congiunto.',
    registerAdminSubmit: 'Crea nuovo amministratore',
    workspaceNameLabel: 'Nome spazio di lavoro (opzionale)',
    workspaceNamePlaceholder: 'Es. Regia Sala Principale',
    nameLabel: 'Nome',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    confirmPasswordLabel: 'Conferma password',
    roleLabel: 'Ruolo',
    defaultLanguageLabel: 'Lingua interfaccia',
    passwordHint: 'Minimo 8 caratteri.',
    passwordMismatch: 'Le password non coincidono.',
    invalidCredentials: 'Email o password non valide.',
    genericError: 'Operazione non riuscita. Riprova.',
    emailExistsError: 'Esiste già un utente registrato con questa email.',
    lastAdminError: 'Deve rimanere almeno un amministratore attivo in questo spazio.',
    cannotDeleteSelfError: 'Non puoi eliminare il tuo stesso account.',
    invalidCoSignerError:
      'Ogni co-firmatario deve essere un amministratore diverso appartenente a un altro spazio.',
    invalidCoSignerCredentialsError:
      'Credenziali non valide: verifica che email e password appartengano a un amministratore attivo.',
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
    coSignerEmailLabel: 'Email amministratore',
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
    navSongs: 'Song library',
    navAdmin: 'Workspace & security',
    bootstrapTitle: 'Initial administrator setup',
    bootstrapDescription:
      'Create the first administrator account and its private workspace. Additional isolated administrators can be created later.',
    bootstrapSubmit: 'Create administrator and sign in',
    bootstrapSuccess: 'Administrator account created.',
    signInTab: 'Sign in',
    newAdminTab: 'New administrator',
    signInTitle: 'Sign in to control room',
    signInDescription: 'Enter your credentials to access your workspace.',
    signInSubmit: 'Sign in',
    registerAdminTitle: 'Create independent administrator',
    registerAdminDescription:
      'Create a new administrator account with its own private, isolated workspace. Other administrators’ users, configurations, and sessions stay hidden unless co-signed.',
    registerAdminSubmit: 'Create new administrator',
    workspaceNameLabel: 'Workspace name (optional)',
    workspaceNamePlaceholder: 'e.g. Main Hall Control',
    nameLabel: 'Name',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    confirmPasswordLabel: 'Confirm password',
    roleLabel: 'Role',
    defaultLanguageLabel: 'Interface language',
    passwordHint: 'Minimum 8 characters.',
    passwordMismatch: 'Passwords do not match.',
    invalidCredentials: 'Invalid email or password.',
    genericError: 'Operation failed. Please try again.',
    emailExistsError: 'A user with this email already exists.',
    lastAdminError: 'At least one active administrator is required in this workspace.',
    cannotDeleteSelfError: 'You cannot delete your own account.',
    invalidCoSignerError:
      'Each co-signer must be a different administrator belonging to another workspace.',
    invalidCoSignerCredentialsError:
      'Invalid credentials: verify that the email and password belong to an active administrator.',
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
    coSignerEmailLabel: 'Administrator email',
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
  },
};

export type { Locale };

export function resolveLocale(value: string | null | undefined): Locale {
  return value === 'en' ? 'en' : 'it';
}
