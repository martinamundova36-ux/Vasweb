import {queueExistingRegistrationReceipt} from './receipt.js';
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const client = createClient(SUPABASE_URL,SECRET,{auth:{persistSession:false}});
// Compatibility for the existing Student House registration until its domain goes live.
const LEGACY_TENANT = "ae045243-98f0-4f22-a736-d33a92f9ba61";
const LEGACY_ORIGINS = new Set(["https://www.webu.sk","https://webu.sk"]);
// A registration can target another residence only through a previously verified HTTPS domain.
async function resolveTenant(origin:string):Promise<string|null> {
 if(!origin || LEGACY_ORIGINS.has(origin))return LEGACY_TENANT;
 let url:URL;
 try{url=new URL(origin);}catch{return null;}
 if(url.protocol!=="https:" || url.port || url.username || url.password || url.origin!==origin)return null;
 const {data:domain,error}=await client.from("organization_domains")
  .select("tenant_id").eq("hostname",url.hostname.toLowerCase()).not("verified_at","is",null).maybeSingle();
 if(error){console.error("registration_domain_lookup_failure",error.code);throw new Error("domain_lookup_failed");}
 if(!domain)return null;
 const {data:org,error:orgError}=await client.from("organizations")
  .select("id").eq("id",domain.tenant_id).eq("active",true).maybeSingle();
 if(orgError){console.error("registration_org_lookup_failure",orgError.code);throw new Error("org_lookup_failed");}
 return org?.id||null;
}
const encoder = new TextEncoder();

function asText(x:unknown,max:number):string {
 return typeof x==="string" ? x.trim().normalize("NFC").slice(0,max) : "";
}
function isDate(s:string):boolean {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const n=Date.parse(s+"T12:00:00Z");
 return Number.isFinite(n) && new Date(n).toISOString().startsWith(s);
}
function cors(origin:string):Record<string,string> {
 return {"Access-Control-Allow-Origin":origin||"https://www.webu.sk","Vary":"Origin","Access-Control-Allow-Headers":"content-type, apikey, authorization, x-client-info, x-retry-count, traceparent, tracestate, baggage","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
}
function safeResponse(body:unknown,status:number,origin:string) {
 return new Response(JSON.stringify(body),{status,headers:cors(origin)});
}

Deno.serve(async(request:Request)=>{
 const origin=request.headers.get("origin")||"";
 let tenantId:string|null=null;
 try{tenantId=await resolveTenant(origin);}catch{
  return new Response(JSON.stringify({error:"temporarily_unavailable"}),{status:503,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 }
 if(!tenantId)return new Response(JSON.stringify({error:"origin_forbidden"}),{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors(origin)});
 if(request.method!=="POST") return safeResponse({error:"method_not_allowed"},405,origin);
 const multipart=(request.headers.get("content-type")||"").toLowerCase().startsWith("multipart/form-data;");
 if(Number(request.headers.get("content-length")||"0")>(multipart?3100000:16384)) return safeResponse({error:"payload_too_large"},413,origin);
 try {
  if(!multipart&&!(request.headers.get("content-type")||"").toLowerCase().includes("application/json"))
    return safeResponse({error:"json_required"},415,origin);
  const form=multipart?await request.formData():null;
  const application=form?.get("application");
  if(form&&(typeof application!=="string"||application.length>16384))return safeResponse({error:"invalid_request"},400,origin);
  const body=form?JSON.parse(application as string):await request.json();
  if(!body || typeof body!=="object")return safeResponse({error:"invalid_request"},400,origin);
  if(body.website) return safeResponse({ok:true},200,origin);
  const applicant_note=asText(body.applicant_note,1500);
  const first_name=asText(body.first_name,80);
  const last_name=asText(body.last_name,80);
  const email=asText(body.email,254).toLowerCase();
  // Contract numbers and verified room assignments are written by reception only.
  // Ignore any attempted contract_number in public submissions.
  const accommodation_from=asText(body.accommodation_from,10);
  const accommodation_to=asText(body.accommodation_to,10);
  const permanent_address=asText(body.permanent_address,500);
  const nationality=asText(body.nationality,80);
  const telephone=asText(body.telephone,60);
  const gender=asText(body.gender,16);
  const date_of_birth=asText(body.date_of_birth,10);
  const school=asText(body.school,250);
  const parent_contact_email=asText(body.parent_contact_email,254);
  const preferred_room_type=asText(body.preferred_room_type,120);
  const arrival=asText(body.expected_arrival,10);
  const duration=body.preferred_duration_months;
  let computedEnd='';
  if(isDate(accommodation_from)&&[5,10,12].includes(duration)){
   const [year,month]=accommodation_from.split('-').map(Number);
   if(year>=2000&&year<=2099)computedEnd=new Date(Date.UTC(year,month-1+duration,0)).toISOString().slice(0,10);
  }
  if(accommodation_from.slice(8)!=='01'||!computedEnd||accommodation_to!==computedEnd||!isDate(arrival)||arrival<accommodation_from||arrival.slice(0,7)!==accommodation_from.slice(0,7)){
   return safeResponse({error:'invalid_stay_dates'},400,origin);
  }
  const genderValid=['male','female','other'].includes(gender);
  const parentValid=!parent_contact_email||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(parent_contact_email);
  if(![true,"true"].includes(body.privacy_acknowledged) || first_name.length<1 || last_name.length<1 ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !genderValid || !parentValid || !telephone || !nationality || !school || !date_of_birth || !preferred_room_type ||
    (date_of_birth&&(!isDate(date_of_birth)||date_of_birth>new Date().toISOString().slice(0,10))) ||
    (arrival&&(!isDate(arrival)||arrival>accommodation_to)) ||
    !isDate(accommodation_from)||!isDate(accommodation_to)||accommodation_to<=accommodation_from) {
     return safeResponse({error:"invalid_fields"},400,origin);
  }
  const wantsPassword=Object.hasOwn(body,'password');
  // Student House can submit a full questionnaire without choosing credentials.
  const registrationWithoutPassword=!!form&&tenantId===LEGACY_TENANT&&!wantsPassword;
  if(wantsPassword&&(typeof body.password!=='string'||body.password.length<12||body.password.length>200||body.password!==body.password_confirmation||!telephone||!nationality||!date_of_birth||!preferred_room_type||!arrival))return safeResponse({error:'invalid_fields'},400,origin);
  const identity_document_number=asText(body.identity_document_number,100);
  const iban=asText(body.iban,80);
  let photo:File|null=null;
  if(form){
   const upload=form.get("photo");
   if((!wantsPassword&&!registrationWithoutPassword)||permanent_address.length<5||identity_document_number.length<4||!parent_contact_email||school.length<2||nationality.length<2||telephone.length<6||!iban||!gender||typeof body.own_refrigerator!=="boolean"||!(upload instanceof File)||upload.size<8||upload.size>3000000)
    return safeResponse({error:"invalid_fields"},400,origin);
   const signature=new Uint8Array(await upload.slice(0,8).arrayBuffer());
   const jpeg=signature[0]===255&&signature[1]===216&&signature[2]===255;
   const png=signature.every((value,index)=>value===[137,80,78,71,13,10,26,10][index]);
   if(!((jpeg&&upload.type==="image/jpeg")||(png&&upload.type==="image/png")))return safeResponse({error:"invalid_photo"},400,origin);
   photo=upload;
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("cf-connecting-ip") || "unidentified";
  const secretKey=await crypto.subtle.importKey("raw",encoder.encode(SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature=await crypto.subtle.sign("HMAC",secretKey,encoder.encode(forwarded));
  const p_hash=Array.from(new Uint8Array(signature)).map(v=>v.toString(16).padStart(2,"0")).join("");
  const {data:allowed,error:rateError}=await client.rpc("registration_rate_allowed",{p_hash});
  if(rateError){console.error("registration_rate_failure",rateError.code);return safeResponse({error:"temporarily_unavailable"},503,origin)}
  if(!allowed)return safeResponse({error:"too_many_requests"},429,origin);
  const since = new Date(Date.now()-14*24*60*60*1000).toISOString();
  const {data:recent,error:recentError}=await client.from("registration_requests")
    .select("id,email,status,correction_token_hash,correction_expires_at").eq("tenant_id",tenantId).eq("email",email)
    .in("status",["pending","correction_requested"]).gte("created_at",since).order("created_at",{ascending:false}).limit(1);
  if(recentError){console.error("registration_duplicate_check",recentError.code);return safeResponse({error:"temporarily_unavailable"},503,origin)}
  if(recent?.length){
   try{await queueExistingRegistrationReceipt(client,tenantId,recent[0]);}
   catch{console.error("registration_receipt_queue_failed");}
   return safeResponse({ok:true,already_registered:true},200,origin);
  }
  let newUserId:string|null=null;
  if(wantsPassword||registrationWithoutPassword){
   // The pending identity owns the private photo. No residence membership is granted.
   // In registration-only mode there is no student-selected password; activation comes later.
   const {data:account,error:accountError}=await client.auth.admin.createUser({email,email_confirm:false,...(wantsPassword?{password:body.password}:{})});
   if(accountError||!account?.user?.id){
    if(['email_exists','user_already_exists','identity_already_exists'].includes(String(accountError?.code||'')))return safeResponse({error:'email_already_registered'},409,origin);
    return safeResponse({error:'account_exists_or_unavailable'},409,origin);
   }
   newUserId=account.user.id;
  }
  const bucket=client.storage.from("residence-portal-files");
  const path=photo&&newUserId?"photos/"+tenantId+"/"+newUserId+"/"+crypto.randomUUID()+(photo.type==="image/png"?".png":".jpg"):null;
  if(path&&photo){
   const {error:uploadError}=await bucket.upload(path,photo,{contentType:photo.type,cacheControl:"60",upsert:false});
   if(uploadError){
    if(newUserId)await client.auth.admin.deleteUser(newUserId);
    return safeResponse({error:"temporarily_unavailable"},503,origin);
   }
  }
  const {data:created,error:registrationError}=await client.rpc('residence_submit_registration',{p_tenant:tenantId,p_data:{first_name,last_name,email,applicant_note,accommodation_from,accommodation_to,permanent_address,nationality,telephone,gender,date_of_birth,school,parent_contact_email,preferred_room_type,expected_arrival:arrival,preferred_duration_months:duration,...(path&&photo?{identity_document_number,iban,own_refrigerator:body.own_refrigerator,photo_path:path,photo_type:photo.type,photo_size:photo.size,photo_user_id:newUserId}:{})}});
  if(path&&(registrationError||!created?.id||created.existing===true))await bucket.remove([path]);
  if(created?.existing===true&&newUserId)await client.auth.admin.deleteUser(newUserId);
  if(registrationError||!created?.id){
   console.error('registration_transaction_failed',registrationError?.code);
   if(newUserId){const {error:cleanupError}=await client.auth.admin.deleteUser(newUserId);if(cleanupError)console.error('registration_auth_cleanup_failed',cleanupError.code);}
   return safeResponse({error:'temporarily_unavailable'},503,origin);
  }
  return safeResponse({ok:true,already_registered:created.existing===true},created.existing===true?200:201,origin);
 }catch(e){console.error("registration_invalid_request",e instanceof Error?e.name:"error");return safeResponse({error:"invalid_request"},400,origin)}
});