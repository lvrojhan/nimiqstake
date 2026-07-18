import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { JwtService } from "@nestjs/jwt";
import { randomBytes } from "crypto";

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  private nonces = new Set<string>();

  generateNonce() {
    const nonce = randomBytes(16).toString("hex");
    this.nonces.add(nonce);
    return nonce;
  }

  async login(wallet: string, message?: string, signature?: string) {
    if (!message || !signature) {
      throw new UnauthorizedException("Message and signature are required");
    }

    let matchedNonce: string | null = null;
    for (const nonce of this.nonces) {
      if (message.includes(nonce)) {
        matchedNonce = nonce;
        break;
      }
    }

    if (!matchedNonce) {
      throw new UnauthorizedException("Invalid or expired nonce");
    }

    this.nonces.delete(matchedNonce);

    let user = await this.prisma.user.findUnique({
      where: { wallet },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          wallet,
          points: 0,
          totalStaked: 0,
          referralCode: wallet.replace(/\s/g, "").slice(0, 4) + Math.random().toString(36).substring(2, 6).toUpperCase(),
          totalReferrals: 0,
          referralPoints: 0,
        },
      });
    }

    return {
      user,
      token: this.jwtService.sign({ wallet }),
    };
  }
}
