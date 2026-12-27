import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { addCalendarMonths, paymentOf, PaymentRecordSchema, RecurringItemSchema, RecurringPaymentInputSchema, TransactionSchema } from '@expense-planner/shared';
import type { PaymentMethod, PaymentRecord, RecurringItem, Transaction } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model, type ClientSession } from 'mongoose';
import { CategoryService } from '../category/category.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

const editableFields = ['name', 'amountSatang', 'cycle', 'category', 'subcategory', 'nextDueDate', 'paymentMethodId', 'autoPay'];

@Injectable()
export class RecurringItemService implements OnModuleInit {
  constructor(
    @InjectModel('RecurringItem') private readonly recurring: Model<Owned<RecurringItem>>,
    @InjectModel('PaymentMethod') private readonly methods: Model<Owned<PaymentMethod>>,
    @InjectModel('PaymentRecord') private readonly payments: Model<Owned<PaymentRecord>>,
    @InjectModel('Transaction') private readonly transactions: Model<Owned<Transaction> & { sourceKind?: 'manual' | 'payment' | 'investment' }>,
    private readonly categories: CategoryService,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.recurring.init();
  }

  private async validateReferences(userId: string, data: RecurringItem, session: ClientSession | null) {
    await this.categories.validateExpense(userId, data, session);
    if (data.paymentMethodId && !await this.methods.exists({ userId, id: data.paymentMethodId }).session(session)) {
      throw new BadRequestException('Payment method not found');
    }
  }

  async list(userId: string) {
    const records = await this.recurring.find({ userId }).sort({ nextDueDate: 1, _id: 1 });
    return records.map((record) => ({ data: RecurringItemSchema.parse(record.toObject()), version: record.__v }));
  }

  async get(userId: string, id: string) {
    const record = await this.recurring.findOne({ userId, id });
    if (!record) throw new NotFoundException();
    return { data: RecurringItemSchema.parse(record.toObject()), version: record.__v };
  }

  async create(userId: string, body: unknown) {
    const data = parseInput(body, editableFields, RecurringItemSchema, randomUUID());
    try {
      return await this.writes.run(userId, async (session) => {
        await this.validateReferences(userId, data, session);
        const record = new this.recurring({ ...data, userId });
        await record.save({ session });
        return { data: RecurringItemSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async update(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, editableFields, RecurringItemSchema, id);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.recurring.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        await this.validateReferences(userId, data, session);
        record.set({
          name: data.name, amountSatang: data.amountSatang, cycle: data.cycle, category: data.category, subcategory: data.subcategory,
          nextDueDate: data.nextDueDate, paymentMethodId: data.paymentMethodId, autoPay: data.autoPay,
        });
        await record.save({ session });
        return { data: RecurringItemSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async delete(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.recurring.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const result = await this.recurring.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  /** วิธีจ่ายที่จะติดไปกับรายการ */
  private async paidWith(
    userId: string, paymentMethodId: string | undefined, session: ClientSession | null,
  ): Promise<Partial<ReturnType<typeof paymentOf>>> {
    if (!paymentMethodId) return {};
    const method = await this.methods.findOne({ userId, id: paymentMethodId }).session(session);
    return method ? paymentOf(method) : {};
  }

  async pay(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const { dueDate } = parseInput(body, ['dueDate'], RecurringPaymentInputSchema);
    this.writes.requireTransactions('Recurring payments');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Recurring payments require a MongoDB replica set');
        const record = await this.recurring.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const item = RecurringItemSchema.parse(record.toObject());
        const months = (Number(dueDate.slice(0, 4)) - Number(item.nextDueDate.slice(0, 4))) * 12 +
          Number(dueDate.slice(5, 7)) - Number(item.nextDueDate.slice(5, 7));
        if (item.lastPaidDate && dueDate <= item.lastPaidDate) throw new ConflictException('This period was already paid or superseded');
        if (months < 0 || (item.cycle === 'yearly' && months % 12 !== 0) || addCalendarMonths(item.nextDueDate, months) !== dueDate) {
          throw new BadRequestException('Date does not match the recurring cycle');
        }
        const category = item.category ?? 'สมาชิกรายเดือน';
        const { subcategory } = item;
        await this.categories.validateExpense(userId, { category, subcategory }, session);
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
        const paidWith = await this.paidWith(userId, item.paymentMethodId, session);
        // Auto-pay and credit cards are charged on the due date no matter when recorded, which also picks the card cycle.
        const paidAt = (item.autoPay || paidWith.paymentKind === 'card') && dueDate < today ? dueDate : today;
        const transactionId = randomUUID();
        record.set({ lastPaidDate: dueDate, nextDueDate: addCalendarMonths(dueDate, item.cycle === 'yearly' ? 12 : 1) });
        await record.save({ session });
        const transaction = new this.transactions({
          userId, id: transactionId, name: item.name, category, subcategory, date: paidAt,
          amountSatang: -item.amountSatang, sourceKind: 'payment', ...paidWith,
        });
        await transaction.save({ session });
        const payment = new this.payments({
          userId, id: randomUUID(), transactionId, sourceId: id, name: item.name, kind: 'subscription',
          amountSatang: item.amountSatang, paidAt, dueDate,
        });
        await payment.save({ session });
        return {
          recurring: { data: RecurringItemSchema.parse(record.toObject()), version: record.__v },
          transaction: TransactionSchema.parse(transaction.toObject()),
          payment: PaymentRecordSchema.parse(payment.toObject()),
        };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
