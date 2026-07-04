# Lockstep

ERC-20 freelance escrow targeting Base Sepolia, built with Solidity, Hardhat, Next.js, and Wagmi/Viem.

A client deposits test USDC (`mUSDC`) into a single-token escrow contract naming a freelancer and an arbiter. Funds move through `Funded` -> `InProgress` -> `Submitted` -> `Completed` or `Refunded` with on-chain deadlines at each step.

![Client dashboard](docs/screenshots/01-dashboard.png)

## Contract rules

`LockstepEscrow.sol` sets one immutable `paymentToken` in its constructor and enforces these rules on-chain:

- Single-token vault: `createEscrow` only transfers `paymentToken` (set at deploy time), so nobody can create spoofed escrows using worthless tokens. It also records `balanceAfter - balanceBefore` around `safeTransferFrom` to keep accounting safe if ever deployed with a fee-on-transfer token.
- Arbiter opt-in: the arbiter must call `acceptArbiter` while an escrow is `Funded`. `acceptJob` reverts with `ArbiterNotAccepted` until the arbiter confirms, so a client cannot assign an inactive address to force a 50/50 fallback split later. Until the freelancer accepts, the client can cancel for a full refund.
- Cancel lock: once the freelancer calls `acceptJob`, `cancelEscrow` reverts until `block.timestamp > deliveryDeadline`.
- Auto-release and dispute cutoff: calling `submitWork` with a deliverable URL starts `reviewPeriod`. Once `submittedAt + reviewPeriod` passes, `raiseDispute` reverts and the freelancer can call `claimAutoRelease` for the full amount.
- Dispute resolution and fallback: the arbiter calls `resolveDispute(id, freelancerBps)` in basis points (`0` to `10000`), and the client receives `amount - freelancerPayout` so no wei is stranded by rounding. If an accepted arbiter fails to rule before `disputedAt + disputeTimeout`, either party can call `claimDisputeTimeout` for a 50/50 split.

## Frontend safeguards

- Escrows are filtered by `e.token.toLowerCase() === MOCK_USDC_ADDRESS.toLowerCase()` before rendering totals and cards, with an explicit toggle to inspect any mismatched token contract.
- Funding reads on-chain `allowance(client, escrow)` instead of local boolean state. Rejecting an approval prompt or increasing the deposit amount keeps `2. Fund Escrow` disabled until sufficient allowance confirms on-chain.
- Write and receipt errors render inline in the drawer or top alert banner, and the creation drawer only closes after the funding transaction confirms.
- Transaction hashes link to BaseScan only on Base Sepolia (`84532`). On Hardhat (`31337`), they render as copyable local hashes tagged with `data-tx-hash`.

## Screenshots

New escrow drawer with on-chain allowance check:

![New escrow drawer](docs/screenshots/02-new-escrow.png)

Arbiter queue with the basis-point split slider:

![Arbiter queue](docs/screenshots/03-arbiter.png)

## Running locally

Requires Node 20+ and MetaMask.

```bash
npm install
npm --prefix frontend install
```

Start a local Hardhat node in one terminal:

```bash
npm run node
```

In a second terminal, deploy `MockUSDC` and `LockstepEscrow` (writes local contract addresses to `frontend/.env.local`):

```bash
npm run deploy:local
```

Start the frontend:

```bash
npm --prefix frontend run dev
```

Open `http://localhost:3000`. Connect MetaMask to `http://127.0.0.1:8545` (chain ID `31337`), import three Hardhat test accounts for client, freelancer, and arbiter, and click `Get 1,000 mUSDC` in the header to mint test tokens.

## Tests

Contract unit tests (Hardhat + Chai, 8 tests covering single-token deployment, arbiter opt-in, cancel locks, auto-release, rounding, timeouts, and fee-on-transfer accounting):

```bash
npm test
```

End-to-end UI tests (Playwright). Keep `npm run node` running with deployed contracts, then run:

```bash
cd frontend
npx playwright install chromium
npx playwright test
```

The E2E suite injects a mock EIP-1193/EIP-6963 provider pointed at `127.0.0.1:8545`, detects transactions via `data-tx-hash`, and advances chain and browser clocks together with `evm_increaseTime` and Playwright `page.clock`.

## Deploying to Base Sepolia

1. Copy `.env.example` to `.env` and set `PRIVATE_KEY` (testnet wallet with Base Sepolia ETH) and `BASESCAN_API_KEY`.
2. Deploy:

```bash
npm run deploy:base-sepolia
```

3. On Vercel, set the root directory to `frontend` and configure:

```env
NEXT_PUBLIC_MOCK_USDC_ADDRESS=0x...
NEXT_PUBLIC_ESCROW_ADDRESS=0x...
```
