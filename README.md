# NimiqStake

A staking platform for the Nimiq blockchain. Stake NIM, earn 2.5% APY, and compete on the leaderboard.

## Features

- **Wallet Connect** — Connect via Nimiq Hub with signature-based authentication
- **On-Chain Staking** — Real transactions with full proof validation
- **2.5% APY** — Daily compounding rewards on staked NIM
- **14-Day Lock** — Secure lock period with countdown timer
- **Leaderboard** — Ranked by points with 4 tiers: Bronze, Silver, Gold, Diamond
- **Referral System** — Share your link, earn referral points
- **Daily Points** — 1 point per 100 NIM staked, awarded at midnight
- **Auto-Unstake** — NIM sent back to your wallet on unstake

## Tech Stack

- **Frontend** — Next.js, TypeScript, Tailwind CSS
- **Backend** — NestJS, Prisma, SQLite
- **Blockchain** — Nimiq Hub API, tweetnacl, bip39

## Getting Started

### Prerequisites

- Node.js 22+
- Nimiq Hub wallet

### Setup

```bash
# Install dependencies
npm install
cd apps/api && npm install && cd ../..
cd apps/web && npm install && cd ../..

# Setup database
cd apps/api
cp .env.example .env  # edit with your values
npx prisma db push
npx nest build

# Start API
node dist/src/main.js

# In another terminal, start frontend
cd apps/web
cp .env.example .env  # edit API URL
npx next dev --webpack
```

### Environment Variables

**apps/api/.env**

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | SQLite path (`file:./dev.db`) |
| `JWT_SECRET` | Random secret for auth tokens |
| `PORT` | API port (default: 4000) |
| `PLATFORM_WALLET` | Staking wallet address |
| `PLATFORM_WALLET_MNEMONIC` | 24-word mnemonic for auto-unstake |
| `NIMIQ_RPC_URL` | Nimiq RPC endpoint |

**apps/web/.env**

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | Backend API URL |

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/nonce` | No | Get signing nonce |
| POST | `/auth/login` | No | Login with signature |
| GET | `/user/me` | Yes | Get current user |
| GET | `/user/leaderboard` | No | Get ranked users |
| POST | `/stake/stake` | Yes | Create stake |
| GET | `/stake/stakes` | Yes | Get user stakes |
| POST | `/stake/unstake` | Yes | Unstake and receive NIM |

## License

MIT
