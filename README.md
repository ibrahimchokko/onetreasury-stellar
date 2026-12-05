# OneTreasury

**One on-chain treasury for every business you run, built on Stellar with Soroban smart contracts.**

Small-business owners in Nigeria and across Africa often run several businesses (a kitchen, a gadget shop, a logistics outfit) out of one pile of money. OneTreasury gives each business its own ledger inside a single Stellar treasury, so the owner sees one total, each business keeps clean books, and money only moves under rules the contract enforces.

## Features

| Feature | Contract function |
|---|---|
| Per-business sub-ledgers in one asset (e.g. USDC) | `add_business`, `business`, `total` |
| Customers pay a specific business | `deposit` |
| Internal moves between businesses (total unchanged) | `move_funds` |
| Payouts with an optional per-business daily cap | `set_payout_cap`, `payout` |
| Drips-style payment streams (payroll, rent, retainers) that vest every second | `open_stream`, `withdrawable`, `withdraw_stream`, `cancel_stream` |
| Roles: business **Manager** (one business) and **Accountant** (read-only, all) | `set_member`, `remove_member`, `can_view` |
| Events for indexers: `deposit`, `move`, `payout`, `stream` | — |

## Live

- **dApp (simulator):** https://onetreasury-stellar.vercel.app
- **Contract on Stellar testnet:** [`CCA3NGMEWEFE6ZIR3KUCEBAKVNUKRBICFATP7F3DE2CT3JACIIMYNUEK`](https://stellar.expert/explorer/testnet/contract/CCA3NGMEWEFE6ZIR3KUCEBAKVNUKRBICFATP7F3DE2CT3JACIIMYNUEK) — asset: native XLM SAC (`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`)

Try a read-only call:

```bash
stellar contract invoke --id CCA3NGMEWEFE6ZIR3KUCEBAKVNUKRBICFATP7F3DE2CT3JACIIMYNUEK --network testnet --source <any-funded-testnet-key> -- total
```

## Repository layout

```
contracts/treasury/   Soroban smart contract (Rust) + unit tests
app/                  React + TypeScript dApp (Vite); simulator mirrors the contract rules, with Vitest tests
.github/workflows/    CI: cargo test, wasm build, app typecheck/test/build
```

## Quick start

### Contract

```bash
rustup target add wasm32v1-none
cargo install --locked stellar-cli
cargo test                       # run contract tests
stellar contract build           # build the .wasm
```

Deploy to testnet:

```bash
stellar keys generate --global alice --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/onetreasury.wasm --source alice --network testnet
stellar contract invoke --id <CONTRACT_ID> --source alice --network testnet -- \
  initialize --owner <ALICE_ADDRESS> --token <USDC_OR_XLM_SAC_ADDRESS>
```

### App

```bash
cd app
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest
npm run build
```

The app currently runs in **simulator mode**: `app/src/treasury.ts` is a TypeScript model of the contract, and its tests mirror the Rust tests scenario by scenario. Wiring it to a deployed testnet contract through Freighter is the next milestone (see Roadmap).

## Roadmap

- [x] Treasury contract: sub-ledgers, moves, capped payouts, streams, roles
- [x] Simulator dApp + mirrored test suites + CI
- [ ] Generate TypeScript bindings (`stellar contract bindings typescript`) and call testnet from the app
- [ ] Freighter wallet connect and signing
- [ ] Event indexer and per-business statements (CSV)
- [ ] Multi-sig owner (threshold approvals for large payouts)
- [ ] Anchor (SEP-24) on/off-ramp to Naira bank accounts
- [ ] Contract upgrade path and storage TTL management tooling

## Contributing

Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Issues are labelled by area (`contract`, `frontend`, `docs`) and difficulty (`good first issue`, `medium`, `hard`).

## Security

This is unaudited software. Do not use it with real funds. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
