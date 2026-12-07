# OneTreasury

**One on-chain treasury for every business you run, built on Stellar with Soroban smart contracts.**

Small-business owners in Nigeria and across Africa often run several businesses (a kitchen, a gadget shop, a logistics outfit) out of one pile of money. OneTreasury gives each business its own ledger inside a single Stellar treasury, so the owner sees one total, each business keeps clean books, and money only moves under rules the contract enforces.

Idle cash doesn't have to sit still. Each business keeps a set amount liquid, and anything above it can be swept into a [DeFindex](https://defindex.io) yield vault. Payouts pull that money back automatically when a business needs it. See [docs/ECOSYSTEM_FIT.md](docs/ECOSYSTEM_FIT.md) for how this fits the Stellar ecosystem and the SCF Integration Track.

**Live app:** https://onetreasury-stellar.vercel.app (Stellar testnet)

## Live on testnet

| | |
|---|---|
| Treasury contract (public demo) | [`CCALRZ5BNZBHHUEKDAM2B4LLZHY7T3JRTQMABFSMQ44A662ZG4OAAUBT`](https://stellar.expert/explorer/testnet/contract/CCALRZ5BNZBHHUEKDAM2B4LLZHY7T3JRTQMABFSMQ44A662ZG4OAAUBT) |
| Installed code (Wasm hash) | `041eb54d7374e7c3f8c8735118316c96209bf331f0bfc5f4ee2d48c8fefe4b0a` |
| Yield vault (DeFindex XLM, Blend strategy) | [`CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`](https://stellar.expert/explorer/testnet/contract/CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6) |
| Asset | Native XLM via its Stellar Asset Contract [`CDLZ…CYSC`](https://stellar.expert/explorer/testnet/contract/CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC) |

The demo treasury is seeded with four businesses, a payment stream, a payout waiting for approval, and Mama Put Kitchen keeping 20 XLM liquid with the rest in DeFindex. It was upgraded in place through its own `upgrade` function, so the contract ID and data stayed the same. Anyone can deposit into it. To try owner actions, open **Settings → Create my treasury**: the app deploys a fresh contract from the same code with your Freighter wallet as owner.

## Features

| Feature | Contract | App page |
|---|---|---|
| Per-business sub-ledgers in one asset; total is always the sum | `add_business`, `business`, `total` | Home, Businesses |
| Anyone can pay a specific business | `deposit` | Business page |
| Move money between businesses (total unchanged) | `move_funds` | Move |
| Payouts with an optional per-business daily cap | `set_payout_cap`, `payout` | Pay out |
| Multi-sig: payouts above a limit need N-of-M approvals | `set_multisig`, `propose_payout`, `approve_payout`, `execute_payout` | Approvals |
| Payment streams that vest every second (payroll, rent, retainers) | `open_stream`, `withdrawable`, `withdraw_stream`, `cancel_stream` | Streams |
| Roles: business **Manager**, **Accountant** (read-only) | `set_member`, `remove_member`, `member`, `can_view` | Team |
| Activity feed and CSV statements from on-chain events | events `deposit`, `move`, `payout`, `stream`, `withdraw`, `cancel`, `proposal`, `invest`, `divest` | Activity, Business page |
| Keep-liquid reserve per business; sweep the excess into a DeFindex vault | `set_vault`, `set_reserve`, `sweep`, `invest`, `divest`, `position` | Reserves |
| Payouts pull money back from the vault automatically when cash is short | `payout`, `execute_payout` | Pay out, Approvals |
| Cash in / cash out through an anchor (SEP-10 + SEP-24) | — | Cash in/out |
| Owner-only code upgrade, storage TTL upkeep | `upgrade`, `extend_ttl` | Settings |

## Repository layout

```
contracts/treasury/      Soroban smart contract (Rust) and its unit tests
  src/reserves.rs        DeFindex reserves: keep-liquid policy, sweep, per-business shares
  src/mock_vault.rs      test double of a DeFindex vault
docs/                    ecosystem fit and design notes
app/                     React + TypeScript dApp (Vite)
  src/contract/          TypeScript bindings generated from the contract
  src/lib/               chain client, Freighter wallet, events, SEP-24, formatting
  src/pages/             one file per page
  tests/                 unit tests + opt-in live testnet tests
.github/workflows/ci.yml fmt, clippy, contract tests, app typecheck/tests/build
```

## Quick start

### Contract

```bash
rustup target add wasm32v1-none
cargo install --locked stellar-cli   # or download a release binary
cargo test
stellar contract build
```

Deploy your own on testnet:

```bash
stellar keys generate alice --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/onetreasury.wasm --source alice --network testnet
stellar contract invoke --id <CONTRACT_ID> --source alice --network testnet -- \
  initialize --owner <ALICE_ADDRESS> --token CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC
```

### App

```bash
cd app
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build
```

Use the [Freighter](https://www.freighter.app) wallet set to **Testnet**, funded from [Friendbot](https://lab.stellar.org/account/fund?$=network$id=testnet). Set `VITE_CONTRACT_ID` to point the app at a different default treasury. After changing the contract, regenerate the bindings with `npm run bindings`.

## Testing

| Suite | Command | What it covers |
|---|---|---|
| Contract | `cargo test` | 18 tests: ledgers, moves, caps and daily reset, streams and cancel refunds, multi-sig, roles, auth, TTL, plus vault asset check, invest/divest with simulated yield, sweep policy, automatic withdrawal on payout |
| App unit | `cd app && npm test` | amounts and parsing, error messages, CSV escaping, event parsing, vault summaries, sweep maths |
| Live testnet | `cd app && TESTNET=1 OT_SECRET=<owner secret> npx vitest run tests/testnet.test.ts` | reads the deployed contract and the real DeFindex vault, parses events, signs deposits and moves, runs a payout that pulls money back from DeFindex and re-sweeps it |

CI runs `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`, and the app's typecheck, tests and build on every push and pull request.

## Roadmap

- [x] Treasury contract: sub-ledgers, moves, capped payouts, streams, roles
- [x] Web app with unit tests, live testnet tests and CI
- [x] TypeScript bindings generated from the contract; app reads and writes the testnet contract
- [x] Freighter wallet connect and transaction signing
- [x] Activity feed from contract events, with per-business CSV statements
- [x] Multi-sig owner controls: threshold approvals for large payouts
- [x] Anchor cash in / cash out (SEP-10 sign-in + SEP-24 interactive flow, testnet demo anchor)
- [x] Contract upgrade path and storage TTL upkeep
- [x] Create-your-own-treasury flow from the app
- [x] Idle-cash reserves: keep-liquid policy per business, sweep into DeFindex, per-business positions
- [x] Payouts withdraw from the vault automatically when cash runs short
- [x] Live upgrade of the demo contract to the reserves code, tested against the DeFindex testnet vault

### What's next

Toward mainnet: USDC treasuries on the DeFindex USDC vault, a scheduled keeper that sweeps every business, a naira off-ramp through a SEP-24 anchor, and an external audit.

Open issues are labelled by area (`contract`, `frontend`, `docs`) and difficulty (`good first issue`, `medium`, `hard`). See the [issue list](https://github.com/ibrahimchokko/onetreasury-stellar/issues).

## Security

What the contract enforces:

- Every state-changing owner action calls `require_auth` on the stored owner; deposits require the depositor's auth; stream withdrawals require the recipient's; approvals require each approver's.
- Balances can't go negative: moves, payouts and streams check funds first. Amounts must be positive. Release builds keep `overflow-checks` on.
- Daily payout caps and multi-sig limits are enforced in the contract, so a compromised website can't bypass them.
- Stream funds are reserved up front; cancelling returns only the unvested part.
- Only the owner can connect a vault, and `set_vault` checks on-chain that the vault holds the treasury's asset. The vault can't be switched or disconnected while money is invested in it.
- `sweep` is open to anyone but only invests cash above the owner's keep-liquid amount, and only into the connected vault. The treasury authorizes exactly the token transfer the vault needs, nothing more.

Invested money carries the risk of the vault and its strategies. If the vault blocks withdrawals, payouts from an affected business can only use its cash.

Known limits: the code has not had an external audit, and it runs on testnet with test XLM. Get an independent audit before using it with real funds. See [SECURITY.md](SECURITY.md) to report a vulnerability privately.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
