// Run with node scripts/test-wallet.cjs. No extension, keys or network required.
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')
const ethers = require('ethers')
const artifact = require('../site/artifact.json')
const source = readFileSync(join(__dirname, '../site/wallet.js'), 'utf8')

const address = '0x' + '1'.repeat(40)
const target = '0x279f'
const ask = 'eth_requestAccounts'
const change = 'wallet_switchEthereumChain'
const add = 'wallet_addEthereumChain'

function providerError(code, inner) {
  const error = Object.assign(new Error('Wallet error ' + code), {code})
  if (inner != null) error.data = {originalError: {code: inner}}
  return error
}

const cases = [
  {name:'Already on Monad Testnet', initial:target, prompts:[]},
  {name:'Switch from another network', prompts:[change]},
  {name:'4902 with automatic selection after adding the chain', missing:true, prompts:[change,add]},
  {name:'Reject network change', switchCode:4001, reject:4001, prompts:[change]},
  {name:'Reject account access before requesting a network change', denyAccount:true, reject:4001, prompts:[]},
  {name:'Reject adding the chain', missing:true, denyAdd:true, reject:4001, prompts:[change,add]},
  {name:'4902 with manual selection after adding the chain', missing:true, manual:true, prompts:[change,add,change]},
  {name:'Wrapped 4902 still allows adding the chain', missing:true, switchCode:-32603, inner:4902, prompts:[change,add]},
  {name:'Wrapped rejection never prompts to add a chain', switchCode:-32603, inner:4001, reject:4001, prompts:[change]},
  {name:'Generic internal error never prompts to add a chain', switchCode:-32603, reject:-32603, prompts:[change]}
]

for (const spec of cases) test(spec.name, async () => {
  let current = spec.initial || '0x1'
  let known = !spec.missing
  const calls = []
  const ethereum = {
    async request({method, params}) {
      calls.push(method)
      switch (method) {
        case ask:
          if (spec.denyAccount) throw providerError(4001)
          return [address]
        case 'eth_accounts': return [address]
        case 'eth_chainId': return current
        case change:
          assert.equal(params[0].chainId, target)
          if (!known) throw providerError(spec.switchCode || 4902, spec.inner)
          if (!spec.missing && spec.switchCode) throw providerError(spec.switchCode, spec.inner)
          current = target
          return null
        case add:
          assert.equal(params[0].chainId, target)
          assert.equal(params[0].nativeCurrency.symbol, 'MON')
          assert.equal(params[0].rpcUrls[0], 'https://testnet-rpc.monad.xyz')
          if (spec.denyAdd) throw providerError(4001)
          known = true
          if (!spec.manual) current = target
          return null
        default:
          assert.fail('Unexpected wallet request ' + method)
      }
    }
  }
  const window = {ethereum, ethers}
  const fetch = async url => {
    assert.equal(url, './artifact.json')
    return {ok:true, json:async () => artifact}
  }
  runInNewContext(source, {window, fetch, location:{hostname:'example.test'}})
  if (spec.reject) {
    await assert.rejects(window.MatchNet.connect(), {code:spec.reject})
    assert.ok(!calls.includes('eth_accounts'))
    if (spec.denyAccount) assert.deepEqual(calls, [ask])
  } else {
    const result = await window.MatchNet.connect()
    assert.equal(result.chainId, 10143)
    assert.equal(result.account, address)
    assert.equal(current, target)
  }
  assert.equal(calls[0], ask)
  assert.deepEqual(calls.filter(m => m !== 'eth_chainId' && m !== 'eth_accounts'), [ask, ...spec.prompts])
})
