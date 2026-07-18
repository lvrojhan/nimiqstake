import { Module } from "@nestjs/common";
import { PointsCronService } from "./points-cron.service";
import { PrismaModule } from "../../prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  providers: [PointsCronService],
})
export class CronModule {}
