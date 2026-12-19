import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

import { ContentType } from '../../generated/prisma/client';

export class ArticleDetailsDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contentGoal?: string;

  @IsOptional()
  @IsString()
  targetAudience?: string;

  @IsOptional()
  @IsString()
  keyTakeaway?: string;
}

export class NewsDetailsDto {
  @IsOptional()
  @IsString()
  eventDate?: string;

  @IsOptional()
  @IsString()
  sourceSummary?: string;

  @IsOptional()
  @IsString()
  practicalImpact?: string;
}

export class CreateContentDto {
  @IsEnum(ContentType)
  type!: ContentType;

  @IsString()
  @MaxLength(500)
  title!: string;

  @IsString()
  @MaxLength(255)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsOptional()
  @IsString()
  excerpt?: string;

  @IsObject()
  body!: Record<string, unknown>;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  coverImageId?: string;

  @IsOptional()
  @IsUUID()
  ogImageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  seoTitle?: string;

  @IsOptional()
  @IsString()
  seoDescription?: string;

  @IsOptional()
  @IsString()
  canonicalUrl?: string;

  @IsOptional()
  @IsString()
  ogTitle?: string;

  @IsOptional()
  @IsString()
  ogDescription?: string;

  @IsOptional()
  robotsIndex?: boolean;

  @IsOptional()
  robotsFollow?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  readingTime?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => ArticleDetailsDto)
  articleDetails?: ArticleDetailsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => NewsDetailsDto)
  newsDetails?: NewsDetailsDto;
}
