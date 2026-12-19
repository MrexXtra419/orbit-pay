#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, Env, String,
};

/// On-chain spending policy bound to a delegated AI agent key.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentPolicy {
    pub owner: Address,
    pub agent: Address,
    pub token: Address,
    pub max_per_call: i128,
    pub max_session_budget: i128,
    pub spent: i128,
    pub active: bool,
    pub nonce: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Policy(Address), // keyed by agent Address
    ChallengeUsed(String),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum VaultError {
    PolicyNotFound = 1,
    AgentRevoked = 2,
    InvalidAmount = 3,
    ExceedsPerCallCap = 4,
    ExceedsSessionBudget = 5,
    ChallengeAlreadySettled = 6,
    NotOwner = 7,
    NonceOverflow = 8,
}

/// Approx. ledgers per day on Stellar (5s ledgers).
const DAY_IN_LEDGERS: u32 = 17_280;
/// Extend a persistent entry's TTL to ~60 days whenever it drops under ~59 days.
const TTL_EXTEND_TO: u32 = 60 * DAY_IN_LEDGERS;
const TTL_THRESHOLD: u32 = TTL_EXTEND_TO - DAY_IN_LEDGERS;

#[contract]
pub struct AgentVaultContract;

#[contractimpl]
impl AgentVaultContract {
    /// Owner registers or updates an AI agent's spending policy and caps.
    /// Requires the human owner's signature (`owner.require_auth()`).
    pub fn set_policy(
        env: Env,
        owner: Address,
        agent: Address,
        token: Address,
        max_per_call: i128,
        max_session_budget: i128,
    ) -> Result<AgentPolicy, VaultError> {
        owner.require_auth();

        if max_per_call <= 0 || max_session_budget < max_per_call {
            return Err(VaultError::InvalidAmount);
        }

        let policy_key = DataKey::Policy(agent.clone());
        let policy = match env.storage().persistent().get::<_, AgentPolicy>(&policy_key) {
            // Existing policy: only its owner may update it. Spend history, nonce and
            // revocation state are preserved (an update never un-revokes or resets `spent`).
            Some(existing) => {
                if existing.owner != owner {
                    return Err(VaultError::NotOwner);
                }
                AgentPolicy {
                    token,
                    max_per_call,
                    max_session_budget,
                    ..existing
                }
            }
            None => AgentPolicy {
                owner: owner.clone(),
                agent: agent.clone(),
                token,
                max_per_call,
                max_session_budget,
                spent: 0,
                active: true,
                nonce: 0,
            },
        };

        env.storage().persistent().set(&policy_key, &policy);
        env.storage()
            .persistent()
            .extend_ttl(&policy_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.events().publish((symbol_short!("policy"), agent), max_session_budget);

        Ok(policy)
    }

    /// Autonomous AI agent settles an HTTP 402 / MPP challenge directly on-chain.
    /// Enforces: active flag, per-call cap, cumulative session budget, and replay protection.
    pub fn pay_mpp(
        env: Env,
        agent: Address,
        recipient: Address,
        amount: i128,
        challenge_id: String,
    ) -> Result<AgentPolicy, VaultError> {
        agent.require_auth();

        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }

        let challenge_key = DataKey::ChallengeUsed(challenge_id.clone());
        if env.storage().persistent().has(&challenge_key) {
            return Err(VaultError::ChallengeAlreadySettled);
        }

        let policy_key = DataKey::Policy(agent.clone());
        let mut policy: AgentPolicy = env
            .storage()
            .persistent()
            .get(&policy_key)
            .ok_or(VaultError::PolicyNotFound)?;

        if !policy.active {
            return Err(VaultError::AgentRevoked);
        }

        if amount > policy.max_per_call {
            return Err(VaultError::ExceedsPerCallCap);
        }

        let new_spent = policy.spent.checked_add(amount).ok_or(VaultError::ExceedsSessionBudget)?;
        if new_spent > policy.max_session_budget {
            return Err(VaultError::ExceedsSessionBudget);
        }

        // Execute SAC token transfer from owner's approved allowance or vault balance
        let token_client = token::Client::new(&env, &policy.token);
        token_client.transfer_from(
            &env.current_contract_address(),
            &policy.owner,
            &recipient,
            &amount,
        );

        policy.spent = new_spent;
        policy.nonce = policy.nonce.checked_add(1).ok_or(VaultError::NonceOverflow)?;

        env.storage().persistent().set(&policy_key, &policy);
        env.storage()
            .persistent()
            .extend_ttl(&policy_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        // Persistent (not temporary) so a settled challenge cannot be replayed after expiry.
        env.storage().persistent().set(&challenge_key, &true);
        env.storage()
            .persistent()
            .extend_ttl(&challenge_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        env.events().publish(
            (symbol_short!("mpp_pay"), agent, recipient),
            (amount, challenge_id),
        );

        Ok(policy)
    }

    /// Instant kill-switch: owner revokes an AI agent's spending authority.
    pub fn revoke_agent(env: Env, owner: Address, agent: Address) -> Result<AgentPolicy, VaultError> {
        owner.require_auth();

        let policy_key = DataKey::Policy(agent.clone());
        let mut policy: AgentPolicy = env
            .storage()
            .persistent()
            .get(&policy_key)
            .ok_or(VaultError::PolicyNotFound)?;

        if policy.owner != owner {
            return Err(VaultError::NotOwner);
        }

        policy.active = false;
        env.storage().persistent().set(&policy_key, &policy);
        env.storage()
            .persistent()
            .extend_ttl(&policy_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.events().publish((symbol_short!("revoke"), agent), true);

        Ok(policy)
    }

    /// Read-only view of an agent's current policy and remaining budget.
    pub fn get_policy(env: Env, agent: Address) -> Result<AgentPolicy, VaultError> {
        env.storage()
            .persistent()
            .get(&DataKey::Policy(agent))
            .ok_or(VaultError::PolicyNotFound)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger as _};

    #[test]
    fn test_policy_lifecycle_and_caps() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(AgentVaultContract, ());
        let client = AgentVaultContractClient::new(&env, &contract_id);

        let owner = Address::generate(&env);
        let agent = Address::generate(&env);
        let recipient = Address::generate(&env);
        let token_admin = Address::generate(&env);

        let sac = env.register_stellar_asset_contract_v2(token_admin.clone());
        let token_id = sac.address();
        let token_admin_client = token::StellarAssetClient::new(&env, &token_id);
        let token_client = token::Client::new(&env, &token_id);

        // Mint 100 units to owner and approve vault contract
        token_admin_client.mint(&owner, &100_0000000);
        token_client.approve(&owner, &contract_id, &50_0000000, &1000);

        // Set policy: max 5 per call, max 10 total session budget
        let policy = client.set_policy(&owner, &agent, &token_id, &5_0000000, &10_0000000);
        assert_eq!(policy.spent, 0);
        assert!(policy.active);

        // Valid MPP micropayment (4 units)
        let updated = client.pay_mpp(
            &agent,
            &recipient,
            &4_0000000,
            &String::from_str(&env, "mpp_ch_001"),
        );
        assert_eq!(updated.spent, 4_0000000);
        assert_eq!(token_client.balance(&recipient), 4_0000000);

        // Over per-call cap (6 > 5) must fail
        let over_cap = client.try_pay_mpp(
            &agent,
            &recipient,
            &6_0000000,
            &String::from_str(&env, "mpp_ch_002"),
        );
        assert!(over_cap.is_err());

        // Replay of same challenge_id must fail
        let replay = client.try_pay_mpp(
            &agent,
            &recipient,
            &1_0000000,
            &String::from_str(&env, "mpp_ch_001"),
        );
        assert!(replay.is_err());

        // Revoke agent kill-switch
        let revoked = client.revoke_agent(&owner, &agent);
        assert!(!revoked.active);

        let after_revoke = client.try_pay_mpp(
            &agent,
            &recipient,
            &1_0000000,
            &String::from_str(&env, "mpp_ch_003"),
        );
        assert!(after_revoke.is_err());
    }

    struct Fixture<'a> {
        env: Env,
        client: AgentVaultContractClient<'a>,
        owner: Address,
        agent: Address,
        recipient: Address,
    }

    /// Policy: 5 per call, 10 session budget; owner funded with 100 and approved 50.
    fn setup<'a>() -> Fixture<'a> {
        let env = Env::default();
        env.mock_all_auths();
        let contract_id = env.register(AgentVaultContract, ());
        let client = AgentVaultContractClient::new(&env, &contract_id);
        let owner = Address::generate(&env);
        let agent = Address::generate(&env);
        let recipient = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
        let token_id = sac.address();
        token::StellarAssetClient::new(&env, &token_id).mint(&owner, &100_0000000);
        token::Client::new(&env, &token_id).approve(&owner, &contract_id, &50_0000000, &1000);
        client.set_policy(&owner, &agent, &token_id, &5_0000000, &10_0000000);
        Fixture { env, client, owner, agent, recipient }
    }

    fn cid(env: &Env, s: &str) -> String {
        String::from_str(env, s)
    }

    #[test]
    fn test_exactly_at_per_call_cap_succeeds_and_cap_plus_one_fails() {
        let f = setup();
        let r = f.client.try_pay_mpp(&f.agent, &f.recipient, &5_0000001, &cid(&f.env, "c1"));
        assert_eq!(r.err(), Some(Ok(VaultError::ExceedsPerCallCap)));
        let ok = f.client.pay_mpp(&f.agent, &f.recipient, &5_0000000, &cid(&f.env, "c2"));
        assert_eq!(ok.spent, 5_0000000);
    }

    #[test]
    fn test_session_budget_at_cap_succeeds_and_cap_plus_one_fails() {
        let f = setup();
        f.client.pay_mpp(&f.agent, &f.recipient, &5_0000000, &cid(&f.env, "c1"));
        let at_cap = f.client.pay_mpp(&f.agent, &f.recipient, &5_0000000, &cid(&f.env, "c2"));
        assert_eq!(at_cap.spent, 10_0000000);
        let over = f.client.try_pay_mpp(&f.agent, &f.recipient, &1, &cid(&f.env, "c3"));
        assert_eq!(over.err(), Some(Ok(VaultError::ExceedsSessionBudget)));
        assert_eq!(f.client.get_policy(&f.agent).spent, 10_0000000);
    }

    #[test]
    fn test_invalid_amounts_rejected() {
        let f = setup();
        for amt in [0i128, -1] {
            let r = f.client.try_pay_mpp(&f.agent, &f.recipient, &amt, &cid(&f.env, "c1"));
            assert_eq!(r.err(), Some(Ok(VaultError::InvalidAmount)));
        }
    }

    #[test]
    fn test_challenge_replay_rejected_even_after_temporary_ttl_would_expire() {
        let f = setup();
        f.client.pay_mpp(&f.agent, &f.recipient, &1_0000000, &cid(&f.env, "c1"));
        let replay = f.client.try_pay_mpp(&f.agent, &f.recipient, &1_0000000, &cid(&f.env, "c1"));
        assert_eq!(replay.err(), Some(Ok(VaultError::ChallengeAlreadySettled)));
        assert_eq!(f.client.get_policy(&f.agent).spent, 1_0000000);

        // Advance well past any temporary-storage lifetime; persistent entry must survive.
        f.env.ledger().with_mut(|l| l.sequence_number += 100_000);
        let replay = f.client.try_pay_mpp(&f.agent, &f.recipient, &1_0000000, &cid(&f.env, "c1"));
        assert_eq!(replay.err(), Some(Ok(VaultError::ChallengeAlreadySettled)));
    }

    #[test]
    fn test_non_owner_cannot_set_policy_on_existing_agent() {
        let f = setup();
        f.client.pay_mpp(&f.agent, &f.recipient, &2_0000000, &cid(&f.env, "c1"));
        let attacker = Address::generate(&f.env);
        let token = f.client.get_policy(&f.agent).token;
        let r = f.client.try_set_policy(&attacker, &f.agent, &token, &100_0000000, &1000_0000000);
        assert_eq!(r.err(), Some(Ok(VaultError::NotOwner)));
        let p = f.client.get_policy(&f.agent);
        assert_eq!(p.owner, f.owner);
        assert_eq!(p.spent, 2_0000000);
        assert_eq!(p.max_per_call, 5_0000000);
    }

    #[test]
    fn test_owner_set_policy_update_preserves_spent_nonce_and_revocation() {
        let f = setup();
        f.client.pay_mpp(&f.agent, &f.recipient, &2_0000000, &cid(&f.env, "c1"));
        let token = f.client.get_policy(&f.agent).token;
        let u = f.client.set_policy(&f.owner, &f.agent, &token, &3_0000000, &20_0000000);
        assert_eq!(u.spent, 2_0000000);
        assert_eq!(u.nonce, 1);
        assert_eq!(u.max_per_call, 3_0000000);
        assert_eq!(u.max_session_budget, 20_0000000);
        assert!(u.active);

        f.client.revoke_agent(&f.owner, &f.agent);
        let again = f.client.set_policy(&f.owner, &f.agent, &token, &3_0000000, &20_0000000);
        assert!(!again.active, "cap update must not silently un-revoke");
    }

    #[test]
    fn test_set_policy_rejects_invalid_caps() {
        let f = setup();
        let token = f.client.get_policy(&f.agent).token;
        let r = f.client.try_set_policy(&f.owner, &f.agent, &token, &0, &10);
        assert_eq!(r.err(), Some(Ok(VaultError::InvalidAmount)));
        let r = f.client.try_set_policy(&f.owner, &f.agent, &token, &10, &5);
        assert_eq!(r.err(), Some(Ok(VaultError::InvalidAmount)));
    }

    #[test]
    fn test_non_owner_cannot_revoke_agent() {
        let f = setup();
        let attacker = Address::generate(&f.env);
        let r = f.client.try_revoke_agent(&attacker, &f.agent);
        assert_eq!(r.err(), Some(Ok(VaultError::NotOwner)));
        assert!(f.client.get_policy(&f.agent).active);
        // Unknown agent still reports PolicyNotFound.
        let unknown = Address::generate(&f.env);
        let r = f.client.try_revoke_agent(&f.owner, &unknown);
        assert_eq!(r.err(), Some(Ok(VaultError::PolicyNotFound)));
    }

    #[test]
    fn test_post_revoke_pay_fails_with_agent_revoked() {
        let f = setup();
        f.client.revoke_agent(&f.owner, &f.agent);
        let r = f.client.try_pay_mpp(&f.agent, &f.recipient, &1_0000000, &cid(&f.env, "c1"));
        assert_eq!(r.err(), Some(Ok(VaultError::AgentRevoked)));
    }
}
