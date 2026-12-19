// HTTP integration test. Uses a fresh loopback port and the actual 25-second timer.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {setTimeout as delay} from 'node:timers/promises'
import {test} from 'node:test'
import {handlePractice} from '../practice.mjs'
import clips from '../site/clips.json' with {type:'json'}

test('three isolated practice rounds pay A, pay B and refund a tie', {timeout:65000}, async t=>{
  const server=createServer(async(req,res)=>{
    if(!await handlePractice(req,res))res.writeHead(404).end()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const sessions=[randomUUID(),randomUUID(),randomUUID()]
  async function request(session, action='', body, status=200){
    const path='/api/practice'+(action?'/'+action:'')
    const response=await fetch(origin+path,{
      method:action?'POST':'GET',
      headers:{origin,'content-type':'application/json','x-session':session},
      body:JSON.stringify(body), signal:AbortSignal.timeout(12000), redirect:'error'
    })
    const data=await response.json()
    assert.equal(response.status,status,(action||'GET')+' '+(data.error||''))
    if(status!==200){
      assert.equal(typeof data.error,'string')
      return
    }
    assert.ok(Object.hasOwn(data,'state'))
    return data.state
  }
  t.after(async()=>{
    await Promise.allSettled(sessions.map(s=>request(s,'reset')))
    await new Promise(resolve=>server.close(resolve))
  })
  const [first,second,third]=sessions
  await request('invalid','',undefined,400)
  assert.equal(await request(first),null)
  await request(first,'vote',{choice:0},409)
  const a=await request(first,'start')
  assert.equal(await request(second),null)
  const rounds=[a,await request(second,'start'),await request(third,'start')]
  assert.equal(new Set(rounds.map(x=>x.account)).size,3)
  assert.equal(new Set(rounds.map(x=>x.address)).size,3)
  for(const x of rounds){
    assert.equal(x.chainId,31337)
    assert.equal(x.event,'Deployed')
    assert.equal(x.prize,'0.01')
    assert.ok(x.deadline>x.now && x.deadline-x.now<=25)
    assert.equal(x.hashA,clips.city)
    assert.equal(x.hashB,clips.sea)
    assert.equal(new Set([x.sponsor,x.account,x.creatorA,x.creatorB]).size,4)
    assert.equal(x.paid,false)
    assert.equal(x.winner,null)
    assert.match(x.txHash,/^0x[0-9a-f]{64}$/i)
  }
  await request(first,'start',undefined,409)
  await request(first,'vote',{choice:2},400)
  const voteA=await request(first,'vote',{choice:0})
  assert.deepEqual([voteA.event,voteA.votesA,voteA.votesB,voteA.hasVoted],['Voted',1,0,true])
  assert.notEqual(voteA.txHash,a.txHash)
  assert.equal((await request(second)).hasVoted,false)
  await request(first,'vote',{choice:1},409)
  await request(first,'finalize',undefined,409)
  const voteB=await request(second,'vote',{choice:1})
  assert.deepEqual([voteB.votesA,voteB.votesB],[0,1])
  t.diagnostic('Two accepted votes in distinct rounds. Waiting for the actual deadline.')
  const end=Math.max(...rounds.map(r=>r.deadline))*1000
  await delay(Math.max(0,end-Date.now()+1100))
  await request(third,'vote',{choice:0},409)
  const results=await Promise.all(sessions.map(s=>request(s,'finalize')))
  const destinations=[rounds[0].creatorA,rounds[1].creatorB,rounds[2].sponsor]
  for(const [i,result] of results.entries()){
    assert.equal(result.address,rounds[i].address)
    assert.equal(result.finalized,true)
    assert.equal(result.winner,destinations[i])
    assert.equal(result.paid,true)
    assert.equal(result.event,'Paid')
    assert.equal(result.pending,'0.0')
    assert.equal(result.prize,'0.01')
    assert.ok(result.blockNumber>rounds[i].blockNumber)
    assert.equal((await request(sessions[i])).txHash,result.txHash)
  }
  await request(first,'finalize',undefined,409)
  assert.equal(await request(first,'reset'),null)
  assert.equal(await request(first),null)
  assert.equal((await request(third)).winner,rounds[2].sponsor)
})
