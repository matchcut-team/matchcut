# MATCHCUT · Paper Plane

[Watch the film and vote](https://matchcut-team.github.io/matchcut/) · [72-second narrated demo (local rehearsal)](https://matchcut-team.github.io/matchcut/demo.html) · [FAQ (TR)](https://matchcut-team.github.io/matchcut/soru-cevap.html)

**Where should the white paper plane go after New York?** In 16 seconds, a single sheet leaves Kayseri, folds into a Venetian gondola, the Eiffel Tower, a London bus and a New York taxi, then takes flight again. Two creators take the story in different directions. A folds the plane into a bullet train in Tokyo. B folds it into a boat on the Aegean Sea (Ege). Each ending lasts five seconds. The winning cut completes a 21-second film.

| Part | Duration | Route |
| --- | --- | --- |
| [Shared opening](site/intro.mp4) | 16 s | Kayseri → Venice → Paris → London → New York |
| [A · Tokyo](site/city.mp4) | 5 s | New York → Tokyo |
| [B · Ege](site/sea.mp4) | 5 s | New York → Aegean Sea |

To make a continuation, start with [the last frame in New York](site/last.jpg) and keep the plane moving left to right. This pilot features two preselected endings and accepts no public uploads.

**Pilot status** — The three clips are included. The [contract](chain/Matchcut.sol) and the local rehearsal run on an in-memory EVM. This release contains **no verified Monad Testnet deployment address or payout transaction**. Local receipts belong to chain 31337.

See the [contract, payout rules and tests](chain/README.md).

## Why Monad?

When a sponsor promises a prize, the creators need a way to check that the money is there and the two entries stay the same. The sponsor funds one contract before voting opens. That contract fixes the two file digests, the payout addresses, the prize and the deadline. Anyone can check the votes and settle once time runs out.

Each vote is a separate transaction. With only a few minutes to vote, fast confirmation matters to viewers waiting for the next scene. We chose [Monad](https://docs.monad.xyz/introduction/monad-for-developers) for its short finality target and EVM compatibility with Solidity, ethers and browser wallets. Local tests exercise the payout rules. They do not measure Monad latency, gas costs or throughput.

## Try the local rehearsal

Use Node.js 22.12 or later and npm. Run these commands from the source package root.

```sh
npm ci --ignore-scripts
npm start
```

Open [127.0.0.1:48619](http://127.0.0.1:48619/) without a query string. Choose **EN** for English. The page also works in Turkish.

1. Watch the opening. Select A and B in turn to preview both endings before starting the 25-second timer. Only the **Vote** button casts a ballot.
2. Select **Start rehearsal**, choose a cut and press **Vote**. The timer runs for 25 seconds. Each rehearsal gets one voter, a sponsor, two creators and a settlement account.
3. At zero, press **Finalize round**. Open **Receipt** to inspect the transaction and **Watch winning film** to play the result.
4. Choose **New rehearsal**. Let the round expire without a vote and finalize. The sponsor receives a refund.

The local server binds to loopback. [Practice mode](practice.mjs) creates an independent Ganache chain (31337) per browser session with temporary accounts and a prize of 0.01 simulated units. No wallet extension is needed. Reset, server shutdown and idle session expiry discard practice state. A local link cannot share a rehearsal with another device.

## Host the site

Serve the contents of [site/](site/) over HTTPS, with `index.html` at the web root. Alternatively, use the static ZIP described below. No build, server-side key, database or RPC proxy is required. Keep the MP4s byte-for-byte intact, allow range requests for video seeking, and serve JavaScript, JSON and MP4 files with their normal MIME types. Opening HTML directly with `file://` will break browser fetches.

On a public hostname the page uses wallet mode. Visitors can preview both cuts without a wallet. A funded browser wallet is needed to join a live vote. Publishing the files alone does not create a round. Keep the rehearsal server private. To check a public copy, open it in a fresh browser, play both cuts, then confirm that the page offers a wallet connection and shows chain 10143.

## Run a shared test round

1. Use an injected wallet (`window.ethereum`) on [Monad Testnet](https://docs.monad.xyz/developer-essentials/testnet), chain **10143**. Fund the sponsor and voters with test MON for gas. The sponsor also needs the prize. Use test funds only.
2. Select the network button and **Connect wallet**. As sponsor, open **Create a new round**. Enter two distinct, nonzero creator addresses in A/B order. For example, choose **180 seconds** and **0.01 test MON**. Confirm the deployment only after checking the network, recipients and amount. The deployment block starts the clock.
3. Save the contract address and deployment transaction. Use **Copy round link** on the hosted site. The URL contains `?round=` followed by the complete contract address. Each viewer connects a wallet, verifies the prefilled address and selects **Join round**. The browser compares the deployed code and both MP4 digests with the expected values.
4. Preview A and B. Select one, press **Vote**, and confirm in the wallet. A vote must be included before the on-chain deadline. Each address gets one public vote. For a reproducible 2–1 test, use three distinct funded test wallets.
5. After the deadline, any connected participant can submit **Finalize round**. A tie, including zero votes, refunds the sponsor. Check **Receipt** in the submitting browser before reloading. Save the transaction link and verify the `Finalized` tally, the recipient and the amount in `Paid`. A `PaymentDeferred` event means delivery is still pending. The recorded payee can use **Collect prize** to retry with a compatible recipient.

For a public demo, provide the chain ID, deployed address, hosted round URL, vote transaction and settlement receipt. If payment was deferred, include the successful claim receipt before reporting a completed transfer. A recording from chain 31337 should be labeled **local rehearsal**.

## Reproduce the tests

After the root dependency install, run the following in a second terminal. Neither suite sends transactions to a public network.

```sh
node scripts/test-practice.mjs
cd chain
npm ci --ignore-scripts
npm run build
npm test
```

The HTTP test starts a temporary loopback server. It waits about 25 seconds and checks independent A, B and tie outcomes, balances and invalid actions. The six contract tests exercise constructor checks, the voting cutoff, duplicate votes, both winners, refunds and deferred transfers. Ganache may fall back to JavaScript if a native binding is unavailable. After changing Solidity, copy the rebuilt `chain/artifact.json` to `site/artifact.json` and retest the browser.

### Repeat the browser check

For the optional screen test, make `playwright-core` available to Node and install Google Chrome. Set `CHROME` to its executable path if needed. Leave `npm start` running on the default port. From the project root in another terminal, run the command below.

```sh
node scripts/screens.cjs
```

The [browser test](scripts/screens.cjs) checks all three file digests, opens fresh desktop and phone sessions, and votes for B on the local chain. It waits for the actual deadline and checks the paid amount, winner and receipt. Repeating it replaces the six screenshots under `video/captures/`. Use `node scripts/screens.cjs --home-only` to refresh only the desktop and phone home screens.

## Package and media

From the project root, run `node scripts/package-local.mjs` with Info-ZIP `zip` and `unzip` installed. The script validates clip digests, matching contract artifacts and ZIP entries. It writes two archives next to the project directory, replacing previous copies with the same names.

| Archive | Contents |
| --- | --- |
| `MATCHCUT-GITHUB.zip` | Source tree, browser files, contract, rehearsal server, tests, finished clips and dependency notices. It contains no Git history. Preserve the team's real commit history separately. |
| `MATCHCUT-SITE.zip` | Static files with `index.html` at the root. This is the archive for HTTPS hosting. |

### Media and code credits

- The World Tour uses AI-generated reference stills made with OpenAI ImageGen. The team animated the shots with Kling 3 Pro via fal.ai and assembled the clips locally. The site serves the finished files directly. Viewing and voting require no media generation service or API key.
- The team wrote the vote tally and prize logic in [Matchcut.sol](chain/Matchcut.sol), the [browser wallet integration](site/wallet.js) and the [local rehearsal](practice.mjs). The local chain executes the contract. The vote count and prize outcome follow its transactions.
- [clips.json](site/clips.json) records the SHA-256 digest of each finished MP4. Each round commits only the two competing endings to the contract. Keep the exact files available for existing rounds.
- **Local working copies** may still have `scripts/scenes.js` and `scripts/render.cjs` from the earlier pastel prototype. Running that renderer uses the old drawings and overwrites all three MP4s, their thumbnails and the clip manifest. Both prototype scripts are excluded from the source archive. Use the included screen test to capture the current site.

Before distribution, check the **World Tour** label, the 16-second opening with the white plane, both five-second endings and the last frame in New York. The player also supports the earlier five-second opening. Digest checks alone cannot distinguish an older, internally consistent set of clips.

## Watch a round without a wallet

Append `&watch=1` to a shared `?round=0x...` link. An optional `&tx=0x...` points to the finalization transaction. The viewer reads Monad Testnet through the public RPC, checks the contract and both video files, and shows the receipt when verified. Voting still requires a connected wallet.

## Limits and credits

- A SHA-256 digest identifies the submitted bytes. It cannot establish authorship or guarantee the file remains hosted.
- Votes are visible. One person can control more than one address. Each round requires a separate funded deployment and an explicit finalization transaction. Mainnet is disabled.
- **Prior work disclosure** — Awaiting team confirmation. Document pre-event work and changes made during the event before submitting.
- Dependencies include [ethers v6](site/ethers-LICENSE.md), [Plus Jakarta Sans](site/FONT-LICENSE.txt), [Ganache](https://github.com/trufflesuite/ganache), [EthereumJS](https://github.com/ethereumjs/ethereumjs-monorepo) and [Solidity](https://github.com/ethereum/solidity).
