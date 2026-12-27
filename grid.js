'use strict'
const dividerHost=$('#dividers'), lifted=$('#lifted'), targetBox=$('#swapTarget')
const replacement=$('#replacement')
let dividerDrag=null, swapDrag=null, holdTimer, dividerUpdate, replaceTarget
actionIcon('replacePhoto','replace','Replace photo')
actionIcon('deletePhoto','trash','Delete photo')

function hitPhoto(point) {
  return drawOrder().slice().reverse().find(i=>{
    const b=box(i),p=framePoint(point,b,i)
    if(b.polygon) return inBand(p,b.polygon)
    return p.x>=b.left && p.x<b.left+b.width && p.y>=b.top && p.y<b.top+b.height
  })
}
function swapPhotos(i,j) {
  selected=-1
  if(i!==j) [photos[i],photos[j]]=[photos[j],photos[i]]
  draw()
}
function armSwap(e,i) {
  clearTimeout(holdTimer)
  if(touches.size!==1 || photos.length<2) return
  const start=gesture
  holdTimer=setTimeout(()=>{
    if(gesture!==start || !start.tap || touches.size!==1) return
    swapDrag={id:e.pointerId,from:i,to:i}
    gesture=null
    touches.clear()
    dividerHost.hidden=true
    const c=lifted.getContext('2d'),p=photos[i]
    const side=Math.min(p.width,p.height)
    c.clearRect(0,0,96,96)
    c.drawImage(p,(p.width-side)/2,(p.height-side)/2,side,side,0,0,96,96)
    lifted.hidden=false
    moveSwap(e)
  },320)
}
function moveSwap(e) {
  if(!swapDrag) return false
  if(e.pointerId!==swapDrag.id) return true
  const view=stage.getBoundingClientRect(),r=canvas.getBoundingClientRect()
  lifted.style.left=clamp(e.clientX-view.left-30,0,view.width-60)+'px'
  lifted.style.top=clamp(e.clientY-view.top-78,0,view.height-60)+'px'
  const inside=e.clientX>=view.left&&e.clientX<=view.right&&e.clientY>=view.top&&e.clientY<=view.bottom
  const to=inside?hitPhoto(position(e)):undefined
  swapDrag.to=to
  targetBox.hidden=to===undefined||to===swapDrag.from
  if(!targetBox.hidden) {
    const b=box(to)
    targetBox.style.clipPath=b.polygon?'polygon('+b.polygon.map(([x,y])=>
      (x-b.left)*100/b.width+'% '+(y-b.top)*100/b.height+'%').join(',')+')':'none'
    Object.assign(targetBox.style,{
      left:r.left-view.left+b.left*r.width/canvas.width+'px',
      top:r.top-view.top+b.top*r.height/canvas.height+'px',
      width:b.width*r.width/canvas.width+'px',height:b.height*r.height/canvas.height+'px'
    })
  }
  return true
}
function hideSwap() {
  swapDrag=null
  lifted.hidden=targetBox.hidden=true
  dividerHost.hidden=false
}
function endSwap(e,cancelled) {
  clearTimeout(holdTimer)
  if(!swapDrag || swapDrag.id!==e.pointerId) return false
  if(!cancelled) moveSwap(e)
  const {from,to}=swapDrag
  hideSwap()
  if(!cancelled && to!==undefined && to!==from) swapPhotos(from,to)
  return true
}
function cancelGridGestures(){
  clearTimeout(holdTimer)
  if(swapDrag) hideSwap()
  if(dividerDrag) finishDivider(true)
}
canvas.oncontextmenu=e=>e.preventDefault()
$('#replacePhoto').onclick=()=>{
  if(selected<0) return
  replaceTarget=photos[selected]
  replacement.click()
}
replacement.onchange=async()=>{
  const file=replacement.files[0],original=replaceTarget
  replacement.value=''
  if(!file || !photos.includes(original)) return
  $('main').inert=true
  $('header').inert=true
  try {
    const p=await decode(file,photos.length<=6?1920:photos.length<=12?1440:1024)
    const index=photos.indexOf(original)
    if(index<0) return
    stopGesture()
    discardUndo()
    photos[index]=p
    selected=index
    draw()
    queueSave(0)
  } catch {toast('Could not open this photo. Try JPEG or PNG.')}
  finally {replaceTarget=null;$('main').inert=false;$('header').inert=false}
}
$('#deletePhoto').onclick=()=>{
  const i=selected
  if(i<0 || photos.length<2) return
  ask('Remove photo?','This removes the photo from this collage only.',()=>removePhoto(i),'Remove')
}
function removePhoto(i){
  if(!photos[i] || photos.length<2) return
  stopGesture()
  discardUndo()
  const f=frames[i]
  // Fill the opening with a neighboring frame if they share a complete side.
  const neighbor=frames.findIndex((g,j)=>j!==i && [0,1].some(a=>{
    const k=1-a
    return near(g[k],f[k])&&near(g[k+2],f[k+2])&&
      (near(f[a]+f[a+2],g[a])||near(g[a]+g[a+2],f[a]))
  }))
  if(neighbor>=0){
    const g=frames[neighbor]
    for(const a of [0,1]){
      const end=Math.max(g[a]+g[a+2],f[a]+f[a+2])
      g[a]=Math.min(g[a],f[a])
      g[a+2]=end-g[a]
    }
  }
  photos.splice(i,1)
  frames.splice(i,1)
  transforms.splice(i,1)
  order=order.filter(j=>j!==i).map(j=>j>i?j-1:j)
  selected=-1
  $('#add').disabled=false
  if(neighbor<0||photos.length===1) arrange()
  else draw()
  queueSave(0)
}

const near=(x,y)=>Math.abs(x-y)<1e-6
// Link opposite sides with a positive shared span. T-junctions move together,
// but corners that merely touch leave each row independently adjustable.
function dividers(cells) {
  const result=[]
  for(const axis of [0,1]){
    const other=1-axis
    const edges=cells.flatMap((f,i)=>[0,1].map(end=>({
      i,end,at:f[axis]+end*f[axis+2],lo:f[other],hi:f[other]+f[other+2]
    })))
    const unused=new Set(edges)
    for(const first of unused){
      unused.delete(first)
      const group=[first]
      for(const edge of group) for(const next of unused){
        if(edge.end!==next.end && near(edge.at,next.at) &&
          Math.min(edge.hi,next.hi)-Math.max(edge.lo,next.lo)>1e-6) {
          unused.delete(next)
          group.push(next)
        }
      }
      if(group.length<2) continue
      const lo=Math.min(...group.map(e=>e.lo)),hi=Math.max(...group.map(e=>e.hi))
      const span=end=>group.filter(e=>e.end===end).reduce((sum,e)=>sum+e.hi-e.lo,0)
      if(!near(span(0),hi-lo)||!near(span(1),hi-lo)) continue
      const minimum=basicLayouts.includes(layout) ? .016 : .085
      const min=Math.max(...group.filter(e=>e.end).map(e=>{
        const f=cells[e.i]
        return f[axis]+Math.min(minimum,f[axis+2])
      }))
      const max=Math.min(...group.filter(e=>!e.end).map(e=>{
        const f=cells[e.i]
        return f[axis]+f[axis+2]-Math.min(minimum,f[axis+2])
      }))
      if(max-min>1e-6) result.push({axis,at:first.at,lo,hi,min,max,group})
    }
  }
  return result
}
function adjustDivider(cells,base,divider,value){
  const {axis:a,min,max,group}=divider
  const at=clamp(value,min,max)
  for(const edge of group) {
    const f=base[edge.i],g=cells[edge.i]
    g[a]=edge.end?f[a]:at
    g[a+2]=edge.end?at-f[a]:f[a]+f[a+2]-at
  }
  return at
}
function dividerGeometry(d){
  return bandGeometry(frames[d.group[0].i],canvas.width,canvas.height,gridSpacing(),diagonalAngle)
}
function placeHandle(button,d,at=d.at){
  const r=canvas.getBoundingClientRect(),view=stage.getBoundingClientRect()
  const mid=(d.lo+d.hi)/2
  const gap=Number($('#gap').value)*Math.min(canvas.width,canvas.height)/500
  const coord=(v,n)=>v+(0.5-v)*gap/n
  let x=coord(d.axis?mid:at,canvas.width),y=coord(d.axis?at:mid,canvas.height)
  if(diagonal(layout)&&!d.axis){
    const g=dividerGeometry(d),falling=layout===basicLayouts[3]
    const t=cutAt(at,g)/(g.a+g.b)
    x=(g.left+g.W*t)/canvas.width
    y=(g.top+g.H*(falling?1-t:t))/canvas.height
    button.style.transform="translate(-50%,-50%) rotate("+(falling?-1:1)*(Math.PI/2-g.radians)+"rad)"
  }
  button.style.left=r.left-view.left+x*r.width+'px'
  button.style.top=r.top-view.top+y*r.height+'px'
}
function requestDividers(){
  cancelAnimationFrame(dividerUpdate)
  dividerUpdate=requestAnimationFrame(()=>{
    if(dividerDrag) return
    dividerHost.replaceChildren()
    if(!layoutMode || photos.length<2 || $('#editor').hidden) return
    for(const d of dividers(frames)){
      const handle=document.createElement('button')
      handle.className=d.axis?'rowGrip':'columnGrip'
      handle.setAttribute('aria-label',d.axis?'Resize rows':'Resize columns')
      handle.onpointerdown=e=>{
        if(e.button!==0||dividerDrag||gesture||swapDrag) return
        handle.setPointerCapture(e.pointerId)
        dividerDrag={id:e.pointerId,handle,d,x:e.clientX,y:e.clientY,start:d.axis?e.clientY:e.clientX,base:frames.map(f=>f.slice())}
        if(diagonal(layout)&&!d.axis) dividerDrag.geometry=dividerGeometry(d)
        handle.classList.add('moving')
      }
      handle.onpointermove=e=>{
        if(dividerDrag?.id!==e.pointerId) return
        const {start,base}=dividerDrag
        const rect=canvas.getBoundingClientRect()
        const shift=(d.axis?e.clientY:e.clientX)-start
        let fraction=d.at+shift/(d.axis?rect.height:rect.width)
        if(diagonal(layout)&&!d.axis){
          const sign=layout===basicLayouts[3]?-1:1
          const g=dividerDrag.geometry
          const dx=(e.clientX-dividerDrag.x)*canvas.width/rect.width
          const dy=(e.clientY-dividerDrag.y)*canvas.height/rect.height
          fraction=fractionAt(cutAt(d.at,g)+g.nx*dx+sign*g.ny*dy,g)
        }
        const at=adjustDivider(frames,base,d,fraction)
        placeHandle(handle,d,at)
        if(!pending) pending=requestAnimationFrame(()=>{pending=0;draw()})
      }
      handle.onpointerup=e=>{if(dividerDrag?.id===e.pointerId) finishDivider(false)}
      handle.onlostpointercapture=handle.onpointercancel=e=>{if(dividerDrag?.id===e.pointerId) finishDivider(true)}
      handle.onkeydown=e=>{
        const delta=({ArrowLeft:-1,ArrowUp:-1,ArrowDown:1,ArrowRight:1})[e.key]
        if(!delta) return
        e.preventDefault()
        adjustDivider(frames,frames.map(f=>f.slice()),d,d.at+delta*.02)
        draw();queueSave()
      }
      placeHandle(handle,d)
      dividerHost.append(handle)
    }
  })
}
function finishDivider(cancelled){
  const drag=dividerDrag
  dividerDrag=null
  if(cancelled) frames=drag.base
  cancelAnimationFrame(pending)
  pending=0
  draw()
  if(!cancelled) queueSave()
}
new ResizeObserver(requestDividers).observe(stage)
pan.addEventListener('input',requestDividers)
$('#overview').addEventListener('click',requestDividers)
