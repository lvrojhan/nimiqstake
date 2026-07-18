import { Injectable, BadRequestException, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { NimiqService } from "../nimiq/nimiq.service";

const APY_RATE = 0.025;
const UNSTAKE_LOCK_DAYS = 14;
const PLATFORM_WALLET = "NQ27 9CG2 XP33 N5NH 29EP 2YUS LMKV 3EM0 R4DJ";

function isValidNimiqWallet(address: string): boolean {
  return /^NQ\d{2}\s[A-Z0-9]{4}\s[A-Z0-9]{4}\s[A-Z0-9]{4}\s[A-Z0-9]{4}\s[A-Z0-9]{4}\s[A-Z0-9]{4}\s[A-Z0-9]{4}\s[A-Z0-9]{4}$/.test(address);
}

function isValidTxHash(hash: string): boolean {
  if (!hash || hash === "null" || hash === "undefined" || hash.trim() === "") return false;
  return /^[a-fA-F0-9]{64}$/.test(hash);
}

@Injectable()
export class StakeService {
  private readonly logger = new Logger(StakeService.name);

  constructor(
    private prisma: PrismaService,
    private nimiq: NimiqService,
  ) {}

  async stake(
    wallet: string,
    amount: number,
    txHash: string,
    sender?: string,
    recipient?: string,
    txValue?: number
  ) {
    if (!isValidNimiqWallet(wallet)) {
      throw new BadRequestException("Invalid wallet address format");
    }

    if (!amount || amount <= 0) {
      throw new BadRequestException("Amount must be greater than 0");
    }

    if (!Number.isInteger(amount)) {
      throw new BadRequestException("Amount must be a whole number");
    }

    if (!isValidTxHash(txHash)) {
      throw new BadRequestException(
        "Invalid transaction hash. You must complete the payment first."
      );
    }

    const existingStake = await this.prisma.stake.findFirst({
      where: { txHash },
    });

    if (existingStake) {
      throw new BadRequestException("This transaction has already been used");
    }

    if (sender && sender !== wallet) {
      throw new BadRequestException(
        "Transaction sender does not match your wallet"
      );
    }

    if (recipient && recipient !== PLATFORM_WALLET) {
      throw new BadRequestException(
        "Transaction recipient does not match platform wallet"
      );
    }

    if (txValue !== undefined && txValue !== amount * 100000) {
      throw new BadRequestException(
        `Transaction value (${txValue}) does not match amount (${amount * 100000})`
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { wallet },
    });

    if (!user) throw new BadRequestException("User not found");

    const stake = await this.prisma.stake.create({
      data: {
        amount,
        txHash,
        active: true,
        userId: user.id,
      },
    });

    await this.prisma.user.update({
      where: { wallet },
      data: {
        totalStaked: { increment: amount },
      },
    });

    return stake;
  }

  async getStakes(wallet: string) {
    if (!isValidNimiqWallet(wallet)) {
      throw new BadRequestException("Invalid wallet address format");
    }

    const user = await this.prisma.user.findUnique({
      where: { wallet },
      include: {
        stakes: {
          where: { active: true },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!user) throw new BadRequestException("User not found");

    const stakesWithRewards = user.stakes.map((s) => {
      const createdAt = new Date(s.createdAt).getTime();
      const now = Date.now();
      const secondsElapsed = (now - createdAt) / 1000;
      const yearsElapsed = secondsElapsed / (365.25 * 24 * 60 * 60);
      const earned = s.amount * APY_RATE * yearsElapsed;

      const lockExpires = createdAt + UNSTAKE_LOCK_DAYS * 24 * 60 * 60 * 1000;
      const unlocked = now >= lockExpires;
      const unlockDate = new Date(lockExpires).toISOString();

      return {
        id: s.id,
        amount: s.amount,
        txHash: s.txHash,
        createdAt: s.createdAt,
        earned: Math.floor(earned * 10000) / 10000,
        unlocked,
        unlockDate,
      };
    });

    return {
      wallet,
      totalStaked: user.totalStaked,
      points: user.points,
      stakes: stakesWithRewards,
    };
  }

  async unstake(wallet: string, stakeId: string) {
    if (!isValidNimiqWallet(wallet)) {
      throw new BadRequestException("Invalid wallet address format");
    }

    if (!stakeId || stakeId.trim() === "") {
      throw new BadRequestException("Stake ID is required");
    }

    const user = await this.prisma.user.findUnique({
      where: { wallet },
    });

    if (!user) throw new BadRequestException("User not found");

    const stake = await this.prisma.stake.findFirst({
      where: { id: stakeId, userId: user.id, active: true },
    });

    if (!stake) throw new BadRequestException("Active stake not found for this wallet");

    const createdAt = new Date(stake.createdAt).getTime();
    const lockExpires = createdAt + UNSTAKE_LOCK_DAYS * 24 * 60 * 60 * 1000;
    const now = Date.now();

    if (now < lockExpires) {
      const msLeft = lockExpires - now;
      const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
      const hoursLeft = Math.ceil((msLeft % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
      throw new BadRequestException(
        `Stake is locked. Unstake available in ${daysLeft} day(s) and ${hoursLeft} hour(s)`
      );
    }

    // Mark stake as inactive
    await this.prisma.stake.update({
      where: { id: stakeId },
      data: { active: false },
    });

    await this.prisma.user.update({
      where: { wallet },
      data: {
        totalStaked: { decrement: stake.amount },
      },
    });

    // Auto-send NIM back to user's wallet
    let sendTxHash: string | null = null;
    let sendError: string | null = null;

    if (this.nimiq.isReady) {
      try {
        this.logger.log(`Auto-sending ${stake.amount} NIM to ${wallet}`);
        sendTxHash = await this.nimiq.sendNim(wallet, stake.amount);
        this.logger.log(`Sent ${stake.amount} NIM to ${wallet}, tx: ${sendTxHash}`);
      } catch (err: any) {
        sendError = err.message || "Failed to send NIM";
        this.logger.error(`Auto-send failed for ${wallet}: ${sendError}`);
      }
    } else {
      this.logger.warn("Nimiq service not configured - skipping auto-send");
    }

    return {
      success: true,
      amount: stake.amount,
      sendTxHash,
      sendError,
      autoSendEnabled: this.nimiq.isReady,
    };
  }

  async claim(wallet: string) {
    if (!isValidNimiqWallet(wallet)) {
      throw new BadRequestException("Invalid wallet address format");
    }

    return this.prisma.user.update({
      where: { wallet },
      data: {
        points: { increment: 5 },
      },
    });
  }
}
