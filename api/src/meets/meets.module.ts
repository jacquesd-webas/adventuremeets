import { Module } from "@nestjs/common";
import { MeetsService } from "./meets.service";
import { MeetsController } from "./meets.controller";
import { DatabaseModule } from "../database/database.module";
import { ObjectStorageService } from "../storage/object-storage.service";
import { IncomingMailController } from "./incoming-mail.controller";
import { EmailModule } from "../email/email.module";
import { AuthModule } from "../auth/auth.module";
import { MeetShareController } from "./meet-share.controller";
import { UsersModule } from "../users/users.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { AuditLogModule } from "../audit/audit-log.module";
import { AttendeeItemsStorageService } from "../storage/attendee-items-storage.service";
import { IndemnityTemplateController } from "./indemnity-template.controller";
import { IndemnityTemplateService } from "./indemnity-template.service";
import { MeetWhatsappController } from "./meet-whatsapp.controller";
import { MeetWhatsappService } from "./meet-whatsapp.service";
import { AttendeeTagsController } from "./attendee-tags.controller";
import { AttendeeTagsService } from "./attendee-tags.service";
import { PaymentsModule } from "../payments/payments.module";

@Module({
  imports: [
    DatabaseModule,
    EmailModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    AuditLogModule,
    PaymentsModule,
  ],
  controllers: [
    MeetsController,
    IncomingMailController,
    MeetShareController,
    IndemnityTemplateController,
    MeetWhatsappController,
    AttendeeTagsController,
  ],
  providers: [
    MeetsService,
    ObjectStorageService,
    AttendeeItemsStorageService,
    IndemnityTemplateService,
    MeetWhatsappService,
    AttendeeTagsService,
  ],
  exports: [MeetsService, IndemnityTemplateService],
})
export class MeetsModule {}
