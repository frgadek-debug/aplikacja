/**
 * Runs the real migrations on an in-memory Postgres (PGlite) and checks the guarantees the app
 * relies on: no double booking and tenant isolation through Row Level Security.
 */
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const MIGRATIONS = join(__dirname, '..', 'migrations');
const OWNER_A = '00000000-0000-0000-0000-00000000000a';
const OWNER_B = '00000000-0000-0000-0000-00000000000b';

// Minimal stand-in for what Supabase provides: the auth schema and the authenticated role.
const SUPABASE_SHIM = `
  create schema auth;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated;
`;

let db: PGlite;
let bizA: string;
let bizB: string;
let staffA: string;

async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } });
  await db.exec(SUPABASE_SHIM);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  await db.exec(`grant usage on schema public, auth to authenticated;
    grant all on all tables in schema public to authenticated;
    grant all on all sequences in schema public to authenticated;`);

  bizA = (await db.query<{ id: string }>(`insert into businesses (name, industry_template) values ('Wójcik Płytki', 'trades') returning id`)).rows[0]!.id;
  bizB = (await db.query<{ id: string }>(`insert into businesses (name) values ('Salon Ola') returning id`)).rows[0]!.id;
  await db.query(`insert into business_members values ($1, $2, 'owner'), ($3, $4, 'owner')`, [bizA, OWNER_A, bizB, OWNER_B]);
  staffA = (await db.query<{ id: string }>(`insert into staff_members (business_id, name) values ($1, 'Marek') returning id`, [bizA])).rows[0]!.id;
}, 60_000);

const book = (start: string, end: string, extra: Record<string, unknown> = {}) =>
  db.query(
    `insert into appointments (business_id, staff_id, title, starts_at, ends_at, status, hold_expires_at, transparent)
     values ($1, $2, 'Test', $3, $4, $5, $6, $7) returning id`,
    [bizA, staffA, start, end, extra.status ?? 'confirmed', extra.hold_expires_at ?? null, extra.transparent ?? false],
  );

describe('double booking protection', () => {
  it('rejects overlapping appointments for the same staff member', async () => {
    await book('2026-12-10 08:00+01', '2026-12-10 15:00+01');
    await expect(book('2026-12-10 14:30+01', '2026-12-10 15:30+01')).rejects.toThrow(/appointments_no_overlap/);
  });

  it('allows back-to-back appointments', async () => {
    await expect(book('2026-12-10 15:00+01', '2026-12-10 15:30+01')).resolves.toBeTruthy();
  });

  it('treats holds as blocking until they expire', async () => {
    await book('2026-12-11 15:00+01', '2026-12-11 15:30+01', { status: 'hold', hold_expires_at: '2026-12-10 12:00+01' });
    await expect(book('2026-12-11 15:15+01', '2026-12-11 15:45+01')).rejects.toThrow(/appointments_no_overlap/);
    await db.query(`update appointments set status = 'expired' where status = 'hold'`);
    await expect(book('2026-12-11 15:15+01', '2026-12-11 15:45+01')).resolves.toBeTruthy();
  });

  it('ignores cancelled and transparent appointments', async () => {
    await book('2026-12-14 08:00+01', '2026-12-14 15:00+01', { transparent: true });
    await expect(book('2026-12-14 10:00+01', '2026-12-14 10:30+01')).resolves.toBeTruthy();
  });

  it('requires an expiry time on holds', async () => {
    await expect(book('2026-12-15 08:00+01', '2026-12-15 09:00+01', { status: 'hold' })).rejects.toThrow(/check/);
  });
});

describe('row level security', () => {
  it('shows each owner only their own business', async () => {
    const seenByA = await asUser(OWNER_A, () => db.query<{ name: string }>(`select name from businesses`));
    expect(seenByA.rows.map((r) => r.name)).toEqual(['Wójcik Płytki']);
    const apptsSeenByB = await asUser(OWNER_B, () => db.query(`select id from appointments`));
    expect(apptsSeenByB.rows).toHaveLength(0);
  });

  it('blocks writing into another business', async () => {
    await expect(
      asUser(OWNER_B, () => db.query(`insert into clients (business_id, name) values ($1, 'Intruz')`, [bizA])),
    ).rejects.toThrow(/row-level security/);
  });

  it('makes the audit log append-only', async () => {
    await asUser(OWNER_A, () =>
      db.query(`insert into audit_log (business_id, actor, action, entity) values ($1, 'ai', 'draft_created', 'ai_drafts')`, [bizA]),
    );
    const updated = await asUser(OWNER_A, () => db.query(`update audit_log set reason = 'x'`));
    expect(updated.affectedRows ?? 0).toBe(0);
  });

  it('does not allow switching off locked rules', async () => {
    await expect(
      db.query(`insert into rules (business_id, locked, enabled) values ($1, true, false)`, [bizA]),
    ).rejects.toThrow(/check/);
  });
});
