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
}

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

        let policy = AgentPolicy {
            owner: owner.clone(),
            agent: agent.clone(),
            token,
            max_per_call,
            max_session_budget,
            spent: 0,
            active: true,
            nonce: 0,
        };

        env.storage().persistent().set(&DataKey::Policy(agent.clone()), &policy);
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
        if env.storage().temporary().has(&challenge_key) {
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
        policy.nonce += 1;

        env.storage().persistent().set(&policy_key, &policy);
        env.storage().temporary().set(&challenge_key, &true);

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
            return Err(VaultError::PolicyNotFound);
        }

        policy.active = false;
        env.storage().persistent().set(&policy_key, &policy);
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
    use soroban_sdk::testutils::Address as _;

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
}
