import type { Locale, Permission, UserRole } from '../../../packages/contracts/src/index';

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
  roles: Record<UserRole, string>;
  roleDescriptions: Record<UserRole, string>;
  permissions: Record<Permission, string>;
}

export const messages: Record<Locale, Messages> = {
  it: {
    title: 'Cuelia',
    subtitle: 'Regia multimediale',
    scaffold: 'Autenticazione, spazi isolati e ruoli attivi.',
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
    scaffold: 'Authentication, isolated workspaces, and roles are active.',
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
