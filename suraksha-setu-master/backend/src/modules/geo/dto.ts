import { IsISO8601, IsOptional, IsString, Matches } from 'class-validator';

export class HotspotsQueryDto {
  @IsOptional()
  @IsString()
  delta?: string;

  @IsOptional()
  @Matches(/^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/)
  bbox?: string;

  @IsOptional()
  @IsISO8601()
  since?: string;

  @IsOptional()
  @IsISO8601()
  until?: string;

  @IsOptional()
  @IsString()
  minCount?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

export class SafeSpotsQueryDto {
  @Matches(/^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/)
  bbox!: string;

  @IsOptional()
  @IsString()
  delta?: string;

  @IsOptional()
  @IsString()
  radius?: string;

  @IsOptional()
  @IsString()
  maxCount?: string;

  @IsOptional()
  @IsString()
  minDistance?: string;

  @IsOptional()
  @IsString()
  maxDistance?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsISO8601()
  since?: string;

  @IsOptional()
  @IsISO8601()
  until?: string;
}
