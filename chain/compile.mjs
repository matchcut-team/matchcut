import {readFileSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import solc from 'solc'

export function compile() {
  const content = readFileSync(new URL('Matchcut.sol', import.meta.url), 'utf8')
  const output = JSON.parse(solc.compile(JSON.stringify({
    language: 'Solidity',
    sources: {'Matchcut.sol': {content}},
    settings: {
      evmVersion: 'paris',
      optimizer: {enabled: true, runs: 200},
      outputSelection: {'*': {'*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.deployedBytecode.immutableReferences']}}
    }
  })))
  if (output.errors?.length) throw new Error(output.errors.map(e => e.formattedMessage).join('\n'))
  const {abi, evm} = output.contracts['Matchcut.sol'].Matchcut
  return {
    abi, bytecode: '0x' + evm.bytecode.object,
    deployedBytecode: '0x' + evm.deployedBytecode.object,
    immutableReferences: evm.deployedBytecode.immutableReferences,
    compiler: solc.version()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const artifact = compile()
  writeFileSync(new URL('artifact.json', import.meta.url), JSON.stringify(artifact, null, 2) + '\n')
  console.log(artifact.compiler, 'creation bytes', (artifact.bytecode.length - 2) / 2)
}
