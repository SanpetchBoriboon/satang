import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { BudgetSchema, CategorySchema, PaymentMethodSchema, ProfileSettingsSchema, THAI_BANKS, TransactionSchema } from '@expense-planner/shared';
import type { Budget, Category, PaymentMethod, ProfileSettings, Transaction } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Error as MongooseError, Model, mongo, Types } from 'mongoose';

type Owned<T> = T & { userId: Types.ObjectId; __v: number };
type Validator<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

function parseInput<T>(body: unknown, fields: readonly string[], schema: Validator<T>, id?: string): T {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid request body');
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => !fields.includes(key))) throw new BadRequestException('Unknown field');
  if (Object.values(input).some((value) => typeof value === 'string' && value.length > 200)) {
    throw new BadRequestException('Field is too long');
  }
  const parsed = schema.safeParse(id === undefined ? input : { ...input, id });
  if (!parsed.success) throw new BadRequestException('Invalid finance data');
  return parsed.data;
}

function expectedVersion(value: string | undefined): number {
  if (!value || !/^"(0|[1-9]\d*)"$/.test(value)) throw new BadRequestException('If-Match must contain a quoted version');
  const version = Number(value.slice(1, -1));
  if (!Number.isSafeInteger(version)) throw new BadRequestException('Invalid version');
  return version;
}

function validatePaymentFields(data: PaymentMethod): void {
  for (const value of [data.name, data.detail, data.bankCode ?? '']) {
    if ((value.match(/\p{Decimal_Number}/gu) ?? []).length > 4 || /cvv|cvc|security code|รหัสหลังบัตร/i.test(value)) {
      throw new BadRequestException('Payment method must not contain full numbers or security codes');
    }
  }
}

function handleWriteError(error: unknown): never {
  if (error instanceof mongo.MongoServerError && error.code === 11000) throw new ConflictException('Record already exists');
  if (error instanceof MongooseError.VersionError) throw new ConflictException('Record changed; reload and try again');
  if (error instanceof MongooseError.ValidationError) throw new BadRequestException('Invalid finance data');
  throw error;
}

@Injectable()
export class FinanceService implements OnModuleInit {
  constructor(
    @InjectModel('Category') private readonly categoryModel: Model<Owned<Category>>,
    @InjectModel('PaymentMethod') private readonly paymentModel: Model<Owned<PaymentMethod>>,
    @InjectModel('Transaction') private readonly transactionModel: Model<Owned<Transaction>>,
    @InjectModel('RecurringItem') private readonly recurringModel: Model<{ userId: Types.ObjectId; paymentMethodId?: string }>,
    @InjectModel('Budget') private readonly budgetModel: Model<Owned<Budget>>,
    @InjectModel('ProfileSettings') private readonly profileModel: Model<Owned<ProfileSettings>>,
  ) {}

  async onModuleInit() {
    await Promise.all([this.categoryModel.init(), this.paymentModel.init(), this.transactionModel.init(), this.budgetModel.init(), this.profileModel.init()]);
  }

  banks() {
    return THAI_BANKS;
  }

  async categories(userId: string) {
    const records = await this.categoryModel.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return records.map((record) => CategorySchema.parse(record.toObject()));
  }

  async createCategory(userId: string, body: unknown) {
    const data = parseInput(body, ['name', 'kind', 'parent'], CategorySchema, randomUUID());
    if (data.parent) {
      const parent = await this.categoryModel.findOne({ userId, name: data.parent, kind: data.kind, parent: { $exists: false } });
      if (!parent) throw new BadRequestException('Parent category not found');
    }
    try {
      const record = await this.categoryModel.create({ ...data, userId });
      return CategorySchema.parse(record.toObject());
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async paymentMethods(userId: string) {
    const records = await this.paymentModel.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return records.map((record) => ({ data: PaymentMethodSchema.parse(record.toObject()), version: record.__v }));
  }

  async createPaymentMethod(userId: string, body: unknown) {
    const data = parseInput(body, ['name', 'detail', 'kind', 'bankCode'], PaymentMethodSchema, randomUUID());
    validatePaymentFields(data);
    try {
      const record = await this.paymentModel.create({ ...data, userId });
      return { data: PaymentMethodSchema.parse(record.toObject()), version: record.__v };
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async updatePaymentMethod(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, ['name', 'detail', 'kind', 'bankCode'], PaymentMethodSchema, id);
    validatePaymentFields(data);
    const record = await this.paymentModel.findOne({ userId, id });
    if (!record) throw new NotFoundException();
    if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
    record.set({ name: data.name, detail: data.detail, kind: data.kind, bankCode: data.bankCode });
    try {
      await record.save();
      return { data: PaymentMethodSchema.parse(record.toObject()), version: record.__v };
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async deletePaymentMethod(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    const record = await this.paymentModel.findOne({ userId, id });
    if (!record) throw new NotFoundException();
    if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
    if (await this.recurringModel.exists({ userId, paymentMethodId: id })) {
      throw new ConflictException('Payment method is used by a recurring item');
    }
    const result = await this.paymentModel.deleteOne({ userId, id, __v: version });
    if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
    return { ok: true };
  }

  async transactions(userId: string) {
    const records = await this.transactionModel.find({ userId }).sort({ date: -1, _id: -1 });
    return records.map((record) => TransactionSchema.parse(record.toObject()));
  }

  async createTransaction(userId: string, body: unknown) {
    const data = parseInput(body, ['name', 'category', 'subcategory', 'date', 'amountSatang'], TransactionSchema, randomUUID());
    const kind = data.amountSatang > 0 ? 'income' : 'expense';
    const category = await this.categoryModel.findOne({ userId, name: data.category, kind, parent: { $exists: false } });
    if (!category) throw new BadRequestException('Category not found');
    if (data.subcategory && !await this.categoryModel.exists({ userId, name: data.subcategory, kind, parent: category.name })) {
      throw new BadRequestException('Subcategory not found');
    }
    try {
      const record = await this.transactionModel.create({ ...data, userId });
      return TransactionSchema.parse(record.toObject());
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async budgets(userId: string) {
    const records = await this.budgetModel.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return records.map((record) => ({ data: BudgetSchema.parse(record.toObject()), version: record.__v }));
  }

  async createBudget(userId: string, body: unknown) {
    const data = parseInput(body, ['category', 'limitSatang'], BudgetSchema);
    if (!await this.categoryModel.exists({ userId, name: data.category, kind: 'expense' })) {
      throw new BadRequestException('Expense category not found');
    }
    try {
      const record = await this.budgetModel.create({ ...data, userId });
      return { data: BudgetSchema.parse(record.toObject()), version: record.__v };
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async updateBudget(userId: string, category: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, ['category', 'limitSatang'], BudgetSchema);
    if (data.category !== category) throw new BadRequestException('Category cannot be changed');
    const record = await this.budgetModel.findOne({ userId, category });
    if (!record) throw new NotFoundException();
    if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
    record.set({ limitSatang: data.limitSatang });
    try {
      await record.save();
      return { data: BudgetSchema.parse(record.toObject()), version: record.__v };
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async deleteBudget(userId: string, category: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    const record = await this.budgetModel.findOne({ userId, category });
    if (!record) throw new NotFoundException();
    if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
    const result = await this.budgetModel.deleteOne({ userId, category, __v: version });
    if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
    return { ok: true };
  }

  async profileSettings(userId: string) {
    const record = await this.profileModel.findOne({ userId });
    return record ? { data: ProfileSettingsSchema.parse(record.toObject()), version: record.__v } : { data: null, version: null };
  }

  async createProfileSettings(userId: string, body: unknown) {
    const data = parseInput(body, ['monthlyIncomeSatang'], ProfileSettingsSchema);
    try {
      const record = await this.profileModel.create({ ...data, userId });
      return { data: ProfileSettingsSchema.parse(record.toObject()), version: record.__v };
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async updateProfileSettings(userId: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, ['monthlyIncomeSatang'], ProfileSettingsSchema);
    const record = await this.profileModel.findOne({ userId });
    if (!record) throw new NotFoundException();
    if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
    record.set({ monthlyIncomeSatang: data.monthlyIncomeSatang });
    try {
      await record.save();
      return { data: ProfileSettingsSchema.parse(record.toObject()), version: record.__v };
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
