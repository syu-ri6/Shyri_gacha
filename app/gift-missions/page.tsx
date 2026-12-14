"use client";
import {ChangeEvent,useCallback,useEffect,useState} from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {getSupabase} from "@/lib/supabase";
import styles from "./gift-missions.module.css";
type Kind="illustration"|"letter"|"birthday_post";
type Submission={id:string;kind:Kind;status:"pending"|"approved"|"rejected";share_public:boolean;submitted_at:string;reviewed_at:string|null;admin_note:string|null};
const missions:{kind:Kind;title:string;description:string;emoji:string}[]=[
 {kind:"illustration",title:"お誕生日イラスト",description:"しゅりへのイラストを送ろう。絵の内容は自由だよ。",emoji:"🎨"},
 {kind:"letter",title:"お誕生日のお手紙",description:"しゅりに伝えたい気持ちを手紙にして送ろう。内容はしゅりだけが読めます。",emoji:"💌"},
 {kind:"birthday_post",title:"お誕生日ポスト",description:"Xにお祝いポストを投稿して、そのURLを送ろう。",emoji:"🎂"}
];
const statusLabel={pending:"確認待ち",approved:"承認済み・チケット付与済み",rejected:"再送できます"};
export default function GiftMissionsPage(){
 const supabase=getSupabase(),[token,setToken]=useState(""),[authReady,setAuthReady]=useState(false);
 const[submissions,setSubmissions]=useState<Submission[]>([]),[kind,setKind]=useState<Kind>("illustration"),[file,setFile]=useState<File|null>(null);
 const[sharePublic,setSharePublic]=useState(false),[letter,setLetter]=useState(""),[postUrl,setPostUrl]=useState("");
 const[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const load=useCallback(async(current:string)=>{const response=await fetch("/api/gift-missions",{headers:{Authorization:`Bearer ${current}`}}),data=await response.json();if(!response.ok)throw new Error(data.error||"送信状況を読み込めませんでした");setSubmissions(data.submissions??[])},[]);
 useEffect(()=>{if(!supabase){setAuthReady(true);return}supabase.auth.getSession().then(async({data})=>{const t=data.session?.access_token||"";setToken(t);setAuthReady(true);if(t){try{await load(t)}catch(e){setError(e instanceof Error?e.message:"読み込みに失敗しました")}}})},[supabase,load]);
 const current=submissions.find(item=>item.kind===kind),locked=Boolean(current&&current.status!=="rejected"),selected=missions.find(item=>item.kind===kind)!;
 async function submit(){
  if(!token){setError("先にログインしてください");return}setBusy(true);setError("");setMessage("");
  try{
   const form=new FormData();form.set("kind",kind);
   if(kind==="illustration"){if(!file)throw new Error("イラスト画像を選んでください");form.set("file",file);form.set("sharePublic",sharePublic?"yes":"no")}
   else if(kind==="letter")form.set("body",letter);else form.set("postUrl",postUrl);
   const response=await fetch("/api/gift-missions",{method:"POST",headers:{Authorization:`Bearer ${token}`},body:form}),data=await response.json();if(!response.ok)throw new Error(data.error||"送信できませんでした");
   await load(token);setFile(null);setLetter("");setPostUrl("");setSharePublic(false);setMessage("しゅりに届いたよ！確認を待ってね。承認されたらガチャチケット1枚がもらえるよ。");
  }catch(e){setError(e instanceof Error?e.message:"送信に失敗しました")}finally{setBusy(false)}
 }
 return <AppShell><main className={styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>SHURI'S HAPPY MISSION</span><h1>しゅりにプレゼントを届けよう</h1><p>しゅりがよろこぶことをして、応援ミッションに参加してね。確認してOKしたら、ガチャチケットを1枚プレゼント🎟</p></header>
  <div className={styles.links}><Link href="/gift-gallery">みんなのイラストギャラリーを見る →</Link></div>
  {!authReady?<p className={styles.notice}>ログイン状態を確認中...</p>:!token?<p className={styles.notice}>参加にはログインが必要です。<Link href="/">ホームからログインしてね。</Link></p>:null}
  {error?<p className={styles.error} role="alert">{error}</p>:null}{message?<p className={styles.success} role="status">{message}</p>:null}
  {token?<section className={styles.panel}><div className={styles.tabs} role="tablist" aria-label="応援ミッション">{missions.map(m=><button key={m.kind} role="tab" aria-selected={kind===m.kind} className={kind===m.kind?styles.activeTab:""} onClick={()=>{setKind(m.kind);setError("");setMessage("")}}>{m.emoji} {m.title}</button>)}</div>
   <div className={styles.form}><h2>{selected.emoji} {selected.title}</h2><p>{selected.description}</p>
    {current?<div className={styles.status}><strong>{statusLabel[current.status]}</strong><span>送信日：{new Date(current.submitted_at).toLocaleDateString("ja-JP")}</span>{current.status==="rejected"&&current.admin_note?<span>しゅりから：{current.admin_note}</span>:null}</div>:null}
    {kind==="illustration"?<><label className={styles.fieldLabel}>イラスト画像（JPEG・PNG・WebP・GIF／8MBまで）<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e:ChangeEvent<HTMLInputElement>)=>setFile(e.target.files?.[0]??null)} disabled={locked}/></label>{file?<p className={styles.fileName}>📎 {file.name}</p>:null}<label className={styles.consent}><input type="checkbox" checked={sharePublic} onChange={e=>setSharePublic(e.target.checked)} disabled={locked}/><span><strong>このイラストをギャラリーに載せてもいい</strong><small>チェックした作品だけ、承認後にみんなが見られます。外した場合はしゅりだけが見られます。</small></span></label></>:null}
    {kind==="letter"?<label className={styles.fieldLabel}>お手紙<textarea rows={8} maxLength={5000} value={letter} onChange={e=>setLetter(e.target.value)} placeholder="しゅりへ伝えたいことを書いてね" disabled={locked}/><small>{letter.length}/5000文字・内容は管理画面のしゅりだけが読めます。</small></label>:null}
    {kind==="birthday_post"?<label className={styles.fieldLabel}>Xの投稿URL<input type="url" value={postUrl} onChange={e=>setPostUrl(e.target.value)} placeholder="https://x.com/..." disabled={locked}/><small>お祝いポストを投稿して、そのURLを貼ってね。</small></label>:null}
    {current?.status==="approved"?<p className={styles.success}>ありがとう！チケット1枚を付与したよ🎟</p>:null}
    {!locked?<button type="button" className={styles.submit} disabled={busy} onClick={submit}>{busy?"送信中...":"しゅりに届ける 💌"}</button>:null}<p className={styles.footnote}>各ミッションは1人1回まで。却下された場合は内容を直して再送できます。</p>
   </div>
  </section>:null}
 </main></AppShell>
}
