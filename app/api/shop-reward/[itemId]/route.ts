import {NextRequest} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {SHURI_ANIMATED_GIF_B64,SHURI_BIRTHDAY_CARD_B64,SHURI_STICKER_PACK_B64,SHURI_STREAM_LOCKSCREEN_B64} from "../reward-assets";

const LEGACY_AUDIO_ITEM_ID="fca51f25-6c06-4bad-aad0-f398287a62c2";

export async function GET(req:NextRequest,{params}:{params:Promise<{itemId:string}>}){
  const {itemId}=await params;

  const auth=req.headers.get("authorization");
  if(!auth?.startsWith("Bearer "))return new Response("Unauthorized",{status:401});

  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return new Response("Server config error",{status:500});

  const supabase=createClient(url,key,{
    global:{headers:{Authorization:auth}},
    auth:{persistSession:false,autoRefreshToken:false}
  });

  const {data,error}=await supabase.rpc("shuri_get_my_sp_shop_redemptions");
  if(error)return new Response("Forbidden",{status:403});
  const redemption=(data??[]).find((x:{item_id?:string})=>x.item_id===itemId) as {reward_path?:string|null;reward_kind?:string|null}|undefined;
  if(!redemption)return new Response("Forbidden",{status:403});

  if(redemption.reward_path==="local:shuri-hp-recovery-wallpaper"){
    const bytes=await readFile(path.join(process.cwd(),"public","rewards","shuri-hp-recovery-wallpaper.jpg"));
    return new Response(new Uint8Array(bytes),{
      headers:{
        "Content-Type":"image/jpeg",
        "Content-Disposition":'attachment; filename="shuri-hp-recovery-wallpaper.jpg"',
        "Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff"
      }
    });
  }

  if(redemption.reward_path==="local:shuri-birthday-card"){
    const bytes=Buffer.from(SHURI_BIRTHDAY_CARD_B64,"base64");
    return new Response(bytes,{
      headers:{
        "Content-Type":"image/jpeg",
        "Content-Disposition":'attachment; filename="shuri-birthday-card.jpg"',
        "Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff"
      }
    });
  }

  if(redemption.reward_path==="local:shuri-stream-lockscreen"){
    const bytes=Buffer.from(SHURI_STREAM_LOCKSCREEN_B64,"base64");
    return new Response(bytes,{
      headers:{
        "Content-Type":"image/webp",
        "Content-Disposition":'attachment; filename="shuri-stream-lockscreen.webp"',
        "Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff"
      }
    });
  }

  if(redemption.reward_path==="local:shuri-animated-gif"){
    const bytes=Buffer.from(SHURI_ANIMATED_GIF_B64,"base64");
    return new Response(bytes,{
      headers:{
        "Content-Type":"image/gif",
        "Content-Disposition":'attachment; filename="shuri-animated.gif"',
        "Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff"
      }
    });
  }

  if(redemption.reward_path==="local:shuri-sticker-pack"){
    const bytes=Buffer.from(SHURI_STICKER_PACK_B64,"base64");
    return new Response(bytes,{
      headers:{
        "Content-Type":"image/jpeg",
        "Content-Disposition":'attachment; filename="shuri-sticker-pack.jpg"',
        "Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff"
      }
    });
  }

  const letterAsset=redemption.reward_path==="local:shuri-letter-pink"?"letter-thanks-pink.jpeg":redemption.reward_path==="local:shuri-letter-blue"?"letter-cheer-blue.jpeg":null;
  if(letterAsset){
    const bytes=await readFile(path.join(process.cwd(),"public","rewards",letterAsset));
    return new Response(new Uint8Array(bytes),{
      headers:{
        "Content-Type":"image/jpeg",
        "Content-Disposition":'attachment; filename="'+letterAsset+'"',
        "Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff"
      }
    });
  }

    if(itemId!==LEGACY_AUDIO_ITEM_ID||redemption.reward_path!=="local:nandeyanen")return new Response("Not found",{status:404});

  const b64=
    (process.env.TEST_REWARD_NANDEYANEN_B64_0??"")+
    (process.env.TEST_REWARD_NANDEYANEN_B64_1??"")+
    (process.env.TEST_REWARD_NANDEYANEN_B64_2A??"")+
    (process.env.TEST_REWARD_NANDEYANEN_B64_2B??"")+
    (process.env.TEST_REWARD_NANDEYANEN_B64_2C??"")+
    (process.env.TEST_REWARD_NANDEYANEN_B64_2D??"");

  if(b64.length!==11484)return new Response("Reward asset unavailable",{status:503});
  const bytes=Buffer.from(b64,"base64");

  return new Response(bytes,{
    headers:{
      "Content-Type":"audio/mpeg",
      "Content-Disposition":'attachment; filename="nandeyanen.mp3"',
      "Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff"
    }
  });
}
