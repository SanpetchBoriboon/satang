import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { calculateInvestmentSummary, InvestmentContributionInputSchema, InvestmentPlanSchema, TransactionSchema } from '@expense-planner/shared';
import type { InvestmentPlan, Transaction } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model, type ClientSession } from 'mongoose';
import { CategoryService } from '../category/category.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { assertObjectFields, expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

const editableFields = ['name', 'goalSatang', 'monthlySatang', 'monthlyDay', 'initialSatang', 'valuations'];

@Injectable()
export class InvestmentPlanService implements OnModuleInit {
  constructor(
    @InjectModel('InvestmentPlan') private readonly planModel: Model<Owned<InvestmentPlan>>,
    @InjectModel('Transaction') private readonly transactionModel: Model<Owned<Transaction> & { sourceKind?: 'manual' | 'payment' | 'investment' }>,
    private readonly categories: CategoryService,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.planModel.init();
  }

  async plans(userId: string) {
    const records = await this.planModel.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return records.map((record) => ({ data: InvestmentPlanSchema.parse(record.toObject()), version: record.__v }));
  }

  async plan(userId: string, id: string) {
    const record = await this.planModel.findOne({ userId, id });
    if (!record) throw new NotFoundException();
    return { data: InvestmentPlanSchema.parse(record.toObject()), version: record.__v };
  }

  private parsePlan(body: unknown, id: string) {
    if (body && typeof body === 'object' && 'valuations' in body && Array.isArray(body.valuations)) {
      for (const valuation of body.valuations) assertObjectFields(valuation, ['date', 'valueSatang']);
    }
    const data = parseInput(body, editableFields, InvestmentPlanSchema, id);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
    if (data.valuations.some((valuation) => valuation.date > today)) throw new BadRequestException('Valuation date cannot be in the future');
    return data;
  }

  private async assertTotalInRange(userId: string, id: string, initialSatang: number | undefined,
    session: ClientSession | null, added: Transaction[] = []) {
    const existing = await this.transactionModel.find({ userId, investmentPlanId: id }).session(session);
    try {
      calculateInvestmentSummary(
        [...existing.map((record) => TransactionSchema.parse(record.toObject())), ...added], undefined, initialSatang,
      );
    } catch (error) {
      if (error instanceof RangeError) throw new BadRequestException('Invalid investment total');
      throw error;
    }
  }

  async create(userId: string, body: unknown) {
    const data = this.parsePlan(body, randomUUID());
    try {
      return await this.writes.run(userId, async (session) => {
        const record = new this.planModel({ ...data, userId });
        await record.save({ session });
        return { data: InvestmentPlanSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async update(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = this.parsePlan(body, id);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.planModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        await this.assertTotalInRange(userId, id, data.initialSatang, session);
        record.set({ name: data.name, goalSatang: data.goalSatang, monthlySatang: data.monthlySatang, monthlyDay: data.monthlyDay, initialSatang: data.initialSatang, valuations: data.valuations });
        await record.save({ session });
        return { data: InvestmentPlanSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async delete(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    this.writes.requireTransactions('Investment plan deletions');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Investment plan deletions require a MongoDB replica set');
        const record = await this.planModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const result = await this.planModel.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async contribute(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const input = parseInput(body, ['date', 'amountSatang'], InvestmentContributionInputSchema);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
    if (input.date > today) throw new BadRequestException('Investment date cannot be in the future');
    this.writes.requireTransactions('Investment contributions');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Investment contributions require a MongoDB replica set');
        const plan = await this.planModel.findOne({ userId, id }).session(session);
        if (!plan) throw new NotFoundException();
        if (plan.__v !== version) throw new ConflictException('Record changed; reload and try again');
        await this.categories.findCategory(userId, 'ลงทุน', 'expense', undefined, session);

        const data = TransactionSchema.parse({
          id: randomUUID(), name: `ลงทุน ${plan.name}`, category: 'ลงทุน', date: input.date,
          amountSatang: -input.amountSatang, investmentPlanId: id,
        });
        await this.assertTotalInRange(userId, id, plan.initialSatang, session, [data]);
        // A contribution must advance the plan version even when its visible fields are unchanged.
        plan.markModified('name');
        await plan.save({ session });
        const transaction = new this.transactionModel({ ...data, userId, sourceKind: 'investment' });
        await transaction.save({ session });
        return {
          plan: { data: InvestmentPlanSchema.parse(plan.toObject()), version: plan.__v },
          transaction: TransactionSchema.parse(transaction.toObject()),
        };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
