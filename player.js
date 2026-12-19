(() => {
  'use strict'
  const $ = id=>document.getElementById(id)
  const player=$('player'),intro=$('intro'),cuts=[$('city'),$('sea')]
  const all=[intro,...cuts],seek=$('seek'),end=$('end')
  let active=intro, next=null, credit='', en=false, finished=false, seq=0
  const tr=(a,b)=>en?b:a
  const duration=v=>!v?0:Number.isFinite(v.duration)&&v.duration>0?v.duration:5
  const world=()=>duration(intro)>=15 && duration(intro)<=17
  const route=$('route'),scene=$('scene')
  let preview=false,routeKey='',longMode
  const label=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  const total=()=>preview?duration(next):duration(intro)+duration(next)
  const current=()=>active.currentTime+(active===intro||preview?0:duration(intro))
  const clock=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':')
  const originalStory=$('storyText').textContent
  function headings(){
    const long=world()
    if(long!==longMode){
      longMode=long
      player.classList.toggle('world',long)
      route.hidden=!long
    }
    label($('chapterTitle'),long?tr('DÜNYA TURU','WORLD TOUR'):tr('BÖLÜM 01','EPISODE 01'))
    document.title='MATCHCUT — '+tr('Kâğıt Uçak','Paper Plane')+(long?tr(' · Dünya Turu',' · World Tour'):'')
    label($('storyText'),long?tr(
      'Küçük beyaz uçak Kayseri’den kalkıyor. Aynı kâğıt Venedik’te gondol, Paris’te Eyfel Kulesi, Londra’da otobüs, New York’ta taksi oluyor. Sonra yeniden uçuyor. New York’taki son kareden başla. Uçağın hareketini soldan sağa sürdürerek 16:9 formatında beş saniyelik bir final çek. Bu turda iki hazır klip yarışıyor. Yeni yüklemeler kapalı.',
      'From Kayseri, a single sheet folds into a Venetian gondola, the Eiffel Tower, a London bus and a New York taxi before taking flight again. Start with the last frame in New York. Keep the plane moving left to right in a five-second, 16:9 ending. This round has two preselected clips. Uploads are closed.'
    ):tr(originalStory,$('storyText').dataset.en))
    for(const [i,k] of ['A','B'].entries()){
      label($(k).querySelector('small'),clock(Math.round(duration(cuts[i]))).replace(/^0/,''))
    }
    label($('restart'),next?tr('↺ Tam filmi izle','↺ Full film')+' · '+clock(duration(intro)+duration(next)):tr('↺ Baştan izle','↺ Restart'))
    seek.setAttribute('aria-label',tr('Film süresi','Timeline'))
    $('full').setAttribute('aria-label',tr('Tam ekran','Full screen'))
  }
  function chapter(){
    const city=active===cuts[0],opening=active===intro
    const ending=city?tr('A · Tokyo treni','A · Tokyo Express'):tr('B · Kâğıttan tekne','B · Folded waves')
    if(!world()){
      label(scene,opening?tr('01  /  KAYSERİ','01  /  KAYSERI'):city?'02  /  TOKYO':tr('02  /  EGE','02  /  AEGEAN'))
      label($('captionTitle'),opening?tr('Açılış · Kayseri, Türkiye','Opening · Kayseri, Türkiye'):ending)
      return
    }
    const cities=['Kayseri',tr('Venedik','Venice'),'Paris',tr('Londra','London'),'New York']
    if(next)cities.push(next===cuts[0]?'Tokyo':tr('Ege','Aegean'))
    const key=cities.join('|')
    if(routeKey!==key){
      routeKey=key
      route.replaceChildren()
      cities.forEach((title,i)=>{
        if(i)route.append(document.createElement('i'))
        const stop=document.createElement('span');stop.textContent=title;route.append(stop)
      })
    }
    scene.dataset.clock=clock(current()+.001)
    const pos=opening?Math.min(4,4*intro.currentTime/12.166667):4+active.currentTime/duration(active)
    const leg=opening?Math.min(3,Math.floor(pos)):4
    const done=finished || active.ended
    const names=(done||opening&&pos>=4)?cities[leg+1]:cities[leg]+' → '+cities[leg+1]
    label(scene,preview?tr('ÖNİZLEME   ','PREVIEW   ')+(city?'A   /   TOKYO':tr('B   /   EGE','B   /   AEGEAN')):'0'+(leg+1)+' / 0'+(cities.length-1)+'   '+names.toLocaleUpperCase(en?'en-US':'tr-TR'))
    label($('captionTitle'),opening?tr('Açılış · Dünya Turu','Opening · World Tour'):ending)
    for(let i=0;i<cities.length;i++){
      const stop=route.children[2*i]
      stop.classList.toggle('passed',i<=pos)
      stop.classList.toggle('here',i===((done||opening&&pos>=4)?leg+1:leg))
      if(i)route.children[2*i-1].style.setProperty('--step',Math.max(0,Math.min(1,pos-i+1)))
    }
  }
  function timeline(){
    seek.max=total()
    seek.value=finished?total():current()
    label($('clock'),clock(+seek.value+.001))
    label($('length'),clock(total()+.001))
    chapter()
  }
  function sync(){
    const playing=!active.paused&&!finished
    player.classList.toggle('playing',playing)
    $('smallPlay').textContent=playing?'Ⅱ':'▶'
    for(const id of ['play','smallPlay'])$(id).setAttribute('aria-label',playing?tr('Duraklat','Pause'):tr('Oynat','Play'))
    const city=active===cuts[0]
    const branch=finished&&!credit
    $('branch').hidden=!branch
    player.classList.toggle('at-cut',branch)
    if(branch){
      for(const [i,k] of ['A','B'].entries()){
        label($('next'+k),(active===cuts[i]?'↺ ':'▶ ')+k+' · '+(i?tr('Ege','Aegean'):'Tokyo'))
      }
    }
    for(const [i,k] of ['A','B'].entries()){
      const control=$(k),shown=active===cuts[i],on=shown&&playing
      const status=on?tr('Duraklat','Pause'):shown&&finished?tr('Tekrar izle','Replay'):shown?tr('Devam et','Resume'):tr('Önizle','Preview')
      control.dataset.preview=status
      control.classList.toggle('running',on)
      label(control.querySelector('.circle'),on?'Ⅱ':shown&&finished?'↺':'▶')
      control.setAttribute('aria-label',status+' · '+k+' · '+control.querySelector('strong').textContent)
    }
    headings()
    end.hidden=!(finished&&credit&&next)
    if(!end.hidden){
      const name=document.createElement('strong'),by=document.createElement('small')
      name.textContent=city?tr('Tokyo treni','Tokyo Express'):tr('Kâğıttan tekne','Folded waves')
      by.textContent=credit.length>16?credit.slice(0,8)+'…'+credit.slice(-6):credit
      end.replaceChildren(tr('Kazanan sahne','Winning cut'),name,by)
    }
    timeline()
  }
  function show(v,offset,run){
    const token=++seq
    finished=false
    if(active!==v){active.pause();active.hidden=true;active=v}
    v.hidden=false
    if(offset!==null && v.currentTime!==offset)v.currentTime=offset
    sync()
    if(!run){v.pause();return}
    return v.play().catch(e=>{
      if(token!==seq||e.name==='AbortError')return
      sync()
      $('captionTitle').textContent=tr('Oynatmak için tekrar dokun.','Tap to play again.')
    })
  }
  function start(choice,address='',quick=false){
    const target=choice===0||choice===1?cuts[choice]:null
    if(quick&&target&&target===active&&!finished&&!active.ended)return toggle()
    // An opening already playing continues into the selected scene.
    // With the player idle, either card previews just its own ending.
    const queue=quick&&target&&active===intro&&!intro.paused&&!intro.ended
    next=target
    preview=!!(quick&&target&&!queue)
    credit=target&&address?String(address):''
    if(queue){sync();return}
    return show(preview?next:intro,0,true)
  }
  function toggle(){
    if(finished||active.ended)return start(next?cuts.indexOf(next):null,credit,preview)
    if(active.paused)return show(active,null,true)
    active.pause()
  }
  function jump(t){
    const time=Math.min(total(),Math.max(t,0)),second=next&&time>=duration(intro)
    if(preview)return show(active,time,!active.paused)
    const run=!active.paused
    show(second?next:intro,time-(second?duration(intro):0),run)
  }
  for(const v of all){
    v.muted=true;v.playsInline=true
    v.addEventListener('durationchange',()=>{headings();timeline()})
    v.addEventListener('timeupdate',()=>{if(v===active)timeline()})
    for(const ev of ['play','pause'])v.addEventListener(ev,()=>{if(v===active)sync()})
    v.addEventListener('ended',()=>{
      if(v!==active||!v.ended)return
      if(v===intro&&next){show(next,0,true);return}
      finished=true;sync()
    })
    v.addEventListener('error',()=>{
      if(v===active)$('captionTitle').textContent=tr('Video yüklenemedi.','Unable to load video.')
    })
  }
  for(const k of ['A','B'])$('next'+k).onclick=()=>$(k).click()
  seek.addEventListener('input',()=>jump(+seek.value))
  player.addEventListener('click',e=>{
    if(!e.target.closest('.tools,#branch'))toggle()
  })
  $('smallPlay').onclick=toggle
  $('restart').onclick=()=>next?start(cuts.indexOf(next),credit):start(null)
  $('full').onclick=async()=>{
    try{
      if(document.fullscreenElement||document.webkitFullscreenElement){
        await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
      }else if(player.requestFullscreen||player.webkitRequestFullscreen){
        await (player.requestFullscreen||player.webkitRequestFullscreen).call(player)
      }else active.webkitEnterFullscreen?.()
    }catch{try{active.webkitEnterFullscreen?.()}catch{}}
  }
  player.addEventListener('keydown',e=>{
    if(e.target!==player)return
    if([' ','Enter','k'].includes(e.key))toggle()
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')jump(current()+(e.key==='ArrowLeft'?-1:1))
    else if(e.key==='f')$('full').click()
    else return
    e.preventDefault()
  })
  window.Film=Object.freeze({
    world,
    reset(){next=null;credit='';preview=false;show(intro,0,false)},
    play:(choice=null)=>start(choice,'',true),
    winner:(choice,address)=>start(choice,address),
    lang(value){en=!!value;sync()}
  })
  sync()
})()
