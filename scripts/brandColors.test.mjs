// Prueba de contraste de lib/brandColors.ts con las 12 plantillas: node --experimental-strip-types scripts/brandColors.test.mjs
import { brandColumns, contrast, BRAND_PALETTES, colorsFromPixels } from '../lib/brandColors.ts';
const T=['classic','urban','minimal','visualgrid','spotlight','icecream-v1','icecream-grid','marketpro','alterna-pro','carta','argentina','portada'];
const pairs=[['card_name_color','card_color',7],['card_desc_color','card_color',4.5],['card_price_color','card_color',3],['card_btn_text','card_btn_bg',3],['cat_text_color','cat_bg_color',4.5],['cat_active_text_color','cat_active_bg_color',3],['promo_text_color','promo_bg_color',3],['text_color','bg_color',7],['description_color','bg_color',4.5],['search_icon_color','search_bg_color',3]];
const brands=[...BRAND_PALETTES.map(p=>[p.primary,p.secondary,p.mode]),['#FFD400',null,'light'],['#FFD400',null,'dark'],['#E30613','#FFD400','light'],['#000000',null,'light'],['#FFFFFF',null,'dark'],['#7FDBFF',null,'light']];
let fails=0,n=0;
for(const t of T)for(const [p,s,m] of brands){const c=brandColumns(t,p,s,m);for(const [a,b,min] of pairs){if(!c[a])continue;n++;const r=contrast(c[a],c[b]);if(r<min-0.01){fails++;if(fails<25)console.log('FAIL',t,p,s,m,a,c[a],'on',b,c[b],r.toFixed(2))}}}
console.log("checks",n,"fails",fails); if (fails) process.exit(1);
// logo test: red + yellow
const px=[];for(let i=0;i<600;i++)px.push(227,6,19,255);for(let i=0;i<300;i++)px.push(255,212,0,255);for(let i=0;i<900;i++)px.push(255,255,255,255);
console.log(colorsFromPixels(px));
