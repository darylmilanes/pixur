'use strict'
const $ = s => document.querySelector(s)
const canvas = $('#art'), ctx = canvas.getContext('2d')
const picker = $('#files'), dialog = $('dialog')
let photos = [], frames = [], selected = -1, layout = 'Smart', ratio = 4/5, format = 'JPEG', timer
function toast(message, duration=3000) {
  clearTimeout(timer)
  $('output').textContent = message
  $('output').hidden = false
  timer = setTimeout(() => $('output').hidden = true, duration)
}
function ask(title, message, action) {
  $('h2').textContent = title
  $('dialog p').textContent = message
  $('#cancel').hidden = !action
  $('#ok').textContent = action ? 'Start over' : 'Done'
  $('#ok').onclick = () => { dialog.close(); action?.() }
  dialog.showModal()
}
$('#info').onclick = () => ask('pixur · v1.1','Choose 2–20 photos. Smart compares layouts to reduce cropping. Drag to position a photo. Pinch or use Zoom to crop. Tap two frames to swap them, then save your collage before leaving. Photos stay on this device. To install on iPhone, open Safari’s Share menu and choose Add to Home Screen.')
$('#cancel').onclick = () => dialog.close()
dialog.onclick = e => { if (e.target === dialog) dialog.close() }
$('#reset').onclick = () => ask('Start over?', 'This clears the current collage. Your original photos stay untouched.', () => {
  stopGesture()
  photos = []
  selected = -1
  canvas.width = 1
  $('#editor').hidden = true
  $('#welcome').hidden = false
})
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
options('#layouts',['Smart','Grid','Feature','Mosaic'],'Smart',v => {layout=v; arrange()})
options('#ratios',['1:1','4:5','9:16','3:2','16:9'],'4:5',v => {
  const [w,h] = v.split(':')
  ratio = w/h
  arrange()
})
options('#formats',['JPEG','PNG'],'JPEG',v => format=v)
$('#gap').oninput = () => draw()

// Decode one at a time and bound the working set on mobile.
async function decode(file, limit) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight))
    const photo = document.createElement('canvas')
    photo.width = Math.max(1,Math.round(img.naturalWidth*scale))
    photo.height = Math.max(1,Math.round(img.naturalHeight*scale))
    photo.getContext('2d').drawImage(img,0,0,photo.width,photo.height)
    return photo
  } finally { URL.revokeObjectURL(url) }
}
$('#choose').onclick = $('#add').onclick = () => picker.click()
picker.onchange = async () => {
  const list = Array.from(picker.files)
  picker.value = ''
  if (!list.length) return
  const total = photos.length + list.length
  if (total < 2 || total > 20) return toast('Choose 2–20 photos in total')
  $('main').inert = true
  const batch = []
  for (const file of list) {
    toast('Opening photo '+(list.indexOf(file)+1)+' of '+list.length,60000)
    try { batch.push(await decode(file,total <= 6 ? 1920 : 1280)) } catch {}
  }
  $('main').inert = false
  $('output').hidden = true
  if (photos.length + batch.length < 2) return toast('Choose at least two readable photos')
  if (batch.length !== list.length) toast('Some photos could not open. Try JPEG or PNG.')
  photos.push(...batch)
  $('#editor').hidden = false
  $('#welcome').hidden = true
  $('#add').disabled = photos.length === 20
  $('#count').textContent = photos.length+' photos'
  arrange()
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
  selected = -1
  if (!photos.length) return
  const n = photos.length
  canvas.width = Math.round(2400*Math.min(1,ratio))
  canvas.height = Math.round(2400/Math.max(1,ratio))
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
          const crop = Math.abs(Math.log(w*ratio/h*p.height/p.width))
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
function box(i) {
  const [x,y,w,h] = frames[i]
  const gap = Math.round(Number($('#gap').value)*Math.min(canvas.width,canvas.height)/500)
  const left = Math.round(x*(canvas.width-gap))+gap
  const top = Math.round(y*(canvas.height-gap))+gap
  return {
    left, top,
    width: Math.round((x+w)*(canvas.width-gap))-left,
    height: Math.round((y+h)*(canvas.height-gap))-top
  }
}
function source(i,z=edit(photos[i]).z) {
  const p = photos[i], b = box(i), state = edit(p)
  const scale = Math.max(b.width/p.width,b.height/p.height)*z
  const w = Math.min(1,b.width/scale/p.width)
  const h = Math.min(1,b.height/scale/p.height)
  return {w,h,x:clamp(state.x-w/2,0,1-w),y:clamp(state.y-h/2,0,1-h)}
}
function paint(i) {
  const p = photos[i], b = box(i), s = source(i)
  ctx.drawImage(p,s.x*p.width,s.y*p.height,s.w*p.width,s.h*p.height,
    b.left,b.top,b.width,b.height)
  if (selected===i) {
    ctx.lineWidth = Math.max(5,Math.round(canvas.width/160))
    const d = ctx.lineWidth/2
    ctx.strokeStyle = '#8044ff'
    ctx.strokeRect(b.left+d,b.top+d,b.width-2*d,b.height-2*d)
  }
}
function controls() {
  $('#crop').hidden = selected<0
  $('#hint').textContent = selected<0 ? 'Drag to position · Pinch to zoom · Tap to select'
    : 'Tap another photo to swap · Done to finish'
  if (selected>=0) $('#zoom').value = edit(photos[selected]).z
}
function draw() {
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  frames.forEach((_,i)=>paint(i))
  controls()
}
const touches = new Map()
let gesture, pending = 0
function stopGesture() {
  touches.clear()
  gesture = null
  cancelAnimationFrame(pending)
  pending = 0
}
function refresh() {
  if (!pending) pending = requestAnimationFrame(()=>{
    pending = 0
    if (selected>=0) {
      paint(selected)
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
function begin(i,tap) {
  const b = box(i), s = source(i), m = measure()
  gesture = {i,tap,b,m,z:edit(photos[i]).z,
    anchorX:s.x+(m.x-b.left)*s.w/b.width,
    anchorY:s.y+(m.y-b.top)*s.h/b.height}
}
function select(i) {
  const old = selected
  selected = i
  if (old>=0 && old!==i) paint(old)
  if (i>=0) paint(i)
  controls()
}
canvas.onpointerdown = e => {
  if (e.button!==0 || touches.size>=2) return
  const point = position(e)
  const i = gesture ? gesture.i : frames.findIndex((_,j)=>{
    const b = box(j)
    return point.x>=b.left && point.x<b.left+b.width && point.y>=b.top && point.y<b.top+b.height
  })
  if (i<0) return
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId,point)
  begin(i,touches.size===1)
  if (touches.size===2) select(i)
}
canvas.onpointermove = e => {
  if (!touches.has(e.pointerId)) return
  touches.set(e.pointerId,position(e))
  const {i,b,m,z,anchorX,anchorY} = gesture
  const now = measure()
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
  if (!touches.delete(e.pointerId)) return
  const {i,tap} = gesture
  if (touches.size) return begin(i,false)
  gesture = null
  if (!tap) return
  if (selected<0) select(i)
  else {
    const other = selected
    selected = -1
    const temp = photos[other]
    photos[other] = photos[i]
    photos[i] = temp
    paint(i)
    paint(other)
    controls()
  }
}
canvas.onpointercancel = canvas.onlostpointercapture = e => {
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
$('#save').onclick = () => {
  stopGesture()
  selected=-1
  draw()
  const jpg = format==='JPEG'
  canvas.toBlob(blob => {
    if(!blob) return toast('Could not export. Try another format.')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'pixur-'+Date.now()+(jpg?'.jpg':'.png')
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  },jpg?'image/jpeg':'image/png',.94)
}
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline mode unavailable'))
