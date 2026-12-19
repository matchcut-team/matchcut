// Run npm start first. Use Google Chrome and playwright-core on NODE_PATH.
// Example: NODE_PATH="$(npm root -g)" node scripts/screens.cjs
// CHROME may override the browser path. All site requests stay on loopback.
'use strict'
const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {setTimeout:delay} = require('node:timers/promises')
const port=Number(process.env.SCREEN_PORT||48619)
assert.ok(Number.isInteger(port)&&port>0&&port<=65535,'Invalid loopback port')
const base = 'http://127.0.0.1:'+port
const output = path.resolve(__dirname,'../video/captures')
const captures = new Map()
const errors = []

async function open(browser,phone){
  const viewport=phone ? {width:390,height:844} : {width:1440,height:900}
  const context=await browser.newContext({
    viewport, deviceScaleFactor:1, isMobile:phone, hasTouch:phone,
    locale:'tr-TR', serviceWorkers:'block'
  })
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort())
  if(context.routeWebSocket)await context.routeWebSocket('**/*',socket=>socket.close())
  const page=await context.newPage()
  page.on('pageerror',e=>{errors.push(e.message);console.error('UI:',e.message)})
  page.on('response',response=>{
    if(response.status()>=400)errors.push(new URL(response.url()).pathname+' '+response.status())
  })
  page.setDefaultTimeout(15000)
  await page.goto(base+'/',{waitUntil:'domcontentloaded'})
  await page.locator('#action:enabled').waitFor()
  await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all(Array.from(document.images,i=>i.decode()))
  })
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Layout overflow')
  return page
}

async function shot(page,name){
  await page.mouse.move(2,2)
  await page.locator('#toast:empty').waitFor({state:'attached',timeout:4500}).catch(()=>{})
  await page.waitForTimeout(250)
  const image=await page.screenshot({animations:'disabled',caret:'hide',type:'png'})
  const {width,height}=page.viewportSize()
  assert.equal(image.readUInt32BE(16),width)
  assert.equal(image.readUInt32BE(20),height)
  captures.set(name+'.png',image)
  console.log('Captured',name,width,height)
}

async function still(page,id,fraction){
  const video=page.locator('#'+id)
  await video.waitFor({state:'visible'})
  await page.waitForFunction(id=>{
    const el=document.getElementById(id)
    return el.videoWidth>0 && el.readyState>=2 && Number.isFinite(el.duration)
  },id)
  await video.evaluate((el,ratio)=>{
    el.pause()
    el.currentTime=el.duration*ratio
  },fraction)
  await page.waitForFunction(({id,fraction})=>{
    const el=document.getElementById(id)
    return !el.hidden && el.paused && !el.seeking && el.readyState>=2 && Math.abs(el.currentTime-el.duration*fraction)<0.14
  },{id,fraction})
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
}

async function preview(page,letter,id,timeout){
  await page.click('#'+letter)
  await page.locator('#'+letter+'[aria-pressed=true]').waitFor()
  await page.locator('#'+id).waitFor({state:'visible',timeout})
  await page.waitForFunction(id=>{
    const v=document.getElementById(id)
    return !v.hidden && v.readyState>=2 && v.currentTime>=Math.min(v.duration*.9,4.5)
  },id,{timeout:12000})
  console.log('Previewed',letter,id)
}

async function submit(page,action){
  const [res]=await Promise.all([
    page.waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).pathname==='/api/practice/'+action),
    page.click('#action:enabled')
  ])
  const {state,error}=await res.json()
  assert.ok(res.ok(),error || action+' HTTP '+res.status())
  assert.equal(state.chainId,31337)
  assert.match(state.txHash,/^0x[0-9a-f]{64}$/i)
  return state
}

async function run(){
  const chrome=process.env.CHROME || (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':null)
  const browser=await chromium.launch({
    ...(chrome?{executablePath:chrome}:{channel:'chrome'}),headless:true,
    args:['--disable-extensions','--disable-background-networking']
  })
  let main
  try{
    const clips=JSON.parse(await fs.readFile(path.resolve(__dirname,'../site/clips.json'),'utf8'))
    for(const name of ['intro','city','sea']){
      const data=await fs.readFile(path.resolve(__dirname,'../site/'+name+'.mp4'))
      assert.equal('0x'+createHash('sha256').update(data).digest('hex'),clips[name],name+' clip digest is stale')
    }
    main=await open(browser,false)
    const phone=await open(browser,true)
    await main.waitForFunction(()=>Number.isFinite(document.getElementById('intro').duration))
    const seconds=await main.locator('#intro').evaluate(el=>el.duration)
    const world=seconds>=15&&seconds<=17
    const timeout=Math.ceil(seconds*1000)+10000
    const opening=world?4/24/seconds:0.68
    console.log('Opening',seconds,'s ·',world?'world tour':'short')
    await Promise.all([still(main,'intro',opening),still(phone,'intro',opening)])
    await shot(main,'home')
    await shot(phone,'phone')
    await phone.context().close()

    if(process.argv.includes('--home-only')){
      assert.deepEqual(errors,[])
      await fs.mkdir(output,{recursive:true})
      for(const [name,png] of captures)await fs.writeFile(path.join(output,name),png)
      return
    }
    // Watch both alternatives before starting the timed local round.
    await preview(main,'A','city',timeout)
    await preview(main,'B','sea',timeout)
    await still(main,'sea',world?0.94:0.76)
    assert.equal(await main.innerText('#ballots'),'0')
    const initial=await submit(main,'start')
    assert.equal(initial.event,'Deployed')
    assert.equal(initial.hashA,clips.city)
    assert.equal(initial.hashB,clips.sea)
    assert.deepEqual([initial.votesA,initial.votesB,initial.hasVoted],[0,0,false])
    await main.locator('#B[aria-pressed=true]').waitFor()
    await main.waitForFunction(()=>/^Oy ver\s*·\s*B$/.test(document.getElementById('action').textContent))
    await shot(main,'choice')
    const vote=await submit(main,'vote')
    assert.equal(vote.address,initial.address)
    assert.deepEqual([vote.event,vote.votesA,vote.votesB,vote.hasVoted],['Voted',0,1,true])
    await main.waitForFunction(()=>document.querySelector('#ballots').textContent.includes('1'))
    await shot(main,'voted')

    // Wait for the real local-chain deadline. Do not manipulate the clock or vote tally.
    const remaining=Math.max(0,new Date(vote.deadline*1000).getTime()-Date.now()+700)
    console.log('Waiting',remaining,'ms for local deadline')
    await delay(remaining)
    await main.locator('#action:enabled').waitFor({timeout:10000})
    const settled=await submit(main,'finalize')
    assert.equal(settled.address,initial.address)
    assert.equal(settled.account,initial.account)
    assert.equal(settled.winner,initial.creatorB)
    assert.deepEqual([settled.finalized,settled.paid,settled.event,settled.prize],[true,true,'Paid','0.01'])
    assert.equal(Number(settled.pending),0)
    await main.locator('#result').waitFor()
    // The winner always replays from the start, including the entire world tour.
    await main.locator('#intro').waitFor({state:'visible'})
    await main.locator('#sea').waitFor({state:'visible',timeout})
    await still(main,'sea',world?0.97:0.90)
    await main.locator('#result').scrollIntoViewIfNeeded()
    await shot(main,'result')
    await main.click('#more')
    await main.locator('#modal[open] #body').waitFor()
    const text=(await main.innerText('#body')).toLowerCase()
    assert.ok(text.includes(settled.address.toLowerCase()),'Receipt must show the same contract')
    assert.ok(text.includes(settled.txHash.toLowerCase()),'Receipt must show the settlement transaction')
    await shot(main,'receipt')
    assert.deepEqual(errors,[])
    await fs.mkdir(output,{recursive:true})
    for(const [name,png] of captures)await fs.writeFile(path.join(output,name),png)
    console.log('Ganache',settled.chainId,settled.winner,settled.txHash,'→',output)
    await main.click('#close')
    if(await main.locator('#reset').isVisible()){
      const [reset]=await Promise.all([main.waitForResponse(r=>r.url()===base+'/api/practice/reset'),main.click('#reset')])
      assert.equal((await reset.json()).state,null)
    }
  }catch(err){
    if(main&&!main.isClosed())console.error((await main.innerText('body',{timeout:1000}).catch(()=>'' )).slice(0,1500))
    throw err
  }finally{
    await browser.close()
  }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
