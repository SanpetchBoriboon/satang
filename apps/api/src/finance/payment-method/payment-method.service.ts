import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PaymentMethodSchema } from '@expense-planner/shared';
import type { PaymentMethod, RecurringItem } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

const inputFields = ['name', 'detail', 'kind', 'bankCode', 'statementDay', 'dueDay', 'paymentDeadlineDay'];

export function validatePaymentFields(data: PaymentMethod): void {
  for (const value of [data.name, data.detail ?? '', data.bankCode ?? '']) {
    if ((value.match(/\p{Decimal_Number}/gu) ?? []).length > 4 || /cvv|cvc|security code|รหัสหลังบัตร/i.test(value)) {
      throw new BadRequestException('Payment method must not contain full numbers or security codes');
    }
  }
}

@Injectable()
export class PaymentMethodService implements OnModuleInit {
  constructor(
    @InjectModel('PaymentMethod') private readonly paymentModel: Model<Owned<PaymentMethod>>,
    @InjectModel('RecurringItem') private readonly recurringModel: Model<Owned<RecurringItem>>,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.paymentModel.init();
  }

  async paymentMethods(userId: string) {
    const records = await this.paymentModel.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return records.map((record) => ({ data: PaymentMethodSchema.parse(record.toObject()), version: record.__v }));
  }

  async createPaymentMethod(userId: string, body: unknown) {
    const data = parseInput(body, inputFields, PaymentMethodSchema, randomUUID());
    validatePaymentFields(data);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = new this.paymentModel({ ...data, userId });
        await record.save({ session });
        return { data: PaymentMethodSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async updatePaymentMethod(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, inputFields, PaymentMethodSchema, id);
    validatePaymentFields(data);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.paymentModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        record.set({
          name: data.name, detail: data.detail, kind: data.kind, bankCode: data.bankCode,
          statementDay: data.statementDay, dueDay: data.dueDay, paymentDeadlineDay: data.paymentDeadlineDay,
        });
        await record.save({ session });
        return { data: PaymentMethodSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async deletePaymentMethod(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    this.writes.requireTransactions('Payment method deletions');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Payment method deletions require a MongoDB replica set');
        const record = await this.paymentModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        if (await this.recurringModel.exists({ userId, paymentMethodId: id }).session(session)) {
          throw new ConflictException('Payment method is used by a recurring item');
        }
        const result = await this.paymentModel.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
