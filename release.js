'use strict'
const menu=$('#menu'),projectMenu=$('#projectMenu'),backupDialog=$('#backupDialog')
let galleryScroll=0
function rememberScroll(){ galleryScroll=window.scrollY||0 }
function restoreScroll(){requestAnimationFrame(()=>window.scrollTo(0,galleryScroll))}
$('#menuButton').onclick=()=>{
  $('#backupCurrent').hidden=!project
  $('#returnHome').hidden=!project
  menu.showModal()
}
menu.addEventListener('click',e=>{
  if(e.target.closest('button')||e.target===menu||e.target.closest('strong')) menu.close()
},true)
projectMenu.addEventListener('click',e=>{if(e.target.closest('button'))projectMenu.close()},true)
for(const modal of document.querySelectorAll('dialog:not(#menu)')) {
  modal.onclick=e=>{
    if(e.target!==modal) return
    const r=modal.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) modal.close()
  }
}
$('#returnHome').onclick=()=>$('#reset').click()
$('#backupCurrent').onclick=async()=>{
  $('main').inert=true
  try {
    if(await flush()) offerBackup(await readStore('projects',project.id))
  } catch { toast('Could not read this project.') }
  finally { $('main').inert=false }
}
let backupToken=0, backupBlob
async function offerBackup(record) {
  const token=++backupToken
  $('#saveBackup').disabled=true
  $('#backupStatus').textContent='Preparing backup…'
  backupDialog.showModal()
  try {
    const zip=await buildBackup(record)
    if(token!==backupToken) return
    backupBlob=zip
    $('#backupStatus').textContent=(zip.size/1e6).toFixed(1)+' MB · Includes original photos, metadata and any imported font. Keep this file private.'
    $('#saveBackup').disabled=false
  } catch {$('#backupStatus').textContent='Unable to prepare the backup. Please try again.'}
}
backupDialog.onclose=()=>{backupToken++;backupBlob=null}
$('#saveBackup').onclick=()=>{
  if(!backupBlob) return
  saveBlob(backupBlob,'pixur-backup-'+Date.now()+'.zip',backupDialog)
  backupDialog.close()
  ask('Done','Backup download started.')
}
$('#cancelBackup').onclick=()=>backupDialog.close()
$('#restore').onclick=()=>$('#restoreFile').click()
$('#restoreFile').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file) return
  document.body.classList.add('working')
  $('main').inert=true
  try {
    toast('Restoring project…',120000)
    await restoreBackup(file)
    await gallery()
    toast('Copy restored in My projects')
  } catch { toast('Restore failed. Check the Pixur backup and available storage.',5000) }
  finally { $('main').inert=false;document.body.classList.remove('working') }
}
$('#storage').onclick=async()=>{
  try {
    const records=await readStore('projects')
    const estimate=await navigator.storage?.estimate?.()
    const files=records.reduce((sum,r)=>sum+r.items.length,0)
    const usage=estimate?.quota?' This site uses '+(estimate.usage/1e6).toFixed(1)+' MB of approximately '+(estimate.quota/1e6).toFixed(0)+' MB shared across the domain.':''
    ask('Device storage',records.length+' projects · '+files+' photos.'+usage+' To free space, back up a project, then delete it from its ••• menu. Browser storage can be cleared by your device.')
  } catch {toast('Storage unavailable')}
}
$('#refresh').onclick=async()=>{
  if(!navigator.onLine) return toast('Reconnect to check for updates.')
  document.body.classList.add('working')
  $('main').inert=true
  try {
    if(project && !await flush()) return
    toast('Loading updates…',20000)
    const response=await fetch('./index.html',{cache:'reload'})
    if(!response.ok || !(await response.text()).includes('pixur')) throw Error()
    const reg=await navigator.serviceWorker?.getRegistration('./')
    if(reg) {
      await reg.update()
      if(reg.waiting||reg.installing) await new Promise((resolve,reject)=>{
        const worker=reg.waiting||reg.installing
        const timeout=setTimeout(()=>reject(Error()),15000)
        navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timeout);resolve()},{once:true})
        const activate=()=>{if(worker.state==='installed')worker.postMessage('activate')}
        worker.addEventListener('statechange',activate)
        activate()
      })
    }
    if(project) sessionStorage.setItem('pixur-reopen',project.id)
    location.reload()
  } catch {toast('Update unavailable. Check your connection and try again.')}
  finally {document.body.classList.remove('working');$('main').inert=false}
}
try {
  const reopen=sessionStorage.getItem('pixur-reopen')
  sessionStorage.removeItem('pixur-reopen')
  if(reopen) resumeProject(reopen)
} catch {}
let fitAll=false
const stage=$('#stage'),pan=$('#pan')
function fitPanorama(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!w||!h) return
  const aspect=canvas.width/canvas.height
  const span=vertical?Math.min((h-16)*slides,(w-16)/aspect):Math.min((w-16)*slides,(h-16)*aspect)
  const available=vertical?h:w
  const expanded=slides>1 && span>available
  $('#panTools').hidden=!expanded
  $('#overview').textContent=fitAll?'Enlarge':'Fit all'
  stage.classList.toggle('wide',expanded&&!fitAll)
  stage.classList.toggle('tall',vertical)
  stage.style.setProperty('--strip',span+'px')
  stage.style.setProperty('--offset',-(span-available)*Number(pan.value)/1000+'px')
  pan.disabled=fitAll
}
pan.oninput=fitPanorama
$('#overview').onclick=()=>{fitAll=!fitAll;fitPanorama()}
new ResizeObserver(fitPanorama).observe(stage)
updateSlides()
