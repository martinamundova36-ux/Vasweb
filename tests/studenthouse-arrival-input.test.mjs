import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';

const html=readFileSync(new URL('../student-house-portal/index.html',import.meta.url),'utf8');

test('manual arrival and native calendar share one validated date',async()=>{
 const dom=new JSDOM(html,{runScripts:'outside-only'});
 try{
  const {window}=dom,{document,Event}=window;
  const $=id=>document.getElementById(id);
  const start=$('regFrom'),manual=$('regArrivalText'),arrival=$('regArrival');
  const source=html.slice(html.indexOf('function registrationEnd('),html.indexOf('function translateRegister('));
  assert.ok(source.includes('function syncRegistrationArrivalText()'));
  const api=window.Function('$','lang',source+';return {populateRegistrationMonths,updateRegistrationStay};')($,'sk');
  api.populateRegistrationMonths();
  api.updateRegistrationStay();
  assert.ok(manual.disabled&&arrival.disabled);
  assert.match($('regArrivalHint').textContent,/Najprv/);
  const month=value=>{
   start.add(new window.Option(value,value));
   start.value=value;start.dispatchEvent(new Event('change'));
  };
  const enter=value=>{
   manual.value=value;manual.dispatchEvent(new Event('input'));
  };
  month('2028-02');
  assert.equal(manual.disabled,false);
  assert.equal(arrival.disabled,false);
  assert.equal(arrival.type,'date');
  assert.deepEqual([...$('regDuration').options].map(x=>x.value),['','5','12']);
  assert.equal(arrival.min,'2028-02-01');
  assert.equal(arrival.max,'2028-02-29');
  enter('29022028');assert.equal(arrival.value,'2028-02-29');
  manual.dispatchEvent(new Event('blur'));assert.equal(manual.value,'29.02.2028');
  assert.ok(manual.checkValidity()&&arrival.checkValidity());
  for(const invalid of ['30.02.2028','31.01.2028','01.03.2028','abc']){
   enter(invalid);assert.equal(arrival.value,'');assert.equal(manual.checkValidity(),false);
  }
  arrival.value='2028-02-12';arrival.dispatchEvent(new Event('change'));
  assert.equal(manual.value,'12.02.2028');assert.ok(manual.checkValidity());
  const duration=$('regDuration');
  duration.value='5';duration.dispatchEvent(new Event('change'));
  assert.equal(arrival.value,'2028-02-12');
  assert.equal($('regToDisplay').readOnly,true);
  month('2028-09');
  assert.equal(manual.value,'');assert.equal(arrival.value,'');
  assert.deepEqual([...duration.options].map(x=>x.value),['','5','10','12']);
  enter('9. 9. 2028');assert.equal(arrival.value,'2028-09-09');
  $('regForm').reset();
  await Promise.resolve();
  assert.ok(manual.disabled&&arrival.disabled);
  assert.equal(manual.value,'');assert.equal(arrival.value,'');
  assert.match(html,/expected_arrival:\$\("regArrival"\)\.value/);
 }finally{dom.window.close();}
});
