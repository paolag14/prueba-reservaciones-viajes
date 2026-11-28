import {
  IsString,
  IsNotEmpty,
  IsDateString,
  IsNumber,
  Min,
  IsInt,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class CreatePaqueteDto {
  @ApiProperty({ example: 'Cancún Todo Incluido' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  destino: string;

  @ApiProperty({ example: '4 días y 3 noches con vuelos y hotel frente al mar.' })
  @IsString()
  @IsNotEmpty()
  descripcion: string;

  @ApiProperty({ example: '2026-12-15' })
  @IsDateString()
  fechaInicio: string;

  @ApiProperty({ example: '2026-12-18' })
  @IsDateString()
  fechaFin: string;

  @ApiProperty({ example: 12500 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  precio: number;

  @ApiProperty({ example: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cupoTotal: number;
}

export class UpdatePaqueteDto extends PartialType(CreatePaqueteDto) {}

export class FilterPaquetesDto {
  @ApiPropertyOptional({ example: 'Cancún' })
  @IsOptional()
  @IsString()
  destino?: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @IsDateString()
  fechaDesde?: string;

  @ApiPropertyOptional({ example: '2027-03-01' })
  @IsOptional()
  @IsDateString()
  fechaHasta?: string;

  @ApiPropertyOptional({ example: 15000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'Precio inválido' })
  precioMax?: number;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 10, default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 10;
}