#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{token::StellarAssetClient, token::TokenClient, vec, Address, Env, String};

struct Setup<'a> {
    env: Env,
    owner: Address,
    customer: Address,
    token: TokenClient<'a>,
    c: OneTreasuryClient<'a>,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let owner = Address::generate(&env);
    let customer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(owner.clone());
    StellarAssetClient::new(&env, &sac.address()).mint(&customer, &1_000_000);
    let token = TokenClient::new(&env, &sac.address());
    let id = env.register(OneTreasury, ());
    let c = OneTreasuryClient::new(&env, &id);
    c.initialize(&owner, &sac.address());
    c.add_business(&String::from_str(&env, "Mama Put Kitchen"));
    c.add_business(&String::from_str(&env, "Gadget Hub Ikeja"));
    Setup {
        env,
        owner,
        customer,
        token,
        c,
    }
}

#[test]
fn init_twice_fails() {
    let s = setup();
    let t = Address::generate(&s.env);
    assert_eq!(
        s.c.try_initialize(&s.owner, &t),
        Err(Ok(Error::AlreadyInitialized))
    );
}

#[test]
fn deposit_credits_business_and_total() {
    let s = setup();
    s.c.deposit(&s.customer, &0, &5_000);
    s.c.deposit(&s.customer, &1, &2_000);
    assert_eq!(s.c.business(&0).balance, 5_000);
    assert_eq!(s.c.total(), 7_000);
    assert_eq!(s.token.balance(&s.c.address), 7_000);
}

#[test]
fn deposit_rejects_bad_input() {
    let s = setup();
    assert_eq!(
        s.c.try_deposit(&s.customer, &0, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.c.try_deposit(&s.customer, &9, &10),
        Err(Ok(Error::UnknownBusiness))
    );
}

#[test]
fn move_keeps_total() {
    let s = setup();
    s.c.deposit(&s.customer, &0, &5_000);
    s.c.move_funds(&0, &1, &1_500);
    assert_eq!(s.c.business(&0).balance, 3_500);
    assert_eq!(s.c.business(&1).balance, 1_500);
    assert_eq!(s.c.total(), 5_000);
    assert_eq!(
        s.c.try_move_funds(&0, &1, &10_000),
        Err(Ok(Error::InsufficientFunds))
    );
    assert_eq!(s.c.try_move_funds(&0, &0, &1), Err(Ok(Error::SameBusiness)));
}

#[test]
fn payout_respects_daily_cap_and_resets() {
    let s = setup();
    let supplier = Address::generate(&s.env);
    s.c.deposit(&s.customer, &0, &10_000);
    s.c.set_payout_cap(&0, &3_000);
    s.c.payout(&0, &supplier, &2_000);
    assert_eq!(
        s.c.try_payout(&0, &supplier, &1_500),
        Err(Ok(Error::PayoutCapExceeded))
    );
    s.env.ledger().with_mut(|l| l.timestamp += 86_400);
    s.c.payout(&0, &supplier, &3_000);
    assert_eq!(s.token.balance(&supplier), 5_000);
    assert_eq!(s.c.business(&0).balance, 5_000);
}

#[test]
fn stream_vests_per_second_and_cancel_refunds() {
    let s = setup();
    let staff = Address::generate(&s.env);
    s.c.deposit(&s.customer, &0, &10_000);
    let id = s.c.open_stream(&0, &staff, &10, &100); // 1_000 over 100s
    assert_eq!(s.c.business(&0).balance, 9_000);
    s.env.ledger().with_mut(|l| l.timestamp += 30);
    assert_eq!(s.c.withdrawable(&id), 300);
    assert_eq!(s.c.withdraw_stream(&id), 300);
    assert_eq!(s.token.balance(&staff), 300);
    s.env.ledger().with_mut(|l| l.timestamp += 20);
    assert_eq!(s.c.cancel_stream(&id), 500);
    assert_eq!(s.c.business(&0).balance, 9_500);
    s.env.ledger().with_mut(|l| l.timestamp += 1_000);
    assert_eq!(s.c.withdraw_stream(&id), 200);
    assert_eq!(s.token.balance(&staff), 500);
    assert_eq!(s.c.withdrawable(&id), 0);
}

#[test]
fn stream_needs_funds() {
    let s = setup();
    let staff = Address::generate(&s.env);
    assert_eq!(
        s.c.try_open_stream(&0, &staff, &10, &100),
        Err(Ok(Error::InsufficientFunds))
    );
}

#[test]
fn roles_control_visibility() {
    let s = setup();
    let mgr = Address::generate(&s.env);
    let acct = Address::generate(&s.env);
    let stranger = Address::generate(&s.env);
    s.c.set_member(&mgr, &Role::Manager, &1);
    s.c.set_member(&acct, &Role::Accountant, &0);
    assert!(s.c.can_view(&s.owner, &0));
    assert!(s.c.can_view(&mgr, &1));
    assert!(!s.c.can_view(&mgr, &0));
    assert!(s.c.can_view(&acct, &1));
    assert!(!s.c.can_view(&stranger, &0));
    s.c.remove_member(&mgr);
    assert!(!s.c.can_view(&mgr, &1));
}

#[test]
#[should_panic]
fn payout_requires_owner_auth() {
    let env = Env::default();
    let owner = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(owner.clone());
    let id = env.register(OneTreasury, ());
    let c = OneTreasuryClient::new(&env, &id);
    env.mock_all_auths();
    c.initialize(&owner, &sac.address());
    c.add_business(&String::from_str(&env, "A"));
    env.set_auths(&[]);
    c.payout(&0, &Address::generate(&env), &1);
}

#[test]
fn large_payout_needs_multisig_approvals() {
    let s = setup();
    let (a1, a2, a3) = (
        Address::generate(&s.env),
        Address::generate(&s.env),
        Address::generate(&s.env),
    );
    let supplier = Address::generate(&s.env);
    s.c.deposit(&s.customer, &0, &10_000);
    s.c.set_multisig(
        &vec![&s.env, a1.clone(), a2.clone(), a3.clone()],
        &2,
        &1_000,
    );
    s.c.payout(&0, &supplier, &500); // under limit: direct
    assert_eq!(
        s.c.try_payout(&0, &supplier, &2_000),
        Err(Ok(Error::NeedsApproval))
    );
    let id = s.c.propose_payout(&0, &supplier, &2_000);
    assert_eq!(
        s.c.try_execute_payout(&id),
        Err(Ok(Error::NotEnoughApprovals))
    );
    assert_eq!(s.c.approve_payout(&a1, &id), 1);
    assert_eq!(
        s.c.try_approve_payout(&a1, &id),
        Err(Ok(Error::AlreadyApproved))
    );
    let stranger = Address::generate(&s.env);
    assert_eq!(
        s.c.try_approve_payout(&stranger, &id),
        Err(Ok(Error::NotApprover))
    );
    s.c.approve_payout(&a2, &id);
    s.c.execute_payout(&id);
    assert_eq!(s.token.balance(&supplier), 2_500);
    assert_eq!(s.c.try_execute_payout(&id), Err(Ok(Error::AlreadyExecuted)));
    assert_eq!(s.c.proposal_count(), 1);
}

#[test]
fn multisig_config_is_validated_and_can_be_turned_off() {
    let s = setup();
    let a1 = Address::generate(&s.env);
    assert_eq!(
        s.c.try_set_multisig(&vec![&s.env, a1.clone()], &2, &10),
        Err(Ok(Error::InvalidConfig))
    );
    s.c.set_multisig(&vec![&s.env, a1], &1, &10);
    assert!(s.c.multisig().is_some());
    s.c.set_multisig(&vec![&s.env], &0, &0);
    assert!(s.c.multisig().is_none());
}

#[test]
fn extend_ttl_and_counters() {
    let s = setup();
    s.c.extend_ttl();
    assert_eq!(s.c.business_count(), 2);
    assert_eq!(s.c.stream_count(), 0);
}
