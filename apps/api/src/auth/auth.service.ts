import { ConflictException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { hash, verify } from 'argon2';
import { Model } from 'mongoose';
import { LoginDto, RegisterDto } from './auth.dto';
import { User } from './user.schema';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}
  private dummyHash!: string;

  async onModuleInit() {
    await this.users.init();
    this.dummyHash = await hash('not-a-real-password');
  }

  async register(input: RegisterDto) {
    const passwordHash = await hash(input.password);
    try {
      const user = await this.users.create({ name: input.name, email: input.email, passwordHash });
      return { id: user.id as string, name: user.name, email: user.email };
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
        throw new ConflictException('อีเมลนี้ถูกใช้งานแล้ว');
      }
      throw error;
    }
  }

  async login(input: LoginDto) {
    const user = await this.users.findOne({ email: input.email }).select('+passwordHash').exec();
    const valid = await verify(user?.passwordHash ?? this.dummyHash, input.password);
    if (!user || !valid) {
      throw new UnauthorizedException('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    }
    return { id: user.id as string, name: user.name, email: user.email };
  }

  async findUser(id: string) {
    const user = await this.users.findById(id).exec();
    if (!user) throw new UnauthorizedException();
    return { id: user.id as string, name: user.name, email: user.email };
  }
}
