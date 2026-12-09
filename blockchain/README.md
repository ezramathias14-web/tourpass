# TourPass Polygon Amoy Integration (isolated workspace)

This folder is an additive blockchain workspace for the existing TourPass prototype.
It does not replace the existing React/Express/SQLite demo.

## Configuration selected

- Network: Polygon Amoy testnet, chain ID `80002`
- Payment: locally deployed MockUSDC ERC-20 (6 decimals; test token only)
- Wallet: MetaMask
- NFT: ERC-721
- Solidity: `0.8.24`
- OpenZeppelin Contracts: 5.2.0 (dikunci; versi 5.4+ butuh EVM Cancun)

## Why this is isolated

The current repository README says the default app remains a SQLite simulation.
This integration is introduced separately so the original prototype keeps running.
Do not switch the app to on-chain mode until the contracts are deployed, tested,
and the contract addresses are configured.

## Install and test

```bash
cd blockchain
npm install
cp .env.example .env
npm test
npm run compile
```

Use Node.js 20 or newer. Do not put a real wallet's seed phrase or private key in
the repository. Use a dedicated testnet deployer wallet with test POL only.

## Deploy to Amoy

1. Put a dedicated testnet private key in `blockchain/.env` as `DEPLOYER_PRIVATE_KEY`.
2. Set `TREASURY_ADDRESS` to a wallet you control for the prototype.
3. Ensure the deployer has test POL for gas.
4. Run:

```bash
npm run deploy:amoy
```

The script deploys `MockUSDC`, then `TourPassNFTV2`, and allowlists the mock token.
It prints both addresses. Save them locally.

## Open visit slots and fund testers

```bash
npm run slots:amoy                              # reads slots.json (root: npm run onchain:slots)
FAUCET_TO=0xTester FAUCET_AMOUNT=100 npm run faucet:amoy
```

Both scripts read `TOURPASS_CONTRACT_ADDRESS` and `MOCK_USDC_ADDRESS` from `blockchain/.env`.
`slots:amoy` skips slots that already match, so it is safe to re-run. For a local chain use
`npm run node`, then `deploy:local`, `slots:local`, `faucet:local`.

## Configure the frontend

The helper now lives in the app as `src/utils/tourPassOnchain.ts` and is wired to Checkout.
Add these variables to the root `.env`:

```env
VITE_TOURPASS_MODE=onchain
VITE_TOURPASS_CONTRACT_ADDRESS=0x...
VITE_TOURPASS_MOCK_USDC_ADDRESS=0x...
```

Keep `VITE_TOURPASS_MODE` unset (or set it to `demo`) to retain the existing SQLite
simulation. In on-chain mode, Checkout with MetaMask approves mUSDC, calls `mintPasses`,
and the server verifies the receipt (sender, contract, `PassMinted` count) before
recording the order. Gatekeeper redeem, name transfer and resale are still simulated.

## Contract flow

1. Owner configures a visit slot with token, price, and capacity.
2. Owner enables the MockUSDC address (deployment script does this).
3. Owner authorizes gatekeepers per visit slot.
4. Buyer obtains mock tokens from the owner-controlled faucet, then approves
   the TourPass contract for the exact payment amount.
5. Buyer calls `mintPasses` with 1–4 recipients, identity commitments, and metadata URIs.
6. Gatekeeper calls `redeemTicket` with token ID and the matching slot key.
7. Ticket owner can use `transferName` once; standard ERC-721 transfers are blocked.

## Identity privacy

Do not put NIK or other personal data on-chain. This prototype contract stores only
a bytes32 identity commitment. A real integration must have the backend verify the
person and issue commitments with strong random salts; the client must not be trusted
to self-assert a verified identity.

## Important prototype limitations

- `MockUSDC` is not real USDC and has no monetary value.
- The sample contract is for testnet demonstration and has not received an
  independent security audit.
- Only checkout/mint is on-chain; the gatekeeper, name-transfer and resale UIs still use
  the SQLite simulation.
- Identity commitments are `sha256(NIK_SALT:onchain-v2:NIK)` issued by the server; set a
  strong secret `NIK_SALT` in production.
- Resale requires the buyer to approve MockUSDC before `buyResale`.
- EIP-2981 royalty metadata is advisory; the contract's own resale function pays
  the 5% conservation share.
- A production system needs backend-issued identity attestations, reorg-aware event
  indexing, rate limits, access control, and operational key management.
