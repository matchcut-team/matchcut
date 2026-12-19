// Loopback-only rehearsal. Each visitor gets an ephemeral, unforked, in-memory chain.
// No HTTP RPC server, wallet export, public network access or manufactured votes.
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {Interface, formatEther, getAddress, parseEther, toQuantity} from 'ethers'
import artifact from './chain/artifact.json' with {type:'json'}

const chainId=31337, seconds=25, prize=parseEther('0.01')
const abi=new Interface(artifact.abi)
const sessions=new Map()
const now=()=>Math.floor(Date.now()/1000)
const ttl=30*60
class Problem extends Error {
  constructor(status,message){super(message);this.status=status}
}
const ensure=(ok,message='Yerel işlem doğrulanamadı.')=>{
  if(!ok)throw new Problem(500,message)
}
const dispose=async session=>{
  if(session?.evm)await session.evm.disconnect().catch(()=>{})
}
setInterval(()=>{
  for(const [key,s] of sessions){
    if(!s.busy && now()-s.active>ttl){sessions.delete(key);void dispose(s)}
  }
},60000).unref()

async function readClips(){
  const site=name=>readFile(new URL('./site/'+name,import.meta.url))
  const clips=JSON.parse(await site('clips.json'))
  for(const file of ['city','sea']){
    const hash='0x'+createHash('sha256').update(await site(file+'.mp4')).digest('hex')
    ensure(hash===clips[file],'Klip ile kayıtlı dosya özeti eşleşmedi.')
  }
  return [clips.city,clips.sea]
}
async function start(){
  const [hashA,hashB]=await readClips()
  const {default:ganache}=await import('ganache')
  const evm=ganache.provider({
    chain:{chainId,networkId:chainId,hardfork:'shanghai'},
    miner:{instamine:'eager'},wallet:{totalAccounts:5,defaultBalance:1},
    logging:{quiet:true}
  })
  const rpc=(method,...params)=>evm.request({method,params})
  let address,last
  const balance=async addr=>BigInt(await rpc('eth_getBalance',addr,'latest'))
  const read=async (name,...args)=>{
    const data=abi.encodeFunctionData(name,args)
    const result=await rpc('eth_call',{to:address,data},'latest')
    return abi.decodeFunctionResult(name,result)[0]
  }
  async function send(sender,data,value=0n){
    const tx={from:sender,data,value:toQuantity(value),gas:toQuantity(2000000)}
    if(address)tx.to=address
    const txHash=await rpc('eth_sendTransaction',tx)
    const receipt=await rpc('eth_getTransactionReceipt',txHash)
    ensure(receipt && receipt.transactionHash===txHash && Number(receipt.status)===1)
    if(address)ensure(getAddress(receipt.to)===address)
    last={txHash,blockNumber:Number(receipt.blockNumber)}
    return receipt
  }
  try{
    ensure(Number(await rpc('eth_chainId'))===chainId)
    // Independent finalizer pays gas. Even a sponsor refund can be measured exactly.
    const [sponsor,creatorA,creatorB,account,keeper]=(await rpc('eth_accounts')).map(getAddress)
    const deploy=artifact.bytecode+abi.encodeDeploy([creatorA,creatorB,hashA,hashB,seconds]).slice(2)
    const created=await send(sponsor,deploy,prize)
    address=getAddress(created.contractAddress)
    ensure((await rpc('eth_getCode',address,'latest'))!=='0x' && await balance(address)===prize)
    const [a,b,ha,hb,from,amount,end]=await Promise.all(
      ['creatorA','creatorB','clipA','clipB','sponsor','prize','deadline'].map(k=>read(k)))
    ensure(a===creatorA && b===creatorB && ha===hashA && hb===hashB && from===sponsor && amount===prize)
    const deadline=Number(end)
    let event='Deployed',paid=false
    const parse=r=>r.logs.filter(l=>getAddress(l.address)===address).map(l=>abi.parseLog(l))
    async function state(){
      const [vA,vB,hasVoted,finalized,winner,pending]=await Promise.all([
        read('votesA'),read('votesB'),read('hasVoted',account),read('finalized'),read('winner'),read('pending')
      ])
      return {account,chainId,address,sponsor,creatorA,creatorB,hashA,hashB,
        votesA:Number(vA),votesB:Number(vB),deadline,now:now(),hasVoted,finalized,winner:finalized?winner:null,
        prize:formatEther(prize),pending:formatEther(pending),paid,...last,event}
    }
    async function vote(choice){
      if(await read('hasVoted',account))throw new Problem(409,'Bu adres oyunu kullandı.')
      if(now()>=deadline)throw new Problem(409,'Oylama kapandı.')
      const receipt=await send(account,abi.encodeFunctionData('vote',[choice]))
      const [log]=parse(receipt)
      ensure(log?.name==='Voted' && log.args.voter===account && log.args.choice===BigInt(choice))
      event='Voted'
    }
    async function finalize(){
      if(await read('finalized'))throw new Problem(409,'Tur zaten sonuçlandı.')
      if(now()<deadline)throw new Problem(409,'Oy süresi henüz bitmedi.')
      // Mine only at the actual current time to refresh an idle local chain.
      await rpc('evm_mine')
      const block=await rpc('eth_getBlockByNumber','latest',false)
      if(Number(block.timestamp)<deadline)throw new Problem(409,'Son blok bekleniyor. Bir saniye sonra tekrar dene.')
      const vA=await read('votesA'),vB=await read('votesB')
      const expected=vA===vB?sponsor:vA>vB?creatorA:creatorB
      const recipients=[sponsor,creatorA,creatorB]
      const before=await Promise.all(recipients.map(balance))
      const receipt=await send(keeper,abi.encodeFunctionData('finalize'))
      const [result,transfer]=parse(receipt)
      ensure(result?.name==='Finalized' && result.args.winner===expected && result.args.amount===prize)
      ensure(await read('winner')===expected && await read('finalized'))
      const pending=await read('pending')
      ensure(await balance(address)===pending)
      if(transfer?.name==='Paid'){
        ensure(transfer.args.recipient===expected && transfer.args.amount===prize && pending===0n)
      }else{
        ensure(transfer?.name==='PaymentDeferred' && transfer.args.winner===expected && pending===prize)
      }
      const after=await Promise.all(recipients.map(balance))
      for(const [i,who] of recipients.entries()){
        ensure(after[i]-before[i]===(who===expected ? prize-pending : 0n))
      }
      paid=pending===0n
      event=transfer.name
    }
    return {evm,state,vote,finalize}
  }catch(error){await dispose({evm});throw error}
}

async function choiceFrom(req){
  let size=0,text=''
  for await(const chunk of req){
    size+=chunk.length
    if(size>512)throw new Problem(413,'İstek çok uzun.')
    text+=chunk
  }
  let choice
  try{choice=JSON.parse(text)?.choice}catch{}
  if(choice!==0 && choice!==1)throw new Problem(400,'Seçim 0 veya 1 olmalı.')
  return choice
}
export async function handlePractice(req,res){
  const path=req.url.split('?')[0]
  if(path!=='/api/practice' && !path.startsWith('/api/practice/'))return false
  const reply=(status,data)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
    res.end(JSON.stringify(data))
    return true
  }
  try{
    const {host,origin}=req.headers
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      || !/^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(host)
      || (origin && origin!=='http://'+host))throw new Problem(403,'Prova yalnızca yerel sunucuda çalışır.')
    const id=req.headers['x-session']
    if(typeof id!=='string'||!/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
      throw new Problem(400,'Geçerli prova oturumu gerekli.')
    const op=path.slice('/api/practice'.length)
    if(!['','/start','/vote','/finalize','/reset'].includes(op))throw new Problem(404,'Bu işlem bulunamadı.')
    if(req.method!==(op?'POST':'GET'))throw new Problem(405,'İstek yöntemi geçersiz.')
    let s=sessions.get(id)
    if(s?.busy)throw new Problem(409,'Önceki işlem sürüyor.')
    if(!s){
      if(!op||op==='/reset')return reply(200,{state:null})
      if(op!=='/start')throw new Problem(409,'Önce turu başlat.')
      if(sessions.size>=12)throw new Problem(429,'Yerel prova kapasitesi dolu. Kullanılmayan turları sıfırla.')
      s={};sessions.set(id,s)
    }else if(op==='/start')throw new Problem(409,'Aktif turun var. Yeniden başlamak için sıfırla.')
    s.busy=true
    s.active=now()
    try{
      if(op==='/reset'){
        sessions.delete(id)
        await dispose(s)
        return reply(200,{state:null})
      }
      if(op==='/start')Object.assign(s,await start())
      if(op==='/vote')await s.vote(await choiceFrom(req))
      if(op==='/finalize')await s.finalize()
      return reply(200,{state:await s.state()})
    }catch(error){
      if(op==='/start'){sessions.delete(id);await dispose(s)}
      throw error
    }finally{s.busy=false}
  }catch(error){
    return error instanceof Problem?reply(error.status,{error:error.message}):
      reply(500,{error:'Yerel prova işlemi tamamlanamadı. Durumu yenileyip tekrar dene.'})
  }
}
