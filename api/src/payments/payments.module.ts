import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { PaymentsRepository } from "./payments.repository";
import { StitchClient } from "./stitch.client";
import { StitchPaymentsController } from "./stitch-payments.controller";
import { StitchPaymentsService } from "./stitch-payments.service";

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [StitchPaymentsController],
  providers: [PaymentsRepository, StitchClient, StitchPaymentsService],
  exports: [PaymentsRepository],
})
export class PaymentsModule {}
