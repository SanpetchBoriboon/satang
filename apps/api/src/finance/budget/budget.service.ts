import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { BudgetSchema, subBudgetCap } from '@expense-planner/shared';
import type { Budget, Category } from '@expense-planner/shared';
import { Model, type ClientSession } from 'mongoose';
import { CategoryService } from '../category/category.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

@Injectable()
export class BudgetService implements OnModuleInit {
  constructor(
    @InjectModel('Budget') private readonly budgetModel: Model<Owned<Budget>>,
    @InjectModel('Category') private readonly categoryModel: Model<Owned<Category>>,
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

  private async validateLimit(userId: string, data: Budget, session: ClientSession | null) {
    const category = await this.categories.findCategory(userId, data.category, 'expense', null, session);
    const related = await this.categoryModel.find({
      userId, parent: category.parent ?? category.name, name: { $ne: category.name },
    }).session(session);
    const budgets = await this.budgetModel.find({ userId, category: { $in: related.map((item) => item.name) } }).session(session);
    const limits = budgets.map((budget) => budget.limitSatang);
    if (category.parent) {
      const parent = await this.budgetModel.findOne({ userId, category: category.parent }).session(session);
      const cap = subBudgetCap(parent?.limitSatang, limits);
      if (cap !== null && data.limitSatang > cap) throw new BadRequestException('Subcategory budgets exceed the parent budget');
    } else if (limits.reduce((sum, limit) => sum + BigInt(limit), 0n) > BigInt(data.limitSatang)) {
      throw new BadRequestException('Budget is below its subcategory budgets');
    }
  }

  async createBudget(userId: string, body: unknown) {
    const data = parseInput(body, ['category', 'limitSatang'], BudgetSchema);
    try {
      return await this.writes.run(userId, async (session) => {
        await this.validateLimit(userId, data, session);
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
        await this.validateLimit(userId, data, session);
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
