(() => {
'use strict'
const $ = id => document.getElementById(id)
let en=false
try { en=localStorage.getItem('mc.lang')==='en' } catch {}
const t=(tr,eng)=>en?eng:tr
if(en){
 document.documentElement.lang='en'
 document.title='Studio · MATCHCUT'
 document.querySelectorAll('[data-en]').forEach(el=>el.textContent=el.dataset.en)
}
const first=$('intro'), last=$('ending'), screen=$('screen')
const trim=$('trim'), seek=$('seek'), still=$('still')
const splice=16, duration=5, end=splice+duration
const labels={city:t('Tokyo treni','Tokyo Express'),sea:t('Ege’de tekne','Aegean boat'),local:t('Yerel klip','Local clip')}
let clip='city', file=null, localURL='', offset=0, current=16, active=first, playing=false, tick, request=0, importId=0
const error=t('Video açılamadı. H.264 MP4 ile dene.','Cannot play this video. Try an H.264 MP4.')
const msg=s=>$('notice').textContent=s
function title(id,s){$(id).title=s; $(id).setAttribute('aria-label',s)}
title('save',t('Kurgu ayarlarını indir','Download edit settings'))
title('back',t('Başa sar','Go to start'))
title('full',t('Tam ekran','Full screen'))
title('trim',t('Devam sahnesinin başlangıcı','Continuation start'))
function clock(n,precision=1){
 n=Number(n.toFixed(precision))
 return String(Math.floor(n/60)).padStart(2,'0')+':'+(n%60).toFixed(precision).padStart(3+precision,'0')
}
function update(n){
 current=Math.max(0,Math.min(n,end))
 seek.value=current
 $('time').textContent=clock(current)
 $('needle').style.left=(100*current/end)+'%'
 $('frameTitle').textContent=!still.hidden?t('SON KARE','LAST FRAME'):active===first?t('AÇILIŞ','OPENING'):labels[clip].toLocaleUpperCase(en?'en':'tr')
}
function controls(on){
 playing=on
 screen.classList.toggle('playing',on)
 $('playIcon').setAttribute('href',on?'#pause':'#triangle')
 title('play',on?t('Duraklat','Pause'):t('Oynat','Play'))
}
function pause(){
 request++
 cancelAnimationFrame(tick)
 first.pause();last.pause()
 controls(false)
}
function position(n){
 active=n<splice?first:last
 still.hidden=true
 first.hidden=active!==first
 last.hidden=active!==last
 const desired=active===first?n:offset+Math.min(n-splice,duration-.025)
 active.currentTime=Math.max(0,desired)
 update(n)
}
function home(){
 pause()
 first.hidden=last.hidden=true
 still.hidden=false
 update(splice)
}
function frame(){
 if(!playing)return
 if(active===first)update(Math.min(active.currentTime,splice))
 else{
  update(splice+active.currentTime-offset)
  if(active.currentTime>=offset+duration){finish();return}
 }
 tick=requestAnimationFrame(frame)
}
function finish(){
 pause()
 update(end)
 if(last.currentTime>=offset+duration&&last.duration>offset+duration)last.currentTime=offset+duration-.025
}
async function play(n){
 pause()
 const run=request
 position(n)
 controls(true)
 try{
  await active.play()
  if(request===run)frame()
 }catch{
  if(request===run){pause();msg(error)}
 }
}
first.onended=()=>{if(playing&&active===first)play(splice)}
last.onended=()=>{if(playing&&active===last)finish()}
last.onerror=first.onerror=()=>{pause();msg(error)}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()})
function toggle(){
 if(playing)pause()
 else if(!still.hidden)play(splice-2.5)
 else play(current>=end-.02?0:current)
}
$('play').onclick=toggle
screen.onclick=e=>{if(!e.target.closest('button'))toggle()}
$('cut').onclick=()=>play(splice-2.5)
$('watch').onclick=()=>{if(screen.getBoundingClientRect().top<0)screen.scrollIntoView({block:'center'});play(0)}
$('back').onclick=()=>{pause();position(0)}
seek.oninput=()=>{pause();position(+seek.value)}
if(!$('viewer').requestFullscreen)$('full').hidden=true
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await $('viewer').requestFullscreen()}
 catch{msg(t('Tam ekran desteklenmiyor.','Full screen unavailable.'))}
}
function change(key,source=null,url='',length=0){
 ++importId
 home();msg('')
 if(localURL)URL.revokeObjectURL(localURL)
 clip=key;file=source;localURL=url;offset=0
 document.querySelectorAll('[data-clip]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.clip===key)))
 $('pick').classList.toggle('active',!!file)
 $('trimBox').hidden=!file
 $('tailLabel').textContent=file?t('Yerel','Local'):key==='city'?'A':'B'
 $('thumb').hidden=!!file
 if(file){
  $('filename').textContent=file.name
  trim.max=Math.floor((length-duration)*100)/100
  trim.disabled=+trim.max===0
  trim.value=0
  $('inOut').textContent=clock(0,2)+' — '+clock(duration,2)
  last.removeAttribute('poster')
 }else{
  last.poster=key+'.jpg'
  $('thumb').src=last.poster
 }
 last.src=url||key+'.mp4'
 last.load()
 if(file)position(splice)
}
function snapshot(){
 if(!file||last.readyState<2)return
 const cv=document.createElement('canvas')
 cv.width=256;cv.height=144
 const ctx=cv.getContext('2d')
 const s=Math.min(cv.width/last.videoWidth,cv.height/last.videoHeight)
 const w=last.videoWidth*s,h=last.videoHeight*s
 ctx.fillRect(0,0,256,144)
 ctx.drawImage(last,(256-w)/2,(144-h)/2,w,h)
 $('thumb').src=cv.toDataURL('image/jpeg',.8)
 $('thumb').hidden=false
}
last.onloadeddata=snapshot
last.onseeked=()=>{if(!playing&&Math.abs(last.currentTime-offset)<.05)snapshot()}
trim.oninput=()=>{
 pause();offset=+trim.value;position(splice)
 $('inOut').textContent=clock(offset,2)+' — '+clock(offset+duration,2)
}
document.querySelectorAll('[data-clip]').forEach(btn=>btn.onclick=()=>change(btn.dataset.clip))
$('pick').onclick=()=>$('file').click()
$('file').onchange=e=>{const f=e.target.files[0];if(f)load(f);e.target.value=''}
for(const evt of ['dragover','dragleave','drop']){
 $('pick').addEventListener(evt,e=>{
  e.preventDefault()
  $('pick').classList.toggle('drag',evt==='dragover')
  if(evt==='drop'&&e.dataTransfer.files.length)load(e.dataTransfer.files[0])
 })
}
function load(f){
 pause()
 const idx=++importId
 if(f.type&&!f.type.startsWith('video/')){msg(error);return}
 msg(t('Video kontrol ediliyor…','Checking clip…'))
 const test=document.createElement('video'),url=URL.createObjectURL(f)
 test.muted=true;test.playsInline=true;test.preload='metadata'
 const timer=setTimeout(()=>done(error),12000)
 function done(reason){
  clearTimeout(timer);test.onloadedmetadata=test.onerror=null
  test.removeAttribute('src');test.load()
  if(idx!==importId||reason){
   URL.revokeObjectURL(url)
   if(idx===importId)msg(reason)
  }else change('local',f,url,testDuration)
 }
 let testDuration
 test.onloadedmetadata=()=>{
  testDuration=test.duration
  if(!Number.isFinite(testDuration)||!test.videoWidth)done(error)
  else if(testDuration<duration)done(t('Bu video kısa. En az 5 saniyelik bir video seç.','This clip is too short. Choose at least 5 seconds.'))
  else done()
 }
 test.onerror=()=>done(error)
 test.src=url
}
$('save').onclick=()=>{
 const settings={format:'MATCHCUT Studio 1',opening:{name:'intro.mp4',seconds:splice},
 continuation:{type:clip,filename:file?file.name:clip+'.mp4',inSeconds:offset,durationSeconds:duration},
 muted:true,mediaIncluded:false}
 const url=URL.createObjectURL(new Blob([JSON.stringify(settings,null,2)],{type:'application/json'}))
 const a=document.createElement('a')
 a.href=url;a.download='matchcut-'+clip+'.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function thumbnails(){
 const video=document.createElement('video')
 video.playsInline=true;video.muted=true;video.preload='metadata'
 let i=0
 video.onloadedmetadata=()=>video.currentTime=.15
 video.onseeked=()=>{
  const canvas=document.createElement('canvas')
  canvas.width=208;canvas.height=117
  canvas.getContext('2d').drawImage(video,0,0,208,117)
  $('frames').append(canvas)
  if(++i<8)video.currentTime=i*2+.65
  else{video.onseeked=null;video.removeAttribute('src');video.load()}
 }
 video.src='intro.mp4'
}
home()
thumbnails()
})()
