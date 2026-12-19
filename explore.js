(() => {
'use strict'
const $=id=>document.getElementById(id)
const player=$('cinema'),movie=$('movie'),search=$('query')
let en=false
try{en=localStorage.getItem('mc.lang')==='en'}catch{}
const t=(tr,eng)=>en?eng:tr
if(en){
 document.documentElement.lang='en'
 document.title='Explore · MATCHCUT'
 for(const el of document.querySelectorAll('.archive [data-en],#cinema [data-en]'))el.textContent=el.dataset.en
 search.placeholder='Search films or cities'
 search.setAttribute('aria-label',search.placeholder)
}
$('closePlayer').setAttribute('aria-label',t('Kapat','Close'))
const route='Kayseri Venice Venedik Paris London Londra New York NYC'
const works=[
 {id:'intro',kind:'clip',image:'intro',time:'0:16',tag:t('AÇILIŞ','OPENING'),
  title:t('Kâğıt Uçak · Dünya Turu','Paper Plane · World Tour'),place:'Kayseri → New York',terms:route,
  story:t('Bir kâğıt uçak Kayseri’den yola çıkıp Venedik, Paris ve Londra üzerinden New York’a ulaşıyor.','A paper plane travels from Kayseri to New York via Venice, Paris and London.')},
 {id:'filmA',kind:'film',image:'paris',time:'0:21',tag:t('TAM FİLM  /  A','FULL CUT  /  A'),
  title:t('Kâğıt Uçak · Tokyo','Paper Plane · Tokyo'),place:'Kayseri → Tokyo',terms:route+' Japan Japonya train tren',
  story:t('A kurgusunda dünya turu Tokyo’da bir hızlı trenle bitiyor.','Cut A follows the whole journey, ending on a bullet train in Tokyo.')},
 {id:'filmB',kind:'film',image:'venice',time:'0:21',tag:t('TAM FİLM  /  B','FULL CUT  /  B'),
  title:t('Kâğıt Uçak · Ege','Paper Plane · Aegean'),place:t('Kayseri → Ege Denizi','Kayseri → Aegean Sea'),terms:route+' Ege Aegean boat tekne',
  story:t('B kurgusunda dünya turu Ege’de bir kâğıt tekneyle bitiyor.','Cut B follows the whole journey, ending on a paper boat in the Aegean.')},
 {id:'city',kind:'clip',image:'city',time:'0:05',tag:t('FİNAL  /  A','ENDING  /  A'),
  title:t('Tokyo treni','Tokyo Express'),place:'New York → Tokyo',terms:'NYC Japan Japonya train tren',
  story:t('A finalinde uçak Tokyo ışıklarının arasında hızlı trene dönüşüyor.','In ending A, the plane folds into a bullet train among the lights of Tokyo.')},
 {id:'sea',kind:'clip',image:'sea',time:'0:05',tag:t('FİNAL  /  B','ENDING  /  B'),
  title:t('Kâğıttan tekne','Folded waves'),place:t('New York → Ege Denizi','New York → Aegean Sea'),terms:'NYC Ege Aegean boat tekne',
  story:t('B finalinde uçak Ege’ye iniyor ve bir tekneye dönüşüyor.','In ending B, the plane touches down on the Aegean Sea and turns into a boat.')},
 {id:'demo',kind:'demo',image:'london',time:'1:17',tag:t('TANITIM','DEMO'),
  title:t('MATCHCUT nasıl çalışır?','How does MATCHCUT work?'),place:t('Türkçe sesli anlatım','Turkish narration'),terms:'demo monad testnet tanitim',
  story:t('İki finalin nasıl oylanacağını ve ödülün nasıl belirlendiğini izle.','See how viewers vote on two endings and how the prize is decided.')}
]
const ids=new Map(works.map(w=>[w.id,w]))
function read(){
 try{
  const data=JSON.parse(localStorage.getItem('mc.saved'))
  if(Array.isArray(data))return [...new Set(data.filter(id=>ids.has(id)))]
 }catch{}
 return []
}
let filter='all',saved=read(),visible=[],current=null
let toastTimer,dialogTimer
function say(s){
 const inPlayer=player.open
 const el=$(inPlayer?'playerStatus':'message')
 el.textContent=s
 if(inPlayer){
  clearTimeout(dialogTimer)
  dialogTimer=setTimeout(()=>el.textContent='',3100)
 }else{
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.textContent='',2400)
 }
}
function mark(button,w){
 const active=saved.includes(w.id)
 const label=active?t('Kaldır','Remove'):t('Kaydet','Save')
 button.setAttribute('aria-pressed',String(active))
 button.setAttribute('aria-label',label+' · '+w.title)
 button.title=label
 if(button.id==='keep')button.querySelector('span').textContent=label
}
function toggle(w){
 saved=read()
 const remove=saved.includes(w.id)
 const next=remove?saved.filter(id=>id!==w.id):[w.id,...saved]
 try{localStorage.setItem('mc.saved',JSON.stringify(next))}
 catch{say(t('Tarayıcı kaydetmeye izin vermedi.','Browser storage is unavailable.'));return}
 saved=next
 render()
 say(remove?t('Listenden kaldırıldı.','Removed from your list.'):t('Profiline kaydedildi.','Saved to your profile.'))
 if(!player.open){
  const button=$('grid').querySelector('[data-id="'+w.id+'"] button')||document.querySelector('[data-category="saved"]')
  button.focus({preventScroll:true})
 }
}
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i')
function render(){
 const words=norm(search.value.trim()).split(/\s+/)
 const source=filter==='saved'?saved.map(id=>ids.get(id)):works.filter(w=>filter==='all'||w.kind===filter)
 visible=source.filter(w=>{
  const text=norm([w.title,w.place,w.tag,w.terms].join(' '))
  return words.every(word=>text.includes(word))
 })
 $('grid').replaceChildren()
 $('saveCount').textContent=saved.length
 for(const el of document.querySelectorAll('[data-category]'))el.setAttribute('aria-pressed',String(el.dataset.category===filter))
 for(const w of visible){
  const node=$('card').content.firstElementChild.cloneNode(true)
  const q=s=>node.querySelector(s)
  node.dataset.id=w.id
  node.dataset.kind=w.kind
  q('a').href='#'+w.id
  q('img').src=w.image+'.jpg'
  q('h2').textContent=w.title
  q('p').textContent=w.place
  q('.exDuration').textContent=w.time
  q('.exTag').textContent=w.tag
  const button=q('button')
  mark(button,w)
  button.onclick=()=>toggle(w)
  $('grid').append(node)
 }
 $('results').textContent=visible.length+t(' sonuç',' results')
 $('empty').hidden=!!visible.length
 const blank=filter==='saved'&&!saved.length
 $('emptyTitle').textContent=blank?t('Listen henüz boş.','Your list is empty.'):t('Eşleşme yok.','No matches.')
 $('emptyHint').textContent=blank?t('Bir videonun sağ üstündeki simgeyle kaydet.','Use the bookmark in the top right of a video.'):t('Farklı bir şehir veya film adı dene.','Try another city or title.')
 if(current)mark($('keep'),current)
}
for(const button of document.querySelectorAll('[data-category]'))button.onclick=()=>{
 filter=button.dataset.category;render()
}
search.oninput=render
$('clear').onclick=()=>{filter='all';search.value='';render();search.focus()}
function resetPlayer(){
 current=null
 movie.pause()
 movie.removeAttribute('src')
 movie.removeAttribute('poster')
 movie.load()
 if(location.hash&&ids.has(location.hash.slice(1)))history.replaceState(null,'',location.pathname+location.search)
}
function sync(){
 const w=ids.get(location.hash.slice(1))
 if(!w){if(player.open)player.close();return}
 if(current===w&&player.open)return
 current=w
 $('permalink').hidden=true
 $('playerStatus').textContent=''
 $('filmName').textContent=w.title
 $('filmKind').textContent=w.tag+'   /   '+w.time
 $('description').textContent=w.story
 mark($('keep'),w)
 movie.poster=w.image+'.jpg'
 movie.src=w.id+'.mp4'
 if(!player.open)player.showModal()
 movie.play().catch(()=>{}) // Browser policy may require a tap for narrated playback.
}
movie.onerror=()=>{
 if(current&&movie.hasAttribute('src'))$('playerStatus').textContent=t('Videoyu açamadık. Daha sonra tekrar dene.','Video unavailable. Try again later.')
}
$('keep').onclick=()=>{if(current)toggle(current)}
$('closePlayer').onclick=()=>player.close()
player.onclose=()=>{if(!player.open)resetPlayer()}
player.onclick=e=>{
 if(e.target!==player)return
 const r=player.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)player.close()
}
$('next').onclick=()=>{
 const list=visible.length>1&&visible.includes(current)?visible:works
 const next=list[(list.indexOf(current)+1)%list.length]
 history.replaceState(null,'','#'+next.id)
 sync()
}
$('share').onclick=async()=>{
 const url=new URL(location.href)
 url.search=''
 try{
  await navigator.clipboard.writeText(url.href)
  say(t('Link kopyalandı.','Link copied.'))
 }catch{
  $('permalink').value=url.href
  $('permalink').hidden=false
  $('permalink').select()
 }
}
window.addEventListener('hashchange',sync)
window.addEventListener('storage',e=>{if(!e.key||e.key==='mc.saved'){saved=read();render()}})
window.addEventListener('pageshow',e=>{if(e.persisted){saved=read();render();sync()}})
render()
sync()
})()
