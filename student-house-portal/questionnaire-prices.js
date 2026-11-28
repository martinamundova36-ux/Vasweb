// Working reception price list, 24–25 November 2026.
// Amounts are monthly reference rates, not existing contract rent or charges.
export const ROOM_PRICES=Object.freeze([
 {id:'Š2',name:'Standard 2',offers:[['bed',340],['two',680],['private',620]]},
 {id:'D2',name:'Deluxe 2',offers:[['bed',360],['two',720],['private',660]]},
 {id:'M1',name:'Mansard 1',offers:[['single',560]]},
 {id:'M2',name:'Mansard 2',offers:[['bed',360],['two',720],['private',660]]},
 {id:'SUI 2',name:'Suite 2',offers:[['bed',370],['two',740],['private',680]]},
 {id:'D2V',name:'Deluxe 2V',offers:[['bed',370],['two',740],['private',680]]},
 {id:'Š1+1',name:'Standard 1+1',offers:[['bed',550],['private',1040]]},
 {id:'Š2+1',name:'Standard 2+1',offers:[['bed',330],['largeTwo',990],['largeOne',640]]}
]);
export function roomQuote(type,offer){return ROOM_PRICES.find(r=>r.id===type)?.offers.find(o=>o[0]===offer)?.[1]??null;}
export function appendQuestionnairePriceList(host,{lang='sk',preference='',contractRent=null}={}){
 const en=lang==='en';
 const labels=en?{bed:'1 bed / person',two:'2 people – total',private:'Entire room / 1 person',single:'Single room / 1 person',largeTwo:'Large room / 2 people',largeOne:'Large room / 1 person'}:{bed:'1 posteľ / osoba',two:'2 osoby – spolu',private:'Celá izba / 1 osoba',single:'Jednolôžková izba / 1 osoba',largeTwo:'Veľká izba / 2 osoby',largeOne:'Veľká izba / 1 osoba'};
 const e=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
 const section=e('section');section.className='data-card';section.style.cssText='margin:12px 0;min-width:0';
 const title=e('h4',en?'Preferred accommodation and price list':'Požadované ubytovanie a cenník');title.className='section-subtitle';section.append(title);
 const note=e('p',en?'Working monthly price list (24–25 Nov 2026). Reference prices only; the agreed rent remains unchanged.':'Pracovný cenník 24.–25.11.2026, ceny za mesiac. Cenníková cena nemení dohodnuté nájomné.');note.className='small';section.append(note);
 const money=n=>new Intl.NumberFormat(en?'en-IE':'sk-SK',{style:'currency',currency:'EUR',maximumFractionDigits:2,minimumFractionDigits:0}).format(n);
 const saved=e('p',(en?'Recorded preference: ':'Evidovaná preferencia: ')+(preference||'—'));section.append(saved);
 const actual=e('p',(en?'Agreed monthly rent: ':'Dohodnutý mesačný nájom: ')+(contractRent!==null&&contractRent!==''&&Number.isFinite(Number(contractRent))?money(Number(contractRent)):'—'));section.append(actual);
 const control=(label,input)=>{const l=e('label',label);l.style.cssText='display:block;margin:10px 0';input.style.cssText='display:block;width:100%;max-width:100%;margin-top:4px';l.append(input);section.append(l);};
 const type=e('select'),offer=e('select');const option=(value,label)=>{const o=e('option',label);o.value=value;return o;};
 type.append(option('',en?'Choose room type':'Vyber typ izby'));for(const room of ROOM_PRICES)type.append(option(room.id,room.name));
 control(en?'Room type':'Typ izby',type);control(en?'Occupancy':'Obsadenosť',offer);
 const result=e('p');result.setAttribute('aria-live','polite');result.style.cssText='font-weight:700;margin:12px 0';section.append(result);
 function show(){const amount=roomQuote(type.value,offer.value);result.textContent=(en?'Reference monthly price: ':'Cenníková cena / mesiac: ')+(amount===null?'—':money(amount));}
 function choices(){offer.replaceChildren(option('',en?'Choose occupancy':'Vyber obsadenosť'));for(const [key] of ROOM_PRICES.find(r=>r.id===type.value)?.offers||[])offer.append(option(key,labels[key]));if(offer.options.length===2)offer.selectedIndex=1;show();}
 type.addEventListener('change',choices);offer.addEventListener('change',show);
 const savedSelection=preferenceOffer(preference);if(ROOM_PRICES.some(r=>r.id===savedSelection.type))type.value=savedSelection.type;choices();
 if(savedSelection.offer&&[...offer.options].some(o=>o.value===savedSelection.offer)){offer.value=savedSelection.offer;show();}
 const scroll=e('div');scroll.style.cssText='overflow-x:auto;max-width:100%';const table=e('table');table.style.cssText='width:100%;border-collapse:collapse;font-size:13px';const head=e('thead'),tr=e('tr');
 for(const label of [en?'Room':'Typ izby',en?'Occupancy':'Obsadenosť',en?'EUR / month':'€ / mesiac']){const th=e('th',label);th.style.cssText='padding:8px;border:1px solid #cbd8e8;text-align:left;background:#e5eef9;color:#142b4d';tr.append(th);}head.append(tr);table.append(head);const body=e('tbody');
 for(const room of ROOM_PRICES)for(const [key,amount] of room.offers){const row=e('tr');for(const [i,label] of [room.name,labels[key],money(amount)].entries()){const td=e('td',label);td.style.cssText='padding:7px;border:1px solid #cbd8e8;'+(i===2?'text-align:right;white-space:nowrap':'');row.append(td);}body.append(row);}
 table.append(body);scroll.append(table);section.append(scroll);
 const hint=e('p',en?'Selection is a reference quote, not a saved change to the questionnaire.':'Výber slúži na výpočet orientačnej ceny, zatiaľ sa neukladá ako zmena dotazníka.');hint.className='small';section.append(hint);host.append(section);
 return section;
}

// Canonical stored preference: retain legacy shared/private labels and distinguish other offers.
export const OFFER_LABELS={
 bed:['Zdieľaná izba','Shared room – one bed','Общая комната – одно место','Спільна кімната – одне місце'],
 two:['Dve osoby – spolu','Two people – total','Два человека – всего','Двоє осіб – разом'],
 private:['Celá izba','Entire room – one person','Вся комната – один человек','Уся кімната – одна особа'],
 single:['Jednolôžková izba / 1 osoba','Single room – one person','Одноместная комната','Одномісна кімната'],
 largeTwo:['Veľká izba / 2 osoby','Large room – two people','Большая комната – два человека','Велика кімната – двоє осіб'],
 largeOne:['Veľká izba / 1 osoba','Large room – one person','Большая комната – один человек','Велика кімната – одна особа']
};
export function storedRoomPreference(type,offer){
 return roomQuote(type,offer)===null?'':type+' / '+OFFER_LABELS[offer][0];
}
export function preferenceOffer(preference){
 const [type,...rest]=String(preference||'').split(' / '),label=rest.join(' / ');
 const offer=Object.keys(OFFER_LABELS).find(k=>OFFER_LABELS[k][0]===label);
 return {type,offer:roomQuote(type,offer)===null?'':offer};
}
