// All calls run inside an in-memory VM. No keys, RPC or external transactions.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createCustomCommon, Mainnet, Hardfork} from '@ethereumjs/common'
import {createVM} from '@ethereumjs/vm'
import {createBlock} from '@ethereumjs/block'
import {createAccount, createAddressFromString as addr, hexToBytes, bytesToHex} from '@ethereumjs/util'
import {Interface, ZeroAddress, ZeroHash, id} from 'ethers'
import {compile} from './compile.mjs'
import artifact from './artifact.json' with {type: 'json'}

const abi = new Interface(artifact.abi)
const [sponsor, a, b, v1, v2, v3, other] = [1,2,3,4,5,6,7].map(n => '0x' + String(n).repeat(40))
const prize = 10n ** 16n
const start = 1_800_000_000n
const args = [a, b, id('demo clip A'), id('demo clip B'), 20]
const events = r => r.logs.map(([, topics, data]) => {
  const e = abi.parseLog({topics:topics.map(t=>bytesToHex(t)), data:bytesToHex(data)})
  return [e.name, ...e.args]
})
function reject(r, expected) {
  assert.equal(r.exceptionError?.error, 'revert')
  assert.equal(abi.parseError(bytesToHex(r.returnValue)).name, expected)
  assert.equal(r.logs?.length || 0, 0)
}

async function round({chainId=31337, options=args, value=prize, fails} = {}) {
  const common = createCustomCommon({chainId}, Mainnet, {hardfork:Hardfork.Shanghai})
  const vm = await createVM({common})
  const state = vm.stateManager
  let elapsed = 0
  const run = opts => vm.evm.runCall({
    block:createBlock({header:{number:BigInt(elapsed+1), timestamp:start+BigInt(elapsed)}}, {common}),
    gasLimit:4_000_000n, ...opts
  })
  const balance = async who => (await state.getAccount(addr(who)))?.balance || 0n
  for (const who of [sponsor,a,b,v1,v2,v3,other]) {
    await state.putAccount(addr(who), createAccount({balance:10n**18n}))
  }
  const deployed = await run({
    caller:addr(sponsor), value,
    data:hexToBytes(artifact.bytecode + abi.encodeDeploy(options).slice(2))
  })
  if (fails) return reject(deployed.execResult, fails)
  assert.equal(deployed.execResult.exceptionError, undefined)
  const to = deployed.createdAddress
  async function call(sender, fn, params=[], error) {
    const {execResult:r} = await run({
      caller:addr(sender), to, data:hexToBytes(abi.encodeFunctionData(fn, params))
    })
    if (error) return reject(r, error)
    assert.equal(r.exceptionError, undefined, fn + ' should succeed')
    return r
  }
  const read = async (fn,...params) => abi.decodeFunctionResult(fn,(await call(other,fn,params)).returnValue)[0]
  const vote = (sender,choice,error) => call(sender,'vote',[choice],error)
  const settle = error => call(other,'finalize',[],error)
  const advance = seconds => { elapsed += seconds }
  const pool = () => balance(to.toString())
  return {read,vote,settle,advance,pool,balance,state,call}
}

test('ABI and creation bytecode reproduce from checked-in source', () => {
  assert.deepEqual(compile(),artifact)
})
test('only local and Monad test networks, two distinct creators and clips, valid duration and stake', async () => {
  for (const chainId of [1,143]) await round({chainId,fails:'TestNetworkOnly'})
  for (const [i,bad,fails] of [
    [0,ZeroAddress,'InvalidCreator'],[1,ZeroAddress,'InvalidCreator'],[1,a,'InvalidCreator'],
    [2,ZeroHash,'InvalidClip'],[3,ZeroHash,'InvalidClip'],[3,args[2],'InvalidClip'],
    [4,19,'InvalidDuration'],[4,86401,'InvalidDuration']
  ]) await round({options:args.with(i,bad),fails})
  await round({value:0n,fails:'EmptyPrize'})
  const x = await round({chainId:10143,options:args.with(4,86400)})
  assert.equal(await x.read('deadline'), start+86400n)
  assert.equal(await x.read('prize'),prize)
  assert.equal(await x.pool(),prize)
  assert.equal(await x.read('sponsor'),sponsor)
  for (const [i,key] of ['creatorA','creatorB','clipA','clipB'].entries()) assert.equal(await x.read(key),args[i])
})
test('2–1 winner, duplicate vote refused, strict deadline, one payment only', async () => {
  const x = await round()
  const before = await x.balance(a)
  await x.vote(v1,2,'InvalidChoice')
  assert.equal(await x.read('hasVoted',v1),false)
  assert.deepEqual(events(await x.vote(v1,0)),[['Voted',v1,0n]])
  assert.equal(await x.read('hasVoted',v1),true)
  await x.vote(v1,1,'AlreadyVoted')
  await x.vote(v2,1)
  x.advance(19)
  await x.vote(v3,0)
  await x.settle('VotingOpen')
  assert.equal(await x.pool(),prize)
  x.advance(1)
  await x.vote(other,1,'VotingClosed')
  assert.deepEqual(events(await x.settle()),[['Finalized',a,2n,1n,prize],['Paid',a,prize]])
  assert.equal(await x.read('winner'),a)
  assert.equal(await x.read('finalized'),true)
  assert.equal(await x.read('pending'),0n)
  assert.equal(await x.balance(a),before+prize)
  assert.equal(await x.pool(),0n)
  await x.settle('AlreadyFinalized')
  await x.call(a,'claim',[other],'NothingPending')
})
test('creator B can win and receive the entire stake', async () => {
  const x = await round()
  const before = await x.balance(b)
  await x.vote(v1,1)
  x.advance(21)
  await x.settle()
  assert.equal(await x.read('winner'),b)
  assert.equal(await x.balance(b),before+prize)
})
test('zero votes and 1–1 both refund sponsor exactly once', async () => {
  for (const draw of [false,true]) {
    const x = await round()
    const before = await x.balance(sponsor)
    if (draw) {
      await x.vote(v1,0)
      await x.vote(v2,1)
    }
    x.advance(20)
    const tally = draw ? 1n : 0n
    assert.deepEqual(events(await x.settle()),[['Finalized',sponsor,tally,tally,prize],['Paid',sponsor,prize]])
    assert.equal(await x.balance(sponsor),before+prize)
    assert.equal(await x.pool(),0n)
    await x.settle('AlreadyFinalized')
  }
})
test('rejected payout remains claimable only by winner, failed retries preserve funds', async () => {
  const x = await round()
  // Receiver stub rejects every incoming payment. Calls below simulate the wallet as sender.
  await x.state.putCode(addr(a),hexToBytes('0x60006000fd'))
  await x.vote(v1,0)
  x.advance(20)
  assert.deepEqual(events(await x.settle()),[['Finalized',a,1n,0n,prize],['PaymentDeferred',a,prize]])
  assert.equal(await x.read('finalized'),true)
  await x.settle('AlreadyFinalized')
  await x.call(other,'claim',[other],'NotWinner')
  await x.call(a,'claim',[ZeroAddress],'InvalidRecipient')
  await x.call(a,'claim',[a],'TransferFailed')
  assert.equal(await x.read('pending'),prize)
  assert.equal(await x.pool(),prize)
  const before = await x.balance(other)
  assert.deepEqual(events(await x.call(a,'claim',[other])),[['Paid',other,prize]])
  assert.equal(await x.balance(other),before+prize)
  assert.equal(await x.read('pending'),0n)
  assert.equal(await x.pool(),0n)
  await x.call(a,'claim',[other],'NothingPending')
})
