import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Connection } from 'mongoose';

interface RateLimit {
  _id: string;
  hits: number;
  expiresAt: Date;
}

/** Fixed-window request counts in MongoDB, so every API machine shares the same limit. */
export class MongoThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly connection: Connection) {}

  private get counters() {
    return this.connection.collection<RateLimit>('ratelimits');
  }

  async init() {
    await this.counters.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    return this;
  }

  async increment(key: string, ttl: number, limit: number) {
    // TTL deletion runs only about once a minute, so an expired window is also reset here.
    const expired = { $lte: [{ $ifNull: ['$expiresAt', new Date(0)] }, '$$NOW'] };
    const counter = await this.counters.findOneAndUpdate({ _id: key }, [{
      $set: {
        hits: { $cond: [expired, 1, { $add: ['$hits', 1] }] },
        expiresAt: { $cond: [expired, { $add: ['$$NOW', ttl] }, '$expiresAt'] },
      },
    }], { upsert: true, returnDocument: 'after' });
    if (!counter) throw new Error('Rate limit counter was not saved');
    const seconds = Math.max(1, Math.ceil((counter.expiresAt.getTime() - Date.now()) / 1000));
    const isBlocked = counter.hits > limit;
    return { totalHits: counter.hits, timeToExpire: seconds, isBlocked, timeToBlockExpire: isBlocked ? seconds : 0 };
  }
}
