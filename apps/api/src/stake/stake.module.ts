import { Module } from "@nestjs/common";
import { StakeController } from "./stake.controller";
import { StakeService } from "./stake.service";
import { PrismaModule } from "../../prisma/prisma.module";
import { NimiqModule } from "../nimiq/nimiq.module";

@Module({
  imports: [PrismaModule, NimiqModule],
  controllers: [StakeController],
  providers: [StakeService],
})
export class StakeModule {}