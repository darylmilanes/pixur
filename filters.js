// Parameters: contrast, saturation, warmth, shadow tint, highlight tint.
const looks = {
  Original:[1,1,0,[0,0,0],[0,0,0]],
  Cinema:[1.16,.87,2,[-12,10,16],[13,4,-9]],
  Golden:[1.04,1.1,12,[6,0,-4],[8,4,-7]],
  Alpine:[1.1,.94,-9,[-5,4,8],[2,4,5]],
  Vintage:[.9,.75,7,[13,6,1],[3,-3,-12]],
  Emerald:[1.12,1.08,-2,[-7,9,3],[6,3,-5]],
  Dusk:[1.08,.93,3,[7,-5,15],[13,-3,1]],
  Noir:[1.22,0,0,[3,3,3],[-4,-4,-4]]
}
const adjustments = ['Strength','Exposure','Contrast','Saturation','Warmth']
const grades = new WeakMap()
function grade(photo) {
  if (!grades.has(photo)) grades.set(photo,{
    preset:'Original',Strength:100,Exposure:0,Contrast:0,Saturation:0,Warmth:0
  })
  return grades.get(photo)
}

// Work on a copy of the visible crop. Source pixels, alpha and decorations stay intact.
function tone(data,settings) {
  const [contrast,saturation,warmth,low,high]=looks[settings.preset]
  const mix=settings.Strength/100
  const gain=2**(settings.Exposure/65)
  const slope=(1+(contrast-1)*mix)*(1+settings.Contrast*.007)
  const chroma=(1+(saturation-1)*mix)*(1+settings.Saturation/100)
  const temp=warmth*mix+settings.Warmth*.35
  for (let i=0;i<data.length;i+=4) {
    const luma=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
    const light=luma/255
    const dark=(1-light)*mix
    const bright=light*mix
    const base=(luma*gain-128)*slope+128
    const scale=chroma*gain*slope
    data[i]=base+(data[i]-luma)*scale+temp+low[0]*dark+high[0]*bright
    data[i+1]=base+(data[i+1]-luma)*scale+low[1]*dark+high[1]*bright
    data[i+2]=base+(data[i+2]-luma)*scale-temp+low[2]*dark+high[2]*bright
  }
}
const buffer=document.createElement('canvas')
const pixels=buffer.getContext('2d',{willReadFrequently:true})
function drawPhoto(context,photo,crop,frame,preview) {
  const g=grades.get(photo)
  const sx=crop.x*photo.width, sy=crop.y*photo.height
  const sw=crop.w*photo.width, sh=crop.h*photo.height
  const {left:x,top:y,width:w,height:h}=frame
  if (!g || ((g.preset==='Original'||!g.Strength) && !g.Exposure && !g.Contrast && !g.Saturation && !g.Warmth)) {
    context.drawImage(photo,sx,sy,sw,sh,x,y,w,h)
    return
  }
  const factor=Math.min(1,sw/w,sh/h,preview?640/Math.max(w,h):1)
  const width=Math.max(1,Math.round(w*factor)),height=Math.max(1,Math.round(h*factor))
  if (buffer.width!==width) buffer.width=width
  if (buffer.height!==height) buffer.height=height
  pixels.clearRect(0,0,width,height)
  pixels.drawImage(photo,sx,sy,sw,sh,0,0,width,height)
  const image=pixels.getImageData(0,0,width,height)
  tone(image.data,g)
  pixels.putImageData(image,0,0)
  context.drawImage(buffer,x,y,w,h)
}
