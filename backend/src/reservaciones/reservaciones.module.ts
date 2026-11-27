import { Module } from '@nestjs/common';
import { ReservacionesService } from './reservaciones.service';
import { ReservacionesController } from './reservaciones.controller';
import { PaquetesModule } from '../paquetes/paquetes.module';

@Module({
  imports: [PaquetesModule],
  controllers: [ReservacionesController],
  providers: [ReservacionesService],
})
export class ReservacionesModule {}