import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, expect, it } from 'vitest';
import { createDatabase } from './client.js';

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

it.each(['missing', 'empty', 'missing-sql'] as const)(
  'rejects a %s migration bundle before opening a database connection',
  async (kind) => {
    const root = await mkdtemp(join(tmpdir(), 'cuelia-migrations-'));
    directories.push(root);
    const folder = join(root, 'drizzle');
    if (kind !== 'missing') {
      await mkdir(join(folder, 'meta'), { recursive: true });
      await writeFile(join(folder, 'meta/_journal.json'), JSON.stringify({
        version: '7', dialect: 'postgresql',
        entries: kind === 'empty' ? [] : [{ idx: 0, version: '7', when: 1, tag: '0000_missing', breakpoints: true }],
      }));
    }
    const database = createDatabase('postgres://unused:unused@127.0.0.1:1/unused');
    try {
      await expect(database.runMigrations(folder)).rejects.toThrow(
        kind === 'empty' ? /at least one database migration/ : /journal|file|migration/i,
      );
    } finally {
      await database.close();
    }
  },
);
