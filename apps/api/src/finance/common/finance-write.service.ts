import { Injectable, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, type ClientSession } from 'mongoose';
import { User } from '../../auth/user.schema';

@Injectable()
export class FinanceWriteService implements OnModuleInit {
  private supportsTransactions = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async onModuleInit() {
    if (!this.connection.db) throw new Error('MongoDB connection is not ready');
    const hello = await this.connection.db.admin().command({ hello: 1 });
    this.supportsTransactions = Boolean(hello.setName) || hello.msg === 'isdbgrid';
  }

  async run<T>(userId: string, work: (session: ClientSession | null) => Promise<T>): Promise<T> {
    if (!this.supportsTransactions) return work(null);
    const session = await this.connection.startSession();
    try {
      return await session.withTransaction(async () => {
        // All finance writes use the owner document to serialize imports and related changes.
        const owner = await this.userModel.updateOne({ _id: userId }, { $inc: { __v: 1 } }, { session, timestamps: false });
        if (owner.matchedCount !== 1) throw new NotFoundException('Account not found');
        return work(session);
      });
    } finally {
      await session.endSession();
    }
  }

  requireTransactions(operation: string) {
    if (!this.supportsTransactions) throw new ServiceUnavailableException(`${operation} require a MongoDB replica set`);
  }
}
