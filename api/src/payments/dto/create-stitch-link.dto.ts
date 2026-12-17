import { IsUUID } from "class-validator";

export class CreateStitchLinkDto {
  @IsUUID()
  meetId!: string;

  @IsUUID()
  attendeeId!: string;
}
