import {NextRequest,NextResponse} from "next/server";
import {put} from "@vercel/blob";

const TOKEN="shuri-bootstrap-7wallpapers-20261130-x9P4k2Q7";
const ALLOWED_CONTENT_TYPES=new Set(["image/jpeg","image/png","image/webp","audio/mp4","audio/x-m4a","audio/m4a","audio/aac","audio/mpeg"]);

export async function POST(req:NextRequest){
  if(req.headers.get("x-shuri-upload-token")!==TOKEN){
    return NextResponse.json({error:"forbidden"},{status:403});
  }
  const fileName=req.headers.get("x-file-name")||"reward.bin";
  const safe=fileName.replace(/[^a-zA-Z0-9._-]/g,"_");
  const contentType=req.headers.get("x-content-type")||"application/octet-stream";
  if(!ALLOWED_CONTENT_TYPES.has(contentType)){
    return NextResponse.json({error:"unsupported content type"},{status:415});
  }
  const folder=contentType.startsWith("audio/")?"audio":"wallpapers";
  const body=await req.arrayBuffer();
  if(!body.byteLength)return NextResponse.json({error:"empty"},{status:400});
  if(body.byteLength>10*1024*1024)return NextResponse.json({error:"too large"},{status:413});
  const blob=await put("rewards/"+folder+"/"+safe,body,{
    access:"public",
    addRandomSuffix:false,
    contentType,
  });
  return NextResponse.json({url:blob.url,pathname:blob.pathname});
}
