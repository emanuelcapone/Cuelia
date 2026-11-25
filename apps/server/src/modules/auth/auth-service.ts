import { randomBytes } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { verifyPassword } from 'better-auth/crypto';
import { bearer } from 'better-auth/plugins';
import {
  getRolePermissions,
  isLocale,
  isUserRole,
  type AuthUser,
  type Locale,
  type SessionInfo,
  type ShareGroupSummary,
  type UserRole,
  type WorkspaceConfig,
} from '../../../../../packages/contracts/src/index.js';
import type { CueliaDatabase } from '../../db/client.js';
import { authSchema } from '../../db/schema.js';
import {
  DrizzleUserRepository,
  isSyntheticEmail,
  MemoryUserRepository,
  SYNTHETIC_EMAIL_SUFFIX,
  type MemoryAuthTables,
  type UserRepository,
} from './user-repository.js';

export interface CreateAuthServiceOptions {
  db?: CueliaDatabase;
  secret?: string;
  baseURL?: string;
}

export type AdminSignupResult =
  | { ok: true; session: SessionInfo; token: string | null; setCookies: string[] }
  | {
      ok: false;
      code: 'ALREADY_INITIALIZED' | 'EMAIL_EXISTS' | 'USERNAME_EXISTS' | 'SIGNUP_FAILED';
      status: number;
      message: string;
    };

export type SignInResult =
  | { ok: true; session: SessionInfo; token: string | null; setCookies: string[] }
  | { ok: false; code: 'INVALID_CREDENTIALS'; status: number; message: string };

export interface AuthService {
  auth: ReturnType<typeof createBetterAuthInstance>;
  userRepo: UserRepository;
  databaseMode: 'postgres' | 'memory';
  usesEphemeralSecret: boolean;
  getSessionFromHeaders(headers: Headers): Promise<SessionInfo | null>;
  signInWithIdentifier(input: { identifier: string; password: string }): Promise<SignInResult>;
  bootstrapFirstAdmin(input: {
    name: string;
    email?: string | null;
    username?: string | null;
    password: string;
    locale: Locale;
    workspaceName?: string;
  }): Promise<AdminSignupResult>;
  registerIsolatedAdmin(input: {
    name: string;
    email?: string | null;
    username?: string | null;
    password: string;
    locale: Locale;
    workspaceName?: string;
  }): Promise<AdminSignupResult>;
  createUserInWorkspace(input: {
    name: string;
    email?: string | null;
    username?: string | null;
    password: string;
    role: UserRole;
    locale: Locale;
    workspaceId: string;
  }): Promise<
    | { ok: true; user: AuthUser }
    | {
        ok: false;
        code: 'EMAIL_EXISTS' | 'USERNAME_EXISTS' | 'CREATE_FAILED';
        status: number;
        message: string;
      }
  >;
  coSignShareWorkspaces(input: {
    currentAdmin: AuthUser;
    currentAdminPassword: string;
    coSigners: Array<{ identifier: string; password: string }>;
    groupName: string;
  }): Promise<
    | { ok: true; group: ShareGroupSummary }
    | {
        ok: false;
        code: 'INVALID_CREDENTIALS' | 'INVALID_COSIGNER_CREDENTIALS' | 'INVALID_COSIGNER';
        status: number;
        message: string;
      }
  >;
}

function createBetterAuthInstance(options: {
  database: ReturnType<typeof drizzleAdapter> | ReturnType<typeof memoryAdapter>;
  secret: string;
  configuredBaseURL?: string;
}) {
  const staticOrigins = [
    'http://127.0.0.1:3000',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://localhost:5173',
  ];
  if (options.configuredBaseURL) {
    try {
      staticOrigins.push(new URL(options.configuredBaseURL).origin);
    } catch {
      // Ignore malformed BETTER_AUTH_URL and rely on request origin matching.
    }
  }

  return betterAuth({
    secret: options.secret,
    baseURL: options.configuredBaseURL
      ? options.configuredBaseURL
      : { allowedHosts: ['*'], fallback: 'http://127.0.0.1:3000' },
    trustedOrigins: async (request) => {
      const origins = new Set(staticOrigins);
      if (request) {
        try {
          origins.add(new URL(request.url).origin);
        } catch {
          // Ignore malformed request URL.
        }
      }
      return [...origins];
    },
    database: options.database,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    user: {
      additionalFields: {
        username: {
          type: 'string',
          required: false,
          input: true,
        },
        role: {
          type: 'string',
          required: false,
          defaultValue: 'viewer',
          input: false,
        },
        locale: {
          type: 'string',
          required: false,
          defaultValue: 'it',
          input: true,
        },
        workspaceId: {
          type: 'string',
          required: false,
          input: false,
        },
      },
    },
    plugins: [bearer()],
  });
}

function formatAuthUserFromSession(
  rawUser: Record<string, unknown>,
  persistedUser?: AuthUser | null,
): AuthUser {
  if (persistedUser) return persistedUser;
  const createdAt = rawUser.createdAt;
  const rawEmail = typeof rawUser.email === 'string' ? rawUser.email : '';
  return {
    id: String(rawUser.id),
    name: String(rawUser.name),
    username:
      typeof rawUser.username === 'string' && rawUser.username.trim().length > 0
        ? rawUser.username.trim().toLowerCase()
        : null,
    email: rawEmail && !isSyntheticEmail(rawEmail) ? rawEmail : null,
    role: isUserRole(rawUser.role) ? rawUser.role : 'viewer',
    locale: isLocale(rawUser.locale) ? rawUser.locale : 'it',
    workspaceId: typeof rawUser.workspaceId === 'string' ? rawUser.workspaceId : '',
    createdAt:
      createdAt instanceof Date
        ? createdAt.toISOString()
        : typeof createdAt === 'string'
          ? createdAt
          : new Date().toISOString(),
  };
}

function defaultWorkspaceName(adminName: string, locale: Locale): string {
  return locale === 'en' ? `${adminName} — Workspace` : `Spazio di ${adminName}`;
}

function resolveInternalEmail(email?: string | null, username?: string | null): string | null {
  if (email && email.trim().length > 0) {
    return email.trim().toLowerCase();
  }
  if (username && username.trim().length > 0) {
    return `${username.trim().toLowerCase()}${SYNTHETIC_EMAIL_SUFFIX}`;
  }
  return null;
}

export function createAuthService(options: CreateAuthServiceOptions = {}): AuthService {
  const configuredSecret = options.secret?.trim() || process.env.BETTER_AUTH_SECRET?.trim();
  const usesEphemeralSecret = !configuredSecret || configuredSecret.length < 32;
  const secret = usesEphemeralSecret ? randomBytes(32).toString('hex') : configuredSecret;
  const configuredBaseURL = options.baseURL?.trim() || process.env.BETTER_AUTH_URL?.trim();

  let userRepo: UserRepository;
  let database: ReturnType<typeof drizzleAdapter> | ReturnType<typeof memoryAdapter>;
  let databaseMode: 'postgres' | 'memory';

  if (options.db) {
    databaseMode = 'postgres';
    userRepo = new DrizzleUserRepository(options.db);
    database = drizzleAdapter(options.db, {
      provider: 'pg',
      schema: authSchema,
    });
  } else {
    databaseMode = 'memory';
    const tables: MemoryAuthTables = {
      user: [],
      session: [],
      account: [],
      verification: [],
      workspace: [],
      shareGroup: [],
      shareGroupMember: [],
    };
    userRepo = new MemoryUserRepository(tables);
    database = memoryAdapter(tables);
  }

  const auth = createBetterAuthInstance({ database, secret, configuredBaseURL });
  let bootstrapLock = false;

  async function ensureUserWorkspace(
    usr: AuthUser,
  ): Promise<{ user: AuthUser; workspace: WorkspaceConfig }> {
    if (usr.workspaceId) {
      const existing = await userRepo.findWorkspaceById(usr.workspaceId);
      if (existing) return { user: usr, workspace: existing };
    }
    const ws = await userRepo.createWorkspace(defaultWorkspaceName(usr.name, usr.locale));
    const updated = (await userRepo.assignRoleAndWorkspace(usr.id, usr.role, ws.id)) ?? {
      ...usr,
      workspaceId: ws.id,
    };
    return { user: updated, workspace: ws };
  }

  async function getSessionFromHeaders(headers: Headers): Promise<SessionInfo | null> {
    try {
      const result = await auth.api.getSession({ headers });
      if (!result?.user) return null;
      const persisted = await userRepo.findById(String(result.user.id));
      const baseUser = formatAuthUserFromSession(
        result.user as unknown as Record<string, unknown>,
        persisted,
      );
      const { user, workspace } = await ensureUserWorkspace(baseUser);
      return {
        user,
        workspace,
        permissions: getRolePermissions(user.role),
      };
    } catch {
      return null;
    }
  }

  async function signInWithIdentifier(input: {
    identifier: string;
    password: string;
  }): Promise<SignInResult> {
    const authEmail = await userRepo.findAuthEmailByIdentifier(input.identifier);
    if (!authEmail) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        status: 401,
        message: 'Invalid credentials.',
      };
    }

    const response = await auth.api.signInEmail({
      body: {
        email: authEmail,
        password: input.password,
      },
      asResponse: true,
    });

    const payload = (await response.json().catch(() => null)) as
      | { user?: { id?: string }; token?: string }
      | null;

    if (!response.ok || !payload?.user?.id) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        status: 401,
        message: 'Invalid credentials.',
      };
    }

    const persisted = await userRepo.findById(payload.user.id);
    if (!persisted) {
      return {
        ok: false,
        code: 'INVALID_CREDENTIALS',
        status: 401,
        message: 'Invalid credentials.',
      };
    }

    const { user, workspace } = await ensureUserWorkspace(persisted);
    const token = response.headers.get('set-auth-token') ?? payload.token ?? null;
    const setCookies =
      typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];

    return {
      ok: true,
      session: {
        user,
        workspace,
        permissions: getRolePermissions(user.role),
      },
      token,
      setCookies,
    };
  }

  async function createIsolatedAdminInternal(input: {
    name: string;
    email?: string | null;
    username?: string | null;
    password: string;
    locale: Locale;
    workspaceName?: string;
  }): Promise<AdminSignupResult> {
    const normalizedUsername = input.username ? input.username.trim().toLowerCase() : null;
    const internalEmail = resolveInternalEmail(input.email, normalizedUsername);
    if (!internalEmail) {
      return {
        ok: false,
        code: 'SIGNUP_FAILED',
        status: 400,
        message: 'Either username or email is required.',
      };
    }

    if (normalizedUsername) {
      const existingByUsername = await userRepo.findByUsername(normalizedUsername);
      if (existingByUsername) {
        return {
          ok: false,
          code: 'USERNAME_EXISTS',
          status: 409,
          message: 'Username is already in use.',
        };
      }
    }

    const response = await auth.api.signUpEmail({
      body: {
        name: input.name,
        email: internalEmail,
        password: input.password,
        locale: input.locale,
        ...(normalizedUsername ? { username: normalizedUsername } : {}),
      },
      asResponse: true,
    });

    const payload = (await response.json().catch(() => null)) as
      | { user?: { id?: string }; token?: string; code?: string; message?: string }
      | null;

    if (!response.ok || !payload?.user?.id) {
      const isConflict =
        response.status === 422 ||
        response.status === 409 ||
        payload?.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL';
      return {
        ok: false,
        code: isConflict
          ? input.email
            ? 'EMAIL_EXISTS'
            : 'USERNAME_EXISTS'
          : 'SIGNUP_FAILED',
        status: isConflict ? 409 : response.status >= 400 ? response.status : 400,
        message: payload?.message ?? 'Unable to create administrator account.',
      };
    }

    const wsName =
      input.workspaceName && input.workspaceName.trim().length >= 2
        ? input.workspaceName.trim()
        : defaultWorkspaceName(input.name, input.locale);
    const createdWorkspace = await userRepo.createWorkspace(wsName);
    const promoted = await userRepo.assignRoleAndWorkspace(
      payload.user.id,
      'admin',
      createdWorkspace.id,
      normalizedUsername,
    );

    if (!promoted) {
      return {
        ok: false,
        code: 'SIGNUP_FAILED',
        status: 500,
        message: 'Failed to assign administrator role and workspace.',
      };
    }

    const token = response.headers.get('set-auth-token') ?? payload.token ?? null;
    const setCookies =
      typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];

    return {
      ok: true,
      session: {
        user: promoted,
        workspace: createdWorkspace,
        permissions: getRolePermissions('admin'),
      },
      token,
      setCookies,
    };
  }

  async function bootstrapFirstAdmin(input: {
    name: string;
    email?: string | null;
    username?: string | null;
    password: string;
    locale: Locale;
    workspaceName?: string;
  }): Promise<AdminSignupResult> {
    if (bootstrapLock) {
      return {
        ok: false,
        code: 'ALREADY_INITIALIZED',
        status: 409,
        message: 'Initial administrator setup is already in progress or completed.',
      };
    }

    bootstrapLock = true;
    try {
      const existingCount = await userRepo.countUsers();
      if (existingCount > 0) {
        return {
          ok: false,
          code: 'ALREADY_INITIALIZED',
          status: 409,
          message: 'Initial administrator has already been configured.',
        };
      }
      return await createIsolatedAdminInternal(input);
    } finally {
      bootstrapLock = false;
    }
  }

  async function registerIsolatedAdmin(input: {
    name: string;
    email?: string | null;
    username?: string | null;
    password: string;
    locale: Locale;
    workspaceName?: string;
  }): Promise<AdminSignupResult> {
    return createIsolatedAdminInternal(input);
  }

  async function createUserInWorkspace(input: {
    name: string;
    email?: string | null;
    username?: string | null;
    password: string;
    role: UserRole;
    locale: Locale;
    workspaceId: string;
  }) {
    const normalizedUsername = input.username ? input.username.trim().toLowerCase() : null;
    const internalEmail = resolveInternalEmail(input.email, normalizedUsername);
    if (!internalEmail) {
      return {
        ok: false as const,
        code: 'CREATE_FAILED' as const,
        status: 400,
        message: 'Either username or email is required.',
      };
    }

    if (normalizedUsername) {
      const existingByUsername = await userRepo.findByUsername(normalizedUsername);
      if (existingByUsername) {
        return {
          ok: false as const,
          code: 'USERNAME_EXISTS' as const,
          status: 409,
          message: 'Username is already in use.',
        };
      }
    }

    const response = await auth.api.signUpEmail({
      body: {
        name: input.name,
        email: internalEmail,
        password: input.password,
        locale: input.locale,
        ...(normalizedUsername ? { username: normalizedUsername } : {}),
      },
      asResponse: true,
    });

    const payload = (await response.json().catch(() => null)) as
      | { user?: { id?: string }; code?: string; message?: string }
      | null;

    if (!response.ok || !payload?.user?.id) {
      const isConflict =
        response.status === 422 ||
        response.status === 409 ||
        payload?.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL';
      return {
        ok: false as const,
        code: isConflict
          ? input.email
            ? ('EMAIL_EXISTS' as const)
            : ('USERNAME_EXISTS' as const)
          : ('CREATE_FAILED' as const),
        status: isConflict ? 409 : 400,
        message: payload?.message ?? 'Unable to create user.',
      };
    }

    const updated = await userRepo.assignRoleAndWorkspace(
      payload.user.id,
      input.role,
      input.workspaceId,
      normalizedUsername,
    );

    if (!updated) {
      return {
        ok: false as const,
        code: 'CREATE_FAILED' as const,
        status: 500,
        message: 'Failed to finalize user creation.',
      };
    }

    return { ok: true as const, user: updated };
  }

  async function verifyAdminPassword(userId: string, password: string): Promise<boolean> {
    const hash = await userRepo.getCredentialPasswordHash(userId);
    if (!hash) return false;
    try {
      return await verifyPassword({ hash, password });
    } catch {
      return false;
    }
  }

  async function coSignShareWorkspaces(input: {
    currentAdmin: AuthUser;
    currentAdminPassword: string;
    coSigners: Array<{ identifier: string; password: string }>;
    groupName: string;
  }) {
    const ownValid = await verifyAdminPassword(input.currentAdmin.id, input.currentAdminPassword);
    if (!ownValid) {
      return {
        ok: false as const,
        code: 'INVALID_CREDENTIALS' as const,
        status: 401,
        message: 'Current administrator password is invalid.',
      };
    }

    const seenWorkspaces = new Set<string>([input.currentAdmin.workspaceId]);
    const verifiedEntries: Array<{ workspaceId: string; verifiedByUserId: string }> = [
      { workspaceId: input.currentAdmin.workspaceId, verifiedByUserId: input.currentAdmin.id },
    ];

    for (const signer of input.coSigners) {
      const candidate = await userRepo.findByIdentifier(signer.identifier);
      if (candidate && candidate.id === input.currentAdmin.id) {
        return {
          ok: false as const,
          code: 'INVALID_COSIGNER' as const,
          status: 400,
          message: 'Co-signer must be a different administrator.',
        };
      }

      if (!candidate || candidate.role !== 'admin' || !candidate.workspaceId) {
        return {
          ok: false as const,
          code: 'INVALID_COSIGNER_CREDENTIALS' as const,
          status: 401,
          message: 'Co-signer administrator credentials are invalid.',
        };
      }

      const candidateValid = await verifyAdminPassword(candidate.id, signer.password);
      if (!candidateValid) {
        return {
          ok: false as const,
          code: 'INVALID_COSIGNER_CREDENTIALS' as const,
          status: 401,
          message: 'Co-signer administrator credentials are invalid.',
        };
      }

      if (seenWorkspaces.has(candidate.workspaceId)) {
        return {
          ok: false as const,
          code: 'INVALID_COSIGNER' as const,
          status: 400,
          message: 'Each co-signing administrator must belong to a distinct workspace.',
        };
      }

      seenWorkspaces.add(candidate.workspaceId);
      verifiedEntries.push({
        workspaceId: candidate.workspaceId,
        verifiedByUserId: candidate.id,
      });
    }

    const group = await userRepo.linkWorkspacesInShareGroup({
      groupName: input.groupName,
      entries: verifiedEntries,
    });

    return { ok: true as const, group };
  }

  return {
    auth,
    userRepo,
    databaseMode,
    usesEphemeralSecret,
    getSessionFromHeaders,
    signInWithIdentifier,
    bootstrapFirstAdmin,
    registerIsolatedAdmin,
    createUserInWorkspace,
    coSignShareWorkspaces,
  };
}
