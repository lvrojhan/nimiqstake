import { Controller, Get, Query, UseGuards, Request, ForbiddenException } from "@nestjs/common";
import { UserService } from "./user.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";

@Controller("user")
export class UserController {
  constructor(private userService: UserService) {}

  @UseGuards(JwtAuthGuard)
  @Get("me")
  async getMe(@Request() req: any, @Query("wallet") wallet: string) {
    const jwtWallet = req.user.wallet;

    if (jwtWallet !== wallet) {
      throw new ForbiddenException("Cannot view another wallet's profile");
    }

    return this.userService.getMe(wallet);
  }

  @Get("leaderboard")
  async leaderboard() {
    return this.userService.getLeaderboard();
  }
}
