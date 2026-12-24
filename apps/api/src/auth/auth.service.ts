import { ConflictException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { hash, verify } from 'argon2';
import { Model } from 'mongoose';
import { GoogleLoginDto, LoginDto, RegisterDto } from './auth.dto';
import { verifyGoogleToken } from './google-token';
import { User } from './user.schema';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly config: ConfigService,
  ) {}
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
    // An account without a password must never match the placeholder hash.
    if (!user?.passwordHash || !valid) {
      throw new UnauthorizedException('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    }
    return { id: user.id as string, name: user.name, email: user.email };
  }

  async loginWithGoogle({ idToken, password }: GoogleLoginDto) {
    const google = await verifyGoogleToken(
      idToken, this.config.get<string>('FIREBASE_PROJECT_ID'), this.config.get('NODE_ENV') === 'production',
    );
    const linked = await this.users.findOne({ firebaseUid: google.uid }).exec();
    if (linked) return { id: linked.id as string, name: linked.name, email: linked.email };

    if (await this.users.exists({ email: google.email })) {
      // Emails of password accounts are not verified, so ownership must be proven before linking.
      if (!password) throw new ConflictException({ code: 'LINK_REQUIRED', message: 'อีเมลนี้มีบัญชีอยู่แล้ว ใส่รหัสผ่านเดิมเพื่อเชื่อมกับ Google' });
      const user = await this.login({ email: google.email, password });
      const result = await this.users.updateOne({ _id: user.id, firebaseUid: { $exists: false } }, { $set: { firebaseUid: google.uid } });
      if (result.matchedCount !== 1) throw new ConflictException('บัญชีนี้เชื่อมกับ Google อื่นอยู่แล้ว');
      return user;
    }

    try {
      const user = await this.users.create({ name: google.name, email: google.email, firebaseUid: google.uid });
      return { id: user.id as string, name: user.name, email: user.email };
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
        throw new ConflictException('บัญชีนี้เพิ่งถูกสร้าง กรุณาลองเข้าสู่ระบบอีกครั้ง');
      }
      throw error;
    }
  }

  async findUser(id: string) {
    const user = await this.users.findById(id).exec();
    if (!user) throw new UnauthorizedException();
    return { id: user.id as string, name: user.name, email: user.email };
  }
}
