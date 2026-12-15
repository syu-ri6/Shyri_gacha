"use client";
import {useCallback,useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";
import styles from "./admin-missions.module.css";
type Item={id:string;user_id:string;kind:"illustration"|"letter"|"birthday_post"|"voice_message"|"stream_memory"|"handmade_photo"|"birthday_video";body:string|null;post_url:string|null;asset_mime_type:string|null;share_public:boolean;status:"pending"|"approved"|"rejected";submitted_at:string;reviewed_at:string|null;admin_note:string|null;profile:{reality_name:string|null;verification_status:string}|null;imageUrl:string|null};
const label={illustration:"🎨 イラスト",letter:"💌 手紙",birthday_post:"🎂 誕生日ポスト",voice_message:"🎙️ お祝いボイス",stream_memory:"💭 配信の思い出",handmade_photo:"🧵 手作り作品の写真",birthday_video:"🎥 お祝い動画"};
export default function AdminGiftMissionsPage(){
 const supabase=getSupabase(),[token,setToken]=useState(""),[items,setItems]=useState<Item[]>([]),[filter,setFilter]=useState("pending");
 const[loading,setLoading]=useState(true),[busy,setBusy]=useState(""),[error,setError]=useState(""),[note,setNote]=useState<Record<string,string>>({});
 const load=useCallback(async(t:string)=>{const r=await fetch("/api/admin/gift-missions",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${t}`},body:JSON.stringify({action:"list"})}),d=await r.json();if(!r.ok)throw new Error(d.error||"読み込みに失敗しました");setItems(d.items??[])},[]);
 useEffect(()=>{if(!supabase){setLoading(false);return}supabase.auth.getSession().then(async({data})=>{const t=data.session?.access_token||"";setToken(t);if(t){try{await load(t)}catch(e){setError(e instanceof Error?e.message:"読み込みに失敗しました")}}else setError("管理者としてログインしてください");setLoading(false)})},[supabase,load]);
 async function review(item:Item,decision:"approved"|"rejected"){if(!token)return;setBusy(item.id);setError("");try{const r=await fetch("/api/admin/gift-missions",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({action:"review",submissionId:item.id,decision,note:note[item.id]||""})}),d=await r.json();if(!r.ok)throw new Error(d.error||"処理できませんでした");await load(token)}catch(e){setError(e instanceof Error?e.message:"処理に失敗しました")}finally{setBusy("")}}
 const visible=items.filter(item=>filter==="all"||item.status===filter);
 return <AppShell><main className={styles.page}><header className={styles.hero}><span>GIFT MISSION REVIEW</span><h1>🎁 応援ミッション確認</h1><p>承認すると、本人がミッション画面でチケット1枚を受け取れます。</p></header><AdminNav/>
  {error?<p className={styles.error} role="alert">{error}</p>:null}
  <div className={styles.filters}>{[["pending","確認待ち"],["approved","承認済み"],["rejected","却下"],["all","すべて"]].map(([value,text])=><button key={value} className={filter===value?styles.selected:""} onClick={()=>setFilter(value)}>{text}（{value==="all"?items.length:items.filter(item=>item.status===value).length}）</button>)}</div>
  {loading?<p className={styles.empty}>読み込み中...</p>:visible.length===0?<p className={styles.empty}>この一覧はまだ空です。</p>:<section className={styles.list}>{visible.map(item=><article className={styles.card} key={item.id}>
   <div className={styles.cardHead}><div><strong>{label[item.kind]}</strong><span>{item.profile?.reality_name||"REALITY名未登録"} · {new Date(item.submitted_at).toLocaleString("ja-JP")}</span></div><b className={styles[item.status]}>{item.status==="pending"?"確認待ち":item.status==="approved"?"承認済み":"却下"}</b></div>
   <p className={styles.userState}>本人確認：{item.profile?.verification_status==="verified"?"確認済み":"未確認"}{item.kind==="illustration"?` · ギャラリー公開：${item.share_public?"希望する":"希望しない"}`:""}</p>
   {item.imageUrl&&item.kind==="voice_message"?<audio className={styles.media} controls preload="metadata" src={item.imageUrl}>音声を再生できません。</audio>:null}
   {item.imageUrl&&item.kind==="birthday_video"?<video className={styles.media} controls preload="metadata" src={item.imageUrl}>動画を再生できません。</video>:null}
   {item.imageUrl&&(item.kind==="illustration"||item.kind==="handmade_photo")?<a href={item.imageUrl} target="_blank" rel="noreferrer"><img className={styles.art} src={item.imageUrl} alt="提出された画像"/></a>:null}
   {item.body?<div className={styles.letter}>{item.body}</div>:null}{item.post_url?<a href={item.post_url} target="_blank" rel="noreferrer" className={styles.postUrl}>Xの投稿を開く ↗</a>:null}
   {item.status==="pending"?<><label className={styles.note}>メモ（任意）<textarea rows={2} maxLength={500} value={note[item.id]||""} onChange={e=>setNote(v=>({...v,[item.id]:e.target.value}))} placeholder="却下時は再送に役立つ内容を伝えてね"/></label><div className={styles.actions}><button disabled={busy===item.id||item.profile?.verification_status!=="verified"} onClick={()=>review(item,"approved")}>{busy===item.id?"処理中...":"承認・受取可能にする"}</button><button className={styles.reject} disabled={busy===item.id} onClick={()=>review(item,"rejected")}>却下して修正可能にする</button></div>{item.profile?.verification_status!=="verified"?<small className={styles.warning}>本人確認後に承認できます。</small>:null}</>:item.admin_note?<p className={styles.noteText}>メモ：{item.admin_note}</p>:null}
  </article>)}</section>}
 </main></AppShell>
}
