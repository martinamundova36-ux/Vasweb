import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as provider from '../student-house-portal/student-house-provider.js';
const html=readFileSync('student-house-portal/index.html','utf8');
const generator=html.slice(html.indexOf('async function renderStudentDocumentGenerator('),html.indexOf('async function renderResidentDocuments('))
 .replace("await import('/student-house-portal/student-house-provider.js')",'provider');
const {window}=new JSDOM('<main id="target"></main>');
const {document,Option,Event}=window;
const tenant='ae045243-98f0-4f22-a736-d33a92f9ba61';
const target=document.querySelector('#target');
const make=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
const labeled=(label,input)=>{const e=make('label','',label);e.append(input);return e;};
const selector=(rows,key,label)=>{const e=make('select');rows.forEach(r=>e.append(new Option(label(r),r[key])));return e;};
const render=new Function('provider','document','Option','Event','member','isStaff','make','labeled','selector','list','fileLink',generator+';return renderStudentDocumentGenerator;')(provider,document,Option,Event,{tenant_id:tenant},()=>true,make,labeled,selector,async()=>{throw Error('Unscoped read');},()=>{});
const person={id:'synthetic',full_name:'QA Student',tenant_id:tenant};
await render({tenant,files:[],target});assert.equal(target.childElementCount,0,'No generator outside a fixed profile');
for(const slug of ['zmluva','gdpr','ziadost-o-vratenie-depozitu','potvrdenie-o-ubytovani']){
 await render({tenant,files:[],target,fixedPerson:person,selectedSlug:slug});
 const buttons=[...target.querySelectorAll('button')];
 assert.equal(buttons.find(b=>b.textContent==='Vygenerovať').disabled,true,slug+' requires original');
 assert.equal(buttons.find(b=>b.textContent==='Uložiť do profilu').disabled,true);
 assert.equal(target.querySelectorAll('select').length,1,'Only language, no student selector');
}
await render({tenant,files:[],target,fixedPerson:person,selectedSlug:'ubytovaci-poriadok'});
assert.equal([...target.querySelectorAll('button')].find(b=>b.textContent==='Vygenerovať').disabled,false,'Rules render from original source without any PDF template');
assert.equal(target.querySelector('select').value,'sk');
assert.equal(target.querySelector('input[type=date]').value.length,10);
await render({tenant,files:[],target,fixedPerson:person,selectedSlug:'splatkovy-kalendar'});
assert.equal([...target.querySelectorAll('button')].find(b=>b.textContent==='Vygenerovať').disabled,false);
await render({tenant,files:[{id:'synthetic-template',kind:'gdpr_template',active:true,original_name:'original.pdf'}],target,fixedPerson:person,selectedSlug:'gdpr'});
assert.equal([...target.querySelectorAll('button')].find(b=>b.textContent==='Vygenerovať').disabled,false);
assert.equal([...target.querySelectorAll('button')].find(b=>b.textContent==='Uložiť do profilu').disabled,true);
assert.ok(!html.includes('if(staff)await renderStudentDocumentGenerator'));
assert.ok(!readFileSync('student-house-portal/imported-register.js','utf8').includes('attachAccommodationAddendum'),'Excel must not expose a duplicate generator');
console.log('PASS: fixed-profile scope, missing originals block all 4 PDF-template document types, language selector, schedule entry and save guard.');
// The adapter must leave the approved addendum and all dependencies byte-identical.
import {execFileSync} from 'node:child_process';
for(const [file,sha] of [['accommodation-addendum.js','f8dda0c260a9af6d212a4d099f87d2611d302d85'],['installment-document.js','8caf85cbe740fba350786ca183f87431daaee772'],['excel.js','89cf28d69e45f36e21c765a7c40701aee5e01004'],['ledger.js','f78640027b46671632bb1abe7ea129b08bcc6803']])assert.equal(execFileSync('git',['hash-object','student-house-portal/'+file],{encoding:'utf8'}).trim(),sha);
globalThis.document=document;globalThis.Option=Option;
window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
const {attachAccommodationAddendum}=await import('../student-house-portal/addendum-profile.js');
attachAccommodationAddendum(target,{name:'QA Student',contract:'123',originalEnd:'2027-01-31',saveAddendum:async()=>{}},tenant,{show:true,saveToProfile:async()=>true});
const dialog=document.querySelector('dialog');assert.ok(dialog);
assert.ok([...dialog.querySelectorAll('button')].some(b=>b.textContent==='Vygenerovať'));
assert.ok([...dialog.querySelectorAll('button')].find(b=>b.textContent==='Uložiť do profilu').disabled);
assert.equal(dialog.querySelector('select').value,'sk');
console.log('PASS: addendum adapter renders unified controls; approved PDF, QR, Excel and payment calculations are unchanged.');
window.close();
