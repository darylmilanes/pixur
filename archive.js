'use strict'
// ZIP Store: JPEG, PNG and original photo files are already compressed.
const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let k=0;k<8;k++) n=(n>>>1)^((n&1)?0xedb88320:0)
  return n>>>0
})
async function checksum(blob) {
  let crc=-1
  for(let i=0;i<blob.size;i+=1048576) {
    const bytes=new Uint8Array(await blob.slice(i,i+1048576).arrayBuffer())
    for(let j=0;j<bytes.length;j++) crc=(crc>>>8)^crcTable[(crc^bytes[j])&255]
  }
  return (crc^-1)>>>0
}
async function pack(entries) {
  const body=[],directory=[]
  let position=0, length=0
  for(const [name,blob] of entries) {
    const path=new TextEncoder().encode(name)
    if(position+blob.size>0xffffff00) throw Error('Archive too large')
    const crc=await checksum(blob)
    for(const central of [false,true]) {
      const bytes=new Uint8Array(central?46:30), view=new DataView(bytes.buffer)
      const start=central?6:4
      view.setUint32(0,central?0x02014b50:0x04034b50,true)
      if(central) {
        view.setUint16(4,20,true)
        view.setUint32(42,position,true)
      }
      view.setUint16(start,20,true)
      view.setUint16(start+8,33,true)
      view.setUint32(start+10,crc,true)
      view.setUint32(start+14,blob.size,true)
      view.setUint32(start+18,blob.size,true)
      view.setUint16(start+22,path.length,true)
      if(central) { directory.push(bytes,path); length+=bytes.length+path.length }
      else body.push(bytes,path,blob)
    }
    position+=30+path.length+blob.size
  }
  const end=new DataView(new ArrayBuffer(22))
  end.setUint32(0,0x06054b50,true)
  end.setUint16(8,entries.length,true)
  end.setUint16(10,entries.length,true)
  end.setUint32(12,length,true)
  end.setUint32(16,position,true)
  return new Blob([...body,...directory,end],{type:'application/zip'})
}

// Read only Pixur's own small, uncompressed project archives. No filesystem extraction.
async function unpack(blob) {
  const files=new Map()
  let offset=0
  while(offset+30<=blob.size){
    const v=new DataView(await blob.slice(offset,offset+30).arrayBuffer())
    if(v.getUint32(0,true)===0x02014b50) break
    if(v.getUint32(0,true)!==0x04034b50 || v.getUint16(8,true)!==0 || files.size>=22) throw Error('Invalid archive')
    const size=v.getUint32(18,true),length=v.getUint16(26,true)
    const name=await blob.slice(offset+30,offset+30+length).text()
    const start=offset+30+length
    if(!/^(project\.json|font|photo-\d+)$/.test(name)||files.has(name)||start+size>blob.size) throw Error('Invalid entry')
    const data=blob.slice(start,start+size)
    if(await checksum(data)!==v.getUint32(14,true)) throw Error('Damaged backup')
    files.set(name,data)
    offset=start+size
  }
  return files
}
async function buildBackup(record) {
  const photos=await copyFiles(record)
  const {fontData,...meta}=record
  const entries=[['project.json',new Blob([JSON.stringify({version:1,meta,types:photos.map(p=>p.blob.type)})])]]
  if(fontData) entries.push(['font',new Blob([fontData])])
  photos.forEach((photo,i)=>entries.push(['photo-'+i,photo.blob]))
  return pack(entries)
}
async function restoreBackup(file) {
  const files=await unpack(file)
  const json=files.get('project.json')
  if(!json||json.size>1000000) throw Error('Missing metadata')
  const {version,meta:r,types}=JSON.parse(await json.text())
  const check=valid=>{if(!valid) throw Error('Invalid project')}
  const inRange=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
  const validColor=c=>typeof c==='string' && /^#[0-9a-f]{6}$/i.test(c)
  check(version===1 && typeof r.name==='string' && r.name.length<=100)
  check(Array.isArray(r.items)&&inRange(r.items.length,1,20)&&r.frames.length===r.items.length)
  check(r.diagonalAngle==null||inRange(r.diagonalAngle,1,89))
  check(inRange(r.ratio,1/3,3)&&Number.isInteger(r.slides??1)&&inRange(r.slides??1,1,10))
  check(['Smart','Grid','Feature','Mosaic',...basicLayouts,...templates].includes(r.layout))
  check(['Solid','Gradient','Blur'].includes(r.background)&&validColor(r.solid)&&validColor(r.ink))
  check(Array.isArray(r.blend)&&r.blend.length===2&&r.blend.every(validColor))
  check(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.thumbnail))
  check(Object.keys(r.layers).length===3)
  for(const key of Object.keys(newLayers())){
    const t=r.layers[key]
    check(typeof t.value==='string'&&t.value.length<=120&&validColor(t.color)&&inRange(t.size,2,14))
    check(inRange(t.x,0,1)&&inRange(t.y,0,1)&&['Sans','Serif','Italic','Mono','Custom'].includes(t.font))
    if(t.font==='Custom') check(files.has('font'))
  }
  const stickers=r.stickers??[]
  check(Array.isArray(stickers)&&stickers.length<=30)
  for(const s of stickers)check(symbols.includes(s.symbol)&&inRange(s.x,0,1)&&inRange(s.y,0,1)&&inRange(s.size,3,45)&&validColor(s.color))
  const order=r.order??[]
  check(Array.isArray(order)&&(!order.length||order.length===r.items.length&&new Set(order).size===order.length&&order.every(i=>Number.isInteger(i)&&i>=0&&i<order.length)))
  check(Array.isArray(r.transforms??[])&&(r.transforms??[]).length<=r.items.length)
  for(const t of r.transforms??[]) if(t)check(inRange(t.turn,-180,180))
  const added=[]
  for(const [i,item] of r.items.entries()){
    const data=files.get('photo-'+i)
    const [x,y,w,h]=r.frames[i]
    check(data?.size&&[1280,1920,1024,1440,1600].includes(item.limit))
    check([x,y,w,h].every(n=>inRange(n,0,1.001))&&w>=.01&&h>=.01&&x+w<1.002&&y+h<1.002)
    check(inRange(item.crop.x,0,1)&&inRange(item.crop.y,0,1)&&inRange(item.crop.z,1,5))
    check(Object.hasOwn(looks,item.grade.preset)&&adjustments.every(k=>inRange(item.grade[k],-100,100)))
    const type=types[i]||''
    check(typeof type==='string'&&(!type||/^image\/(jpeg|png|webp|heic|heif|avif|gif|bmp|tiff|jpg)$/i.test(type)))
    const blob=data.slice(0,data.size,type)
    const test=await decode(blob,32)
    test.width=1
    item.key=crypto.randomUUID()
    added.push({key:item.key,blob})
  }
  const font=files.get('font')
  if(font){
    check(font.size<=3000000)
    r.fontData=await font.arrayBuffer()
    await new FontFace('PixurCheck',r.fontData).load()
  } else r.fontData=''
  await persist({...r,id:crypto.randomUUID(),revision:0,name:r.name.slice(0,36)+' · Restored',updated:Date.now()},added)
}
