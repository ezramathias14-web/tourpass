# Integration notes for the existing TourPass repository

## Existing code findings

- `src/utils/web3.ts` already detects MetaMask and switches to Polygon Amoy.
- The current `authorizeCheckoutWithWallet()` path is not an NFT mint call:
  when a contract address is configured, it sends UTF-8 text as transaction data.
  This must not be used as the contract integration.
- `contracts/TourPassNFT.sol` accepts the ticket price from the caller and does not
  enforce the max-four batch rule in its mint function. The new V2 contract instead
  reads price/capacity from an owner-configured visit slot.
- README describes the current SQLite path as the demo mode (`isOnChain: false`).

## Safe migration plan

1. Keep the current `src/utils/web3.ts` demo path intact until V2 deployment.
2. Deploy and test V2 in the isolated `blockchain/` workspace.
3. Copy `frontend/src/utils/tourPassOnchain.ts` into `src/utils/`.
4. Add a feature flag: `VITE_TOURPASS_MODE=demo|onchain`.
5. Wire checkout to:
   - backend identity/anti-bot verification;
   - calculate slot key;
   - approve exact MockUSDC total;
   - call `mintPasses`;
   - wait for successful receipt;
   - parse `PassMinted` events for token IDs;
   - persist transaction hash and token IDs as an indexed cache in SQLite.
6. Update "My Tickets" to read `ownerOf`/`getPass` for on-chain tickets.
7. Update gatekeeper flow to verify QR + identity off-chain, then call
   `redeemTicket` from an authorized gatekeeper wallet.
8. Update the ledger UI to distinguish `DEMO`, `PENDING`, `CONFIRMED`,
   `REVERTED`, and `RPC_ERROR`.

## Critical implementation rules

- Never treat `personal_sign` as a payment or NFT mint.
- Never trust a frontend-supplied NIK hash as proof of identity.
- Never put raw NIK, private keys, or seed phrases on-chain or in Git.
- Do not mark a ticket paid/minted before the transaction receipt succeeds.
- Do not link a transaction to PolygonScan unless it is a real 32-byte tx hash
  and the Amoy RPC confirms its receipt.
