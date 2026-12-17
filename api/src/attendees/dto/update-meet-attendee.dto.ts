import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  Max,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import {
  GuestInputDto,
  MeetMetaValueInputDto,
} from "./create-meet-attendee.dto";

export class UpdateMeetAttendeeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  org1Value?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  org2Value?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  guests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMinor?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  GuardianName?: string;

  @ApiPropertyOptional({ type: [GuestInputDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => GuestInputDto)
  guestsList?: GuestInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  indemnityAccepted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  indemnityMinors?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: "Amount due in cents" })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  amountDueCents?: number;

  @ApiPropertyOptional({ description: "Amount paid in cents" })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  amountPaidCents?: number;

  @ApiPropertyOptional({ description: "User id (UUID)" })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  paidFullAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  paidDepositAt?: string;

  @ApiPropertyOptional({ type: [MeetMetaValueInputDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => MeetMetaValueInputDto)
  metaValues?: MeetMetaValueInputDto[];
}
