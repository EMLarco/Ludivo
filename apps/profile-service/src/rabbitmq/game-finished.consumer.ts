import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { context, propagation, trace } from '@opentelemetry/api';
import * as amqp from 'amqplib';
import { ProfilesService } from '../profiles/profiles.service';

export const QUEUE = 'game.finished.profile'; // declarada con su DLQ en infra/rabbitmq/definitions.json
export const MAX_RETRIES = 3;

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
      const ch = await this.conn.createConfirmChannel();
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

  /** Reintenta con x-retries (backoff 1-2-4 s); tras MAX_RETRIES o JSON inválido, nack -> DLQ. */
  async retryOrDeadLetter(ch: Pick<amqp.ConfirmChannel, 'ack' | 'nack' | 'sendToQueue' | 'waitForConfirms'>, msg: amqp.ConsumeMessage, e: Error) {
    const retries = Number(msg.properties.headers?.['x-retries'] ?? 0);
    if (e instanceof SyntaxError || retries >= MAX_RETRIES) {
      this.log.error(`game.finished ${msg.properties.messageId} -> DLQ tras ${retries} reintentos: ${e.message}`);
      return ch.nack(msg, false, false);
    }
    this.log.warn(`game.finished ${msg.properties.messageId} falló (intento ${retries + 1}): ${e.message}`);
    await sleep(2 ** retries * 1000);
    ch.sendToQueue(QUEUE, msg.content, { ...msg.properties, headers: { ...msg.properties.headers, 'x-retries': retries + 1 } });
    await ch.waitForConfirms(); // el reintento no se pierde antes de soltar el original
    ch.ack(msg);
  }

  private async onMessage(ch: amqp.ConfirmChannel, msg: amqp.ConsumeMessage) {
    // Continúa la traza que abrió game-service (traceparent en los headers del mensaje).
    const parent = propagation.extract(context.active(), msg.properties.headers ?? {});
    const span = trace.getTracer('profile-service').startSpan(`${QUEUE} process`, undefined, parent);
    try {
      await context.with(trace.setSpan(parent, span), () => this.handle(JSON.parse(msg.content.toString())));
      ch.ack(msg);
    } catch (e) {
      span.recordException(e as Error);
      await this.retryOrDeadLetter(ch, msg, e as Error);
    } finally {
      span.end();
    }
  }
}
