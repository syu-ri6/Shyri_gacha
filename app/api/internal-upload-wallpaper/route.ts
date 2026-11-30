import {NextRequest,NextResponse} from "next/server";
import {put} from "@vercel/blob";

const TOKEN="shuri-bootstrap-7wallpapers-20261130-x9P4k2Q7";

export async function POST(req:NextRequest){
  if(req.headers.get("x-shuri-upload-token")!==TOKEN){
    return NextResponse.json({error:"forbidden"},{status:403});
  }
  const fileName=req.headers.get("x-file-name")||"wallpaper.jpg";
  const safe=fileName.replace(/[^a-zA-Z0-9._-]/g,"_");
  const body=await req.arrayBuffer();
  if(!body.byteLength)return NextResponse.json({error:"empty"},{status:400});
  const blob=await put("rewards/wallpapers/"+safe,body,{
    access:"public",
    addRandomSuffix:false,
    contentType:"image/jpeg",
  });
  return NextResponse.json({url:blob.url,pathname:blob.pathname});
}
