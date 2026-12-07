//! OneTreasury: one on-chain treasury for a group of businesses.
//!
//! The owner holds one Stellar asset (e.g. USDC) in this contract and splits it
//! into per-business sub-ledgers. Customers deposit into a business, the owner
//! moves funds between businesses, pays out with an optional daily cap, and can
//! open Drips-style streams that release funds to a recipient every second.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env, String, Vec,
};

const DAY: u64 = 86_400;
const BUMP: u32 = 518_400; // ~30 days of ledgers
const THRESHOLD: u32 = 120_960;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    InvalidAmount = 4,
    UnknownBusiness = 5,
    InsufficientFunds = 6,
    PayoutCapExceeded = 7,
    UnknownStream = 8,
    SameBusiness = 9,
    NeedsApproval = 10,
    UnknownProposal = 11,
    NotApprover = 12,
    AlreadyApproved = 13,
    NotEnoughApprovals = 14,
    AlreadyExecuted = 15,
    InvalidConfig = 16,
    NoVault = 17,
    VaultAssetMismatch = 18,
    NoReservePolicy = 19,
    VaultInUse = 20,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Role {
    /// Sees one business and may share its details. Cannot move money.
    Manager,
    /// Read-only across every business.
    Accountant,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Business {
    pub name: String,
    pub balance: i128,
    /// 0 means no cap.
    pub daily_payout_cap: i128,
    pub paid_today: i128,
    pub cap_day: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Stream {
    pub business: u32,
    pub recipient: Address,
    pub rate_per_second: i128,
    pub start: u64,
    pub end: u64,
    pub withdrawn: i128,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Owner,
    Token,
    BusinessCount,
    Business(u32),
    Member(Address),
    StreamCount,
    Stream(u32),
    MultiSig,
    ProposalCount,
    Proposal(u32),
    /// DeFindex vault used for idle cash.
    Vault,
    /// Vault shares held by the treasury, in total and per business.
    TotalShares,
    Shares(u32),
    /// Amount a business keeps liquid; anything above can be swept into the vault.
    Reserve(u32),
}

/// Payouts above `limit` need `threshold` approvals from `approvers`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MultiSig {
    pub approvers: Vec<Address>,
    pub threshold: u32,
    pub limit: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Proposal {
    pub business: u32,
    pub to: Address,
    pub amount: i128,
    pub approvals: Vec<Address>,
    pub executed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Membership {
    pub role: Role,
    pub business: u32,
}

#[contractevent(topics = ["deposit"], data_format = "vec")]
pub struct Deposit {
    #[topic]
    pub business: u32,
    pub from: Address,
    pub amount: i128,
}

#[contractevent(topics = ["move"], data_format = "vec")]
pub struct Move {
    #[topic]
    pub from: u32,
    #[topic]
    pub to: u32,
    pub amount: i128,
}

#[contractevent(topics = ["payout"], data_format = "vec")]
pub struct Payout {
    #[topic]
    pub business: u32,
    pub to: Address,
    pub amount: i128,
}

#[contractevent(topics = ["stream"], data_format = "vec")]
pub struct StreamOpened {
    #[topic]
    pub id: u32,
    pub business: u32,
    pub recipient: Address,
    pub total: i128,
}

#[contractevent(topics = ["withdraw"], data_format = "vec")]
pub struct StreamWithdrawn {
    #[topic]
    pub id: u32,
    pub amount: i128,
}

#[contractevent(topics = ["cancel"], data_format = "vec")]
pub struct StreamCancelled {
    #[topic]
    pub id: u32,
    pub refund: i128,
}

#[contractevent(topics = ["proposal"], data_format = "vec")]
pub struct PayoutProposed {
    #[topic]
    pub id: u32,
    pub business: u32,
    pub to: Address,
    pub amount: i128,
}

#[contract]
pub struct OneTreasury;

fn owner(env: &Env) -> Result<Address, Error> {
    env.storage()
        .instance()
        .get(&Key::Owner)
        .ok_or(Error::NotInitialized)
}

fn require_owner(env: &Env) -> Result<Address, Error> {
    let o = owner(env)?;
    o.require_auth();
    Ok(o)
}

fn token_client(env: &Env) -> token::Client<'_> {
    let addr: Address = env.storage().instance().get(&Key::Token).unwrap();
    token::Client::new(env, &addr)
}

fn load_business(env: &Env, id: u32) -> Result<Business, Error> {
    let key = Key::Business(id);
    let b = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::UnknownBusiness)?;
    env.storage().persistent().extend_ttl(&key, THRESHOLD, BUMP);
    Ok(b)
}

fn save_business(env: &Env, id: u32, b: &Business) {
    let key = Key::Business(id);
    env.storage().persistent().set(&key, b);
    env.storage().persistent().extend_ttl(&key, THRESHOLD, BUMP);
}

fn positive(amount: i128) -> Result<(), Error> {
    if amount <= 0 {
        Err(Error::InvalidAmount)
    } else {
        Ok(())
    }
}

fn do_payout(env: &Env, business: u32, to: Address, amount: i128) -> Result<(), Error> {
    positive(amount)?;
    let mut b = load_business(env, business)?;
    if b.balance < amount && reserves::shares_of(env, business) > 0 {
        // Not enough cash on hand: pull this business's money back from the vault first.
        reserves::divest_all(env, business)?;
        b = load_business(env, business)?;
    }
    if b.balance < amount {
        return Err(Error::InsufficientFunds);
    }
    let today = env.ledger().timestamp() / DAY;
    if b.cap_day != today {
        b.cap_day = today;
        b.paid_today = 0;
    }
    if b.daily_payout_cap > 0 && b.paid_today + amount > b.daily_payout_cap {
        return Err(Error::PayoutCapExceeded);
    }
    b.balance -= amount;
    b.paid_today += amount;
    save_business(env, business, &b);
    token_client(env).transfer(&env.current_contract_address(), &to, &amount);
    Payout {
        business,
        to,
        amount,
    }
    .publish(env);
    Ok(())
}

fn vested(env: &Env, s: &Stream) -> i128 {
    let now = env.ledger().timestamp().min(s.end);
    if now <= s.start {
        return 0;
    }
    s.rate_per_second * (now - s.start) as i128
}

#[contractimpl]
impl OneTreasury {
    pub fn initialize(env: Env, owner: Address, token: Address) -> Result<(), Error> {
        if env.storage().instance().has(&Key::Owner) {
            return Err(Error::AlreadyInitialized);
        }
        owner.require_auth();
        env.storage().instance().set(&Key::Owner, &owner);
        env.storage().instance().set(&Key::Token, &token);
        env.storage().instance().extend_ttl(THRESHOLD, BUMP);
        Ok(())
    }

    pub fn owner(env: Env) -> Result<Address, Error> {
        owner(&env)
    }

    pub fn add_business(env: Env, name: String) -> Result<u32, Error> {
        require_owner(&env)?;
        let id: u32 = env
            .storage()
            .instance()
            .get(&Key::BusinessCount)
            .unwrap_or(0);
        save_business(
            &env,
            id,
            &Business {
                name,
                balance: 0,
                daily_payout_cap: 0,
                paid_today: 0,
                cap_day: 0,
            },
        );
        env.storage().instance().set(&Key::BusinessCount, &(id + 1));
        Ok(id)
    }

    pub fn business(env: Env, id: u32) -> Result<Business, Error> {
        load_business(&env, id)
    }

    pub fn business_count(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&Key::BusinessCount)
            .unwrap_or(0)
    }

    /// Main total: the sum of every business balance.
    pub fn total(env: Env) -> i128 {
        let n = Self::business_count(env.clone());
        (0..n)
            .map(|i| load_business(&env, i).map(|b| b.balance).unwrap_or(0))
            .sum()
    }

    pub fn set_member(env: Env, member: Address, role: Role, business: u32) -> Result<(), Error> {
        require_owner(&env)?;
        load_business(&env, business)?;
        env.storage()
            .persistent()
            .set(&Key::Member(member), &Membership { role, business });
        Ok(())
    }

    pub fn remove_member(env: Env, member: Address) -> Result<(), Error> {
        require_owner(&env)?;
        env.storage().persistent().remove(&Key::Member(member));
        Ok(())
    }

    pub fn member(env: Env, member: Address) -> Option<Membership> {
        env.storage().persistent().get(&Key::Member(member))
    }

    /// Whether `viewer` may see a business: the owner and accountants see all,
    /// a manager sees only their own business.
    pub fn can_view(env: Env, viewer: Address, business: u32) -> bool {
        if owner(&env).map(|o| o == viewer).unwrap_or(false) {
            return true;
        }
        match Self::member(env, viewer) {
            Some(Membership {
                role: Role::Accountant,
                ..
            }) => true,
            Some(Membership {
                role: Role::Manager,
                business: b,
            }) => b == business,
            None => false,
        }
    }

    pub fn deposit(env: Env, from: Address, business: u32, amount: i128) -> Result<(), Error> {
        from.require_auth();
        positive(amount)?;
        let mut b = load_business(&env, business)?;
        token_client(&env).transfer(&from, env.current_contract_address(), &amount);
        b.balance += amount;
        save_business(&env, business, &b);
        Deposit {
            business,
            from,
            amount,
        }
        .publish(&env);
        Ok(())
    }

    pub fn move_funds(env: Env, from: u32, to: u32, amount: i128) -> Result<(), Error> {
        require_owner(&env)?;
        positive(amount)?;
        if from == to {
            return Err(Error::SameBusiness);
        }
        let mut a = load_business(&env, from)?;
        let mut b = load_business(&env, to)?;
        if a.balance < amount {
            return Err(Error::InsufficientFunds);
        }
        a.balance -= amount;
        b.balance += amount;
        save_business(&env, from, &a);
        save_business(&env, to, &b);
        Move { from, to, amount }.publish(&env);
        Ok(())
    }

    pub fn set_payout_cap(env: Env, business: u32, cap: i128) -> Result<(), Error> {
        require_owner(&env)?;
        if cap < 0 {
            return Err(Error::InvalidAmount);
        }
        let mut b = load_business(&env, business)?;
        b.daily_payout_cap = cap;
        save_business(&env, business, &b);
        Ok(())
    }

    pub fn payout(env: Env, business: u32, to: Address, amount: i128) -> Result<(), Error> {
        require_owner(&env)?;
        if let Some(ms) = Self::multisig(env.clone()) {
            if amount > ms.limit {
                return Err(Error::NeedsApproval);
            }
        }
        do_payout(&env, business, to, amount)
    }

    /// Configure multi-sig for large payouts. An empty approver list turns it off.
    pub fn set_multisig(
        env: Env,
        approvers: Vec<Address>,
        threshold: u32,
        limit: i128,
    ) -> Result<(), Error> {
        require_owner(&env)?;
        if approvers.is_empty() {
            env.storage().instance().remove(&Key::MultiSig);
            return Ok(());
        }
        if threshold == 0 || threshold > approvers.len() || limit < 0 {
            return Err(Error::InvalidConfig);
        }
        env.storage().instance().set(
            &Key::MultiSig,
            &MultiSig {
                approvers,
                threshold,
                limit,
            },
        );
        Ok(())
    }

    pub fn multisig(env: Env) -> Option<MultiSig> {
        env.storage().instance().get(&Key::MultiSig)
    }

    /// The owner proposes a payout that needs approvals.
    pub fn propose_payout(
        env: Env,
        business: u32,
        to: Address,
        amount: i128,
    ) -> Result<u32, Error> {
        require_owner(&env)?;
        positive(amount)?;
        load_business(&env, business)?;
        let id: u32 = env
            .storage()
            .instance()
            .get(&Key::ProposalCount)
            .unwrap_or(0);
        let p = Proposal {
            business,
            to: to.clone(),
            amount,
            approvals: Vec::new(&env),
            executed: false,
        };
        env.storage().persistent().set(&Key::Proposal(id), &p);
        env.storage().instance().set(&Key::ProposalCount, &(id + 1));
        PayoutProposed {
            id,
            business,
            to,
            amount,
        }
        .publish(&env);
        Ok(id)
    }

    pub fn approve_payout(env: Env, approver: Address, id: u32) -> Result<u32, Error> {
        approver.require_auth();
        let ms = Self::multisig(env.clone()).ok_or(Error::InvalidConfig)?;
        if !ms.approvers.contains(&approver) {
            return Err(Error::NotApprover);
        }
        let mut p = Self::proposal(env.clone(), id)?;
        if p.executed {
            return Err(Error::AlreadyExecuted);
        }
        if p.approvals.contains(&approver) {
            return Err(Error::AlreadyApproved);
        }
        p.approvals.push_back(approver);
        env.storage().persistent().set(&Key::Proposal(id), &p);
        Ok(p.approvals.len())
    }

    /// Anyone may execute once enough approvals are in.
    pub fn execute_payout(env: Env, id: u32) -> Result<(), Error> {
        let mut p = Self::proposal(env.clone(), id)?;
        if p.executed {
            return Err(Error::AlreadyExecuted);
        }
        let threshold = Self::multisig(env.clone())
            .map(|m| m.threshold)
            .unwrap_or(0);
        if p.approvals.len() < threshold {
            return Err(Error::NotEnoughApprovals);
        }
        p.executed = true;
        env.storage().persistent().set(&Key::Proposal(id), &p);
        do_payout(&env, p.business, p.to, p.amount)
    }

    pub fn proposal(env: Env, id: u32) -> Result<Proposal, Error> {
        env.storage()
            .persistent()
            .get(&Key::Proposal(id))
            .ok_or(Error::UnknownProposal)
    }

    pub fn proposal_count(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&Key::ProposalCount)
            .unwrap_or(0)
    }

    pub fn stream_count(env: Env) -> u32 {
        env.storage().instance().get(&Key::StreamCount).unwrap_or(0)
    }

    /// Owner-only code upgrade. Storage is kept.
    pub fn upgrade(env: Env, new_wasm_hash: BytesN<32>) -> Result<(), Error> {
        require_owner(&env)?;
        env.deployer()
            .update_current_contract(soroban_sdk::ContractExecutable::Wasm(new_wasm_hash));
        Ok(())
    }

    /// Keep the contract and every business entry alive. Anyone may call it.
    pub fn extend_ttl(env: Env) {
        env.storage().instance().extend_ttl(THRESHOLD, BUMP);
        for i in 0..Self::business_count(env.clone()) {
            let key = Key::Business(i);
            if env.storage().persistent().has(&key) {
                env.storage().persistent().extend_ttl(&key, THRESHOLD, BUMP);
            }
        }
    }

    /// Reserve `rate_per_second * duration` from a business and stream it to
    /// `recipient` (payroll, rent, supplier retainers).
    pub fn open_stream(
        env: Env,
        business: u32,
        recipient: Address,
        rate_per_second: i128,
        duration: u64,
    ) -> Result<u32, Error> {
        require_owner(&env)?;
        positive(rate_per_second)?;
        if duration == 0 {
            return Err(Error::InvalidAmount);
        }
        let total = rate_per_second
            .checked_mul(duration as i128)
            .ok_or(Error::InvalidAmount)?;
        let mut b = load_business(&env, business)?;
        if b.balance < total {
            return Err(Error::InsufficientFunds);
        }
        b.balance -= total;
        save_business(&env, business, &b);
        let start = env.ledger().timestamp();
        let id: u32 = env.storage().instance().get(&Key::StreamCount).unwrap_or(0);
        let s = Stream {
            business,
            recipient: recipient.clone(),
            rate_per_second,
            start,
            end: start + duration,
            withdrawn: 0,
        };
        env.storage().persistent().set(&Key::Stream(id), &s);
        env.storage().instance().set(&Key::StreamCount, &(id + 1));
        StreamOpened {
            id,
            business,
            recipient,
            total,
        }
        .publish(&env);
        Ok(id)
    }

    pub fn stream(env: Env, id: u32) -> Result<Stream, Error> {
        env.storage()
            .persistent()
            .get(&Key::Stream(id))
            .ok_or(Error::UnknownStream)
    }

    pub fn withdrawable(env: Env, id: u32) -> Result<i128, Error> {
        let s = Self::stream(env.clone(), id)?;
        Ok(vested(&env, &s) - s.withdrawn)
    }

    pub fn withdraw_stream(env: Env, id: u32) -> Result<i128, Error> {
        let mut s = Self::stream(env.clone(), id)?;
        s.recipient.require_auth();
        let amount = vested(&env, &s) - s.withdrawn;
        if amount > 0 {
            s.withdrawn += amount;
            env.storage().persistent().set(&Key::Stream(id), &s);
            token_client(&env).transfer(&env.current_contract_address(), &s.recipient, &amount);
            StreamWithdrawn { id, amount }.publish(&env);
        }
        Ok(amount)
    }

    /// Stop a stream: the recipient keeps what has vested, the rest returns to
    /// the business.
    pub fn cancel_stream(env: Env, id: u32) -> Result<i128, Error> {
        require_owner(&env)?;
        let mut s = Self::stream(env.clone(), id)?;
        let now = env.ledger().timestamp();
        if now >= s.end {
            return Ok(0);
        }
        let total = s.rate_per_second * (s.end - s.start) as i128;
        let vested_now = vested(&env, &s);
        let refund = total - vested_now;
        s.end = now.max(s.start);
        env.storage().persistent().set(&Key::Stream(id), &s);
        let mut b = load_business(&env, s.business)?;
        b.balance += refund;
        save_business(&env, s.business, &b);
        StreamCancelled { id, refund }.publish(&env);
        Ok(refund)
    }
}

mod reserves;
pub use reserves::Position;

#[cfg(test)]
mod mock_vault;
#[cfg(test)]
mod test;
#[cfg(test)]
mod test_reserves;
