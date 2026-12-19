(() => {
 'use strict'
 const $=id=>document.getElementById(id), modal=$('modal'), Film=window.Film, net=window.MatchNet
 const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
 const params=new URLSearchParams(location.search)
 const get=k=>{try{return localStorage.getItem('mc.'+k)}catch{return null}}
 const put=(k,v)=>{try{localStorage.setItem('mc.'+k,v)}catch{}}
 let watching=params.get('watch')==='1'||(!local&&params.has('round'))
 let guest=!watching&&!params.has('round')&&(!local||params.get('guest')==='1')
 let linked=params.get('round'),practice=local&&!params.has('round')&&!watching&&!guest,en=get('lang')==='en'
 let checkedClips=null,watchError=''
 let state=null,choice=null,busy=false,initializing=practice||watching,refreshing=false,elapsed=0,epoch=0,tm
 const t=(a,b)=>en?b:a
 const txt=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
 const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node}
 const short=a=>a.slice(0,6)+'…'+a.slice(-4)
 const clock=n=>[Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,'0')).join(':')
 const amount=s=>(en?s.prize:s.prize.replace('.',','))+(s.chainId===10143?' test MON':t(' test birimi',' test units'))
 const record=s=>'ballot.'+s.chainId+'.'+s.address+'.'+s.account
 const ballot=s=>s?.hasVoted?get(record(s)):null
 const pick=s=>s.votesA===s.votesB?null:s.votesA>s.votesB?0:1
 const name=n=>n===0?t('Tokyo treni','Tokyo Express'):t('Kâğıttan tekne','Folded waves')
 const left=()=>state?Math.max(0,state.deadline-state.now-Math.floor((performance.now()-elapsed)/1000)):0
 function toast(s){clearTimeout(tm);txt('toast',s);tm=setTimeout(()=>txt('toast',''),4300)}
 function pop(title,markup=''){
  txt('dt',title);$('body').innerHTML=markup;txt('derr','')
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
 }
 $('close').onclick=()=>modal.close()
 modal.onclick=e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}}
 let clipCheck
 function digests(){return clipCheck??=computeDigests().catch(error=>{clipCheck=null;throw error})}
 async function computeDigests(){
  const entries=await Promise.all(['city','sea'].map(async key=>{
   const r=await fetch(key+'.mp4',{cache:'no-store'})
   if(!r.ok)throw Error(t('Klip okunamadı.','Cannot read clip.'))
   const bytes=await r.arrayBuffer()
   return [key,ethers.hexlify(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))]
  }))
  return Object.fromEntries(entries)
 }
 async function verify(s){
  if(!s)return
  const d=await digests()
  if(s.hashA!==d.city||s.hashB!==d.sea)throw Error(t('Klipler sözleşmeyle eşleşmiyor.','The clips do not match this round.'))
 }
 let session=get('session')
 if(practice&&!/^[0-9a-f-]{36}$/.test(session)){session=crypto.randomUUID();put('session',session)}
 async function api(op='',value){
  const r=await fetch('/api/practice'+(op?'/'+op:''),{
   method:op?'POST':'GET',cache:'no-store',headers:{'x-session':session,'Content-Type':'application/json'},
   body:value===undefined?undefined:JSON.stringify({choice:value})
  })
  const d=await r.json()
  if(!r.ok)throw Error(d.error)
  return d.state
 }
 function install(s){
  if(s && state && s.address===state.address && s.chainId===state.chainId && s.account===state.account && !s.txHash && state.txHash && state.finalized===s.finalized && state.paid===s.paid){
   Object.assign(s,{txHash:state.txHash,blockNumber:state.blockNumber,event:state.event})
  }
  if(!s||!state||state.address!==s.address||state.now!==s.now)elapsed=performance.now()
  state=s;render()
 }
 function setup(host=false){
  const target=host||watching&&!state?null:linked
  window.openSetup({en,pop,linked:target,host,digests,ready:(s,readOnly=false)=>{
   ++epoch;practice=false;guest=false;watching=readOnly;watchError='';linked=s.address;busy=false;initializing=false
   const url=new URL(location.href)
   for(const key of ['guest','watch','tx'])url.searchParams.delete(key)
   url.searchParams.set('round',linked)
   if(watching)url.searchParams.set('watch','1')
   if(watching&&s.txHash)url.searchParams.set('tx',s.txHash)
   history.replaceState({},'',url)
   modal.close();install(s)
  }})
 }
 $('network').onclick=()=>watching?details():setup()
 $('openVote').onclick=()=>setup()
 $('hostRound').onclick=()=>setup(true)
 $('guestConnect').onclick=()=>$('how').click()
 const cutId=()=>choice===0?'filmA':'filmB'
 function saved(){
  try{
   const ids=JSON.parse(get('saved'))
   return Array.isArray(ids)?[...new Set(ids.filter(x=>['filmA','filmB','intro','city','sea','demo'].includes(x)))]:[]
  }catch{return []}
 }
 function list(){
  const ids=saved(),active=ids.includes(cutId())
  $('saveCut').setAttribute('aria-pressed',String(active))
  txt('saveLabel',active?t('Kaydedildi','Saved'):t('Kaydet','Save'))
  txt('myList',t('Kaydettiğin filmler','Your saved films')+(ids.length?' · '+ids.length:''))
 }
 $('saveCut').onclick=()=>{
  if(!guest||choice===null)return
  const ids=saved(),id=cutId(),remove=ids.includes(id)
  const next=remove?ids.filter(x=>x!==id):[id,...ids]
  try{localStorage.setItem('mc.saved',JSON.stringify(next))}
  catch{return toast(t('Tarayıcı kaydetmeye izin vermedi.','Browser storage is unavailable.'))}
  list()
  toast(remove?t('Listenden kaldırıldı.','Removed from your list.'):t('Bu cihazda profiline kaydedildi.','Saved to your profile on this device.'))
 }
 window.addEventListener('storage',e=>{if(e.key==='mc.saved')list()})
 window.addEventListener('pageshow',list)
 $('shareCut').onclick=async()=>{
  if(!guest||choice===null)return
  const url=new URL('explore.html#'+cutId(),location.href).href
  const title='MATCHCUT · '+name(choice)
  if(navigator.share)try{await navigator.share({title,url});return}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(url);toast(t('Film bağlantısı kopyalandı.','Film link copied.'))}
  catch{pop(title);$('body').append(el('code',url))}
 }
 function guestPrompt(){
  const first=$('intro'),selected=choice!==null
  const running=!first.paused&&!first.ended
  const full=selected&&Number($('seek').max)>18
  const complete=full&&$('player').classList.contains('at-cut')
  const label=selected?(complete?t('Tekrar izle','Replay'):t('Tam filmi izle','Play full film'))+'  ·  00:21  ▶':
   running?t('Duraklat  Ⅱ','Pause  Ⅱ'):
   first.ended?t('Açılışı tekrar izle  ↻','Replay opening  ↻'):
   first.currentTime>0?t('Devam et  ▶','Resume  ▶'):t('Açılışı izle  ·  00:16  ▶','Play opening  ·  00:16  ▶')
  txt('action',label)
  txt('note',selected?t('Önizleme oy sayılmaz. Oy için açık bir tura katıl.','Preview only. Join an open round to vote.'):t('Cüzdan gerekmez.','No wallet needed.'))
 }
 function showCut(){
  if(choice===null)$('smallPlay').click()
  else Film.winner(choice,'')
  const r=$('player').getBoundingClientRect()
  if(r.top<0||r.bottom>innerHeight)$('player').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  guestPrompt()
 }
 function claim(){
  pop(t('Ödülü al','Collect prize'),'<form id="payout"><label>'+t('Alıcı adresi','Recipient address')+'<input id="recipient" required placeholder="0x…" pattern="0x[0-9a-fA-F]{40}"></label><button class="primary">'+t('Ödemeyi onayla','Confirm payout')+'</button></form>')
  $('payout').onsubmit=e=>{e.preventDefault();const to=$('recipient').value;modal.close();act('claim',to)}
 }
 function action(){
  if(watching&&!state)return initializing?'loading':'retry'
  if(watching&&!state.finalized)return 'join'
  if(!state)return practice?'start':'connect'
  if(state.finalized){
   if(!state.paid && !practice && state.account===state.winner)return 'claim'
   return pick(state)===null?'details':'replay'
  }
  if(!left())return 'finalize'
  if(state.hasVoted)return 'wait'
  return choice===null?'pick':'vote'
 }
 function timer(){
  if(guest){guestPrompt();return}
  const s=state,op=action(),n=left()
  txt('status',!s?(practice?t('Hazır','Ready'):'—'):s.finalized?t('Bitti','Final'):n?clock(n):t('Kapandı','Closed'))
  const button={
   loading:t('Tur doğrulanıyor…','Verifying round…'),retry:t('Yeniden dene','Try again'),
   join:n?t('Oy için cüzdanı bağla  →','Connect to vote  →'):t('Sonuçlandırmak için bağlan  →','Connect to finalize  →'),
   start:t('Oylamayı başlat  →','Start voting  →'),connect:t('Cüzdanı bağla  →','Connect wallet  →'),
   pick:t('Önce bir sahne seç','Choose a cut first'),vote:t('Oy ver','Vote')+'   ·   '+name(choice),
   wait:t('Oy kaydedildi  ✓','Vote recorded  ✓'),finalize:t('Turu sonuçlandır  →','Finalize round  →'),
   replay:t('Kazanan filmi izle  ▶','Watch winning film  ▶'),details:t('İade kaydını gör','View refund record'),
   claim:t('Ödülü al','Collect prize')
  }
  txt('action',busy?t('İşlem onayı bekleniyor…','Waiting for confirmation…'):button[op])
  $('action').disabled=initializing||busy||op==='wait'||op==='pick'
  $('network').disabled=$('reset').disabled=busy
  for(const id of ['A','B','nextA','nextB'])$(id).disabled=busy
  const voted=ballot(s)
  const chosen=choice===null?'':['A','B'][choice]
  const tie=s?.finalized && pick(s)===null
  const badge=s?.finalized?(tie?t('Beraberlik','Tie'):t('Kazanan','Winner')+' · '+name(pick(s))):
    s?.hasVoted?(voted?t('Verdiğin oy','Your vote')+' · '+voted+'  /  '+name(voted==='A'?0:1):t('Oy onaylandı.','Vote recorded.')):
    chosen?t('Seçili final','Your pick')+' · '+chosen+'  /  '+name(choice):t('Bir final seç','Pick an ending')
  $('ballot').hidden=!chosen&&!s
  txt('selection',badge)
  txt('ballotTime',s&&!s.finalized?clock(n):'')
  const info=watching&&!s?(watchError||t('Sözleşme ve klipler kontrol ediliyor.','Checking contract and clips.')):
   watching&&watchError?watchError:
   watching&&s.receiptUnavailable?t('Tur doğrulandı. İşlem makbuzu doğrulanamadı.','Round verified. Receipt not verified.'):
   watching&&!s.finalized?(n?t('İzlemek ücretsiz. Oy için test MON gerekir.','Free to watch. Voting requires test MON.'):t('Oylama kapandı. Herkes sonucu açıklayabilir.','Voting closed. Anyone can finalize.')):
   !s?(practice?(choice===null?t('25 sn yerel prova · Cüzdan gerekmez','25s local rehearsal · No wallet needed'):t('25 sn süre · Sonraki adımda oyunu onayla.','Starts a 25s round. Confirm your vote next.')):t('Oy vermek için test cüzdanını bağla.','Connect a test wallet to vote.')):
   s.finalized?(s.paid?(tie?t('Ödül iade edildi.','Prize refunded.'):t('Ödül aktarıldı.','Prize sent.')):t('Ödeme bekliyor.','Payment pending.')):
   !n?t('Oylama kapandı. Sonucu herkes açıklayabilir.','Voting closed. Anyone can finalize.'):
   s.hasVoted?t('Süre dolunca turu sonuçlandırabilirsin.','You can finalize once voting closes.'):t('Tek oy hakkın var. Onaydan sonra değişmez.','One vote per wallet. You can’t change a confirmed vote.')
  txt('note',info)
 }
 function render(){
  const s=state,done=s?.finalized
  document.body.classList.toggle('isGuest',guest)
  $('roundActions').hidden=!(guest||watching&&!s&&watchError)
  $('tally').hidden=!s
  if(s){
   const total=s.votesA+s.votesB
   const percent=total?Math.round(100*s.votesA/total):0
   const label=n=>en?n+'%':'%'+n
   txt('tallyA',total?'A  '+label(percent):'A')
   txt('tallyB',total?label(100-percent)+'  B':'B')
   txt('tallyCount',total?total+t(' oy',total===1?' vote':' votes'):t('Henüz oy yok','No votes yet'))
   $('shareA').style.width=(total?100*s.votesA/total:0)+'%'
   $('shareB').style.width=(total?100*s.votesB/total:0)+'%'
  }
  const showProof=s?.chainId===10143&&s.hasVoted&&s.event==='Voted'&&s.txHash&&!done
  $('voteProof').hidden=!showProof
  if(showProof)$('voteProof').href='https://testnet.monadvision.com/tx/'+s.txHash
  $('stats').hidden=guest
  $('cutStats').hidden=$('pilot').hidden=!guest
  $('roundBar').hidden=guest
  $('cutTools').hidden=!guest||choice===null
  list()
  txt('question',done?t('Tur sonucu','Round result'):s?.hasVoted?t('Oy onaylandı','Vote recorded'):watching?t('Film oylaması','Film vote'):t('Finali sen seç','Choose the ending'))
  txt('lead',guest?t('Uçak trene mi dönüşsün, tekneye mi? İki finali de izle. Oy için tur bağlantını aç.','Train or boat? Preview both endings. Open a round invitation to vote.'):done?t('Oylama kapandı. İki finali de izleyebilirsin.','Voting is closed. Watch either ending.'):
   watching?t('İki sahneyi de izle. Oylar ve sonuç ağdan gelir.','Watch both cuts. Votes and results come from the network.'):
   s?.hasVoted?t('İki sahneyi de tekrar izleyebilirsin. Verdiğin oy aynı kalır.','Replaying the clips won’t change your vote.'):
   t('İzlemek için bir final seç. “Oy ver” ile onayla.','Tap a card to preview. Press “Vote” to confirm.'))
  txt('net',practice?t('Yerel prova','Local demo'):s?.chainId===31337?t('Yerel test','Local test'):'Monad Testnet')
  txt('prize',s?amount(s):practice?t('0,01 test birimi','0.01 test units'):'—')
  txt('ballots',s?String(s.votesA+s.votesB):practice?'0':'—')
  txt('where',practice?'Ganache · 31337':s?.chainId===31337?t('Yerel ağ · 31337','Local · 31337'):'Monad Testnet · 10143')
  txt('netnote',watching?(s?t('İzleme modu','Read only'):t('Bağlı değil','Not connected')):practice?t('Yerel prova · Test bakiyesi','Local rehearsal · Test funds'):s?short(s.account):t('Bağlantı yok','Not connected'))
  $('share').hidden=practice||!s
  $('reset').hidden=!practice||!s
  for(const [i,k] of ['A','B'].entries()){
   $(k).setAttribute('aria-pressed',String(choice===i))
   const n=s?.['votes'+k]
   $(k).classList.toggle('voted',ballot(s)===k)
   $(k).classList.toggle('won',!!done&&pick(s)===i)
   $(k).setAttribute('aria-describedby','score'+k)
   txt('score'+k,s?n+t(' oy',n===1?' vote':' votes'):'')
  }
  const result=$('result')
  result.hidden=!done
  if(done){
   const tie=pick(s)===null
   const line=s.paid?(tie?t('Ödül iade edildi','Prize refunded'):t('Ödül ödendi','Prize paid')):t('Ödeme bekliyor','Payment pending')
   const receipt=el('button',s.receiptUnavailable?t('Tur kaydı ↗','Round details ↗'):t('Makbuz ↗','Receipt ↗'));receipt.onclick=details
   result.replaceChildren(el('strong',line),amount(s)+(s.receiptUnavailable&&s.paid?'':' → '+short(s.recipient||s.winner)),receipt)
  }
  if(guest){
   $('ballot').hidden=choice===null
   txt('selection',choice===null?'':t('Senin finalin','Your ending')+' · '+name(choice))
   txt('ballotTime','')
  }
  timer()
 }
 async function act(op,value){
  if(busy||watching)return
  busy=true;timer()
  const token=++epoch
  try {
   if(op==='vote')await verify(state)
   if(token!==epoch)return
   const s=practice?await api(op,value):await net[op](value)
   if(token!==epoch)return
   if(op==='start')await verify(s)
   if(op==='claim')s.recipient=value
   if(token!==epoch)return
   if(op==='vote'&&s.hasVoted)put(record(s),value===0?'A':'B')
   if(op==='reset'){choice=null;Film.reset()}
   install(s)
   if(op==='finalize' && pick(s)!==null){
    choice=pick(s);render();Film.winner(choice,s.winner)
   }
  }catch(e){
   const cancelled=e.code===4001||e.code==='ACTION_REJECTED'||e.data?.originalError?.code===4001
   toast(cancelled?t('İşlem iptal edildi.','Request cancelled.'):String(e.shortMessage||e.message).slice(0,200))
  }
  finally{if(token===epoch){busy=false;timer()}}
 }
 $('action').onclick=()=>{
  if(guest)return showCut()
  const op=action()
  if(op==='retry')startRead()
  else if(op==='join')setup()
  else if(op==='connect')setup()
  else if(op==='claim')claim()
  else if(op==='details')details()
  else if(op==='replay'){choice=pick(state);render();Film.winner(choice,state.winner)}
  else if(['start','vote','finalize'].includes(op))act(op,op==='vote'?choice:undefined)
 }
 $('reset').onclick=()=>act('reset')
 for(const [i,k] of ['A','B'].entries())$(k).onclick=()=>{choice=i;Film.play(i);render()}
 $('share').onclick=async()=>{
  const url=new URL(location.href)
  if(state?.chainId===10143)url.searchParams.set('watch','1')
  if(state?.txHash && state.paid)url.searchParams.set('tx',state.txHash)
  try{await navigator.clipboard.writeText(url.href);toast(t('Tur bağlantısı kopyalandı.','Round link copied.'))}
  catch{pop(t('Tur bağlantısı','Round link'));$('body').append(el('code',url.href))}
 }
 function details(){
  const s=state
  pop(s?.finalized?t('Ödeme kaydı','Payout record'):t('Tur kaydı','Round details'))
  const body=$('body')
  if(!s){body.append(el('p',watching?(watchError||t('Tur doğrulanıyor…','Verifying round…')):practice?t('Kayıt için yerel provayı başlat.','Start a rehearsal to view the record.'):t('Cüzdan bağlayıp bir tur seç.','Connect a wallet and select a round.')));return}
  const row=(k,v)=>{body.append(el('span',k),el('code',v))}
  body.append(el('b',s.chainId===31337?t('Yerel test · 31337','Local test · 31337'):'Monad Testnet · 10143'))
  const tie=pick(s)===null
  const status=s.finalized?(s.paid?(tie?t('İade edildi','Refunded'):t('Ödendi','Paid')):t('Beklemede','Pending')):t('Ödül kilitli','Prize locked')
  body.append(el('p',status+' · '+amount(s)+'   /   A '+s.votesA+'  —  B '+s.votesB))
  if(s.finalized)row(tie?t('İade · Destekçi','Refund · Sponsor'):name(pick(s)),s.winner)
  if(watching&&s.receiptUnavailable){
   body.append(el('p',t('İşlem makbuzu doğrulanamadı. Sonuç sözleşmeden okundu.','Could not verify the receipt. The result comes from the contract.')))
   const retry=el('button',t('Yeniden dene','Try again'));retry.onclick=()=>{modal.close();startRead()}
   body.append(retry)
  }
  if(s.recipient&&s.recipient!==s.winner)row(t('Alıcı','Recipient'),s.recipient)
  if(s.txHash){
   if(watching)body.append(el('b',t('İşlem doğrulandı ✓','Transaction verified ✓')))
   row(s.event+'  ·  '+t('Blok','Block')+' '+s.blockNumber,s.txHash)
   if(s.chainId===10143){
    const link=el('a',t('İşlemi görüntüle ↗','View transaction ↗'))
    link.href='https://testnet.monadvision.com/tx/'+s.txHash;link.target='_blank';link.rel='noopener noreferrer';body.append(link)
   }
  }
  row(t('Sözleşme','Contract'),s.address)
  if(watching){
   const link=el('a',t('Sözleşmeyi görüntüle ↗','View contract ↗'))
   link.href='https://testnet.monadvision.com/address/'+s.address;link.target='_blank';link.rel='noopener noreferrer';body.append(link)
  }
  const extra=el('details','');extra.append(el('summary',t('Klipler ve cüzdanlar','Clips and wallets')))
  for(const [k,v] of [['A · SHA-256',s.hashA],['B · SHA-256',s.hashB],['A · Tokyo',s.creatorA],['B · '+t('Ege','Aegean'),s.creatorB],[t('Destekçi','Sponsor'),s.sponsor],[t('İzleyici adresi','Viewer wallet'),s.account]])if(v)extra.append(el('span',k),el('code',v))
  body.append(extra)
 }
 $('more').onclick=details
 $('how').onclick=()=>{
  pop(t('Nasıl çalışır?','How it works'))
  for(const line of [
   guest?t('A veya B ile son sahneyi seç. Tam filmi izle, kaydet veya bağlantısını paylaş. Seçimin oy sayılmaz.','Choose A or B. Play, save or share your cut. Your personal choice does not cast a vote.'):
   watching?t('Bu bağlantı salt okunur. Sözleşme kodu ve iki klip kontrol edilir. Cüzdan gerekmez.','This link is read only. The contract code and both clips are checked. No wallet is needed.'):
   t('A veya B ile finali önizle. Film oynarken yaptığın seçim, açılıştan sonra gösterilir. “Oy ver” düğmesiyle seçimini onayla.','Preview either ending with A or B. During the opening, your pick plays next. Press “Vote” to confirm.'),
   t('Destekçi ödülü sözleşmeye yatırır. Her adres bir kez oy verebilir. Oylar herkese açıktır.','The sponsor locks the prize. Each wallet gets one public vote.'),
   t('Süre bitince herkes turu sonuçlandırabilir. Ödül kazanan üreticiye gider. Eşitlikte destekçiye döner.','Anyone can finalize after voting ends. The winning creator gets the prize. A tie refunds the sponsor.'),
   practice?t('Bu özel prova yerel Ganache ağında çalışır. Monad Testnet için üstteki ağ düğmesini kullan.','This private rehearsal runs locally on Ganache. Use the network button above for Monad Testnet.'):t('Test MON kullanılır. Cüzdan işlem ücretlerini de gösterir.','Use test MON. Your wallet shows network fees.')
  ])$('body').append(el('p',line))
 }
 const labels=[...document.querySelectorAll('[data-en]')].map(node=>[node,node.textContent])
 function language(){
  document.documentElement.lang=en?'en':'tr';txt('lang',t('EN','TR'))
  for(const [node,tr] of labels)node.textContent=t(tr,node.dataset.en)
  Film.lang(en);render()
 }
 $('lang').onclick=()=>{en=!en;put('lang',en?'en':'tr');language()}
 function disconnect(){
  if(practice||watching||!state)return
  ++epoch;busy=false;install(null)
  toast(t('Ağ veya hesap değişti. Yeniden bağlan.','Account or network changed. Reconnect.'))
 }
 for(const ev of ['chainChanged','accountsChanged','disconnect'])window.ethereum?.on?.(ev,disconnect)
 async function refresh(initial=false){
  if(refreshing||busy||(!initial&&(!state||state.finalized&&!practice&&(!watching||state.paid)))||document.hidden&&!initial)return
  const token=epoch
  refreshing=true
  try{
   let s
   if(watching){
    if(!ethers.isAddress(linked))throw Error(t('Geçerli bir tur adresi gerekli.','A valid round address is required.'))
    if(initial||!checkedClips)checkedClips=await digests()
    s=await net.observe(linked,checkedClips.city,checkedClips.sea,new URL(location.href).searchParams.get('tx'))
    if(token!==epoch)return
    watchError=''
   }else{
    s=practice?await api():await net.read()
    if(initial||s?.address!==state?.address)await verify(s)
   }
   if(token===epoch&&!busy)install(s)
  }catch(e){
   if(token!==epoch||busy)return
   if(watching){
    watchError=en?'Unable to verify the round. Check the address and connection.':String(e.message||'Tur doğrulanamadı.').slice(0,100)
    if(initial)install(null)
    else timer()
   }else if(initial)toast(e.message)
  }
  finally{refreshing=false}
 }
 function startRead(){
  if(refreshing)return
  initializing=true;watchError='';render()
  refresh(true).finally(()=>{initializing=false;timer()})
 }
 language()
 if(practice||watching)startRead()
 setInterval(timer,300)
 setInterval(()=>refresh(),practice?2500:15000)
})()
