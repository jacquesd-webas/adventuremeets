import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
  IsBoolean,
  IsIn,
} from "class-validator";

export class TemplateMetaDefinitionInputDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty()
  @IsString()
  fieldKey!: string;

  @ApiProperty()
  @IsString()
  label!: string;

  @ApiProperty()
  @IsString()
  fieldType!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  position?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  config?: Record<string, any>;
}

export class CreateTemplateDto {
  @ApiPropertyOptional({ enum: ["organization", "personal"] })
  @IsOptional()
  @IsIn(["organization", "personal"])
  ownerScope?: "organization" | "personal";

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  indemnity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  approvedResponse?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  rejectResponse?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  waitlistResponse?: string;

  @ApiPropertyOptional({ type: [TemplateMetaDefinitionInputDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => TemplateMetaDefinitionInputDto)
  metaDefinitions?: TemplateMetaDefinitionInputDto[];
}
