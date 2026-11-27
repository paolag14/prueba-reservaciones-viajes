import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Rol } from '@prisma/client';
import { PaquetesService } from './paquetes.service';
import { CreatePaqueteDto, UpdatePaqueteDto, FilterPaquetesDto } from './dto/paquete.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@ApiTags('Paquetes')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('paquetes')
export class PaquetesController {
  constructor(private readonly paquetesService: PaquetesService) {}

  @Get()
  @Roles(Rol.ADMIN, Rol.AGENTE, Rol.CLIENTE)
  @ApiOperation({ summary: 'Listar paquetes con filtros y paginación (cacheado en Redis)' })
  findAll(@Query() filters: FilterPaquetesDto) {
    return this.paquetesService.findAll(filters);
  }

  @Get(':id')
  @Roles(Rol.ADMIN, Rol.AGENTE, Rol.CLIENTE)
  @ApiOperation({ summary: 'Obtener detalle de un paquete por ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.paquetesService.findOne(id);
  }

  @Post()
  @Roles(Rol.ADMIN)
  @ApiOperation({ summary: 'Crear nuevo paquete (Solo ADMIN)' })
  create(@Body() dto: CreatePaqueteDto) {
    return this.paquetesService.create(dto);
  }

  @Patch(':id')
  @Roles(Rol.ADMIN)
  @ApiOperation({ summary: 'Actualizar paquete (Solo ADMIN)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePaqueteDto) {
    return this.paquetesService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Rol.ADMIN)
  @ApiOperation({ summary: 'Eliminar paquete (Solo ADMIN)' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.paquetesService.remove(id);
  }
}