import {NextRequest,NextResponse} from "next/server";
import {createClient,type SupabaseClient,type User} from "@supabase/supabase-js";
export const runtime="nodejs",dynamic="force-dynamic";
const BUCKET="shuri-gacha-gift-submissions";
type Kind="illustration"|"letter"|"birthday_post"|"voice_message"|"stream_memory"|"handmade_photo"|"birthday_video";
const kinds:Kind[]=["illustration","letter","birthday_post","voice_message","stream_memory","handmade_photo","birthday_video"];
const extByMime:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","audio/mp4":"m4a","audio/x-m4a":"m4a","audio/m4a":"m4a","audio/mpeg":"mp3","audio/wav":"wav","audio/x-wav":"wav","audio/webm":"webm","audio/aac":"aac","audio/ogg":"ogg","video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov"};
function config(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!url||!anon)throw new Error("Supabase configuration incomplete");return{url,anon}}
function clientForToken(token:string):SupabaseClient{const{url,anon}=config();return createClient(url,anon,{auth:{autoRefreshToken:false,persistSession:false},global:{headers:{Authorization:`Bearer ${token}`}}})}
async function authUser(req:NextRequest):Promise<{user:User|null;token:string|null;client:SupabaseClient|null;error:string|null}>{
 const token=req.headers.get("authorization")?.replace(/^Bearer /i,"");if(!token)return{user:null,token:null,client:null,error:"ログインしてください"};
 const client=clientForToken(token),{data,error}=await client.auth.getUser(token);
 return{user:error?null:data.user,token,client,error:error?"ログイン状態を確認できませんでした":null};
}
function fail(message:string,status=400){return NextResponse.json({error:message},{status})}
export async function GET(req:NextRequest){
 try{
  const{user,error,client}=await authUser(req);if(error||!user||!client)return fail(error||"ログインしてください",401);
  const{data,error:e}=await client.rpc("shuri_get_my_gift_missions");if(e)throw e;
  return NextResponse.json({submissions:data??[]},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return fail(e instanceof Error?e.message:"読み込みに失敗しました",500)}
}
export async function POST(req:NextRequest){
 let client:SupabaseClient|null=null,uploadedPath:string|null=null;
 try{
  const{user,error,client:authedClient}=await authUser(req);if(error||!user||!authedClient)return fail(error||"ログインしてください",401);client=authedClient;
  const form=await req.formData(),kindValue=form.get("kind");
  if(typeof kindValue!=="string"||!kinds.includes(kindValue as Kind))return fail("ミッションの種類を確認してください");
  const kind=kindValue as Kind;
  let body:string|null=null,postUrl:string|null=null,assetPath:string|null=null,assetMime:string|null=null,sharePublic=false;
  const mediaKind=kind==="illustration"||kind==="handmade_photo"?"image":kind==="voice_message"?"audio":kind==="birthday_video"?"video":null;
  if(mediaKind){
   const file=form.get("file");if(!file||typeof file==="string")return fail("ファイルを選んでください");
   const mime=file.type.toLowerCase(),ext=extByMime[mime];
   if(!ext||!mime.startsWith(`${mediaKind}/`))return fail(mediaKind==="image"?"JPEG・PNG・WebP・GIF画像を選んでください":mediaKind==="audio"?"対応する音声ファイルを選んでください":"MP4・WebM・MOV動画を選んでください");
   const maxBytes=mediaKind==="image"?8*1024*1024:mediaKind==="audio"?10*1024*1024:25*1024*1024;
   if(file.size<1||file.size>maxBytes)return fail(mediaKind==="image"?"画像は8MB以下にしてください":mediaKind==="audio"?"音声は10MB以下にしてください":"動画は25MB以下にしてください");
   sharePublic=kind==="illustration"&&form.get("sharePublic")==="yes";
   assetPath=`${user.id}/${crypto.randomUUID()}.${ext}`;assetMime=mime;
   const{error:e}=await client.storage.from(BUCKET).upload(assetPath,file,{contentType:mime,upsert:false});if(e)throw e;uploadedPath=assetPath;
  }else if(kind==="letter"||kind==="stream_memory"){
   body=String(form.get("body")||"").trim();if(!body)return fail("内容を入力してください");
   const max=kind==="letter"?5000:500;if(body.length>max)return fail(kind==="letter"?"手紙は5,000文字以内にしてください":"思い出メッセージは500文字以内にしてください");
  }else{
   postUrl=String(form.get("postUrl")||"").trim();let parsed:URL;try{parsed=new URL(postUrl)}catch{return fail("投稿URLを確認してください")}
   if(parsed.protocol!=="https:"||!(["x.com","www.x.com","twitter.com","www.twitter.com"].includes(parsed.hostname.toLowerCase())))return fail("Xの投稿URL（https://x.com/...）を入力してください");
  }
  const{data,error:e}=await client.rpc("shuri_submit_gift_mission",{mission_kind:kind,mission_body:body,mission_post_url:postUrl,mission_asset_path:assetPath,mission_asset_mime_type:assetMime,mission_share_public:sharePublic});
  if(e)throw e;
  const previousPath=Array.isArray(data)?data[0]?.previous_asset_path:null;
  if(previousPath)await client.storage.from(BUCKET).remove([previousPath]);
  return NextResponse.json({ok:true});
 }catch(e){if(uploadedPath&&client){try{await client.storage.from(BUCKET).remove([uploadedPath])}catch{}}return fail(e instanceof Error?e.message:"送信に失敗しました",500)}
}
