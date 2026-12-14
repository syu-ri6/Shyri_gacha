import {NextRequest,NextResponse} from "next/server";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
export const runtime="nodejs",dynamic="force-dynamic";
const BUCKET="shuri-gacha-gift-submissions";
function clientForToken(token:string):SupabaseClient{const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!url||!anon)throw new Error("Supabase configuration incomplete");return createClient(url,anon,{auth:{autoRefreshToken:false,persistSession:false},global:{headers:{Authorization:`Bearer ${token}`}}})}
function fail(message:string,status=400){return NextResponse.json({error:message},{status})}
export async function POST(req:NextRequest){
 try{
  const token=req.headers.get("authorization")?.replace(/^Bearer /i,"");if(!token)return fail("ログインしてください",401);
  const client=clientForToken(token),{data:authData,error:authError}=await client.auth.getUser(token);
  if(authError||!authData.user)return fail("管理者としてログインしてください",403);
  const body=await req.json();
  if(body.action==="list"){
   const{data,error}=await client.rpc("shuri_admin_list_gift_mission_submissions");if(error)throw error;
   const items=await Promise.all((data??[]).map(async(row:{asset_path:string|null;reality_name:string|null;verification_status:string;[key:string]:unknown})=>{
    let imageUrl:string|null=null;
    if(row.asset_path){const{data:signed,error:signError}=await client.storage.from(BUCKET).createSignedUrl(row.asset_path,3600);if(signError)throw signError;imageUrl=signed?.signedUrl??null}
    const{reality_name,verification_status,...rest}=row;
    return{...rest,profile:{reality_name,verification_status},imageUrl};
   }));
   return NextResponse.json({items},{headers:{"Cache-Control":"no-store"}});
  }
  if(body.action==="review"){
   if(typeof body.submissionId!=="string"||!["approved","rejected"].includes(body.decision))return fail("確認内容を確認してください");
   const note=typeof body.note==="string"?body.note.slice(0,500):"";
   const{error}=await client.rpc("shuri_admin_review_gift_mission",{target_submission:body.submissionId,decision:body.decision,review_note:note});if(error)throw error;
   return NextResponse.json({ok:true});
  }
  return fail("操作内容を確認してください");
 }catch(e){return fail(e instanceof Error?e.message:"処理に失敗しました",500)}
}
