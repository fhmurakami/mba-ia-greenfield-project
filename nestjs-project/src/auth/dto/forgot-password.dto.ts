import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({
    description:
      'Email address associated with the account requesting a password reset.',
    format: 'email',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;
}
