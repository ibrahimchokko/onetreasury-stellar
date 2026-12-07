//! Idle-cash reserves: each business can keep a set amount liquid and park the rest
//! in a DeFindex vault (https://defindex.io), which routes it into yield strategies.
//!
//! The treasury holds the vault shares and keeps a per-business share ledger, so every
//! business sees its own invested position. Payouts pull money back automatically.

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contractevent, contractimpl, contracttype, symbol_short, vec, Address, Env, IntoVal, String,
    Symbol, Val, Vec,
};

use crate::{
    load_business, owner, positive, save_business, Error, Key, OneTreasury, OneTreasuryArgs,
    OneTreasuryClient,
};

/// Mirrors DeFindex `Strategy` (field names must match for decoding).
#[contracttype]
#[derive(Clone, Debug)]
pub struct Strategy {
    pub address: Address,
    pub name: String,
    pub paused: bool,
}

/// Mirrors DeFindex `AssetStrategySet`.
#[contracttype]
#[derive(Clone, Debug)]
pub struct AssetStrategySet {
    pub address: Address,
    pub strategies: Vec<Strategy>,
}

/// A business's invested position.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Position {
    pub shares: i128,
    /// Current value in the treasury's asset, priced by the vault.
    pub value: i128,
}

#[contractevent(topics = ["invest"], data_format = "vec")]
pub struct Invested {
    #[topic]
    pub business: u32,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent(topics = ["divest"], data_format = "vec")]
pub struct Divested {
    #[topic]
    pub business: u32,
    pub shares: i128,
    pub amount: i128,
}

fn vault(env: &Env) -> Result<Address, Error> {
    env.storage()
        .instance()
        .get(&Key::Vault)
        .ok_or(Error::NoVault)
}

pub(crate) fn shares_of(env: &Env, business: u32) -> i128 {
    env.storage()
        .persistent()
        .get(&Key::Shares(business))
        .unwrap_or(0)
}

fn set_shares(env: &Env, business: u32, shares: i128) {
    let total: i128 = env.storage().instance().get(&Key::TotalShares).unwrap_or(0);
    let delta = shares - shares_of(env, business);
    env.storage()
        .instance()
        .set(&Key::TotalShares, &(total + delta));
    if shares == 0 {
        env.storage().persistent().remove(&Key::Shares(business));
    } else {
        env.storage()
            .persistent()
            .set(&Key::Shares(business), &shares);
    }
}

fn token(env: &Env) -> Address {
    env.storage().instance().get(&Key::Token).unwrap()
}

fn do_invest(env: &Env, business: u32, amount: i128) -> Result<i128, Error> {
    positive(amount)?;
    let v = vault(env)?;
    let mut b = load_business(env, business)?;
    if b.balance < amount {
        return Err(Error::InsufficientFunds);
    }
    let me = env.current_contract_address();
    // The vault pulls the asset from us inside its own call, so authorize that
    // nested transfer explicitly.
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: token(env),
                fn_name: symbol_short!("transfer"),
                args: (me.clone(), v.clone(), amount).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
    let args: Vec<Val> = vec![
        env,
        vec![env, amount].into_val(env),
        vec![env, amount].into_val(env),
        me.into_val(env),
        true.into_val(env),
    ];
    let (_amounts, minted, _alloc): (Vec<i128>, i128, Val) =
        env.invoke_contract(&v, &Symbol::new(env, "deposit"), args);
    b.balance -= amount;
    save_business(env, business, &b);
    set_shares(env, business, shares_of(env, business) + minted);
    Invested {
        business,
        amount,
        shares: minted,
    }
    .publish(env);
    Ok(minted)
}

fn do_divest(env: &Env, business: u32, shares: i128) -> Result<i128, Error> {
    positive(shares)?;
    let held = shares_of(env, business);
    if shares > held {
        return Err(Error::InsufficientFunds);
    }
    let v = vault(env)?;
    let me = env.current_contract_address();
    let args: Vec<Val> = vec![
        env,
        shares.into_val(env),
        vec![env, 0i128].into_val(env),
        me.into_val(env),
    ];
    let out: Vec<i128> = env.invoke_contract(&v, &Symbol::new(env, "withdraw"), args);
    let amount = out.get(0).unwrap_or(0);
    let mut b = load_business(env, business)?;
    b.balance += amount;
    save_business(env, business, &b);
    set_shares(env, business, held - shares);
    Divested {
        business,
        shares,
        amount,
    }
    .publish(env);
    Ok(amount)
}

pub(crate) fn divest_all(env: &Env, business: u32) -> Result<i128, Error> {
    let held = shares_of(env, business);
    if held == 0 {
        return Ok(0);
    }
    do_divest(env, business, held)
}

fn require_owner(env: &Env) -> Result<(), Error> {
    owner(env)?.require_auth();
    Ok(())
}

#[contractimpl]
impl OneTreasury {
    /// Connect a DeFindex vault that holds the same asset as this treasury.
    pub fn set_vault(env: Env, vault: Address) -> Result<(), Error> {
        require_owner(&env)?;
        let total: i128 = env.storage().instance().get(&Key::TotalShares).unwrap_or(0);
        if total > 0 {
            return Err(Error::VaultInUse);
        }
        let assets: Vec<AssetStrategySet> =
            env.invoke_contract(&vault, &Symbol::new(&env, "get_assets"), vec![&env]);
        if assets.len() != 1 || assets.get(0).unwrap().address != token(&env) {
            return Err(Error::VaultAssetMismatch);
        }
        env.storage().instance().set(&Key::Vault, &vault);
        Ok(())
    }

    /// Disconnect the vault. Only allowed once nothing is invested.
    pub fn clear_vault(env: Env) -> Result<(), Error> {
        require_owner(&env)?;
        let total: i128 = env.storage().instance().get(&Key::TotalShares).unwrap_or(0);
        if total > 0 {
            return Err(Error::VaultInUse);
        }
        env.storage().instance().remove(&Key::Vault);
        Ok(())
    }

    pub fn vault(env: Env) -> Option<Address> {
        env.storage().instance().get(&Key::Vault)
    }

    /// How much a business always keeps liquid. `None` turns automatic sweeping off.
    pub fn set_reserve(env: Env, business: u32, keep_liquid: Option<i128>) -> Result<(), Error> {
        require_owner(&env)?;
        load_business(&env, business)?;
        match keep_liquid {
            Some(k) if k < 0 => return Err(Error::InvalidAmount),
            Some(k) => env.storage().persistent().set(&Key::Reserve(business), &k),
            None => env.storage().persistent().remove(&Key::Reserve(business)),
        }
        Ok(())
    }

    pub fn reserve(env: Env, business: u32) -> Option<i128> {
        env.storage().persistent().get(&Key::Reserve(business))
    }

    /// Owner moves `amount` of a business's cash into the vault. Returns shares minted.
    pub fn invest(env: Env, business: u32, amount: i128) -> Result<i128, Error> {
        require_owner(&env)?;
        do_invest(&env, business, amount)
    }

    /// Owner redeems `shares` (0 = all) back to the business's cash. Returns amount received.
    pub fn divest(env: Env, business: u32, shares: i128) -> Result<i128, Error> {
        require_owner(&env)?;
        if shares == 0 {
            return divest_all(&env, business);
        }
        do_divest(&env, business, shares)
    }

    /// Anyone (e.g. a keeper bot) may sweep cash above the business's reserve into the
    /// vault. It only follows the owner's policy, so it can't move money anywhere else.
    /// Returns the amount invested.
    pub fn sweep(env: Env, business: u32) -> Result<i128, Error> {
        let keep: i128 = env
            .storage()
            .persistent()
            .get(&Key::Reserve(business))
            .ok_or(Error::NoReservePolicy)?;
        let b = load_business(&env, business)?;
        let excess = b.balance - keep;
        if excess <= 0 {
            return Ok(0);
        }
        do_invest(&env, business, excess)?;
        Ok(excess)
    }

    /// A business's vault shares and their current value.
    pub fn position(env: Env, business: u32) -> Position {
        let shares = shares_of(&env, business);
        let value = match (shares > 0, Self::vault(env.clone())) {
            (true, Some(v)) => {
                let out: Vec<i128> = env.invoke_contract(
                    &v,
                    &Symbol::new(&env, "get_asset_amounts_per_shares"),
                    vec![&env, shares.into_val(&env)],
                );
                out.get(0).unwrap_or(0)
            }
            _ => 0,
        };
        Position { shares, value }
    }
}
