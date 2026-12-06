"use client";
import {useCallback,useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";

type UrChoice={
  draw_id:string;result_position:number;reality_name:string;selected_choice:string;
  prize_title:string;event_title:string;selected_at:string;status:string;completed_at:string|null;
};

export default function AdminUrRewards(){
  const supabase=getSupabase();
  const [rows,setRows]=useState<UrChoice[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState("");

  const load=useCallback(async()=>{
    if(!supabase){setError("Supabase接続設定が未完了です。");setLoading(false);return;}
    setError("");
    const {data,error:e}=await supabase.rpc("shuri_admin_list_ur_reward_choices");
    if(e)setError(e.message);else setRows((data??[]) as UrChoice[]);
    setLoading(false);
  },[supabase]);
  useEffect(()=>{load()},[load]);

  async function setStatus(row:UrChoice,status:"pending"|"completed"){
    if(!supabase)return;
    const key=row.draw_id+":"+row.result_position;
    setBusy(key);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_set_ur_reward_status",{
      target_draw:row.draw_id,target_position:row.result_position,new_status:status
    });
    if(e)setError(e.message);else await load();
    setBusy(null);
  }

  const pending=rows.filter(row=>row.status==="pending").length;
  return <AppShell><div className="admin-page">
    <div className="admin-hero"><div><div className="eyebrow">UR REWARD REQUESTS</div><h2>UR景品の選択</h2><p className="muted">選ばれた景品とREALITY名を確認できます。</p></div><button className="btn secondary" onClick={load}>更新</button></div>
    <AdminNav/>
    {error?<p className="notice danger">{error}</p>:null}
    <div className="admin-summary-grid"><div className="admin-summary-card"><span>対応待ち</span><strong>{pending}</strong><small>UR景品</small></div><div className="admin-summary-card"><span>選択履歴</span><strong>{rows.length}</strong><small>件</small></div></div>
    {loading?<p>読み込み中...</p>:rows.length===0?<div className="admin-panel"><p className="muted">UR景品の選択はまだありません。</p></div>:<div className="admin-user-list">{rows.map(row=>{
      const key=row.draw_id+":"+row.result_position;
      return <article className="admin-user-card ur-admin-card" key={key}>
        <div className="admin-user-head"><div><strong>{row.reality_name||"名前未登録"}</strong><span className={"admin-status status-"+(row.status==="completed"?"verified":"pending")}>{row.status==="completed"?"対応済み":"対応待ち"}</span></div><small className="muted">{new Date(row.selected_at).toLocaleString("ja-JP")}</small></div>
        <div className="ur-admin-choice"><span className="rarity-pill rarity-ur">UR</span><strong>{row.selected_choice}</strong></div>
        <p className="muted">景品：{row.prize_title} · {row.event_title}</p>
        <button className={row.status==="completed"?"btn secondary":"btn"} disabled={busy===key} onClick={()=>setStatus(row,row.status==="completed"?"pending":"completed")}>{busy===key?"保存中...":row.status==="completed"?"未対応に戻す":"対応済みにする"}</button>
      </article>;
    })}</div>}
  </div></AppShell>;
}
