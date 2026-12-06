"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import AdminNav from "@/components/AdminNav";
import {getSupabase} from "@/lib/supabase";

type RequestRow={verification_status:string};
type EventRow={id:string;title:string;status:string};
type HistoryRow={ticket_count:number};
type UrChoiceRow={status:string};

export default function Admin(){
  const supabase=getSupabase();
  const [pending,setPending]=useState(0);
  const [verified,setVerified]=useState(0);
  const [activeTitle,setActiveTitle]=useState("");
  const [recentGranted,setRecentGranted]=useState(0);
  const [urChoicePending,setUrChoicePending]=useState(0);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);

  useEffect(()=>{(async()=>{
    if(!supabase){setError("Supabase is not configured");setLoading(false);return;}
    const [requests,events,history,urChoices]=await Promise.all([
      supabase.rpc("shuri_admin_list_pending"),
      supabase.rpc("shuri_admin_list_events"),
      supabase.rpc("shuri_admin_ticket_history"),
      supabase.rpc("shuri_admin_list_ur_reward_choices")
    ]);
    if(requests.error)setError(requests.error.message);
    else{
      const rows=(requests.data??[]) as RequestRow[];
      setPending(rows.filter(r=>r.verification_status==="pending").length);
      setVerified(rows.filter(r=>r.verification_status==="verified").length);
    }
    if(events.error)setError(events.error.message);
    else{
      const active=((events.data??[]) as EventRow[]).find(e=>e.status==="active");
      setActiveTitle(active?.title??"");
    }
    if(history.error)setError(history.error.message);
    else setRecentGranted(((history.data??[]) as HistoryRow[]).slice(0,20).reduce((s,h)=>s+Number(h.ticket_count||0),0));
    if(urChoices.error)setError(urChoices.error.message);
    else setUrChoicePending(((urChoices.data??[]) as UrChoiceRow[]).filter(r=>r.status==="pending").length);
    setLoading(false);
  })()},[supabase]);

  return <AppShell>
    <div className="admin-page">
      <div className="admin-hero"><div><div className="eyebrow">SHURI GACHA CONTROL</div><h2>管理ホーム</h2><p className="muted">運営状況と対応が必要なお知らせを確認できます。</p></div><Link href="/" className="admin-home-link">ユーザー画面へ</Link></div>
      <AdminNav/>
      {error?<p className="notice danger">{error}</p>:null}
      {loading?<p>読み込み中...</p>:<>
        <section className="admin-notifications"><div><div className="eyebrow">NOTIFICATIONS</div><h3>お知らせ</h3></div><div className="admin-notice-list">{pending>0?<Link href="/admin/verification">🟡 本人確認が<strong>{pending}件</strong> 承認待ちです <span>確認する ›</span></Link>:<p>✅ 承認待ちの本人確認はありません</p>}{urChoicePending>0?<Link href="/admin/ur-rewards">🏆 UR景品の選択が<strong>{urChoicePending}件</strong> 届いています <span>確認する ›</span></Link>:<p>✅ 未対応のUR景品選択はありません</p>}{activeTitle?<p>🎰 開催中のイベント：<strong>{activeTitle}</strong></p>:<Link href="/admin/events">⚪ 開催中のイベントがありません <span>イベントを設定 ›</span></Link>}</div></section><div className="admin-summary-grid">
          <div className="admin-summary-card"><span>開催中</span><strong>{activeTitle?"1":"0"}</strong><small>{activeTitle||"イベントなし"}</small></div>
          <div className="admin-summary-card"><span>承認待ち</span><strong>{pending}</strong><small>本人確認</small></div>
          <div className="admin-summary-card"><span>確認済み</span><strong>{verified}</strong><small>ユーザー</small></div>
          <div className="admin-summary-card"><span>直近配布</span><strong>{recentGranted}</strong><small>チケット</small></div>
        </div>
        <div className="admin-menu-grid">
          <Link href="/admin/events" className="admin-menu-card"><span>🎰</span><strong>イベント管理</strong><small>景品・確率・SP・公開設定</small></Link>
          <Link href="/admin/verification" className="admin-menu-card"><span>👤</span><strong>本人確認</strong><small>承認待ちをまとめて確認</small></Link>
          <Link href="/admin/tickets" className="admin-menu-card"><span>🎟</span><strong>チケット配布</strong><small>ユーザーにすぐ配布</small></Link>
          <Link href="/admin/history" className="admin-menu-card"><span>🧾</span><strong>配布履歴</strong><small>いつ・誰に・何枚</small></Link>\n          <Link href="/admin/ur-rewards" className="admin-menu-card"><span>🏆</span><strong>UR景品の選択</strong><small>{urChoicePending}件が対応待ち</small></Link>
        </div>
      </>}
    </div>
  </AppShell>;
}
