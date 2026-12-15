"use client";
import {useCallback,useEffect,useState} from "react";
import AdminNav from "@/components/AdminNav";
import AppShell from "@/components/AppShell";
import {getSupabase} from "@/lib/supabase";
type Row={submission_id:string;event_title:string;reality_name:string|null;post_url:string;status:"pending"|"approved"|"rejected";admin_note:string|null;submitted_at:string;claimed:boolean};
export default function ProfileMissionAdmin(){
  const supabase=getSupabase(),[rows,setRows]=useState<Row[]>([]),[filter,setFilter]=useState("pending");
  const [notes,setNotes]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const load=useCallback(async()=>{
    if(!supabase)return;
    const {data,error}=await supabase.rpc("shuri_admin_list_profile_shares");
    if(error){setError(error.message);return;}setRows((data??[]) as Row[]);
  },[supabase]);
  useEffect(()=>{void load();},[load]);
  async function review(row:Row,decision:"approved"|"rejected"){
    if(!supabase||busy)return;
    setBusy(true);setError("");
    const {error}=await supabase.rpc("shuri_admin_review_profile_share",{target_submission:row.submission_id,decision,note:notes[row.submission_id]||""});
    if(error)setError(error.message);else await load();
    setBusy(false);
  }
  return <AppShell><main className="stack">
    <div><div className="eyebrow">PROFILE SHARE REVIEW</div><h2>📤 プロフィール共有の確認</h2><p className="muted">投稿を確認して承認・差し戻しを行います。承認後、本人がミッションから受け取ります。</p></div>
    <AdminNav/>
    {error?<p role="alert" className="error">{error}</p>:null}
    <div className="row">{[["pending","確認待ち"],["approved","承認済み"],["rejected","差し戻し"],["all","すべて"]].map(([v,t])=><button key={v} className={filter===v?"btn":"btn secondary"} onClick={()=>setFilter(v)}>{t}</button>)}</div>
    {rows.filter(r=>filter==="all"||r.status===filter).length===0?<p className="muted">対象の投稿はありません。</p>:null}
    {rows.filter(r=>filter==="all"||r.status===filter).map(r=><article className="mission-card" key={r.submission_id}>
      <strong>{r.reality_name||"名前未設定"} · {r.event_title}</strong>
      <p className="muted">{new Date(r.submitted_at).toLocaleString("ja-JP")} · {r.status==="pending"?"確認待ち":r.status==="rejected"?"差し戻し":r.claimed?"受取済み":"承認済み・未受取"}</p>
      <a className="muted" href={r.post_url} target="_blank" rel="noreferrer">Xの投稿を確認 ↗</a>
      {r.admin_note?<p className="muted">{r.admin_note}</p>:null}
      {r.status==="pending"?<div className="profile-mission-form"><label>差し戻しメモ<textarea className="field" maxLength={500} value={notes[r.submission_id]||""} onChange={e=>setNotes(n=>({...n,[r.submission_id]:e.target.value}))}/></label>
        <div className="row"><button className="btn" disabled={busy} onClick={()=>review(r,"approved")}>承認</button><button className="btn secondary" disabled={busy} onClick={()=>review(r,"rejected")}>差し戻す</button></div></div>:null}
    </article>)}
  </main></AppShell>;
}
