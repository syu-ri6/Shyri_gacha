import {NextResponse} from "next/server";

function spriteB64(){
  return [
    process.env.N_CARD_SPRITE_0??"",
    process.env.N_CARD_SPRITE_1??"",
    process.env.N_CARD_SPRITE_2??"",
    process.env.N_CARD_SPRITE_3??"",
    process.env.N_CARD_SPRITE_4??"",
    process.env.N_CARD_SPRITE_5??"",
    process.env.N_CARD_SPRITE_6??"",
    process.env.N_CARD_SPRITE_7??""
  ].join("");
}

export async function GET(_req:Request,{params}:{params:Promise<{index:string}>}){
  const {index}=await params;
  const n=Number(index);
  if(!Number.isInteger(n)||n<1||n>7)return new NextResponse("Not found",{status:404});
  const b64=spriteB64();
  if(!b64)return new NextResponse("Card asset unavailable",{status:503});

  const y=-(n-1)*200;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="150" height="200" viewBox="0 0 150 200">
    <defs><clipPath id="c"><rect width="150" height="200" rx="0"/></clipPath></defs>
    <g clip-path="url(#c)">
      <image href="data:image/webp;base64,${b64}" x="0" y="${y}" width="150" height="1400" preserveAspectRatio="none"/>
    </g>
  </svg>`;
  return new NextResponse(svg,{
    headers:{
      "Content-Type":"image/svg+xml; charset=utf-8",
      "Cache-Control":"public, max-age=3600, s-maxage=86400",
      "X-Content-Type-Options":"nosniff"
    }
  });
}
