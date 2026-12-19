// Build from an explicit list, never from a recursive checkout or a previous ZIP.
// Requires Node.js 22.12+. Default: create both ZIPs with Info-ZIP.
// --git-files: validated, NUL-delimited paths for git add --pathspec-from-file=- --pathspec-file-nul.
// --pages-tree: write a local Git tree containing the static site and .nojekyll.
// No commits, branch updates, pushes, wallet calls or network access.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)))
const site = [
  'index.html', 'app.js', 'player.js', 'setup.js', 'wallet.js', 'style.css',
  'font.css', 'FONT-LICENSE.txt', 'logo.svg', 'ethers.umd.min.js', 'ethers-LICENSE.md',
  'artifact.json', 'clips.json', 'intro.mp4', 'city.mp4', 'sea.mp4',
  'intro.jpg', 'last.jpg', 'city.jpg', 'sea.jpg', 'demo.mp4', 'demo.html', 'soru-cevap.html',
  'club.css', 'club.js', 'studio.html', 'studio.js', 'studio.css', 'explore.html', 'explore.js', 'explore.css',
  'profile.html', 'profile.js', 'profile.css', 'filmA.mp4', 'filmB.mp4', 'venice.jpg', 'london.jpg', 'nyc.jpg', 'paris.jpg'
]
const source = [
  '.gitignore', 'README.md', 'package.json', 'package-lock.json', 'server.mjs', 'practice.mjs',
  'chain/README.md', 'chain/Matchcut.sol', 'chain/compile.mjs', 'chain/test.mjs',
  'chain/package.json', 'chain/package-lock.json', 'chain/artifact.json',
  // The earlier Canvas proof renderer overwrites the final clips. Ship only the browser checks.
  'scripts/screens.cjs', 'scripts/test-practice.mjs', 'scripts/test-wallet.cjs', 'scripts/package-local.mjs',
  ...site.map(name => 'site/' + name)
]
if (existsSync(join(root, 'LICENSE'))) source.push('LICENSE')

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const files = new Map()
for (const name of source) {
  const path = resolve(root, name)
  assert(existsSync(path), 'Missing required file: ' + name)
  assert(lstatSync(path).isFile() && realpathSync(path) === path, 'Expected a regular file: ' + name)
  const bytes = readFileSync(path)
  assert(bytes.length, 'Empty file: ' + name)
  if (!/\.(jpg|mp4)$/.test(name)) {
    const text = bytes.toString('utf8')
    // Catch accidental credentials in otherwise permitted files. Never echo a match.
    const privateData = /-----BEGIN (?:\w+ )*PRIVATE KEY-----|(?:api[_-]?key|private[_-]?key|mnemonic|seed[_-]?phrase|token|password)["']?\s*[:=]\s*["'][^"'\n]{16,}["']|https?:\/\/[^\s/@]+:[^\s/@]+@|\/Users\/[\w.-]+\//i
    if (name === 'site/ethers.umd.min.js') {
      // Upstream contains credential-shaped strings. Pin the npm ethers@6.17.0 bundle byte-for-byte.
      assert.equal(sha256(bytes), '532950515fd29ae9f7a21ceb2b68100815024d7944c3d5a92246d5b900bd703b', 'Unexpected ethers bundle')
    } else {
      assert(!privateData.test(text), 'Check this file for private data: ' + name)
    }
    if (name.endsWith('.json')) JSON.parse(text)
    if (/\.[cm]?js$/.test(name)) execFileSync(process.execPath, ['--check', path])
  }
  files.set(name, bytes)
}
const html = files.get('site/index.html').toString()
for (const [,ref] of html.matchAll(/\b(?:poster|src|href)\s*=\s*["']([^"']+)["']/gi)) {
  if (ref.startsWith('./?') || /^(https?:|data:|#|\.\/\s*$|\/\s*$)/i.test(ref)) continue
  assert(site.includes(ref.replace(/^(?:\.\/|\/)/,'').split(/[?#]/)[0]), 'Missing site reference: ' + ref)
}
assert(/<script\b[^>]*\bsrc=["'](?:\.\/)?app\.js(?:\?[^"']*)?["']/.test(html), 'index.html must load app.js')
assert(files.get('chain/artifact.json').equals(files.get('site/artifact.json')), 'Browser contract artifact differs from chain/artifact.json')
const clips = JSON.parse(files.get('site/clips.json').toString())
for (const id of ['intro','city','sea']) {
  assert.equal(clips[id], '0x' + sha256(files.get('site/' + id + '.mp4')), 'Clip digest mismatch: ' + id)
}

const flags = process.argv.slice(2)
if (flags.length) {
  assert(flags.length === 1 && ['--git-files','--pages-tree'].includes(flags[0]), 'Usage: node scripts/package-local.mjs [--git-files | --pages-tree]')
  if (flags[0] === '--git-files') {
    process.stdout.write(source.join('\0')+'\0')
  } else {
    const git = (args,input) => execFileSync('git',args,{cwd:root, input, encoding:'utf8'}).trim()
    assert.equal(realpathSync(git(['rev-parse','--show-toplevel'])),root,'Run in the MATCHCUT repository')
    // No checkout, working file or index changes. Objects are unreachable until committed locally.
    const entries = ['.nojekyll',...site].sort().map(name=>{
      const bytes = name === '.nojekyll' ? Buffer.alloc(0) : files.get('site/'+name)
      const blob = git(['hash-object','-w','--stdin'], bytes)
      return '100644 blob '+blob+'\t'+name+'\0'
    })
    console.log(git(['mktree','-z'], entries.join('')))
  }
} else {
// Snapshot once. Both packages get identical bytes even during active editing.
const temp = mkdtempSync(join(root, '.package-'))
const env = {...process.env, COPYFILE_DISABLE:'1', TZ:'UTC'}
for (const key of ['ZIP','ZIPOPT','UNZIP','UNZIPOPT']) delete env[key]
try {
  const staging = join(temp, 'source')
  for (const [name, bytes] of files) {
    const to = join(staging, name)
    mkdirSync(dirname(to), {recursive:true})
    writeFileSync(to, bytes)
  }
  const packages = [
    ['MATCHCUT-GITHUB.zip', staging, source],
    ['MATCHCUT-SITE.zip', join(staging,'site'), site]
  ]
  for (const [name, cwd, entries] of packages) {
    const target = join(temp, name)
    execFileSync('zip', ['-q', '-X', '-9', target, ...entries], {cwd, env})
    execFileSync('unzip', ['-tqq', target], {cwd, env})
    const listed = execFileSync('unzip', ['-Z', '-1', target], {cwd, env, encoding:'utf8'}).trim().split('\n')
    assert.deepEqual(listed, entries)
  }
  for (const [name, , entries] of packages) {
    const zip = join(temp, name)
    const destination = resolve(root, '..', name)
    const digest = sha256(readFileSync(zip))
    renameSync(zip, destination)
    console.log(name, entries.length, 'files · SHA-256', digest)
  }
} finally {
  rmSync(temp, {recursive:true, force:true})
}
}
