import type {World} from './project.ts'

/** A low-resolution sky keeps the horizon aligned to the skin's pixel art. */
export function backdrop(w:number,h:number,world:World,photo?:CanvasImageSource){
 const sky=document.createElement('canvas')
 sky.width=w;sky.height=h
 const ctx=sky.getContext('2d')!
 if(world.sky==='clear')return sky
 if(world.sky==='image' && photo){
  const image=photo as HTMLImageElement
  const scale=Math.max(w/image.width,h/image.height)
  const W=image.width*scale,H=image.height*scale
  ctx.drawImage(image,(w-W)/2,(h-H)/2,W,H)
  return sky
 }
 const grad=ctx.createLinearGradient(0,0,0,h)
 grad.addColorStop(0,world.top)
 if(world.sky==='sky')grad.addColorStop(.72,'#e2f1ff')
 grad.addColorStop(1,world.sky==='solid'?world.top:world.bottom)
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
 if(world.sky!=='sky'||!world.clouds)return sky
 const g=Math.max(1,Math.round(Math.min(w,h)/163))
 ctx.scale(g,g)
 const W=w/g,H=h/g
 function cloud(x:number,y:number,s:number,opacity:number){
  ctx.save();ctx.translate(Math.round(x*W),Math.round(y*H));ctx.scale(s,s);ctx.globalAlpha=opacity
  ctx.beginPath()
  const corners=[[0,0],[0,-2],[4,-2],[4,-4],[8,-4],[8,-9],[11,-9],[11,-11],[19,-11],[19,-9],[22,-9],[22,-5],[27,-5],[27,-7],[31,-7],[31,-5],[34,-5],[34,-2],[40,-2],[40,0]]
  corners.forEach(([a,b])=>ctx.lineTo(a,b))
  ctx.fillStyle='white';ctx.fill()
  ctx.fillRect(42,-2,5,2);ctx.fillRect(50,-2,2,2)
  ctx.fillStyle='#e6f2ff';ctx.fillRect(3,0,31,2);ctx.fillRect(12,2,15,1)
  ctx.restore()
 }
 cloud(-.07,.28,1.6,.72);cloud(.78,.18,1,.65);cloud(.86,.46,1.45,.69)
 cloud(.15,.51,.75,.65);cloud(.64,.365,.6,.46);cloud(-.06,.62,.97,.6)
 cloud(.56,.115,.5,.54);cloud(.29,.225,.45,.45);cloud(.69,.605,.75,.53)
 const stars=[[.17,.15,1],[.8,.31,2],[.09,.43,1],[.69,.22,1],[.29,.36,2],[.73,.53,1],[.93,.09,1],[.37,.12,1],[.16,.58,2],[.83,.58,1],[.64,.32,1]]
 for(const [u,v,s] of stars){
  const x=Math.round(u*W),y=Math.round(v*H)
  ctx.fillStyle='#ffffffda';ctx.fillRect(x-s,y,s*2+1,1);ctx.fillRect(x,y-s,1,s*2+1)
  if(s===2)ctx.fillRect(x-1,y-1,3,3)
 }
 return sky
}
