/* MATCHCUT — EIP-1193, ethers v6. No automatic account requests or transactions. */
(() => {
  'use strict'
  const E = window.ethers
  const check = (ok, message) => { if (!ok) throw new Error(message) }
  const same = (a,b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase()
  let artifact, abi, session, current, busy = false
  const rpc = (s,method,params=[]) => s.wallet.request({method,params})
  const testChain = n => n === 10143 || (n === 31337 && ['localhost','127.0.0.1','[::1]'].includes(location.hostname))

  async function loadArtifact() {
    if (!artifact) {
      const response = await fetch('./artifact.json',{cache:'no-store'})
      check(response.ok,'Sözleşme dosyası okunamadı.')
      const a = await response.json()
      abi = new E.Interface(a.abi)
      artifact = a
    }
  }
  // An isolated, read-only RPC client. Never use an injected provider for a spectator.
  const methods = new Set(['eth_chainId','eth_getBlockByNumber','eth_getCode','eth_call','eth_getLogs','eth_getTransactionReceipt'])
  let requestID = 0
  async function readRPC({method,params}) {
    check(methods.has(method),'Bu işlem izleme modunda kullanılamaz.')
    const id = ++requestID
    for (let attempt=0;attempt<3;attempt++) {
      const response = await fetch('https://testnet-rpc.monad.xyz',{
        method:'POST', headers:{'Content-Type':'application/json'}, credentials:'omit',
        referrerPolicy:'no-referrer', signal:AbortSignal.timeout(10000),
        body:JSON.stringify({jsonrpc:'2.0',id,method,params})
      })
      if ((response.status===429 || response.status>=500) && attempt<2) {
        await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))
        continue
      }
      check(response.ok,'Monad Testnet yanıt vermedi.')
      const res = await response.json()
      check(res.id===id && !res.error && 'result' in res,'Ağ kaydı okunamadı.')
      return res.result
    }
  }
  const reader = {wallet:{request:readRPC},account:null,chainId:10143}
  async function connect() {
    check(!busy, 'Bekleyen işlemi tamamla.')
    const wallet = window.ethereum
    check(wallet?.request, 'Tarayıcı cüzdanı bulunamadı.')
    check(E, 'ethers yüklenemedi.')
    const chainId = Number(await wallet.request({method:'eth_chainId'}))
    check(testChain(chainId), 'Monad Testnet (10143) ağına geç.')
    const [first] = await wallet.request({method:'eth_requestAccounts'})
    check(first, 'Cüzdan bağlantısını onayla.')
    const account = E.getAddress(first)
    const s = {wallet,account,chainId}
    await loadArtifact()
    check(!busy,'Bekleyen işlemi tamamla.')
    if (session?.chainId !== chainId) current = null
    session = s
    await guard(s)
    return {account,chainId}
  }
  async function guard(s) {
    if (s===reader) {
      check(Number(await rpc(reader,'eth_chainId'))===10143,'Monad Testnet ağı doğrulanamadı.')
      return
    }
    check(s && s === session && s.wallet === window.ethereum, 'Cüzdanı yeniden bağla.')
    const [n, accounts] = await Promise.all([rpc(s,'eth_chainId'), rpc(s,'eth_accounts')])
    check(s === session && testChain(Number(n)) && Number(n) === s.chainId && same(accounts[0],s.account),
      'Cüzdan veya ağ değişti. Yeniden bağlan.')
  }
  function hashes(hashA,hashB) {
    check([hashA,hashB].every(h=>E.isHexString(h,32) && !same(h,E.ZeroHash)) && !same(hashA,hashB),
      'İki farklı 32 baytlık klip özeti gerekli.')
    return {hashA:hashA.toLowerCase(),hashB:hashB.toLowerCase()}
  }
  // Solidity embeds the seven immutable values at every reference in the runtime.
  // Reconstruct the complete bytecode, including metadata, from the getter results.
  function verifyCode(code, fields) {
    const refs = artifact.immutableReferences
    let expected = artifact.deployedBytecode
    check(expected && refs && Object.keys(refs).length === 7, 'Sözleşme doğrulama verisi eksik.')
    const ids = Object.keys(refs).sort((a,b)=>Number(a)-Number(b))
    for (let i=0;i<ids.length;i++) {
      const word = E.zeroPadValue(typeof fields[i] === 'bigint' ? E.toBeHex(fields[i]) : fields[i],32).slice(2)
      for (const {start,length} of refs[ids[i]]) {
        check(length === 32,'Geçersiz sözleşme verisi.')
        const at = 2 + start*2
        expected = expected.slice(0,at) + word + expected.slice(at+64)
      }
    }
    check(same(expected,code),'Sözleşme kodu MATCHCUT ile eşleşmiyor.')
  }
  const get = async (s,address,block,fn,args=[]) => {
    const data = abi.encodeFunctionData(fn,args)
    const raw = await rpc(s,'eth_call',[{to:address,data},block])
    return abi.decodeFunctionResult(fn,raw)[0]
  }
  async function inspect(s,r,receipt=null,event=null) {
    await guard(s)
    check(r,'Önce turu yükle.')
    const {address,hashA,hashB} = r
    const block = await rpc(s,'eth_getBlockByNumber',[receipt?.blockNumber || 'latest',false])
    check(block && (!receipt || same(receipt.blockHash,block.hash)),'İşlem bloğu doğrulanamadı.')
    const tag = block.number
    if (!r.fields) {
      const code = await rpc(s,'eth_getCode',[address,tag])
      check(code && code !== '0x','Bu adreste sözleşme bulunamadı.')
      const fields = await Promise.all(['sponsor','creatorA','creatorB','clipA','clipB','deadline','prize'].map(f=>get(s,address,tag,f)))
      verifyCode(code,fields)
      check(same(fields[3],hashA) && same(fields[4],hashB),'Klipler bu turun kayıtlı içerikleriyle eşleşmiyor.')
      r.fields = fields
      r.code = code
    }
    const [sponsor,creatorA,creatorB,,,end,pot] = r.fields
    const [a,b,finalized,winner,pending,hasVoted] = await Promise.all([
      ...['votesA','votesB','finalized','winner','pending'].map(f=>get(s,address,tag,f)),
      s===reader ? false : get(s,address,tag,'hasVoted',[s.account])
    ])
    await guard(s)
    return {
      account:s.account,chainId:s.chainId,address,sponsor,creatorA,creatorB,hashA,hashB,
      votesA:Number(a),votesB:Number(b),deadline:Number(end),now:Number(block.timestamp),
      hasVoted,finalized,winner:finalized?winner:null,prize:E.formatEther(pot),pending:E.formatEther(pending),
      paid:finalized && pending === 0n,txHash:receipt?.transactionHash || null,
      blockNumber:Number(tag),event
    }
  }
  // A direct receipt link is fastest. For a plain round link seek the one-time
  // state transition, avoiding broad eth_getLogs scans on public infrastructure.
  async function locateReceipt(state) {
    const {address,blockNumber,paid} = state
    const topics = [abi.getEvent(paid?'Paid':'PaymentDeferred').topicHash]
    const logs = (lo,hi)=>rpc(reader,'eth_getLogs',[{
      address,topics,fromBlock:E.toQuantity(lo),toBlock:E.toQuantity(hi)
    }])
    let hi=blockNumber, lo=Math.max(0,hi-79)
    let list=await logs(lo,hi)
    if (!list.length && lo>0) {
      hi=lo-1
      lo=0
      const data = abi.encodeFunctionData('finalized')
      while (lo<hi) {
        const mid=Math.floor((lo+hi)/2), tag=E.toQuantity(mid)
        const raw=await rpc(reader,'eth_call',[{to:address,data},tag])
        const final=raw!=='0x' && abi.decodeFunctionResult('finalized',raw)[0]
        if (final && (!paid || await get(reader,address,tag,'pending')===0n)) hi=mid
        else lo=mid+1
      }
      list=await logs(hi,hi)
    }
    check(list.length===1 && !list[0].removed,'Tek bir ödeme kaydı bulunamadı.')
    return list[0].transactionHash
  }
  async function payout(state,hash) {
    check(E.isHexString(hash,32),'Geçersiz işlem kimliği.')
    const receipt=await rpc(reader,'eth_getTransactionReceipt',[hash])
    check(receipt && same(receipt.transactionHash,hash) && Number(receipt.status)===1 &&
      Number(receipt.blockNumber)<=state.blockNumber,'Makbuz eşleşmiyor.')
    const block=await rpc(reader,'eth_getBlockByNumber',[receipt.blockNumber,false])
    check(block && same(block.hash,receipt.blockHash) && block.transactions.some(x=>same(x,hash)),
      'Makbuzun bloğu eşleşmiyor.')
    const events=receipt.logs.filter(l=>same(l.address,state.address) && !l.removed && same(l.transactionHash,hash) &&
      same(l.blockHash,block.hash)).map(l=>abi.parseLog(l)).filter(Boolean)
    const amount=E.parseEther(state.prize)
    const event=state.paid?'Paid':'PaymentDeferred'
    const transfers=events.filter(e=>e.name===event)
    check(transfers.length===1 && transfers[0].args.amount===amount,'Ödül miktarı doğrulanamadı.')
    const recipient=transfers[0].args[0]
    const tally=events.find(e=>e.name==='Finalized')?.args
    if (tally) {
      check(tally.winner===state.winner && tally.amount===amount && Number(tally.votesA)===state.votesA &&
        Number(tally.votesB)===state.votesB && (recipient===state.winner || events.some(e=>e.name==='PaymentDeferred')),
        'Sonuç eşleşmiyor.')
    } else {
      // A successful claim after deferral may pay a different, winner-authorized address.
      check(state.paid && recipient!==E.ZeroAddress && recipient!==state.address,'Alıcı doğrulanamadı.')
    }
    return {event,txHash:hash,blockNumber:Number(receipt.blockNumber),recipient:state.paid?recipient:null}
  }
  let watched
  async function observe(address,hashA,hashB,tx=null) {
    check(E && E.isAddress(address) && E.getAddress(address)!==E.ZeroAddress,'Geçerli bir tur adresi gerekli.')
    await loadArtifact()
    const r={address:E.getAddress(address),...hashes(hashA,hashB)}
    if (!watched || watched.address!==r.address || watched.hashA!==r.hashA || watched.hashB!==r.hashB) watched=r
    const state=await inspect(reader,watched)
    if (state.finalized) {
      const expected=state.votesA===state.votesB?state.sponsor:state.votesA>state.votesB?state.creatorA:state.creatorB
      check(state.winner===expected,'Kazanan adresi eşleşmiyor.')
      try {
        const proof=await payout(state,tx || await locateReceipt(state))
        Object.assign(state,proof)
      } catch {
        // Do not label the result as a verified receipt when archive access is missing.
        state.receiptUnavailable=true
      }
    }
    return state
  }
  async function load(address,hashA,hashB) {
    check(!busy,'Bekleyen işlemi tamamla.')
    const s = session, r = {address:E.getAddress(address),...hashes(hashA,hashB)}
    current = null
    const result = await inspect(s,r)
    check(!busy && s === session,'Tur değişti. Yeniden yükle.')
    current = r
    return result
  }
  async function send(s,to,data,value=0n) {
    await guard(s)
    const tx = {from:s.account,data,value:E.toQuantity(value),chainId:E.toQuantity(s.chainId)}
    if(to) tx.to=to
    const gas = BigInt(await rpc(s,'eth_estimateGas',[tx]))
    tx.gas = E.toQuantity(gas*12n/10n + 10000n)
    await guard(s)
    const hash = await rpc(s,'eth_sendTransaction',[tx])
    check(E.isHexString(hash,32),'İşlem kimliği alınamadı.')
    const limit = Date.now() + 90000
    while (Date.now()<limit) {
      const receipt = await rpc(s,'eth_getTransactionReceipt',[hash])
      if (receipt) {
        await guard(s)
        check(Number(receipt.status) === 1 && same(hash,receipt.transactionHash) && same(receipt.from,s.account) &&
          (to ? same(receipt.to,to) : !receipt.to && receipt.contractAddress), 'İşlem doğrulanamadı. '+hash)
        return receipt
      }
      await new Promise(resolve=>setTimeout(resolve,500))
    }
    throw new Error('Makbuz bekleniyor. Tekrar göndermeden kontrol et. '+hash)
  }
  async function exclusive(fn) {
    check(!busy,'Bir işlem zaten bekliyor.')
    busy = true
    try {return await fn(session,current)} finally {busy=false}
  }
  function deploy(a,b,hashA,hashB,seconds,prize) {
    return exclusive(async s=>{
      await guard(s)
      const digest = hashes(hashA,hashB)
      a=E.getAddress(a); b=E.getAddress(b)
      check(a!==b && a!==E.ZeroAddress && b!==E.ZeroAddress,'İki farklı üretici adresi gerekli.')
      const duration = Number(seconds)
      check(Number.isInteger(duration) && duration>=20 && duration<=86400,'Süre 20–86400 saniye olmalı.')
      const value = E.parseEther(String(prize))
      check(value>0n,'Ödül sıfırdan büyük olmalı.')
      const data = E.concat([artifact.bytecode,abi.encodeDeploy([a,b,hashA,hashB,duration])])
      const receipt = await send(s,null,data,value)
      const r = {address:E.getAddress(receipt.contractAddress),...digest}
      const state = await inspect(s,r,receipt,'Deployed')
      check(state.creatorA===a && state.creatorB===b && state.sponsor===s.account &&
        r.fields[6]===value && state.deadline===state.now+duration,'Tur parametreleri eşleşmiyor.')
      current = r
      return state
    })
  }
  function write(fn,args) {
    return exclusive(async(s,r)=>{
      const before = await inspect(s,r)
      const {account,address} = before
      check(same(await rpc(s,'eth_getCode',[address,'latest']),r.code),'Sözleşme değişti. Turu yeniden yükle.')
      if (fn==='vote') {
        check([0,1].includes(args[0]),'A veya B seç.')
        check(!before.hasVoted,'Bu adres zaten oy verdi.')
        check(before.now<before.deadline,'Oylama sona erdi.')
      } else if (fn==='finalize') {
        check(!before.finalized,'Tur zaten sonuçlandı.')
        check(before.now>=before.deadline,'Oylama devam ediyor.')
      } else {
        check(before.winner===account && !before.paid,'Bu hesap için bekleyen ödeme yok.')
        check(args[0]!==E.ZeroAddress && args[0]!==address,'Geçerli bir alıcı gerekli.')
      }
      const receipt = await send(s,address,abi.encodeFunctionData(fn,args))
      const logs = receipt.logs.filter(l=>same(l.address,address)).map(l=>abi.parseLog(l))
      function event(name) {
        const entries = logs.filter(e=>e?.name===name)
        check(entries.length===1,'Beklenen işlem kaydı alınamadı. '+name)
        return entries[0].args
      }
      const state = await inspect(s,r,receipt)
      const amount = r.fields[6]
      if (fn==='vote') {
        const e = event('Voted')
        check(e.voter===account && Number(e.choice)===args[0] && state.hasVoted,'Oy doğrulanamadı.')
        state.event='Voted'
      } else if (fn==='finalize') {
        const e = event('Finalized')
        const expected = state.votesA===state.votesB ? state.sponsor : state.votesA>state.votesB ? state.creatorA : state.creatorB
        check(state.finalized && state.winner===expected && e.winner===expected && e.amount===amount &&
          Number(e.votesA)===state.votesA && Number(e.votesB)===state.votesB,'Sonuç doğrulanamadı.')
        const paid = logs.some(e=>e?.name==='Paid')
        state.event = paid ? 'Paid' : 'PaymentDeferred'
        const transfer = event(state.event)
        check(transfer[0]===expected && transfer.amount===amount && (!paid || state.paid),'Ödeme doğrulanamadı.')
      } else {
        const e = event('Paid')
        check(state.paid && e.recipient===args[0] && e.amount===amount,'Ödeme doğrulanamadı.')
        state.event='Paid'
      }
      return state
    })
  }
  window.MatchNet = Object.freeze({
    connect,deploy,load,observe,read:()=>inspect(session,current),
    vote:choice=>write('vote',[choice==='A'?0:choice==='B'?1:choice]),
    finalize:()=>write('finalize',[]),
    claim:async recipient=>write('claim',[E.getAddress(recipient)])
  })
})()
