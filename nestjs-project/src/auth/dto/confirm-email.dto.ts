import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class ConfirmEmailDto {
  @ApiProperty({
    description:
      'Single-use email confirmation token sent to the user email address.',
    example: 'c4f9b2e1a8d74c6391e0f2a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5',
  })
  @IsString()
  @IsNotEmpty()
  token: string;
}
