(() => {
  'use strict'
  window.openSetup = function openSetup({en,pop,ready,linked,host=false,digests}) {
    const t = (tr,english)=>en?english:tr
    const $ = id=>document.getElementById(id)
    const local = ['127.0.0.1','localhost','[::1]'].includes(location.hostname)
    const address = 'required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="0x…" maxlength="42" pattern="0x[0-9a-fA-F]{40}"'
    const invite=!host&&!linked
    const hint=host?t('İki finalin üreticilerini, süreyi ve ödülü belirle. Tur başlayınca bağlantıyı paylaş.','Set two recipients, a duration and a prize. Share the link when the round starts.'):
      linked?t('Bağlanmak oy vermez. Seçimini ayrıca cüzdanında onaylayacaksın.','Connecting won’t cast a vote. Approve your choice separately in your wallet.'):
      t('Bağlantıyı yapıştır. Oyları ve kalan süreyi cüzdansız gör.','Paste an invitation to see the tally and time left without a wallet.')
    pop(host?t('Ödüllü tur aç','Host a round'):linked?t('Cüzdanla katıl','Join with a wallet'):t('Oylamaya katıl','Join a vote'),`
      <section id="setup">
        <div class="micro">Monad Testnet · 10143${local?t(' veya yerel test · 31337',' or local test · 31337'):''}</div>
        <p id="roundHint">${hint}</p>
        <form id="joinRound" ${invite?'':'hidden'}>
          <label>${t('Tur bağlantısı veya sözleşme adresi','Round link or contract address')}<input id="roundAddress" ${address}></label>
          <button id="joinSubmit" class="primary" type="submit">${t('Turu görüntüle →','View round →')}</button>
        </form>
        <div id="sample" ${invite?'':'hidden'}>${t('Davetin yok mu?','No invitation?')} <a id="exampleRound">${t('Tokyo’nun kazandığı turu gör ↗','See the Tokyo result ↗')}</a></div>
        <button type="button" id="connectWallet" class="${invite?'alternate':'primary'}">${invite?t('Doğrudan cüzdanla katıl','Join directly with wallet'):t('Cüzdanı bağla','Connect wallet')}</button>
        <small id="walletHint">${t('Oy için test MON gerekir. Güvenlik uyarısı görürsen bağlanma.','Voting requires test MON. Do not connect if you see a security warning.')}</small>
        <div id="setupAccount" hidden>
          <b id="setupNetwork"></b><code id="setupAddress"></code>
        </div>
        <div id="setupForms" hidden>
          <details id="newRound" ${host?'open':''}>
            <summary>${t('Yeni tur oluştur','Create a new round')}</summary>
            <form id="deployRound">
              <label>${t('A · Tokyo üreticisinin cüzdanı','A · Tokyo creator wallet')}<input id="creatorA" ${address}></label>
              <label>${t('B · Ege üreticisinin cüzdanı','B · Aegean creator wallet')}<input id="creatorB" ${address}></label>
              <label>${t('Süre (saniye)','Duration (seconds)')}<input id="seconds" type="number" min="20" max="86400" step="1" value="180" required></label>
              <label id="prizeField"><span id="prizeLabel"></span><input id="prizeAmount" type="text" inputmode="decimal" maxlength="30" required value="0.01"></label>
              <p>${t('Onayladığında ödül sözleşmeye aktarılır ve tur başlar. Ağ ücreti ayrıca alınır. Eşitlikte ödül sana döner.','Once you confirm, the prize goes to the contract and voting starts. Network fees are extra. A tie returns the prize to you.')}</p>
              <button class="primary" type="submit">${t('Ödülü yatır ve turu başlat','Fund and start round')}</button>
            </form>
          </details>
        </div>
        <span id="setupStatus" role="status"></span>
      </section>`)
    const root=$('setup'),status=$('setupStatus'),err=$('derr'),connect=$('connectWallet')
    const net=window.MatchNet
    const msg=(tr,eng)=>{status.textContent=t(tr,eng)}
    const active=()=>root.isConnected && root.closest('dialog')?.open!==false
    const input=$('roundAddress')
    $('exampleRound').href=$('pilotProof').href
    input.value=linked||''
    let tx=null,connected=false
    input.removeAttribute('maxlength')
    input.placeholder='https://…?round=0x… / 0x…'
    input.oninput=()=>{
      const raw=input.value.trim()
      tx=null
      input.setCustomValidity('')
      input.value=raw
      try{
        const url=new URL(raw)
        if(url.origin===location.origin&&url.searchParams.has('round')){
          input.value=url.searchParams.get('round')
          const hash=url.searchParams.get('tx')
          if(/^0x[0-9a-f]{64}$/i.test(hash))tx=hash
        }
      }catch{}
      if(input.value&&!valid())input.setCustomValidity(t('MATCHCUT tur linkini veya 0x ile başlayan tam adresi gir.','Enter a MATCHCUT invitation or a complete 0x address.'))
    }
    const valid=()=>window.ethers?.isAddress(input.value)&&window.ethers.getAddress(input.value)!==window.ethers.ZeroAddress
    err.textContent=''
    let busy=false
    async function run(fn,needsWallet=false) {
      if(busy)return
      busy=true
      err.textContent=''
      const controls=root.querySelectorAll('input,button')
      controls.forEach(el=>el.disabled=true)
      try {await fn()} catch(e) {
        if(!active())return
        if(e.code===4001 || e.code==='ACTION_REJECTED'||e.data?.originalError?.code===4001)err.textContent=t('İşlem iptal edildi.','Request cancelled.')
        else if(needsWallet&&!window.ethereum?.request)err.textContent=t('Cüzdan bulunamadı. Telefonda bağlantıyı cüzdanının tarayıcısında aç. Bilgisayarda cüzdan eklentisi gerekiyor.','Wallet not found. Open this link in your wallet’s browser on mobile or use a wallet extension on desktop.')
        else if(e.code===-32002)err.textContent=t('Cüzdanda açık olan isteği kontrol et.','Check the pending request in your wallet.')
        else err.textContent=String(e.shortMessage||e.message||e).slice(0,280)
      } finally {
        controls.forEach(el=>el.disabled=false)
        status.textContent=''
        busy=false
      }
    }
    connect.onclick=()=>{
      if(!host&&input.value&&!valid()){
        err.textContent=t('Geçerli bir tur adresi gir.','Enter a valid round address.')
        input.reportValidity()
        return
      }
      return run(connectToRound,true)
    }
    async function connectToRound(){
      msg('Cüzdan bağlantısını onayla.','Approve the connection in your wallet.')
      const {account,chainId}=await net.connect()
      if(!active())return
      $('setupAddress').textContent=account
      $('setupNetwork').textContent=chainId===10143?'Monad Testnet · 10143':t('Yerel test · 31337','Local test · 31337')
      $('prizeLabel').textContent=chainId===10143?t('Ödül (test MON)','Prize (test MON)'):t('Ödül (yerel test birimi)','Prize (local test units)')
      $('setupForms').hidden=$('setupAccount').hidden=false
      connected=true
      $('joinRound').hidden=host
      $('joinSubmit').textContent=t('Tura katıl','Join round')
      $('sample').hidden=$('walletHint').hidden=true
      $('roundHint').textContent=host?hint:t('Tura katıldıktan sonra finali seçip oyunu onayla.','Join the round, choose an ending and confirm your vote.')
      connect.className='alternate'
      connect.textContent=t('Bağlantıyı yenile','Reconnect wallet')
      if(!host && valid()){
        msg('Tur ve klipler doğrulanıyor…','Checking round and clips…')
        const {city,sea}=await digests()
        if(!active())return
        const state=await net.load(input.value,city,sea)
        if(active())await ready(state)
      }
    }
    for (const form of root.querySelectorAll('form')) {
      form.onsubmit=event=>{
        event.preventDefault()
        run(async()=>{
          const join=form.id==='joinRound'
          const get=id=>$(id).value.trim()
          const address=get('roundAddress'),a=get('creatorA'),b=get('creatorB')
          const duration=Number(get('seconds')),amount=get('prizeAmount').replace(',','.')
          if(join&&!valid())throw Error(t('Geçerli bir tur adresi gir.','Enter a valid round address.'))
          if(!join){
            if(a.toLowerCase()===b.toLowerCase())throw Error(t('İki farklı üretici adresi gir.','Enter two distinct creator addresses.'))
            if(!/^\d+(?:\.\d{1,18})?$/.test(amount)||!/[1-9]/.test(amount))throw Error(t('Geçerli bir ödül tutarı gir.','Enter a positive prize amount.'))
          }
          msg('Klipler doğrulanıyor…','Checking clip digests…')
          const {city,sea}=await digests()
          if(!active())return
          if(join)msg('Tur doğrulanıyor…','Verifying round…')
          else msg('Tutarı ve ağı cüzdanda kontrol et.','Check the amount and network in your wallet.')
          const readOnly=join&&!connected
          const state=await (readOnly?net.observe(address,city,sea,tx):join?net.load(address,city,sea):net.deploy(a,b,city,sea,duration,amount))
          if(active())await ready(state,readOnly)
        })
      }
    }
  }
})()
