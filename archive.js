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
