import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CategorySchema, FALLBACK_CATEGORY, SYSTEM_CATEGORY_NAMES } from '@expense-planner/shared';
import type { Budget, BudgetCycle, Category, Debt, RecurringItem, Transaction } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model, type ClientSession } from 'mongoose';
import { budgetScope, todayISO } from '../budget-cycle/budget-cycle.service';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, versionedView, type Owned } from '../common/finance-utils';

@Injectable()
export class CategoryService implements OnModuleInit {
  constructor(
    @InjectModel('Category') private readonly categoryModel: Model<Owned<Category>>,
    @InjectModel('Transaction') private readonly transactionModel: Model<Owned<Transaction>>,
    @InjectModel('RecurringItem') private readonly recurringModel: Model<Owned<RecurringItem>>,
    @InjectModel('Debt') private readonly debtModel: Model<Owned<Debt>>,
    @InjectModel('Budget') private readonly budgetModel: Model<Owned<Budget>>,
    private readonly writes: FinanceWriteService,
    @InjectModel('BudgetCycle') private readonly cycles: Model<Owned<BudgetCycle>>,
  ) {}

  async onModuleInit() {
    await this.categoryModel.init();
  }

  async findCategory(userId: string, name: string, kind: Category['kind'], parent: string | null | undefined, session: ClientSession | null) {
    const category = await this.categoryModel.findOne({
      userId, name, kind, ...(parent === null ? {} : { parent: parent === undefined ? { $exists: false } : parent }),
    }).session(session);
    if (!category) throw new BadRequestException(typeof parent === 'string' ? 'Subcategory not found' : 'Category not found');
    return category;
  }

  /** หมวดของหนี้/รายการประจำ — หมวดย่อยต้องอยู่ใต้หมวดหลักที่เลือกเท่านั้น */
  async validateExpense(userId: string, { category, subcategory }: { category?: string; subcategory?: string }, session: ClientSession | null) {
    if (subcategory && !category) throw new BadRequestException('Subcategory not found');
    if (category) await this.findCategory(userId, category, 'expense', undefined, session);
    if (subcategory) await this.findCategory(userId, subcategory, 'expense', category, session);
  }

  private async categoryIsReferenced(userId: string, name: string, session: ClientSession) {
    if (await this.categoryModel.exists({ userId, parent: name }).session(session)) return true;
    if (await this.transactionModel.exists({ userId, $or: [{ category: name }, { subcategory: name }] }).session(session)) return true;
    // Only the current period blocks changes; otherwise any past budget would pin a category forever.
    const periodStart = await budgetScope(this.cycles, userId, todayISO(), session);
    if (await this.budgetModel.exists({ userId, periodStart, category: name }).session(session)) return true;
    if (await this.recurringModel.exists({ userId, $or: [{ category: name }, { subcategory: name }] }).session(session)) return true;
    return Boolean(await this.debtModel.exists({ userId, $or: [{ category: name }, { subcategory: name }] }).session(session));
  }

  /** รายการ รายจ่ายประจำ และหนี้ เก็บชื่อหมวดเป็นข้อความ */
  private get namedRecords() {
    return [this.transactionModel, this.recurringModel, this.debtModel] as unknown as Model<Owned<{ category?: string; subcategory?: string }>>[];
  }

  /** ทีละเอกสารเพราะ schema การเงินบังคับ save() เพื่อ validate; save ยังขยับ __v ให้ฟอร์มที่เปิดค้างไว้ต้องโหลดใหม่ */
  private async rewrite<T>(model: Model<T>, filter: object, changes: object, session: ClientSession) {
    for (const record of await model.find(filter).session(session)) {
      record.set(changes);
      await record.save({ session });
    }
  }

  private async renameReferences(userId: string, from: string, to: string, session: ClientSession) {
    await this.rewrite(this.categoryModel, { userId, parent: from }, { parent: to }, session);
    for (const model of this.namedRecords) {
      await this.rewrite(model, { userId, category: from }, { category: to }, session);
      await this.rewrite(model, { userId, subcategory: from }, { subcategory: to }, session);
    }
    // No category is called `to` yet, so any budget still using it is left over from a deleted one.
    await this.budgetModel.deleteMany({ userId, category: to }, { session });
    await this.rewrite(this.budgetModel, { userId, category: from }, { category: to }, session);
  }

  /** หมวดย่อย: รายการยังอยู่ใต้หมวดหลักเดิม / หมวดหลัก: ย้ายไปหมวด "อื่น ๆ" */
  private async releaseReferences(userId: string, record: Category, session: ClientSession) {
    if (record.parent) {
      for (const model of this.namedRecords) {
        await this.rewrite(model, { userId, subcategory: record.name }, { subcategory: undefined }, session);
      }
      return;
    }
    const fallback = FALLBACK_CATEGORY[record.kind];
    for (const model of this.namedRecords) {
      if (!(await model.exists({ userId, category: record.name }).session(session))) continue;
      if (!(await this.categoryModel.exists({ userId, name: fallback }).session(session))) {
        await new this.categoryModel({ id: randomUUID(), userId, name: fallback, kind: record.kind }).save({ session });
      }
      await this.rewrite(model, { userId, category: record.name }, { category: fallback, subcategory: undefined }, session);
    }
  }

  async categories(userId: string, withVersion: unknown) {
    const versioned = versionedView(withVersion);
    const records = await this.categoryModel.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return records.map((record) => {
      const data = CategorySchema.parse(record.toObject());
      return versioned ? { data, version: record.__v } : data;
    });
  }

  async createCategory(userId: string, body: unknown) {
    const data = parseInput(body, ['name', 'kind', 'parent'], CategorySchema, randomUUID());
    try {
      return await this.writes.run(userId, async (session) => {
        if (data.parent) await this.findCategory(userId, data.parent, data.kind, undefined, session);
        const record = new this.categoryModel({ ...data, userId });
        await record.save({ session });
        return CategorySchema.parse(record.toObject());
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async category(userId: string, id: string) {
    const record = await this.categoryModel.findOne({ userId, id });
    if (!record) throw new NotFoundException();
    return { data: CategorySchema.parse(record.toObject()), version: record.__v };
  }

  async updateCategory(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, ['name', 'kind', 'parent'], CategorySchema, id);
    this.writes.requireTransactions('Category changes');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Category changes require a MongoDB replica set');
        const record = await this.categoryModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        if (record.name !== data.name || record.kind !== data.kind || record.parent !== data.parent) {
          if (SYSTEM_CATEGORY_NAMES.includes(record.name)) throw new ConflictException('System category cannot be changed');
          // A rename follows its records; moving to another kind or parent would change what they mean.
          if ((record.kind !== data.kind || record.parent !== data.parent) && await this.categoryIsReferenced(userId, record.name, session)) {
            throw new ConflictException('Category is in use');
          }
          if (data.parent) {
            const parent = await this.findCategory(userId, data.parent, data.kind, undefined, session);
            if (parent.id === id) throw new BadRequestException('A category cannot be its own parent');
          }
          const previousName = record.name;
          record.set({ name: data.name, kind: data.kind, parent: data.parent });
          await record.save({ session });
          if (previousName !== record.name) await this.renameReferences(userId, previousName, record.name, session);
        }
        return { data: CategorySchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async deleteCategory(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    this.writes.requireTransactions('Category changes');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Category changes require a MongoDB replica set');
        const record = await this.categoryModel.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        if (SYSTEM_CATEGORY_NAMES.includes(record.name)) throw new ConflictException('System category cannot be changed');
        const subs = await this.categoryModel.find({ userId, parent: record.name }).session(session);
        for (const sub of subs) await this.releaseReferences(userId, sub, session);
        await this.releaseReferences(userId, record, session);
        const names = [record.name, ...subs.map((sub) => sub.name)];
        await this.budgetModel.deleteMany({ userId, category: { $in: names } }, { session });
        await this.categoryModel.deleteMany({ userId, parent: record.name }, { session });
        const result = await this.categoryModel.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
