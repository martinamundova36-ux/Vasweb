import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {renderImportedExcel,resolveActualArrival} from '../student-house-portal/imported-register.js';
import {RECEPTION_IMPORT} from '../student-house-portal/questionnaire-review.js';
const headers=['IZBA','TYP IZBY','MENO','PRIEZVISKO','EMAIL','OD','DO','KÓD IZBY','SPLÁTKY','DEPOZIT','admin. poplatok','PRÍCHOD','09/26','10/26','Poznámka originálu'];
const a=['101 A','S2','Test','Resident','test@example.invalid','2026-09-01','2027-01-28','123',320,640,100,'2026-09-03',320,320,'original note'];
const b=['102 A','S2','Other','Resident','other@example.invalid','2026-09-01','2027-01-28','456',300,600,100,'2026-09-04',300,300,'retain me'];
const sheet={source_sha:'fixture',sheet_order:2,sheet_name:'od 09 2026',payload:{rows:[[1,headers],[2,a],[3,b]],comments:{O3:'test comment'}}};
const resident={id:'p',active:true,full_name:'Test Resident',email:a[4],verified_room_number:a[0],verified_contract_number:'123',accommodation_from:a[5],accommodation_to:a[6]};
const answers={resident_id:'p',student_submitted_at:null,updated_at:'2026-09-05T00:00:00Z',permanent_address:'Test street 1',date_of_birth:'2000-01-01',identity_document_number:'TEST-ID',nationality:'test nationality',gender:'female',telephone:'12345',parent_contact_email:'parent@example.invalid',school:'Test university',iban:'TEST-IBAN',own_refrigerator:false,preferred_room_type:'S2'};
const review={resident_id:'p',review_status:'approved',correction_reason:RECEPTION_IMPORT,requested_at:'2026-09-06T00:00:00Z'};
const db={from(table){const q={select(){return q},eq(){return q},order(){return q},range(){return q},then(resolve){resolve({data:table==='student_house_excel_imports'?[sheet]:[],error:null});}};return q;}};
async function render(fail,external=false){
 const dom=new JSDOM('<main></main>');globalThis.document=dom.window.document;
 const root=document.querySelector('main');
 const data={residents:[resident],resident_enquiries:external?[{...answers,student_submitted_at:'2026-09-07T00:00:00Z'}]:[answers],resident_enquiry_reviews:[review],resident_staff_details:[{resident_id:'p',actual_arrival_on:'2026-09-05',deposit_eur:640,administration_fee_eur:100}]};
 await renderImportedExcel({root,db,tenant:'fixture',lang:'sk',isCurrent:()=>true,onBack:()=>{},list:async table=>{if(table===fail)throw Error('fixture failure');return data[table]||[];}});
 const h=[...root.querySelectorAll('thead th')].map(x=>x.textContent);
 const rows=[...root.querySelectorAll('tbody tr')].map(r=>Object.fromEntries([...r.cells].map((c,i)=>[h[i],c.textContent.replace(/ •$/,'')])));
 return {rows,h};
}
test('preserves all original columns, rows and approved internal questionnaire data',async()=>{
 const {rows,h}=await render();assert.equal(rows.length,2);for(const key of headers)assert.ok(h.includes(key),key);
 const [p,q]=rows;assert.equal(p['Trvalé bydlisko'],'Test street 1');assert.equal(p['Dátum narodenia'],'2000-01-01');assert.equal(p['Vysoká škola'],'Test university');assert.equal(p['IBAN študenta'],'TEST-IBAN');assert.equal(p['Dodatočná chladnička'],'Nie');assert.equal(p['Skutočný príchod'],'2026-09-05');assert.equal(q['Skutočný príchod'],'2026-09-04');assert.equal(q['Poznámka originálu'],'retain me');assert.equal(q['10/26'],'300');assert.equal(q['admin. poplatok'],'100');assert.match(p['Stav dotazníka'],/Schválený/);
});
test('financial source failure must not suppress approved questionnaire or original arrivals',async()=>{const {rows}=await render('payments');assert.equal(rows[0]['Trvalé bydlisko'],'Test street 1');assert.equal(rows[1]['Skutočný príchod'],'2026-09-04');assert.equal(rows[0]['Nepriradené prijaté platby (€)'],'');});
test('new external submission remains pending and does not replace verified personal data',async()=>{const {rows}=await render(undefined,true);assert.equal(rows[0]['Trvalé bydlisko'],'');assert.match(rows[0]['Stav dotazníka'],/Čaká/);});
test('actual arrival preserves explicit edit and original dates',()=>{assert.equal(resolveActualArrival(undefined,undefined,undefined,'2026-09-04'),'2026-09-04');assert.equal(resolveActualArrival(undefined,{value:''},undefined,'2026-09-04'),'');});

test('existing internal residents do not require new registration or financial charges',async()=>{const {rows}=await render();const p=rows[0];assert.match(p['Stav registrácie'],/Existujúci študent/);assert.match(p['Stav kalendára'],/Historická evidencia Excel/);assert.equal(p['Predpísané v období (€)'],'');assert.equal(p['Nepriradené prijaté platby (€)'],'');assert.equal(p['Pôvodný koniec zmluvy'],'2027-01-28');assert.equal(p['Aktuálny koniec pobytu'],'2027-01-28');assert.match(p['Aktivácia profilu'],/Neaktivovaný/);});
