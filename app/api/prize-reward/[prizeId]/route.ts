import {createClient} from "@supabase/supabase-js";
import {NextRequest} from "next/server";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(req:NextRequest,{params}:{params:Promise<{prizeId:string}>}){
  const auth=req.headers.get("authorization");
  if(!auth?.startsWith("Bearer "))return new Response("Unauthorized",{status:401});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return new Response("Server configuration error",{status:500});
  const client=createClient(url,key,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error:authError}=await client.auth.getUser(auth.slice(7));
  if(authError||!user.user)return new Response("Unauthorized",{status:401});
  const {prizeId}=await params;
  const {data,error}=await client.rpc("shuri_get_collection_v3");
  if(error)return new Response("Forbidden",{status:403});
  const item=(data??[]).find((x:{prize_id:string})=>x.prize_id===prizeId) as
    {download_path:string|null;download_url:string|null;download_kind:string|null}|undefined;
  if(!item)return new Response("Forbidden",{status:403});
  let blob:Blob;
  try{
    if(item.download_path){
      const result=await client.storage.from("shuri-gacha-assets").download(item.download_path);
      if(result.error||!result.data)return new Response("Reward unavailable",{status:404});
      blob=result.data;
    }else{
      const source=new URL(item.download_url||"");
      if(source.protocol!=="https:"||source.hostname!=="3m4vrs2ocan2scmc.public.blob.vercel-storage.com"||
        !source.pathname.startsWith("/rewards/audio/"))return new Response("Reward unavailable",{status:404});
      const response=await fetch(source,{redirect:"error",cache:"no-store"});
      if(!response.ok)return new Response("Reward unavailable",{status:502});
      blob=await response.blob();
    }
  }catch{return new Response("Reward unavailable",{status:404});}
  const headers:Record<string,string>={
    "Content-Type":blob.type|| (item.download_kind==="audio"?"audio/mpeg":"application/octet-stream"),
    "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"
  };
  if(req.nextUrl.searchParams.get("download")==="1")headers["Content-Disposition"]="attachment";
  return new Response(blob,{headers});
}
