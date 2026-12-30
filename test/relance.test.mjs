import test from 'node:test';
import assert from 'node:assert/strict';
import { faite } from '../relance.mjs';
const p = (event, createdAt, status = 'completed', conclusion = 'success') => ({ event, createdAt, status, conclusion });
test('relance : seulement si aucun passage du jour n’a lu les portails', () => {
  const j = '2026-12-31';
  assert(!faite([p('push', '2026-12-31T05:00:00Z'), p('schedule', '2026-12-30T04:40:00Z'), p('schedule', '2026-12-31T04:40:00Z', 'completed', 'failure')], j));
  assert(faite([p('schedule', '2026-12-31T04:40:00Z')], j)); assert(faite([p('workflow_dispatch', '2026-12-31T06:00:00Z', 'in_progress', '')], j));
});
