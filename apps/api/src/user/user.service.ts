import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  // =========================
  // GET USER DASHBOARD DATA
  // =========================
  async getMe(wallet: string) {
    const user = await this.prisma.user.findUnique({
      where: { wallet },
      include: {
        stakes: true,
        referrals: true,
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    return user;
  }

  // =========================
  // LEADERBOARD
  // =========================
  async getLeaderboard() {
    return this.prisma.user.findMany({
      orderBy: {
        points: "desc",
      },
      take: 10,
      select: {
        wallet: true,
        points: true,
        totalStaked: true,
        totalReferrals: true,
      },
    });
  }
}