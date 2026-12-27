'use strict'
const sources=new WeakMap()
let project=null, dirty=false, saveTimer, writing, database
const statusLine=$('#status')
function statusMessage(message,error=false) {
  statusLine.textContent=message
  statusLine.classList.toggle('error',error)
}
function connect() {
  if (!database) database=new Promise((resolve,reject)=>{
    const request=indexedDB.open('pixur-projects',1)
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('projects',{keyPath:'id'})
      request.result.createObjectStore('photos')
    }
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      db.onversionchange=()=>{ db.close(); database=null }
      resolve(db)
    }
  }).catch(error=>{ database=null; throw error })
  return database
}
async function readStore(name,key) {
  const db=await connect()
  return new Promise((resolve,reject)=>{
    const store=db.transaction(name).objectStore(name)
    const req=key===undefined?store.getAll():store.get(key)
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
// Commit both stores atomically and reject edits based on an older revision.
async function persist(record,added=[],remove=false) {
  const db=await connect()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['projects','photos'],'readwrite')
    const records=tx.objectStore('projects'), files=tx.objectStore('photos')
    const req=records.get(record.id)
    let conflict=false
    tx.onabort=()=>reject(conflict?new Error('conflict'):tx.error)
    tx.oncomplete=()=>resolve(record.revision+1)
    req.onsuccess=()=>{
      if ((req.result?.revision??0)!==record.revision) {
        conflict=true
        tx.abort()
        return
      }
      try {
        if (remove) {
          records.delete(record.id)
          for (const item of record.items) files.delete([record.id,item.key])
        } else {
          // Remove detached photos when undoing an import.
          for(const old of req.result?.items??[]) {
            if(!record.items.some(item=>item.key===old.key)) files.delete([record.id,old.key])
          }
          for (const item of added) files.put(item.blob,[record.id,item.key])
          records.put({...record,revision:record.revision+1})
        }
      } catch { tx.abort() }
    }
  })
}
function beginProject() {
  project={id:crypto.randomUUID(),name:'Collage · '+new Date().toLocaleDateString(),revision:0}
  $('#count').textContent=project.name
  statusMessage('Saving…')
}
function thumbnail() {
  const thumb=document.createElement('canvas')
  thumb.width=Math.round(200*Math.min(1,sceneAspect()))
  thumb.height=Math.round(200/Math.max(1,sceneAspect()))
  const c=thumb.getContext('2d')
  const old=selected
  if (old>=0) { selected=-1; paint(old) }
  try {
    c.drawImage(canvas,0,0,thumb.width,thumb.height)
    if (bounds.size) c.drawImage(overlay,0,0,thumb.width,thumb.height)
    return thumb.toDataURL('image/jpeg',.8)
  } finally {
    selected=old
    if (old>=0) paint(old)
  }
}
function snapshot() {
  const added=[]
  const items=photos.map(photo=>{
    const src=sources.get(photo)
    if (!src.key) src.key=crypto.randomUUID()
    if (!src.stored && src.file) added.push({key:src.key,blob:src.file.slice(0,src.file.size,src.file.type),src})
    return {key:src.key,limit:src.limit,crop:{...edit(photo)},grade:{...grade(photo)}}
  })
  const record=structuredClone({...project,...sceneState(),updated:Date.now(),thumbnail:thumbnail(),items,fontData})
  return {record,added}
}
function queueSave(delay=550,merge=false) {
  if(restoring) return
  if(!project || !photos.length) return
  remember(merge)
  dirty=true
  statusMessage('Saving…')
  clearTimeout(saveTimer)
  saveTimer=setTimeout(flush,delay)
}
function flush() {
  clearTimeout(saveTimer)
  if(writing) return writing
  if(!dirty || !project) return Promise.resolve(true)
  writing=Promise.resolve().then(async()=>{
    while(dirty) {
      dirty=false
      const {record,added}=snapshot()
      project.revision=await persist(record,added)
      for(const step of timeline) for(const photo of step.photos) {
        const src=sources.get(photo)
        if(src?.file) src.stored=record.items.some(item=>item.key===src.key)
      }
      for(const {src} of added) src.stored=true
    }
    statusMessage('Saved · '+photos.length+' photos')
    return true
  }).catch(error=>{
    dirty=true
    statusMessage('Not saved · Retry',true)
    toast(error?.message==='conflict'?'Project changed elsewhere. Export this version before leaving.':'Could not save locally. Check device storage or export your collage.',5000)
    return false
  }).finally(()=>{writing=null})
  return writing
}

function chooseOption(id,value) {
  const button=Array.from($(id).children).find(b=>b.textContent===value)
  if (button) button.click()
}
function applySettings(record) {
  // Update controls before attaching photos, avoiding intermediate renders.
  vertical=record?.vertical===true
  slides=record?.slides??1
  updateSlides()
  layout=record?.layout??'Smart'
  diagonalAngle=record?.diagonalAngle??null
  resetArrange()
  transforms=record?.transforms??[]
  order=record?.order??[]
  customFrames=!!record?.customFrames
  stickers=record?.stickers??[]
  stars()
  ratio=record?.ratio??.8
  markChoice('#layouts',layout)
  markChoice('#ratios',['1:1','4:5','9:16','3:2','16:9'].find(v=>{const [a,b]=v.split(':');return a/b===ratio}))
  for(const key of ['gap','border','corners']) $('#'+key).value=record?.[key]??(key==='gap'?8:0)
  solid=record?.solid??palette.White
  blend=Object.values(gradients).find(pair=>pair.join()===record?.blend?.join())??gradients.Sunset
  ink=record?.ink??palette.White
  swatches('#inks',palette,ink,c=>{
    ink=c
    if(!Number($('#border').value)) $('#border').value=3
  })
  chooseOption('#backgrounds',record?.background??'Solid')
  chooseOption('#directions',record?.direction??'Diagonal')
  chooseOption('#formats',record?.format??'JPEG')
  chooseOption('#sizes',(record?.edge??2400)+' px')
  quality.value=record?.quality??94
  $('#percent').textContent=quality.value+'%'
  layers=record?.layers??newLayers()
  chooseOption('#kinds','Destination')
  chooseOption('#tabs','Layout')
}
async function resumeProject(id) {
  $('main').inert=true
  try {
    rememberScroll()
    const record=await readStore('projects',id)
    const batch=[]
    for (const item of record.items) {
      toast('Opening photo '+(batch.length+1)+' of '+record.items.length)
      const file=await readStore('photos',[id,item.key])
      const photo=await decode(file,item.limit)
      sources.set(photo,{key:item.key,limit:item.limit,file,stored:true})
      edits.set(photo,item.crop)
      grades.set(photo,item.grade)
      batch.push(photo)
    }
    await installFont(record.fontData||'')
    applySettings(record)
    frames=record.frames
    photos=batch
    if(typeof pan!=="undefined") pan.value=0
    resizeScene()
    draw()
    project={id,name:record.name,revision:record.revision}
    clearHistory();remember()
    $('#count').textContent=project.name
    $('#add').disabled=photos.length===20
    $('#welcome').hidden=true
    $('#editor').hidden=false
    window.scrollTo?.(0,0)
    $('output').hidden=true
    statusMessage('Saved · '+photos.length+' photos')
  } catch {
    photos=[]
    project=null
    toast('Unable to open this project. The saved copy is unchanged.')
  } finally { $('main').inert=false }
}
function element(tag,text) {
  const node=document.createElement(tag)
  if(text!==undefined) node.textContent=text
  return node
}
async function manage(record,remove=false) {
  $('main').inert=true
  try {
    await persist(record,[],remove)
  } catch {
    toast('Project could not be updated. Check the latest saved copy.')
  } finally {
    await gallery()
    $('main').inert=false
  }
}
function rename(record) {
  const input=$('#projectName')
  ask('Rename project','Choose a name for this collage.',()=>{
    const name=input.value.trim()
    if (name) manage({...record,name,updated:Date.now()})
  },'Rename')
  input.value=record.name
  input.hidden=false
  input.select()
}
async function gallery() {
  try {
    const records=await readStore('projects')
    const cards=$('#cards')
    cards.replaceChildren()
    for(const record of records.sort((a,b)=>b.updated-a.updated)) {
      const row=element('article'),open=element('button'),image=element('img'),info=element('div')
      open.className='resume'
      open.onclick=()=>resumeProject(record.id)
      image.src=record.thumbnail
      image.alt=''
      info.append(element('b',record.name),element('small',record.items.length+' photos · '+new Date(record.updated).toLocaleDateString()))
      open.append(image,info)
      const editName=element('button','Rename'),remove=element('button','Delete')
      editName.onclick=()=>rename(record)
      remove.className='delete'
      remove.onclick=()=>ask('Delete project?','“'+record.name+'” and its saved photos will be removed from Pixur. Your camera roll is unchanged.',()=>manage(record,true),'Delete')
      const copy=element('button','Copy')
      copy.onclick=()=>duplicate(record)
      const more=element('button')
      if(document.createElementNS) more.append(glyph('more'))
      more.setAttribute('aria-label','Manage '+record.name)
      more.onclick=()=>{
        $('#projectTitle').textContent=record.name
        const backup=element('button','Back up')
        backup.onclick=()=>offerBackup(record)
        $('#projectActions').replaceChildren(editName,copy,backup,remove)
        $('#projectMenu').showModal()
      }
      row.append(open,more)
      cards.append(row)
    }
    $('#gallery').hidden=!records.length
  } catch { toast('Project storage unavailable. Export before leaving Pixur.') }
}
function home() {
  clearTimeout(saveTimer)
  dirty=false
  project=null
  clearHistory()
  installFont('')
  stopGesture()
  discardUndo()
  bounds.clear()
  overlay.width=1
  buffer.width=1
  backdrop=null
  photos=[]
  frames=[]
  selected=-1
  canvas.width=1
  applySettings()
  $('#editor').hidden=true
  $('#welcome').hidden=false
  gallery().then(restoreScroll)
}
$('#reset').onclick=async()=>{
  $('main').inert=true
  const saved=await flush()
  $('main').inert=false
  if(saved) home()
  else ask('Leave without saving?','Unsaved changes will be lost. Cancel to retry or export a copy.',home,'Discard')
}
$('#sync').onclick=async()=>{
  if(!project || $('#sync').disabled) return
  const saving=project
  $('#sync').disabled=true
  try {
    queueSave(0)
    if(await flush() && project===saving && !document.querySelector('dialog[open]')) {
      ask('Project saved','Your collage is saved in My projects on this device.')
    }
  } finally { $('#sync').disabled=false }
}
// Listen after the editor handlers so only completed interactions are recorded.
$('#editor').addEventListener('click',e=>{
  if(e.target.closest('#layouts,#ratios,#backgroundPanel,#inks,#fonts,#textColors,#clearText,#presets,#resetGrade,#copyGrade,#undoGrade,#center')) queueSave()
})
$('#editor').addEventListener('input',e=>{ if(e.target.id!=='pan')queueSave(550,true) })
for(const event of ['pointerup','pointercancel']) canvas.addEventListener(event,()=>queueSave())
for(const event of ['input','click']) exportPanel.addEventListener(event,e=>{
  if(e.target.closest('#formats,#sizes,#quality')) queueSave()
})
document.addEventListener('visibilitychange',()=>{ if(document.hidden) flush() })
window.addEventListener('pagehide',flush)
window.addEventListener('pageshow',event=>{if(event.persisted && !project) gallery()})
gallery()
async function copyFiles(record) {
  const added=[]
  for(const item of record.items) {
    const blob=await readStore('photos',[record.id,item.key])
    if(!blob) throw Error('Missing project image')
    added.push({key:item.key,blob})
  }
  return added
}
async function duplicate(record) {
  $('main').inert=true
  try {
    const added=await copyFiles(record)
    await persist({...record,name:record.name.slice(0,40)+' · Copy',revision:0,id:crypto.randomUUID(),updated:Date.now()},added)
    await gallery()
  } catch {toast('Could not copy project. Check available storage.')}
  finally { $('main').inert=false }
}
