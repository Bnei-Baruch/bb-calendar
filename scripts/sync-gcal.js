/**
 * Bulk-sync existing DB events to Google Calendars.
 * Syncs parent recurring events (with RRULE) and non-recurring events.
 * Child occurrence rows are skipped — covered by the parent's RRULE.
 *
 * Usage:
 *   DRY_RUN=true node scripts/sync-gcal.js    # preview
 *   node scripts/sync-gcal.js                  # apply
 *   FORCE=true node scripts/sync-gcal.js       # re-sync already-synced events too
 */

import pg from 'pg';
import { gcalCreate, gcalUpdate } from '../server/gcal.js';
import { foldsDetails, isInside } from '../server/sessionDetails.js';

const { Pool, types } = pg;
types.setTypeParser(1082, v => v);

const DRY_RUN = process.env.DRY_RUN !== 'false';
const FORCE   = process.env.FORCE === 'true';
const DELAY_MS = 300; // sequential, ~3 events/sec → ~12 API calls/sec, well under quota

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://bb_calendar:changeme@127.0.0.1:5432/bb_calendar',
});

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  console.log(`\n=== GCal Bulk Sync ===`);
  console.log(`Mode:  ${DRY_RUN ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Force: ${FORCE ? 'yes (re-sync all)' : 'no (skip already synced)'}\n`);

  // Only sync parents and non-recurring events (not child rows)
  const condition = FORCE
    ? `(recurrence_id IS NULL OR id = recurrence_id) AND private = FALSE`
    : `(recurrence_id IS NULL OR id = recurrence_id) AND private = FALSE AND gcal_event_ids IS NULL`;

  const { rows: candidates } = await pool.query(
    `SELECT * FROM events WHERE ${condition} ORDER BY date`
  );

  // Details of a longer event in the same convention are not calendar entries of their own
  const { rows: sessions } = await pool.query('SELECT * FROM events WHERE parent_id IS NOT NULL');
  const toSession = r => ({
    id: r.id, date: r.date.slice(0, 10), parentId: r.parent_id, scope: r.scope || undefined,
    startTime: r.start_time, endTime: r.end_time,
  });
  const rows = candidates.filter(r => !foldsDetails(r.parent_id)
    || !sessions.some(s => s.parent_id === r.parent_id && isInside(toSession(r), toSession(s))));

  console.log(`Events to sync: ${rows.length}`);
  if (DRY_RUN) {
    const recurring    = rows.filter(r => r.recurrence_id);
    const nonRecurring = rows.filter(r => !r.recurrence_id);
    console.log(`  Recurring series (parents): ${recurring.length}`);
    console.log(`  Non-recurring events:       ${nonRecurring.length}\n`);

    if (recurring.length) {
      console.log('Recurring series:');
      for (const r of recurring) {
        const title = r.titles?.he || r.titles?.en || Object.values(r.titles || {})[0] || '(no title)';
        const days  = r.recurrence_days ? ` [${r.recurrence_days}]` : '';
        const synced = r.gcal_event_ids ? ' ✓synced' : '';
        console.log(`  ${r.id}  ${r.date?.slice(0,10)}  ${r.recurrence}${days} → ${r.recurrence_end?.slice(0,10) || '?'}  "${title}"${synced}`);
      }
      console.log('');
    }

    if (nonRecurring.length) {
      console.log('Non-recurring events:');
      for (const r of nonRecurring) {
        const title = r.titles?.he || r.titles?.en || Object.values(r.titles || {})[0] || '(no title)';
        const synced = r.gcal_event_ids ? ' ✓synced' : '';
        console.log(`  ${r.id}  ${r.date?.slice(0,10)}  "${title}"${synced}`);
      }
      console.log('');
    }

    console.log('Dry run done. Set DRY_RUN=false to apply.\n');
    await pool.end();
    return;
  }

  let created = 0, updated = 0, failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const event = {
      id: row.id,
      type: row.type,
      date: row.date.slice(0, 10),
      endDate: row.end_date ? row.end_date.slice(0, 10) : undefined,
      startTime: row.start_time,
      endTime: row.end_time,
      title: row.titles,
      description: row.descriptions || undefined,
      private: row.private,
      recurrence: row.recurrence || undefined,
      recurrenceEnd: row.recurrence_end ? row.recurrence_end.slice(0, 10) : undefined,
      recurrenceId: row.recurrence_id || undefined,
      recurrenceDays: row.recurrence_days || undefined,
      gcalEventIds: row.gcal_event_ids || undefined,
    };
    try {
      let ids;
      if (FORCE && event.gcalEventIds) {
        ids = await gcalUpdate(event, event.gcalEventIds);
      } else {
        ids = await gcalCreate(event);
      }
      if (ids) {
        const langs = Object.keys(ids);
        if (FORCE && event.gcalEventIds) { updated++; } else { created++; }
        await pool.query('UPDATE events SET gcal_event_ids=$1 WHERE id=$2', [ids, event.id]);
        console.log(`  [ok] ${event.id}  ${event.date}  "${event.title?.he || event.title?.en}"  langs:${langs.join(',')}`);
      } else {
        failed++;
        console.log(`  [skip] ${event.id}  "${event.title?.he || event.title?.en}"  (no langs synced)`);
      }
    } catch (err) {
      console.error(`  [failed] ${event.id} "${event.title?.he}": ${err.message}`);
      failed++;
    }
    if ((i + 1) % 10 === 0) console.log(`  --- ${i + 1}/${rows.length} ---`);
    await sleep(DELAY_MS);
  }

  console.log(`\nDone. Created: ${created}, Updated: ${updated}, Failed: ${failed}\n`);
  await pool.end();
}

main().catch(err => { console.error(err); process.exit(1); });
