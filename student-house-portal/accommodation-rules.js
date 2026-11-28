import {rulesSource} from './templates/accommodation-rules-source.js?v=20261128-native-rules';
import {englishRulesBlocks} from './templates/accommodation-rules-en.js?v=20261128-rules-sk-en';
export {rulesSource};
const documentLanguage=data=>{const language=data.language||'sk';if(!['sk','en'].includes(language))throw Error('Nepodporovaný jazyk dokumentu.');return language;};
const textOf=block=>block.type==='paragraph'?block.runs.map(r=>r.text).join(''):block.rows.flatMap(row=>row.map(cell=>cell.blocks.map(textOf).join('\n'))).join('\n');
export const originalRulesText=(language='sk')=>(language==='en'?englishRulesBlocks(rulesSource.blocks):rulesSource.blocks).map(textOf).join('\n');
export function personalizedRules(data){
 const language=documentLanguage(data),english=language==='en';
 for(const key of ['student_name','room_number','contract_number','signature_place','signature_date'])if(!String(data[key]??'').trim())throw Error('Doplň údaj: '+({student_name:'meno a priezvisko',room_number:'číslo izby',contract_number:'číslo zmluvy',signature_place:'miesto podpisu',signature_date:'dátum podpisu'})[key]);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data.signature_date))throw Error('Skontroluj dátum podpisu.');
 const date=english?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(data.signature_date+'T12:00:00Z')):data.signature_date.split('-').reverse().join('.');
 const replace=block=>{
  if(block.type==='table')return {...block,rows:block.rows.map(row=>row.map(cell=>({...cell,blocks:cell.blocks.map(replace)})))};
  const values=english?{student_name:'Full name: '+data.student_name,room_number:'Room number: '+data.room_number,signature:'Signature: ______________________________',signature_date:'In '+data.signature_place+': '+date}:{student_name:'Meno a priezvisko: '+data.student_name,room_number:'Číslo izby: '+data.room_number,signature:'Podpis: ______________________________',signature_date:(data.signature_place==='Bratislava'?'V Bratislave':data.signature_place)+': '+date};
  return block.field?{...block,runs:[{text:values[block.field],bold:false,size:10}]}:{...block,runs:block.runs.map(r=>({...r}))};
 };
 const blocks=(english?englishRulesBlocks(rulesSource.blocks):rulesSource.blocks).map(replace);
 const room=blocks.findIndex(b=>b.field==='room_number');
 blocks.splice(room+1,0,{type:'paragraph',align:'left',runs:[{text:(english?'Agreement number: ':'Číslo zmluvy: ')+data.contract_number,size:10,bold:false}]});
 return blocks;
}
// This creates every page from source text. No PDF attachment or AcroForm is read or copied.
export async function accommodationRulesDocument(data,runtime){
 const language=documentLanguage(data),english=language==='en';
 const blocks=personalizedRules(data);
 // The Word original contains spacer rows, narrow price columns and a nested
 // goods table. Normalize its presentation without changing any text or prices.
 const tableBlocks=source=>{
  const result=[];let rows=[];
  const heading=(text,size=10)=>({type:'paragraph',align:'left',runs:[{text,bold:true,size}]});
  const cell=(text,align='left')=>({span:1,blocks:[{type:'paragraph',align,runs:[{text,bold:true,size:10}]}]});
  const flush=()=>{
   if(!rows.length)return;
   result.push({type:'table',widths:[7,60,17,16],rows:[
    [cell(english?'No.':'Č.', 'center'),cell(english?'Item':'Položka'),cell(english?'Price':'Cena','center'),cell(english?'Unit':'Jednotka','center')],
    ...rows
   ]});rows=[];
  };
  for(const row of source.rows){
   if(row.some(cell=>cell.blocks.some(b=>b.type==='table'))){
    flush();for(const cell of row)for(const b of cell.blocks){
     if(b.type==='table')result.push(...tableBlocks(b));
     else if(textOf(b).trim())result.push(b);
    }continue;
   }
   const populated=row.filter(cell=>cell.blocks.some(b=>textOf(b).trim()));
   if(!populated.length)continue;
   if(populated.length===1){
    flush();result.push(heading(populated[0].blocks.map(textOf).filter(t=>t.trim()).join(' ')));continue;
   }
   if(row.length===4&&row.every(cell=>cell.span===1)){
    rows.push(row.map((cell,i)=>({...cell,blocks:cell.blocks.filter(b=>textOf(b).trim()).map(b=>({...b,align:i===1?'left':'center'}))})));continue;
   }
   flush();result.push({...source,rows:[row]});
  }
  flush();return result;
 };
 // Article 7: keep every original numbered provision and all qualifications,
 // but move the monetary amount into a separate, right-aligned column.
 const fineCell=(text,align='left',bold=false)=>({span:1,blocks:[{type:'paragraph',align,runs:[{text,bold,size:10}]}]});
 const finesTable=source=>{
  const rows=[[fineCell(english?'No.':'Č.','center',true),fineCell(english?'Violation / provision':'Porušenie / ustanovenie','left',true),fineCell(english?'Fine':'Pokuta','right',true)]];
  for(const b of source){
   const text=textOf(b).replace(/\s+/gu,' ').trim();
   if(!text)continue;
   const item=text.match(/^(\d+)\.\s*(.*)$/u);
   if(!item){if(rows.length===1)throw Error('Missing preceding fine');rows.at(-1)[1].blocks.push({...b,align:'left'});continue;}
   const [,number,body]=item;
   const amount=body.match(english?/€\s*\d+(?:\/(?:person|month))?/u:/\d+,-\s*€(?:\/(?:osoba|mesiac))?/u);
   if(number!=='25'&&!amount)throw Error('Chýba suma pokuty č. '+number);
   let description=body,price='—';
   if(amount){
    const before=body.slice(0,amount.index).trim(),after=body.slice(amount.index+amount[0].length).trim();
    description=(before.replace(/:\s*$/u,'')+(after?(after.startsWith(',')?'':' ')+after:'')).trim();
    price=amount[0].replace(/\s+/gu,' ').replace(/,-\s*€/u,' €');
    if(number==='23')price=english?'€10 / hour':'10 € / hod.';
   }
   rows.push([fineCell(number+'.','center'),fineCell(description),fineCell(price,'right',true)]);
  }
  if(rows.length!==26)throw Error('Neúplná tabuľka pokút.');
  return {type:'table',widths:[7,73,20],rows,repeatHeader:true};
 };
 const article7=blocks.findIndex(b=>b.type==='paragraph'&&textOf(b).trim()===(english?'Article 7':'Článok 7'));
 const article8=blocks.findIndex(b=>b.type==='paragraph'&&textOf(b).trim()===(english?'Article 8':'Článok 8'));
 if(article7<0||article8<=article7)throw Error('Chýba článok o pokutách.');
 const firstFine=blocks.findIndex((b,i)=>i>article7&&i<article8&&b.type==='paragraph'&&/^1\.\s/u.test(textOf(b).trim()));
 if(firstFine<0)throw Error('Chýba zoznam pokút.');
 const layoutBlocks=[...blocks.slice(0,firstFine),finesTable(blocks.slice(firstFine,article8)),...blocks.slice(article8)].flatMap(b=>b.type==='table'&&!b.repeatHeader?tableBlocks(b):[b]);
 if(!runtime){
  const [{PDFDocument},{default:fontkit},regular,bold]=await Promise.all([
   import('https://esm.sh/pdf-lib@1.17.1'),import('https://esm.sh/@pdf-lib/fontkit@1.1.1'),
   fetch('https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/tinos/Tinos-Regular.ttf'),fetch('https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/tinos/Tinos-Bold.ttf')
  ]);
  if(!regular.ok||!bold.ok)throw Error('Písmo dokumentu sa nepodarilo načítať. Skús znova.');
  runtime={PDFDocument,fontkit,regularBytes:await regular.arrayBuffer(),boldBytes:await bold.arrayBuffer()};
 }
 const pdf=await runtime.PDFDocument.create();pdf.registerFontkit(runtime.fontkit);
 const normal=await pdf.embedFont(runtime.regularBytes,{subset:true}),bold=await pdf.embedFont(runtime.boldBytes,{subset:true});
 pdf.setTitle((english?'Accommodation Rules – ':'Ubytovací poriadok – ')+data.student_name);pdf.setCreator('Student House Bratislava · WEBU');pdf.setSubject(english?'Accommodation Rules translated from the supplied Slovak original':'Ubytovací poriadok podľa dodaného originálu');
 const width=595.28,height=841.89,margin=36,top=42.55,bottom=42.55;
 let page,y;
 const next=()=>{page=pdf.addPage([width,height]);y=height-top;};next();
 function lines(block,available){
  const result=[];let line=[],used=0;
  const push=()=>{if(line.length)result.push({parts:line,width:used});line=[];used=0;};
  for(const run of block.runs){
   const size=run.size||10,font=run.bold?bold:normal;
   for(let token of run.text.replace(/\s+/gu,' ').split(/( )/)){
    if(!token)continue;
    if(token===' '&&!line.length)continue;
    let measure=font.widthOfTextAtSize(token,size);
    if(used+measure>available&&line.length){push();if(token===' ')continue;}
    // Long identifiers must also wrap within a cell or signature field.
    if(measure>available){
     for(const char of token){const w=font.widthOfTextAtSize(char,size);if(used+w>available)push();line.push({text:char,font,size,width:w});used+=w;}
    }else{line.push({text:token,font,size,width:measure});used+=measure;}
   }
  }
  push();return result;
 }
 function paragraph(block,x,available,draw=true,start=y){
  const wrapped=lines(block,available);let at=start;
  if(!wrapped.length)return at-5;
  for(const line of wrapped){
   const size=Math.max(...line.parts.map(p=>p.size)),leading=size*1.2;
   if(draw&&at-leading<bottom){next();at=y;}
   let left=x+(block.align==='center'?(available-line.width)/2:block.align==='right'?available-line.width:0);
   if(draw)for(const part of line.parts){page.drawText(part.text,{x:left,y:at-part.size,font:part.font,size:part.size});left+=part.width;}
   at-=leading;
  }
  return at-1.5;
 }
 function render(blocks,x,available){
  for(let index=0;index<blocks.length;index++){
   const block=blocks[index];
   if(block.type==='paragraph'){
    // Keep article headings together with their following text.
    if(block.align==='center'&&block.runs.length&&y<bottom+60)next();
    if(block.field==='student_name'&&y<bottom+145)next();
    const needed=y-paragraph(block,x,available,false,y);
    if(needed<=height-top-bottom&&y-needed<bottom)next();
    y=paragraph(block,x,available);
   }else{
    const total=block.widths.reduce((sum,v)=>sum+v,0)||1;
    const header=block.repeatHeader?block.rows[0]:null;
    const rowHeightFor=row=>{let column=0;return Math.max(...row.map(cell=>{const fraction=block.widths.slice(column,column+cell.span).reduce((sum,v)=>sum+v,0)/total;column+=cell.span;return cell.blocks.reduce((h,b)=>h+(b.type==='paragraph'?1000-paragraph(b,0,available*fraction-8,false,1000):20),0);}))+8;};
    const drawRow=row=>{
     // Nested source tables become full-width content, preserving their order and wording.
     if(row.some(cell=>cell.blocks.some(b=>b.type==='table'))){for(const cell of row)render(cell.blocks,x,available);return;}
     if(row.every(cell=>cell.blocks.every(b=>b.type==='paragraph'&&!b.runs.length)))return;
     let column=0;
     const cells=row.map(cell=>{const fraction=block.widths.slice(column,column+cell.span).reduce((sum,v)=>sum+v,0)/total;column+=cell.span;return {...cell,width:available*fraction};});
     const rowHeight=Math.max(...cells.map(cell=>cell.blocks.reduce((h,b)=>h+(b.type==='paragraph'?1000-paragraph(b,0,cell.width-8,false,1000):20),0)))+8;
     if(y-rowHeight<bottom)next();
     const start=y;let left=x;
     for(const cell of cells){
      let cellY=start-4;
      for(const b of cell.blocks)if(b.type==='paragraph')cellY=paragraph(b,left+4,cell.width-8,true,cellY);
      // Draw strokes only. drawRectangle may apply a default opaque fill,
      // obscuring the text that was just rendered.
      const right=left+cell.width,base=start-rowHeight;
      for(const [a,b] of [[{x:left,y:start},{x:right,y:start}],[{x:right,y:start},{x:right,y:base}],[{x:right,y:base},{x:left,y:base}],[{x:left,y:base},{x:left,y:start}]]){
       page.drawLine({start:a,end:b,thickness:0.4,color:{type:'RGB',red:0.56,green:0.60,blue:0.65}});
      }
      left=right;
     }
     y=start-rowHeight;
    };
    if(header&&y-rowHeightFor(header)-rowHeightFor(block.rows[1])<bottom)next();
    for(const [index,row] of block.rows.entries()){
     if(header&&index>0&&y-rowHeightFor(row)<bottom){next();drawRow(header);}
     drawRow(row);
    }
    y-=5;
   }
  }
 }
 while(layoutBlocks.at(-1)?.type==='paragraph'&&!layoutBlocks.at(-1).runs.length)layoutBlocks.pop();
 render(layoutBlocks,margin,width-margin*2);
 pdf.getPages().forEach((p,i)=>p.drawText(String(i+1),{x:width-margin-10,y:23,size:9,font:normal}));
 return new File([await pdf.save()],english?'ubytovaci-poriadok-en.pdf':'ubytovaci-poriadok.pdf',{type:'application/pdf'});
}
