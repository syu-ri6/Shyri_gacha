"use client";
import {ChangeEvent,useCallback,useEffect,useState} from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {getSupabase} from "@/lib/supabase";
import styles from "./gift-missions.module.css";
type Kind="illustration"|"letter"|"birthday_post"|"voice_message"|"stream_memory"|"handmade_photo"|"birthday_video";
type Submission={id:string;kind:Kind;status:"pending"|"approved"|"rejected";share_public:boolean;submitted_at:string;reviewed_at:string|null;admin_note:string|null};
const missions:{kind:Kind;title:string;description:string;emoji:string}[]=[
 {kind:"illustration",title:"お誕生日イラスト",description:"しゅりへのイラストを送ろう。絵の内容は自由だよ。",emoji:"🎨"},
 {kind:"letter",title:"お誕生日のお手紙",description:"しゅりに伝えたい気持ちを手紙にして送ろう。内容はしゅりだけが読めます。",emoji:"💌"},
 {kind:"birthday_post",title:"お誕生日ポスト",description:"Xにお祝いポストを投稿して、そのURLを送ろう。",emoji:"🎂"},
 {kind:"voice_message",title:"お祝いボイス",description:"10〜20秒くらいの「おめでとう」を音声で届けよう。顔出しは不要です。",emoji:"🎙️"},
 {kind:"stream_memory",title:"配信の思い出",description:"配信で印象に残った場面や、うれしかった一言を教えてね。",emoji:"💭"},
 {kind:"handmade_photo",title:"手作り作品の写真",description:"しゅりを思って作ったものや飾りつけを、写真で見せてね。",emoji:"🧵"},
 {kind:"birthday_video",title:"お祝い動画",description:"10〜20秒くらいのお祝い動画を届けよう。顔出しはしなくても大丈夫。",emoji:"🎥"}
];
const statusLabel={pending:"確認待ち",approved:"承認済み",rejected:"再送できます"};
export default function GiftMissionsPage(){
 const supabase=getSupabase(),[token,setToken]=useState(""),[authReady,setAuthReady]=useState(false);
 const[submissions,setSubmissions]=useState<Submission[]>([]),[kind,setKind]=useState<Kind>("illustration"),[file,setFile]=useState<File|null>(null);
 const[sharePublic,setSharePublic]=useState(false),[letter,setLetter]=useState(""),[memory,setMemory]=useState(""),[postUrl,setPostUrl]=useState("");
 const[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const load=useCallback(async(t:string)=>{const response=await fetch("/api/gift-missions",{headers:{Authorization:`Bearer ${t}`}}),data=await response.json();if(!response.ok)throw new Error(data.error||"送信状況を読み込めませんでした");setSubmissions(data.submissions??[])},[]);
 useEffect(()=>{if(!supabase){setAuthReady(true);return}supabase.auth.getSession().then(async({data})=>{const t=data.session?.access_token||"";setToken(t);setAuthReady(true);if(t){try{await load(t)}catch(e){setError(e instanceof Error?e.message:"読み込みに失敗しました")}}})},[supabase,load]);
 const current=submissions.find(item=>item.kind===kind),locked=Boolean(current&&current.status!=="rejected"),selected=missions.find(item=>item.kind===kind)!;
 async function submit(){
  if(!token){setError("先にログインしてください");return}setBusy(true);setError("");setMessage("");
  try{
   const form=new FormData();form.set("kind",kind);
   if(["illustration","handmade_photo","voice_message","birthday_video"].includes(kind)){
    if(!file)throw new Error("ファイルを選んでください");form.set("file",file);
    if(kind==="illustration")form.set("sharePublic",sharePublic?"yes":"no");
   }else if(kind==="letter")form.set("body",letter);else if(kind==="stream_memory")form.set("body",memory);else form.set("postUrl",postUrl);
   const response=await fetch("/api/gift-missions",{method:"POST",headers:{Authorization:`Bearer ${token}`},body:form}),data=await response.json();if(!response.ok)throw new Error(data.error||"送信できませんでした");
   await load(token);setFile(null);setLetter("");setMemory("");setPostUrl("");setSharePublic(false);setMessage("しゅりに届いたよ！確認を待ってね。承認されたらガチャチケット1枚がもらえるよ。");
  }catch(e){setError(e instanceof Error?e.message:"送信に失敗しました")}finally{setBusy(false)}
 }
 const fileKind=["illustration","handmade_photo","voice_message","birthday_video"].includes(kind);
 const accept=kind==="illustration"||kind==="handmade_photo"?"image/jpeg,image/png,image/webp,image/gif":kind==="voice_message"?"audio/mp4,audio/x-m4a,audio/m4a,audio/mpeg,audio/wav,audio/x-wav,audio/webm,audio/aac,audio/ogg":"video/mp4,video/webm,video/quicktime";
 const fileHelp=kind==="illustration"?"JPEG・PNG・WebP・GIF／8MBまで":kind==="handmade_photo"?"JPEG・PNG・WebP・GIF／8MBまで":kind==="voice_message"?"M4A・MP3・WAVなど／10MBまで": "MP4・WebM・MOV／25MBまで";
 return <AppShell><main className={styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>SHURI'S HAPPY MISSION</span><h1>しゅりにプレゼントを届けよう</h1><p>承認後、ミッション画面から各チケット1枚を受け取れます🎟</p></header>
  <div className={styles.links}><Link href="/gift-gallery">みんなのイラストギャラリーを見る →</Link></div>
  {!authReady?<p className={styles.notice}>ログイン状態を確認中...</p>:!token?<p className={styles.notice}>参加にはログインが必要です。<Link href="/">ホームからログインしてね。</Link></p>:null}
  {error?<p className={styles.error} role="alert">{error}</p>:null}{message?<p className={styles.success} role="status">{message}</p>:null}
  {token?<section className={styles.panel}>
   <label className={styles.picker}>ミッションを選ぶ<select value={kind} onChange={e=>{setKind(e.target.value as Kind);setFile(null);setError("");setMessage("")}}>{missions.map(m=><option key={m.kind} value={m.kind}>{m.emoji} {m.title}</option>)}</select></label>
   <div className={styles.form}><h2>{selected.emoji} {selected.title}</h2><p>{selected.description}</p>
    {current?<div className={styles.status}><strong>{statusLabel[current.status]}</strong><span>送信日：{new Date(current.submitted_at).toLocaleDateString("ja-JP")}</span>{current.status==="rejected"&&current.admin_note?<span>しゅりから：{current.admin_note}</span>:null}</div>:null}
    {fileKind?<><label className={styles.fieldLabel}>{selected.title}を選ぶ（{fileHelp}）<input type="file" accept={accept} onChange={(e:ChangeEvent<HTMLInputElement>)=>setFile(e.target.files?.[0]??null)} disabled={locked}/></label>{file?<p className={styles.fileName}>📎 {file.name}</p>:null}</>:null}
    {kind==="illustration"?<label className={styles.consent}><input type="checkbox" checked={sharePublic} onChange={e=>setSharePublic(e.target.checked)} disabled={locked}/><span><strong>このイラストをギャラリーに載せてもいい</strong><small>チェックした作品だけ、しゅりの承認後にみんなが見られます。外した場合はしゅりだけが見られます。</small></span></label>:null}
    {kind==="letter"?<label className={styles.fieldLabel}>お手紙<textarea rows={8} maxLength={5000} value={letter} onChange={e=>setLetter(e.target.value)} placeholder="しゅりへ伝えたいことを書いてね" disabled={locked}/><small>{letter.length}/5000文字・しゅりだけが読めます。</small></label>:null}
    {kind==="stream_memory"?<label className={styles.fieldLabel}>配信の思い出<textarea rows={5} maxLength={500} value={memory} onChange={e=>setMemory(e.target.value)} placeholder="どの配信の、どんな場面が印象に残ってる？" disabled={locked}/><small>{memory.length}/500文字・しゅりだけが読めます。</small></label>:null}
    {kind==="voice_message"?<p className={styles.privacy}>音声はしゅりだけが聞けます。スマホのボイスメモで録音したファイルも選べます。</p>:null}
    {kind==="birthday_video"?<p className={styles.privacy}>動画はしゅりだけが見られます。顔を映さず、声や手元だけでも大丈夫。</p>:null}
    {kind==="handmade_photo"?<p className={styles.privacy}>写真はしゅりだけが見られます。</p>:null}
    {kind==="birthday_post"?<label className={styles.fieldLabel}>Xの投稿URL<input type="url" value={postUrl} onChange={e=>setPostUrl(e.target.value)} placeholder="https://x.com/..." disabled={locked}/><small>お祝いポストを投稿して、そのURLを貼ってね。</small></label>:null}
    {current?.status==="approved"?<p className={styles.success}>ありがとう！<Link href="/?view=missions">ミッション画面で受取状況を確認してね🎟</Link></p>:null}
    {!locked?<button type="button" className={styles.submit} disabled={busy} onClick={submit}>{busy?"送信中...":"しゅりに届ける 💌"}</button>:null}<p className={styles.footnote}>各ミッションは1人1回まで。却下された場合は内容を直して再送できます。</p>
   </div>
  </section>:null}
 </main></AppShell>
}
