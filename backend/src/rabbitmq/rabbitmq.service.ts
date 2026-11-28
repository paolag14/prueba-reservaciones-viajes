import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

@Injectable()
export class RabbitmqService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private readonly logger = new Logger(RabbitmqService.name);
  private readonly queueName: string;

  constructor(private readonly configService: ConfigService) {
    this.queueName = this.configService.get<string>('RABBITMQ_QUEUE', 'notificaciones_reservas');
  }

  async onModuleInit() {
    await this.connect();
  }

  private async connect() {
    try {
      const url = this.configService.get<string>('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672');
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      await this.channel.assertQueue(this.queueName, { durable: true });
      this.logger.log(`Conectado a RabbitMQ - Cola asegurada: ${this.queueName}`);
    } catch (error) {
      this.logger.error(`Error conectando a RabbitMQ: ${(error as Error).message}`);
    }
  }

  async publish(routingKey: string, payload: Record<string, unknown>): Promise<boolean> {
    if (!this.channel) {
      await this.connect();
    }
    if (!this.channel) {
      this.logger.error('No hay canal de RabbitMQ disponible para publicar el evento');
      return false;
    }

    const message = Buffer.from(
      JSON.stringify({
        event: routingKey,
        timestamp: new Date().toISOString(),
        data: payload,
      }),
    );

    return this.channel.sendToQueue(this.queueName, message, {
      persistent: true,
      contentType: 'application/json',
    });
  }

  async isHealthy(): Promise<boolean> {
    if (!this.connection || !this.channel) {
      await this.connect();
    }
    return this.connection !== null && this.channel !== null;
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }
}