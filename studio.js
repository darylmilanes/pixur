'use strict'
let dragging=null, decal=-1, fontData='', guides=[]
 
function resetArrange(){
  dragging=null
  guides=[]
  customFrames=false
  order=[]
  transforms=[]
}
function transformAt(i){
  return transforms[i]??={turn:0,flipX:false,flipY:false}
}
function studioPanel(){
  if(!arranging || selected<0) return
  const frame=frames[selected], t=transformAt(selected)
  $('#layerNo').textContent='Photo '+(selected+1)
  $('#frameW').value=frame[2]*100
  $('#frameH').value=frame[3]*100
  $('#turn').value=t.turn
  for(const key of ['flipX','flipY']) $('#'+key).classList.toggle('active',t[key])
}
function redrawStudio(merge=false){
  customFrames=true
  draw()
  queueSave(550,merge)
}
function changeLayer(delta) {
  select((selected+delta+photos.length)%photos.length)
}
$('#layerPrev').onclick=()=>changeLayer(-1)
$('#layerNext').onclick=()=>changeLayer(1)
function reorder(top) {
  order=drawOrder().filter(i=>i!==selected)
  if(top) order.push(selected)
  else order.unshift(selected)
  redrawStudio()
}
$('#raise').onclick=()=>reorder(true)
$('#lower').onclick=()=>reorder(false)
for(const key of ['flipX','flipY','quarter']){
  $('#'+key).onclick=()=>{
    const t=transformAt(selected)
    if(key==='quarter') t.turn=(t.turn+270)%360-180
    else t[key]=!t[key]
    redrawStudio()
  }
}
for(const [key,axis] of [['frameW',0],['frameH',1]]) {
  $('#'+key).oninput=e=>{
    const f=frames[selected], value=e.target.value/100
    f[axis]=clamp(f[axis]+(f[axis+2]-value)/2,0,1-value)
    f[axis+2]=value
    redrawStudio(true)
  }
}
$('#turn').oninput=e=>{transformAt(selected).turn=Number(e.target.value);redrawStudio(true)}
function snap(value,axis) {
  const count=axis===(vertical?1:0)?slides:1
  const nearest=Math.round(value*count*2)/(count*2)
  if (Math.abs(value-nearest)*count<.018) {
    guides.push([axis,nearest])
    return nearest
  }
  return value
}
function showGuides(){
  if(!guides.length) return
  pen.save()
  pen.strokeStyle='#38e6cb'
  pen.lineWidth=3
  for(const [axis,value] of guides){
    const x=axis?0:value*canvas.width,y=axis?value*canvas.height:0
    pen.beginPath();pen.moveTo(x,y)
    pen.lineTo(axis?canvas.width:x,axis?y:canvas.height)
    pen.stroke()
  }
  pen.restore()
}
function startMove(e,p,index,item) {
  if(dragging) return
  canvas.setPointerCapture(e.pointerId)
  if(item) {
    decal=index
    stickerTools()
  } else select(index)
  dragging={id:e.pointerId,index,item,x:p.x,y:p.y,
    startX:item?item.x:frames[index][0],startY:item?item.y:frames[index][1]}
}
function moveLayer(e) {
  if(!dragging || e.pointerId!==dragging.id) return
  const d=dragging, p=position(e)
  guides=[]
  const x=d.startX+(p.x-d.x)/canvas.width,y=d.startY+(p.y-d.y)/canvas.height
  if(d.item) {
    d.item.x=clamp(snap(x,0),0,1)
    d.item.y=clamp(snap(y,1),0,1)
    renderText()
  } else {
    const f=frames[d.index]
    f[0]=clamp(snap(x+f[2]/2,0)-f[2]/2,0,1-f[2])
    f[1]=clamp(snap(y+f[3]/2,1)-f[3]/2,0,1-f[3])
    customFrames=true
    if(!pending) pending=requestAnimationFrame(()=>{pending=0;draw()})
  }
}
function finishMove(e) {
  if(dragging?.id===e.pointerId) { dragging=null; draw() }
  if(guides.length) {guides=[];renderText()}
}
const symbols=['✈','☀','♥','✦','★','●','■','▲','🌴','📍','🌊','🌸']
for(const symbol of symbols) {
  const btn=document.createElement('button')
  btn.textContent=symbol
  btn.onclick=()=>{
    if(stickers.length>=30) return toast('Up to 30 stickers per project')
    decal=stickers.push({symbol,x:.5,y:.5,size:12,color:'#ffffff'})-1
    stickerTools()
    renderText()
    queueSave()
  }
  $('#symbols').append(btn)
}
function stickerTools(){
  const item=stickers[decal]
  for(const key of ['lastSymbol','topSymbol','removeSymbol','symbolSize']) $('#'+key).disabled=!item
  $('#symbolColor').hidden=!item
  if(!item) return
  $('#symbolSize').value=item.size
  swatches('#symbolColor',palette,item.color,value=>{item.color=value;queueSave()})
}
$('#symbolSize').oninput=e=>{stickers[decal].size=Number(e.target.value);renderText()}
$('#lastSymbol').onclick=()=>{decal=(decal+stickers.length-1)%stickers.length;stickerTools();renderText()}
function removeSticker(keep) {
  const [item]=stickers.splice(decal,1)
  if(keep) stickers.push(item)
  decal=stickers.length-1
  stickerTools();renderText();queueSave()
}
$('#topSymbol').onclick=()=>removeSticker(true)
$('#removeSymbol').onclick=()=>removeSticker(false)
// Draw geometry directly so the core stickers do not depend on symbol fonts.
function stamp(c,symbol,x,y,size) {
  const index=symbols.indexOf(symbol)
  if(index>=8) {c.fillText(symbol,x,y);return}
  c.save()
  c.translate(x,y)
  c.scale(size/100,size/100)
  c.beginPath()
  if(index===0) {
    const outline=[[0,-49],[7,-35],[7,-11],[46,14],[46,22],[7,9],[6,34],[19,44],[19,49],[0,44],[-19,49],[-19,44],[-6,34],[-7,9],[-46,22],[-46,14],[-7,-11],[-7,-35]]
    c.rotate(.6)
    for(const p of outline)c.lineTo(...p)
  } else if(index===2) {
    c.moveTo(0,43)
    c.bezierCurveTo(-93,-18,-27,-67,0,-26)
    c.bezierCurveTo(27,-67,93,-18,0,43)
  } else if(index===5) c.arc(0,0,45,0,Math.PI*2)
  else if(index===6) c.rect(-43,-43,86,86)
  else if(index===7) {c.moveTo(0,-46);c.lineTo(48,40);c.lineTo(-48,40)}
  else {
    const points=index===1?12:index===3?4:5
    for(let j=0;j<points*2;j++) {
      const angle=j*Math.PI/points-Math.PI/2
      const r=j%2===0?49:index===1?32:index===3?13:21
      c.lineTo(r*Math.cos(angle),r*Math.sin(angle))
    }
  }
  c.closePath()
  c.fill()
  c.restore()
}
function stickerDraw(c,w,h,editing){
  c.save()
  c.textBaseline='middle'
  c.textAlign='center'
  for(const [i,item] of stickers.entries()) {
    const size=Math.min(w,h)*item.size/100
    c.font=size+'px sans-serif'
    c.fillStyle=item.color
    stamp(c,item.symbol,item.x*w,item.y*h,size)
    if(editing && decorating && i===decal) {
      c.strokeStyle='#895aff'
      c.lineWidth=3
      c.strokeRect(item.x*w-size*.55,item.y*h-size*.55,size*1.1,size*1.1)
    }
  }
  c.restore()
}
function grabSticker(e,p){
  for(let i=stickers.length-1;i>=0;i--) {
    const s=stickers[i], radius=Math.min(canvas.width,canvas.height)*s.size*.006
    if(Math.abs(s.x*canvas.width-p.x)<radius && Math.abs(s.y*canvas.height-p.y)<radius){
      startMove(e,p,i,s);renderText();return
    }
  }
}
const effects=['Shadow','Plain','Outline','Glow']
$('#textEffect').onclick=()=>{
  active.effect=effects[(effects.indexOf(active.effect||'Shadow')+1)%effects.length]
  $('#textEffect').textContent=active.effect
  renderText();queueSave()
}
let localFont
async function installFont(data) {
  if(data===fontData) return
  const face=data?await new FontFace('PixurLocal',data).load():null
  if(localFont) document.fonts.delete(localFont)
  if(face) { document.fonts.add(face); fonts.Custom=['400','PixurLocal'] }
  else delete fonts.Custom
  localFont=face
  fontData=data
}
$('#fontPick').onclick=()=>$('#fontFile').click()
$('#fontFile').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file) return
  if(file.size>3000000) return toast('Choose a font under 3 MB')
  try {
    await installFont(await file.arrayBuffer())
    active.font='Custom'
    chooseLayer(Object.keys(layers).find(k=>layers[k]===active))
    renderText()
    queueSave()
  } catch {toast('Unable to load that font')}
}
const ratioDialog=$('#ratioDialog')
$('#customRatio').onclick=()=>ratioDialog.showModal()
$('#cancelRatio').onclick=()=>ratioDialog.close()
$('#setRatio').onclick=()=>{
  const value=Number($('#rw').value)/Number($('#rh').value)
  if(!(value>=1/3 && value<=3 && $('#rh').value>0)) {
    $('#ratioDialog small').textContent='Enter positive values between 1:3 and 3:1.'
    return
  }
  ratio=value
  ratioDialog.close()
  markChoice('#ratios','')
  arrange()
  queueSave()
}
let favorites=[]
try { favorites=JSON.parse(localStorage.getItem('pixur-stars')||'[]') } catch {}
function stars(){
  const favorite=$('#favorite')
  favorite.textContent='Favorite'
  favorite.classList.toggle('pinned',favorites.includes(layout))
  if(typeof document.createElementNS==='function')favorite.prepend(glyph('star'))
  for(const b of $('#layouts').children) b.classList.toggle('starred',favorites.includes(b.textContent))
}
$('#favorite').onclick=()=>{
  favorites=favorites.includes(layout)?favorites.filter(v=>v!==layout):[layout,...favorites]
  try{localStorage.setItem('pixur-stars',JSON.stringify(favorites))}catch{}
  stars()
}
stars()

// History references original canvases. Only edit metadata is copied.
let timeline=[], cursor=-1, restoring=false, lastEdit=0
function sceneState(){
  return {frames,layout,ratio,slides,vertical,background,direction,solid,blend,ink,customFrames,
    transforms,order,stickers,layers,quality:quality.value,format,edge,
    gap:$('#gap').value,border:$('#border').value,corners:$('#corners').value}
}
function remember(merge=false){
  if(restoring || !photos.length) return
  const state=JSON.stringify({...sceneState(),crops:photos.map(edit),grades:photos.map(grade)})
  const prior=timeline[cursor]
  if(prior?.state===state && prior.font===fontData && photos.every((p,i)=>prior.photos[i]===p)) return
  const now=Date.now()
  if(!(merge && cursor>0 && now-lastEdit<500)) cursor++
  lastEdit=merge?now:0
  timeline.length=cursor
  timeline.push({photos:photos.slice(),state,font:fontData})
  if(timeline.length>40) { timeline.shift();cursor-- }
  historyButtons()
}
function historyButtons(){
  $('#undo').disabled=cursor<=0
  $('#redo').disabled=cursor>=timeline.length-1
}
function clearHistory(){
  timeline=[];cursor=-1;lastEdit=0;historyButtons()
}
async function travel(delta){
  const step=timeline[cursor+delta]
  if(!step||restoring) return
  restoring=true
  $('main').inert=true
  try {
    const state=JSON.parse(step.state)
    if(fontData!==step.font) await installFont(step.font)
    stopGesture()
    discardUndo()
    photos=[]
    applySettings(state)
    photos=step.photos.slice()
    selected=-1
    frames=state.frames
    photos.forEach((photo,i)=>{edits.set(photo,state.crops[i]);grades.set(photo,state.grades[i])})
    $('#add').disabled=photos.length===20
    resizeScene()
    draw()
    cursor+=delta
    lastEdit=0
    historyButtons()
  } finally {restoring=false;$('main').inert=false}
  queueSave()
}
$('#undo').onclick=()=>travel(-1)
$('#redo').onclick=()=>travel(1)
