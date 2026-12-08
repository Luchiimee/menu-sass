// Verificación de lib/planProration.ts. Sin red.
//   node scripts/check-plan-proration.mjs   (Node >= 22.18 / 24: importa .ts directo)
import { quotePlanChange, classifyChargeFailure, prorateReference, PRORATE_FREE_DAYS } from '../lib/planProration.ts';

let failures = 0;
function check(name, cond) { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failures++; }
const NOW = new Date('2026-12-10T15:00:00Z');
const inDays = (n) => new Date(NOW.getTime() + n * 86400000).toISOString();

console.log('quotePlanChange');
check('límite 5 días', PRORATE_FREE_DAYS === 5);
{ const q = quotePlanChange({ currentPrice: 20000, newPrice: 29500, renewal: inDays(25), now: NOW });
  check('sube con 25 días: cobra 25/30 de 9500', q.reason === 'upgrade_charge' && q.amountToday === Math.round(25 / 30 * 9500) && q.daysRemaining === 25); }
{ const q = quotePlanChange({ currentPrice: 20000, newPrice: 29500, renewal: inDays(6), now: NOW });
  check('sube con 6 días: cobra', q.reason === 'upgrade_charge' && q.amountToday === Math.round(6 / 30 * 9500)); }
{ const q = quotePlanChange({ currentPrice: 20000, newPrice: 29500, renewal: inDays(5), now: NOW });
  check('sube con 5 días: no cobra', q.reason === 'near_renewal' && q.amountToday === 0); }
{ const q = quotePlanChange({ currentPrice: 20000, newPrice: 29500, renewal: inDays(1), now: NOW });
  check('sube con 1 día: no cobra', q.amountToday === 0); }
{ const q = quotePlanChange({ currentPrice: 29500, newPrice: 20000, renewal: inDays(20), now: NOW });
  check('baja: no cobra', q.reason === 'downgrade' && q.amountToday === 0 && !q.isUpgrade); }
{ const q = quotePlanChange({ currentPrice: 20000, newPrice: 29500, renewal: null, now: NOW });
  check('sin fecha de cobro: no cobra', q.reason === 'no_renewal' && q.amountToday === 0); }
{ const q = quotePlanChange({ currentPrice: 20000, newPrice: 47000, renewal: inDays(45), now: NOW });
  check('nunca cobra más que la diferencia', q.amountToday === 27000); }
{ const q = quotePlanChange({ currentPrice: 20000, newPrice: 20000, renewal: inDays(10), now: NOW });
  check('mismo precio', q.reason === 'same_plan' && q.amountToday === 0); }

console.log('classifyChargeFailure');
check('cc_rejected → tarjeta', classifyChargeFailure('rejected', 'cc_rejected_insufficient_amount') === 'card');
check('CC_VAL → tarjeta', classifyChargeFailure('rejected', 'CC_VAL_433') === 'card');
check('rechazo sin motivo de banco → nuestro', classifyChargeFailure('rejected', 'Pago rechazado: status=undefined') === 'ours');
check('error → nuestro', classifyChargeFailure('error', 'fetch failed') === 'ours');

console.log('prorateReference');
check('estable por día', prorateReference('r1', 'go', inDays(10)) === prorateReference('r1', 'go', new Date(inDays(10)).toISOString()));
check('formato', prorateReference('r1', 'go', '2026-12-19T14:39:04Z') === 'prorate-r1-go-2026-12-19');

if (failures) { console.error(`\n${failures} fallas`); process.exit(1); }
console.log('\nTodo ok');
