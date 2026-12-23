import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({
    description: 'Email address for the new account (normalized to lowercase).',
    format: 'email',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    description: 'Account password (between 8 and 128 characters).',
    format: 'password',
    example: 'Str0ngP@ssword!',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
