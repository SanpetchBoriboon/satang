import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { calculateDebtInterestSatang, DebtPaymentInputSchema, DebtSchema, PaymentRecordSchema, payDebtOnce, TransactionSchema } from '@expense-planner/shared';
import type { Debt, PaymentRecord, Statement, Transaction } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { CategoryService } from '../category/category.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { assertObjectFields, expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

const editableFields = [
  'name', 'kind', 'outstandingSatang', 'totalSatang', 'minPaymentSatang', 'dueDate',
  'category', 'subcategory', 'bankCode', 'annualInterestRateBps', 'interestMethod', 'interestCalibration',
  'installmentsTotal', 'installmentsPaid',
];

@Injectable()
export class DebtService implements OnModuleInit {
  constructor(
    @InjectModel('Debt') private readonly debtModel: Model<Owned<Debt>>,
    @InjectModel('PaymentRecord') private readonly paymentModel: Model<Owned<PaymentRecord>>,
    @InjectModel('Transaction') private readonly transactionModel: Model<Owned<Transaction> & { sourceKind?: 'manual' | 'payment' | 'investment' }>,
    @InjectModel('Statement') private readonly statementModel: Model<Owned<Statement>>,
    private readonly categories: CategoryService,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await Promise.all([this.debtModel.init(), this.paymentModel.init()]);
  }

  async debts(userId: string) {
    const records = await this.debtModel.find({ userId }).sort({ dueDate: 1, _id: 1 });
    return records.map((record) => ({ data: DebtSchema.parse(record.toObject()), version: record.__v }));
  }

  async debt(userId: string, id: string) {
    const record = await this.debtModel.findOne({ userId, id });
    if (!record) throw new NotFoundException();
    return { data: DebtSchema.parse(record.toObject()), version: record.__v };
  }

  async create(userId: string, body: unknown) {
    if (body && typeof body === 'object' && 'interestCalibration' in body && body.interestCalibration !== undefined) {
      assertObjectFields(body.interestCalibration, ['balanceSatang', 'interestSatang']);
    }
    const data = parseInput(body, editableFields, DebtSchema, randomUUID());
    try {
      return await this.writes.run(userId, async (session) => {
        await this.categories.validateExpense(userId, data, session);
        const record = new this.debtModel({ ...data, userId });
        await record.save({ session });
        return { data: DebtSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async update(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    if (body && typeof body === 'object' && 'interestCalibration' in body && body.interestCalibration !== undefined) {
      assertObjectFields(body.interestCalibration, ['balanceSatang', 'interestSatang']);
    }
    const data = parseInput(body, editableFields, DebtSchema, id);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.debtModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        await this.categories.validateExpense(userId, data, session);
        record.set({
          name: data.name, kind: data.kind, outstandingSatang: data.outstandingSatang,
          totalSatang: data.totalSatang, minPaymentSatang: data.minPaymentSatang, dueDate: data.dueDate,
          category: data.category, subcategory: data.subcategory, bankCode: data.bankCode, annualInterestRateBps: data.annualInterestRateBps,
          interestMethod: data.interestMethod, interestCalibration: data.interestCalibration,
          installmentsTotal: data.installmentsTotal, installmentsPaid: data.installmentsPaid,
        });
        await record.save({ session });
        return { data: DebtSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async delete(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    this.writes.requireTransactions('Debt deletions');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Debt deletions require a MongoDB replica set');
        const record = await this.debtModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        if (await this.statementModel.exists({ userId, debtId: id }).session(session)) {
          throw new ConflictException('Debt has statements');
        }
        const result = await this.debtModel.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async pay(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const input = parseInput(body, ['amountSatang', 'adjustment'], DebtPaymentInputSchema);
    this.writes.requireTransactions('Debt payments');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Debt payments require a MongoDB replica set');
        const record = await this.debtModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const debt = DebtSchema.parse(record.toObject());
        const category = debt.category ?? 'อื่น ๆ';
        const { subcategory } = debt;
        await this.categories.validateExpense(userId, { category, subcategory }, session);

        let result: ReturnType<typeof payDebtOnce>;
        try {
          const maximum = BigInt(debt.outstandingSatang) + BigInt(calculateDebtInterestSatang(debt));
          if (BigInt(input.amountSatang) < (maximum < BigInt(debt.minPaymentSatang) ? maximum : BigInt(debt.minPaymentSatang))) {
            throw new RangeError('Payment is below the minimum');
          }
          result = payDebtOnce(debt, input.amountSatang, input.adjustment);
        } catch (error) {
          if (error instanceof RangeError) throw new BadRequestException('Invalid debt payment');
          throw error;
        }

        const paidAt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
        const transactionId = randomUUID();
        const paymentId = randomUUID();
        record.set({ ...result.next, lastPaidDate: debt.dueDate });
        await record.save({ session });
        const transaction = new this.transactionModel({
          userId, id: transactionId, name: debt.name, category, subcategory, date: paidAt,
          amountSatang: -result.paidSatang, sourceKind: 'payment',
        });
        await transaction.save({ session });
        const payment = new this.paymentModel({
          userId, id: paymentId, transactionId, sourceId: debt.id, name: debt.name, kind: 'debt',
          amountSatang: result.paidSatang, paidAt, dueDate: debt.dueDate, balanceBeforeSatang: debt.outstandingSatang,
          interestSatang: result.interestSatang, principalSatang: result.principalSatang,
          balanceAfterSatang: result.remainingBalanceSatang, manuallyAdjusted: input.adjustment !== undefined,
        });
        await payment.save({ session });
        return {
          debt: { data: DebtSchema.parse(record.toObject()), version: record.__v },
          transaction: TransactionSchema.parse(transaction.toObject()),
          payment: PaymentRecordSchema.parse(payment.toObject()),
        };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
