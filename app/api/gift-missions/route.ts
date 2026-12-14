import {NextRequest,NextResponse} from "next/server";
import {createClient,type User} from "@supabase/supabase-js";
export const runtime="nodejs",dynamic="force-dynamic";
const BUCKET="shuri-gift-mission";
type Kind="illustration"|"letter"|"birthday_post"|"voice_message"|"stream_memory"|"handmade_photo"|"birthday_video";
const extByMime:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","audio/mp4":"m4a","audio/x-m4a":"m4a","audio/m4a":"m4a","audio/mpeg":"mp3","audio/wav":"wav","audio/x-wav":"wav","audio/webm":"webm","audio/aac":"aac","audio/ogg":"ogg","video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov"};
function config(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!anon||!service)throw new Error("Server configuration incomplete");return{url,anon,service}}
async function authUser(req:NextRequest):Promise<{user:User|null;error:string|null}>{
 const token=req.headers.get("authorization")?.replace(/^Bearer /i,"");if(!token)return{user:null,error:"ログインしてください"};
 const{url,anon}=config(),auth=createClient(url,anon,{auth:{autoRefreshToken:false,persistSession:false}}),{data,error}=await auth.auth.getUser(token);
 return{user:error?null:data.user,error:error?"ログイン状態を確認できませんでした":null};
}
function db(){const{url,service}=config();return createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}})}
function fail(message:string,status=400){return NextResponse.json({error:message},{status})}
export async function GET(req:NextRequest){
 try{
  const{user,error}=await authUser(req);if(error||!user)return fail(error||"ログインしてください",401);
  const{data,error:e}=await db().from("gift_mission_submissions").select("id,kind,status,share_public,submitted_at,reviewed_at,admin_note").eq("user_id",user.id).order("submitted_at",{ascending:false});
  if(e)throw e;return NextResponse.json({submissions:data??[]},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return fail(e instanceof Error?e.message:"読み込みに失敗しました",500)}
}
export async function POST(req:NextRequest){
 let uploadedPath:string|null=null;
 try{
  const{user,error}=await authUser(req);if(error||!user)return fail(error||"ログインしてください",401);
  const form=await req.formData(),kind=form.get("kind");
  const allowed:Kind[]=["illustration","letter","birthday_post","voice_message","stream_memory","handmade_photo","birthday_video"];
  if(typeof kind!=="string"||!allowed.includes(kind as Kind))return fail("ミッションの種類を確認してください");
  const client=db(),{data:existing,error:lookupError}=await client.from("gift_mission_submissions").select("id,status,asset_path").eq("user_id",user.id).eq("kind",kind).maybeSingle();
  if(lookupError)throw lookupError;if(existing&&existing.status!=="rejected")return fail("このミッションはすでに送信済みです",409);
  let body:string|null=null,postUrl:string|null=null,assetPath:string|null=null,assetMime:string|null=null,sharePublic=false;
  const mediaKind=kind==="illustration"||kind==="handmade_photo"?"image":kind==="voice_message"?"audio":kind==="birthday_video"?"video":null;
  if(mediaKind){
   const file=form.get("file");if(!file||typeof file==="string")return fail("ファイルを選んでください");
   const mime=file.type.toLowerCase(),ext=extByMime[mime];
   if(!ext||!mime.startsWith(mediaKind+"/"))return fail(mediaKind==="image"?"JPEG・PNG・WebP・GIF画像を選んでください":mediaKind==="audio"?"対応する音声ファイルを選んでください":"MP4・WebM・MOV動画を選んでください");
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
   if(parsed.protocol!=="https:"||!["x.com","www.x.com","twitter.com","www.twitter.com"].includes(parsed.hostname.toLowerCase()))return fail("Xの投稿URL（https://x.com/...）を入力してください");
  }
  const values={user_id:user.id,kind,body,post_url:postUrl,asset_path:assetPath,asset_mime_type:assetMime,share_public:sharePublic,status:"pending",submitted_at:new Date().toISOString(),reviewed_at:null,reviewed_by:null,admin_note:null,updated_at:new Date().toISOString()};
  if(existing){
   const{data:updated,error:e}=await client.from("gift_mission_submissions").update(values).eq("id",existing.id).eq("status","rejected").select("id").maybeSingle();
   if(e)throw e;if(!updated)throw new Error("状態が更新されています。ページを再読み込みしてください");
   if(existing.asset_path)await client.storage.from(BUCKET).remove([existing.asset_path]);
  }else{const{error:e}=await client.from("gift_mission_submissions").insert(values);if(e)throw e}
  return NextResponse.json({ok:true});
 }catch(e){if(uploadedPath){try{await db().storage.from(BUCKET).remove([uploadedPath])}catch{}}return fail(e instanceof Error?e.message:"送信に失敗しました",500)}
}
