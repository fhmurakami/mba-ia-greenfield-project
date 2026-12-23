import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description:
      'Valid, non-revoked refresh token issued by POST /auth/login or POST /auth/refresh.',
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAiLCJqdGkiOiI5YjFkZWI0ZC0zYjdmLTRiYWQtOWJkZC0yYjBkN2IzZGNiNmQifQ.signature',
  })
  @IsString()
  @IsNotEmpty()
  refresh_token: string;
}
