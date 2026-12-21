import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({
    description:
      'Single-use password reset token delivered to the user email address.',
    example: '9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c8b7a6f5e4d3c2b1a0f9e8d',
  })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({
    description: 'New account password (between 8 and 128 characters).',
    format: 'password',
    example: 'NewStr0ngP@ssword!',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  new_password: string;
}
