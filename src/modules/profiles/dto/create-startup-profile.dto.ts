import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator'
import {
  ORG_DESCRIPTION_MAX_LENGTH,
  ORG_NAME_MAX_LENGTH,
  startupProfilesStage,
} from '../profiles.type'

export class CreateStartupProfileDto {
  @IsString()
  @MinLength(2)
  @MaxLength(ORG_NAME_MAX_LENGTH)
  companyName!: string

  @IsOptional()
  @IsString()
  @MaxLength(ORG_DESCRIPTION_MAX_LENGTH)
  description?: string

  @IsEnum(startupProfilesStage)
  stage!: (typeof startupProfilesStage)[number]

  @IsString()
  @MinLength(2)
  industry!: string

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  websiteUrl?: string

  @IsEmail()
  contactEmail!: string

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  avatarUrl?: string

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  logoUrl?: string

  @IsDateString()
  foundedAt!: string
}

export class UpdateStartupProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(ORG_NAME_MAX_LENGTH)
  companyName?: string

  @IsOptional()
  @IsString()
  @MaxLength(ORG_DESCRIPTION_MAX_LENGTH)
  description?: string

  @IsOptional()
  @IsEnum(startupProfilesStage)
  stage?: (typeof startupProfilesStage)[number]

  @IsOptional()
  @IsString()
  @MinLength(2)
  industry?: string

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  websiteUrl?: string | null

  @IsOptional()
  @IsEmail()
  contactEmail?: string

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  avatarUrl?: string | null

  @IsOptional()
  @ValidateIf((_, value) => value !== '' && value != null)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  logoUrl?: string | null

  @IsOptional()
  @IsDateString()
  foundedAt?: string
}
