# Security policy

## Supported versions

Only the latest `main` branch and the testnet deployment listed in the README are supported.

## Reporting a vulnerability

Please report vulnerabilities privately with GitHub's **Report a vulnerability** button on the Security tab. Do not open a public issue. Include the affected function or page, steps to reproduce, and the impact you expect. We aim to reply within 72 hours and to ship a fix or mitigation within 14 days for confirmed issues.

## Scope

In scope: the Soroban contract in `contracts/treasury` and the web app in `app/`.
Out of scope: Stellar network, Freighter, the testnet anchor, and third-party dependencies (report those upstream).

## Status

The contract has not had an external audit. It is deployed on testnet only. Do not use it with real funds until an independent audit is complete.
