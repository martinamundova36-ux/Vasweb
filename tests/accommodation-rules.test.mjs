import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PDFDocument} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {rulesSource,originalRulesText,personalizedRules,accommodationRulesDocument} from '../student-house-portal/accommodation-rules.js';
const original=readFileSync('student-house-portal/templates/ubytovaci-poriadok-original.docx');
assert.equal(createHash('sha256').update(original).digest('hex'),rulesSource.sha256);
const text=originalRulesText();
for(let article=1;article<=8;article++)assert.ok(text.includes('Článok '+article));
for(const required of ['CENNÍK DOPLNKOVÝCH SLUŽIEB','TOVAR NA PREDAJ','Paplón rozmer 140 x 200 cm','25. V prípade nezaplatenia pokuty'])assert.ok(text.includes(required),required+' remains in full');
const data={student_name:'QA Žofia Українка',room_number:'125',contract_number:'2026001',signature_place:'Bratislava',signature_date:'2026-11-28'};
assert.throws(()=>personalizedRules({...data,room_number:''}),/číslo izby/);
const personalized=JSON.stringify(personalizedRules(data));
assert.ok(personalized.includes(data.student_name));assert.ok(personalized.includes('28.11.2026'));
assert.ok(!JSON.stringify(rulesSource).includes(data.student_name),'Original source never mutates');
const regularBytes=readFileSync(process.env.RULES_REGULAR_FONT||'/tmp/Tinos-Regular.ttf');
const boldBytes=readFileSync(process.env.RULES_BOLD_FONT||'/tmp/Tinos-Bold.ttf');
const file=await accommodationRulesDocument(data,{PDFDocument,fontkit,regularBytes,boldBytes});
assert.equal(file.name,'ubytovaci-poriadok.pdf');assert.equal(file.type,'application/pdf');
const bytes=new Uint8Array(await file.arrayBuffer());const pdf=await PDFDocument.load(bytes);
assert.ok(pdf.getPageCount()>=4&&pdf.getPageCount()<=8,'Full original is paginated');
assert.equal(pdf.getForm().getFields().length,0,'No named AcroForm fields are required');
writeFileSync(process.env.RULES_TEST_OUTPUT||'/tmp/student-house-rules-test.pdf',bytes);
console.log('PASS: original DOCX SHA256, 8 full articles, both price tables, multilingual student identity, date, native PDF pages and zero required PDF fields. Pages:',pdf.getPageCount());
// Exercise the real profile click path with synthetic backend records and the actual PDF renderer.
import {JSDOM} from 'jsdom';
import * as provider from '../student-house-portal/student-house-provider.js';
import * as documents from '../student-house-portal/residence-document.js';
const html=readFileSync('student-house-portal/index.html','utf8');
const generator=html.slice(html.indexOf('async function renderStudentDocumentGenerator('),html.indexOf('async function renderResidentDocuments('))
 .replace("await import('/student-house-portal/student-house-provider.js')",'provider')
 .replace("await import('/student-house-portal/residence-document.js?v=20261128-bilingual-details')",'documents')
 .replace("await import('/student-house-portal/accommodation-rules.js?v=20261128-rules-v4')",'rules');
const {window}=new JSDOM('<main id="target"></main>');const {document,Option,Event}=window;
window.HTMLElement.prototype.scrollIntoView=function(){};window.confirm=()=>true;
let downloadedName;
window.HTMLAnchorElement.prototype.click=function(){downloadedName=this.download;};
const tenant='ae045243-98f0-4f22-a736-d33a92f9ba61';
const person={id:'synthetic-resident',tenant_id:tenant,full_name:data.student_name,active:true,verified_room_number:data.room_number,verified_contract_number:data.contract_number};
const make=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
const labeled=(label,input)=>{const e=make('label','',label);e.append(input);return e;};
const selector=(rows,key,label)=>{const e=make('select');rows.forEach(r=>e.append(new Option(label(r),r[key])));return e;};
let uploaded=null;
const list=async table=>table==='residents'?[person]:[];
const db={from:()=>({select(){return this;},eq(){return this;},async maybeSingle(){return {data:{},error:null};}})};
const sendFile=async(t,kind,file,trigger,residentId)=>{uploaded={t,kind,file,residentId};return true;};
const rules={accommodationRulesDocument:input=>accommodationRulesDocument(input,{PDFDocument,fontkit,regularBytes,boldBytes})};
const render=new Function('provider','documents','rules','document','Option','Event','member','isStaff','make','labeled','selector','list','fileLink','db','sendFile','window','setTimeout',generator+';return renderStudentDocumentGenerator;')(provider,documents,rules,document,Option,Event,{tenant_id:tenant},()=>true,make,labeled,selector,list,()=>{},db,sendFile,window,(fn,ms)=>setTimeout(fn,ms).unref());
const target=document.querySelector('#target');
await render({tenant,files:[],target,fixedPerson:person,selectedSlug:'ubytovaci-poriadok'});
const generate=[...target.querySelectorAll('button')].find(b=>b.textContent==='Vygenerovať nové PDF');
const save=[...target.querySelectorAll('button')].find(b=>b.textContent==='Uložiť do profilu');
assert.ok(generate,'New PDF action exists in the rules profile');
assert.ok(save,'Save remains in the fixed profile');
assert.equal(generate.disabled,false,'No uploaded PDF is needed');
assert.equal(save.disabled,true);
await generate.onclick();
assert.equal(save.disabled,false,target.textContent);
const downloadButtons=()=>[...target.querySelectorAll('button')].filter(b=>b.textContent==='Stiahnuť PDF');
assert.equal(downloadButtons().length,1,'Generated PDF has one download action');
await downloadButtons()[0].onclick();
assert.equal(downloadedName,'ubytovaci-poriadok.pdf');
await save.onclick();
assert.equal(uploaded.kind,'resident_document');assert.equal(uploaded.residentId,person.id);
assert.equal(uploaded.file.name,'ubytovaci-poriadok.pdf');assert.ok(uploaded.file.size>10000);
assert.ok(target.textContent.includes('✓ Dokument je v profile študenta.'));
console.log('PASS: profile Vygenerovať → PDF preview/download → Uložiť do profilu, with no uploaded PDF or form fields.');
// Language changes must invalidate the old PDF before generating and saving English.
const language=target.querySelector('select');
assert.deepEqual([...language.options].map(option=>option.value),['sk','en']);
language.value='en';language.dispatchEvent(new Event('change'));
assert.equal(save.disabled,true);assert.equal(downloadButtons().length,0);
await generate.onclick();assert.equal(save.disabled,false,target.textContent);
assert.equal(downloadButtons().length,1);
await downloadButtons()[0].onclick();
assert.equal(downloadedName,'ubytovaci-poriadok-en.pdf');
await save.onclick();assert.equal(uploaded.file.name,'ubytovaci-poriadok-en.pdf');assert.equal(uploaded.residentId,person.id);
const enBytes=new Uint8Array(await uploaded.file.arrayBuffer());
writeFileSync('/tmp/student-house-rules-en-test.pdf',enBytes);
const enPdf=await PDFDocument.load(enBytes);assert.ok(enPdf.getTitle().startsWith('Accommodation Rules'));
const translated=originalRulesText('en');
for(let article=1;article<=8;article++)assert.ok(translated.includes('Article '+article));
for(const heading of ['ADDITIONAL SERVICES PRICE LIST','GOODS FOR SALE','RESIDENTS’ OBLIGATIONS','FINES','FINAL PROVISIONS'])assert.ok(translated.includes(heading));
assert.ok(!/Ubytovan|ubytovan|Článok|Číslo izby|Meno a/.test(translated));
const enPersonal=JSON.stringify(personalizedRules({...data,language:'en'}));
for(const value of ['Full name: QA Žofia Українка','Room number: 125','Agreement number: 2026001','Signature:','28 November 2026'])assert.ok(enPersonal.includes(value));
assert.throws(()=>personalizedRules({...data,language:'de'}),/jazyk/);
// All clause numbers, cross-references, amounts, time limits and table dimensions remain intact.
import {englishRulesBlocks} from '../student-house-portal/templates/accommodation-rules-en.js';
function compare(original,english){
 assert.equal(english.length,original.length);
 original.forEach((block,index)=>{
  const counterpart=english[index];
  if(block.type==='table')block.rows.forEach((row,r)=>row.forEach((cell,c)=>compare(cell.blocks,counterpart.rows[r][c].blocks)));
  else{
   const numbers=b=>b.runs.map(r=>r.text).join('').match(/\d+(?:[.:]\d+)*/g)||[];
   assert.deepEqual(numbers(counterpart),numbers(block),'Numbers must match: '+block.runs.map(r=>r.text).join(''));
  }
 });
}
compare(rulesSource.blocks,englishRulesBlocks(rulesSource.blocks));
assert.equal(originalRulesText(),text,'English generation does not change the Slovak original');
console.log('PASS: complete English text, 8 articles, all numbers/fees/time limits, SK/EN selection, stale-PDF invalidation, localized identity, English PDF preview and save. Pages:',enPdf.getPageCount());
const originalGenerator=rules.accommodationRulesDocument;
let releaseGeneration,enteredGeneration;
const entered=new Promise(resolve=>{enteredGeneration=resolve;});
rules.accommodationRulesDocument=async input=>{enteredGeneration();await new Promise(resolve=>{releaseGeneration=resolve;});return originalGenerator(input);};
const pending=generate.onclick();await entered;
language.value='sk';language.dispatchEvent(new Event('change'));releaseGeneration();await pending;
assert.equal(save.disabled,true,'A generation completed after a language change must not become savable');
assert.equal(downloadButtons().length,1,'Only the previously saved Slovak PDF is shown');
await downloadButtons()[0].onclick();
assert.equal(downloadedName,'ubytovaci-poriadok.pdf','The unfinished English generation must not replace the saved Slovak PDF');
rules.accommodationRulesDocument=originalGenerator;
console.log('PASS: changing language during PDF generation prevents a stale-language PDF from being shown or saved.');
window.close();
