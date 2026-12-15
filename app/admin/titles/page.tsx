"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";

type TitleRow={id:string;name:string;description:string|null;icon:string|null;created_at:string};
type UserRow={user_id:string;reality_name:string|null;verification_status:string;draw_count:number;title_count:number;equipped_title:string|null;acquired_titles:string|null};
type RuleRow={id:string;title_id:string;title_name:string;title_icon:string|null;trigger_type:"draw_count"|"rarity_draw"|"shop_exchange_count"|"mission_code";threshold:number;trigger_value:string|null;is_active:boolean;created_at:string};

export default function AdminTitles(){
  const supabase=getSupabase();
  const [titles,setTitles]=useState<TitleRow[]>([]);
  const [users,setUsers]=useState<UserRow[]>([]);
  const [name,setName]=useState("");
  const [description,setDescription]=useState("");
  const [icon,setIcon]=useState("🏅");
  const [selectedUser,setSelectedUser]=useState("");
  const [selectedTitle,setSelectedTitle]=useState("");
  const [rules,setRules]=useState<RuleRow[]>([]);
  const [ruleTitle,setRuleTitle]=useState("");
  const [ruleType,setRuleType]=useState<RuleRow["trigger_type"]>("draw_count");
  const [ruleThreshold,setRuleThreshold]=useState("1");
  const [ruleValue,setRuleValue]=useState("");
  const [missionUser,setMissionUser]=useState("");
  const [missionCode,setMissionCode]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  async function load(){
    if(!supabase)return;
    const [t,u,r]=await Promise.all([
      supabase.rpc("shuri_admin_list_titles"),
      supabase.rpc("shuri_admin_list_title_user_progress"),
      supabase.rpc("shuri_admin_list_title_rules")
    ]);
    if(t.error)setError(t.error.message);else{
      const list=(t.data??[]) as TitleRow[];
      setTitles(list);
      if(!selectedTitle&&list[0])setSelectedTitle(list[0].id);
      if(!ruleTitle&&list[0])setRuleTitle(list[0].id);
    }
    if(u.error)setError(u.error.message);else{
      const list=(u.data??[]) as UserRow[];
      setUsers(list);
      if(!selectedUser&&list[0])setSelectedUser(list[0].user_id);
      if(!missionUser&&list[0])setMissionUser(list[0].user_id);
    }
    if(r.error)setError(r.error.message);else setRules((r.data??[]) as RuleRow[]);
  }

  useEffect(()=>{load()},[supabase]);

  async function createTitle(){
    if(!supabase||!name.trim())return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_create_title",{
      title_name:name.trim(),
      title_description:description.trim(),
      title_icon:icon.trim()
    });
    if(e)setError(e.message);else{
      setName("");setDescription("");setIcon("🏅");
      await load();
    }
    setBusy(false);
  }

  async function grant(){
    if(!supabase||!selectedUser||!selectedTitle)return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_grant_title",{
      target_user:selectedUser,
      target_title:selectedTitle,
      grant_source:"admin"
    });
    if(e)setError(e.message);else await load();
    setBusy(false);
  }

  async function createRule(){
    if(!supabase||!ruleTitle)return;
    const threshold=Number(ruleThreshold);
    if(!Number.isInteger(threshold)||threshold<=0){setError("回数は1以上の整数にしてね");return;}
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_create_title_rule",{
      target_title:ruleTitle,
      new_trigger_type:ruleType,
      new_threshold:threshold,
      new_trigger_value:(ruleType==="rarity_draw"||ruleType==="mission_code")?ruleValue.trim():null
    });
    if(e)setError(e.message);else{
      setRuleThreshold("1");setRuleValue("");
      await load();
    }
    setBusy(false);
  }

  async function toggleRule(rule:RuleRow){
    if(!supabase)return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_set_title_rule_active",{target_rule:rule.id,new_active:!rule.is_active});
    if(e)setError(e.message);else await load();
    setBusy(false);
  }

  async function deleteRule(rule:RuleRow){
    if(!supabase)return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_delete_title_rule",{target_rule:rule.id});
    if(e)setError(e.message);else await load();
    setBusy(false);
  }

  async function recheckAll(){
    if(!supabase)return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_recheck_title_rules",{target_user:null});
    if(e)setError(e.message);else await load();
    setBusy(false);
  }

  async function completeMission(){
    if(!supabase||!missionUser||!missionCode.trim())return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_admin_complete_mission",{target_user:missionUser,new_mission_code:missionCode.trim()});
    if(e)setError(e.message);else setMissionCode("");
    setBusy(false);
  }

  return <AppShell><div className="admin-page">
    <div className="admin-hero"><div><div className="eyebrow">TITLE MANAGEMENT</div><h2>🏅 称号管理</h2></div></div>
    <AdminNav/>
    {error?<p className="notice danger">{error}</p>:null}
    <div className="admin-panel">
      <div className="admin-panel-head"><strong>ユーザー称号進捗</strong><span className="muted">{users.length}人</span></div>
      <div className="admin-user-list">
        {users.length===0?<p className="muted">まだユーザーがいません。</p>:users.map(u=><article className="admin-user-card" key={u.user_id}>
          <div className="admin-user-head">
            <div><strong>{u.reality_name||"名前未登録"}</strong> <span className={`admin-status status-${u.verification_status==="verified"?"verified":"pending"}`}>{u.verification_status==="verified"?"本人確認済み":"確認待ち"}</span></div>
            <strong>🎰 {u.draw_count}回</strong>
          </div>
          <div className="mission-rewards-mini">
            <span>🏅 獲得 {u.title_count}個</span>
            <span>装備中：{u.equipped_title||"なし"}</span>
          </div>
          <p className="muted">{u.acquired_titles||"まだ称号なし"}</p>
        </article>)}
      </div>
    </div>
    <div className="admin-panel">
      <div className="admin-panel-head"><strong>称号を作る</strong><span className="muted">{titles.length}個</span></div>
      <div className="admin-shop-form">
        <input className="field" value={icon} onChange={e=>setIcon(e.target.value)} maxLength={8} placeholder="🏅"/>
        <input className="field" value={name} onChange={e=>setName(e.target.value)} maxLength={60} placeholder="例：初期しゅりなー"/>
        <textarea className="field" value={description} onChange={e=>setDescription(e.target.value)} placeholder="称号の説明（任意）"/>
        <button className="btn block" disabled={busy||!name.trim()} onClick={createTitle}>＋ 称号を作成</button>
      </div>
    </div>

    <div className="admin-panel">
      <div className="admin-panel-head"><strong>称号を付与</strong><span className="muted">ユーザーに追加</span></div>
      <div className="admin-shop-form">
        <select className="field" value={selectedUser} onChange={e=>setSelectedUser(e.target.value)}>
          {users.map(u=><option key={u.user_id} value={u.user_id}>{u.reality_name||"名前未登録"} · {u.verification_status}</option>)}
        </select>
        <select className="field" value={selectedTitle} onChange={e=>setSelectedTitle(e.target.value)}>
          {titles.map(t=><option key={t.id} value={t.id}>{t.icon||"🏅"} {t.name}</option>)}
        </select>
        <button className="btn block" disabled={busy||!selectedUser||!selectedTitle} onClick={grant}>この称号を付与</button>
      </div>
    </div>

    <div className="admin-panel">
      <div className="admin-panel-head"><strong>自動獲得条件</strong><span className="muted">{rules.length}件</span></div>
      <div className="admin-shop-form">
        <select className="field" value={ruleTitle} onChange={e=>setRuleTitle(e.target.value)}>
          {titles.map(t=><option key={t.id} value={t.id}>{t.icon||"🏅"} {t.name}</option>)}
        </select>
        <select className="field" value={ruleType} onChange={e=>setRuleType(e.target.value as RuleRow["trigger_type"])}>
          <option value="draw_count">ガチャを○回引く</option>
          <option value="rarity_draw">指定レアを○回引く</option>
          <option value="shop_exchange_count">SP SHOPを○回交換</option>
          <option value="mission_code">ミッション達成</option>
        </select>
        {ruleType==="rarity_draw"?<select className="field" value={ruleValue} onChange={e=>setRuleValue(e.target.value)}><option value="">レア度を選択</option><option>N</option><option>R</option><option>SR</option><option>SSR</option><option>UR</option></select>:null}
        {ruleType==="mission_code"?<input className="field" value={ruleValue} onChange={e=>setRuleValue(e.target.value)} placeholder="mission_code 例：first_mission"/>:null}
        <label><span>{ruleType==="mission_code"?"必要達成回数":"必要回数"}</span><input className="field" type="number" min="1" step="1" value={ruleThreshold} onChange={e=>setRuleThreshold(e.target.value)}/></label>
        <button className="btn block" disabled={busy||!ruleTitle||((ruleType==="rarity_draw"||ruleType==="mission_code")&&!ruleValue.trim())} onClick={createRule}>＋ 自動獲得条件を追加</button>
        <button className="btn secondary block" disabled={busy} onClick={recheckAll}>過去の実績も再判定する</button>
      </div>
      <div className="title-rule-list">
        {rules.length===0?<p className="muted">まだ自動獲得条件がありません。</p>:rules.map(r=><div className="title-rule-row" key={r.id}>
          <div>
            <strong>{r.title_icon||"🏅"} {r.title_name}</strong>
            <div className="muted">{r.trigger_type==="draw_count"?`ガチャ ${r.threshold}回`:r.trigger_type==="rarity_draw"?`${r.trigger_value}を ${r.threshold}回獲得`:r.trigger_type==="shop_exchange_count"?`SP SHOP ${r.threshold}回交換`:`ミッション「${r.trigger_value}」達成`}</div>
          </div>
          <div className="title-rule-actions">
            <button className="btn secondary" disabled={busy} onClick={()=>toggleRule(r)}>{r.is_active?"停止":"再開"}</button>
            <button className="mini-danger" disabled={busy} onClick={()=>deleteRule(r)}>削除</button>
          </div>
        </div>)}
      </div>
    </div>

    <div className="admin-panel">
      <div className="admin-panel-head"><strong>ミッション達成を記録</strong><span className="muted">称号連携用</span></div>
      <div className="admin-shop-form">
        <select className="field" value={missionUser} onChange={e=>setMissionUser(e.target.value)}>
          {users.map(u=><option key={u.user_id} value={u.user_id}>{u.reality_name||"名前未登録"}</option>)}
        </select>
        <input className="field" value={missionCode} onChange={e=>setMissionCode(e.target.value)} placeholder="mission_code"/>
        <button className="btn block" disabled={busy||!missionUser||!missionCode.trim()} onClick={completeMission}>ミッション達成として記録</button>
      </div>
    </div>

    <div className="admin-panel">
      <div className="admin-panel-head"><strong>称号一覧</strong><span className="muted">{titles.length}個</span></div>
      <div className="title-admin-list">
        {titles.length===0?<p className="muted">まだ称号がありません。</p>:titles.map(t=><div className="title-admin-row" key={t.id}><span className="title-admin-icon">{t.icon||"🏅"}</span><div><strong>{t.name}</strong>{t.description?<p className="muted">{t.description}</p>:null}</div></div>)}
      </div>
    </div>
  </div></AppShell>;
}