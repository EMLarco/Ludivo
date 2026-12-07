import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { context, propagation, trace } from '@opentelemetry/api';
import * as amqp from 'amqplib';
import { ProfilesService } from '../profiles/profiles.service';

export const QUEUE = 'game.finished.profile'; // declarada con su DLQ en infra/rabbitmq/definitions.json

type GameFinished = {
  sessionId: string;
  players: { playerId: string; displayName: string; role: string; coins: number }[];
};

/** Acredita las monedas de cada jugador al terminar una partida. Idempotente: reference = sessionId. */
@Injectable()
export class GameFinishedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(GameFinishedConsumer.name);
  private conn?: amqp.ChannelModel;
  private stopped = false;

  constructor(private readonly profiles: ProfilesService) {}

  onModuleInit() {
    if (process.env.RABBITMQ_URL) void this.connect();
  }

  async onModuleDestroy() {
    this.stopped = true;
    await this.conn?.close().catch(() => {});
  }

  async handle(ev: GameFinished) {
    for (const p of ev.players ?? []) {
      if (p.coins > 0) {
        await this.profiles.awardCoins(p.playerId, p.coins, 'GAME', ev.sessionId,
          { displayName: p.displayName, isGuest: p.role === 'GUEST' });
      }
    }
  }

  private async connect() {
    try {
      this.conn = await amqp.connect(process.env.RABBITMQ_URL!);
      this.conn.on('close', () => this.retry());
      const ch = await this.conn.createChannel();
      await ch.prefetch(10);
      await ch.consume(QUEUE, (msg) => msg && this.onMessage(ch, msg));
      this.log.log(`consumiendo ${QUEUE}`);
    } catch (e) {
      this.log.warn(`RabbitMQ no disponible: ${(e as Error).message}`);
      this.retry();
    }
  }

  private retry() {
    if (!this.stopped) setTimeout(() => this.connect(), 5000);
  }

  private async onMessage(ch: amqp.Channel, msg: amqp.ConsumeMessage) {
    // Continúa la traza que abrió game-service (traceparent en los headers del mensaje).
    const parent = propagation.extract(context.active(), msg.properties.headers ?? {});
    const span = trace.getTracer('profile-service').startSpan(`${QUEUE} process`, undefined, parent);
    try {
      await context.with(trace.setSpan(parent, span), () => this.handle(JSON.parse(msg.content.toString())));
      ch.ack(msg);
    } catch (e) {
      span.recordException(e as Error);
      this.log.error(`game.finished ${msg.properties.messageId} -> DLQ: ${(e as Error).message}`);
      ch.nack(msg, false, false); // sin requeue: va a game.finished.profile.dlq
    } finally {
      span.end();
    }
  }
}
