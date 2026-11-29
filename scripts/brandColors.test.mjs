// Prueba de contraste de lib/brandColors.ts con las 12 plantillas: node --experimental-strip-types scripts/brandColors.test.mjs
import { brandColumns, contrast, BRAND_PALETTES } from '../lib/brandColors.ts';
const T=['classic','urban','minimal','visualgrid','spotlight','icecream-v1','icecream-grid','marketpro','alterna-pro','carta','argentina','portada'];
const pairs=[['card_name_color','card_color',7],['card_desc_color','card_color',4.5],['card_price_color','card_color',3],['card_btn_text','card_btn_bg',3],['cat_text_color','cat_bg_color',4.5],['cat_title_color','bg_color',4.5],['cat_active_text_color','cat_active_bg_color',3],['promo_text_color','promo_bg_color',3],['text_color','bg_color',7],['description_color','bg_color',4.5],['search_icon_color','search_bg_color',3]];
const brands=[...BRAND_PALETTES.map(p=>[p.primary,p.secondary,p.accent,p.mode]),['#FFD400',null,null,'light'],['#FFD400',null,null,'dark'],['#E30613','#FFD400','#000000','light'],['#000000',null,'#FF0000','light'],['#FFFFFF','#FFFFFF','#FFFFFF','dark'],['#7FDBFF','#FFF3B0',null,'light'],['#1BB179','#FFFFFF','#FFFF00','dark']];
let fails=0,n=0;
for(const t of T)for(const [p,s,a,m] of brands){const c=brandColumns(t,p,s,a,m);for(const [a,b,min] of pairs){if(!c[a])continue;n++;const r=contrast(c[a],c[b]);if(r<min-0.01){fails++;if(fails<25)console.log('FAIL',t,p,s,a,m,a,c[a],'on',b,c[b],r.toFixed(2))}}}
console.log("checks",n,"fails",fails); if (fails) process.exit(1);
