import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { AuthClient } from './auth/auth.client';
import * as consumer from './rabbitmq/game-finished.consumer';

describe('AuthClient circuit breaker', () => {
  it('se abre con auth caído y falla al instante; un 401 no cuenta como fallo', async () => {
    const auth = new AuthClient();
    const call = jest.fn().mockRejectedValue(new UnauthorizedException('TOKEN_INVALID'));
    auth.call = call;
    for (let i = 0; i < 5; i++) await expect(auth.validate('x')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(auth.breaker.opened).toBe(false);

    call.mockRejectedValue(new ServiceUnavailableException('auth-service no disponible: 14'));
    for (let i = 0; i < 8; i++) await expect(auth.validate("x")).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(auth.breaker.opened).toBe(true);
    const calls = call.mock.calls.length;
    await expect(auth.validate('x')).rejects.toThrow('circuito abierto');
    expect(call.mock.calls.length).toBe(calls); // no llamó a auth
    auth.breaker.shutdown();
  });
});

describe('consumer game.finished: retry + DLQ', () => {
  const ch = () => ({ ack: jest.fn(), nack: jest.fn(), sendToQueue: jest.fn(), waitForConfirms: jest.fn() });
  const msg = (retries?: number) => ({ content: Buffer.from('{}'), fields: {},
    properties: { messageId: 's1', headers: retries === undefined ? {} : { 'x-retries': retries } } }) as any;
  const c = new consumer.GameFinishedConsumer({} as any);
  beforeAll(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }));
  afterAll(() => jest.useRealTimers());

  async function run(channel: ReturnType<typeof ch>, m: any, e: Error) {
    const p = c.retryOrDeadLetter(channel, m, e);
    await jest.runAllTimersAsync();
    await p;
  }

  it('reencola con x-retries+1 y suelta el original', async () => {
    const channel = ch();
    await run(channel, msg(1), new Error('pg caído'));
    expect(channel.sendToQueue).toHaveBeenCalledWith(consumer.QUEUE, expect.any(Buffer),
      expect.objectContaining({ headers: { 'x-retries': 2 } }));
    expect(channel.ack).toHaveBeenCalled();
    expect(channel.nack).not.toHaveBeenCalled();
  });

  it('tras MAX_RETRIES o con JSON inválido va a la DLQ', async () => {
    const a = ch();
    await run(a, msg(consumer.MAX_RETRIES), new Error('pg caído'));
    expect(a.nack).toHaveBeenCalledWith(expect.anything(), false, false);
    const b = ch();
    await run(b, msg(), new SyntaxError('Unexpected token'));
    expect(b.nack).toHaveBeenCalledWith(expect.anything(), false, false);
    expect(b.sendToQueue).not.toHaveBeenCalled();
  });
});
