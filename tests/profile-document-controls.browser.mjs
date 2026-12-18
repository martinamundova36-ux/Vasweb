import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const html=readFileSync('student-house-portal/index.html','utf8');
const generator=html.slice(html.indexOf('async function renderStudentDocumentGenerator('),html.indexOf('async function renderResidentDocuments('));
const server=createServer((req,res)=>{
 if(req.url==='/student-house-portal/student-house-provider.js'){res.setHeader('Content-Type','text/javascript');res.end(readFileSync('student-house-portal/student-house-provider.js'));}
 else res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 await page.setContent('<style>'+html.match(/<style>([\s\S]*?)<\/style>/)[1]+'</style><main id="target"></main>');
 await page.addScriptTag({content:`
 const tenant='ae045243-98f0-4f22-a736-d33a92f9ba61',member={tenant_id:tenant};const isStaff=()=>true;
 const make=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
 const labeled=(label,input)=>{const e=make('label','',label);e.append(input);return e;};
 const selector=(rows,key,label)=>{const e=make('select');rows.forEach(r=>e.append(new Option(label(r),r[key])));return e;};
 const list=async()=>{throw Error('Unexpected unscoped resident query');};const fileLink=()=>{};
 ${generator}
 window.openGenerator=async(slug,files=[])=>{
 const target=document.querySelector('#target');target.replaceChildren();
 await renderStudentDocumentGenerator({tenant,files,target,fixedPerson:{id:'synthetic',full_name:'QA Student',tenant_id:tenant},selectedSlug:slug});
 };
 `});
 for(const slug of ['zmluva','gdpr','ziadost-o-vratenie-depozitu','potvrdenie-o-ubytovani']){
  await page.evaluate(slug=>window.openGenerator(slug),slug);
  assert.equal(await page.getByRole('button',{name:'Vygenerovať',exact:true}).isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'Uložiť do profilu',exact:true}).isDisabled(),true);
  assert.equal(await page.getByRole('combobox').count(),1);
 }
 await page.evaluate(()=>window.openGenerator('ubytovaci-poriadok'));
 assert.deepEqual(await page.getByRole('combobox').locator('option').evaluateAll(options=>options.map(o=>o.value)),['sk','en']);
 await page.getByRole('combobox').selectOption('en');
 assert.equal(await page.getByRole('button',{name:'Vygenerovať nové PDF',exact:true}).isDisabled(),false);
 assert.equal(await page.getByRole('button',{name:'Uložiť do profilu',exact:true}).isDisabled(),true);
 const filename='Original-'+('dlhy-nazov-suboru-'.repeat(25))+'.pdf';
 await page.evaluate(name=>window.openGenerator('gdpr',[{id:'synthetic-template',kind:'gdpr_template',active:true,original_name:name}]),filename);
 for(const width of [320,390,768]){
  await page.setViewportSize({width,height:844});
  const bounds=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
  assert.ok(bounds.scroll<=bounds.width,`Overflow at ${width}px: ${JSON.stringify(bounds)}`);
 }
 console.log('PASS browser: profile scope, missing originals, save guards, language control, and long filenames at 320/390/768px.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
