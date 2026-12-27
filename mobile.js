'use strict'
function actionIcon(id,name,label,visible=false){
  const button=$('#'+id)
  button.setAttribute('aria-label',label)
  button.replaceChildren(glyph(name))
  if(visible) button.append(label)
}
for(const [id,name,label] of [
 ['fewer','minus','Remove slide'],['more','plus','Add slide'],['backSlide','left','Previous slide'],
 ['forwardSlide','right','Next slide'],['layerPrev','left','Previous photo'],['layerNext','right','Next photo'],
 ['dismiss','close','Close export'],['prev','left','Previous slide'],['next','right','Next slide'],
 ['add','plus','Add photos'],['reset','left','My projects']
]) actionIcon(id,name,label)
for(const [id,name,label] of [['flipX','flipX','Flip X'],['flipY','flipY','Flip Y'],['quarter','rotate','90°'],
 ['preview','view','Preview'],['save','export','Export'],['choose','plus','Choose photos']]) actionIcon(id,name,label,true)
for(const icon of document.querySelectorAll('svg')) icon.setAttribute('aria-hidden','true')

options('#orientation',['Vertical','Horizontal'],'Vertical',value=>{
  if(!photos.length) return
  const portrait=value==='Vertical'
  if(ratio!==1 && portrait===(ratio<1)) return
  ratio=ratio===1?(portrait ? 0.8 : 1.25):1/ratio
  const match=Array.from($('#ratios').children).find(button=>{
    const [a,b]=button.textContent.split(':')
    return Math.abs(a/b-ratio)<1e-8
  })
  markChoice('#ratios',match?.textContent)
  // Preserve user-positioned frames while changing slide dimensions.
  if(customFrames){resizeScene();draw()} else arrange()
  queueSave()
})
options('#axis',['Horizontal','Vertical'],'Horizontal',value=>{
  if(!photos.length || vertical===(value==='Vertical')) return
  vertical=value==='Vertical'
  pan.value=0
  fitAll=false
  arrange()
  queueSave()
})
const choices=$('#choices'),pickers=new Map()
let opener=null
function closeChoices(){
  if(opener) opener.setAttribute('aria-expanded','false')
  opener=null
  choices.hidden=true
  choices.replaceChildren()
}
function syncPicker(id){
  const {source,button,value}=pickers.get(id)
  button.hidden=source.hidden||id==='axis'&&slides===1
  const selectedButton=source.querySelector('.active')
  value.textContent=selectedButton?.textContent||(id==='presets'?'Mixed':'Choose')
  if(id==='orientation') value.textContent=ratio===1?'Square':ratio<1?'Vertical':'Horizontal'
  if(id==='axis') value.textContent=vertical?'Vertical':'Horizontal'
  if(id==='ratios'&&!selectedButton) value.textContent=Number(ratio.toFixed(3))+' : 1'
}
function syncPickers(){
  for(const id of pickers.keys()) syncPicker(id)
}
function showChoices(id){
  const {button,source}=pickers.get(id)
  if(opener===button) return closeChoices()
  closeChoices()
  opener=button
  button.setAttribute('aria-expanded','true')
  const options=Array.from(source.children)
  if(id==='layouts') options.sort((a,b)=>Number(b.classList.contains('starred'))-Number(a.classList.contains('starred')))
  for(const option of options){
    const entry=document.createElement('button')
    const name=option.textContent
    entry.textContent=name
    if(option.classList.contains('starred')) entry.prepend(glyph('star'))
    const current=id==='axis'||id==='orientation' ? name===pickers.get(id).value.textContent : option.classList.contains('active')
    if(current){entry.append(glyph('check'));entry.className='current'}
    entry.onclick=()=>{
      closeChoices()
      option.click()
      syncPickers()
      button.focus({preventScroll:true})
    }
    choices.append(entry)
  }
  if(id==="ratios"){
    const custom=document.createElement("button")
    custom.textContent="Custom ratio…"
    custom.onclick=()=>{closeChoices(); $("#customRatio").click()}
    choices.append(custom)
  }
  const rect=button.getBoundingClientRect()
  const spaceAbove=rect.top-12,spaceBelow=innerHeight-rect.bottom-12
  const up=spaceAbove>spaceBelow
  const width=Math.min(innerWidth-24,Math.max(202,rect.width))
  Object.assign(choices.style,{
    left:Math.min(Math.max(12,rect.left),innerWidth-width-12)+'px',
    width:width+'px',maxHeight:Math.min(354,up?spaceAbove:spaceBelow)+'px',
    top:up?'auto':rect.bottom+5+'px',bottom:up?innerHeight-rect.top+5+'px':'auto'
  })
  choices.hidden=false
  const current=choices.querySelector('.current')
  choices.scrollTop=current?Math.max(0,current.offsetTop-choices.clientHeight/2):0
}
function pickerFor(id,label) {
  const source=$('#'+id)
  source.classList.add('choiceSource')
  const button=document.createElement('button')
  button.className='picker'
  button.id=id+'Pick'
  button.setAttribute('aria-controls','choices')
  button.setAttribute('aria-expanded','false')
  const title=document.createElement('small'),value=document.createElement('b')
  title.textContent=label
  button.append(title,value,glyph('down'))
  source.before(button)
  pickers.set(id,{button,source,value})
  button.onclick=()=>showChoices(id)
  new MutationObserver(()=>syncPicker(id)).observe(source,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']})
  syncPicker(id)
}
for(const [id,title] of Object.entries({
  tabs:'Tool',layouts:'Layout',ratios:'Ratio',orientation:'Orientation',axis:'Slide flow',
  backgrounds:'Background',directions:'Direction',kinds:'Text layer',fonts:'Font',
  presets:'Filter',adjustments:'Adjust'
})) pickerFor(id,title)
document.addEventListener('pointerdown',e=>{
  if(opener && !choices.contains(e.target) && !opener.contains(e.target)) closeChoices()
},true)
document.addEventListener('keydown',e=>{
  if(!opener) return
  if(e.key==='Escape'){opener.focus({preventScroll:true});closeChoices()}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    const buttons=Array.from(choices.children)
    const index=buttons.indexOf(document.activeElement)
    buttons[(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()
  } else if(e.key==='Tab') closeChoices()
})
window.addEventListener('resize',closeChoices)
document.addEventListener('scroll',e=>{if(e.target!==choices)closeChoices()},true)
new MutationObserver(syncPickers).observe($('#pages'),{childList:true})
stars()

function syncAngle(){
  const visible=diagonal(layout)
  $('#angleRow').hidden=!visible
  if(!visible) return
  const auto=diagonalAngle===null
  let value=diagonalAngle
  if(auto){
    const spacing=gridSpacing()
    value=Math.atan2(canvas.height-2*spacing,canvas.width-2*spacing)*180/Math.PI
  }
  $('#slope').value=Math.round(value)
  $('#slopeValue').textContent=Math.round(value)+'°'
  $('#slope').setAttribute('aria-valuetext',Math.round(value)+' degrees'+(auto?' automatic':''))
  $('#autoSlope').classList.toggle('active',auto)
  $('#autoSlope').setAttribute('aria-pressed',auto)
}
let slopePaint
$('#slope').oninput=e=>{
  diagonalAngle=Number(e.target.value)
  syncAngle()
  cancelAnimationFrame(slopePaint)
  slopePaint=requestAnimationFrame(draw)
}
$('#autoSlope').onclick=()=>{
  diagonalAngle=null
  draw()
  queueSave()
}
