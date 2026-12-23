import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    description: 'Registered email address of the user.',
    format: 'email',
    example: 'user@example.com',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    description: 'Account password.',
    format: 'password',
    example: 'Str0ngP@ssword!',
  })
  @IsString()
  @IsNotEmpty()
  password: string;
}
