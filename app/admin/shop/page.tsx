"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";

type EventRow={id:string;title:string;status:string};
type Item={id:string;event_id:string;title:string;description:string|null;cost:number;is_active:boolean;sort_order:number;reward_path:string|null;reward_kind:"audio"|"image"|"video"|"file"|null};

export default function AdminShop(){
  const supabase=getSupabase();
  const [events,setEvents]=useState<EventRow[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [items,setItems]=useState<Item[]>([]);
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [cost,setCost]=useState("10");
  const [busy,setBusy]=useState<string|null>(null);
  const [error,setError]=useState("");

  async function loadEvents(){
    if(!supabase)return;
    const r=await supabase.rpc("shuri_admin_list_events");
    if(r.error){setError(r.error.message);return;}
    const list=(r.data??[]) as EventRow[];
    setEvents(list);
    if(!selected&&list.length)setSelected(list[0].id);
  }
  async function loadItems(id:string|null){
    if(!supabase||!id){setItems([]);return;}
    const r=await supabase.rpc("shuri_admin_list_sp_shop_items",{target_event:id});
    if(r.error)setError(r.error.message);else setItems((r.data??[]) as Item[]);
  }
  useEffect(()=>{loadEvents()},[supabase]);
  useEffect(()=>{loadItems(selected)},[selected]);

  function safeFileName(name:string){
    return name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-").replace(/-+/g,"-");
  }
  async function uploadReward(item:Item,file:File){
    if(!supabase)return;
    setBusy("reward-"+item.id);setError("");
    const kind=file.type.startsWith("audio/")?"audio":file.type.startsWith("image/")?"image":file.type.startsWith("video/")?"video":"file";
    const path="shop/"+item.id+"/reward/"+Date.now()+"-"+safeFileName(file.name);
    const up=await supabase.storage.from("shuri-gacha-assets").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type||undefined});
    if(up.error){setError(up.error.message);setBusy(null);return;}
    const rpc=await supabase.rpc("shuri_admin_set_sp_shop_reward",{target_item:item.id,new_reward_path:path,new_reward_kind:kind});
    if(rpc.error)setError(rpc.error.message);else await loadItems(selected);
    setBusy(null);
  }

  async function createItem(){
    if(!supabase||!selected||!title.trim())return;
    const n=Number(cost);
    if(!Number.isInteger(n)||n<=0){setError("必要SPは1以上の整数にしてね");return;}
    setBusy("new");setError("");
    const {error:e}=await supabase.rpc("shuri_admin_create_sp_shop_item",{target_event:selected,item_title:title.trim(),item_description:description.trim(),item_cost:n});
    if(e)setError(e.message);else{setTitle("");setDescription("");setCost("10");await loadItems(selected);}
    setBusy(null);
  }
  async function toggle(item:Item){
    if(!supabase)return;
    setBusy(item.id);
    const {error:e}=await supabase.rpc("shuri_admin_set_sp_shop_item_active",{target_item:item.id,new_active:!item.is_active});
    if(e)setError(e.message);else await loadItems(selected);
    setBusy(null);
  }
  async function remove(item:Item){
    if(!supabase)return;
    setBusy("del-"+item.id);
    const {error:e}=await supabase.rpc("shuri_admin_delete_sp_shop_item",{target_item:item.id});
    if(e)setError(e.message);else await loadItems(selected);
    setBusy(null);
  }

  const current=events.find(e=>e.id===selected);
  return <AppShell><div className="admin-page">
    <div className="admin-hero"><div><div className="eyebrow">SP SHOP MANAGEMENT</div><h2>🛍️ SP SHOP管理</h2></div></div>
    <AdminNav/>
    {error?<p className="notice danger">{error}</p>:null}
    {events.length?<div className="event-tabs admin-event-tabs">{events.map(e=><button key={e.id} className={selected===e.id?"event-tab active":"event-tab"} onClick={()=>setSelected(e.id)}><span>{e.title}</span><small className={"status-"+e.status}>{e.status}</small></button>)}</div>:<div className="card"><p className="muted">先にイベントを作成してね。</p></div>}
    {current?<>
      <div className="admin-panel">
        <div className="admin-panel-head"><strong>交換商品を追加</strong><span className="muted">{current.title}</span></div>
        <div className="admin-shop-form">
          <input className="field" value={title} onChange={e=>setTitle(e.target.value)} placeholder="例：限定ボイス"/>
          <textarea className="field" value={description} onChange={e=>setDescription(e.target.value)} placeholder="説明（任意）"/>
          <label><span>必要SP</span><input className="field" type="number" min="1" step="1" value={cost} onChange={e=>setCost(e.target.value)}/></label>
          <button className="btn block" disabled={busy==="new"||!title.trim()} onClick={createItem}>＋ 商品を追加</button>
        </div>
      </div>
      <div className="admin-panel">
        <div className="admin-panel-head"><strong>商品一覧</strong><span className="muted">{items.length}件</span></div>
        <div className="admin-shop-list">
          {items.length===0?<p className="muted">まだ商品がありません。</p>:items.map(item=><div className="admin-shop-item" key={item.id}>
            <div><div className="row"><strong>{item.title}</strong><span className={item.is_active?"admin-status status-active":"admin-status status-paused"}>{item.is_active?"公開中":"停止中"}</span></div>{item.description?<p className="muted">{item.description}</p>:null}<strong>✨ {item.cost} SP</strong>{item.reward_path?<div className="muted">🎁 受け取り素材：{item.reward_kind==="audio"?"音源 / ボイス":item.reward_kind==="image"?"画像":item.reward_kind==="video"?"動画":"ファイル"} 登録済み</div>:<div className="muted">🎁 受け取り素材：未登録</div>}</div>
            <label className="admin-upload-box">
              <span>🎁 交換後素材をアップロード</span>
              <input type="file" accept="audio/*,image/*,video/*,.zip,.pdf" disabled={busy!==null} onChange={e=>{const file=e.target.files?.[0];if(file)uploadReward(item,file);e.currentTarget.value="";}}/>
              <small>{item.reward_path?"差し替え可能":"限定ボイス・画像・音源など"}</small>
            </label>
            <div className="admin-shop-actions"><button className="btn secondary" disabled={busy===item.id} onClick={()=>toggle(item)}>{item.is_active?"停止":"公開"}</button><button className="mini-danger" disabled={busy==="del-"+item.id} onClick={()=>remove(item)}>削除</button></div>
          </div>)}
        </div>
      </div>
    </>:null}
  </div></AppShell>;
}