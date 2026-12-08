// WEBU reviews. Requires dedicated Cloudflare D1 and Access bindings.
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const decode=s=>JSON.parse(new TextDecoder().decode(b64(s)));
async function isAdmin(request,env){
  try{
    const domain=env.REVIEW_ACCESS_ISSUER, aud=env.REVIEW_ACCESS_AUD, admin=env.REVIEW_ADMIN_EMAIL;
    if(!domain||!aud||!admin||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain))return false;
    const token=request.headers.get('Cf-Access-Jwt-Assertion')||'';
    const parts=token.split('.');if(parts.length!==3)return false;
    const [a,b,c]=parts,head=decode(a),claims=decode(b),now=Date.now()/1000;
    if(head.alg!=='RS256'||typeof head.kid!=='string'||claims.iss!==domain||!Array.isArray(claims.aud)||!claims.aud.includes(aud)||typeof claims.exp!=='number'||claims.exp<=now||typeof claims.nbf==='number'&&claims.nbf>now||String(claims.email||'').toLowerCase()!==admin.toLowerCase())return false;
    const resp=await fetch(domain+'/cdn-cgi/access/certs');if(!resp.ok)return false;
    const keys=await resp.json();const jwk=keys.keys?.find(k=>k.kid===head.kid&&k.kty==='RSA');if(!jwk)return false;
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64(c),new TextEncoder().encode(a+'.'+b));
  }catch{return false;}
}
const sameOrigin=request=>request.headers.get('Origin')===new URL(request.url).origin;
function parseReview(p){
  const name=clean(p.name,120), email=clean(p.email,254), project=clean(p.project,160), message=clean(p.message,2000), rating=Number(p.rating);
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||message.length<10||!Number.isInteger(rating)||rating<1||rating>5||p.actual_experience!=='yes'||p.privacy_acknowledged!=='yes')return null;
  return {name,email,project,message,rating,consent:p.publication_consent==='yes'?1:0,language:p.language==='en'?'en':'sk'};
}
async function submit(request,env){
  if(!sameOrigin(request)||!request.headers.get('Content-Type')?.startsWith('application/json'))return json({success:false},403);
  const raw=await request.text();if(raw.length>16000)return json({success:false},413);
  let p;try{p=JSON.parse(raw)}catch{return json({success:false},400)}
  if(!p||typeof p!=='object'||p.botcheck)return json({success:false},400);
  const review=parseReview(p);if(!review)return json({success:false},400);
  // Stable client UUID allows safe retry if response was lost.
  const id=clean(p.review_id,36);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id))return json({success:false},400);
  const existing=await env.WEBU_REVIEWS_DB.prepare('SELECT id FROM reviews WHERE id=?').bind(id).first();
  if(existing)return json({success:true,id});
  const result=await env.WEBU_REVIEWS_DB.prepare('INSERT OR IGNORE INTO reviews(id,name,email,project,message,rating,consent,language,status) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,review.name,review.email,review.project,review.message,review.rating,review.consent,review.language,'pending').run();
  if(result.meta.changes&&env.REVIEW_WEB3FORMS_KEY){
    // Email notification is secondary: a failed notification does not lose the saved review.
    try{
      const payload={access_key:env.REVIEW_WEB3FORMS_KEY,subject:'WEBU – nová recenzia na schválenie',from_name:'WEBU Reviews',name:review.name,email:review.email,rating:review.rating,project:review.project,message:review.message,actual_experience:'yes',privacy_acknowledged:'yes',publication_consent:review.consent?'yes':'no',schvalenie:'https://www.webu.sk/reviews/admin?id='+encodeURIComponent(id)};
      const res=await fetch('https://api.web3forms.com/submit',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
      const data=await res.json();if(!res.ok||!data.success)console.warn('WEBU review notification failed',id);
    }catch{console.warn('WEBU review notification failed',id);}
  }
  return json({success:true,id},201);
}
async function publicReviews(env){
  const {results}=await env.WEBU_REVIEWS_DB.prepare("SELECT COALESCE(public_name,name) AS name, COALESCE(public_message,message) AS message,rating,language,approved_at FROM reviews WHERE status='approved' AND consent=1 ORDER BY approved_at DESC LIMIT 100").all();
  return json({reviews:results});
}
function adminPage(rows,filter){
  const cards=rows.map(r=>'<article><div class="top"><strong>'+escape(r.name)+'</strong><span>'+escape(r.status)+'</span></div><p>'+escape(r.rating)+' / 5 · '+escape(r.created_at)+'</p><p>'+escape(r.project)+'</p><p>'+escape(r.email)+'</p><blockquote>'+escape(r.message)+'</blockquote><p>Súhlas so zverejnením: '+(r.consent?'Áno':'Nie – zverejnenie je zakázané')+'</p><form method="post" action="/reviews/admin"><input type="hidden" name="id" value="'+escape(r.id)+'"><label>Verejné meno<input name="public_name" maxlength="120" value="'+escape(r.public_name??r.name)+'" required></label><label>Verejný text<textarea name="public_message" maxlength="2000" minlength="10" required>'+escape(r.public_message??r.message)+'</textarea></label><div class="actions"><button name="action" value="approve" '+(r.consent?'':'disabled')+'>Schváliť a zverejniť</button><button name="action" value="save">Uložiť úpravu</button><button name="action" value="reject" formnovalidate>Zamietnuť</button><button name="action" value="hide" formnovalidate>Skryť</button></div></form></article>').join('');
  return '<!doctype html><html lang="sk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>WEBU – správa recenzií</title><style>*{box-sizing:border-box}body{margin:0;background:#edf2f8;color:#14243a;font:16px/1.5 system-ui}main{max-width:900px;margin:auto;padding:24px}article{background:white;border:1px solid #dce5f0;padding:22px;border-radius:16px;margin:18px 0;overflow-wrap:anywhere}.top,.actions{display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap}label{display:block;margin:10px 0}input,textarea{display:block;width:100%;padding:10px;font:inherit;border:1px solid #b7c4d5;border-radius:8px}textarea{min-height:110px}button{background:#14243a;color:white;border:0;border-radius:8px;padding:12px;cursor:pointer;font:inherit}button:disabled{opacity:.45;cursor:not-allowed}blockquote{white-space:pre-wrap;margin:12px 0}a{color:#14243a}</style></head><body><main><h1>WEBU · Správa recenzií</h1><p>Recenzie sú súkromné, kým ich výslovne neschváliš. Upravuj len jazyk a zachovaj pôvodný význam.</p>'+(filter?'<p><a href="/reviews/admin">Zobraziť všetky recenzie</a></p>':'')+(cards||'<p>Žiadne recenzie.</p>')+'</main></body></html>';
}
async function admin(request,env,url){
  if(!await isAdmin(request,env))return new Response('Prístup zamietnutý.',{status:403,headers});
  if(request.method==='POST'){
    if(!sameOrigin(request))return new Response('Forbidden',{status:403,headers});
    const raw=await request.text();if(raw.length>18000)return new Response('Too large',{status:413,headers});
    const f=new URLSearchParams(raw),id=clean(f.get('id'),36),action=f.get('action');
    if(!['approve','save','reject','hide'].includes(action))return new Response('Bad request',{status:400,headers});
    const row=await env.WEBU_REVIEWS_DB.prepare('SELECT consent,status FROM reviews WHERE id=?').bind(id).first();
    if(!row)return new Response('Nenájdené',{status:404,headers});
    if(action==='approve'||action==='save'){
      const name=clean(f.get('public_name'),120),message=clean(f.get('public_message'),2000);
      if(!name||message.length<10||action==='approve'&&!row.consent)return new Response('Neplatné údaje alebo chýbajúci súhlas.',{status:400,headers});
      if(action==='approve')await env.WEBU_REVIEWS_DB.prepare("UPDATE reviews SET public_name=?,public_message=?,status='approved',approved_at=CURRENT_TIMESTAMP WHERE id=? AND consent=1").bind(name,message,id).run();
      else await env.WEBU_REVIEWS_DB.prepare('UPDATE reviews SET public_name=?,public_message=? WHERE id=?').bind(name,message,id).run();
    }else await env.WEBU_REVIEWS_DB.prepare('UPDATE reviews SET status=? WHERE id=?').bind(action==='hide'?'hidden':'rejected',id).run();
    return new Response(null,{status:303,headers:{...headers,Location:'/reviews/admin?id='+encodeURIComponent(id)}});
  }
  if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers});
  const id=url.searchParams.get('id');
  const q=id?env.WEBU_REVIEWS_DB.prepare('SELECT * FROM reviews WHERE id=?').bind(id):env.WEBU_REVIEWS_DB.prepare("SELECT * FROM reviews ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 200");
  const {results}=await q.all();
  return new Response(adminPage(results,id),{headers:{...headers,'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
export async function onRequest({request,env}){
  const url=new URL(request.url),path=url.pathname.replace(/\/$/,'');
  if(!env.WEBU_REVIEWS_DB)return json({success:false,error:'not configured'},503);
  try{
    if(path==='/reviews/public'&&request.method==='GET')return await publicReviews(env);
    if(path==='/reviews/submit'&&request.method==='POST')return await submit(request,env);
    if(path==='/reviews/admin')return await admin(request,env,url);
    return json({success:false},404);
  }catch{ return json({success:false},500); }
}
