//! Minimal stand-in for a single-asset DeFindex vault, for tests.
//! Shares are minted pro rata; `add_yield` lets tests simulate earnings.
use crate::reserves::{AssetStrategySet, Strategy};
use soroban_sdk::{
    contract, contractimpl, contracttype, token, vec, Address, Env, String, Val, Vec,
};

#[contracttype]
enum K {
    Asset,
    Supply,
    Bal(Address),
}

#[contract]
pub struct MockVault;

fn assets_held(env: &Env) -> i128 {
    let a: Address = env.storage().instance().get(&K::Asset).unwrap();
    token::Client::new(env, &a).balance(&env.current_contract_address())
}

#[contractimpl]
impl MockVault {
    pub fn init(env: Env, asset: Address) {
        env.storage().instance().set(&K::Asset, &asset);
    }

    pub fn get_assets(env: Env) -> Vec<AssetStrategySet> {
        let a: Address = env.storage().instance().get(&K::Asset).unwrap();
        vec![
            &env,
            AssetStrategySet {
                address: a.clone(),
                strategies: vec![
                    &env,
                    Strategy {
                        address: a,
                        name: String::from_str(&env, "Mock"),
                        paused: false,
                    },
                ],
            },
        ]
    }

    pub fn deposit(
        env: Env,
        amounts_desired: Vec<i128>,
        _amounts_min: Vec<i128>,
        from: Address,
        _invest: bool,
    ) -> (Vec<i128>, i128, Option<Val>) {
        from.require_auth();
        let amount = amounts_desired.get(0).unwrap();
        let supply: i128 = env.storage().instance().get(&K::Supply).unwrap_or(0);
        let held = assets_held(&env);
        let shares = if supply == 0 {
            amount
        } else {
            amount * supply / held
        };
        let a: Address = env.storage().instance().get(&K::Asset).unwrap();
        token::Client::new(&env, &a).transfer(&from, env.current_contract_address(), &amount);
        let bal: i128 = env
            .storage()
            .instance()
            .get(&K::Bal(from.clone()))
            .unwrap_or(0);
        env.storage().instance().set(&K::Bal(from), &(bal + shares));
        env.storage().instance().set(&K::Supply, &(supply + shares));
        (vec![&env, amount], shares, None)
    }

    pub fn withdraw(env: Env, shares: i128, _min: Vec<i128>, from: Address) -> Vec<i128> {
        from.require_auth();
        let supply: i128 = env.storage().instance().get(&K::Supply).unwrap();
        let out = shares * assets_held(&env) / supply;
        let bal: i128 = env.storage().instance().get(&K::Bal(from.clone())).unwrap();
        env.storage()
            .instance()
            .set(&K::Bal(from.clone()), &(bal - shares));
        env.storage().instance().set(&K::Supply, &(supply - shares));
        let a: Address = env.storage().instance().get(&K::Asset).unwrap();
        token::Client::new(&env, &a).transfer(&env.current_contract_address(), &from, &out);
        vec![&env, out]
    }

    pub fn get_asset_amounts_per_shares(env: Env, vault_shares: i128) -> Vec<i128> {
        let supply: i128 = env.storage().instance().get(&K::Supply).unwrap_or(0);
        if supply == 0 {
            return vec![&env, 0];
        }
        vec![&env, vault_shares * assets_held(&env) / supply]
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().instance().get(&K::Bal(id)).unwrap_or(0)
    }
}
