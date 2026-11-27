import { IsUUID, IsInt, Min, IsOptional, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoPago } from '@prisma/client';

export class CreateReservacionDto {
  @ApiProperty({ example: 'uuid-del-paquete' })
  @IsUUID('4', { message: 'El paqueteId debe ser un UUID válido' })
  paqueteId: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Debe reservar para al menos 1 persona' })
  numPersonas: number;

  @ApiPropertyOptional({
    description: 'Obligatorio cuando un AGENTE crea la reservación a nombre de un cliente',
    example: 'uuid-del-cliente',
  })
  @IsOptional()
  @IsUUID('4')
  clienteId?: string;
}

export class UpdateEstadoReservacionDto {
  @ApiProperty({ enum: EstadoPago, example: EstadoPago.PAGADA })
  @IsEnum(EstadoPago, { message: 'Estado de pago inválido (PENDIENTE, PAGADA o CANCELADA)' })
  estadoPago: EstadoPago;
}