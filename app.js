'use strict'
// Every action glyph shares the same rounded 24-unit stroke grid.
const paths={
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  replace:'M3 9V5a2 2 0 0 1 2-2h13l-3 3m3-3-3-3M21 15v4a2 2 0 0 1-2 2H6l3-3m-3 3 3 3M3 16l5-5 4 4 4-5 5 5M14 8h.1',
  down:'M6 9l6 6 6-6',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
  star:'M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.7l-5.8 3.1 1.1-6.4-4.7-4.6 6.5-.9Z',
  flipX:'M12 3v18M8 6v12H2ZM16 6v12h6Z',flipY:'M3 12h18M6 8h12L6 2ZM6 16h12l-12 6Z',
  rotate:'M21 4v6h-6m6 0a9 9 0 1 0-2 8',
  check:'M4 12l5 5L20 6',more:'M5 12h.2M12 12h.2M19 12h.2',
  export:'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
  view:'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
}
function glyph(name){
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg')
  icon.setAttribute('viewBox','0 0 24 24')
  icon.setAttribute('aria-hidden','true')
  const path=document.createElementNS(icon.namespaceURI,'path')
  path.setAttribute('d',paths[name])
  icon.append(path)
  return icon
}
'use strict'
const $ = s => document.querySelector(s)
let canvas = $('#art'), ctx = canvas.getContext('2d')
const picker = $('#files'), dialog = $('dialog')
let photos = [], frames = [], selected = -1, layout = 'Smart', ratio = 4/5, format = 'JPEG', timer
function toast(message, duration=3000) {
  clearTimeout(timer)
  $('output').textContent = message
  $('output').hidden = false
  timer = setTimeout(() => $('output').hidden = true, duration)
}
function ask(title, message, action, confirmLabel='Confirm') {
  $('#projectName').hidden=true
  $('dialog h2').textContent = title
  $('dialog p').textContent = message
  $('#cancel').hidden = !action
  $('#ok').textContent = action ? confirmLabel : 'Done'
  $('#ok').onclick = () => { dialog.close(); action?.() }
  dialog.showModal()
}
$('#info').onclick = () => ask('pixur · v2.3.2','Choose 2–20 photos. In Layout, use + to add up to 10 slides. Smart connects photos across slides. Swipe in Preview. Choose orientation for the slide shape or slide flow for the swipe direction. For diagonal layouts, set Angle or tap Auto for a corner-to-corner slope. In Layout, drag the white handles to resize neighboring cells. Hold a photo and drag it onto another to swap. Tap a photo to replace or remove it. Smart compares layouts to reduce cropping. Drag to position a photo. Pinch or use Zoom to crop. Use Background for colors, gradients or blur. Frame controls spacing, borders and corners. Filters affect the whole collage by default. Tap a photo to edit only that photo. Tap it again or tap empty preview space to return to all photos. In Text, choose a layer, type and drag it into place. Tap two frames to swap them, then export your collage to save or share it. Projects save automatically in this browser. Tap the project name to save now. Clearing site data removes projects. To install on iPhone, open Safari’s Share menu and choose Add to Home Screen.')
$('#cancel').onclick = () => dialog.close()
dialog.onclick = e => { if (e.target === dialog) dialog.close() }
function options(id, values, initial, change) {
  const row = $(id)
  for (const value of values) {
    const button = document.createElement('button')
    button.textContent = value
    function activate() {
      for (const item of row.children) {
        item.classList.toggle('active',item === button)
        item.setAttribute('aria-pressed',item === button)
      }
    }
    button.onclick = () => { activate(); change(value) }
    row.append(button)
    if (initial === value) activate()
  }
  row.querySelector('.active').click()
}
let customFrames=false,order=[],transforms=[],stickers=[],arranging=false,layoutMode=true
let vertical=false
function sceneAspect(){return vertical?ratio/slides:ratio*slides}
let slides=1, currentSlide=0, zipJob=0
function updateSlides() {
  $('#pages').textContent=slides===1?'1 slide':slides+' slides'
  $('#more').disabled=slides>=10
  $('#fewer').disabled=slides<=1
  $('#slideExport').hidden=slides===1
  currentSlide=0
}
function changeSlides(delta) {
  slides=clamp(slides+delta,1,10)
  updateSlides()
  arrange()
  queueSave()
}
$('#more').onclick=()=>changeSlides(1)
$('#fewer').onclick=()=>changeSlides(-1)
function resizeScene() {
  const aspect=sceneAspect()
  canvas.width=Math.round(2400*Math.min(1,aspect))
  canvas.height=Math.round(2400/Math.max(1,aspect))
  if(typeof syncPickers==="function") queueMicrotask(syncPickers)
  if(typeof fitPanorama==="function") fitPanorama()
}
function slideGuides() {
  if(slides===1) return
  pen.save()
  pen.strokeStyle='#fff'
  pen.shadowBlur=4
  pen.shadowColor='#202031'
  pen.lineWidth=2
  pen.setLineDash([9,6])
  for(let i=1;i<slides;i++){
    const x=overlay.width*i/slides
    const y=overlay.height*i/slides
    pen.beginPath()
    if(vertical){pen.moveTo(0,y);pen.lineTo(overlay.width,y)}
    else {pen.moveTo(x,0);pen.lineTo(x,overlay.height)}
    pen.stroke()
  }
  pen.restore()
}
// The viewport is a single tile, while positions remain in panorama coordinates.
function renderTile(output,width,height,index) {
  const previous=canvas,context=ctx,selection=selected
  output.width=width
  output.height=height
  try {
    canvas={width:vertical?width:width*slides,height:vertical?height*slides:height}
    ctx=output.getContext('2d')
    ctx.save()
    ctx.translate(vertical?0:-index*width,vertical?-index*height:0)
    selected=-1
    fillBackground()
    for(const i of drawOrder()) {
      const b=box(i)
      const margin=Math.hypot(b.width,b.height)
      const pos=vertical?b.top:b.left,span=vertical?height:width
      if(pos+margin*2>=index*span && pos-margin<=(index+1)*span) paint(i,true)
    }
    drawLettering(ctx,canvas.width,canvas.height)
    ctx.restore()
  } finally {canvas=previous;ctx=context;selected=selection}
}
function drawOrder(){ return order.length===frames.length ? order : frames.map((_,i)=>i) }
const viewer=$('#viewer'), strip=$('#strip')
function pageLabel(){
  $('#pageIndex').textContent=(Math.round(vertical?strip.scrollTop/Math.max(1,strip.clientHeight):strip.scrollLeft/Math.max(1,strip.clientWidth))+1)+' / '+slides
}
strip.onscroll=pageLabel
$('#preview').onclick=()=>{
  stopGesture()
  strip.classList.toggle('vertical',vertical)
  strip.replaceChildren()
  for(let i=0;i<slides;i++) {
    const image=document.createElement('canvas')
    renderTile(image,Math.round(720*Math.min(1,ratio)),Math.round(720/Math.max(1,ratio)),i)
    strip.append(image)
  }
  viewer.showModal()
  strip.scrollTop=strip.scrollLeft=0
  pageLabel()
}
$('#prev').onclick=()=>strip.scrollBy({left:vertical?0:-strip.clientWidth,top:vertical?-strip.clientHeight:0,behavior:'smooth'})
$('#next').onclick=()=>strip.scrollBy({left:vertical?0:strip.clientWidth,top:vertical?strip.clientHeight:0,behavior:'smooth'})
$('#closeView').onclick=()=>viewer.close()
viewer.onclose=()=>strip.replaceChildren()
$('#backSlide').onclick=()=>{currentSlide=(currentSlide+slides-1)%slides;prepareExport()}
$('#forwardSlide').onclick=()=>{currentSlide=(currentSlide+1)%slides;prepareExport()}
function slideName(i){return 'pixur-'+String(i+1).padStart(2,'0')+(format==='JPEG'?'.jpg':'.png')}
function saveBlob(blob,name,parent=document.body) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  parent.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('#zipSlides').onclick=async()=>{
  invalidateExport()
  const job=++zipJob, entries=[]
  const zip=$('#zipSlides')
  zip.disabled=true
  const width=Math.round(edge*Math.min(1,ratio)),height=Math.round(edge/Math.max(1,ratio))
  try {
    for(let i=0;i<slides;i++) {
      if(job!==zipJob) return
      details.textContent='Preparing slide '+(i+1)+' of '+slides
      const blob=await new Promise(resolve=>encodeCollage(width,height,format==='JPEG'?'image/jpeg':'image/png',quality.value/100,resolve,i))
      if(!blob) throw Error('No image')
      entries.push([slideName(i),blob])
    }
    if(job!==zipJob) return
    const archive=await pack(entries)
    if(job!==zipJob) return
    readyFile={blob:archive,filename:'pixur-slides.zip'}
    offerPhotos(entries)
    download.hidden=false
    download.disabled=false
    download.textContent='Save ZIP'
    details.textContent=slides+' slides · '+(archive.size/1e6).toFixed(2)+' MB'
  } catch {
    if(job===zipJob) details.textContent='Try a smaller size or save individual slides.'
  } finally { if(job===zipJob) zip.disabled=false }
}

options('#layouts',['Smart','Grid',...basicLayouts,'Feature','Mosaic',...templates],'Smart',v => {layout=v; arrange()})
options('#ratios',['1:1','4:5','9:16','3:2','16:9'],'4:5',v => {
  const [w,h] = v.split(':')
  ratio = w/h
  arrange()
})

let background = 'Solid', direction = 'Diagonal', ink = '#ffffff'
const palette = {
  White:'#ffffff', Ink:'#191724', Cream:'#fff2d9', Rose:'#ffc6d4',
  Sky:'#aad7ff', Mint:'#a5e2ce', Violet:'#8253df', Coral:'#ff795c'
}
const gradients = {
  Sunset:['#ffbd68','#f64687'], Lagoon:['#55e6cc','#205ac7'],
  Dusk:['#28264e','#ad72e9'], Dawn:['#ffe4cc','#eca5d5'],
  Forest:['#124a45','#9dc997'], Ice:['#e9faff','#a0b6ed'],
  Ember:['#1b142d','#ba4654'], Prism:['#7344ff','#ff679b']
}
let solid = palette.White, blend = gradients.Sunset
function swatches(id,choices,current,apply) {
  const row = $(id)
  row.replaceChildren()
  for (const [name,value] of Object.entries(choices)) {
    const button = document.createElement('button')
    button.setAttribute('aria-label',name)
    button.title = name
    button.style.background = Array.isArray(value) ? 'linear-gradient(135deg,'+value.join(',')+')' : value
    function mark(active) {
      button.setAttribute('aria-pressed',active)
      button.classList.toggle('active',active)
    }
    mark(current===value)
    button.onclick = () => {
      for (const other of row.children) {
        other.classList.toggle('active',false)
        other.setAttribute('aria-pressed',false)
      }
      mark(true)
      apply(value)
      draw()
    }
    row.append(button)
  }
}
// Keep type on a separate surface so partial photo repaints never erase it.
const overlay = $('#lettering'), pen = overlay.getContext('2d')
const fonts = {
  Sans:['700','system-ui, sans-serif'], Serif:['bold','Georgia, serif'],
  Italic:['italic','Georgia, serif'], Mono:['500','monospace']
}
function newLayers() {
  const layer = (placeholder,y,size,font) => ({placeholder,y,size,font,x:.5,value:'',color:'#ffffff'})
  return {
    Destination:layer('e.g. Tagaytay',.14,9,'Serif'),
    Date:layer('e.g. 25 December 2026',.26,4,'Mono'),
    Caption:layer('Write a caption',.84,5,'Sans')
  }
}
let layers=newLayers(), active=layers.Destination, editingText=false, textDrag=null
const bounds=new Map()
function renderText() {
  if (slides===1 && !stickers.length && !guides.length && !Object.values(layers).some(item=>item.value.trim())) {
    bounds.clear()
    overlay.hidden=true
    overlay.width=1
    return
  }
  overlay.hidden=false
  const w=canvas.width, h=canvas.height
  if (overlay.width!==w || overlay.height!==h) {
    overlay.width=w
    overlay.height=h
  }
  pen.clearRect(0,0,w,h)
  bounds.clear()
  drawLettering(pen,w,h,bounds)
  slideGuides()
  showGuides()
}
function drawLettering(pen,w,h,hitBoxes) {
  const unit=Math.min(w,h)/100
  for (const item of Object.values(layers)) {
    const str=item.value.trim()
    if (!str) continue
    const [weight,family]=fonts[item.font]
    let size=item.size*unit, lines, width
    // Reflow long captions and shrink exceptionally long unbroken words.
    do {
      pen.font=weight+' '+size+'px '+family
      lines=[]
      let line=''
      for (const word of str.split(/\s+/)) {
        const next=line ? line+' '+word : word
        if (line && pen.measureText(next).width>w*.89) {
          lines.push(line)
          line=word
        } else line=next
      }
      lines.push(line)
      width=Math.max(...lines.map(t=>pen.measureText(t).width))
      if ((width<=w*.89 && lines.length*size*1.3<=h*.85) || size<=4) break
      size*=.9
    } while (true)
    const step=size*1.3, height=step*lines.length
    const dx=width/2+3*unit, dy=height/2+2*unit
    const x=clamp(item.x*w,dx,w-dx), y=clamp(item.y*h,dy,h-dy)
    hitBoxes?.set(item,{x,y,dx,dy})
    pen.textAlign='center'
    pen.textBaseline='middle'
    pen.fillStyle=item.color
    pen.shadowColor='rgba(0,0,0,.65)'
    pen.shadowBlur=size*.14
    pen.shadowOffsetY=size*.045
    if(item.effect==='Plain'||item.effect==='Outline') pen.shadowColor='transparent'
    if(item.effect==='Glow') {pen.shadowColor=item.color;pen.shadowBlur=size*.38}
    lines.forEach((line,i)=>{
      const baseline=y+(i-(lines.length-1)/2)*step
      if(item.effect==='Outline') {
        pen.lineWidth=size*.09
        pen.strokeStyle='#1e1d2a'
        pen.strokeText(line,x,baseline)
      }
      pen.fillText(line,x,baseline)
    })
  }
  pen.shadowColor="transparent"
  stickerDraw(pen,w,h,!!hitBoxes)
}
function chooseLayer(name) {
  textDrag=null
  active=layers[name]
  $('#textEffect').textContent=active.effect||'Shadow'
  $('#words').value=active.value
  $('#words').placeholder=active.placeholder
  $('#words').setAttribute('aria-label',name)
  $('#size').value=active.size
  $('#fonts').replaceChildren()
  options('#fonts',Object.keys(fonts),active.font,v=>{
    active.font=v
    if (photos.length) renderText()
  })
  swatches('#textColors',palette,active.color,v=>active.color=v)
}
options('#kinds',Object.keys(layers),'Destination',chooseLayer)
$('#words').oninput=e=>{ active.value=e.target.value; renderText() }
$('#size').oninput=e=>{ active.size=Number(e.target.value); renderText() }
$('#clearText').onclick=()=>{
  active.value=''
  $('#words').value=''
  renderText()
}
function grabText(e,point) {
  if (textDrag) return
  const items=Object.values(layers)
  const target=[active,...items.slice().reverse()].find(item=>{
    const b=bounds.get(item)
    return b && Math.abs(point.x-b.x)<=b.dx && Math.abs(point.y-b.y)<=b.dy
  })
  if (!target) return
  const b=bounds.get(target)
  if (target!==active) $('#kinds').children[items.indexOf(target)].click()
  canvas.setPointerCapture(e.pointerId)
  textDrag={id:e.pointerId,target,offsetX:b.x-point.x,offsetY:b.y-point.y}
}
function moveText(e) {
  if (textDrag?.id!==e.pointerId) return
  const {target,offsetX,offsetY}=textDrag
  if (!bounds.has(target)) return
  const {dx,dy}=bounds.get(target)
  const p=position(e)
  guides=[]
  target.x=clamp(p.x+offsetX,dx,canvas.width-dx)/canvas.width
  target.y=clamp(p.y+offsetY,dy,canvas.height-dy)/canvas.height
  target.x=snap(target.x,0)
  target.y=snap(target.y,1)
  renderText()
}
let filtering=false, adjustment='Strength', previousGrades=null
function markChoice(id,choice) {
  for (const button of $(id).children) {
    const on=button.textContent===choice
    button.classList.toggle('active',on)
    button.setAttribute('aria-pressed',on)
  }
}
function filterTargets() {
  return selected<0 ? photos : [photos[selected]]
}
function filterControls() {
  if (!filtering || !photos.length) return
  const states=filterTargets().map(grade)
  const state=states[0]
  const mixed=key=>states.some(s=>s[key]!==state[key])
  markChoice('#presets',mixed('preset')?null:state.preset)
  const range=$('#amount')
  range.min=adjustment==='Strength'?0:-100
  range.value=state[adjustment]
  range.setAttribute('aria-label',adjustment)
  $('#amountValue').textContent=mixed(adjustment)?'—':range.value
  $('#undoGrade').hidden=!previousGrades
  $('#copyGrade').hidden=selected<0
  $('#resetGrade').textContent=selected<0?'Reset all':'Reset photo'
  $('#hint').textContent=selected<0?'All photos · Tap a photo to edit it alone'
    :'Photo '+(selected+1)+' · Tap again or outside for all'
}
function discardUndo() {
  previousGrades=null
  $('#undoGrade').hidden=true
}
options('#presets',Object.keys(looks),'Original',preset=>{
  if (!filtering || !photos.length) return
  discardUndo()
  for(const photo of filterTargets()) Object.assign(grade(photo),{preset,Strength:100})
  $('#adjustments').children[0].click()
  draw()
})
options('#adjustments',adjustments,'Strength',name=>{
  adjustment=name
  filterControls()
})
$('#amount').oninput=e=>{
  if (!filtering) return
  discardUndo()
  for(const photo of filterTargets()) grade(photo)[adjustment]=Number(e.target.value)
  $('#amountValue').textContent=e.target.value
  refresh()
}
$('#amount').onchange=()=>{
  stopGesture()
  draw()
}
$('#resetGrade').onclick=()=>{
  discardUndo()
  for(const photo of filterTargets()) grades.delete(photo)
  draw()
}
$('#copyGrade').onclick=()=>{
  if(selected<0) return
  if (!previousGrades) previousGrades=new Map(photos.map(p=>[p,{...grade(p)}]))
  const state=grade(photos[selected])
  for(const p of photos) grades.set(p,{...state})
  draw()
}
$('#undoGrade').onclick=()=>{
  if (!previousGrades) return
  for(const [photo,state] of previousGrades) grades.set(photo,state)
  discardUndo()
  draw()
}
options('#tabs',['Layout','Background','Frame','Text','Filters','Arrange'],'Layout',tab=>{
  arranging=tab==='Arrange'
  layoutMode=tab==='Layout'
  filtering=tab==='Filters'
  editingText=tab==='Text'
  if(photos.length) {
    const tabs=$('#tabs')
    const btn=tabs.querySelector('.active')
    if (btn && btn.offsetLeft!==undefined) {
      const start=btn.getBoundingClientRect().left-tabs.getBoundingClientRect().left
      if(start<0 || start+btn.offsetWidth>tabs.clientWidth) tabs.scrollLeft+=start-8
    }
  }
  if (photos.length) { stopGesture(); select(arranging ? Math.max(0,selected) : filtering ? selected : -1);renderText() }
  for (const name of ['Layout','Background','Frame','Text','Filters','Arrange']) {
    $('#'+name.toLowerCase()+'Panel').hidden = tab!==name
  }
})
options('#directions',['Diagonal','Vertical','Horizontal'],'Diagonal',v=>{
  direction=v
  if (photos.length) draw()
})
options('#backgrounds',['Solid','Gradient','Blur'],'Solid',v=>{
  background=v
  $('#colors').hidden = v==='Blur'
  $('#directions').hidden = v!=='Gradient'
  $('#backgroundNote').hidden = v==='Gradient'
  $('#backgroundNote').textContent = v==='Blur' ? 'Uses the first photo. Increase spacing in Frame to reveal more.' : 'Adjust spacing in Frame to reveal the background.'
  if (v==='Solid') swatches('#colors',palette,solid,c=>solid=c)
  if (v==='Gradient') swatches('#colors',gradients,blend,c=>blend=c)
  if (photos.length) draw()
})
swatches('#inks',palette,ink,c=>{
  ink=c
  if (!Number($('#border').value)) $('#border').value=3
})
let redrawId
for (const id of ['#gap','#border','#corners']) {
  $(id).oninput = () => {
    cancelAnimationFrame(redrawId)
    redrawId=requestAnimationFrame(()=>{if (photos.length) draw()})
  }
}

// Downsample and smooth the first photo without relying on Canvas filter support.
let backdrop
function blurredPhoto() {
  const p=photos[0]
  if (backdrop?.photo===p && backdrop.ratio===sceneAspect()) return backdrop.image
  const image=document.createElement('canvas')
  image.width=Math.round(20*Math.min(1,sceneAspect()))
  image.height=Math.max(2,Math.round(20/Math.max(1,sceneAspect())))
  const c=image.getContext('2d'), w=image.width, h=image.height
  const scale=Math.max(w/p.width,h/p.height)
  c.fillStyle='#fff'
  c.fillRect(0,0,w,h)
  c.drawImage(p,(w-p.width*scale)/2,(h-p.height*scale)/2,p.width*scale,p.height*scale)
  const pixels=c.getImageData(0,0,w,h)
  for (let pass=0;pass<3;pass++) {
    const data=pixels.data.slice()
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) for(let k=0;k<3;k++) {
      let sum=0
      for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++)
        sum+=data[4*(clamp(y+j,0,h-1)*w+clamp(x+i,0,w-1))+k]
      pixels.data[4*(y*w+x)+k]=sum/9
    }
  }
  c.putImageData(pixels,0,0)
  backdrop={photo:p,ratio:sceneAspect(),image}
  return image
}
function fillBackground() {
  const {width:w,height:h}=canvas
  if (background==='Blur') {
    ctx.drawImage(blurredPhoto(),0,0,w,h)
    return
  }
  ctx.fillStyle=solid
  if (background==='Gradient') {
    const g=ctx.createLinearGradient(0,0,direction==='Vertical'?0:w,direction==='Horizontal'?0:h)
    g.addColorStop(0,blend[0])
    g.addColorStop(1,blend[1])
    ctx.fillStyle=g
  }
  ctx.fillRect(0,0,w,h)
}


// Decode one at a time and bound the working set on mobile.
async function decode(file, limit) {
  // Decode serially and release the full-resolution image after downsampling.
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding="async"
    img.src = url
    await img.decode()
    const scale = Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight))
    const photo = document.createElement('canvas')
    photo.width = Math.max(1,Math.round(img.naturalWidth*scale))
    photo.height = Math.max(1,Math.round(img.naturalHeight*scale))
    photo.getContext('2d').drawImage(img,0,0,photo.width,photo.height)
    img.removeAttribute('src')
    sources.set(photo,{file,limit})
    return photo
  } finally { URL.revokeObjectURL(url) }
}
$('#choose').onclick = $('#add').onclick = () => picker.click()
picker.onchange = async () => {
  const list = Array.from(picker.files)
  picker.value = ''
  if (!list.length) return
  if (!photos.length) rememberScroll()
  const total = photos.length + list.length
  if (total > 20) {
    const excess=total-20
    const count=photos.length
      ? `You already have ${photos.length} and selected ${list.length} more.`
      : `You selected ${total} photos.`
    return ask('20 photos maximum',`${count} Choose ${excess} fewer ${excess===1?'photo':'photos'} and try again. No photos were added.`)
  }
  if (total < 2) return toast('Choose at least 2 photos')
  $('main').inert = true
  const batch = []
  for (const file of list) {
    toast('Opening photo '+(list.indexOf(file)+1)+' of '+list.length,60000)
    try { batch.push(await decode(file,total <= 6 ? 1920 : total<=12 ? 1440 : 1024)) } catch {}
  }
  $('main').inert = false
  $('output').hidden = true
  if (photos.length + batch.length < 2) return toast('Choose at least two readable photos')
  if (batch.length !== list.length) toast('Some photos could not open. Try JPEG or PNG.')
  if (!photos.length) {
    beginProject()
    window.scrollTo(0,0)
  }
  discardUndo()
  photos.push(...batch)
  $('#editor').hidden = false
  $('#welcome').hidden = true
  $('#add').disabled = photos.length === 20
  arrange()
  queueSave(0)
}

// Partition horizontal or vertical strips, weighting by natural aspect for Mosaic.
function strips(images, rows, vertical, weighted, start=0) {
  const groups = []
  let index = 0
  for (let i=0;i<rows;i++) {
    const count = Math.ceil((images.length-index)/(rows-i))
    const widths = images.slice(index,index+count).map(p =>
      weighted ? Math.min(2,Math.max(.5,vertical?p.height/p.width:p.width/p.height)) : 1)
    groups.push({widths,size:1/widths.reduce((a,b)=>a+b)})
    index += count
  }
  const sum = groups.reduce((a,g)=>a+g.size,0)
  let y = start
  return groups.flatMap(({widths,size}) => {
    const height = size/sum*(1-start)
    let x = 0
    const cells = widths.map(value => {
      const width = value*size
      const box = vertical ? [y,x,height,width] : [x,y,width,height]
      x += width
      return box
    })
    y += height
    return cells
  })
}
function arrange() {
  if (photos.length) stopGesture()
  selected = photos.length && arranging ? Math.max(0,selected) : -1
  if (!photos.length) return
  resetArrange()
  stars()
  const n = photos.length
  resizeScene()
  const aspect=sceneAspect()
  if(basicLayouts.includes(layout)) { frames=basicGrid(layout,n); draw(); return }
  if(n===1) {frames=[[0,0,1,1]]; draw(); return}
  if (slides>1 && layout==='Smart') {
    // Offset internal seams in alternating rows to carry images across swipes.
    const rows=Math.min(n,4,Math.max(1,Math.round(Math.sqrt(vertical?n*aspect:n/aspect))))
    frames=[]
    for(let r=0;r<rows;r++) {
      const count=Math.floor(n/rows)+(r<n%rows?1:0)
      const edge=i=>i===0||i===count?i/count:(i+(r%2?-.21:.21))/count
      for(let k=0;k<count;k++) frames.push(vertical?[r/rows,edge(k),1/rows,edge(k+1)-edge(k)]:[edge(k),r/rows,edge(k+1)-edge(k),1/rows])
    }
    draw()
    return
  }
  if (templates.includes(layout)) {
    frames=compose(layout,photos,aspect)
    draw()
    return
  }
  let best = Infinity
  for (const vertical of [false,true]) {
    for (const mode of layout==='Smart'?['Grid','Mosaic','Feature']:[layout]) {
      const hero = mode==='Feature'
      const rest = hero ? photos.slice(1) : photos
      const start = hero ? Math.max(.25,Math.min(.56,1/Math.sqrt(n))) : 0
      for(let rows=1;rows<=Math.min(8,rest.length);rows++) {
        const boxes = strips(rest,rows,vertical,mode==='Mosaic',start)
        if(hero) boxes.unshift(vertical?[0,0,start,1]:[0,0,1,start])
        if (boxes.some(([, ,w,h]) => Math.min(w,h)<.085)) continue
        let score = 0
        boxes.forEach(([x,y,w,h],i) => {
          const p = photos[i]
          const crop = Math.abs(Math.log(w*aspect/h*p.height/p.width))
          score += crop + .32*Math.abs(Math.log(w*h*n)) + 30*Math.max(0,.1-Math.min(w,h))
        })
        if(score<best) { best=score; frames=boxes }
      }
    }
  }
  draw()
}
// Store the focal point in source coordinates so edits travel with the photo.
const edits = new WeakMap()
const clamp = (n,min,max) => Math.max(min,Math.min(max,n))
function edit(photo) {
  if (!edits.has(photo)) edits.set(photo,{x:.5,y:.5,z:1})
  return edits.get(photo)
}
function gridSpacing(){
  return diagonalSpacing(frames,canvas.width,canvas.height,Number($('#gap').value)*Math.min(canvas.width,canvas.height)/500)
}
function box(i) {
  const [x,y,w,h] = frames[i]
  if(diagonal(layout)) return diagonalBox(frames[i],canvas.width,canvas.height,gridSpacing(),layout===basicLayouts[3])
  const gap = Math.min(Math.floor(Math.min(w*canvas.width,h*canvas.height)*.45),Math.round(Number($('#gap').value)*Math.min(canvas.width,canvas.height)/500))
  const left = Math.round(x*(canvas.width-gap))+gap
  const top = Math.round(y*(canvas.height-gap))+gap
  const cell = {
    left, top,
    width: Math.round((x+w)*(canvas.width-gap))-left,
    height: Math.round((y+h)*(canvas.height-gap))-top
  }
  return templates.includes(layout) ? mount(layout,i,cell) : cell
}
function source(i,z=edit(photos[i]).z) {
  const p = photos[i], b = box(i), state = edit(p)
  const scale = Math.max(b.width/p.width,b.height/p.height)*z
  const w = Math.min(1,b.width/scale/p.width)
  const h = Math.min(1,b.height/scale/p.height)
  return {w,h,x:clamp(state.x-w/2,0,1-w),y:clamp(state.y-h/2,0,1-h)}
}
function paint(i,full=false,preview=false) {
  if((customFrames || diagonal(layout)) && !full) { draw(); return }
  const p=photos[i], b=box(i), s=source(i)
  const {left:x,top:y,width:w,height:h}=b
  const short=Math.min(w,h)
  const radius=short*Number($('#corners').value)/100
  const border=Math.min(short/5,Number($('#border').value)*Math.min(canvas.width,canvas.height)/500)
  ctx.save()
  if (!full) {
    const area=b.cell||b
    ctx.beginPath()
    ctx.rect(area.left,area.top,area.width,area.height)
    ctx.clip()
    fillBackground()
  }
  const t=transforms[i]
  if (t?.turn) {
    const cx=x+w/2,cy=y+h/2
    ctx.translate(cx,cy)
    ctx.rotate(t.turn*Math.PI/180)
    ctx.translate(-cx,-cy)
  }
  if (b.cell) decorate(ctx,layout,b)
  ctx.save()
  ctx.beginPath()
  if (b.polygon) traceBand(ctx,b.polygon,radius)
  else if (radius) ctx.roundRect(x,y,w,h,radius)
  else ctx.rect(x,y,w,h)
  ctx.clip()
  ctx.save()
  if(t?.flipX||t?.flipY) {
    ctx.translate(x+w/2,y+h/2)
    ctx.scale(t.flipX?-1:1,t.flipY?-1:1)
    ctx.translate(-x-w/2,-y-h/2)
  }
  drawPhoto(ctx,p,s,b,preview||!!dragging||!!dividerDrag)
  ctx.restore()
  if (border) {
    ctx.lineWidth=2*border
    ctx.strokeStyle=ink
    ctx.stroke()
  }
  if (selected===i) {
    ctx.lineWidth=2*Math.max(5,Math.round(canvas.width/160))
    ctx.strokeStyle='#8044ff'
    ctx.stroke()
  }
  ctx.restore()
  if (layout==='Scrapbook') tape(ctx,b,i)
  ctx.restore()
}
function controls() {
  syncAngle()
  requestDividers()
  $('#deletePhoto').disabled=photos.length<2
  $('#crop').hidden = filtering || arranging || selected<0
  if(arranging) { studioPanel(); $('#hint').textContent='Drag photos to move · Choose a layout to reset'; return }
  if (filtering) return filterControls()
  $('#hint').textContent = editingText ? 'Drag text to position it · Clear removes the selected text' : selected<0 ? 'Tap to edit · Hold to swap · Drag handles to resize'
    : 'Tap another photo to swap · Done to finish'
  if (selected>=0) $('#zoom').value = edit(photos[selected]).z
}
function draw(quick=false) {
  fillBackground()
  drawOrder().forEach(i=>paint(i,true,quick===true))
  renderText()
  controls()
}
const touches = new Map()
let gesture, pending = 0
function stopGesture() {
  cancelGridGestures()
  textDrag=null
  dragging=null
  guides=[]
  touches.clear()
  gesture = null
  cancelAnimationFrame(pending)
  pending = 0
}
function refresh() {
  if (!pending) pending = requestAnimationFrame(()=>{
    pending = 0
    if (filtering && selected<0) return draw(true)
    if (selected>=0) {
      paint(selected,false,filtering)
      $('#zoom').value = edit(photos[selected]).z
    }
  })
}
function position(e) {
  const r = canvas.getBoundingClientRect()
  return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}
}
function measure() {
  const [a,b=a] = touches.values()
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
}
function framePoint(point,b,i) {
  const t=transforms[i]
  if(t?.turn) point=localPoint(point,{cx:b.left+b.width/2,cy:b.top+b.height/2,tilt:t.turn*Math.PI/180})
  const p=localPoint(point,b)
  return {...p,x:t?.flipX?2*b.left+b.width-p.x:p.x,y:t?.flipY?2*b.top+b.height-p.y:p.y}
}
function begin(i,tap) {
  const b = box(i), s = source(i), m = framePoint(measure(),b,i)
  gesture = {i,tap,b,m,z:edit(photos[i]).z,
    anchorX:s.x+(m.x-b.left)*s.w/b.width,
    anchorY:s.y+(m.y-b.top)*s.h/b.height}
}
function select(i) {
  const old = selected
  selected = i
  if(customFrames) return draw()
  if (old>=0 && old!==i) paint(old)
  if (i>=0) paint(i)
  controls()
}
$('#workArea').addEventListener('pointerdown',e=>{
  if(filtering && selected>=0 && e.button===0 && e.target!==canvas && !e.target.closest('#panTools')) select(-1)
})
canvas.onpointerdown = e => {
  if (e.button!==0 || touches.size>=2) return
  const point = position(e)
  if (dividerDrag || swapDrag) return
  if (editingText) return grabText(e,point)
  const i = gesture ? gesture.i : hitPhoto(point)
  if (filtering) return select(i===selected ? -1 : i??-1)
  if (i===undefined) return
  if(arranging) return startMove(e,point,i)
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId,point)
  begin(i,touches.size===1)
  armSwap(e,i)
  if (touches.size===2) select(i)
}
canvas.onpointermove = e => {
  if(moveSwap(e)) return
  if(arranging) return moveLayer(e)
  if (editingText) return moveText(e)
  if (!touches.has(e.pointerId)) return
  touches.set(e.pointerId,position(e))
  const {i,b,m,z,anchorX,anchorY} = gesture
  const now = framePoint(measure(),b,i)
  if (gesture.tap) {
    if (Math.hypot(now.x-m.x,now.y-m.y)<5*canvas.width/canvas.getBoundingClientRect().width) return
    gesture.tap = false
    select(i)
  }
  const state = edit(photos[i])
  state.z = clamp(z*now.d/m.d,1,5)
  const {w,h} = source(i)
  state.x = clamp(anchorX+(.5-(now.x-b.left)/b.width)*w,w/2,1-w/2)
  state.y = clamp(anchorY+(.5-(now.y-b.top)/b.height)*h,h/2,1-h/2)
  refresh()
}
canvas.onpointerup = e => {
  if(endSwap(e,false)) return
  finishMove(e)
  if (textDrag?.id===e.pointerId) textDrag=null
  if (!touches.delete(e.pointerId)) return
  const {i,tap} = gesture
  if (touches.size) return begin(i,false)
  gesture = null
  if (!tap) return
  if (selected<0) select(i)
  else {
    swapPhotos(selected,i)
  }
}
canvas.onpointercancel = canvas.onlostpointercapture = e => {
  if(endSwap(e,true)) return
  finishMove(e)
  if (textDrag?.id===e.pointerId) textDrag=null
  if (touches.has(e.pointerId)) { stopGesture(); draw() }
}
$('#zoom').oninput = e => {
  if (selected<0) return
  stopGesture()
  const state = edit(photos[selected])
  state.z = Number(e.target.value)
  const s = source(selected)
  state.x = s.x+s.w/2
  state.y = s.y+s.h/2
  refresh()
}
$('#center').onclick = () => {
  stopGesture()
  if (selected>=0) edits.delete(photos[selected])
  refresh()
}
$('#done').onclick = () => { stopGesture(); select(-1) }
// Render from the working photos at the requested size. Reuse the surface to
// avoid allocating another full-size canvas on memory-constrained phones.
function encodeCollage(width,height,mime,quality,complete,index=currentSlide) {
  stopGesture()
  const output=document.createElement('canvas')
  try {
    renderTile(output,width,height,index)
    output.toBlob(complete,mime,quality)
  } finally { output.width=1 }
}

const exportPanel=$('#exportPanel'), quality=$('#quality')
const download=$('#download'), share=$('#share'), details=$('#details')
let edge=2400, generation=0, exportTimer, readyFile=null
function invalidateExport() {
  generation++
  zipJob++
  $('#zipSlides').disabled=false
  download.hidden=true
  clearImages()
  $('#slideNumber').textContent='Slide '+(currentSlide+1)+' of '+slides
  clearTimeout(exportTimer)
  readyFile=null
  download.disabled=true
  share.hidden=true
  $('#shareNote').textContent=''
}
function prepareExport() {
  if (!exportPanel.open) return
  invalidateExport()
  const token=generation
  const width=Math.round(edge*Math.min(1,ratio))
  const height=Math.round(edge/Math.max(1,ratio))
  const dimensions=width+' × '+height+' px'
  const jpg=format==='JPEG'
  const mime=jpg?'image/jpeg':'image/png'
  const filename=slides>1?slideName(currentSlide):'pixur-'+Date.now()+(jpg?'.jpg':'.png')
  details.textContent=dimensions+' · Preparing…'
  const fail=()=>{
    if(token===generation) details.textContent='Could not prepare this image. Try a smaller size or another format.'
  }
  function finish(blob) {
    if(token!==generation || !exportPanel.open) return
    if(!blob?.size || blob.type!==mime) return fail()
    const size=blob.size<1000000 ? Math.ceil(blob.size/1000)+' KB' : (blob.size/1000000).toFixed(2)+' MB'
    details.textContent=dimensions+' · '+size
    readyFile={blob,filename}
    offerPhotos([[filename,blob]])
  }
  exportTimer=setTimeout(()=>{
    try { encodeCollage(width,height,mime,Number(quality.value)/100,finish) }
    catch { fail() }
  },180)
}
options('#formats',['JPEG','PNG'],'JPEG',v=>{
  format=v
  $('#jpegSettings').hidden=v!=='JPEG'
  prepareExport()
})
options('#sizes',['1080 px','2400 px','3840 px'],'2400 px',v=>{
  edge=parseInt(v,10)
  prepareExport()
})
quality.oninput=()=>{
  $('#percent').textContent=quality.value+'%'
  prepareExport()
}
$('#save').onclick=()=>{
  stopGesture()
  exportPanel.showModal()
  prepareExport()
}
$('#dismiss').onclick=()=>exportPanel.close()
exportPanel.onclick=e=>{
  if(e.target!==exportPanel) return
  const r=exportPanel.getBoundingClientRect()
  if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) exportPanel.close()
}
exportPanel.onclose=()=>{ if(!exportPanel.open) invalidateExport() }
download.onclick=()=>{
  if (readyFile?.blob.type!=="application/zip") return
  saveBlob(readyFile.blob,readyFile.filename,exportPanel)
  exportPanel.close()
  ask('Done','ZIP download started.')
}
share.onclick=async()=>{
  const item=readyFile
  if (!item?.files) return
  share.disabled=true
  try {
    // Call directly from the tap to preserve browser user activation.
    await navigator.share({files:item.files})
    if(item===readyFile && exportPanel.open) {
      exportPanel.close()
      ask('Done',item.files.length===1?'Image handed to your device.':'Images handed to your device.')
    }
  } catch(error) {
    if (item===readyFile && error.name!=='AbortError')
      showImages(item.files)
  } finally {
    if(item===readyFile) share.disabled=false
  }
}
// Keep image files out of the download path. Only explicit ZIP actions use it.
const previewURLs=[]
function clearImages(){
  const host=$('#imageFallback')
  host.hidden=true
  host.replaceChildren()
  for(const url of previewURLs.splice(0)) URL.revokeObjectURL(url)
}
function showImages(blobs) {
  clearImages()
  const host=$('#imageFallback')
  for(const blob of blobs){
    const img=document.createElement('img')
    img.alt='Pixur export '+(previewURLs.length+1)
    img.loading='lazy'
    img.src=URL.createObjectURL(blob)
    previewURLs.push(img.src)
    host.append(img)
  }
  host.hidden=false
  $('#shareNote').textContent='Press and hold an image for device options. If your gallery is unavailable, try opening Pixur in Safari or Chrome.'
}
function offerPhotos(entries) {
  const android=/Android/i.test(navigator.userAgent)
  const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
  try {
    const files=entries.map(([name,blob])=>new File([blob],name,{type:blob.type}))
    if(navigator.share && navigator.canShare?.({files})){
      readyFile.files=files
      share.disabled=false
      share.hidden=false
      share.textContent=apple?'Save to Photos':android?'Share to Gallery':'Share image'+(files.length>1?'s':'')
      $('#shareNote').textContent=apple?'Choose Save Image in the share sheet.':android?'Choose Photos or a gallery app if available.':'Choose a destination in the share sheet.'
      return
    }
  } catch {}
  showImages(entries.map(entry=>entry[1]))
}

if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline mode unavailable'))
