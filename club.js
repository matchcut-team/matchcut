(() => {
 'use strict'
 const root=document.getElementById('mcNav')
 if(!root)return
 const how=root.querySelector('#how'),network=root.querySelector('#network')
 const ownLanguage=root.querySelector('#lang')
 const lang=ownLanguage||document.createElement('button')
 lang.id='lang'
 let en=false
 try{en=localStorage.getItem('mc.lang')==='en'}catch{}
 const t=(tr,eng)=>en?eng:tr
 const icon=paths=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+paths+'</svg>'
 const icons=[
  icon('<rect x="2" y="4" width="20" height="16" rx="4"/><path class="mcMove" d="m10 9 5 3-5 3z" fill="currentColor"/>'),
  icon('<circle cx="12" cy="12" r="9.5"/><path class="mcSpin" d="m7.5 16.5 2.6-6.4 6.4-2.6-2.6 6.4z"/>'),
  icon('<path d="M4 6v12m8-15v18m8-15v12"/><path class="mcMove" d="M2 9h4m4 6h4m4-5h4" stroke-width="3.5"/>'),
  icon('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>')
 ]
 const bar=document.createElement('div')
 bar.className='mcBar'
 bar.innerHTML='<a class="mcLogo" href="./"><img src="logo.svg" alt="">MATCHCUT</a><nav class="mcLinks"></nav><div class="mcExtras"></div>'
 const nav=bar.querySelector('nav'),tools=bar.querySelector('.mcExtras')
 const links=['./','explore.html','studio.html','profile.html'].map((href,i)=>{
  const el=document.createElement('a')
  el.href=href
  el.innerHTML=icons[i]+'<span></span>'
  const page=location.pathname.split('/').pop()
  if(page===href||(!i&&(!page||page==='index.html')))el.setAttribute('aria-current','page')
  if(i!==3)nav.append(el)
  else el.className='mcUser'
  return el
 })
 let details
 if(how||network){
  const opts=document.createElement('div')
  opts.className='mcOptions'
  if(how)opts.append(how)
  if(network)opts.append(network)
  tools.append(opts)
  details=document.createElement('details')
  details.className='mcMenu'
  const summary=document.createElement('summary')
  summary.innerHTML=icon('<path d="M4 7h16M4 12h16M4 17h16"/>')
  details.append(summary)
  tools.append(details)
  const mobile=matchMedia('(max-width:1150px)')
  function placement(){
   details.open=false
   if(mobile.matches)details.append(opts)
   else tools.insertBefore(opts,details)
  }
  placement()
  mobile.addEventListener('change',placement)
  document.addEventListener('click',event=>{if(!details.contains(event.target)||event.target.closest('button'))details.open=false})
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&details.open){details.open=false;summary.focus()}})
  details.addEventListener('focusout',e=>{if(e.relatedTarget&&!details.contains(e.relatedTarget))details.open=false})
 }
 tools.prepend(lang)
 tools.append(links[3])
 root.replaceChildren(bar)
 function identity(){
  try{return JSON.parse(sessionStorage.getItem('mc.identity'))}catch{return null}
 }
 function render(){
  const user=identity()
  const profileName=user?.address&&typeof user.name==='string'?user.name.trim():''
  const labels=['Film',t('Keşfet','Explore'),t('Stüdyo','Studio'),profileName||(user?.address?t('Profil','Profile'):t('Giriş yap','Sign in'))]
  links.forEach((link,i)=>link.querySelector('span').textContent=labels[i])
  links[3].title=labels[3]
  nav.setAttribute('aria-label',t('Ana menü','Main navigation'))
  if(details)details.querySelector('summary').setAttribute('aria-label',t('Yardım ve ağ','Help and network'))
  lang.textContent=t('EN','TR')
  lang.setAttribute('aria-label',t('Switch to English','Türkçeye geç'))
 }
 if(!ownLanguage)lang.onclick=()=>{
  try{localStorage.setItem('mc.lang',t('en','tr'));location.reload()}catch{}
 }
 else lang.addEventListener('click',()=>{en=document.documentElement.lang==='en';render()})
 function clear(accounts){
  const address=identity()?.address
  if(address&&Array.isArray(accounts)&&accounts[0]?.toLowerCase()===String(address).toLowerCase())return
  try{sessionStorage.removeItem('mc.identity');sessionStorage.removeItem('mc.profile.auth')}catch{}
  window.dispatchEvent(new Event('mc:identity'))
 }
 window.addEventListener('mc:identity',render)
 window.addEventListener('pageshow',render)
 window.ethereum?.on?.('accountsChanged',clear)
 window.ethereum?.on?.('disconnect',()=>clear())
 render()
})()
