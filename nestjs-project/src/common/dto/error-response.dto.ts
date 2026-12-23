import { ApiProperty } from '@nestjs/swagger';

export class ErrorResponseDto {
  @ApiProperty({
    description: 'HTTP status code corresponding to the error.',
    example: 400,
  })
  statusCode: number;

  @ApiProperty({
    description:
      'Machine-readable error code in UPPER_SNAKE_CASE (e.g., VALIDATION_ERROR, INVALID_CREDENTIALS) or standard HTTP error phrase.',
    example: 'VALIDATION_ERROR',
  })
  error: string;

  @ApiProperty({
    description:
      'Human-readable error detail, or list of field validation errors when error is VALIDATION_ERROR.',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: ['email must be an email'],
  })
  message: string | string[];
}
