import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs",dynamic="force-dynamic";
const BUCKET="shuri-gacha-gift-submissions";
export async function GET(){
 try{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!url||!key)throw new Error("Supabase configuration incomplete");
  const client=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}}),{data,error}=await client.rpc("shuri_get_public_gift_gallery");if(error)throw error;
  const items=await Promise.all((data??[]).map(async(row:{id:string;asset_path:string;submitted_at:string})=>{
   const{data:signed,error:signError}=await client.storage.from(BUCKET).createSignedUrl(row.asset_path,3600);if(signError)throw signError;
   return signed?{id:row.id,imageUrl:signed.signedUrl,submittedAt:row.submitted_at}:null;
  }));
  return NextResponse.json({items:items.filter(Boolean)},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"ギャラリーを読み込めませんでした"},{status:500})}
}
