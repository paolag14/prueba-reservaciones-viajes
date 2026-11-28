import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { RabbitmqService } from '../rabbitmq/rabbitmq.service';

@ApiTags('Observabilidad')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly rabbitmq: RabbitmqService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Verifica estado de PostgreSQL, Redis y RabbitMQ' })
  async check() {
    let dbOk = false;
    let redisOk = false;
    const rabbitOk = await this.rabbitmq.isHealthy();

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    try {
      redisOk = await this.redis.ping();
    } catch {
      redisOk = false;
    }

    const status = dbOk && redisOk && rabbitOk ? 'ok' : 'degraded';
    const payload = {
      status,
      timestamp: new Date().toISOString(),
      services: {
        postgres: dbOk ? 'up' : 'down',
        redis: redisOk ? 'up' : 'down',
        rabbitmq: rabbitOk ? 'up' : 'down',
      },
    };

    if (status !== 'ok') {
      throw new ServiceUnavailableException(payload);
    }

    return payload;
  }
}