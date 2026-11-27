import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Rol } from '@prisma/client';
import { ReservacionesService } from './reservaciones.service';
import { CreateReservacionDto, UpdateEstadoReservacionDto } from './dto/reservacion.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtUser } from '../common/decorators/current-user.decorator';

@ApiTags('Reservaciones')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('reservaciones')
export class ReservacionesController {
  constructor(private readonly reservacionesService: ReservacionesService) {}

  @Post()
  @Roles(Rol.CLIENTE, Rol.AGENTE)
  @ApiOperation({ summary: 'Crear reservación (CLIENTE propia, AGENTE para un cliente)' })
  @ApiResponse({ status: 201, description: 'Reservación creada exitosamente' })
  @ApiResponse({ status: 409, description: 'Cupo insuficiente (anti-sobreventa)' })
  create(@Body() dto: CreateReservacionDto, @CurrentUser() user: JwtUser) {
    return this.reservacionesService.create(dto, user);
  }

  @Get()
  @Roles(Rol.ADMIN, Rol.AGENTE, Rol.CLIENTE)
  @ApiOperation({ summary: 'Listar reservaciones (CLIENTE solo ve las suyas)' })
  findAll(@CurrentUser() user: JwtUser) {
    return this.reservacionesService.findAll(user);
  }

  @Get('clientes')
  @Roles(Rol.AGENTE, Rol.ADMIN)
  @ApiOperation({ summary: 'Listar clientes disponibles para asignar reservaciones' })
  listClientes() {
    return this.reservacionesService.listClientes();
  }

  @Get(':id')
  @Roles(Rol.ADMIN, Rol.AGENTE, Rol.CLIENTE)
  @ApiOperation({ summary: 'Ver detalle de reservación (403 si pertenece a otro cliente)' })
  @ApiResponse({ status: 403, description: 'Acceso denegado a reservación ajena' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.reservacionesService.findOne(id, user);
  }

  @Patch(':id/estado')
  @Roles(Rol.AGENTE, Rol.ADMIN)
  @ApiOperation({ summary: 'Cambiar estado de pago y devolver cupo si se cancela' })
  updateEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEstadoReservacionDto,
  ) {
    return this.reservacionesService.updateEstado(id, dto);
  }
}