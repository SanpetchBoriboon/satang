import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  calculateInvestmentSummary, DEFAULT_CATEGORIES, FinanceImportSchema,
} from '@expense-planner/shared';
import type {
  Budget, Category, Debt, FinanceImport, InvestmentPlan, PaymentMethod, PaymentRecord,
  ProfileSettings, RecurringItem, Statement, Transaction,
} from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model, type ClientSession } from 'mongoose';
import { User } from '../../auth/user.schema';
import { FinanceWriteService } from '../common/finance-write.service';
import { assertObjectFields, handleWriteError, type Owned } from '../common/finance-utils';
import { validatePaymentFields } from '../payment-method/payment-method.service';

const fields = {
  categories: ['id', 'name', 'kind', 'parent'],
  paymentMethods: ['id', 'name', 'detail', 'kind', 'bankCode', 'statementDay', 'dueDay', 'paymentDeadlineDay'],
  transactions: ['id', 'name', 'category', 'subcategory', 'date', 'amountSatang', 'investmentPlanId'],
  budgets: ['category', 'limitSatang'],
  recurringItems: ['id', 'name', 'amountSatang', 'cycle', 'category', 'nextDueDate', 'lastPaidDate', 'paymentMethodId', 'autoPay'],
  debts: ['id', 'name', 'kind', 'outstandingSatang', 'totalSatang', 'minPaymentSatang', 'dueDate', 'lastPaidDate', 'category', 'bankCode', 'annualInterestRateBps', 'interestMethod', 'interestCalibration', 'installmentsTotal', 'installmentsPaid'],
  statements: ['id', 'debtId', 'cycleMonth', 'closingDate', 'dueDate', 'balanceSatang', 'minimumPaymentSatang', 'paidSatang'],
  investmentPlans: ['id', 'name', 'goalSatang', 'monthlySatang', 'monthlyDay', 'initialSatang', 'valuations'],
  payments: ['id', 'transactionId', 'sourceId', 'name', 'kind', 'amountSatang', 'paidAt', 'dueDate', 'balanceBeforeSatang', 'interestSatang', 'principalSatang', 'balanceAfterSatang', 'manuallyAdjusted'],
} as const;

function assertFields(value: unknown, allowed: readonly string[]) {
  assertObjectFields(value, allowed);
  for (const item of Object.values(value as Record<string, unknown>)) {
    if (typeof item === 'string' && item.length > 200) throw new BadRequestException('Import field is too long');
  }
}

function parseImport(value: unknown): FinanceImport {
  assertFields(value, [...Object.keys(fields), 'profileSettings']);
  const raw = value as Record<string, unknown>;
  for (const [key, allowed] of Object.entries(fields)) {
    if (!Array.isArray(raw[key])) throw new BadRequestException('Invalid import collection');
    for (const item of raw[key]) {
      assertFields(item, allowed);
      if (key === 'debts' && item.interestCalibration !== undefined) {
        assertFields(item.interestCalibration, ['balanceSatang', 'interestSatang']);
      }
      if (key === 'investmentPlans' && Array.isArray(item.valuations)) {
        for (const valuation of item.valuations) assertFields(valuation, ['date', 'valueSatang']);
      }
    }
  }
  if (raw.profileSettings !== null) assertFields(raw.profileSettings, ['monthlyIncomeSatang']);
  const parsed = FinanceImportSchema.safeParse(value);
  if (!parsed.success) throw new BadRequestException('Invalid import data');
  return parsed.data;
}

function validateRelations(data: FinanceImport) {
  for (const records of [data.categories, data.paymentMethods, data.transactions, data.recurringItems, data.debts, data.statements, data.investmentPlans, data.payments]) {
    if (new Set(records.map((record) => record.id)).size !== records.length) throw new ConflictException('Duplicate import ID');
  }
  const categoryKeys = data.categories.map((category) => category.name.trim().normalize('NFC').toLowerCase());
  if (new Set(categoryKeys).size !== categoryKeys.length) throw new ConflictException('Duplicate category name');
  if (new Set(data.budgets.map((budget) => budget.category)).size !== data.budgets.length) throw new ConflictException('Duplicate budget');
  if (new Set(data.statements.map((statement) => `${statement.debtId}\0${statement.cycleMonth}`)).size !== data.statements.length) {
    throw new ConflictException('Duplicate statement period');
  }
  const categories = new Map(data.categories.map((category) => [category.name, category]));
  const methods = new Set(data.paymentMethods.map((method) => method.id));
  const debts = new Set(data.debts.map((debt) => debt.id));
  const plans = new Set(data.investmentPlans.map((plan) => plan.id));
  for (const method of data.paymentMethods) validatePaymentFields(method);
  for (const category of data.categories) {
    if (!category.parent) continue;
    const parent = categories.get(category.parent);
    if (!parent || parent.parent || parent.kind !== category.kind) throw new ConflictException('Invalid parent category');
  }
  for (const budget of data.budgets) {
    if (categories.get(budget.category)?.kind !== 'expense') throw new ConflictException('Budget category not found');
  }
  for (const item of [...data.recurringItems, ...data.debts]) {
    const category = item.category ? categories.get(item.category) : undefined;
    if (item.category && (!category || category.kind !== 'expense' || category.parent)) throw new ConflictException('Expense category not found');
  }
  for (const item of data.recurringItems) {
    if (item.paymentMethodId && !methods.has(item.paymentMethodId)) throw new ConflictException('Payment method not found');
  }
  for (const statement of data.statements) {
    if (!debts.has(statement.debtId)) throw new ConflictException('Statement debt not found');
  }
  for (const transaction of data.transactions) {
    const category = categories.get(transaction.category);
    const kind = transaction.amountSatang > 0 ? 'income' : 'expense';
    if (!category || category.parent || category.kind !== kind) throw new ConflictException('Transaction category not found');
    if (transaction.subcategory) {
      const subcategory = categories.get(transaction.subcategory);
      if (!subcategory || subcategory.parent !== category.name || subcategory.kind !== kind) {
        throw new ConflictException('Transaction subcategory not found');
      }
    }
    if (transaction.investmentPlanId && !plans.has(transaction.investmentPlanId)) throw new ConflictException('Investment plan not found');
  }
  const transactions = new Map(data.transactions.map((transaction) => [transaction.id, transaction]));
  const linked = new Set<string>();
  for (const payment of data.payments) {
    if (!payment.transactionId) continue;
    const transaction = transactions.get(payment.transactionId);
    if (!transaction || transaction.investmentPlanId || linked.has(payment.transactionId) ||
        transaction.amountSatang !== -payment.amountSatang || transaction.date !== payment.paidAt || transaction.name !== payment.name) {
      throw new ConflictException('Payment transaction does not match');
    }
    linked.add(payment.transactionId);
  }
  for (const plan of data.investmentPlans) {
    try {
      calculateInvestmentSummary(data.transactions.filter((transaction) => transaction.investmentPlanId === plan.id), undefined, plan.initialSatang);
    } catch (error) {
      if (error instanceof RangeError) throw new ConflictException('Invalid investment total');
      throw error;
    }
  }
  return linked;
}

@Injectable()
export class FinanceImportService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel('Category') private readonly categories: Model<Owned<Category>>,
    @InjectModel('PaymentMethod') private readonly methods: Model<Owned<PaymentMethod>>,
    @InjectModel('Transaction') private readonly transactions: Model<Owned<Transaction> & { sourceKind?: 'manual' | 'payment' | 'investment' }>,
    @InjectModel('Budget') private readonly budgets: Model<Owned<Budget>>,
    @InjectModel('ProfileSettings') private readonly settings: Model<Owned<ProfileSettings>>,
    @InjectModel('RecurringItem') private readonly recurring: Model<Owned<RecurringItem>>,
    @InjectModel('Debt') private readonly debts: Model<Owned<Debt>>,
    @InjectModel('Statement') private readonly statements: Model<Owned<Statement>>,
    @InjectModel('InvestmentPlan') private readonly plans: Model<Owned<InvestmentPlan>>,
    @InjectModel('PaymentRecord') private readonly payments: Model<Owned<PaymentRecord>>,
    private readonly writes: FinanceWriteService,
  ) {}

  async status(userId: string) {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException();
    const imported = user.financeImported === true;
    return { imported, needsSetup: !imported && !await this.hasData(userId, null) };
  }

  private async hasData(userId: string, session: ClientSession | null) {
    const checks = [
      () => this.categories.exists({ userId }).session(session), () => this.methods.exists({ userId }).session(session),
      () => this.transactions.exists({ userId }).session(session), () => this.budgets.exists({ userId }).session(session),
      () => this.settings.exists({ userId }).session(session), () => this.recurring.exists({ userId }).session(session),
      () => this.debts.exists({ userId }).session(session), () => this.statements.exists({ userId }).session(session),
      () => this.plans.exists({ userId }).session(session), () => this.payments.exists({ userId }).session(session),
    ];
    for (const check of checks) {
      if (await check()) return true;
    }
    return false;
  }

  private async ensureEmpty(userId: string, session: ClientSession | null) {
    const user = await this.users.findById(userId).session(session);
    if (!user) throw new NotFoundException();
    if (user.financeImported) throw new ConflictException('Finance data was already imported');
    if (await this.hasData(userId, session)) throw new ConflictException('Finance data already exists; import stopped');
  }

  async preview(userId: string, body: unknown) {
    assertFields(body, ['expectedUserId', 'data']);
    const request = body as { expectedUserId?: unknown; data?: unknown };
    if (request.expectedUserId !== userId) throw new ConflictException('Account changed; reload and try again');
    const data = parseImport(request.data);
    validateRelations(data);
    await this.ensureEmpty(userId, null);
    return { counts: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, Array.isArray(value) ? value.length : value === null ? 0 : 1])) };
  }

  async startFresh(userId: string, body: unknown) {
    assertObjectFields(body, ['confirm', 'expectedUserId']);
    const request = body as { confirm?: unknown; expectedUserId?: unknown };
    if (request.confirm !== true) throw new BadRequestException('Starting fresh requires confirmation');
    if (request.expectedUserId !== userId) throw new ConflictException('Account changed; reload and try again');
    this.writes.requireTransactions('Starting fresh');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Starting fresh requires a MongoDB replica set');
        await this.ensureEmpty(userId, session);
        const categories = await this.categories.insertMany(DEFAULT_CATEGORIES.map((category) => ({ ...category, userId })), { session });
        const methods: Omit<PaymentMethod, 'id'>[] = [
          { name: 'เงินสด', kind: 'cash' },
          { name: 'พร้อมเพย์', kind: 'transfer' },
          { name: 'Shopee Pay Later', kind: 'paylater', bankCode: 'SPAYLATER' },
        ];
        await this.methods.insertMany(methods.map((method) => ({ ...method, id: randomUUID(), userId })), { session });
        return { categoriesCreated: categories.length };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async import(userId: string, body: unknown) {
    assertFields(body, ['confirm', 'expectedUserId', 'data']);
    const request = body as { confirm?: unknown; expectedUserId?: unknown; data?: unknown };
    if (request.confirm !== true) throw new BadRequestException('Import confirmation is required');
    if (request.expectedUserId !== userId) throw new ConflictException('Account changed; reload and try again');
    const data = parseImport(request.data);
    const linked = validateRelations(data);
    this.writes.requireTransactions('Finance imports');
    try {
      return await this.writes.run(userId, async (session) => {
        if (!session) throw new ServiceUnavailableException('Finance imports require a MongoDB replica set');
        await this.ensureEmpty(userId, session);
        const owned = <T>(records: T[]) => records.map((record) => ({ ...record, userId }));
        await this.categories.insertMany(owned(data.categories), { session });
        await this.methods.insertMany(owned(data.paymentMethods), { session });
        await this.budgets.insertMany(owned(data.budgets), { session });
        if (data.profileSettings) await new this.settings({ ...data.profileSettings, userId }).save({ session });
        await this.recurring.insertMany(owned(data.recurringItems), { session });
        await this.debts.insertMany(owned(data.debts), { session });
        await this.statements.insertMany(owned(data.statements), { session });
        await this.plans.insertMany(owned(data.investmentPlans), { session });
        await this.transactions.insertMany(data.transactions.map((transaction) => ({
          ...transaction, userId,
          ...(transaction.investmentPlanId ? { sourceKind: 'investment' as const } : linked.has(transaction.id) ? { sourceKind: 'payment' as const } : {}),
        })), { session });
        await this.payments.insertMany(owned(data.payments), { session });
        const updated = await this.users.updateOne({ _id: userId }, { $set: { financeImported: true } }, { session, timestamps: false });
        if (updated.matchedCount !== 1) throw new NotFoundException();
        return { imported: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
