const allowed=new Set(["https://www.webu.sk","https://webu.sk","https://studenthousebratislavanew.wordpress.com","https://www.student-house.sk","https://student-house.sk"]);
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin",...(allowed.has(origin)?{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type"}:{})};
 const reply=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers});
 if(!allowed.has(origin))return reply(403,{ok:false});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{ok:false});
 try{
 if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length")||0)>12000)return reply(400,{ok:false});
 const raw=await req.text();if(raw.length>12000)return reply(400,{ok:false});
 const x=JSON.parse(raw);
 if(!x||typeof x!=="object"||Array.isArray(x)||x.website)return reply(400,{ok:false});
 const clean=(v:unknown,n:number)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=n&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():"";
 const iso=(v:unknown)=>{if(typeof v!=="string"||!/^\d{2}\.\d{2}\.\d{4}$/.test(v))return "";const [d,m,y]=v.split(".");const s=y+"-"+m+"-"+d;const t=new Date(s+"T00:00:00Z");return !Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===s?s:"";};
 const first=clean(x.first,80),last=clean(x.last,80),email=clean(x.email,254).toLowerCase(),nationality=clean(x.nationality,100),birth=iso(x.birth),move=iso(x.move);
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Bratislava",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 if(!first||!last||!nationality||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!birth||birth<"1900-01-01"||birth>today||!move||move<today||!Number.isInteger(x.years)||x.years<1||x.years>100||![1,2].includes(x.occupants)||!["sk","en","ru","uk"].includes(x.lang)||x.gdpr!==true||typeof x.id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x.id))return reply(400,{ok:false,code:"invalid"});
 const note=x.note===undefined?"":typeof x.note==="string"?x.note.trim():null;
 if(note===null||note.length>1500||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note))return reply(400,{ok:false,code:"invalid"});
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),base=Deno.env.get("SUPABASE_URL");if(!key||!base)return reply(503,{ok:false});
 const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key+"|apartment|"+ip)))).map(v=>v.toString(16).padStart(2,"0")).join("");
 const res=await fetch(base+"/rest/v1/rpc/submit_apartment_rental",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_id:x.id,p_first:first,p_last:last,p_email:email,p_birth:birth,p_nationality:nationality,p_years:x.years,p_move:move,p_occupants:x.occupants,p_lang:x.lang,p_privacy:true,p_hash:hash,p_note:note})});
 if(!res.ok)return reply(503,{ok:false});
 const result=await res.json();return result==="ok"?reply(201,{ok:true}):result==="rate_limited"?reply(429,{ok:false,code:"rate_limited"}):reply(400,{ok:false,code:"invalid"});
 }catch{return reply(400,{ok:false});}
});