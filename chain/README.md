# MATCHCUT contract

[Matchcut.sol](Matchcut.sol) implements one funded round per deployment. It accepts Monad Testnet (10143) and local EVM (31337) chain IDs. Mainnet deployment is blocked.

## Build and test

Run in this directory with Node.js 22.12+.

```sh
npm ci --ignore-scripts
npm run build
npm test
```

[compile.mjs](compile.mjs) uses Solidity 0.8.30, Paris EVM and 200 optimizer runs. [artifact.json](artifact.json) contains the ABI, creation bytecode, runtime template and immutable offsets. After an intentional contract change, copy the rebuilt artifact to `../site/artifact.json` and test the browser flow again. The [wallet client](../site/wallet.js) reconstructs the runtime with the seven immutable values and checks the loaded code and both clip digests.

The VM tests cover network and input checks, a 2–1 result, both winners, the exact deadline, repeat votes, repeat settlement, ties, rejected transfers and recovery. Run `node scripts/test-practice.mjs` from the project root after installing the root dependencies to exercise the HTTP flow.

## Three-minute example

On [Monad Testnet](https://docs.monad.xyz/developer-essentials/testnet), the sponsor deploys this payable constructor with **0.01 test MON** (10¹⁶ wei) plus network fees.

```solidity
constructor(
    address payable creatorA_,
    address payable creatorB_,
    bytes32 clipA_,
    bytes32 clipB_,
    uint256 durationSeconds
) payable
```

- Use two distinct nonzero creator addresses. A represents Tokyo. B represents the Aegean.
- Use the `city` and `sea` values in [clips.json](../site/clips.json), in that order. Each is a SHA-256 digest of the corresponding MP4 bytes. The intro has no vote.
- Set `durationSeconds` to `180`. The permitted interval is 20 to 86,400 seconds. The deadline uses the deployment block timestamp.
- Share the hosted page URL with `?round=0x…` and the full deployment address. Verify the network and both recipient addresses before voting.

## Settlement

| Call | Result |
| --- | --- |
| `vote(0)` or `vote(1)` | Vote for A or B before the deadline. Each address can vote once. |
| `finalize()` | At or after the deadline, any address can settle once. The higher tally wins the entire stake. A tie returns it to the sponsor. |
| `claim(recipient)` | If the payout failed, only the recorded winner can direct the pending prize to a valid receiving address. A failed retry preserves the balance. |

Use `votesA`, `votesB`, `deadline`, `hasVoted(address)` and `finalized` for round state. A `Finalized` event records the outcome. Check `Paid` for a completed transfer or `PaymentDeferred` and `pending` for an outstanding balance. A contract wallet that refuses payment and cannot initiate a claim may leave its award inaccessible. This prototype has no identity verification, private voting or automated settlement service.
