// Verificación de lib/posCart.ts (punto de venta de mostrador).   node scripts/check-pos-cart.mjs
import { addLine, changeQty, ticketTotal, changeDue, quickPayAmounts, toOrderItems } from '../lib/posCart.ts';
let failures = 0;
const check = (n, c) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}`); if (!c) failures++; };

let t = addLine([], 'a', 'Doble cheddar', 13000);
t = addLine(t, 'a', 'Doble cheddar', 13000);
t = addLine(t, 'b', 'Coca', 2500);
check('mismo producto suma cantidad', t.length === 2 && t[0].quantity === 2);
check('total 13000×2 + 2500 = 28500', ticketTotal(t) === 28500);
t = changeQty(t, t[1].key, -1);
check('bajar a 0 saca el renglón', t.length === 1);
check('vuelto: paga 30000 por 26000 → 4000', changeDue(26000, 30000) === 4000);
check('vuelto: paga menos → negativo', changeDue(26000, 20000) === -6000);
check('vuelto: sin monto → null', changeDue(26000, null) === null);
const q = quickPayAmounts(26300);
check('billetes rápidos: incluye el total y montos redondos mayores', q[0] === 26300 && q.includes(27000) && q.every((n) => n >= 26300));
const items = toOrderItems(addLine(addLine([], 'p-2', 'Mix (1 KG)', 12000), 'q', 'Agua', 1000));
check('items con uniqueId único y extrasList', items.length === 2 && items[0].uniqueId !== items[1].uniqueId && Array.isArray(items[0].extrasList));
// Adicionales: suman por unidad, y la misma combinación se agrupa
const med = { id: 'x1', name: 'Medallón', price: 2000, quantity: 2 };
let e = addLine([], 'h', 'Cheddar', 9000, [med]);
e = addLine(e, 'h', 'Cheddar', 9000, [{ ...med }]);
e = addLine(e, 'h', 'Cheddar', 9000);
check('adicionales: misma combinación agrupa, sin adicional va aparte', e.length === 2 && e[0].quantity === 2 && e[1].quantity === 1);
check('adicionales: total (9000+2×2000)×2 + 9000 = 35000', ticketTotal(e) === 35000);
const ei = toOrderItems(e);
check('adicionales: extrasList con cantidad por unidad', ei[0].extrasList.length === 1 && ei[0].extrasList[0].quantity === 2 && ei[0].extrasList[0].price === 2000 && ei[1].extrasList.length === 0);
check('adicionales: cantidad 0 no se guarda', addLine([], 'h', 'C', 100, [{ ...med, quantity: 0 }])[0].extras.length === 0);
if (failures) { console.error(`\n${failures} FALLA(s)`); process.exit(1); }
console.log('\nTodos los casos OK');
