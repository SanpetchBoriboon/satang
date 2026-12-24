import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { BudgetSchema } from '@expense-planner/shared';
import type { Budget } from '@expense-planner/shared';
import { Model } from 'mongoose';
import { CategoryService } from '../category/category.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

@Injectable()
export class BudgetService implements OnModuleInit {
  constructor(
    @InjectModel('Budget') private readonly budgetModel: Model<Owned<Budget>>,
    private readonly categories: CategoryService,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.budgetModel.init();
  }

  async budgets(userId: string) {
    const records = await this.budgetModel.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return records.map((record) => ({ data: BudgetSchema.parse(record.toObject()), version: record.__v }));
  }

  async createBudget(userId: string, body: unknown) {
    const data = parseInput(body, ['category', 'limitSatang'], BudgetSchema);
    try {
      return await this.writes.run(userId, async (session) => {
        await this.categories.findCategory(userId, data.category, 'expense', null, session);
        const record = new this.budgetModel({ ...data, userId });
        await record.save({ session });
        return { data: BudgetSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async updateBudget(userId: string, category: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, ['category', 'limitSatang'], BudgetSchema);
    if (data.category !== category) throw new BadRequestException('Category cannot be changed');
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.budgetModel.findOne({ userId, category }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        record.set({ limitSatang: data.limitSatang });
        await record.save({ session });
        return { data: BudgetSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async deleteBudget(userId: string, category: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.budgetModel.findOne({ userId, category }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const result = await this.budgetModel.deleteOne({ userId, category, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
