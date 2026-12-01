import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  ImageFitMode,
  LiveStateSnapshot,
  ScheduleItem,
  SlideLayoutConfig,
  SongSection,
  ThemeOutputStyle,
} from '../../../../packages/contracts/src/index.js';

export interface StoredBibleBook {
  id: string;
  name: string;
  aliases: string[];
  chapters: Record<string, Record<string, string>>;
}

export const workspace = pgTable('workspace', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  defaultTheme: text('default_theme').notNull().default('dark'),
  allowRemoteControl: boolean('allow_remote_control').notNull().default(true),
  stageViewEnabled: boolean('stage_view_enabled').notNull().default(true),
  sessionNote: text('session_note').notNull().default(''),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    username: text('username').unique(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    role: text('role').notNull().default('viewer'),
    locale: text('locale').notNull().default('it'),
    workspaceId: text('workspace_id').references(() => workspace.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [index('user_workspace_id_idx').on(table.workspaceId)],
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [index('account_user_id_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

export const shareGroup = pgTable('share_group', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const shareGroupMember = pgTable(
  'share_group_member',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => shareGroup.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    verifiedByUserId: text('verified_by_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    joinedAt: timestamp('joined_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('share_group_member_group_workspace_uidx').on(table.groupId, table.workspaceId),
    index('share_group_member_workspace_id_idx').on(table.workspaceId),
  ],
);

export const song = pgTable(
  'song',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    author: text('author').notNull().default(''),
    language: text('language').notNull().default('it'),
    musicalKey: text('musical_key').notNull().default(''),
    copyright: text('copyright').notNull().default(''),
    ccliNumber: text('ccli_number').notNull().default(''),
    notes: text('notes').notNull().default(''),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    sections: jsonb('sections').$type<SongSection[]>().notNull().default([]),
    defaultOrder: jsonb('default_order').$type<string[]>().notNull().default([]),
    themeId: text('theme_id'),
    backgroundVideoId: text('background_video_id'),
    backgroundVideoUrl: text('background_video_url'),
    layout: jsonb('layout').$type<SlideLayoutConfig>(),
    searchText: text('search_text').notNull().default(''),
    archived: boolean('archived').notNull().default(false),
    version: integer('version').notNull().default(1),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('song_workspace_id_idx').on(table.workspaceId),
    index('song_workspace_archived_idx').on(table.workspaceId, table.archived),
  ],
);

export const schedule = pgTable(
  'schedule',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    serviceDate: text('service_date').notNull().default(''),
    notes: text('notes').notNull().default(''),
    items: jsonb('items').$type<ScheduleItem[]>().notNull().default([]),
    archived: boolean('archived').notNull().default(false),
    version: integer('version').notNull().default(1),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('schedule_workspace_id_idx').on(table.workspaceId),
    index('schedule_workspace_archived_idx').on(table.workspaceId, table.archived),
  ],
);

export const theme = pgTable(
  'theme',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    mainStyle: jsonb('main_style').$type<ThemeOutputStyle>().notNull(),
    stageStyle: jsonb('stage_style').$type<ThemeOutputStyle>().notNull(),
    version: integer('version').notNull().default(1),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    index('theme_workspace_id_idx').on(table.workspaceId),
    index('theme_workspace_default_idx').on(table.workspaceId, table.isDefault),
  ],
);

export const bibleTranslation = pgTable(
  'bible_translation',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    language: text('language').notNull().default('it'),
    books: jsonb('books').$type<StoredBibleBook[]>().notNull().default([]),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [index('bible_translation_workspace_id_idx').on(table.workspaceId)],
);

export const mediaAsset = pgTable(
  'media_asset',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspace.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    fileName: text('file_name').notNull(),
    storageKey: text('storage_key').notNull().unique(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width').notNull().default(0),
    height: integer('height').notNull().default(0),
    fitMode: text('fit_mode').$type<ImageFitMode>().notNull().default('contain'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [index('media_asset_workspace_id_idx').on(table.workspaceId)],
);

export const liveState = pgTable('live_state', {
  workspaceId: text('workspace_id')
    .primaryKey()
    .references(() => workspace.id, { onDelete: 'cascade' }),
  snapshot: jsonb('snapshot').$type<LiveStateSnapshot>().notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const authSchema = {
  user,
  session,
  account,
  verification,
};
