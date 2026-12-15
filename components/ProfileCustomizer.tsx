"use client";
import {useEffect,useState} from "react";
import {getSupabase} from "@/lib/supabase";
import {cardDisplayName} from "@/lib/card-display-name";

type Card={id:string;title:string;rarity:string;image_url:string|null;image_path:string|null};
type Title={title_id:string;title_name:string;icon:string|null;equipped:boolean};
type CatalogCard={rarity:string;owned:boolean};
type Settings={avatar:string|null;favorites:string[];total_pulls:number;cards:Card[]};
const empty:Settings={avatar:null,favorites:[],total_pulls:0,cards:[]};
const rarities=["N","R","SR","SSR","UR"];

function localArt(card:Card){
  const n=card.title.match(/^N CARD (0[1-7])$/);
  if(n)return "/cards/n-"+n[1]+"-card.jpg";
  if(card.title==="やる気がログアウトしたあなたへ")return "/cards/ssr-27.webp";
  return card.image_url||"";
}
function loadImage(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const image=new Image();image.crossOrigin="anonymous";
    image.onload=()=>resolve(image);image.onerror=()=>reject(new Error("画像を読み込めませんでした"));image.src=src;
  });
}
function roundedImage(ctx:CanvasRenderingContext2D,img:HTMLImageElement,x:number,y:number,w:number,h:number,r:number,cover=false){
  const scale=cover?Math.max(w/img.width,h/img.height):Math.min(w/img.width,h/img.height);
  const iw=img.width*scale,ih=img.height*scale;
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.clip();
  ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);ctx.restore();
}
function canvasBlob(canvas:HTMLCanvasElement):Promise<Blob>{
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("画像を作成できませんでした")),"image/png"));
}
async function avatarFromFile(file:File):Promise<string>{
  if(!["image/png","image/jpeg","image/webp","image/gif"].includes(file.type)||file.size>8*1024*1024)
    throw new Error("PNG・JPEG・WebP・GIF（8MBまで）を選んでね。");
  const url=URL.createObjectURL(file);
  try{
    const img=await loadImage(url),c=document.createElement("canvas");c.width=256;c.height=256;
    const ctx=c.getContext("2d");if(!ctx)throw new Error("画像を処理できませんでした");
    const side=Math.min(img.width,img.height);
    ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,256,256);
    return c.toDataURL("image/png");
  }finally{URL.revokeObjectURL(url);}
}

export default function ProfileCustomizer({userId,name,titles,catalog,onEquip,onAvatar}:{userId:string;name:string;titles:Title[];catalog:CatalogCard[];onEquip:(id:string|null)=>Promise<void>;onAvatar:(avatar:string|null)=>void}){
  const [saved,setSaved]=useState<Settings>(empty),[avatar,setAvatar]=useState<string|null>(null),[favorites,setFavorites]=useState<string[]>([]);
  const [art,setArt]=useState<Record<string,string>>({}),[showPulls,setShowPulls]=useState(false);
  const [format,setFormat]=useState<"square"|"portrait">("square"),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
  const [notice,setNotice]=useState(""),[error,setError]=useState("");
  const supabase=getSupabase();
  const equipped=titles.find(t=>t.equipped);
  const chosen=saved.favorites.map(id=>saved.cards.find(c=>c.id===id)).filter((c):c is Card=>!!c);
  const owned=catalog.filter(c=>c.owned).length,percent=catalog.length?Math.round(owned/catalog.length*100):0;
  const counts=rarities.map(r=>({rarity:r,owned:catalog.filter(c=>c.rarity===r&&c.owned).length,total:catalog.filter(c=>c.rarity===r).length}));

  useEffect(()=>{
    if(!supabase)return;
    let active=true;setReady(false);setSaved(empty);setAvatar(null);setFavorites([]);setArt({});
    supabase.rpc("shuri_get_profile_customization").then(async({data,error:e})=>{
      if(!active)return;
      if(e){setError(e.message);return;}
      const s=data as Settings;setSaved(s);setAvatar(s.avatar);onAvatar(s.avatar);setFavorites(s.favorites);
      const entries=await Promise.all(s.cards.map(async c=>{
        let src=localArt(c);
        if(c.image_path){
          const {data:signed}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(c.image_path,3600);
          if(signed?.signedUrl)src=signed.signedUrl;
        }
        return [c.id,src] as const;
      }));
      if(active){setArt(Object.fromEntries(entries));setReady(true);}
    });
    return ()=>{active=false;};
  },[supabase,userId,onAvatar]);

  async function save(){
    if(!supabase||!ready)return;
    setBusy(true);setError("");setNotice("");
    try{
      const {error:e}=await supabase.rpc("shuri_save_profile_customization",{avatar,favorites});
      if(e)throw e;
      setSaved(s=>({...s,avatar,favorites}));onAvatar(avatar);setNotice("プロフィールを保存しました。");
    }catch(e){setError(e instanceof Error?e.message:"保存できませんでした。");}finally{setBusy(false);}
  }
  function toggle(id:string){
    setError("");setNotice("");
    if(favorites.includes(id))setFavorites(favorites.filter(x=>x!==id));
    else if(favorites.length<3)setFavorites([...favorites,id]);
    else setError("お気に入りは3枚までです。");
  }
  const postText=()=>`SHURI GACHA プロフィール 🐰\n${name||"しゅりなー"}\n図鑑 ${percent}%（${owned}/${catalog.length}種類）\n${equipped?equipped.icon||"🏅":""} ${equipped?.title_name||""}\n#SHURIGACHA`;
  async function generate(){
    const width=1080,height=format==="square"?1080:1920;
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d");if(!ctx)throw new Error("画像を作成できませんでした");
    const bg=ctx.createLinearGradient(0,0,width,height);bg.addColorStop(0,"#332044");bg.addColorStop(.5,"#1c1129");bg.addColorStop(1,"#100b18");
    ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
    ctx.strokeStyle="#cb9ce8";ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(24,24,width-48,height-48,36);ctx.stroke();
    const tall=format==="portrait",top=tall?90:60;
    function label(text:string,x:number,y:number,size:number,color="#fff",weight=700,maxWidth=950-x){
      ctx!.fillStyle=color;ctx!.font=`${weight} ${size}px system-ui, sans-serif`;ctx!.textAlign="left";
      ctx!.fillText(text,x,y,maxWidth);
    }
    label("SHURI GACHA  /  PROFILE",64,top+32,30,"#e4b9f8",900);
    const avatarY=top+65,avatarSize=tall?210:135;
    ctx.fillStyle="#69447f";ctx.beginPath();ctx.arc(64+avatarSize/2,avatarY+avatarSize/2,avatarSize/2,0,Math.PI*2);ctx.fill();
    if(saved.avatar){
      const img=await loadImage(saved.avatar);ctx.save();ctx.beginPath();ctx.arc(64+avatarSize/2,avatarY+avatarSize/2,avatarSize/2,0,Math.PI*2);ctx.clip();
      ctx.drawImage(img,64,avatarY,avatarSize,avatarSize);ctx.restore();
    }else{ctx.font=`${avatarSize*.55}px system-ui`;ctx.textAlign="center";ctx.fillStyle="#fff";ctx.fillText("🐰",64+avatarSize/2,avatarY+avatarSize*.7);}
    const tx=84+avatarSize;
    label(name||"しゅりなー",tx,avatarY+avatarSize*.48,tall?49:42);
    label(equipped?`${equipped.icon||"🏅"} ${equipped.title_name}`:"称号未設定",tx,avatarY+avatarSize*.8,26,"#e4b9f8");
    const statsY=avatarY+avatarSize+(tall?80:50);
    label("図鑑達成率",64,statsY,26,"#d9bce9");
    label(`${percent}%   ·   ${owned} / ${catalog.length} 種類`,64,statsY+55,42);
    const favY=statsY+(tall?150:105);
    label("お気に入りカード",64,favY,30,"#e4b9f8");
    const cardY=favY+20,cardW=270,cardH=tall?510:245;
    for(let i=0;i<3;i++){
      const x=72+i*320,c=chosen[i];
      ctx.fillStyle="#382447";ctx.beginPath();ctx.roundRect(x,cardY,cardW,cardH,18);ctx.fill();
      if(c&&!art[c.id])throw new Error("お気に入りカードの画像を読み込めませんでした。");
      if(c&&art[c.id]){
        const img=await loadImage(art[c.id]);roundedImage(ctx,img,x+5,cardY+5,cardW-10,cardH-10,14);
      }
      if(c)label(cardDisplayName(c.title),x,cardY+cardH+28,21,"#fff",700,cardW);
    }
    const rarityY=cardY+cardH+(tall?105:70);
    label("レアリティ別コンプリート",64,rarityY,30,"#e4b9f8");
    counts.forEach((r,i)=>{
      const y=rarityY+42+i*(tall?74:32);
      label(`${r.rarity}    ${r.owned} / ${r.total}${r.total>0&&r.owned===r.total?"  COMPLETE":""}`,64,y, tall?28:22);
    });
    if(showPulls)label(`総ガチャ回数 ${saved.total_pulls}回`,64,height-62,25,"#d9bce9");
    return canvasBlob(canvas);
  }
  async function saveImage(){
    setBusy(true);setError("");setNotice("");
    try{
      const blob=await generate(),url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=`SHURI-GACHA-profile-${format}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
      setNotice("画像を保存しました。X投稿時に手動で添付できます。");
    }catch(e){setError(e instanceof Error?e.message:"画像を保存できませんでした。");}finally{setBusy(false);}
  }
  async function copyText(){
    const text=postText()+(showPulls?`\n総ガチャ ${saved.total_pulls}回`:"");
    try{await navigator.clipboard.writeText(text);setNotice("投稿文章をコピーしました。");}
    catch{setError("コピーできませんでした。下の文章を選択してコピーしてね。");}
  }
  const text=postText()+(showPulls?`\n総ガチャ ${saved.total_pulls}回`:"");
  return <section className="card stack profile-customizer">
    {chosen.length>0?<div><h3>💎 お気に入りカード</h3><div className="profile-card-picker">{chosen.map(c=><div className="profile-pick" key={c.id}>{art[c.id]?<img src={art[c.id]} alt=""/>:<span>🎴</span>}<small>{c.rarity} {cardDisplayName(c.title)}</small></div>)}</div></div>:null}
    <div><div className="eyebrow">PROFILE STUDIO</div><h3>🐰 プロフィールをカスタマイズ</h3></div>
    {error?<p role="alert" className="error">{error}</p>:null}{notice?<p role="status" className="success">{notice}</p>:null}
    <div className="profile-edit-avatar">
      {avatar?<img src={avatar} alt="アイコンのプレビュー"/>:<span>🐰</span>}
      <label>アイコンを変更<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy||!ready}
        onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{setAvatar(await avatarFromFile(f));setError("");setNotice("");}catch(err){setError(err instanceof Error?err.message:"画像を読み込めませんでした。");}e.target.value="";}}/></label>
      {avatar?<button className="btn secondary" onClick={()=>setAvatar(null)}>標準に戻す</button>:null}
    </div>
    <label>表示する称号<select className="field" value={equipped?.title_id||""} disabled={busy} onChange={e=>onEquip(e.target.value||null)}>
      <option value="">表示しない</option>{titles.map(t=><option key={t.title_id} value={t.title_id}>{t.icon||"🏅"} {t.title_name}</option>)}
    </select></label>
    <div><strong>お気に入りカード {favorites.length}/3</strong><p className="muted">獲得済みカードから選択できます。</p></div>
    <div className="profile-card-picker">{saved.cards.map(c=><button type="button" key={c.id} className={favorites.includes(c.id)?"profile-pick selected":"profile-pick"} aria-pressed={favorites.includes(c.id)} onClick={()=>toggle(c.id)}>
      {art[c.id]?<img src={art[c.id]} alt=""/>:<span>🎴</span>}<small>{c.rarity} {cardDisplayName(c.title)}</small>
    </button>)}</div>
    {ready&&saved.cards.length===0?<p className="muted">まだ獲得済みカードはありません。</p>:null}
    <button className="btn" disabled={busy||!ready} onClick={save}>アイコン・お気に入りを保存</button>
    <div className="profile-share-controls">
      <h3>📤 プロフィール共有</h3>
      <div className="row"><button className={format==="square"?"btn":"btn secondary"} onClick={()=>setFormat("square")}>正方形</button><button className={format==="portrait"?"btn":"btn secondary"} onClick={()=>setFormat("portrait")}>縦長</button></div>
      <label><input type="checkbox" checked={showPulls} onChange={e=>setShowPulls(e.target.checked)}/> 総ガチャ回数を表示する</label>
      <p className="muted">保存済みのアイコン・称号・お気に入りを使用します。画像を保存してから、Xの投稿に手動で添付してね。</p>
      <button className="btn" disabled={busy||!ready} onClick={saveImage}>1080px PNGを保存</button>
      <a className="btn secondary" href={"https://x.com/intent/post?text="+encodeURIComponent(text)} target="_blank" rel="noreferrer">𝕏 投稿画面を開く</a>
      <button className="btn secondary" onClick={copyText}>投稿文章をコピー</button>
      <textarea className="field" readOnly value={text} aria-label="投稿文章" rows={4}/>
    </div>
  </section>;
}
