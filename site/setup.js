(() => {
  'use strict'
  window.openSetup = function openSetup({en,pop,ready,linked,digests}) {
    const t = (tr,english)=>en?english:tr
    const $ = id=>document.getElementById(id)
    const local = ['127.0.0.1','localhost','[::1]'].includes(location.hostname)
    const address = 'required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="0x…" maxlength="42" pattern="0x[0-9a-fA-F]{40}"'
    pop(t('Tur bağlantısı','Connect to a round'),`
      <section id="setup">
        <p>Monad Testnet · 10143${local?t(' veya yerel test · 31337',' or local test · 31337'):''}</p>
        <p id="roundHint">${linked?t('Bağlanınca tur açılır. Oyunu ayrıca onaylayacaksın.','Connect to open the round. Confirm your vote separately.'):t('Tur bağlantısını veya sözleşme adresini kullan. Oy için test MON gerekir.','Use an invite or contract address. Voting requires test MON.')}</p>
        <button type="button" id="connectWallet" class="primary">${t('Cüzdanı bağla','Connect wallet')}</button>
        <div id="setupAccount" hidden>
          <b id="setupNetwork"></b><code id="setupAddress"></code>
        </div>
        <div id="setupForms" hidden>
          <form id="joinRound">
            <label>${t('Tur bağlantısı veya sözleşme adresi','Round link or contract address')}<input id="roundAddress" ${address}></label>
            <button class="primary" type="submit">${t('Tura katıl','Join round')}</button>
          </form>
          <details id="newRound">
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
    $('roundAddress').value=linked||''
    const input=$('roundAddress')
    input.removeAttribute('maxlength')
    input.placeholder='https://…?round=0x… / 0x…'
    input.oninput=()=>{
      const raw=input.value.trim()
      try{input.value=new URL(raw).searchParams.get('round')||raw}catch{input.value=raw}
    }
    err.textContent=''
    let busy=false
    async function run(fn) {
      if(busy)return
      busy=true
      err.textContent=''
      const controls=root.querySelectorAll('input,button')
      controls.forEach(el=>el.disabled=true)
      try {await fn()} catch(e) {
        if(!active())return
        if(e.code===4001 || e.code==='ACTION_REJECTED')err.textContent=t('İşlem iptal edildi.','Request cancelled.')
        else if(!window.ethereum)err.textContent=t('Bu tarayıcıda cüzdan bulunamadı. Cüzdan eklentisiyle tekrar dene.','No wallet found. Open this page in a browser with a wallet extension.')
        else err.textContent=String(e.shortMessage||e.message||e).slice(0,280)
      } finally {
        controls.forEach(el=>el.disabled=false)
        status.textContent=''
        busy=false
      }
    }
    connect.onclick=()=>run(async()=>{
      $('setupForms').hidden=$('setupAccount').hidden=true
      msg('Cüzdan bağlantısını onayla.','Approve the connection in your wallet.')
      const {account,chainId}=await net.connect()
      if(!active())return
      $('setupAddress').textContent=account
      $('setupNetwork').textContent=chainId===10143?'Monad Testnet · 10143':t('Yerel test · 31337','Local test · 31337')
      $('prizeLabel').textContent=chainId===10143?t('Ödül (test MON)','Prize (test MON)'):t('Ödül (yerel test birimi)','Prize (local test units)')
      $('setupForms').hidden=$('setupAccount').hidden=false
      connect.classList.remove('primary')
      connect.textContent=t('Bağlantıyı yenile','Reconnect wallet')
      if(linked && input.value===linked && /^0x[0-9a-fA-F]{40}$/.test(linked)){
        msg('Tur ve klipler doğrulanıyor…','Checking round and clips…')
        const {city,sea}=await digests()
        if(!active())return
        const state=await net.load(linked,city,sea)
        if(active())await ready(state)
      }
    })
    for (const form of root.querySelectorAll('form')) {
      form.onsubmit=event=>{
        event.preventDefault()
        run(async()=>{
          const join=form.id==='joinRound'
          const get=id=>$(id).value.trim()
          const address=get('roundAddress'),a=get('creatorA'),b=get('creatorB')
          const duration=Number(get('seconds')),amount=get('prizeAmount').replace(',','.')
          if(!join){
            if(a.toLowerCase()===b.toLowerCase())throw Error(t('İki farklı üretici adresi gir.','Enter two distinct creator addresses.'))
            if(!/^\d+(?:\.\d{1,18})?$/.test(amount)||!/[1-9]/.test(amount))throw Error(t('Geçerli bir ödül tutarı gir.','Enter a positive prize amount.'))
          }
          msg('Klipler doğrulanıyor…','Checking clip digests…')
          const {city,sea}=await digests()
          if(!active())return
          if(join)msg('Tur doğrulanıyor…','Verifying round…')
          else msg('Tutarı ve ağı cüzdanda kontrol et.','Check the amount and network in your wallet.')
          const state=await (join?net.load(address,city,sea):net.deploy(a,b,city,sea,duration,amount))
          if(active())await ready(state)
        })
      }
    }
  }
})()
