import {session as s} from './session.ts'
import {blank,node,example,uid,camera,pose} from './project.ts'
import {imageFile,applySkin,analyzeSkin,blankTexture} from './images.ts'
import {$,button,showDialog,esc,notify,icon} from './ui.ts'
import {checkProject,fileLimit,parseData} from './storage.ts'
import {fromBB} from './blockbench.ts'
import type {Imported} from './blockbench.ts'
import {defaultSkin} from './studio.ts'
import type {Studio} from './studio.ts'
import {find,locked} from './actions.ts'
import {saveProject} from './output.ts'
type InputKind='skin'|'background'|'texture'|'replaceTexture'|'open'|'append'
let inputKind:InputKind='open'
export function chooser(mode:InputKind){
 inputKind=mode
 const el=$<HTMLInputElement>('input')
 el.value=''
 el.multiple=mode==='append'||mode==='open'
 el.accept=mode==='background'?'.png,.jpg,.jpeg,.webp':el.multiple?'.bbmodel,.mccag3d,.json,.png':'.png'
 el.click()
}
export function importDialog(a:Studio){
 const target=a.current?.kind==='group'?a.current:a.p.parts.find(n=>n.id===a.current?.parent)
 showDialog('导入模型',`<p class="intro">选择 Blockbench 方块模型，也可以将模型和外部 PNG 贴图一起拖到画布。</p>
 <div class="import-list">
  ${button('open','打开为新工程','FolderOpen','primary full')}
  ${button('append','添加到当前场景','Boxes','secondary full')}
  ${target?button('attach','挂到「'+target.name+'」','Link','outline full'):''}
 </div>
 <p class="dim">支持 .bbmodel 4.x / 5.x 方块、分组、PNG 贴图和数值关键帧，以及完整的 .mccag3d 工程。模型只在当前浏览器处理。</p>`)
}
let attachID:string|null=null
export function fileAction(a:Studio,action:string){
 attachID=null
 if(action==='attach'){
  attachID=a.current?.kind==='group'?a.current.id:a.current?.parent||null
  chooser('append')
 }else chooser(action as InputKind)
}
export function addTextureDialog(){
 showDialog('添加纹理',`<div class="import-list">${button('textureFile','导入 PNG 贴图','FileUp','secondary full')}</div>
 <div class="stack">新建透明贴图<select id="textureSize"><option>16</option><option>32</option><option selected>64</option><option>128</option><option>256</option><option>512</option></select></div>
 <div class="row space-top">${button('blankTexture','新建正方形贴图','Plus','primary full')}</div>`)
}
export function newDialog(a:Studio){
 showDialog('新建工程',`<div class="import-list">${button('newPlayer','示例玩家','PersonStanding','secondary full')+button('newModel','从方块开始','Box','secondary full')+button('newEmpty','空白场景','File','outline full')}</div>
 <p class="dim">新工程将替换当前本地草稿。要保留「${esc(a.p.name)}」，可以先下载完整工程。</p>${button('save','下载当前工程','Save','outline full')}`)
}
export async function newProject(a:Studio,action:string){
 const p=action==='newPlayer'?example(defaultSkin):blank()
 if(action==='newModel'){
  const group=node('模型')
  const cube=node('方块',group.id,{kind:'cube',size:[8,8,8],pos:[0,4,0]})
  p.parts.push(group,cube)
 }
 await a.replace(p,action==='newPlayer'?'photo':'model')
 if(action==='newModel')a.select(p.parts[1].id)
}
async function appendBB(a:Studio,loaded:Imported,parent:string|null){
 const {project:b}=loaded
 if(parent&&locked(a.p,find(a.p,parent)))throw Error('请先解锁要挂载的分组')
 if(a.p.textures.length+b.textures.length>64)throw Error('贴图超过 64 张，请清理当前工程再试')
 const group=node(b.name,parent)
 if(parent==='head')group.pos=[0,8,0]
 for(const n of b.parts)if(!n.parent)n.parent=group.id
 await a.commit(()=>{
  a.p.parts.push(group,...b.parts);a.p.textures.push(...b.textures)
  for(const c of b.clips)if(Object.keys(c.tracks).length)a.p.clips.push(c)
  s.selected=group.id
  if(parent)s.collapsed.delete(parent)
  s.texture=b.textures[0]?.id||s.texture
  s.mode='model';s.tool='move'
 },parent?'load':'fit')
}
export async function importUserFiles(a:Studio,files:File[],mode:InputKind='open'){
 if(!files.length||a.exporting||a.busy)return
 if(files.length>65||files.reduce((n,f)=>n+f.size,0)>fileLimit)throw Error('一次最多 65 个文件、合计 32 MB')
 a.stop()
 a.busy=true
 try{
  const models=files.filter(f=>/\.(bbmodel|json|mccag3d)$/i.test(f.name))
  if(models.length>1)throw Error('请一次打开一个模型文件')
  const file=models[0]||files[0]
  let message=''
  if(models.length){
    const data=parseData(await file.text())
    if(/\.mccag3d$/i.test(file.name)||(data as {v?:number})?.v===1){
     if(mode==='append')throw Error('完整工程请使用「打开为新工程」')
     const p=checkProject(data)
     await a.replace(p,p.parts.some(n=>n.role==='player')?'photo':'model')
     message='工程已打开'
    }else{
     const imgs=new Map<string,string>()
     for(const f of files)if(/\.png$/i.test(f.name))imgs.set(f.name.toLowerCase(),(await imageFile(f,'texture')).src)
     const loaded=fromBB(data,file.name,imgs)
     if(mode==='append')await appendBB(a,loaded,attachID)
     else await a.replace(loaded.project)
     const count=loaded.project.parts.filter(n=>n.kind==='cube').length
     message=`已导入 ${count} 个方块`+(loaded.warnings.length?' · '+loaded.warnings.join('。'):'')
    }
  }else if(mode==='background'||/\.(jpg|jpeg|webp)$/i.test(file.name)){
    const {src}=await imageFile(file,'background')
    await a.commit(()=>{a.p.world.background=src;a.p.world.sky='image';s.mode='photo';s.tab='bg';s.tool='orbit'},'fit')
    message='已设置背景'
  }else if(mode==='texture'||mode==='replaceTexture'||(mode==='open'&&s.mode==='paint')){
    const {src,w,h}=await imageFile(file,'texture')
    const prev=mode==='replaceTexture'?a.p.textures.find(t=>t.id===s.texture):undefined
    if(prev?.id==='skin'){
     const traits=await analyzeSkin(src)
     await a.commit(()=>applySkin(a.p,src,file.name,traits),'load')
    }else{
     const name=file.name.slice(0,110)
     await a.commit(()=>{
      if(prev){prev.src=src;prev.name=name}
      else{s.texture=uid();a.p.textures.push({id:s.texture,w,h,name,src})}
     },'load')
    }
    message=prev?'已替换纹理':'纹理已加入，可在方块属性中选择'
  }else{
    const {src}=await imageFile(file,'skin')
    const traits=await analyzeSkin(src)
    await a.commit(()=>{
     delete a.p.still
     applySkin(a.p,src,file.name,traits)
     s.texture='skin';s.selected='player'
    },'fit')
    message='已导入'+(traits.old?'旧版':traits.slim?'细臂':'宽臂')+'皮肤'
  }
  $<HTMLDialogElement>('modal').close()
  notify(message,message.includes('缺少')||message.includes('略过'))
 }finally{a.busy=false;attachID=null}
}
export function listenFiles(a:Studio){
 $<HTMLInputElement>('input').onchange=e=>{
  const files=Array.from((e.target as HTMLInputElement).files||[])
  void importUserFiles(a,files,inputKind).catch(err=>a.recover(err))
 }
}
