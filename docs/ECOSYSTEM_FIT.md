# Where OneTreasury fits in the Stellar ecosystem

This note explains what OneTreasury adds to Stellar and why it integrates DeFindex. It is based on two public sources, read in December 2026:

- [lumenloop/stellar-ecosystem-db](https://github.com/lumenloop/stellar-ecosystem-db): 841 project files, with Stellar Community Fund (SCF) award data.
- [lumenloop/awesome-stellar-community-fund](https://github.com/lumenloop/awesome-stellar-community-fund): the SCF 7.0 guide, track rules and reviewer tips.

## What the data shows

**Payouts and treasury tooling for organisations are well covered.** Comparable funded projects:

| Project | What it does | SCF award |
|---|---|---|
| Fundable | Payouts, streaming and off-ramps for Web3 teams and DAOs | $96,499 (round 43) |
| Smart Treasury | Policy-driven treasury account with approvals, schedules and recovery | $128,775 (round 44) |
| Paycashless | Merchant account for Nigerian SMEs: accept, send, manage cash flow | $23,400 (round 44) |
| Blockroll | Stablecoin savings for Nigerian freelancers, with yield from DeFindex vaults | $75,000 (round 43) |
| Bando | B2B treasury for Mexican companies: idle cash into tokenized CETES | $45,000 (round 42) |

**Nigeria is an active market.** 55 of the 841 project files mention Nigeria, and several focus on SMEs.

**Yield is reaching consumers, but not business ledgers.** DeFindex (SCF total $195,000 over rounds 28, 32 and 42) packages DeFi strategies into vaults that apps can offer as savings. Blockroll uses it for individual savings, and Bando does the same job for Mexican companies through tokenized government bonds. No project in the database combines:

1. separate books for each business one owner runs,
2. an on-chain rule that each business keeps a set amount of cash available, and
3. automatic investment of the cash above that amount, which comes back on its own when a payout needs it.

## What OneTreasury adds

OneTreasury is for the owner who runs several small businesses out of one pot of money: a kitchen, a gadget shop, a logistics outfit. The contract already keeps a ledger per business, with capped payouts, multi-sig approvals and streams. The reserves feature adds the missing piece:

- **Keep-liquid policy per business.** The owner sets how much cash each business always holds, enforced by the contract (`set_reserve`).
- **Sweep.** Cash above that amount goes into a DeFindex vault (`sweep`). Anyone, including a keeper bot, can trigger a sweep. It can only follow the owner's policy and send money to the one vault the owner connected.
- **Per-business positions.** The treasury holds the vault shares and records which business owns each one (`position`), so every business sees its own invested value and its yield.
- **Automatic withdrawal on payout.** If a payout needs more than the business's cash, the contract first brings that business's money back from the vault. Suppliers get paid on time without anyone stepping in.
- **Asset check.** `set_vault` reads the vault's assets on-chain and refuses a vault whose asset differs from the treasury's.

## SCF track fit

The SCF 7.0 **Integration Track** funds "end-user applications whose primary purpose is to integrate a specific Stellar ecosystem building block". OneTreasury fits that description: its integration is with DeFindex, and the end users are SME owners.

- **Partner:** DeFindex (Palta Labs), a vault aggregator that routes deposits into strategies such as Blend lending. At the time of writing it appears on the SCF [Integration List](https://stellar.gitbook.io/scf-handbook/scf-awards/build-award/integration-track/integration-list); check the list before applying, because it changes every quarter.
- **The integration is the product, not a mention.** Investing, withdrawing, sweeping and pricing positions are contract-to-contract calls to the vault (`deposit`, `withdraw`, `get_assets`, `get_asset_amounts_per_shares`). They run live on testnet against the DeFindex XLM vault `CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6`.
- **Already built:** an anchor integration (SEP-10/SEP-24 cash in and out), which also draws on Integration List components.

## Honest limits

- On testnet the DeFindex XLM vault currently holds its funds idle (`invested_amount` is 0), so the demo shows little or no yield. The contract calls are the same on mainnet, but the yield there depends on the strategy.
- The vault uses integer share maths, so withdrawals can come back a few stroops below what went in.
- Vault funds carry the vault's and its strategies' risk. Payouts can only pull money back while the vault lets withdrawals through.
- The contract has not had an external audit.

## Next steps toward mainnet

1. USDC treasuries with the DeFindex USDC vault, because SMEs think in dollars or naira, not XLM.
2. A keeper (cron job or OpenZeppelin Relayer) that sweeps on a schedule.
3. Naira off-ramp through a SEP-24 anchor already in the ecosystem.
4. An external audit before going live on mainnet.
