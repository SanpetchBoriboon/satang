import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true, maxlength: 254 })
  email!: string;

  /** ไม่มี = บัญชีที่สมัครด้วย Google และเข้าด้วยรหัสผ่านไม่ได้ */
  @Prop({ select: false })
  passwordHash?: string;

  @Prop({ unique: true, sparse: true, select: false })
  firebaseUid?: string;

  @Prop({ default: false })
  financeImported!: boolean;
}

export const UserSchema = SchemaFactory.createForClass(User);
