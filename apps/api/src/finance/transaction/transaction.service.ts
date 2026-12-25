import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { TransactionSchema } from '@expense-planner/shared';
import type { Transaction } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model, Types, type ClientSession, type HydratedDocument } from 'mongoose';
import { CategoryService } from '../category/category.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, versionedView, type Owned } from '../common/finance-utils';

type OwnedTransaction = Owned<Transaction> & { sourceKind?: 'manual' | 'payment' | 'investment' };

function isEditable(record: OwnedTransaction) {
  return record.sourceKind === 'manual' && !record.investmentPlanId;
}

@Injectable()
export class TransactionService implements OnModuleInit {
  constructor(
    @InjectModel('Transaction') private readonly transactionModel: Model<OwnedTransaction>,
    private readonly categories: CategoryService,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.transactionModel.init();
  }

  private formatTransaction(record: HydratedDocument<OwnedTransaction>, withVersion: boolean) {
    const data = TransactionSchema.parse(record.toObject());
    return withVersion ? { data, version: record.__v, editable: isEditable(record) } : data;
  }

  async transactions(userId: string, limit: unknown, cursor: unknown, withVersion: unknown) {
    const versioned = versionedView(withVersion);
    const query = this.transactionModel.find({ userId }).sort({ date: -1, _id: -1 });
    if (limit === undefined && cursor === undefined) {
      const records = await query;
      return records.map((record) => this.formatTransaction(record, versioned));
    }

    if (typeof limit !== 'string' || !/^[1-9]\d*$/.test(limit) || Number(limit) > 100) {
      throw new BadRequestException('Limit must be an integer from 1 to 100');
    }
    if (cursor !== undefined) {
      if (typeof cursor !== 'string' || !/^\d{4}-\d{2}-\d{2}\.[0-9a-f]{24}$/.test(cursor)) {
        throw new BadRequestException('Invalid cursor');
      }
      const [date, id] = cursor.split('.');
      const parsed = new Date(`${date}T00:00:00Z`);
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
        throw new BadRequestException('Invalid cursor');
      }
      query.where({ $or: [{ date: { $lt: date } }, { date, _id: { $lt: new Types.ObjectId(id) } }] });
    }

    const size = Number(limit);
    const records = await query.limit(size + 1);
    const hasNext = records.length > size;
    const page = records.slice(0, size);
    const last = page[page.length - 1];
    return {
      data: page.map((record) => this.formatTransaction(record, versioned)),
      nextCursor: hasNext ? `${last.date}.${last._id.toString()}` : null,
    };
  }

  private async validateTransactionCategory(userId: string, data: Transaction, session: ClientSession | null) {
    const kind = data.amountSatang > 0 ? 'income' : 'expense';
    const category = await this.categories.findCategory(userId, data.category, kind, undefined, session);
    if (data.subcategory) await this.categories.findCategory(userId, data.subcategory, kind, category.name, session);
  }

  async createTransaction(userId: string, body: unknown) {
    const data = parseInput(body, ['name', 'category', 'subcategory', 'date', 'amountSatang'], TransactionSchema, randomUUID());
    try {
      return await this.writes.run(userId, async (session) => {
        await this.validateTransactionCategory(userId, data, session);
        const record = new this.transactionModel({ ...data, userId, sourceKind: 'manual' });
        await record.save({ session });
        return TransactionSchema.parse(record.toObject());
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async transaction(userId: string, id: string) {
    const record = await this.transactionModel.findOne({ userId, id });
    if (!record) throw new NotFoundException();
    return { data: TransactionSchema.parse(record.toObject()), version: record.__v };
  }

  async updateTransaction(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, ['name', 'category', 'subcategory', 'date', 'amountSatang'], TransactionSchema, id);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.transactionModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const editable = isEditable(record);
        // Payment and investment amounts and dates are tied to their debt or plan; only the category may move.
        const current = TransactionSchema.parse(record.toObject());
        if (!editable && (data.name !== current.name || data.date !== current.date || data.amountSatang !== current.amountSatang)) {
          throw new ConflictException('Only manual transactions can be changed here');
        }
        await this.validateTransactionCategory(userId, data, session);
        record.set(editable
          ? { name: data.name, category: data.category, subcategory: data.subcategory, date: data.date, amountSatang: data.amountSatang }
          : { category: data.category, subcategory: data.subcategory });
        await record.save({ session });
        return { data: TransactionSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async deleteTransaction(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.transactionModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        if (!isEditable(record)) {
          throw new ConflictException('Only manual transactions can be changed here');
        }
        const result = await this.transactionModel.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
