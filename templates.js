// Template geometry is shared by drawing, crop calculations and touch handling.
const templates = ['Editorial','Cinematic','Postcard','Polaroid','Filmstrip','Scrapbook']

function compose(style, images, aspect) {
  const n=images.length
  if (style==='Editorial') {
    const vertical=aspect>=1
    const portion=Math.max(.32,.62-Math.log2(n/2)*.09)
    const bands=Math.max(1,Math.round(Math.sqrt((n-1)*(1-portion)*Math.max(aspect,1/aspect))))
    return [vertical?[0,0,portion,1]:[0,0,1,portion],
      ...strips(images.slice(1),Math.min(n-1,bands),vertical,false,portion)]
  }
  const target={Cinematic:2.25,Filmstrip:1.45,Postcard:1.25,Polaroid:.9,Scrapbook:1}[style]
  const rows=Math.max(1,Math.min(n,Math.round(Math.sqrt(n*target/aspect))))
  // Equal-height bands keep a short final row from dominating the collage.
  const cells=[]
  for(let row=0;row<rows;row++) {
    const count=Math.floor(n/rows)+(row<n%rows?1:0)
    for(let col=0;col<count;col++) cells.push([col/count,row/rows,1/count,1/rows])
  }
  return cells
}

function mount(style,i,cell) {
  const {left,top,width:w,height:h}=cell
  const unit=Math.min(w,h), cx=left+w/2, cy=top+h/2
  const paper=style==='Polaroid'||style==='Scrapbook'
  const film=style==='Filmstrip'
  const tilt=paper ? (i%2===0?-1:1)*Math.min(.065,unit/Math.max(w,h)*.105) : 0
  const edge=paper ? 0.065:film ? 0.018:style==='Postcard' ? 0.045:0
  const mat=paper ? 0.045:0
  const px=unit*(edge+mat)
  const py=unit*(edge+mat+(film ? 0.11:style==='Cinematic' ? 0.095:0))
  const foot=style==='Polaroid'?unit*.115:0
  return {left:left+px,top:top+py,width:w-2*px,height:h-2*py-foot,
    cx,cy,tilt,unit,cell,edge:edge*unit}
}

function localPoint(point,b) {
  if (!b.tilt) return point
  const x=point.x-b.cx,y=point.y-b.cy,c=Math.cos(b.tilt),s=Math.sin(b.tilt)
  return {...point,x:b.cx+x*c+y*s,y:b.cy+y*c-x*s}
}

function decorate(c,style,b) {
  const {left:x,top:y,width:w,height:h}=b.cell
  const {edge:e,unit:u,cx,cy,tilt}=b
  if (tilt) {
    c.translate(cx,cy)
    c.rotate(tilt)
    c.translate(-cx,-cy)
    c.save()
    c.shadowColor='#24142b50'
    c.shadowOffsetY=u*.014
    c.shadowBlur=u*.025
    c.fillStyle=style==='Polaroid'?'#fffefa':'#fff8e8'
    c.fillRect(x+e,y+e,w-2*e,h-2*e)
    c.restore()
  } else if (style==='Filmstrip'||style==='Cinematic') {
    c.fillStyle='#151416'
    c.fillRect(x,y,w,h)
    if (style==='Filmstrip') {
      const holes=Math.round(w/(u*.105))
      c.fillStyle='#f7ecd8'
      c.beginPath()
      for(let j=0;j<holes;j++) for(const line of [y+u*.039,y+h-u*.091]) {
        c.roundRect(x+w*(j+.5)/holes-u*.028,line,u*.056,u*.052,u*.009)
      }
      c.fill()
    }
  } else if (style==='Postcard') {
    c.fillStyle='#fff6de'
    c.fillRect(x,y,w,h)
    c.lineWidth=u*.017
    c.setLineDash([u*.075,u*.125])
    for(const [offset,color] of [[0,'#c94e47'],[-.1,'#346080']]) {
      c.lineDashOffset=offset*u
      c.strokeStyle=color
      c.strokeRect(x+e/2,y+e/2,w-e,h-e)
    }
    c.setLineDash([])
  }
}

function tape(c,b,i) {
  const u=b.unit
  c.translate(b.cx,b.cell.top+b.edge)
  c.rotate(i%2 ? 0.06:-.06)
  c.fillStyle=['#e6b55ec9','#85b8acc9','#ed9a93c9'][i%3]
  c.fillRect(-u*.16,-u*.037,u*.32,u*.074)
}

// Basic grids store ordinary normalized dividers so resizing, project restore
// and undo use the same data as the rest of the editor.
const basicLayouts=['Horizontal','Vertical','Diagonal ↗','Diagonal ↘']
function basicGrid(name,count) {
  return Array.from({length:count},(_,i)=>name==='Horizontal'
    ?[0,i/count,1,1/count]:[i/count,0,1/count,1])
}
function diagonal(name) {
  return name===basicLayouts[2]||name===basicLayouts[3]
}
// Invert the area below x+y=t in a unit square. Equal frame widths
// therefore give the corner photos the same visible area as middle photos.
function cutAt(fraction) {
  const t=clamp(fraction,0,1)
  return t<=.5?Math.sqrt(2*t):2-Math.sqrt(2*(1-t))
}
function fractionAt(cut) {
  const t=clamp(cut,0,2)
  return t<=1?t*t/2:1-(2-t)**2/2
}
function diagonalBox(frame,width,height,spacing,falling) {
  const [start,y,span,h]=frame
  const a=cutAt(start),b=cutAt(start+span)
  const gap=Math.min(spacing,Math.min(width,height*h)*(b-a)*.26)
  const W=width-2*gap,H=height*h-2*gap
  const inset=gap*Math.hypot(1/W,1/H)/2
  const lo=a>1e-6?a+inset:0,hi=b<2-1e-6?b-inset:2
  const corners=[[Math.min(lo,1),Math.max(0,lo-1)]]
  if(lo<1&&hi>1) corners.push([1,0])
  corners.push([Math.min(hi,1),Math.max(0,hi-1)],[Math.max(0,hi-1),Math.min(hi,1)])
  if(lo<1&&hi>1) corners.push([0,1])
  corners.push([Math.max(0,lo-1),Math.min(lo,1)])
  const polygon=corners.map(([u,v])=>[gap+W*u,height*y+gap+H*(falling?1-v:v)])
  const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1])
  const left=Math.min(...xs),top=Math.min(...ys)
  return {left,top,width:Math.max(...xs)-left,height:Math.max(...ys)-top,polygon}
}
function traceBand(c,points,radius) {
  const n=points.length
  const last=points[n-1],first=points[0]
  c.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2)
  for(let i=0;i<n;i++){
    const [x,y]=points[i],prev=points[(i+n-1)%n],next=points[(i+1)%n]
    const r=Math.min(radius,.18*Math.hypot(x-prev[0],y-prev[1]),.18*Math.hypot(x-next[0],y-next[1]))
    if(r>.01) c.arcTo(x,y,next[0],next[1],r)
    else c.lineTo(x,y)
  }
  c.closePath()
}
function inBand(p,points) {
  let inside=false
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const [x,y]=points[i],[u,v]=points[j]
    if((y>p.y)!==(v>p.y)&&p.x<(u-x)*(p.y-y)/(v-y)+x) inside=!inside
  }
  return inside
}
