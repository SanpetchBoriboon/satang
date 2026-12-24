import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(1, 128)
  password!: string;
}

export class GoogleLoginDto {
  @IsString()
  @Length(1, 8192)
  idToken!: string;

  /** รหัสผ่านเดิม — ใช้เฉพาะตอนเชื่อม Google กับบัญชีที่มีอยู่แล้ว */
  @IsOptional()
  @IsString()
  @Length(1, 128)
  password?: string;
}

export class RegisterDto extends LoginDto {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 100)
  name!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  declare password: string;
}
