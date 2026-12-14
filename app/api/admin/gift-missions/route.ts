import {NextRequest,NextResponse} from "next/server";
import {createClient,type User} from "@supabase/supabase-js";
export const runtime="nodejs",dynamic="force-dynamic";
const BUCKET="shuri-gift-mission";
function config(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY,adminEmail=process.env.ADMIN_EMAIL;if(!url||!anon||!service||!adminEmail)throw new Error("Server configuration incomplete");return{url,anon,service,adminEmail}}
async function admin(req:NextRequest){
 const cfg=config(),token=req.headers.get("authorization")?.replace(/^Bearer /i,"");if(!token)return{user:null as User|null,error:"ログインしてください",cfg};
 const auth=createClient(cfg.url,cfg.anon,{auth:{autoRefreshToken:false,persistSession:false}}),{data,error}=await auth.auth.getUser(token),user=data.user;
 if(error||!user?.email||user.email.toLowerCase()!==cfg.adminEmail.toLowerCase()||!user.email_confirmed_at)return{user:null as User|null,error:"管理者権限がありません",cfg};
 return{user,error:null,cfg};
}
function fail(message:string,status=400){return NextResponse.json({error:message},{status})}
export async function POST(req:NextRequest){
 try{
  const{user,error,cfg}=await admin(req);if(error||!user)return fail(error||"管理者権限がありません",403);
  const client=createClient(cfg.url,cfg.service,{auth:{autoRefreshToken:false,persistSession:false}}),body=await req.json();
  if(body.action==="list"){
   const{data,error:e}=await client.from("gift_mission_submissions").select("id,user_id,kind,body,post_url,asset_path,asset_mime_type,share_public,status,submitted_at,reviewed_at,admin_note").order("submitted_at",{ascending:false}).limit(200);if(e)throw e;
   const rows=data??[],ids=[...new Set(rows.map(row=>row.user_id))];
   const{data:profiles,error:pe}=ids.length?await client.from("profiles").select("id,reality_name,verification_status").in("id",ids):{data:[],error:null};if(pe)throw pe;
   const byId=new Map((profiles??[]).map(profile=>[profile.id,profile]));
   const items=await Promise.all(rows.map(async row=>{let imageUrl:string|null=null;if(row.asset_path){const{data:signed}=await client.storage.from(BUCKET).createSignedUrl(row.asset_path,3600);imageUrl=signed?.signedUrl??null}return{...row,profile:byId.get(row.user_id)??null,imageUrl}}));
   return NextResponse.json({items},{headers:{"Cache-Control":"no-store"}});
  }
  if(body.action==="review"){
   if(typeof body.submissionId!=="string"||!["approved","rejected"].includes(body.decision))return fail("確認内容を確認してください");
   const note=typeof body.note==="string"?body.note.slice(0,500):"",{error:e}=await client.rpc("shuri_admin_review_gift_mission",{target_submission:body.submissionId,decision:body.decision,reviewer_id:user.id,review_note:note});
   if(e)throw e;return NextResponse.json({ok:true});
  }
  return fail("Unknown action");
 }catch(e){return fail(e instanceof Error?e.message:"処理に失敗しました",500)}
}
