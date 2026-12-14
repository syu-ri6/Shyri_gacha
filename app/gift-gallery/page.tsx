"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import styles from "./gallery.module.css";
type Item={id:string;imageUrl:string;submittedAt:string};
export default function GiftGalleryPage(){
 const[items,setItems]=useState<Item[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{fetch("/api/gift-gallery").then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"読み込めませんでした");setItems(d.items??[])}).catch(e=>setError(e instanceof Error?e.message:"読み込みに失敗しました")).finally(()=>setLoading(false))},[]);
 return <AppShell><main className={styles.page}><header className={styles.hero}><span>SHURI'S GIFT GALLERY</span><h1>みんなから届いたイラスト</h1><p>「みんなにも見てほしい」を選んでくれた作品だけを載せています。</p><Link href="/gift-missions">応援ミッションに参加する →</Link></header>
  {loading?<p className={styles.empty}>ギャラリーを読み込み中...</p>:error?<p className={styles.empty}>{error}</p>:items.length===0?<p className={styles.empty}>イラストが届くのを楽しみに待っててね🐰</p>:<section className={styles.grid} aria-label="イラスト一覧">{items.map((item,i)=><figure key={item.id}><img src={item.imageUrl} alt={`しゅりへのお祝いイラスト ${i+1}`} loading="lazy"/><figcaption>しゅりへのプレゼント 💌</figcaption></figure>)}</section>}
 </main></AppShell>
}
