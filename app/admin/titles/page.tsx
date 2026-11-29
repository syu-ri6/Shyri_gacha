"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";

type TitleRow={id:string;name:string;description:string|null;icon:string|null;created_at:string};
type UserRow={user_id:string;reality_name:string|null;verification_status:string};

export default function AdminTitles(){
  const supabase=getSupabase();
  const [titles,setTitles]=useState<TitleRow[]>([]);
  const [users,setUsers]=useState<UserRow[]>([]);
  const [name,setName]=useState("");
  const [description,setDescription]=useState("");
  const [icon,setIcon]=useState("🏅");
  const [selectedUser,setSelectedUser]=useState("");
  const [selectedTitle,setSelectedTitle]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  async function load(){
    if(!supabase)return;
    const [t,u]=await Promise.all([
      supabase.rpc("shuri_admin_list_titles"),
      supabase.rpc("shuri_admin_list_title_users")
    ]);
    if(t.error)setError(t.error.message);else{
      const list=(t.data??[]) as TitleRow[];
      setTitles(list);
      if(!selectedTitle&&list[0])setSelectedTitle(list[0].id);
    }
    if(u.error)setError(u.error.message);else{
      const list=(u.data??[]) as UserRow[];
      setUsers(list);
      if(!selectedUser&&list[0])setSelectedUser(list[0].user_id);
    }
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
    if(e)setError(e.message);
    setBusy(false);
  }

  return <AppShell><div className="admin-page">
    <div className="admin-hero"><div><div className="eyebrow">TITLE MANAGEMENT</div><h2>🏅 称号管理</h2></div></div>
    <AdminNav/>
    {error?<p className="notice danger">{error}</p>:null}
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
      <div className="admin-panel-head"><strong>称号一覧</strong><span className="muted">{titles.length}個</span></div>
      <div className="title-admin-list">
        {titles.length===0?<p className="muted">まだ称号がありません。</p>:titles.map(t=><div className="title-admin-row" key={t.id}><span className="title-admin-icon">{t.icon||"🏅"}</span><div><strong>{t.name}</strong>{t.description?<p className="muted">{t.description}</p>:null}</div></div>)}
      </div>
    </div>
  </div></AppShell>;
}