# Deploy OrbitPay AgentVault Soroban contract to Stellar Testnet
# Prerequisites: rustup target add wasm32v1-none && cargo install --locked stellar-cli

$ErrorActionPreference = "Stop"

Write-Host "1. Building Soroban WASM..." -ForegroundColor Cyan
Push-Location "$PSScriptRoot\..\contracts\agent-vault"
stellar contract build

Write-Host "2. Generating/funding deployer identity on Testnet..." -ForegroundColor Cyan
stellar keys generate --global orbit-deployer --network testnet --fund 2>$null

Write-Host "3. Deploying AgentVault to Stellar Testnet..." -ForegroundColor Cyan
$contractId = stellar contract deploy `
  --wasm target/wasm32v1-none/release/orbit_agent_vault.wasm `
  --source orbit-deployer `
  --network testnet

Pop-Location

Write-Host "`nDeployed AgentVault Contract ID: $contractId" -ForegroundColor Green
Write-Host "Add this to your .env file:" -ForegroundColor Yellow
Write-Host "ORBIT_VAULT_CONTRACT_ID=$contractId"
