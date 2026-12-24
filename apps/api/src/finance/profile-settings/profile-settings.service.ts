import { ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ProfileSettingsSchema } from '@expense-planner/shared';
import type { ProfileSettings } from '@expense-planner/shared';
import { Model } from 'mongoose';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

@Injectable()
export class ProfileSettingsService implements OnModuleInit {
  constructor(
    @InjectModel('ProfileSettings') private readonly profileModel: Model<Owned<ProfileSettings>>,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.profileModel.init();
  }

  async profileSettings(userId: string) {
    const record = await this.profileModel.findOne({ userId });
    return record ? { data: ProfileSettingsSchema.parse(record.toObject()), version: record.__v } : { data: null, version: null };
  }

  async createProfileSettings(userId: string, body: unknown) {
    const data = parseInput(body, ['monthlyIncomeSatang'], ProfileSettingsSchema);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = new this.profileModel({ ...data, userId });
        await record.save({ session });
        return { data: ProfileSettingsSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async updateProfileSettings(userId: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, ['monthlyIncomeSatang'], ProfileSettingsSchema);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.profileModel.findOne({ userId }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        record.set({ monthlyIncomeSatang: data.monthlyIncomeSatang });
        await record.save({ session });
        return { data: ProfileSettingsSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
