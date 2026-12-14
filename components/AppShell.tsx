"use client";
import Link from "next/link";
import {House,Dices,Library,ShoppingBag,UserRound,Bell,Menu,X} from "lucide-react";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";

const links=[["home","/","ホーム",House],["gacha","/?view=gacha","ガチャ",Dices],["collection","/?view=collection","図鑑",Library],["shop","/?view=shop","SP",ShoppingBag],["profile","/?view=profile","マイページ",UserRound]] as const;

export default function AppShell({children}:{children:React.ReactNode}){
  const path=usePathname();
  const [view,setView]=useState("home");
  const [menuOpen,setMenuOpen]=useState(false);
  const isAdmin=path.startsWith("/admin");

  useEffect(()=>{
    const sync=()=>setView(new URLSearchParams(window.location.search).get("view")||"home");
    sync();
    window.addEventListener("popstate",sync);
    return ()=>window.removeEventListener("popstate",sync);
  },[path]);

  return <div className="app">
    <header className="top"><button className="menu-trigger" onClick={()=>setMenuOpen(v=>!v)} aria-label={menuOpen?"メニューを閉じる":"メニューを開く"}>{menuOpen?<X size={22}/>:<Menu size={22}/>}</button><Link href="/" className="brand">🐰 SHURI <span>GACHA</span></Link><Link href="/?view=stats" className={view==="stats"?"top-bell active":"top-bell"} aria-label="UR速報・匿名統計"><Bell size={21}/></Link></header>
    {menuOpen?<><button className="menu-scrim" aria-label="閉じる" onClick={()=>setMenuOpen(false)}/><aside className="menu-drawer"><div className="eyebrow">MENU</div>{[["ガチャ","/?view=gacha"],["図鑑","/?view=collection"],["ミッション","/?view=missions"],["SPショップ","/?view=shop"],["UR速報・統計","/?view=stats"],["応援ミッション","/gift-missions"],["イラストギャラリー","/gift-gallery"],["マイページ","/?view=profile"]].map(([label,href])=><Link href={href} key={href} onClick={()=>setMenuOpen(false)}>{label}<span>›</span></Link>)}{!isAdmin?<Link href="/admin" onClick={()=>setMenuOpen(false)}>管理画面<span>›</span></Link>:null}</aside></>:null}
    {children}
    {!isAdmin?<nav className="nav" aria-label="メインメニュー">
      {links.map(([key,href,label,Icon])=><Link href={href} key={key} onClick={()=>setView(key)} className={path==="/"&&view===key?"active":""}><Icon size={20}/>{label}</Link>)}
    </nav>:null}
  </div>
}
