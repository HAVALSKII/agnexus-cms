import { Allow, IsBoolean, IsOptional } from 'class-validator';

export class UpdateSettingDto {
  @IsOptional()
  @Allow()
  value?: unknown;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}
