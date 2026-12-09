// Verificación de lib/bioTemplates.ts. Sin red.  node scripts/check-bio-templates.mjs
import { BIO_TEMPLATES, bioTemplateById, isMenuLink, withMenuLinkSynced } from '../lib/bioTemplates.ts';
let failures = 0;
function check(name, cond) { console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failures++; }
check('ids únicos', new Set(BIO_TEMPLATES.map((t) => t.id)).size === BIO_TEMPLATES.length);
check('desconocido → modern', bioTemplateById('x').id === 'bio-modern');
check('menú viejo por texto', isMenuLink({ label: '📖 Ver Menú Digital', url: 'https://snappy.uno/viejo' }));
check('menú con kind', isMenuLink({ kind: 'menu', label: 'Carta', url: 'https://snappy.uno/x' }));
check('instagram no es menú', !isMenuLink({ label: 'Instagram', url: 'https://instagram.com/x' }));
check('"menú" a otra web no', !isMenuLink({ label: 'Menú del día', url: 'https://otra.com/menu' }));
const out = withMenuLinkSynced([{ label: '📖 Ver Menú Digital', url: 'https://snappy.uno/viejo' }, { label: 'WhatsApp', url: '11' }], 'nuevo');
check('sincroniza al slug actual', out[0].url === 'https://snappy.uno/nuevo' && out[0].kind === 'menu');
check('no toca los demás', out[1].url === '11');
if (failures) { console.error(`${failures} fallas`); process.exit(1); }
console.log('Todo ok');
