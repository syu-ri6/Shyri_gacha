"use client";
import {useState} from "react";
import Link from "next/link";

export type ProfileShareMissionItem={event_id:string;event_title:string;submission_id:string|null;post_url:string|null;status:"not_submitted"|"pending"|"approved"|"rejected";admin_note:string|null;claimed:boolean;can_submit:boolean};
export default function ProfileShareMission({item,busy,onSubmit,onClaim}:{item:ProfileShareMissionItem;busy:boolean;onSubmit:(id:string,url:string)=>Promise<boolean>;onClaim:(id:string)=>Promise<void>}){
  const [url,setUrl]=useState(item.post_url||"");
  const state=item.claimed?"受取済み":item.status==="approved"?"達成！":item.status==="pending"?"確認待ち":item.status==="rejected"?"差し戻し":"参加受付中";
  return <div className={item.status==="approved"?(item.claimed?"mission-card claimed":"mission-card completed"):"mission-card"}>
    <div className="mission-card-head"><div><strong>📤 プロフィールを共有しよう！</strong><p className="muted">{item.event_title} · プロフィール画像をXに投稿してURLを提出しよう。</p></div><span className="mission-state">{state}</span></div>
    <div className="mission-progress"><span style={{width:item.status==="approved"?"100%":item.status==="pending"?"50%":"0%"}}/></div>
    {item.status==="rejected"&&item.admin_note?<p className="muted">しゅりから　{item.admin_note}</p>:null}
    {item.can_submit?<form className="profile-mission-form" onSubmit={async e=>{e.preventDefault();if(await onSubmit(item.event_id,url.trim()))setUrl("");}}>
      <Link href="/?view=profile" className="muted">マイページで画像を作る →</Link>
      <label>Xの投稿URL<input className="field" type="url" required maxLength={500} placeholder="https://x.com/ユーザー名/status/投稿ID" value={url} onChange={e=>setUrl(e.target.value)}/></label>
      <button className="btn" disabled={busy||!url.trim()}>URLを提出</button>
    </form>:null}
    {item.post_url?<a className="muted" href={item.post_url} target="_blank" rel="noreferrer">提出した投稿を見る ↗</a>:null}
    <div className="mission-card-bottom"><div className="mission-reward-chips"><span>🎟 ガチャチケット 1枚</span></div>
      {item.status==="approved"?<button className="btn" disabled={busy||item.claimed} onClick={()=>item.submission_id&&onClaim(item.submission_id)}>{item.claimed?"受取済み":"受け取る"}</button>:<span className="muted">{item.status==="pending"?"承認をお待ちください":""}</span>}
    </div>
  </div>;
}
