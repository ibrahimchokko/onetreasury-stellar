#![cfg(test)]
extern crate std;

use crate::mock_vault::{MockVault, MockVaultClient};
use crate::*;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{Address, Env, String};

struct S<'a> {
    env: Env,
    sac: StellarAssetClient<'a>,
    token: TokenClient<'a>,
    c: OneTreasuryClient<'a>,
    v: MockVaultClient<'a>,
    customer: Address,
}

fn setup<'a>() -> S<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let owner = Address::generate(&env);
    let customer = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(owner.clone());
    let sac = StellarAssetClient::new(&env, &asset.address());
    sac.mint(&customer, &1_000_000);
    let token = TokenClient::new(&env, &asset.address());
    let c = OneTreasuryClient::new(&env, &env.register(OneTreasury, ()));
    c.initialize(&owner, &asset.address());
    c.add_business(&String::from_str(&env, "Kitchen"));
    c.add_business(&String::from_str(&env, "Shop"));
    let v = MockVaultClient::new(&env, &env.register(MockVault, ()));
    v.init(&asset.address());
    S {
        env,
        sac,
        token,
        c,
        v,
        customer,
    }
}

#[test]
fn vault_must_hold_the_treasury_asset() {
    let s = setup();
    let other = s
        .env
        .register_stellar_asset_contract_v2(Address::generate(&s.env));
    let wrong = MockVaultClient::new(&s.env, &s.env.register(MockVault, ()));
    wrong.init(&other.address());
    assert_eq!(
        s.c.try_set_vault(&wrong.address),
        Err(Ok(Error::VaultAssetMismatch))
    );
    s.c.set_vault(&s.v.address);
    assert_eq!(s.c.vault(), Some(s.v.address.clone()));
}

#[test]
fn invest_moves_cash_into_the_vault_and_tracks_shares() {
    let s = setup();
    assert_eq!(s.c.try_invest(&0, &10), Err(Ok(Error::NoVault)));
    s.c.set_vault(&s.v.address);
    s.c.deposit(&s.customer, &0, &10_000);
    let minted = s.c.invest(&0, &6_000);
    assert_eq!(minted, 6_000);
    assert_eq!(s.c.business(&0).balance, 4_000);
    assert_eq!(s.token.balance(&s.v.address), 6_000);
    assert_eq!(
        s.c.position(&0),
        Position {
            shares: 6_000,
            value: 6_000
        }
    );
    assert_eq!(
        s.c.try_invest(&0, &5_000),
        Err(Ok(Error::InsufficientFunds))
    );
    assert_eq!(s.c.try_clear_vault(), Err(Ok(Error::VaultInUse)));
}

#[test]
fn yield_accrues_to_the_business_and_divest_returns_it() {
    let s = setup();
    s.c.set_vault(&s.v.address);
    s.c.deposit(&s.customer, &0, &10_000);
    s.c.deposit(&s.customer, &1, &10_000);
    s.c.invest(&0, &6_000);
    s.c.invest(&1, &2_000);
    s.sac.mint(&s.v.address, &800); // 10% yield on 8_000
    assert_eq!(s.c.position(&0).value, 6_600);
    assert_eq!(s.c.position(&1).value, 2_200);
    let got = s.c.divest(&0, &0); // all
    assert_eq!(got, 6_600);
    assert_eq!(s.c.business(&0).balance, 10_600);
    assert_eq!(
        s.c.position(&0),
        Position {
            shares: 0,
            value: 0
        }
    );
}

#[test]
fn sweep_follows_the_reserve_policy_and_anyone_can_call_it() {
    let s = setup();
    s.c.set_vault(&s.v.address);
    s.c.deposit(&s.customer, &0, &10_000);
    assert_eq!(s.c.try_sweep(&0), Err(Ok(Error::NoReservePolicy)));
    s.c.set_reserve(&0, &Some(3_000));
    assert_eq!(s.c.sweep(&0), 7_000);
    assert_eq!(s.c.business(&0).balance, 3_000);
    assert_eq!(s.c.sweep(&0), 0); // nothing above the reserve
    assert_eq!(
        s.c.try_set_reserve(&0, &Some(-1)),
        Err(Ok(Error::InvalidAmount))
    );
    s.c.set_reserve(&0, &None);
    assert_eq!(s.c.reserve(&0), None);
}

#[test]
fn payout_pulls_money_back_from_the_vault_when_cash_is_short() {
    let s = setup();
    let supplier = Address::generate(&s.env);
    s.c.set_vault(&s.v.address);
    s.c.deposit(&s.customer, &0, &10_000);
    s.c.set_reserve(&0, &Some(1_000));
    s.c.sweep(&0); // 9_000 invested, 1_000 cash
    s.c.payout(&0, &supplier, &4_000);
    assert_eq!(s.token.balance(&supplier), 4_000);
    assert_eq!(s.c.position(&0).shares, 0);
    assert_eq!(s.c.business(&0).balance, 6_000);
    assert_eq!(s.token.balance(&s.c.address), 6_000);
}

#[test]
#[should_panic]
fn invest_requires_owner_auth() {
    let s = setup();
    s.c.set_vault(&s.v.address);
    s.c.deposit(&s.customer, &0, &10_000);
    s.env.set_auths(&[]);
    s.c.invest(&0, &1_000);
}
