import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { IsoDateSchema, paymentOf, TransactionSchema } from '@expense-planner/shared';
import type { PaymentMethod, Transaction } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model, Types, type ClientSession, type HydratedDocument } from 'mongoose';
import { CategoryService } from '../category/category.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { assertObjectFields, expectedVersion, handleWriteError, parseInput, versionedView, type Owned } from '../common/finance-utils';

type OwnedTransaction = Owned<Transaction> & { sourceKind?: 'manual' | 'payment' | 'investment' };

const inputFields = ['name', 'category', 'subcategory', 'date', 'amountSatang', 'paymentKind', 'bankCode', 'paymentMethodId'];

function isEditable(record: OwnedTransaction) {
  return record.sourceKind === 'manual' && !record.investmentPlanId;
}

@Injectable()
export class TransactionService implements OnModuleInit {
  constructor(
    @InjectModel('Transaction') private readonly transactionModel: Model<OwnedTransaction>,
    @InjectModel('PaymentMethod') private readonly methods: Model<Owned<PaymentMethod>>,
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

  private async validatePaymentMethod(userId: string, { paymentMethodId, paymentKind, bankCode }: Transaction, session: ClientSession | null) {
    if (!paymentMethodId) return;
    const method = await this.methods.findOne({ userId, id: paymentMethodId }).session(session);
    const expected = method && paymentOf(method);
    // A method without a bank (PromptPay) lets the transaction name one.
    if (!expected || expected.paymentKind !== paymentKind || (expected.bankCode && expected.bankCode !== bankCode)) {
      throw new BadRequestException('Payment method not found');
    }
  }

  async createTransaction(userId: string, body: unknown) {
    const data = parseInput(body, inputFields, TransactionSchema, randomUUID());
    try {
      return await this.writes.run(userId, async (session) => {
        await this.validateTransactionCategory(userId, data, session);
        await this.validatePaymentMethod(userId, data, session);
        const record = new this.transactionModel({ ...data, userId, sourceKind: 'manual' });
        await record.save({ session });
        return TransactionSchema.parse(record.toObject());
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  /** ชำระบิลบัตร: ทำเครื่องหมายรายการเดิม ไม่สร้างรายจ่ายใหม่ ยอดจึงไม่ซ้ำ */
  async payCardCharges(userId: string, body: unknown) {
    assertObjectFields(body, ['items', 'paidDate']);
    const { items, paidDate } = body as { items?: unknown; paidDate?: unknown };
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
    if (typeof paidDate !== 'string' || !IsoDateSchema.safeParse(paidDate).success || paidDate > today) {
      throw new BadRequestException('Invalid payment date');
    }
    // ponytail: capped at 500 per payment to stay under the body limit -> pay in batches
    if (!Array.isArray(items) || items.length === 0 || items.length > 500) throw new BadRequestException('Invalid card charges');
    const versions = new Map<string, number>();
    for (const item of items) {
      assertObjectFields(item, ['id', 'version']);
      const { id, version } = item as { id?: unknown; version?: unknown };
      if (typeof id !== 'string' || !Number.isSafeInteger(version) || versions.has(id)) {
        throw new BadRequestException('Invalid card charges');
      }
      versions.set(id, version as number);
    }
    this.writes.requireTransactions('Card payments');
    const cardPaymentId = randomUUID();
    try {
      return await this.writes.run(userId, async (session) => {
        const records = await this.transactionModel.find({ userId, id: { $in: [...versions.keys()] } }).session(session);
        if (records.length !== versions.size) throw new NotFoundException();
        for (const record of records) {
          if (record.__v !== versions.get(record.id as string)) throw new ConflictException('Record changed; reload and try again');
          if (record.cardPaidDate) throw new ConflictException('Card charge is already paid');
          if (record.paymentKind !== 'card' || record.paymentMethodId !== records[0].paymentMethodId) {
            throw new BadRequestException('Invalid card charges');
          }
          if (paidDate < record.date) throw new BadRequestException('Invalid payment date');
          record.set({ cardPaidDate: paidDate, cardPaymentId });
          await record.save({ session });
        }
        return { cardPaymentId };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async cancelCardPayment(userId: string, cardPaymentId: string) {
    this.writes.requireTransactions('Card payments');
    try {
      return await this.writes.run(userId, async (session) => {
        const records = await this.transactionModel.find({ userId, cardPaymentId }).session(session);
        if (records.length === 0) throw new NotFoundException();
        for (const record of records) {
          record.set({ cardPaidDate: undefined, cardPaymentId: undefined });
          await record.save({ session });
        }
        return { ok: true };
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
    const data = parseInput(body, inputFields, TransactionSchema, id);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.transactionModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const editable = isEditable(record);
        // Payment and investment amounts and dates are tied to their debt or plan; only the category and how it was paid may move.
        const current = TransactionSchema.parse(record.toObject());
        if (!editable && (data.name !== current.name || data.date !== current.date || data.amountSatang !== current.amountSatang)) {
          throw new ConflictException('Only manual transactions can be changed here');
        }
        if (current.cardPaidDate && (data.name !== current.name || data.date !== current.date || data.amountSatang !== current.amountSatang
          || data.paymentKind !== current.paymentKind || data.bankCode !== current.bankCode || data.paymentMethodId !== current.paymentMethodId)) {
          throw new ConflictException('Card charge is already paid');
        }
        await this.validateTransactionCategory(userId, data, session);
        // An unchanged link may point at a method that has since been edited or deleted.
        if (data.paymentMethodId !== current.paymentMethodId || data.paymentKind !== current.paymentKind || data.bankCode !== current.bankCode) {
          await this.validatePaymentMethod(userId, data, session);
        }
        const changes = {
          category: data.category, subcategory: data.subcategory,
          paymentKind: data.paymentKind, bankCode: data.bankCode, paymentMethodId: data.paymentMethodId,
        };
        record.set(editable ? { ...changes, name: data.name, date: data.date, amountSatang: data.amountSatang } : changes);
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
        if (record.cardPaidDate) throw new ConflictException('Card charge is already paid');
        const result = await this.transactionModel.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
