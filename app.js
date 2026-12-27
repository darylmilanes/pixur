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
$('#info').onclick = () => ask('pixur · v1.0','Choose 2–20 photos. Smart compares layouts to reduce cropping. Tap two frames to swap them, then save your collage before leaving. Photos stay on this device. To install on iPhone, open Safari’s Share menu and choose Add to Home Screen.')
$('#cancel').onclick = () => dialog.close()
dialog.onclick = e => { if (e.target === dialog) dialog.close() }
$('#reset').onclick = () => ask('Start over?', 'This clears the current collage. Your original photos stay untouched.', () => {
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
function draw() {
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  const gap = Number($('#gap').value)*Math.min(canvas.width,canvas.height)/500
  frames.forEach(([x,y,w,h],i) => {
    const p = photos[i]
    const X = Math.round(x*(canvas.width-gap))+gap
    const Y = Math.round(y*(canvas.height-gap))+gap
    const W = Math.round((x+w)*(canvas.width-gap))-X
    const H = Math.round((y+h)*(canvas.height-gap))-Y
    const scale = Math.max(W/p.width,H/p.height)
    ctx.drawImage(p,(p.width-W/scale)/2,(p.height-H/scale)/2,W/scale,H/scale,X,Y,W,H)
    if(i===selected) {
      ctx.strokeStyle='#8044ff'
      ctx.lineWidth=15
      ctx.strokeRect(X+8,Y+8,W-16,H-16)
    }
  })
  $('#hint').textContent = selected<0?'Tap two photos to swap them':'Tap another photo to swap, or tap again to cancel'
}
canvas.onclick = e => {
  const rect = canvas.getBoundingClientRect()
  const x = (e.clientX-rect.left)/rect.width, y = (e.clientY-rect.top)/rect.height
  const i = frames.findIndex(([a,b,w,h])=>x>=a && x<=a+w && y>=b && y<=b+h)
  if(i<0) return
  if(selected<0) selected=i
  else {
    ;[photos[selected],photos[i]]=[photos[i],photos[selected]]
    selected=-1
  }
  draw()
}
$('#save').onclick = () => {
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
