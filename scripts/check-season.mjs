// node scripts/check-season.mjs
import { activeSeason, suggestedUntil } from '../lib/season.ts';
let f = 0; const check = (n, c) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}`); if (!c) f++; };
const now = new Date('2026-12-09T15:00:00Z');
check('sin temática', activeSeason({}, now) === null);
check('vigente sin fecha', activeSeason({ season_theme: 'navidad' }, now) === 'navidad');
check('vencida', activeSeason({ season_theme: 'navidad', season_until: '2026-12-01T00:00:00-03:00' }, now) === null);
check('vigente con fecha', activeSeason({ season_theme: 'halloween', season_until: '2027-11-02T00:00:00-03:00' }, now) === 'halloween');
check('inválida', activeSeason({ season_theme: 'pascua' }, now) === null);
check('navidad → 7/1/2027', suggestedUntil('navidad', now).startsWith('2027-01-07'));
check('año nuevo → 3/1/2027', suggestedUntil('anionuevo', now).startsWith('2027-01-03'));
check('halloween en dic → 2/11/2027', suggestedUntil('halloween', now).startsWith('2027-11-02'));
check('halloween en oct → 2/11 del año', suggestedUntil('halloween', new Date('2026-10-10T12:00:00Z')).startsWith('2026-11-02'));
if (f) { console.error(f + ' fallas'); process.exit(1); } console.log('Todo ok');
