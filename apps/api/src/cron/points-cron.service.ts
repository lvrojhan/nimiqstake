import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class PointsCronService {
  private readonly logger = new Logger(PointsCronService.name);

  constructor(private prisma: PrismaService) {}

  @Cron("0 0 * * *")
  async awardDailyPoints() {
    this.logger.log("Running daily points award...");

    const users = await this.prisma.user.findMany();

    let totalAwarded = 0;

    for (const user of users) {
      const points = Math.floor(user.totalStaked / 100);

      if (points <= 0) continue;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          points: { increment: points },
        },
      });

      totalAwarded += points;
    }

    this.logger.log(
      `Daily points awarded: ${totalAwarded} points to ${users.length} users`
    );
  }
}
