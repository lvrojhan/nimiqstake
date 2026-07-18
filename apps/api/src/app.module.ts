import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";

import { AuthModule } from "./auth/auth.module";
import { StakeModule } from "./stake/stake.module";
import { UserModule } from "./user/user.module";
import { CronModule } from "./cron/cron.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AppController } from "./app.controller";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    StakeModule,
    UserModule,
    CronModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
