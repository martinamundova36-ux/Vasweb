import {rulesSource} from './templates/accommodation-rules-source.js?v=20261128-native-rules';
export {rulesSource};
const textOf=block=>block.type==='paragraph'?block.runs.map(r=>r.text).join(''):block.rows.flatMap(row=>row.map(cell=>cell.blocks.map(textOf).join('\n'))).join('\n');
export const originalRulesText=()=>rulesSource.blocks.map(textOf).join('\n');
export function personalizedRules(data){
 for(const key of ['student_name','room_number','contract_number','signature_place','signature_date'])if(!String(data[key]??'').trim())throw Error('Doplň údaj: '+({student_name:'meno a priezvisko',room_number:'číslo izby',contract_number:'číslo zmluvy',signature_place:'miesto podpisu',signature_date:'dátum podpisu'})[key]);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data.signature_date))throw Error('Skontroluj dátum podpisu.');
 const date=data.signature_date.split('-').reverse().join('.');
 const replace=block=>{
  if(block.type==='table')return {...block,rows:block.rows.map(row=>row.map(cell=>({...cell,blocks:cell.blocks.map(replace)})))};
  const values={student_name:'Meno a priezvisko: '+data.student_name,room_number:'Číslo izby: '+data.room_number,signature:'Podpis: ______________________________',signature_date:(data.signature_place==='Bratislava'?'V Bratislave':data.signature_place)+': '+date};
  return block.field?{...block,runs:[{text:values[block.field],bold:false,size:10}]}:{...block,runs:block.runs.map(r=>({...r}))};
 };
 const blocks=rulesSource.blocks.map(replace);
 const room=blocks.findIndex(b=>b.field==='room_number');
 blocks.splice(room+1,0,{type:'paragraph',align:'left',runs:[{text:'Číslo zmluvy: '+data.contract_number,size:10,bold:false}]});
 return blocks;
}
// This creates every page from source text. No PDF attachment or AcroForm is read or copied.
export async function accommodationRulesDocument(data,runtime){
 const blocks=personalizedRules(data);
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
 pdf.setTitle('Ubytovací poriadok – '+data.student_name);pdf.setCreator('Student House Bratislava · WEBU');pdf.setSubject('Ubytovací poriadok podľa dodaného originálu');
 const width=595.28,height=841.89,margin=28.35,top=42.55,bottom=42.55;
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
   const size=Math.max(...line.parts.map(p=>p.size)),leading=size*1.15;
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
    for(const row of block.rows){
     // Nested source tables become full-width content, preserving their order and wording.
     if(row.some(cell=>cell.blocks.some(b=>b.type==='table'))){for(const cell of row)render(cell.blocks,x,available);continue;}
     if(row.every(cell=>cell.blocks.every(b=>b.type==='paragraph'&&!b.runs.length)))continue;
     let column=0;
     const cells=row.map(cell=>{const fraction=block.widths.slice(column,column+cell.span).reduce((sum,v)=>sum+v,0)/total;column+=cell.span;return {...cell,width:available*fraction};});
     const rowHeight=Math.max(...cells.map(cell=>cell.blocks.reduce((h,b)=>h+(b.type==='paragraph'?1000-paragraph(b,0,cell.width-8,false,1000):20),0)))+8;
     if(y-rowHeight<bottom)next();
     const start=y;let left=x;
     for(const cell of cells){
      let cellY=start-4;
      for(const b of cell.blocks)if(b.type==='paragraph')cellY=paragraph(b,left+4,cell.width-8,true,cellY);
      page.drawRectangle({x:left,y:start-rowHeight,width:cell.width,height:rowHeight,borderWidth:0.4});left+=cell.width;
     }
     y=start-rowHeight;
    }
    y-=5;
   }
  }
 }
 while(blocks.at(-1)?.type==='paragraph'&&!blocks.at(-1).runs.length)blocks.pop();
 render(blocks,margin,width-margin*2);
 pdf.getPages().forEach((p,i)=>p.drawText(String(i+1),{x:width-margin-10,y:23,size:9,font:normal}));
 return new File([await pdf.save()],'ubytovaci-poriadok.pdf',{type:'application/pdf'});
}
