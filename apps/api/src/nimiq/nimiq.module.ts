import { Module } from "@nestjs/common";
import { NimiqService } from "./nimiq.service";

@Module({
  providers: [NimiqService],
  exports: [NimiqService],
})
export class NimiqModule {}
