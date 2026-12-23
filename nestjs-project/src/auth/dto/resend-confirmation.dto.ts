import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class ResendConfirmationDto {
  @ApiProperty({
    description:
      'Email address of the unconfirmed account to receive a new confirmation link.',
    format: 'email',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;
}
