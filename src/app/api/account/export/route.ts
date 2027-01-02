import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { buildZipArchive, type ZipInputFile } from '@/lib/utils/zip';
import { formatJournalEntryMarkdown } from '@/features/journal/domain/journal';

/**
 * Full Account Data Export (AUTH-08, ADR-08 Phase 4 slice).
 * Packages all user-owned structured records + Markdown notes/journal + Vault document manifest
 * into a standard ZIP archive uploaded to the private `exports` bucket (24h expiry, 15-min signed URLs).
 */
export async function POST() {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!ctx.consentsComplete) {
    return NextResponse.json({ error: 'Onboarding consent required.' }, { status: 403 });
  }

  try {
    await enforceRateLimit({
      key: `account.export:${ctx.user.id}`,
      max: 3,
      windowSec: 3600,
    });
  } catch {
    return NextResponse.json(
      { error: 'Export limit reached (3 exports per hour). Please wait before generating another archive.' },
      { status: 429 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const jobId = crypto.randomUUID();
  const stamp = todayLocal(ctx.profile.timezone);
  const storagePath = `${ctx.user.id}/${jobId}/orbit-export-${stamp}.zip`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  // Create processing job row (RLS select-only for authenticated, written via service role)
  await admin.from('export_jobs').insert({
    id: jobId,
    user_id: ctx.user.id,
    status: 'processing',
    expires_at: expiresAt,
  });

  try {
    // Query all user-owned data strictly via user-scoped RLS client
    const [
      accounts,
      categories,
      transactions,
      transfers,
      budgets,
      budgetLines,
      savingsGoals,
      savingsContribs,
      loans,
      loanPayments,
      recurringRules,
      tasks,
      subtasks,
      events,
      habits,
      habitLogs,
      goals,
      goalMilestones,
      notes,
      noteFolders,
      documents,
      docFolders,
      skills,
      skillLogs,
      projects,
      projectMilestones,
      certifications,
      interviews,
      journalEntries,
      financePeople,
      peopleMoneyEntries,
    ] = await Promise.all([
      supabase.from('finance_accounts').select('*'),
      supabase.from('finance_categories').select('*'),
      supabase.from('transactions').select('*').order('transaction_date', { ascending: false }).limit(20000),
      supabase.from('account_transfers').select('*').limit(10000),
      supabase.from('budgets').select('*'),
      supabase.from('budget_lines').select('*'),
      supabase.from('savings_goals').select('*'),
      supabase.from('savings_contributions').select('*'),
      supabase.from('loans').select('*'),
      supabase.from('loan_payments').select('*'),
      supabase.from('recurring_transaction_rules').select('*'),
      supabase.from('tasks').select('*').limit(10000),
      supabase.from('subtasks').select('*').limit(20000),
      supabase.from('calendar_events').select('*'),
      supabase.from('habits').select('*'),
      supabase.from('habit_logs').select('*').limit(20000),
      supabase.from('goals').select('*'),
      supabase.from('goal_milestones').select('*'),
      supabase.from('notes').select('*'),
      supabase.from('note_folders').select('*'),
      supabase.from('documents').select('id, name, kind, mime_type, size_bytes, sha256, tags, folder_id, created_at, updated_at').eq('status', 'ready'),
      supabase.from('document_folders').select('*'),
      supabase.from('skills').select('*'),
      supabase.from('skill_logs').select('*'),
      supabase.from('projects').select('*'),
      supabase.from('project_milestones').select('*'),
      supabase.from('certifications').select('*'),
      supabase.from('interview_records').select('*'),
      supabase.from('journal_entries').select('*').order('entry_date', { ascending: false }),
      supabase.from('finance_people').select('*'),
      supabase.from('people_money_entries').select('*').order('entry_date', { ascending: false }).limit(20000),
    ]);

    const files: ZipInputFile[] = [];
    const exportedAt = new Date().toISOString();

    files.push({
      name: 'README.txt',
      content: [
        'ORBIT — Full Personal Data Export',
        `Generated: ${exportedAt}`,
        '',
        'Contents:',
        '- data/profile-and-settings.json',
        '- data/finance.json',
        '- data/planner-and-growth.json',
        '- data/career.json',
        '- data/vault-documents-manifest.json (original binary Vault files can be downloaded individually from /vault/documents)',
        '- notes/*.md',
        '- journal/*.md + data/journal.json',
      ].join('\n'),
    });

    files.push({
      name: 'data/profile-and-settings.json',
      content: JSON.stringify(
        {
          exportedAt,
          profile: ctx.profile,
          settings: ctx.settings,
        },
        null,
        2,
      ),
    });

    files.push({
      name: 'data/finance.json',
      content: JSON.stringify(
        {
          accounts: accounts.data ?? [],
          categories: categories.data ?? [],
          transactions: transactions.data ?? [],
          transfers: transfers.data ?? [],
          budgets: budgets.data ?? [],
          budgetLines: budgetLines.data ?? [],
          savingsGoals: savingsGoals.data ?? [],
          savingsContributions: savingsContribs.data ?? [],
          loans: loans.data ?? [],
          loanPayments: loanPayments.data ?? [],
          recurringRules: recurringRules.data ?? [],
          people: financePeople.data ?? [],
          peopleMoneyEntries: peopleMoneyEntries.data ?? [],
        },
        null,
        2,
      ),
    });

    files.push({
      name: 'data/planner-and-growth.json',
      content: JSON.stringify(
        {
          tasks: tasks.data ?? [],
          subtasks: subtasks.data ?? [],
          calendarEvents: events.data ?? [],
          habits: habits.data ?? [],
          habitLogs: habitLogs.data ?? [],
          goals: goals.data ?? [],
          goalMilestones: goalMilestones.data ?? [],
        },
        null,
        2,
      ),
    });

    files.push({
      name: 'data/career.json',
      content: JSON.stringify(
        {
          skills: skills.data ?? [],
          skillLogs: skillLogs.data ?? [],
          projects: projects.data ?? [],
          projectMilestones: projectMilestones.data ?? [],
          certifications: certifications.data ?? [],
          interviews: interviews.data ?? [],
        },
        null,
        2,
      ),
    });

    files.push({
      name: 'data/vault-documents-manifest.json',
      content: JSON.stringify(
        {
          noteFolders: noteFolders.data ?? [],
          documentFolders: docFolders.data ?? [],
          documents: (documents.data ?? []).map((d) => ({
            ...d,
            downloadPath: `/api/vault/documents/${d.id}/download`,
          })),
        },
        null,
        2,
      ),
    });

    for (const note of notes.data ?? []) {
      const slug = (note.title || 'untitled')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
      files.push({
        name: `notes/${slug || note.id.slice(0, 8)}.md`,
        content: `# ${note.title || 'Untitled Note'}\n\n${note.content_md}\n`,
      });
    }

    const journalRows = journalEntries.data ?? [];
    files.push({
      name: 'data/journal.json',
      content: JSON.stringify(journalRows, null, 2),
    });
    for (const entry of journalRows) {
      files.push({
        name: `journal/${entry.entry_date}-${entry.id.slice(0, 8)}.md`,
        content: formatJournalEntryMarkdown({
          id: entry.id,
          entryDate: entry.entry_date,
          title: entry.title,
          contentMd: entry.content_md,
          mood: entry.mood,
          tags: entry.tags ?? [],
          isFavorite: entry.is_favorite,
          createdAt: entry.created_at,
          updatedAt: entry.updated_at,
        }),
      });
    }

    const zipBytes = buildZipArchive(files);

    const { error: uploadErr } = await admin.storage
      .from('exports')
      .upload(storagePath, Buffer.from(zipBytes), {
        contentType: 'application/zip',
        upsert: true,
      });

    if (uploadErr) {
      await admin
        .from('export_jobs')
        .update({ status: 'failed', error_code: 'STORAGE_UPLOAD_FAILED' })
        .eq('id', jobId);
      return NextResponse.json(
        { error: 'Unable to upload export archive to private exports bucket.' },
        { status: 500 },
      );
    }

    await admin
      .from('export_jobs')
      .update({
        status: 'ready',
        storage_path: storagePath,
        file_size_bytes: zipBytes.byteLength,
      })
      .eq('id', jobId);

    return NextResponse.json({
      jobId,
      status: 'ready',
      fileSizeBytes: zipBytes.byteLength,
      expiresAt,
      downloadUrl: `/api/account/export/${jobId}`,
    });
  } catch {
    await admin
      .from('export_jobs')
      .update({ status: 'failed', error_code: 'EXPORT_BUILD_FAILED' })
      .eq('id', jobId);
    return NextResponse.json({ error: 'Data export failed. Please try again.' }, { status: 500 });
  }
}
