"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";

type Mission={id:string;code:string;title:string;description:string|null;trigger_type:string;target_count:number;trigger_value:string|null;reward_ticket:number;reward_sp:number;reward_event_id:string|null;reward_event_title:string|null;reward_title_id:string|null;reward_title_name:string|null;is_active:boolean};
type EventRow={id:string;title:string};
type TitleRow={id:string;name:string;icon:string|null};

export default function AdminMissions(){
  const supabase=getSupabase();
  const [missions,setMissions]=useState<Mission[]>([]);
  const [events,setEvents]=useState<EventRow[]>([]);
  const [titles,setTitles]=useState<TitleRow[]>([]);
  const [code,setCode]=useState("");
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [triggerType,setTriggerType]=useState("draw_count");
  const [targetCount,setTargetCount]=useState("1");
  const [triggerValue,setTriggerValue]=useState("");
  const [ticket,setTicket]=useState("0");
  const [sp,setSp]=useState("0");
  const [rewardEvent,setRewardEvent]=useState("");
  const [rewardTitle,setRewardTitle]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  async function load(){
    if(!supabase)return;
    const [m,e,t]=await Promise.all([
      supabase.rpc("shuri_admin_list_missions"),
      supabase.rpc("shuri_admin_list_events"),
      supabase.rpc("shuri_admin_list_titles")
    ]);
    if(m.error)setError(m.error.message);else setMissions((m.data??[]) as Mission[]);
    if(e.error)setError(e.error.message);else setEvents((e.data??[]) as EventRow[]);
    if(t.error)setError(t.error.message);else setTitles((t.data??[]) as TitleRow[]);
  }
  useEffect(()=>{load()},[supabase]);

  async function createMission(){
    if(!supabase||!code.trim()||!title.trim())return;
    const count=Number(targetCount),tickets=Number(ticket),spAmount=Number(sp);
    if(!Number.isInteger(count)||count<1){setError("必要回数は1以上にしてね");return;}
    if(!Number.isInteger(tickets)||tickets<0||!Number.isInteger(spAmount)||spAmount<0){setError("報酬数を確認してね");return;}
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_create_mission",{
      mission_code:code.trim(),mission_title:title.trim(),mission_description:description.trim(),
      mission_trigger_type:triggerType,mission_target_count:count,
      mission_trigger_value:triggerType==="rarity_draw"?triggerValue:null,
      mission_reward_ticket:tickets,mission_reward_sp:spAmount,
      mission_reward_event:spAmount>0?(rewardEvent||null):null,
      mission_reward_title:rewardTitle||null
    });
    if(e)setError(e.message);else{
      setCode("");setTitle("");setDescription("");setTargetCount("1");setTriggerValue("");setTicket("0");setSp("0");setRewardEvent("");setRewardTitle("");
      await load();
    }
    setBusy(false);
  }

  async function toggle(m:Mission){
    if(!supabase)return;
    setBusy(true);
    const {error:e}=await supabase.rpc("shuri_admin_set_mission_active",{target_mission:m.id,new_active:!m.is_active});
    if(e)setError(e.message);else await load();
    setBusy(false);
  }

  return <AppShell><div className="admin-page">
    <div className="admin-hero"><div><div className="eyebrow">MISSION MANAGEMENT</div><h2>⭐ ミッション管理</h2></div></div>
    <AdminNav/>
    {error?<p className="notice danger">{error}</p>:null}

    <div className="admin-panel">
      <div className="admin-panel-head"><strong>ミッションを作る</strong><span className="muted">{missions.length}件</span></div>
      <div className="admin-shop-form">
        <input className="field" value={code} onChange={e=>setCode(e.target.value)} placeholder="code 例：draw_3"/>
        <input className="field" value={title} onChange={e=>setTitle(e.target.value)} placeholder="例：ガチャを3回引こう"/>
        <textarea className="field" value={description} onChange={e=>setDescription(e.target.value)} placeholder="説明（任意）"/>
        <select className="field" value={triggerType} onChange={e=>setTriggerType(e.target.value)}>
          <option value="draw_count">ガチャを○回引く</option>
          <option value="rarity_draw">指定レアを○回引く</option>
          <option value="shop_exchange_count">SP SHOPを○回交換</option>
          <option value="manual">手動達成</option>
        </select>
        {triggerType==="rarity_draw"?<select className="field" value={triggerValue} onChange={e=>setTriggerValue(e.target.value)}><option value="">レア度</option><option>N</option><option>R</option><option>SR</option><option>SSR</option><option>UR</option></select>:null}
        <label><span>必要回数</span><input className="field" type="number" min="1" value={targetCount} onChange={e=>setTargetCount(e.target.value)}/></label>

        <div className="mission-reward-grid">
          <label><span>🎟 チケット</span><input className="field" type="number" min="0" value={ticket} onChange={e=>setTicket(e.target.value)}/></label>
          <label><span>✨ SP</span><input className="field" type="number" min="0" value={sp} onChange={e=>setSp(e.target.value)}/></label>
        </div>
        {Number(sp)>0?<select className="field" value={rewardEvent} onChange={e=>setRewardEvent(e.target.value)}><option value="">SPを付けるイベント</option>{events.map(ev=><option key={ev.id} value={ev.id}>{ev.title}</option>)}</select>:null}
        <select className="field" value={rewardTitle} onChange={e=>setRewardTitle(e.target.value)}><option value="">称号報酬なし</option>{titles.map(t=><option key={t.id} value={t.id}>{t.icon||"🏅"} {t.name}</option>)}</select>
        <button className="btn block" disabled={busy||!code.trim()||!title.trim()||(triggerType==="rarity_draw"&&!triggerValue)||(Number(sp)>0&&!rewardEvent)} onClick={createMission}>＋ ミッションを作成</button>
      </div>
    </div>

    <div className="admin-panel">
      <div className="admin-panel-head"><strong>ミッション一覧</strong><span className="muted">{missions.length}件</span></div>
      <div className="mission-admin-list">
        {missions.length===0?<p className="muted">まだミッションがありません。</p>:missions.map(m=><div className="mission-admin-row" key={m.id}>
          <div><div className="row"><strong>{m.title}</strong><span className={m.is_active?"admin-status status-active":"admin-status status-paused"}>{m.is_active?"公開中":"停止中"}</span></div>
            <div className="muted">{m.code} · {m.target_count}回</div>
            <div className="mission-rewards-mini">{m.reward_ticket>0?<span>🎟 {m.reward_ticket}</span>:null}{m.reward_sp>0?<span>✨ {m.reward_sp}SP</span>:null}{m.reward_title_name?<span>🏅 {m.reward_title_name}</span>:null}</div>
          </div>
          <button className="btn secondary" disabled={busy} onClick={()=>toggle(m)}>{m.is_active?"停止":"公開"}</button>
        </div>)}
      </div>
    </div>
  </div></AppShell>;
}