import { ApiProperty } from '@nestjs/swagger';

export class AuthTokensResponseDto {
  @ApiProperty({
    description:
      'Short-lived JWT access token sent in the Authorization Bearer header.',
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAiLCJlbWFpbCI6InVzZXJAZXhhbXBsZS5jb20ifQ.signature',
  })
  access_token: string;

  @ApiProperty({
    description:
      'Refresh token used to obtain a rotated token pair via POST /auth/refresh.',
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAiLCJqdGkiOiI5YjFkZWI0ZC0zYjdmLTRiYWQtOWJkZC0yYjBkN2IzZGNiNmQifQ.signature',
  })
  refresh_token: string;
}
