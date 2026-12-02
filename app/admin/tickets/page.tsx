"use client";
import {useEffect,useMemo,useState} from "react";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";

type Row={user_id:string;reality_name:string;verification_status:string};

export default function AdminTickets(){
 const supabase=getSupabase();
 const [rows,setRows]=useState<Row[]>([]);
 const [counts,setCounts]=useState<Record<string,string>>({});
 const [q,setQ]=useState("");
 const [busy,setBusy]=useState<string|null>(null);
 const [selectedUserId,setSelectedUserId]=useState<string|null>(null);
 const [confirmUserId,setConfirmUserId]=useState<string|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);

 async function load(){
   if(!supabase)return;
   const r=await supabase.rpc("shuri_admin_list_pending");
   if(r.error)setError(r.error.message);else setRows(((r.data??[]) as Row[]).filter(x=>x.verification_status==="verified"));
   setLoading(false);
 }
 useEffect(()=>{load()},[supabase]);

 async function grant(userId:string){
   if(!supabase)return;
   const count=Number(counts[userId]||1);
   if(!Number.isInteger(count)||count<1){setError("チケット枚数は1以上の整数にしてね");return;}
   setBusy(userId);setError("");
   const {error}=await supabase.rpc("shuri_admin_grant_tickets",{target_user:userId,ticket_count:count});
   if(error)setError(error.message);else {setCounts(v=>({...v,[userId]:"1"}));setConfirmUserId(null);await load();}
   setBusy(null);
 }

 const filtered=useMemo(()=>rows.filter(r=>(r.reality_name||"").toLowerCase().includes(q.toLowerCase())),[rows,q]);

 return <AppShell><div className="admin-page">
   <div className="admin-hero"><div><div className="eyebrow">TICKET DISTRIBUTION</div><h2>🎟 チケット配布</h2><p className="muted">確認済みユーザーへすぐ配布。</p></div></div>
   <AdminNav/>
   {error?<p className="notice danger">{error}</p>:null}
   <div className="admin-panel admin-search-panel"><input className="field" value={q} onChange={e=>setQ(e.target.value)} placeholder="REALITY名で検索"/><p className="muted">名前をタップして選択し、配布枚数を入力してください。</p></div>
   {loading?<p>読み込み中...</p>:filtered.length===0?<div className="admin-panel"><p className="muted">該当する確認済みユーザーはいません。</p></div>:<>
     <div className="ticket-user-grid">
       {filtered.map(r=><button type="button" className={"ticket-user-choice"+(selectedUserId===r.user_id?" selected":"")} key={r.user_id} onClick={()=>{setSelectedUserId(r.user_id);setConfirmUserId(null);if(!counts[r.user_id])setCounts(v=>({...v,[r.user_id]:"1"}));}}>
         <strong>{r.reality_name||"名前未登録"}</strong>
         <span>{selectedUserId===r.user_id?"選択中":"タップして選択"}</span>
       </button>)}
     </div>
     {selectedUserId?(()=>{
       const selected=filtered.find(r=>r.user_id===selectedUserId);
       if(!selected)return null;
       const count=counts[selected.user_id]||"1";
       const numericCount=Number(count);
       const valid=Number.isInteger(numericCount)&&numericCount>=1;
       return <div className="admin-panel ticket-selected-panel">
         <div className="eyebrow">SELECTED USER</div>
         <h3>{selected.reality_name||"名前未登録"} さん</h3>
         <label className="muted" htmlFor="ticket-count">配布枚数</label>
         <div className="ticket-presets ticket-choice-presets">{[1,2,3,4,5,6,7,8,9,10].map(n=><button type="button" key={n} className={count===String(n)?"btn preset-active":"btn secondary"} disabled={busy===selected.user_id} onClick={()=>{setCounts(v=>({...v,[selected.user_id]:String(n)}));setConfirmUserId(null);}}>{n}枚</button>)}</div>
         <div className="admin-ticket-send ticket-keyboard-input">
           <input id="ticket-count" className="field" type="number" min="1" step="1" inputMode="numeric" pattern="[0-9]*" value={count} onChange={e=>{setCounts(v=>({...v,[selected.user_id]:e.target.value}));setConfirmUserId(null);}} aria-label="チケット配布枚数"/>
           <button type="button" className="btn" disabled={!valid||busy===selected.user_id} onClick={()=>setConfirmUserId(selected.user_id)}>{valid?`${numericCount}枚送りますか？`:"枚数を入力してください"}</button>
         </div>
         {confirmUserId===selected.user_id?<div className="ticket-confirm-box">
           <p><strong>{selected.reality_name||"名前未登録"}</strong> さんに、チケットを<strong>{numericCount}枚</strong>送ります。</p>
           <div className="ticket-confirm-actions">
             <button type="button" className="btn secondary" disabled={busy===selected.user_id} onClick={()=>setConfirmUserId(null)}>戻る</button>
             <button type="button" className="btn" disabled={!valid||busy===selected.user_id} onClick={()=>grant(selected.user_id)}>{busy===selected.user_id?"送信中...":"🎟 この内容で送信"}</button>
           </div>
         </div>:null}
       </div>;
     })():<div className="admin-panel ticket-selected-empty"><p className="muted">配布する人を選ぶと、ここに枚数入力欄が表示されます。</p></div>}
   </>}
 </div></AppShell>
}