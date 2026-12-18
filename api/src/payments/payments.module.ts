import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { PaymentsRepository } from "./payments.repository";
import { StitchClient } from "./stitch.client";
import { StitchPaymentsController } from "./stitch-payments.controller";
import { StitchPaymentsService } from "./stitch-payments.service";
import { PayfastPaymentsController } from "./payfast-payments.controller";
import { PayfastPaymentsService } from "./payfast-payments.service";

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [StitchPaymentsController, PayfastPaymentsController],
  providers: [
    PaymentsRepository,
    StitchClient,
    StitchPaymentsService,
    PayfastPaymentsService,
  ],
  exports: [PaymentsRepository],
})
export class PaymentsModule {}
