# MATCHCUT · Paper Plane

[Watch the winning film and check the receipt](https://matchcut-team.github.io/matchcut/?round=0x9a87B37C8EaE2c229a0d75e84ACdB94649a951fE&watch=1&tx=0x58df510b7ab302b1c0579a97da521771415d629a3d13ccd51334def98d4475eb) · [Narrated demo](https://matchcut-team.github.io/matchcut/demo.html) · [MP4](https://matchcut-team.github.io/matchcut/demo.mp4) · [FAQ in Turkish](https://matchcut-team.github.io/matchcut/soru-cevap.html)

**Where should the paper plane go after New York?** Watch the [16-second opening](site/intro.mp4) from Kayseri through Venice, Paris and London. Preview two five-second endings from the [same final frame](site/last.jpg). In [A](site/city.mp4) the plane folds into a Tokyo bullet train. In [B](site/sea.mp4) it becomes a boat on the Aegean Sea. The winning cut completes a 21-second film.

Try the [film editor](https://matchcut-team.github.io/matchcut/studio.html), [browse six cuts and clips](https://matchcut-team.github.io/matchcut/explore.html), or [sign in](https://matchcut-team.github.io/matchcut/profile.html) by signing a wallet message. Profile names and watchlists stay in your browser. The editor previews a local video and exports edit settings. The public entries in the vote are fixed. Watching or saving a cut does not cast a vote.

## Verified team demo · Monad Testnet 10143

**Tokyo won 2–1. Its designated wallet received 0.01 test MON.** The team used three demo wallets for this ten-minute round on 19 December 2026. The tally counts addresses. It does not measure audience size or verify distinct people.

Open the [completed round](https://matchcut-team.github.io/matchcut/?round=0x9a87B37C8EaE2c229a0d75e84ACdB94649a951fE&watch=1&tx=0x58df510b7ab302b1c0579a97da521771415d629a3d13ccd51334def98d4475eb) without a wallet. Select **EN** for English, then **Watch winning film** or **Receipt**.

| On-chain record | Evidence |
| --- | --- |
| [Funded deployment](https://testnet.monadvision.com/tx/0xc852823af9dd28e207ed4b4af1ab7cd2147b4e3fc613df8d4b0a7e7955c9e1b9) | Contract [`0x9a87B37C8EaE2c229a0d75e84ACdB94649a951fE`](https://testnet.monadvision.com/address/0x9a87B37C8EaE2c229a0d75e84ACdB94649a951fE) |
| Three public votes, in order | [B · Aegean](https://testnet.monadvision.com/tx/0x3a3304b30ddc068341e48230e8ff7cfad116ae3f5ba5b7b7802488b37aeafa38) · [A · Tokyo](https://testnet.monadvision.com/tx/0xbc0beaea49210e0a35f5ae7460848da59daff7e93dba09d0e4bffcfb9a9783a1) · [A · Tokyo](https://testnet.monadvision.com/tx/0xb1450e273fb7d2d6615655c3b681db6855db01c69b7c5167e5857ba14058bc9b) |
| [Finalized and Paid](https://testnet.monadvision.com/tx/0x58df510b7ab302b1c0579a97da521771415d629a3d13ccd51334def98d4475eb) | Block 89,520,209 · 0.01 test MON to [`0x714518fDc7385e577868bA4A459497e72Ff03a1c`](https://testnet.monadvision.com/address/0x714518fDc7385e577868bA4A459497e72Ff03a1c) |

## How the pilot works

1. **Fund the round.** A sponsor deploys [Matchcut.sol](chain/Matchcut.sol) with the prize, two recipient addresses, a deadline and the SHA-256 digests of the two competing MP4s. The team supplies both endings. Public submissions are closed.
2. **Preview and vote.** The [browser](site/wallet.js) checks the deployed code and hashes the actual videos. Viewers can replay either cut freely. Only a confirmed **Vote** transaction casts a ballot. Each address gets one vote.
3. **Settle.** After the deadline anyone can submit **Finalize round**. The contract pays the winning wallet or refunds the sponsor on a tie, including zero votes. `Paid` confirms delivery. If a transfer fails, `PaymentDeferred` records the amount and the payee can retry with **Collect prize**.

We chose [Monad](https://docs.monad.xyz/introduction/monad-for-developers) because every vote is a separate transaction in a short viewing window. Its fast finality target and EVM compatibility let viewers use browser wallets and check the tally and payout independently. Video playback stays off-chain. The [file digests](site/clips.json) identify the exact endings, but cannot establish authorship or keep the videos available.

## Start another round

Open the [web app](https://matchcut-team.github.io/matchcut/) with an injected wallet on [Monad Testnet](https://docs.monad.xyz/developer-essentials/testnet). Use test MON for the prize and network fees. Mainnet is disabled.

1. Select **Host a round → Connect wallet**. Enter two distinct creator addresses in A/B order. Confirm the amount, duration and recipients before deployment. The deployment block starts the clock.
2. Use **Copy round link**. Anyone can open this invitation or paste it into **Join a vote → View round** on the public site to check the tally without connecting a wallet.
3. While the round is open, select a cut, **Connect to vote**, then **Vote**. Confirm the transaction in your wallet before the deadline. The site checks the receipt before marking the vote. Do not connect if your wallet flags the site.

## Run locally

Use Node.js 22.12+ and npm from the repository root.

```sh
npm ci --ignore-scripts
npm start
```

Open [127.0.0.1:48619](http://127.0.0.1:48619/) without a query string. Pick a cut, select **Start voting**, then **Vote**. After 25 seconds, select **Finalize round** and **Receipt**. Each browser session gets a temporary [Ganache rehearsal](practice.mjs) on chain 31337 with simulated funds and no wallet extension.

Run the [HTTP tests](scripts/test-practice.mjs) and [contract tests](chain/README.md) locally.

```sh
node scripts/test-practice.mjs
node scripts/test-wallet.cjs
cd chain
npm ci --ignore-scripts
npm run build
npm test
```

For the optional desktop and mobile checks, run `node scripts/screens.cjs` from the root with Chrome, `playwright-core` and the local server available. The script replaces the local rehearsal screenshots.

## Hosting and credits

Serve [site/](site/) over HTTPS with video range requests enabled. Keep the original MP4 bytes and matching contract artifact. No backend or private key is required for hosting. To create the source and static ZIPs, run `node scripts/package-local.mjs` with Info-ZIP installed.

The team used OpenAI ImageGen for reference images, Kling 4 (K4) for the opening shot and Kling 3 Pro via fal.ai for the other animated shots. We edited the film locally with FFmpeg at 1080p and 24 fps. The browser plays the finished clips directly.

The app uses [ethers v6](site/ethers-LICENSE.md), [Plus Jakarta Sans](site/FONT-LICENSE.txt) and [Solidity](https://github.com/ethereum/solidity). Local tests use [Ganache](https://github.com/trufflesuite/ganache) and [EthereumJS](https://github.com/ethereumjs/ethereumjs-monorepo).
