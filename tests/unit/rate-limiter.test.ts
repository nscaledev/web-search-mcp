import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter } from '../../src/rate-limiter.js';

test('RateLimiter runs work and returns its result', async () => {
  const limiter = new RateLimiter(5);
  assert.equal(await limiter.execute(async () => 42), 42);
  assert.equal(limiter.getStatus().requestCount, 1);
});

test('RateLimiter rejects once the per-minute budget is spent', async () => {
  const limiter = new RateLimiter(2);
  await limiter.execute(async () => 'a');
  await limiter.execute(async () => 'b');
  await assert.rejects(limiter.execute(async () => 'c'), /Rate limit exceeded/);
});

test('RateLimiter caps concurrency at 5', async () => {
  const limiter = new RateLimiter(100);
  let active = 0;
  let peak = 0;
  const job = async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 10));
    active--;
  };
  await Promise.all(Array.from({ length: 12 }, () => limiter.execute(job)));
  assert.equal(peak, 5);
});
