#!/usr/bin/env node
/**
 * ORBIT Owner CLI — Grant, list, or revoke complimentary Pro / Plus plans without payment.
 *
 * Usage:
 *   node scripts/grant-plan.mjs --email user@example.com --plan pro --duration lifetime --note "Founding user"
 *   node scripts/grant-plan.mjs --email user@example.com --plan plus --duration 90d --note "Beta tester"
 *   node scripts/grant-plan.mjs --email user@example.com --revoke
 *   node scripts/grant-plan.mjs --list
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from the environment or `.env.local`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const args = { list: false, revoke: false, plan: 'pro', duration: 'lifetime', note: '', email: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--list') args.list = true;
    else if (arg === '--revoke') args.revoke = true;
    else if (arg === '--email') args.email = (argv[++i] ?? '').trim().toLowerCase();
    else if (arg === '--plan') args.plan = (argv[++i] ?? 'pro').trim().toLowerCase();
    else if (arg === '--duration') args.duration = (argv[++i] ?? 'lifetime').trim().toLowerCase();
    else if (arg === '--note') args.note = (argv[++i] ?? '').trim();
    else if (arg === '--help' || arg === '-h') args.help = true;
  }
  return args;
}

function computeEndIso(duration, now) {
  const daysByDuration = { lifetime: null, '30d': 30, '90d': 90, '1y': 365 };
  if (!(duration in daysByDuration)) {
    throw new Error(`Invalid --duration "${duration}". Use: lifetime, 30d, 90d, or 1y.`);
  }
  const days = daysByDuration[duration];
  if (days === null) return null;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

async function findUserByEmail(admin, email) {
  const perPage = 200;
  for (let page = 1; page <= 25; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data?.users ?? [];
    const found = users.find((u) => (u.email ?? '').trim().toLowerCase() === email);
    if (found) return found;
    if (users.length < perPage) break;
  }
  return null;
}

function printHelp() {
  console.log(`ORBIT Owner Complimentary Plan CLI

Examples:
  node scripts/grant-plan.mjs --email friend@gmail.com --plan pro --duration lifetime --note "Family"
  node scripts/grant-plan.mjs --email tester@gmail.com --plan plus --duration 30d
  node scripts/grant-plan.mjs --email friend@gmail.com --revoke
  node scripts/grant-plan.mjs --list
`);
}

async function main() {
  loadEnvFile(path.resolve(process.cwd(), '.env.local'));
  const args = parseArgs(process.argv.slice(2));

  if (args.help || (!args.list && !args.email)) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!url || !secretKey || url.includes('YOUR_PROJECT_REF') || secretKey.includes('REPLACE_ME')) {
    console.error('ERROR: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local.');
    process.exit(1);
  }

  const admin = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (args.list) {
    const { data, error } = await admin
      .from('subscriptions')
      .select('id, user_id, plan_id, status, current_period_end, metadata, updated_at')
      .eq('provider', 'manual')
      .order('updated_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    if (!data || data.length === 0) {
      console.log('No complimentary (manual) plan grants found.');
      return;
    }
    console.table(
      data.map((row) => ({
        email: row.metadata?.recipient_email ?? row.user_id,
        plan: row.plan_id,
        status: row.status,
        expires: row.current_period_end ? row.current_period_end.slice(0, 10) : 'lifetime',
        note: row.metadata?.reason ?? '',
      })),
    );
    return;
  }

  const user = await findUserByEmail(admin, args.email);
  if (!user) {
    console.error(`ERROR: No ORBIT account found for "${args.email}". Ask them to sign up first.`);
    process.exit(1);
  }

  const { data: subs, error: subsErr } = await admin
    .from('subscriptions')
    .select('id, plan_id, status, provider, created_at, metadata')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(10);
  if (subsErr) throw subsErr;

  const latest = subs?.[0] ?? null;
  const active =
    (subs ?? []).find((s) => ['pending', 'trialing', 'active', 'past_due'].includes(s.status)) ?? null;

  if (args.revoke) {
    if (!active || active.provider !== 'manual') {
      console.error(`ERROR: No active complimentary (manual) grant found for ${args.email}.`);
      process.exit(1);
    }
    const nowIso = new Date().toISOString();
    const { error: revErr } = await admin
      .from('subscriptions')
      .update({
        status: 'cancelled',
        cancel_at_period_end: false,
        cancelled_at: nowIso,
        current_period_end: nowIso,
        metadata: {
          ...(active.metadata ?? {}),
          revoked_by_email: 'owner-cli',
          revoked_at: nowIso,
        },
      })
      .eq('id', active.id)
      .eq('provider', 'manual');
    if (revErr) throw revErr;
    console.log(`REVOKED: ${args.email} has been returned to the Free plan (all user data preserved).`);
    return;
  }

  if (args.plan !== 'plus' && args.plan !== 'pro') {
    console.error(`ERROR: Invalid --plan "${args.plan}". Use "pro" or "plus".`);
    process.exit(1);
  }

  if (active && active.provider !== 'manual' && ['active', 'trialing', 'past_due'].includes(active.status)) {
    console.error(
      `ERROR: ${args.email} already has an active paid ${active.provider} subscription (${active.plan_id}). Ask them to cancel paid billing first.`,
    );
    process.exit(1);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const periodEndIso = computeEndIso(args.duration, now);
  const metadata = {
    grant_type: 'complimentary',
    granted_by_email: 'owner-cli',
    recipient_email: args.email,
    duration: args.duration,
    reason: args.note || null,
    granted_at: nowIso,
  };

  if (active && active.provider === 'manual' && latest?.id === active.id) {
    const { error: updErr } = await admin
      .from('subscriptions')
      .update({
        plan_id: args.plan,
        status: 'active',
        current_period_start: nowIso,
        current_period_end: periodEndIso,
        cancel_at_period_end: false,
        cancelled_at: null,
        metadata,
      })
      .eq('id', active.id);
    if (updErr) throw updErr;
    console.log(
      `UPDATED: ${args.email} -> ${args.plan.toUpperCase()} (${periodEndIso ? `until ${periodEndIso.slice(0, 10)}` : 'lifetime'}).`,
    );
    return;
  }

  if (active) {
    const { error: expErr } = await admin
      .from('subscriptions')
      .update({ status: 'expired', cancel_at_period_end: false })
      .eq('id', active.id);
    if (expErr) throw expErr;
  }

  const { error: insErr } = await admin.from('subscriptions').insert({
    user_id: user.id,
    plan_id: args.plan,
    status: 'active',
    provider: 'manual',
    provider_subscription_id: `manual_${crypto.randomUUID()}`,
    current_period_start: nowIso,
    current_period_end: periodEndIso,
    cancel_at_period_end: false,
    cancelled_at: null,
    metadata,
  });
  if (insErr) throw insErr;

  console.log(
    `GRANTED: ${args.email} -> ${args.plan.toUpperCase()} (${periodEndIso ? `until ${periodEndIso.slice(0, 10)}` : 'lifetime'}).`,
  );
}

main().catch((err) => {
  console.error('FAILED:', err?.message ?? err);
  process.exit(1);
});

