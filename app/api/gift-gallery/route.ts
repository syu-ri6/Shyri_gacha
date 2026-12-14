import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs",dynamic="force-dynamic";
export async function GET(){
 try{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)return NextResponse.json({error:"Server configuration incomplete"},{status:503});
  const client=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const{data,error}=await client.from("gift_mission_submissions").select("id,asset_path,submitted_at").eq("kind","illustration").eq("status","approved").eq("share_public",true).order("submitted_at",{ascending:false}).limit(100);
  if(error)throw error;
  const items=await Promise.all((data??[]).map(async row=>{const{data:signed}=await client.storage.from("shuri-gift-mission").createSignedUrl(row.asset_path,3600);return signed?{id:row.id,imageUrl:signed.signedUrl,submittedAt:row.submitted_at}:null}));
  return NextResponse.json({items:items.filter(Boolean)},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"ギャラリーを読み込めませんでした"},{status:500})}
}
