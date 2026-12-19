(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const E = window.ethers
  const store = (key, session=false) => {
    try { return (session ? sessionStorage : localStorage).getItem(key) } catch { return null }
  }
  const read = (key, session=false) => {
    try { return JSON.parse(store(key,session)) } catch { return null }
  }
  const en = store('mc.lang') === 'en'
  const t = (tr,eng) => en ? eng : tr
  document.documentElement.lang = en ? 'en' : 'tr'
  document.title = t('Profil','Profile')+' · MATCHCUT'
  if (en) for (const node of document.querySelectorAll('main [data-en]')) node.textContent = node.dataset.en
  const clips = new Map([
    ['intro', ['intro','0:16',t('Kâğıt Uçak · Dünya Turu','Paper Plane · World Tour')]],
    ['city', ['city','0:05',t('Tokyo treni','Tokyo Express')]],
    ['sea', ['sea','0:05',t('Kâğıttan tekne','Folded waves')]],
    ['filmA', ['city','0:21',t('Kâğıt Uçak · Tokyo','Paper Plane · Tokyo')]],
    ['filmB', ['sea','0:21',t('Kâğıt Uçak · Ege','Paper Plane · Aegean')]],
    ['demo', ['last','1:17',t('MATCHCUT · Tanıtım','MATCHCUT · Demo')]]
  ])
  function saved(){
    const list = read('mc.saved')
    const ids = [...new Set(Array.isArray(list) ? list.filter(k=>clips.has(k)) : [])]
    $('saved').replaceChildren()
    $('empty').hidden = !!ids.length
    $('browse').hidden = !ids.length
    $('count').textContent = ids.length
    for (const id of ids) {
      const [img,time,title] = clips.get(id)
      const a = document.createElement('a'), thumb = document.createElement('span')
      const pic = new Image(), duration = document.createElement('small'), heading = document.createElement('h3')
      a.href = 'explore.html#'+id
      a.className = 'clip'
      thumb.className = 'still'
      pic.src = img+'.jpg'
      pic.alt = ''
      duration.textContent = time
      heading.textContent = title
      thumb.append(pic,duration)
      a.append(thumb,heading)
      $('saved').append(a)
    }
  }
  const authKey='mc.profile.auth', idKey='mc.identity'
  const choices = new Map([['intro','Kayseri'],['city','Tokyo'],['sea',t('Ege','Aegean')],['last','New York']])
  const profileKey = address => 'mc.profile.'+address.toLowerCase()
  const valid = s => typeof s==='string' && /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,23}$/u.test(s)
  const clean = s => s.trim().normalize('NFC').replace(/ +/g,' ')
  let account='',profile=null,version=0,busy=false,provider=null
  const label=$('loginLabel').textContent
  function alertUser(message='',error=false){
    $('notice').textContent=message
    $('notice').classList.toggle('error',error)
  }
  function announce(){
    window.dispatchEvent(new Event('mc:identity'))
  }
  function signOut(message=''){
    ++version
    account='';profile=null;busy=false
    try { sessionStorage.removeItem(idKey); sessionStorage.removeItem(authKey) } catch {}
    $('guest').hidden=false
    $('member').hidden=true
    $('login').disabled=false
    $('loginLabel').textContent=label
    $('nickname').value=''
    $('wallet').textContent=$('displayName').textContent=''
    $('wallet').removeAttribute('title')
    $('portrait').removeAttribute('src')
    alertUser(message)
    announce()
  }
  const changed = () => signOut(t('Cüzdan değişti. Tekrar giriş yap.','Wallet changed. Sign in again.'))
  function bind(wallet){
    if (provider===wallet) return
    provider=wallet
    wallet.on?.('accountsChanged',addresses=>{
      if(wallet!==provider)return
      if(account && addresses?.[0]?.toLowerCase()!==account.toLowerCase())changed()
    })
    wallet.on?.('disconnect',()=>{if(wallet===provider&&(account||busy))changed()})
  }
  function updateName(){
    $('displayName').textContent = profile?.name || t('Profilini oluştur','Create your profile')
    $('wallet').textContent = account.slice(0,8)+'…'+account.slice(-6)
    $('wallet').title=account
    $('portrait').src=(profile?.avatar || 'intro')+'.jpg'
  }
  for(const [key,title] of choices){
    const opt=document.createElement('label'),input=document.createElement('input'),pic=new Image()
    opt.title=title
    input.type='radio'
    input.name='avatar'
    input.value=key
    input.setAttribute('aria-label',title)
    pic.src=key+'.jpg'
    pic.alt=''
    input.addEventListener('change',()=>{$('portrait').src=key+'.jpg'})
    opt.append(input,pic)
    $('avatars').append(opt)
  }
  function edit(open){
    $('editor').hidden=!open
    $('edit').hidden=open
    $('cancel').hidden=!profile
    $('nickname').value=profile?.name || ''
    $('editor').elements.avatar.value=profile?.avatar || 'intro'
    updateName()
    alertUser()
    if(open)$('nickname').focus({preventScroll:true})
  }
  function identify(){
    if(profile)sessionStorage.setItem(idKey,JSON.stringify({address:account,name:profile.name}))
    else sessionStorage.removeItem(idKey)
    announce()
  }
  function enter(address){
    account=address
    const data=read(profileKey(address))
    profile=data && valid(data.name) && choices.has(data.avatar) ? {name:data.name,avatar:data.avatar} : null
    identify()
    $('guest').hidden=true
    $('member').hidden=false
    edit(!profile)
  }
  // This is a browser-local proof of address control. It never authorizes payments.
  function message({address,nonce,created,chainId}){
    return [location.host+' wants you to sign in with your Ethereum account:',address,'',
      'Sign in to your local MATCHCUT profile. No transaction or transfer.','',
      'URI: '+location.origin+location.pathname,'Version: 1','Chain ID: '+chainId,
      'Nonce: '+nonce,'Issued At: '+created].join('\n')
  }
  function verify(proof){
    return /^[a-f0-9]{32}$/.test(proof.nonce) && Number.isSafeInteger(proof.chainId) &&
      E.verifyMessage(message(proof),proof.signature)===proof.address
  }
  async function login(){
    if(busy)return
    if(!window.ethereum?.request){
      alertUser(t('Cüzdan bulunamadı. Bu sayfayı cüzdan uygulamanın tarayıcısında aç veya bir tarayıcı cüzdanı kullan.','No wallet found. Open this page in your wallet browser or use a browser wallet.'),true)
      return
    }
    if(!E||!window.crypto?.randomUUID){
      alertUser(t('Güvenli giriş için HTTPS bağlantısını kontrol et.','Check your HTTPS connection to sign in.'),true)
      return
    }
    const wallet=window.ethereum, token=++version
    busy=true
    $('login').disabled=true
    $('loginLabel').textContent=t('Cüzdan bekleniyor…','Waiting for wallet…')
    alertUser()
    try{
      bind(wallet)
      const accounts=await wallet.request({method:'eth_requestAccounts'})
      if(token!==version)return
      const address=E.getAddress(accounts[0])
      const chainId=Number(await wallet.request({method:'eth_chainId'}))
      if(token!==version)return
      if(!Number.isSafeInteger(chainId)||chainId<=0||window.ethereum!==wallet)throw Error()
      const proof={address,nonce:crypto.randomUUID().replaceAll('-',''),created:new Date().toISOString(),chainId}
      $('loginLabel').textContent=t('Mesajı imzala…','Sign the message…')
      const bytes=E.hexlify(E.toUtf8Bytes(message(proof)))
      proof.signature=await wallet.request({method:'personal_sign',params:[bytes,address]})
      if(token!==version)return
      if(!verify(proof)||Date.now()-Date.parse(proof.created)>300000)throw Error()
      const active=await wallet.request({method:'eth_accounts'})
      if(token!==version)return
      if(window.ethereum!==wallet||E.getAddress(active[0])!==address)return changed()
      sessionStorage.setItem(authKey,JSON.stringify(proof))
      enter(address)
    }catch(e){
      if(token!==version)return
      signOut()
      alertUser(e.code===4001||e.code==='ACTION_REJECTED' ? t('Giriş iptal edildi.','Sign-in cancelled.') :
        e.name==='SecurityError'||e.name==='QuotaExceededError' ? t('Tarayıcı depolamasına izin ver.','Allow browser storage to sign in.') :
        t('İmza doğrulanamadı. Kişisel mesaj imzalayabilen bir cüzdanla tekrar dene.','Signature not verified. Try a wallet that supports personal message signatures.'),true)
    }finally{
      if(token===version){busy=false;$('login').disabled=false;$('loginLabel').textContent=label}
    }
  }
  function restore(){
    const proof=read(authKey,true)
    if(!proof){if(account||store(idKey,true))signOut();return}
    try{
      const wallet=window.ethereum
      if(!wallet?.request||!verify(proof))return signOut()
      if(wallet.selectedAddress && E.getAddress(wallet.selectedAddress)!==proof.address)return changed()
      bind(wallet)
      enter(proof.address)
    }catch{signOut()}
  }
  $('login').onclick=login
  $('logout').onclick=()=>signOut(t('Çıkış yaptın.','Signed out.'))
  $('edit').onclick=()=>edit(true)
  $('cancel').onclick=()=>edit(false)
  $('editor').onsubmit=e=>{
    e.preventDefault()
    const name=clean($('nickname').value),avatar=$('editor').elements.avatar.value
    if(!account||read(authKey,true)?.address!==account)return signOut()
    if(!valid(name)||!choices.has(avatar)){
      alertUser(t('Adına bir harf veya rakamla başla ve 2–24 karakter kullan.','Start with a letter or number and use 2–24 characters.'),true)
      $('nickname').focus()
      return
    }
    try{
      localStorage.setItem(profileKey(account),JSON.stringify({name,avatar}))
      profile={name,avatar}
      identify()
      edit(false)
      alertUser(t('Profil bu cihazda kaydedildi.','Profile saved on this device.'))
    }catch{alertUser(t('Kaydetmek için tarayıcı depolamasına izin ver.','Allow browser storage to save.'),true)}
  }
  window.addEventListener('storage',e=>{if(e.key==='mc.saved'||e.key===null)saved()})
  window.addEventListener('pageshow',e=>{if(e.persisted){saved();restore()}})
  saved()
  restore()
})()
