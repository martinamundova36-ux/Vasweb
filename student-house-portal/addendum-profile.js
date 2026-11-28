// Profile controls adapt the locked, approved addendum UI without changing its content or calculations.
import {attachAccommodationAddendum as attachOriginal,addendumPdf} from './accommodation-addendum.js?v=20261127-sk-addendum';
import {providerDetails,normalizeContractSymbol} from './student-house-provider.js?v=20261127-official-room-names';
export function attachAccommodationAddendum(host,person,tenant,{trigger,show=false,saveToProfile}={}){
 attachOriginal(host,person,tenant,{trigger,show});
 const panel=[...document.querySelectorAll('dialog')].findLast(d=>d.getAttribute('aria-label')==='Vygenerovať dodatok');
 if(!panel||!saveToProfile)return;
 const form=panel.querySelector('form'),provider=providerDetails(tenant);
 const input=caption=>[...form.querySelectorAll('label')].find(l=>l.firstChild?.textContent===caption)?.querySelector('input,select');
 const from=input('Od kedy'),duration=input('Na koľko mesiacov'),number=input('Číslo dodatku'),rent=input('Mesačné nájomné (€)'),contract=input('Číslo pôvodnej zmluvy / VS'),room=input('Izba'),roomType=input('Typ izby'),address=input('Bydlisko ubytovaného');
 const extra=Object.fromEntries([['birth','Dátum narodenia'],['nationality','Národnosť'],['identity','Číslo OP/pasu'],['phone','Kontakt'],['email','E-mail'],['parent','Kontakt na rodiča'],['school','Škola'],['iban','IBAN ubytovaného (nepovinné)']].map(([key,label])=>[key,input(label)]));
 const [save,download,email]=form.querySelectorAll('button');const status=form.querySelector('[role=status]');
 const language=document.createElement('select'),languageLabel=document.createElement('label');languageLabel.textContent='Jazyk dokumentu';language.append(new Option('Slovenčina (schválený originál)','sk'));languageLabel.append(language);form.prepend(languageLabel);
 const endValue=()=>{const text=form.querySelector('output').value;return /^\d{2}\.\d{2}\.\d{4}$/.test(text)?text.split('.').reverse().join('-'):'';};
 if(saveToProfile){
  const generate=document.createElement('button'),publish=document.createElement('button'),preview=document.createElement('div');
  generate.type=publish.type='button';generate.textContent='Vygenerovať';publish.textContent='Uložiť do profilu';publish.disabled=true;
  let generated=null,previewUrl=null;
  save.hidden=download.hidden=email.hidden=true;
  form.insertBefore(generate,status);form.insertBefore(publish,status);form.append(preview);
  const invalidate=()=>{generated=null;publish.disabled=true;preview.replaceChildren();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;};
  form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
  panel.addEventListener('close',invalidate);
  generate.onclick=async()=>{
   const end=endValue();if(!form.reportValidity()||!end)return;
   generate.disabled=true;invalidate();
   try{
    const details=Object.fromEntries(Object.entries(extra).map(([key,input])=>[key,input.value.trim()]));
    const data={...person,...details,number:number.value,contract:contract.value,room:room.value,roomType:roomType.value,address:address.value,from:from.value,to:end,rent:rent.valueAsNumber};
    const blob=await addendumPdf(data,provider);
    generated={data,file:new File([blob],'Dodatok-'+data.number+'-'+normalizeContractSymbol(data.contract)+'.pdf',{type:'application/pdf'})};
    previewUrl=URL.createObjectURL(generated.file);
    const view=document.createElement('a'),get=document.createElement('a');view.textContent='Náhľad dokumentu';view.href=previewUrl;view.target='_blank';view.rel='noopener';get.textContent='Stiahnuť';get.href=previewUrl;get.download=generated.file.name;
    preview.append(view,document.createTextNode(' · '),get);publish.disabled=!person.saveAddendum;
    status.textContent=person.saveAddendum?'Dokument je pripravený na kontrolu.':'Chýba zapisovateľné prepojenie na Excel. Uloženie nie je dostupné.';
   }catch(error){status.textContent=error.message||'Dokument sa nepodarilo vytvoriť.';}finally{generate.disabled=false;}
  };
  publish.onclick=async()=>{
   if(!generated||publish.disabled)return;
   const saved=generated;publish.disabled=generate.disabled=true;
   try{
    // The existing Excel writer remains the sole authority for extension data.
    await person.saveAddendum(saved.data);
    if(!await saveToProfile(saved.file,publish))throw Error('Dodatok je v Exceli, ale PDF sa nepodarilo uložiť. Zopakuj uloženie.');
    status.textContent='✓ Dodatok je uložený v profile aj Exceli.';
   }catch(error){status.textContent=error.message;publish.disabled=false;}finally{generate.disabled=false;}
  };
 }

}
