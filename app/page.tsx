"use client";
import {Suspense,useEffect,useRef,useState} from "react";
import {useSearchParams} from "next/navigation";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {getSupabase} from "@/lib/supabase";
import type {User} from "@supabase/supabase-js";

type Profile={
  user_id:string;
  reality_name:string;
  verification_status:"unverified"|"pending"|"verified"|"rejected";
  reality_verified_at:string|null;
};
type GachaEvent={id:string;title:string;status:string;prize_count:number;total_weight:number};
type GachaPrize={id:string;display_title:string;rarity:string;probability:number;is_secret:boolean};
type DrawResult={
  draw_id:string;result_position:number;prize_id:string;prize_title:string;
  rarity:string;is_secret:boolean;is_duplicate:boolean;sp_awarded:number;
  remaining_balance:number;remaining_sp:number;
};
function drawAssetKey(row:Pick<DrawResult,"draw_id"|"result_position">){return row.draw_id+":"+row.result_position;}
type CollectionItem={
  event_id:string;event_title:string;event_status:string;prize_id:string;prize_title:string;
  rarity:string;is_secret:boolean;owned:boolean;obtained_count:number;first_obtained_at:string|null;
  card_image_url:string|null;download_url:string|null;download_kind:"audio"|"image"|"video"|"file"|null;
  card_image_path:string|null;download_path:string|null;
};
type SpShopItem={id:string;event_id:string;event_title:string;title:string;description:string|null;cost:number};
type SpRedemption={redemption_id:string;item_id:string;event_id:string;item_title:string;cost:number;reward_path:string|null;reward_kind:"audio"|"image"|"video"|"file"|null;created_at:string};
type MyTitle={title_id:string;title_name:string;description:string|null;icon:string|null;acquired_at:string;equipped:boolean};
type MissionItem={mission_id:string;code:string;title:string;description:string|null;trigger_type:string;target_count:number;trigger_value:string|null;progress:number;completed:boolean;claimed:boolean;reward_ticket:number;reward_sp:number;reward_title_name:string|null;reward_title_icon:string|null};
type PityStatus={event_id:string;threshold:number|null;pulls_since_reset:number;remaining:number|null;enabled:boolean};
type UrAlert={event_title:string;prize_title:string;rarity:string;drawn_at:string};
type GachaStats={event_id:string;event_title:string;total_pulls:number;unique_players:number;n_count:number;r_count:number;sr_count:number;ssr_count:number;ur_count:number;duplicate_count:number;total_sp_awarded:number};
type RecentDraw={prize_id:string;prize_title:string;rarity:string;is_duplicate:boolean;sp_awarded:number;drawn_at:string;card_image_url:string|null;card_image_path:string|null};

const R_CARD_ARTS=["/cards/r-09.jpg","/cards/r-10.jpg","/cards/r-13-outing.jpg","/cards/r-13-walk.jpg"];
const SSR_CARD_ARTS=["/cards/ssr-19.jpg","/cards/ssr-20.jpg","/cards/ssr-21.jpg","/cards/ssr-21-clock.jpg","/cards/ssr-22.jpg"];
const UR_CARD_ARTS=["/cards/ur-23.jpg","/cards/ur-24.jpg"];
const SR_CARD_ARTS=["/cards/sr-14.jpg","/cards/sr-15.jpg","/cards/sr-16.jpg","/cards/sr-17.jpg","/cards/sr-18.jpg"];
function pickURCardArt(){return UR_CARD_ARTS[Math.floor(Math.random()*UR_CARD_ARTS.length)];}
function pickSSRCardArt(){return SSR_CARD_ARTS[Math.floor(Math.random()*SSR_CARD_ARTS.length)];}
function pickRCardArt(){return R_CARD_ARTS[Math.floor(Math.random()*R_CARD_ARTS.length)];}
function pickSrCardArt(){return SR_CARD_ARTS[Math.floor(Math.random()*SR_CARD_ARTS.length)];}
const N_WALLPAPERS:Record<string,string>={
  "N CARD 01":"/cards/n-01.jpg",
  "N CARD 02":"/cards/n-02.jpg",
  "N CARD 03":"/cards/n-03.jpg",
  "N CARD 04":"/cards/n-04.jpg",
  "N CARD 05":"/cards/n-05.jpg",
  "N CARD 06":"/cards/n-06.jpg",
  "N CARD 07":"/cards/n-07.jpg"
};
const N_CARD_ARTS:Record<string,string>={
  "N CARD 01":"/cards/n-01-card.jpg",
  "N CARD 02":"/cards/n-02-card.jpg",
  "N CARD 03":"/cards/n-03-card.jpg",
  "N CARD 04":"/cards/n-04-card.jpg",
  "N CARD 05":"/cards/n-05-card.jpg",
  "N CARD 06":"/cards/n-06-card.jpg",
  "N CARD 07":"/cards/n-07-card.jpg"
};

function Main(){
  const supabase=getSupabase();
  const params=useSearchParams();
  const view=params.get("view")||"home";
  const [user,setUser]=useState<User|null>(null);
  const [profile,setProfile]=useState<Profile|null>(null);
  const [name,setName]=useState("");
  const [ticketBalance,setTicketBalance]=useState(0);
  const [spBalance,setSpBalance]=useState(0);
  const [collection,setCollection]=useState<CollectionItem[]>([]);
  const [collectionEvent,setCollectionEvent]=useState<string>("all");
  const [shopItems,setShopItems]=useState<SpShopItem[]>([]);
  const [shopHistory,setShopHistory]=useState<SpRedemption[]>([]);
  const [shopRewardUrls,setShopRewardUrls]=useState<Record<string,string>>({});
  const [myTitles,setMyTitles]=useState<MyTitle[]>([]);
  const [newTitleQueue,setNewTitleQueue]=useState<MyTitle[]>([]);
  const [missions,setMissions]=useState<MissionItem[]>([]);
  const [pityStatus,setPityStatus]=useState<PityStatus|null>(null);
  const [urAlertEnabled,setUrAlertEnabled]=useState(true);
  const [urAlerts,setUrAlerts]=useState<UrAlert[]>([]);
  const [gachaStats,setGachaStats]=useState<GachaStats[]>([]);
  const [urToast,setUrToast]=useState<UrAlert|null>(null);
  const [recentDraws,setRecentDraws]=useState<RecentDraw[]>([]);
  const [recentDrawAssets,setRecentDrawAssets]=useState<Record<string,string>>({});
  const urLastSeen=useRef<string|null>(null);
  const [selectedCollection,setSelectedCollection]=useState<CollectionItem|null>(null);
  const [signedAssets,setSignedAssets]=useState<Record<string,{card?:string;download?:string}>>({});
  const [event,setEvent]=useState<GachaEvent|null>(null);
  const [prizes,setPrizes]=useState<GachaPrize[]>([]);
  const [results,setResults]=useState<DrawResult[]>([]);
  const [pendingResults,setPendingResults]=useState<DrawResult[]>([]);
  const [drawCardAssets,setDrawCardAssets]=useState<Record<string,string>>({});
  const [animating,setAnimating]=useState(false);
  const [gachaStage,setGachaStage]=useState<"idle"|"tap"|"charging"|"reveal"|"summary">("idle");
  const [animationRarity,setAnimationRarity]=useState("N");
  const [revealIndex,setRevealIndex]=useState(0);
  const [skipTen,setSkipTen]=useState(false);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  async function refreshCore(){
    if(!supabase)return;
    const [pr,tickets,sp]=await Promise.all([
      supabase.rpc("shuri_get_my_profile"),
      supabase.rpc("shuri_get_ticket_balance"),
      supabase.rpc("shuri_get_active_sp_balance")
    ]);
    if(pr.error){setError(pr.error.message);return;}
    if(tickets.error){setError(tickets.error.message);return;}
    if(sp.error){setError(sp.error.message);return;}
    const p=(pr.data?.[0]??null) as Profile|null;
    setProfile(p);
    setName(p?.reality_name??"");
    setTicketBalance(Number(tickets.data??0));
    setSpBalance(Number(sp.data??0));
  }

  async function refreshGacha(){
    if(!supabase)return;
    const [ev,ps,pity]=await Promise.all([
      supabase.rpc("shuri_get_active_event"),
      supabase.rpc("shuri_get_active_prizes"),
      supabase.rpc("shuri_get_pity_status")
    ]);
    if(ev.error){setError(ev.error.message);return;}
    if(ps.error){setError(ps.error.message);return;}
    if(pity.error){setError(pity.error.message);return;}
    setEvent((ev.data?.[0]??null) as GachaEvent|null);
    setPrizes((ps.data??[]) as GachaPrize[]);
    setPityStatus((pity.data?.[0]??null) as PityStatus|null);
  }

  useEffect(()=>{
    if(!supabase){setReady(true);return;}
    supabase.auth.getUser().then(async({data,error})=>{
      if(error)setError(error.message);
      setUser(data.user);
      if(data.user)await refreshCore();
      setReady(true);
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
      setUser(session?.user??null);
      if(session?.user)setTimeout(()=>refreshCore(),0);
      else {setProfile(null);setName("");setTicketBalance(0);}
    });
    return ()=>subscription.unsubscribe();
  },[supabase]);

  useEffect(()=>{
    if(user&&view==="gacha")refreshGacha();
    if(user&&view==="collection"&&supabase){
      supabase.rpc("shuri_get_collection_catalog").then(async({data,error})=>{
        if(error){setError(error.message);return;}
        const items=(data??[]) as CollectionItem[];
        setCollection(items);
        const entries=await Promise.all(items.filter(item=>item.owned).map(async item=>{
          const urls:{card?:string;download?:string}={};
          const nWallpaper=item.rarity==="N"?N_WALLPAPERS[item.prize_title]:undefined;
          if(nWallpaper)urls.card=N_CARD_ARTS[item.prize_title];
          else if(item.rarity==="R")urls.card=pickRCardArt();
          else if(item.rarity==="SR")urls.card=pickSrCardArt();
          else if(item.rarity==="SSR")urls.card=pickSSRCardArt();
          else if(item.rarity==="UR")urls.card=pickURCardArt();
          else if(item.card_image_path){
            const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(item.card_image_path,3600);
            if(s?.signedUrl)urls.card=s.signedUrl;
          }
          if(nWallpaper)urls.download=nWallpaper;
          else if(item.download_path){
            const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(item.download_path,3600);
            if(s?.signedUrl)urls.download=s.signedUrl;
          }
          return [item.prize_id,urls] as const;
        }));
        setSignedAssets(Object.fromEntries(entries));
      });
    }
    if(user&&view==="shop"&&supabase){
      Promise.all([
        supabase.rpc("shuri_get_active_sp_shop"),
        supabase.rpc("shuri_get_my_sp_shop_redemptions")
      ]).then(([items,history])=>{
        if(items.error)setError(items.error.message);else setShopItems((items.data??[]) as SpShopItem[]);
        if(history.error)setError(history.error.message);else{
          const rows=(history.data??[]) as SpRedemption[];
          setShopHistory(rows);
          Promise.all(rows.map(async h=>{
            if(!h.reward_path||h.reward_path.startsWith("local:"))return [h.redemption_id,""] as const;
            const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(h.reward_path,3600);
            return [h.redemption_id,s?.signedUrl??""] as const;
          })).then(entries=>setShopRewardUrls(Object.fromEntries(entries)));
        }
      });
    }
    if(user&&view==="profile"&&supabase){
      Promise.all([
        supabase.rpc("shuri_get_collection_catalog"),
        supabase.rpc("shuri_get_my_missions"),
        supabase.rpc("shuri_get_pity_status"),
        supabase.rpc("shuri_get_my_sp_shop_redemptions"),
        supabase.rpc("shuri_get_recent_draw_items",{limit_count:6})
      ]).then(async([catalog,missionRes,pityRes,history,recent])=>{
        if(catalog.error)setError(catalog.error.message);else{
          const items=(catalog.data??[]) as CollectionItem[];
          setCollection(items);
          const entries=await Promise.all(items.filter(item=>item.owned).map(async item=>{
            const urls:{card?:string;download?:string}={};
            if(item.rarity==="R")urls.card=pickRCardArt();
          else if(item.rarity==="SR")urls.card=pickSrCardArt();
          else if(item.rarity==="SSR")urls.card=pickSSRCardArt();
          else if(item.rarity==="UR")urls.card=pickURCardArt();
            else if(item.card_image_path){
              const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(item.card_image_path,3600);
              if(s?.signedUrl)urls.card=s.signedUrl;
            }
            const nWallpaper=item.rarity==="N"?N_WALLPAPERS[item.prize_title]:undefined;
            if(nWallpaper)urls.download=nWallpaper;
            else if(item.download_path){
              const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(item.download_path,3600);
              if(s?.signedUrl)urls.download=s.signedUrl;
            }
            return [item.prize_id,urls] as const;
          }));
          setSignedAssets(Object.fromEntries(entries));
        }
        if(missionRes.error)setError(missionRes.error.message);else setMissions((missionRes.data??[]) as MissionItem[]);
        if(pityRes.error)setError(pityRes.error.message);else setPityStatus((pityRes.data?.[0]??null) as PityStatus|null);
        if(history.error)setError(history.error.message);else{
          const rows=(history.data??[]) as SpRedemption[];
          setShopHistory(rows);
          const entries=await Promise.all(rows.map(async h=>{
            if(!h.reward_path||h.reward_path.startsWith("local:"))return [h.redemption_id,""] as const;
            const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(h.reward_path,3600);
            return [h.redemption_id,s?.signedUrl??""] as const;
          }));
          setShopRewardUrls(Object.fromEntries(entries));
        }
        if(recent.error)setError(recent.error.message);else{
          const rows=(recent.data??[]) as RecentDraw[];
          setRecentDraws(rows);
          const assets:Record<string,string>={};
          await Promise.all(rows.map(async x=>{
            if(x.rarity==="N"&&N_CARD_ARTS[x.prize_title])assets[x.prize_id]=N_CARD_ARTS[x.prize_title];
            else if(x.rarity==="R")assets[x.prize_id]=pickRCardArt();
            else if(x.rarity==="SR")assets[x.prize_id]=pickSrCardArt();
            else if(x.rarity==="SSR")assets[x.prize_id]=pickSSRCardArt();
            else if(x.rarity==="UR")assets[x.prize_id]=pickURCardArt();
            else if(x.card_image_path){
              const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(x.card_image_path,3600);
              if(s?.signedUrl)assets[x.prize_id]=s.signedUrl;
            }else if(x.card_image_url)assets[x.prize_id]=x.card_image_url;
          }));
          setRecentDrawAssets(assets);
        }
      });
      refreshGacha();
    }
    if(user&&supabase){
      supabase.rpc("shuri_get_my_titles").then(({data,error})=>{
        if(error)setError(error.message);
        else setMyTitles((data??[]) as MyTitle[]);
      });
    }
    if(user&&(view==="home"||view==="missions")&&supabase){
      supabase.rpc("shuri_get_my_missions").then(({data,error})=>{
        if(error)setError(error.message);
        else setMissions((data??[]) as MissionItem[]);
      });
    }
    if(user&&supabase){
      supabase.rpc("shuri_get_my_ur_alert_setting").then(({data,error})=>{
        if(error)setError(error.message);else setUrAlertEnabled(Boolean(data));
      });
    }
    if(user&&(view==="home"||view==="gacha"||view==="stats")&&supabase){
      Promise.all([
        supabase.rpc("shuri_get_recent_ur_alerts"),
        supabase.rpc("shuri_get_anonymous_gacha_stats")
      ]).then(([alerts,stats])=>{
        if(alerts.error)setError(alerts.error.message);else setUrAlerts((alerts.data??[]) as UrAlert[]);
        if(stats.error)setError(stats.error.message);else setGachaStats((stats.data??[]) as GachaStats[]);
      });
    }
  },[user,view]);

  useEffect(()=>{
    if(!supabase||!user||!urAlertEnabled||!(view==="home"||view==="gacha"||view==="stats"))return;
    const client=supabase;
    let active=true;
    async function checkUr(){
      const {data,error}=await client.rpc("shuri_get_recent_ur_alerts");
      if(error||!active)return;
      const rows=(data??[]) as UrAlert[];
      const newest=rows[0]??null;
      setUrAlerts(rows);
      if(!newest)return;
      if(urLastSeen.current===null){
        urLastSeen.current=newest.drawn_at;
        return;
      }
      if(newest.drawn_at!==urLastSeen.current){
        urLastSeen.current=newest.drawn_at;
        setUrToast(newest);
      }
    }
    checkUr();
    const timer=window.setInterval(checkUr,20000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[supabase,user,urAlertEnabled,view]);

  async function toggleUrAlerts(){
    if(!supabase||busy)return;
    const next=!urAlertEnabled;
    setBusy(true);setError("");
    const {data,error:e}=await supabase.rpc("shuri_set_my_ur_alert_setting",{new_enabled:next});
    if(e)setError(e.message);
    else{
      setUrAlertEnabled(Boolean(data));
      if(!data){setUrAlerts([]);setUrToast(null);}
      else{
        const res=await supabase.rpc("shuri_get_recent_ur_alerts");
        if(!res.error)setUrAlerts((res.data??[]) as UrAlert[]);
      }
    }
    setBusy(false);
  }

  async function signIn(){
    if(!supabase)return;
    setError("");
    const {error:e}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin}});
    if(e)setError(e.message);
  }

  async function getTitleSnapshot(){
    if(!supabase)return [] as MyTitle[];
    const {data,error}=await supabase.rpc("shuri_get_my_titles");
    if(error){setError(error.message);return [] as MyTitle[];}
    return (data??[]) as MyTitle[];
  }

  async function detectNewTitles(before:MyTitle[]){
    const after=await getTitleSnapshot();
    const beforeIds=new Set(before.map(t=>t.title_id));
    const unlocked=after.filter(t=>!beforeIds.has(t.title_id));
    setMyTitles(after);
    if(unlocked.length)setNewTitleQueue(q=>[...q,...unlocked]);
  }

  async function claimMission(m:MissionItem){
    if(!supabase||busy||!m.completed||m.claimed)return;
    const titlesBefore=await getTitleSnapshot();
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_claim_mission",{target_mission:m.mission_id});
    if(e)setError(e.message);
    else{
      const [missionRes]=await Promise.all([
        supabase.rpc("shuri_get_my_missions"),
        refreshCore()
      ]);
      if(missionRes.error)setError(missionRes.error.message);
      else setMissions((missionRes.data??[]) as MissionItem[]);
      await detectNewTitles(titlesBefore);
    }
    setBusy(false);
  }

  async function saveName(){
    if(!supabase||!name.trim())return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_save_reality_name",{new_name:name.trim()});
    if(e)setError(e.message); else await refreshCore();
    setBusy(false);
  }

  async function requestVerification(){
    if(!supabase)return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_request_reality_verification");
    if(e)setError(e.message); else await refreshCore();
    setBusy(false);
  }

  async function draw(count:1|10){
    if(!supabase)return;
    const titlesBefore=await getTitleSnapshot();
    setBusy(true);setError("");setResults([]);setPendingResults([]);setRevealIndex(0);setSkipTen(false);
    const key=crypto.randomUUID();
    const {data,error:e}=await supabase.rpc("shuri_draw_gacha",{pull_count:count,request_key:key});
    if(e){
      setError(e.message);
      setBusy(false);
      return;
    }

    const rows=(data??[]) as DrawResult[];
    if(rows.length){
      const {data:collectionData}=await supabase.rpc("shuri_get_collection_v3");
      const owned=((collectionData??[]) as CollectionItem[]);
      const assets:Record<string,string>={};
      await Promise.all(rows.map(async row=>{
        if(row.rarity==="N"&&N_CARD_ARTS[row.prize_title]){
          assets[drawAssetKey(row)]=N_CARD_ARTS[row.prize_title];
          return;
        }
        if(row.rarity==="R"){
          assets[drawAssetKey(row)]=pickRCardArt();
          return;
        }
        if(row.rarity==="SR"){
          assets[drawAssetKey(row)]=pickSrCardArt();
          return;
        }
        if(row.rarity==="SSR"){
          assets[drawAssetKey(row)]=pickSSRCardArt();
          return;
        }
        if(row.rarity==="UR"){
          assets[drawAssetKey(row)]=pickURCardArt();
          return;
        }
        const item=owned.find(x=>x.prize_id===row.prize_id);
        if(item?.card_image_path){
          const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(item.card_image_path,1800);
          if(s?.signedUrl)assets[drawAssetKey(row)]=s.signedUrl;
        }else if(item?.card_image_url){
          assets[drawAssetKey(row)]=item.card_image_url;
        }
      }));
      setDrawCardAssets(assets);
      setAnimationRarity(rows[0].rarity);
      setPendingResults(rows);
      setAnimating(true);
      setGachaStage("tap");
      setRevealIndex(0);
      setSkipTen(false);
      setTicketBalance(Number(rows[0].remaining_balance));
      const pityNow=await supabase.rpc("shuri_get_pity_status");
      if(!pityNow.error)setPityStatus((pityNow.data?.[0]??null) as PityStatus|null);
      await detectNewTitles(titlesBefore);
    }else{
      setBusy(false);
    }
  }

  function chargeMs(rarity:string){
    return rarity==="UR"?2600:rarity==="SSR"?1900:rarity==="SR"?1300:rarity==="R"?800:400;
  }

  function beginChargeFor(card:DrawResult){
    setAnimationRarity(card.rarity);
    setGachaStage("charging");
    window.setTimeout(()=>setGachaStage("reveal"),chargeMs(card.rarity));
  }

  function handleGachaTap(){
    if(gachaStage!=="tap")return;
    const first=pendingResults[0];
    if(first)beginChargeFor(first);
  }

  async function signOut(){
    if(!supabase)return;
    const {error:e}=await supabase.auth.signOut();
    if(e)setError(e.message);
  }

  async function equipTitle(titleId:string|null){
    if(!supabase||busy)return;
    setBusy(true);setError("");
    const {error:e}=await supabase.rpc("shuri_equip_title",{target_title:titleId});
    if(e)setError(e.message);
    else{
      const {data,error}=await supabase.rpc("shuri_get_my_titles");
      if(error)setError(error.message);
      else setMyTitles((data??[]) as MyTitle[]);
    }
    setBusy(false);
  }


  async function downloadShopReward(h:SpRedemption){
    if(!supabase||!h.reward_path)return;

    if(h.reward_path.startsWith("local:")){
      const {data:{session}}=await supabase.auth.getSession();
      const token=session?.access_token;
      if(!token){setError("ログイン情報を確認できませんでした");return;}

      const res=await fetch("/api/shop-reward/"+h.item_id,{
        headers:{Authorization:"Bearer "+token}
      });
      if(!res.ok){setError("限定素材を受け取れませんでした");return;}

      const blob=await res.blob();
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");
      a.href=url;
      a.download=h.item_title+".mp3";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return;
    }

    await downloadOwned(shopRewardUrls[h.redemption_id]||null,h.item_title);
  }

  async function redeemSpItem(item:SpShopItem){
    if(!supabase||busy)return;
    if(spBalance<item.cost){setError("SPが足りません");return;}
    if(!window.confirm(item.title+"を "+item.cost+" SPで交換しますか？"))return;
    const titlesBefore=await getTitleSnapshot();
    setBusy(true);setError("");
    const {data,error:e}=await supabase.rpc("shuri_redeem_sp_shop_item",{target_item:item.id});
    if(e)setError(e.message);
    else{
      const row=(data?.[0]??null) as {remaining_sp:number}|null;
      if(row)setSpBalance(Number(row.remaining_sp));
      const h=await supabase.rpc("shuri_get_my_sp_shop_redemptions");
      if(!h.error){
        const rows=(h.data??[]) as SpRedemption[];
        setShopHistory(rows);
        const entries=await Promise.all(rows.map(async x=>{
          if(!x.reward_path||x.reward_path.startsWith("local:"))return [x.redemption_id,""] as const;
          const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(x.reward_path,3600);
          return [x.redemption_id,s?.signedUrl??""] as const;
        }));
        setShopRewardUrls(Object.fromEntries(entries));
      }
      await detectNewTitles(titlesBefore);
    }
    setBusy(false);
  }

  async function downloadOwned(url:string|null,filename:string){
    if(!url)return;
    try{
      const res=await fetch(url);
      if(!res.ok)throw new Error("download failed");
      const blob=await res.blob();
      const objectUrl=URL.createObjectURL(blob);
      const a=document.createElement("a");
      a.href=objectUrl;
      a.download=filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    }catch{
      window.open(url,"_blank","noopener,noreferrer");
    }
  }

  async function downloadPrizeReward(prizeId:string,title:string){
    if(!supabase)return;
    const {data,error:e}=await supabase.rpc("shuri_get_collection_v3");
    if(e){setError(e.message);return;}
    const item=((data??[]) as CollectionItem[]).find(x=>x.prize_id===prizeId&&x.owned);
    if(!item){setError("この特典はまだ受け取れません");return;}
    const nWallpaper=item.rarity==="N"?N_WALLPAPERS[item.prize_title]:undefined;
    if(nWallpaper){await downloadOwned(nWallpaper,title+" 壁紙.jpg");return;}
    if(item.download_path){
      const {data:s,error:se}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(item.download_path,3600);
      if(se||!s?.signedUrl){setError("保存用データを開けませんでした");return;}
      await downloadOwned(s.signedUrl,title+" 壁紙.jpg");
      return;
    }
    if(item.download_url){
      await downloadOwned(item.download_url,title+" 壁紙.jpg");
      return;
    }
    setError("このカードの配布素材は準備中です");
  }

  function shareResultsToX(){
    if(results.length===0)return;
    const rank:Record<string,number>={N:1,R:2,SR:3,SSR:4,UR:5};
    const best=results.reduce((a,b)=>(rank[b.rarity]||0)>(rank[a.rarity]||0)?b:a,results[0]);
    const text=results.length===10
      ? "SHURI GACHA 10連結果🎰\n最高レア："+best.rarity+" "+best.prize_title+"\n#SHURIGACHA"
      : "SHURI GACHAで "+best.rarity+"「"+best.prize_title+"」をGET🎴\n#SHURIGACHA";
    const url=window.location.origin+"/?view=gacha";
    window.open("https://x.com/intent/tweet?text="+encodeURIComponent(text)+"&url="+encodeURIComponent(url),"_blank","noopener,noreferrer");
  }

  async function loadImage(src:string){
    return await new Promise<HTMLImageElement>((resolve,reject)=>{
      const img=new Image();
      img.crossOrigin="anonymous";
      img.onload=()=>resolve(img);
      img.onerror=reject;
      img.src=src;
    });
  }

  async function makeResultShareImage(cards:DrawResult[],format:"square"|"portrait"="portrait"){
    if(!supabase||cards.length===0)return null;
    const {data}=await supabase.rpc("shuri_get_collection_v3");
    const owned=((data??[]) as CollectionItem[]);
    const byPrize=Object.fromEntries(owned.map(x=>[x.prize_id,x]));
    const signed:Record<string,string>={};
    await Promise.all(cards.map(async card=>{
      if(card.rarity==="R"||card.rarity==="SR"||card.rarity==="SSR"||card.rarity==="UR")return;
      const item=byPrize[card.prize_id];
      if(item?.card_image_path){
        const {data:s}=await supabase.storage.from("shuri-gacha-assets").createSignedUrl(item.card_image_path,600);
        if(s?.signedUrl)signed[card.prize_id]=s.signedUrl;
      }else if(item?.card_image_url){
        signed[card.prize_id]=item.card_image_url;
      }
    }));

    const canvas=document.createElement("canvas");
    const canvasW=1080;
    const canvasH=format==="square"?1080:1350;
    canvas.width=canvasW;canvas.height=canvasH;
    const ctx=canvas.getContext("2d");
    if(!ctx)return null;

    const bg=ctx.createLinearGradient(0,0,canvasW,canvasH);
    bg.addColorStop(0,"#251432");bg.addColorStop(.5,"#130c1b");bg.addColorStop(1,"#09070d");
    ctx.fillStyle=bg;ctx.fillRect(0,0,canvasW,canvasH);

    ctx.fillStyle="#ffffff";
    ctx.font="900 54px system-ui,-apple-system,sans-serif";
    ctx.fillText("SHURI GACHA",64,86);
    ctx.font="800 30px system-ui,-apple-system,sans-serif";
    ctx.fillStyle="#d8c7e2";
    ctx.fillText(cards.length===10?"10 PULL RESULT":"GACHA RESULT",66,132);

    const isTen=cards.length===10;
    const cols=isTen?5:1;
    const gap=18;
    const margin=isTen?54:0;
    const cardW=isTen
      ?(canvasW-54*2-gap*4)/5
      :(format==="square"?560:640);
    const cardH=isTen
      ?(format==="square"?350:470)
      :(format==="square"?720:950);
    const startY=format==="square"?175:190;
    const rarityBorder:Record<string,string>={N:"#766b80",R:"#79a9d8",SR:"#a77be1",SSR:"#f0a0d5",UR:"#f6dd79"};

    for(let i=0;i<cards.length;i++){
      const card=cards[i];
      const col=i%cols,row=Math.floor(i/cols);
      const x=isTen?54+col*(cardW+gap):(canvasW-cardW)/2;
      const y=isTen?startY+row*(cardH+gap):startY;
      ctx.save();
      ctx.fillStyle="#1d1426";
      ctx.strokeStyle=rarityBorder[card.rarity]||"#766b80";
      ctx.lineWidth=6;
      ctx.beginPath();
      ctx.roundRect(x,y,cardW,cardH,18);
      ctx.fill();ctx.stroke();ctx.clip();

      const src=(card.rarity==="R"||card.rarity==="SR"||card.rarity==="SSR"||card.rarity==="UR")?(drawCardAssets[drawAssetKey(card)]||signed[card.prize_id]):signed[card.prize_id];
      if(src){
        try{
          const img=await loadImage(src);
          const scale=Math.max(cardW/img.width,(cardH-90)/img.height);
          const dw=img.width*scale,dh=img.height*scale;
          ctx.drawImage(img,x+(cardW-dw)/2,y+(cardH-90-dh)/2,dw,dh);
        }catch{}
      }else{
        const cg=ctx.createLinearGradient(x,y,x+cardW,y+cardH);
        cg.addColorStop(0,"#5e3b72");cg.addColorStop(1,"#23152d");
        ctx.fillStyle=cg;ctx.fillRect(x,y,cardW,cardH-90);
        ctx.font=(isTen?"700 68px system-ui":"700 150px system-ui");ctx.textAlign="center";ctx.fillStyle="#ffffffaa";
        ctx.fillText("🐰",x+cardW/2,y+(isTen?190:cardH*.48));
      }

      const shade=ctx.createLinearGradient(0,y+cardH-150,0,y+cardH);
      shade.addColorStop(0,"#09060d00");shade.addColorStop(1,"#09060df5");
      ctx.fillStyle=shade;ctx.fillRect(x,y+cardH-160,cardW,160);

      ctx.textAlign="left";
      ctx.font=isTen?"900 28px system-ui":"900 42px system-ui";
      ctx.fillStyle="#fff";
      ctx.fillText(card.rarity,x+14,y+cardH-48);
      ctx.font=isTen?"700 17px system-ui":"800 28px system-ui";
      const title=isTen&&card.prize_title.length>10?card.prize_title.slice(0,9)+"…":card.prize_title;
      ctx.fillText(title,x+14,y+cardH-20);
      if(!card.is_duplicate){
        ctx.fillStyle="#fff";
        ctx.font=isTen?"900 17px system-ui":"900 26px system-ui";
        ctx.textAlign="right";
        ctx.fillText("NEW",x+cardW-12,y+26);
      }
      ctx.restore();
    }

    ctx.textAlign="center";
    ctx.font="800 26px system-ui";
    ctx.fillStyle="#c9b7d3";
    ctx.fillText("#SHURIGACHA",canvasW/2,canvasH-55);
    return await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png",.96));
  }

  async function shareResultImage(cards:DrawResult[],format:"square"|"portrait"="portrait"){
    const blob=await makeResultShareImage(cards,format);
    if(!blob){setError("結果画像を作れませんでした");return;}
    const file=new File([blob],"shuri-gacha-result-"+format+".png",{type:"image/png"});
    const text=cards.length===10?"SHURI GACHA 10連結果🎰 #SHURIGACHA":"SHURI GACHA 結果🎴 #SHURIGACHA";
    const nav=navigator as Navigator & {canShare?:(data:ShareData)=>boolean};
    if(navigator.share&&(!nav.canShare||nav.canShare({files:[file]}))){
      try{await navigator.share({text,files:[file]});return;}catch(e){if((e as Error).name==="AbortError")return;}
    }
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download="shuri-gacha-result-"+format+".png";document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
  }

  const statusLabel=profile?.verification_status==="verified"?"✅ 確認済み":profile?.verification_status==="pending"?"⏳ 承認待ち":profile?.verification_status==="rejected"?"❌ 再確認が必要":"未確認";
  const rarityRank:Record<string,number>={N:1,R:2,SR:3,SSR:4,UR:5};
  const bestRevealCard=pendingResults.length?pendingResults.reduce((a,b)=>(rarityRank[b.rarity]||0)>(rarityRank[a.rarity]||0)?b:a,pendingResults[0]):null;
  const revealCard=pendingResults.length===10&&!skipTen?(pendingResults[revealIndex]??pendingResults[0]):bestRevealCard;

  function closeReveal(){
    if(pendingResults.length===1)setResults(pendingResults);
    setAnimating(false);
    setPendingResults([]);
    setGachaStage("idle");
    setBusy(false);
    setRevealIndex(0);
    setSkipTen(false);
  }

  function showTenSummary(){
    setResults(pendingResults);
    setGachaStage("summary");
  }

  function advanceReveal(e:React.MouseEvent){
    e.stopPropagation();
    if(pendingResults.length!==10){closeReveal();return;}
    if(skipTen){showTenSummary();return;}
    if(revealIndex<9){
      const nextIndex=revealIndex+1;
      setRevealIndex(nextIndex);
      beginChargeFor(pendingResults[nextIndex]);
      return;
    }
    showTenSummary();
  }

  function skipTenReveal(e:React.MouseEvent){
    e.stopPropagation();
    if(pendingResults.length!==10)return;
    const best=pendingResults.reduce((a,b)=>(rarityRank[b.rarity]||0)>(rarityRank[a.rarity]||0)?b:a,pendingResults[0]);
    setSkipTen(true);
    setAnimationRarity(best.rarity);
    setGachaStage("reveal");
  }

  function closeTenSummary(e:React.MouseEvent){
    e.stopPropagation();
    setAnimating(false);
    setPendingResults([]);
    setGachaStage("idle");
    setBusy(false);
    setRevealIndex(0);
    setSkipTen(false);
  }

  const newTitle=newTitleQueue[0]??null;
  function closeNewTitle(){
    setNewTitleQueue(q=>q.slice(1));
  }

  return <AppShell>
    {!supabase?<div className="notice">🔧 Supabase接続設定が未完了です。</div>:null}
    {error?<p className="notice danger" role="alert">{error}</p>:null}
    {!ready?<p className="spinner">読み込み中...</p>:!user?<>
      <div className="hero"><div className="eyebrow">WELCOME TO THE WORLD OF</div><h1>SHURI<br/>GACHA 🎰</h1><p>しゅりなーだけの、わくわくコレクション。</p><span className="tag">💪🏻🐰 Papparapappappa</span></div>
      <div className="card stack"><h2>まずはログイン！</h2><p className="muted">Googleでログイン後、REALITY名を登録して本人確認へ進もう。</p><button className="btn block" onClick={signIn} disabled={!supabase}>Googleでログイン</button></div>
    </>:<>
      {view==="home"?<>
        <div className="eyebrow">WELCOME BACK</div>{myTitles.find(t=>t.equipped)?<div className="equipped-title-badge">{myTitles.find(t=>t.equipped)?.icon||"🏅"} {myTitles.find(t=>t.equipped)?.title_name}</div>:null}<h2>{profile?.reality_name||"しゅりなー"} さん 🐰</h2>
        <div className="hero home-feature-hero"><div className="eyebrow">SHURI GACHA</div><h1>LET'S<br/>DRAW!</h1><p>開催中のイベントはガチャページから。</p><Link className="btn secondary" href="/?view=gacha">ガチャへ →</Link></div>
        <div className="grid"><div className="stat"><div className="muted">🎟 SHURI TICKET</div><strong>{ticketBalance}</strong><span className="small"> 枚</span></div><div className="stat"><div className="muted">✨ SHURI POINT</div><strong>{spBalance}</strong><span className="small"> SP</span></div></div>
        <div className="card stack"><strong>✅ Googleログイン済み</strong><p className="muted">本人確認：{statusLabel}</p><Link className="btn" href="/?view=profile">REALITY名・本人確認へ</Link></div>
        <div className="card mission-home-card">
          <div><div className="eyebrow">MISSIONS</div><h3>⭐ ミッション</h3><p className="muted">進捗をためて、チケット・SP・称号をGET。</p></div>
          <div className="mission-home-status"><strong>{missions.filter(m=>m.completed&&!m.claimed).length}</strong><span>受取可能</span></div>
          <Link className="btn block" href="/?view=missions">ミッションを見る</Link>
        </div>
        {urAlertEnabled&&urAlerts[0]?<div className="card ur-home-card"><div><div className="eyebrow">UR速報</div><strong>🔔 {urAlerts[0].prize_title}</strong><p className="muted">{urAlerts[0].event_title} · {new Date(urAlerts[0].drawn_at).toLocaleString("ja-JP")}</p></div><Link href="/?view=stats" className="btn secondary">見る</Link></div>:null}
        
      </>:view==="missions"?<>
        <div className="row"><div><div className="eyebrow">MISSIONS</div><h2>⭐ ミッション</h2></div><span className="tag">{missions.filter(m=>m.completed&&!m.claimed).length} 受取可能</span></div>
        {missions.length===0?<div className="card"><p className="muted">現在公開中のミッションはありません。</p></div>:<div className="mission-list">
          {missions.map(m=>{
            const pct=Math.min(100,Math.round((Number(m.progress)/Math.max(1,Number(m.target_count)))*100));
            return <div className={m.claimed?"mission-card claimed":m.completed?"mission-card completed":"mission-card"} key={m.mission_id}>
              <div className="mission-card-head"><div><strong>{m.title}</strong>{m.description?<p className="muted">{m.description}</p>:null}</div><span className="mission-state">{m.claimed?"受取済み":m.completed?"達成！":m.progress+" / "+m.target_count}</span></div>
              <div className="mission-progress"><span style={{width:pct+"%"}}/></div>
              <div className="mission-card-bottom">
                <div className="mission-reward-chips">
                  {m.reward_ticket>0?<span>🎟 {m.reward_ticket}</span>:null}
                  {m.reward_sp>0?<span>✨ {m.reward_sp} SP</span>:null}
                  {m.reward_title_name?<span>{m.reward_title_icon||"🏅"} {m.reward_title_name}</span>:null}
                  {m.reward_ticket===0&&m.reward_sp===0&&!m.reward_title_name?<span>⭐ 達成記録</span>:null}
                </div>
                <button className="btn" disabled={busy||!m.completed||m.claimed} onClick={()=>claimMission(m)}>{m.claimed?"受取済み":m.completed?"受け取る":"進行中"}</button>
              </div>
            </div>
          })}
        </div>}
      </>:view==="stats"?<>
        <div className="row"><div><div className="eyebrow">ANONYMOUS DATA</div><h2>📊 UR速報・統計</h2></div><span className="tag">{urAlertEnabled?"🔔 ON":"🔕 OFF"}</span></div>
        <div className="card stack">
          <div className="row"><strong>UR速報</strong><button className={urAlertEnabled?"ur-toggle active":"ur-toggle"} onClick={toggleUrAlerts} disabled={busy}>{urAlertEnabled?"ON":"OFF"}</button></div>
          <p className="muted">誰が引いたかは表示しません。シークレットURは名前も伏せます。</p>
          {urAlertEnabled?(urAlerts.length?<div className="ur-alert-list">{urAlerts.map((a,i)=><div className="ur-alert-row" key={a.drawn_at+"-"+i}><span className="ur-alert-icon">UR</span><div><strong>{a.prize_title}</strong><small>{a.event_title} · {new Date(a.drawn_at).toLocaleString("ja-JP")}</small></div></div>)}</div>:<p className="muted">まだUR速報はありません。</p>):<p className="muted">UR速報はOFFです。</p>}
        </div>
        <div className="stats-list">
          {gachaStats.length===0?<div className="card"><p className="muted">まだ集計できるガチャデータがありません。</p></div>:gachaStats.map(s=><div className="card stats-card" key={s.event_id}>
            <div className="row"><div><div className="eyebrow">EVENT STATS</div><h3>{s.event_title}</h3></div><strong>{s.total_pulls}回</strong></div>
            <div className="stats-summary"><div><span>総抽選</span><strong>{s.total_pulls}</strong></div><div><span>参加人数</span><strong>{s.unique_players}</strong></div><div><span>重複</span><strong>{s.duplicate_count}</strong></div><div><span>配布SP</span><strong>{s.total_sp_awarded}</strong></div></div>
            <div className="rarity-stats">
              {[["N",s.n_count],["R",s.r_count],["SR",s.sr_count],["SSR",s.ssr_count],["UR",s.ur_count]].map(([r,n])=><div key={String(r)}><span className={"rarity-pill rarity-"+String(r).toLowerCase()}>{r}</span><strong>{n}</strong><small>{s.total_pulls?((Number(n)/s.total_pulls)*100).toFixed(1):"0.0"}%</small></div>)}
            </div>
          </div>)}
        </div>
      </>:view==="profile"?<>
        {(()=>{
          const equipped=myTitles.find(t=>t.equipped)??null;
          const ownedCards=collection.filter(x=>x.owned).length;
          const totalCards=collection.length;
          const collectionPct=totalCards?Math.round((ownedCards/totalCards)*100):0;
          const claimable=missions.filter(m=>m.completed&&!m.claimed).length;
          const downloadable=collection.filter(x=>x.owned&&(x.download_path||x.download_url));
          return <>
            <div className="mypage-hero">
              <div className="mypage-avatar">🐰</div>
              <div className="mypage-hero-copy">
                <div className="eyebrow">MY PAGE</div>
                {equipped?<div className="equipped-title-badge">{equipped.icon||"🏅"} {equipped.title_name}</div>:null}
                <h2>{profile?.reality_name||"しゅりなー"}</h2>
                <span className={profile?.verification_status==="verified"?"mypage-verified":"mypage-unverified"}>{statusLabel}</span>
              </div>
            </div>

            <div className="mypage-balance-grid">
              <Link href="/?view=gacha" className="mypage-stat-card"><span>🎟</span><div><small>SHURI TICKET</small><strong>{ticketBalance}</strong></div></Link>
              <Link href="/?view=shop" className="mypage-stat-card"><span>✨</span><div><small>SHURI POINT</small><strong>{spBalance} SP</strong></div></Link>
              <Link href="/?view=collection" className="mypage-stat-card"><span>📚</span><div><small>図鑑完成度</small><strong>{collectionPct}%</strong><em>{ownedCards}/{totalCards}</em></div></Link>
              <Link href="/?view=missions" className="mypage-stat-card"><span>⭐</span><div><small>ミッション</small><strong>{claimable}</strong><em>受取可能</em></div></Link>
            </div>

            {pityStatus?.enabled&&pityStatus.threshold?<Link href="/?view=gacha" className="mypage-pity-card">
              <div><div className="eyebrow">PITY</div><strong>🎯 天井まであと {pityStatus.remaining}回</strong></div>
              <span>{pityStatus.pulls_since_reset} / {pityStatus.threshold}</span>
            </Link>:null}

            <div className="card mypage-section">
              <div className="row"><div><div className="eyebrow">RECENT</div><h3>最近引いたカード 🎴</h3></div><Link href="/?view=collection" className="muted">図鑑へ →</Link></div>
              {recentDraws.length===0?<p className="muted">まだガチャ履歴がありません。</p>:<div className="mypage-recent-strip">
                {recentDraws.map((r,i)=><div className={"mypage-recent-card rarity-"+r.rarity.toLowerCase()} key={r.drawn_at+"-"+i}>
                  <div className="mypage-recent-art">{recentDrawAssets[r.prize_id]?<img src={recentDrawAssets[r.prize_id]} alt={r.prize_title}/>:<span>🐰</span>}</div>
                  <div className="mypage-recent-meta"><span>{r.rarity}</span><strong>{r.prize_title}</strong>{r.is_duplicate?<small>+{r.sp_awarded}SP</small>:<small>NEW</small>}</div>
                </div>)}
              </div>}
            </div>

            <div className="card mypage-section">
              <div className="row"><div><div className="eyebrow">DOWNLOADS</div><h3>保存できる素材 🎧</h3></div><span className="muted">{downloadable.length}件</span></div>
              {downloadable.length===0&&shopHistory.length===0?<p className="muted">まだ保存できる素材はありません。</p>:<div className="mypage-download-list">
                {downloadable.slice(0,4).map(x=><div className="mypage-download-row" key={x.prize_id}><div><strong>{x.prize_title}</strong><small>{x.download_kind==="audio"?"音源 / ボイス":x.download_kind==="image"?"画像":x.download_kind==="video"?"動画":"ファイル"}</small></div><button className="btn secondary" disabled={!(signedAssets[x.prize_id]?.download||x.download_url)} onClick={()=>downloadOwned(signedAssets[x.prize_id]?.download||x.download_url,x.prize_title)}>保存</button></div>)}
                {shopHistory.slice(0,3).map(h=><div className="mypage-download-row" key={h.redemption_id}><div><strong>{h.item_title}</strong><small>SP SHOP交換済み</small></div><button className="btn secondary" disabled={!h.reward_path||(!h.reward_path.startsWith("local:")&&!shopRewardUrls[h.redemption_id])} onClick={()=>downloadShopReward(h)}>受け取る</button></div>)}
              </div>}
            </div>

            <div className="card stack title-card"><div className="row"><div><div className="eyebrow">TITLES</div><h3>MY TITLES 🏅</h3></div><span className="muted">{myTitles.length}個</span></div>{myTitles.length===0?<p className="muted">まだ称号を持っていません。</p>:<div className="my-title-list">{myTitles.map(t=><button key={t.title_id} className={t.equipped?"my-title-row equipped":"my-title-row"} disabled={busy} onClick={()=>equipTitle(t.equipped?null:t.title_id)}><span className="my-title-icon">{t.icon||"🏅"}</span><span className="my-title-copy"><strong>{t.title_name}</strong>{t.description?<small>{t.description}</small>:null}</span><span className="my-title-action">{t.equipped?"装備中":"装備する"}</span></button>)}</div>}</div>

            <details className="card mypage-settings">
              <summary>⚙️ プロフィール・設定</summary>
              <div className="stack mypage-settings-body">
                <label htmlFor="reality">REALITY表示名</label>
                <input id="reality" className="field" value={name} maxLength={40} onChange={e=>setName(e.target.value)} placeholder="REALITYでの名前"/>
                <button className="btn" disabled={busy||!name.trim()} onClick={saveName}>表示名を保存</button>
                <div className="mypage-setting-line"><div><strong>REALITY本人確認</strong><p className="muted">状態：{statusLabel}</p></div>{profile?.verification_status!=="verified"?<button className="btn secondary" disabled={busy||!profile?.reality_name||profile?.verification_status==="pending"} onClick={requestVerification}>{profile?.verification_status==="pending"?"申請済み":"本人確認を申請"}</button>:<span className="success">確認済み</span>}</div>
                <div className="mypage-setting-line"><div><strong>🔔 UR速報</strong><p className="muted">匿名のUR速報を受け取ります。</p></div><button className={urAlertEnabled?"ur-toggle active":"ur-toggle"} onClick={toggleUrAlerts} disabled={busy}>{urAlertEnabled?"ON":"OFF"}</button></div>
                <button className="btn secondary" onClick={signOut}>ログアウト</button>
                <p className="muted">Googleメールアドレスは他のユーザーには公開されません。</p>
              </div>
            </details>
          </>;
        })()}
      </>:view==="gacha"?<>
        <div className="gacha-header">
          <h2>GACHA 🎰</h2>
          <div className="gacha-balances">
            <span>🎟 {ticketBalance}</span>
            <span>✨ {spBalance} SP</span>
          </div>
        </div>
        {profile?.verification_status!=="verified"?<div className="card stack"><h3>本人確認が必要です</h3><p className="muted">ガチャを引く前にREALITY本人確認を完了してね。</p><Link className="btn" href="/?view=profile">本人確認へ</Link></div>:!event?<div className="card stack"><h3>現在開催中のガチャはありません</h3><p className="muted">次のイベントをお楽しみに！</p></div>:<>
          <div className="gacha-event-card">
            <div>
              <div className="eyebrow">NOW OPEN</div>
              <h1>{event.title}</h1>
            </div>
            <span className="tag">1回 = 1枚</span>
          </div>
          {pityStatus?.enabled&&pityStatus.threshold?<div className="pity-card">
            <div className="pity-head"><div><div className="eyebrow">PITY</div><strong>🎯 天井まであと {pityStatus.remaining}回</strong></div><span>{pityStatus.pulls_since_reset} / {pityStatus.threshold}</span></div>
            <div className="pity-progress"><span style={{width:Math.min(100,(pityStatus.pulls_since_reset/pityStatus.threshold)*100)+"%"}}/></div>
            <div className="muted">天井到達時は対象景品が1つ確定します。</div>
          </div>:null}

          <div className="card gacha-draw-card">
            <div className="gacha-draw-head">
              <div>
                <strong>ガチャを引く</strong>
                <div className="muted">結果は演出のあとに表示されます</div>
              </div>
            </div>
            <div className="gacha-actions">
              <button className="btn" disabled={busy||ticketBalance<1} onClick={()=>draw(1)}>
                <span className="draw-count">1回</span>
                <span className="draw-cost">🎟 1枚</span>
              </button>
              <button className="btn secondary" disabled={busy||ticketBalance<10} onClick={()=>draw(10)}>
                <span className="draw-count">10回</span>
                <span className="draw-cost">🎟 10枚</span>
              </button>
            </div>
          </div>
          {animating?<div className={"gacha-overlay stage-"+gachaStage+((gachaStage==="reveal"||gachaStage==="summary")?" rarity-"+animationRarity.toLowerCase():"")} onClick={handleGachaTap}>
            <div className="gacha-backdrop"/>
            <div className="gacha-rays"/>
            <div className="gacha-stage">
              {(gachaStage==="tap"||gachaStage==="charging")?<>
                <img className="gacha-machine-art" src="/assets/shuri-gacha-machine-premium.webp" alt="SHURI GACHA machine"/>
                <img className="gacha-capsule-art" src="/assets/shuri-capsule-premium.webp" alt="gacha capsule"/>
                {gachaStage==="tap"?<div className="gacha-copy">
                  <div className="gacha-message">TAP!</div>
                  <div className="gacha-tap">画面をタップ</div>
                </div>:<div className="gacha-copy gacha-copy-empty" aria-hidden="true"/>}
                {pendingResults.length===10?<button className="gacha-skip-btn" onClick={skipTenReveal}>SKIP</button>:null}
              </>:gachaStage==="summary"?<div className="ten-result-sheet ten-strip-sheet" onClick={closeTenSummary}>
                <div className="ten-result-head">
                  <div>
                    <div className="eyebrow">10 PULL RESULT</div>
                    <h3>10連結果 🎴</h3>
                    <div className="ten-result-stats">
                      <span>NEW {pendingResults.filter(r=>!r.is_duplicate).length}</span>
                      <span>SR以上 {pendingResults.filter(r=>(rarityRank[r.rarity]||0)>=3).length}</span>
                    </div>
                  </div>
                  <span className="gacha-close-hint">タップで閉じる</span>
                </div>
                <div className="ten-card-grid ten-strip-grid">
                  {pendingResults.map((r,i)=><div className={"ten-result-card ten-strip-card rarity-"+r.rarity.toLowerCase()} key={r.result_position}>
                    {!r.is_duplicate?<span className="ten-new-label">NEW</span>:null}
                    <span className="ten-card-number">{i+1}</span>
                    <div className="ten-card-art ten-strip-art">{(drawCardAssets[drawAssetKey(r)]||(r.rarity==="N"?N_CARD_ARTS[r.prize_title]:undefined))?<img src={drawCardAssets[drawAssetKey(r)]||(r.rarity==="N"?N_CARD_ARTS[r.prize_title]:undefined)} alt={r.prize_title}/>:<span>🐰</span>}</div>
                    <div className="ten-strip-gradient"/>
                    <div className="ten-strip-info">
                      <strong>{r.prize_title}</strong>
                      <div className="ten-strip-bottom">
                        <span className="ten-card-rarity">{r.rarity}</span>
                        {r.is_duplicate?<span className="ten-sp-small">+{r.sp_awarded}SP</span>:null}
                      </div>
                    </div>
                  </div>)}
                </div>
                <div className="ten-share-actions">
                  <button className="btn ten-share-btn" onClick={(e)=>{e.stopPropagation();shareResultImage(pendingResults,"square");}}>⬜ 正方形</button>
                  <button className="btn ten-share-btn" onClick={(e)=>{e.stopPropagation();shareResultImage(pendingResults,"portrait");}}>▯ 縦長</button>
                  <button className="btn secondary ten-share-btn" onClick={(e)=>{e.stopPropagation();shareResultsToX();}}>𝕏 文章</button>
                </div>
              </div>:revealCard?<div className="gacha-reveal-wrap" onClick={advanceReveal}>
                <div className="gacha-burst">✦ ✧ ✦</div>
                <div className={"gacha-prize-card rarity-"+revealCard.rarity.toLowerCase()}>
                  <div className="gacha-card-shine"/>
                  <div className="gacha-card-rarity">{revealCard.rarity}</div>
                  <div className="gacha-card-art">{(drawCardAssets[drawAssetKey(revealCard)]||(revealCard.rarity==="N"?N_CARD_ARTS[revealCard.prize_title]:undefined))?<img src={drawCardAssets[drawAssetKey(revealCard)]||(revealCard.rarity==="N"?N_CARD_ARTS[revealCard.prize_title]:undefined)} alt={revealCard.prize_title}/>:<span>🐰</span>}</div>
                  <div className="gacha-card-title">{revealCard.prize_title}</div>
                  <div className={revealCard.is_duplicate?"dupe-badge":"new-badge"}>
                    {revealCard.is_duplicate?"重複 +"+revealCard.sp_awarded+" SP":"NEW!"}
                  </div>
                </div>
                <div className="gacha-reveal-caption">{pendingResults.length===10&&!skipTen?((revealIndex+1)+" / 10"):pendingResults.length>1?"BEST CARD":"GET!"}</div>
                {pendingResults.length===10&&!skipTen?<button className="gacha-skip-btn" onClick={skipTenReveal}>SKIP</button>:null}
                {revealCard.rarity==="N"?<button className="btn gacha-reward-save" onClick={(e)=>{e.stopPropagation();downloadPrizeReward(revealCard.prize_id,revealCard.prize_title);}}>📱 壁紙を保存</button>:null}
                <div className="gacha-close-hint">{pendingResults.length===10?(!skipTen?(revealIndex<9?"タップで次のガチャ":"タップで10枚結果へ"):"タップで10枚結果へ"):"タップで閉じる"}</div>
              </div>:null}
            </div>
          </div>:null}
          {results.length>0?<div className={"card stack result-panel rarity-"+animationRarity.toLowerCase()}><div className="row"><h3>✨ RESULT</h3><div className="result-share-actions"><button className="btn secondary share-x-btn" onClick={()=>shareResultImage(results,"square")}>⬜</button><button className="btn secondary share-x-btn" onClick={()=>shareResultImage(results,"portrait")}>▯</button><button className="btn secondary share-x-btn" onClick={shareResultsToX}>𝕏</button></div></div><div className="result-grid">{results.map((r,i)=><div className={"result-card reveal rarity-"+r.rarity.toLowerCase()} style={{animationDelay:(i*90)+"ms"}} key={r.result_position}>{drawCardAssets[drawAssetKey(r)]?<img className="result-card-image" src={drawCardAssets[drawAssetKey(r)]} alt={r.prize_title}/>:null}<span className="rarity">{r.rarity}</span><strong>{r.prize_title}</strong><span className={r.is_duplicate?"dupe-badge":"new-badge"}>{r.is_duplicate?"重複 +"+r.sp_awarded+" SP":"NEW!"}</span></div>)}</div><p className="muted">残り 🎟 {ticketBalance}枚</p></div>:null}
          <details className="card odds-card">
            <summary>提供割合を見る</summary>
            <div className="odds-list">
              {prizes.map(p=><div className="prob-row" key={p.id}><span><b>{p.rarity}</b> {p.display_title}</span><span>{Number(p.probability).toFixed(2)}%</span></div>)}
            </div>
          </details>
        </>}
      </>:view==="collection"?<>
        {(()=>{
          const events=[...new Map(collection.map(x=>[x.event_id,x.event_title])).entries()];
          const visibleRaw=collectionEvent==="all"?collection:collection.filter(x=>x.event_id===collectionEvent);
          const visible=collectionEvent==="all"?visibleRaw.filter(x=>x.rarity!=="N"||/^N CARD 0[1-7]$/.test(x.prize_title)):visibleRaw;
          const expectedByRarity:Record<string,number>={N:7,R:4,SR:5,SSR:5,UR:2};
          const missingByRarity=collectionEvent==="all"&&collection.length>0?Object.fromEntries(
            Object.entries(expectedByRarity).map(([rarity,count])=>[rarity,Math.max(0,count-visible.filter(x=>x.rarity===rarity).length)])
          ):{} as Record<string,number>;
          const missingTotal=Object.values(missingByRarity).reduce((sum,count)=>sum+count,0);
          const ownedCount=visible.filter(x=>x.owned).length;
          const totalCount=visible.length+missingTotal;
          const pct=totalCount?Math.round((ownedCount/totalCount)*100):0;
          return <>
            <div className="row"><div><div className="eyebrow">COLLECTION BOOK</div><h2>COLLECTION 🎴</h2></div><strong>{ownedCount} / {totalCount}</strong></div>
            <div className="collection-progress-card">
              <div className="collection-progress-head"><span>図鑑完成度</span><strong>{pct}%</strong></div>
              <div className="collection-progress"><span style={{width:pct+"%"}}/></div>
            </div>
            <div className="collection-event-tabs">
              <button className={collectionEvent==="all"?"collection-event-tab active":"collection-event-tab"} onClick={()=>setCollectionEvent("all")}>全体</button>
              {events.map(([id,title])=><button key={id} className={collectionEvent===id?"collection-event-tab active":"collection-event-tab"} onClick={()=>setCollectionEvent(id)}>{title}</button>)}
            </div>

            {collection.length===0?<div className="card"><p className="muted">まだ図鑑データがありません。</p></div>:["N","R","SR","SSR","UR"].map(rarityName=>{
              const items=visible.filter(x=>x.rarity===rarityName);
              const missingCount=missingByRarity[rarityName]||0;
              if(items.length===0&&missingCount===0)return null;
              const rarityCopies=items.reduce((sum,x)=>sum+(x.owned?Number(x.obtained_count)||0:0),0);
              return <div className="collection-rarity-section" key={rarityName}>
                <div className="collection-rarity-head">
                  <span className={"rarity-pill rarity-"+rarityName.toLowerCase()}>{rarityName}</span>
                  <span className="muted">所持 {rarityCopies}枚</span>
                </div>
                <div className="collection-grid">
                  {items.map(x=>x.owned?
                    <button type="button" className={"collection-card collection-thumb rarity-"+x.rarity.toLowerCase()} key={x.prize_id} onClick={()=>setSelectedCollection(x)}>
                      <span className="rarity">{x.rarity}</span>
                      <div className="collection-card-art">{(signedAssets[x.prize_id]?.card||x.card_image_url)?<img src={signedAssets[x.prize_id]?.card||x.card_image_url||""} alt={x.prize_title}/>:<span>🐰</span>}</div>
                      <strong>{x.prize_title}</strong>
                      <span className="muted">獲得 {x.obtained_count}回</span>
                    </button>
                  :
                    <div className={"collection-card collection-thumb locked rarity-"+x.rarity.toLowerCase()} key={x.prize_id}>
                      <span className="rarity">{x.rarity}</span>
                      <div className="collection-card-art collection-lock-art"><span>🔒</span></div>
                      <strong>{x.prize_title}</strong>
                      <span className="muted">未所持</span>
                    </div>
                  )}
                  {Array.from({length:missingCount},(_,index)=><div className={"collection-card collection-thumb locked rarity-"+rarityName.toLowerCase()} key={"locked-"+rarityName+"-"+index}>
                    <span className="rarity">{rarityName}</span>
                    <div className="collection-card-art collection-lock-art"><span>🔒</span></div>
                    <strong>？？？</strong>
                    <span className="muted">未所持</span>
                  </div>)}
                </div>
              </div>
            })}

            {visible.some(x=>x.owned&&(x.download_url||x.download_path))?<div className="collection-downloads">
              <div className="row"><h3>DOWNLOADS 🎧</h3><span className="muted">獲得済み</span></div>
              <div className="collection-download-list">
                {visible.filter(x=>x.owned&&(x.download_url||x.download_path)).map(x=><div className="collection-download-row" key={x.prize_id}>
                  <div><strong>{x.prize_title}</strong><div className="muted">{x.download_kind==="audio"?"音源 / ボイス":x.download_kind==="image"?"画像":x.download_kind==="video"?"動画":"ファイル"}</div></div>
                  <button className="btn secondary" disabled={!(signedAssets[x.prize_id]?.download||x.download_url)} onClick={()=>downloadOwned(signedAssets[x.prize_id]?.download||x.download_url,x.prize_title)}>保存</button>
                </div>)}
              </div>
            </div>:null}
          </>;
        })()}
        {selectedCollection?<div className="collection-modal" onClick={()=>setSelectedCollection(null)}>
          <div className="collection-modal-backdrop"/>
          <div className="collection-modal-card" onClick={e=>e.stopPropagation()}>
            <button type="button" className="collection-modal-close" onClick={()=>setSelectedCollection(null)}>×</button>
            <div className={"collection-large-card rarity-"+selectedCollection.rarity.toLowerCase()}>
              <div className="collection-large-art">{(signedAssets[selectedCollection.prize_id]?.card||selectedCollection.card_image_url)?<img src={signedAssets[selectedCollection.prize_id]?.card||selectedCollection.card_image_url||""} alt={selectedCollection.prize_title}/>:<span>🐰</span>}</div>
              <div className="collection-large-info">
                <span className={"rarity-pill rarity-"+selectedCollection.rarity.toLowerCase()}>{selectedCollection.rarity}</span>
                <h3>{selectedCollection.prize_title}</h3>
                <span className="muted">獲得 {selectedCollection.obtained_count}回</span>
              </div>
            </div>
            <div className="collection-modal-actions">
              <button className="btn" disabled={!(signedAssets[selectedCollection.prize_id]?.card||selectedCollection.card_image_url)} onClick={()=>downloadOwned(signedAssets[selectedCollection.prize_id]?.card||selectedCollection.card_image_url,selectedCollection.prize_title+((selectedCollection.rarity==="R"||selectedCollection.rarity==="SR"||selectedCollection.rarity==="SSR"||selectedCollection.rarity==="UR")?".jpg":".png"))}>🖼 カードを保存</button>
              {(signedAssets[selectedCollection.prize_id]?.download||selectedCollection.download_url)?<button className="btn secondary" onClick={()=>downloadOwned(signedAssets[selectedCollection.prize_id]?.download||selectedCollection.download_url,selectedCollection.prize_title+(selectedCollection.rarity==="N"?" 壁紙.jpg":""))}>{selectedCollection.rarity==="N"?"📱 壁紙を保存":"⬇ 素材を保存"}</button>:null}
            </div>
            <div className="gacha-close-hint">外側をタップして閉じる</div>
          </div>
        </div>:null}
      </>:view==="shop"?<>
        <div className="row"><div><div className="eyebrow">SHURI POINT EXCHANGE</div><h2>SP SHOP 🛍️</h2></div><strong className="shop-balance">✨ {spBalance} SP</strong></div>
        {shopItems.length===0?<div className="card stack"><h3>交換商品は準備中</h3><p className="muted">開催中イベントのSP交換商品がここに並ぶよ。</p></div>:<div className="sp-shop-grid">
          {shopItems.map(item=><div className="sp-shop-card" key={item.id}>
            <div className="sp-shop-icon">🎁</div>
            <div className="sp-shop-copy"><strong>{item.title}</strong><span className="muted">{item.event_title}</span>{item.description?<p>{item.description}</p>:null}</div>
            <div className="sp-shop-footer"><strong>✨ {item.cost} SP</strong><button className="btn" disabled={busy||spBalance<item.cost} onClick={()=>redeemSpItem(item)}>{spBalance<item.cost?"SP不足":"交換する"}</button></div>
          </div>)}
        </div>}
        {shopHistory.length?<div className="card stack sp-history"><div className="row"><h3>交換履歴</h3><span className="muted">{shopHistory.length}件</span></div>{shopHistory.map(h=><div className="sp-history-row" key={h.redemption_id}>
            <div><strong>{h.item_title}</strong><div className="muted">{new Date(h.created_at).toLocaleString("ja-JP")}</div>{h.reward_kind?<div className="muted">🎁 {h.reward_kind==="audio"?"音源 / ボイス":h.reward_kind==="image"?"画像":h.reward_kind==="video"?"動画":"ファイル"}</div>:null}</div>
            <div className="sp-history-actions"><span>-{h.cost} SP</span>{h.reward_path?<button className="btn secondary" disabled={!h.reward_path||(!h.reward_path.startsWith("local:")&&!shopRewardUrls[h.redemption_id])} onClick={()=>downloadShopReward(h)}>受け取る</button>:null}</div>
          </div>)}</div>:null}
      </>:<div className="card"><p className="muted">ページが見つかりません。</p></div>}
    </>}
    {urToast&&!animating?<button className="ur-toast" onClick={()=>{setUrToast(null);window.location.href="/?view=stats"}}><span>🔔 UR速報</span><strong>{urToast.prize_title}</strong></button>:null}
    {newTitle&&!animating?<div className="title-unlock-overlay" onClick={closeNewTitle}>
      <div className="title-unlock-backdrop"/>
      <div className="title-unlock-card" onClick={e=>e.stopPropagation()}>
        <div className="title-unlock-sparkles">✦ ✧ ✦</div>
        <div className="eyebrow">NEW TITLE GET!</div>
        <div className="title-unlock-icon">{newTitle.icon||"🏅"}</div>
        <h2>{newTitle.title_name}</h2>
        {newTitle.description?<p>{newTitle.description}</p>:null}
        <button className="btn block" onClick={closeNewTitle}>{newTitleQueue.length>1?"次の称号を見る":"受け取る"}</button>
      </div>
    </div>:null}
  </AppShell>;
}
export default function Page(){return <Suspense fallback={<div className="app">読み込み中...</div>}><Main/></Suspense>}
