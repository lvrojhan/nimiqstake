import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  UseGuards,
  Request,
  ForbiddenException,
} from "@nestjs/common";
import { StakeService } from "./stake.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";

@Controller("stake")
export class StakeController {
  constructor(private stakeService: StakeService) {}

  @UseGuards(JwtAuthGuard)
  @Post("stake")
  async stake(
    @Request() req: any,
    @Body() body: {
      wallet: string;
      amount: number;
      txHash: string;
      sender?: string;
      recipient?: string;
      txValue?: number;
    }
  ) {
    const jwtWallet = req.user.wallet;

    if (jwtWallet !== body.wallet) {
      throw new ForbiddenException("Cannot stake for another wallet");
    }

    return this.stakeService.stake(
      body.wallet,
      body.amount,
      body.txHash,
      body.sender,
      body.recipient,
      body.txValue
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get("stakes")
  getStakes(@Request() req: any, @Query("wallet") wallet: string) {
    const jwtWallet = req.user.wallet;

    if (jwtWallet !== wallet) {
      throw new ForbiddenException("Cannot view stakes for another wallet");
    }

    return this.stakeService.getStakes(wallet);
  }

  @UseGuards(JwtAuthGuard)
  @Post("unstake")
  unstake(
    @Request() req: any,
    @Body() body: { wallet: string; stakeId: string }
  ) {
    const jwtWallet = req.user.wallet;

    if (jwtWallet !== body.wallet) {
      throw new ForbiddenException("Cannot unstake for another wallet");
    }

    return this.stakeService.unstake(body.wallet, body.stakeId);
  }

  @UseGuards(JwtAuthGuard)
  @Post("claim")
  claim(@Request() req: any, @Body() body: { wallet: string }) {
    const jwtWallet = req.user.wallet;

    if (jwtWallet !== body.wallet) {
      throw new ForbiddenException("Cannot claim for another wallet");
    }

    return this.stakeService.claim(body.wallet);
  }
}
