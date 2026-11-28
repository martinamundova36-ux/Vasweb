// A private, locally generated A4 questionnaire; no student data is sent to a PDF service.
export function questionnaireSections(data={}){
 const date=v=>/^\d{4}-\d{2}-\d{2}/.test(String(v??''))?String(v).slice(0,10).split('-').reverse().join('.'):v;
 const money=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?new Intl.NumberFormat('sk-SK',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v))+' €':v;
 const gender={male:'Muž / Male',female:'Žena / Female',other:'Iné / Other'};
 const yesno=v=>v===true?'Áno / Yes':v===false?'Nie / No':v;
 return [
 ['1. Osobné údaje / Personal details',[
 ['Meno a priezvisko / Full name',data.name],['Dátum narodenia / Date of birth',date(data.birth)],['Štátna príslušnosť / Nationality',data.nationality],['Pohlavie / Gender',gender[data.gender]??data.gender],['Číslo OP alebo pasu / ID or passport number',data.identity],['Trvalé bydlisko / Permanent address',data.address]]],
 ['2. Kontakty a štúdium / Contact and studies',[
 ['E-mail / Email',data.email],['Telefón / Phone',data.telephone],['Kontakt rodiča / Parent contact',data.parent],['Vysoká škola / University',data.school],['IBAN',data.iban]]],
 ['3. Ubytovanie / Accommodation',[
 ['Preferovaný typ izby / Preferred room type',data.preference],['Pridelený typ izby / Assigned room type',data.roomType],['Číslo izby / Room number',data.room],['Číslo zmluvy / Contract number',data.contract],['Ubytovanie od / Stay from',date(data.from)],['Ubytovanie do / Stay until',date(data.to)],['Dĺžka pobytu (mesiace) / Duration (months)',data.months],['Plánovaný príchod / Expected arrival',date(data.expectedArrival)],['Skutočný príchod / Actual arrival',date(data.actualArrival)],['Mesačný nájom / Monthly rent',money(data.rent)],['Vlastná chladnička / Own refrigerator',yesno(data.refrigerator)]]]
 ];
}
export async function buildQuestionnairePdf(data={},photo=null){
 const [{PDFDocument,rgb},{default:fontkit}]=await Promise.all([import('https://esm.sh/pdf-lib@1.17.1'),import('https://esm.sh/@pdf-lib/fontkit@1.1.1')]);
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const fonts=await Promise.all(['Tinos-Regular.ttf','Tinos-Bold.ttf'].map(async name=>{const r=await fetch('https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/tinos/'+name,{credentials:'omit'});if(!r.ok)throw Error('Font unavailable');return r.arrayBuffer();}));
 const regular=await pdf.embedFont(fonts[0],{subset:true}),bold=await pdf.embedFont(fonts[1],{subset:true});
 const W=595.28,H=841.89,L=42,R=42,navy=rgb(.07,.17,.30),grey=rgb(.33,.38,.45),line=rgb(.80,.84,.88);
 let page,y;
 const clean=(v,font)=>Array.from(String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim()).map(ch=>font.getCharacterSet().includes(ch.codePointAt(0))?ch:'□').join('');
 const put=(s,x,yy,size,font=regular,color=navy)=>page.drawText(clean(s,font),{x,y:yy,size,font,color});
 function newPage(first=false){
  page=pdf.addPage([W,H]);
  put('STUDENT HOUSE BRATISLAVA',L,H-42,12,bold);
  put('OSOBNÝ DOTAZNÍK / PERSONAL QUESTIONNAIRE',L,H-64,14,bold);
  put('DÔVERNÉ / CONFIDENTIAL',L,H-80,9,regular,grey);
  page.drawLine({start:{x:L,y:H-90},end:{x:W-R,y:H-90},thickness:1,color:navy});
  y=H-112;
  if(first){
   put(data.source==='registration'?'Zdroj: externá registrácia / External registration':'Zdroj: evidencia recepcie / Reception record',L,y,10);
   y-=17;put('Nevyplnené údaje / Missing fields: —',L,y,9,regular,grey);
   y-=22;
  }
 }
 function wrap(value,font,size,width){
  const chars=Array.from(clean(value,font)||'—');let rows=[],current='';
  for(const ch of chars){if(current&&font.widthOfTextAtSize(current+ch,size)>width){rows.push(current.trim());current='';}current+=ch;}
  if(current)rows.push(current.trim());return rows.length?rows:['—'];
 }
 function ensure(height){if(y-height<56)newPage();}
 newPage(true);
 if(photo){
  let img;try{img=photo.type==='image/png'?await pdf.embedPng(photo.bytes):await pdf.embedJpg(photo.bytes);}catch{throw Error('Photo cannot be embedded');}
  const scale=Math.min(84/img.width,104/img.height),iw=img.width*scale,ih=img.height*scale;
  page.drawImage(img,{x:W-R-iw,y:y-ih,width:iw,height:ih});
  put('Fotografia / Photo',W-R-84,y-116,9,regular,grey);y-=128;
 }else{put('Fotografia / Photo: —',L,y,9,regular,grey);y-=20;}
 for(const [heading,rows] of questionnaireSections(data)){
  ensure(48);page.drawRectangle({x:L,y:y-6,width:W-L-R,height:22,color:navy});
  put(heading,L+7,y+1,10,bold,rgb(1,1,1));y-=22;
  for(const [label,value] of rows){
   const left=wrap(label,bold,9,224),right=wrap(value,regular,10,W-L-R-244);
   // Split oversized text across pages without clipping.
   for(let i=0;i<Math.max(left.length,right.length);i++){
    ensure(15);if(left[i])put(left[i],L+5,y,9,bold);if(right[i])put(right[i],L+237,y,10);y-=13;
   }
   page.drawLine({start:{x:L,y:y+4},end:{x:W-R,y:y+4},thickness:.4,color:line});y-=4;
  }y-=15;
 }
 ensure(76);
 put('Dátum / Date: ____________________',L,y,10);y-=35;
 put('Podpis študenta / Student signature: __________________________',L,y,10);y-=23;
 put('Podpis recepcie / Reception signature: _________________________',L,y,10);
 const pages=pdf.getPages();pages.forEach((p,i)=>{page=p;put('Student House Bratislava • '+(i+1)+' / '+pages.length,L,28,8,regular,grey);});
 pdf.setTitle('Student House Bratislava – osobný dotazník');
 return new File([await pdf.save()],'osobny-dotaznik.pdf',{type:'application/pdf'});
}
export async function downloadQuestionnaire(data,photo){
 const file=await buildQuestionnairePdf(data,photo);
 const url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
