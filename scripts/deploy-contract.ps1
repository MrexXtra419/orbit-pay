# Deploy OrbitPay AgentVault Soroban contract to Stellar Testnet
# Prerequisites: rustup target add wasm32v1-none && cargo install --locked stellar-cli
# NOTE: deploys a NEW contract instance each run. Do not run without team sign-off.

$ErrorActionPreference = "Stop"

function Assert-LastExit([string]$step) {
  if ($LASTEXITCODE -ne 0) {
    throw "$step failed with exit code $LASTEXITCODE"
  }
}

if (-not (Get-Command stellar -ErrorAction SilentlyContinue)) {
  throw "stellar CLI not found on PATH. Install with: cargo install --locked stellar-cli"
}

Push-Location "$PSScriptRoot\..\contracts\agent-vault"
try {
  Write-Host "1. Building Soroban WASM..." -ForegroundColor Cyan
  stellar contract build
  Assert-LastExit "stellar contract build"

  Write-Host "2. Ensuring funded deployer identity on Testnet..." -ForegroundColor Cyan
  # Reuse an existing identity; only generate when absent. Errors are NOT swallowed.
  $existing = @(stellar keys ls)
  Assert-LastExit "stellar keys ls"
  if ($existing -notcontains "orbit-deployer") {
    stellar keys generate orbit-deployer --network testnet --fund
    Assert-LastExit "stellar keys generate"
  } else {
    Write-Host "   Using existing 'orbit-deployer' identity." -ForegroundColor DarkGray
  }

  Write-Host "3. Deploying AgentVault to Stellar Testnet..." -ForegroundColor Cyan
  $contractId = (stellar contract deploy `
    --wasm target/wasm32v1-none/release/orbit_agent_vault.wasm `
    --source orbit-deployer `
    --network testnet | Select-Object -Last 1)
  Assert-LastExit "stellar contract deploy"

  if ([string]::IsNullOrWhiteSpace($contractId) -or $contractId.Trim() -notmatch '^C[A-Z2-7]{55}$') {
    throw "Deploy produced no valid contract ID (got: '$contractId')"
  }
  $contractId = $contractId.Trim()
}
finally {
  Pop-Location
}

Write-Host "`nDeployed AgentVault Contract ID: $contractId" -ForegroundColor Green
Write-Host "Add this to your .env file:" -ForegroundColor Yellow
Write-Host "ORBIT_VAULT_CONTRACT_ID=$contractId"
