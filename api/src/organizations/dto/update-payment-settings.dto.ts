import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, IsUrl } from "class-validator";

export class UpdatePaymentSettingsDto {
  @ApiPropertyOptional({ enum: ["stitch", "payfast", null] })
  @IsOptional()
  @IsIn(["stitch", "payfast", null])
  paymentProvider?: "stitch" | "payfast" | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paymentClientId?: string;

  @ApiPropertyOptional({
    description: "Leave empty to retain the existing secret",
  })
  @IsOptional()
  @IsString()
  paymentClientSecret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: true, require_protocol: true })
  paymentBaseUrl?: string;

  @ApiPropertyOptional({
    description: "Leave empty to retain the existing secret",
  })
  @IsOptional()
  @IsString()
  paymentWebhookSecret?: string;
}
