import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiSecurity,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { AuthTokensResponseDto } from './dto/auth-tokens-response.dto';
import { AuthUserResponseDto } from './dto/auth-user-response.dto';
import { ConfirmEmailDto } from './dto/confirm-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendConfirmationDto } from './dto/resend-confirmation.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

const EXAMPLE_USER = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'user@example.com',
};

const EXAMPLE_TOKENS = {
  access_token:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAiLCJlbWFpbCI6InVzZXJAZXhhbXBsZS5jb20ifQ.signature',
  refresh_token:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1NTBlODQwMC1lMjliLTQxZDQtYTcxNi00NDY2NTU0NDAwMDAiLCJqdGkiOiI5YjFkZWI0ZC0zYjdmLTRiYWQtOWJkZC0yYjBkN2IzZGNiNmQifQ.signature',
};

const EXAMPLE_RATE_LIMIT_ERROR = {
  statusCode: 429,
  error: 'Too Many Requests',
  message: 'ThrottlerException: Too Many Requests',
};

const EXAMPLE_MISSING_BEARER_ERROR = {
  statusCode: 401,
  error: 'Unauthorized',
  message: 'Missing authentication token',
};

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @ApiSecurity({})
  @Post('register')
  @ApiOperation({
    summary: 'Register a new user account',
    description:
      'Creates a new user account in unconfirmed state and sends an email confirmation link.',
  })
  @ApiBody({
    type: RegisterDto,
    description: 'Credentials for creating the new user account.',
  })
  @ApiCreatedResponse({
    description:
      'User account created successfully; confirmation email dispatched.',
    type: AuthUserResponseDto,
    example: EXAMPLE_USER,
  })
  @ApiBadRequestResponse({
    description: 'Request payload failed input validation.',
    type: ErrorResponseDto,
    example: {
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: [
        'email must be an email',
        'password must be longer than or equal to 8 characters',
      ],
    },
  })
  @ApiConflictResponse({
    description: 'An account with the provided email already exists.',
    type: ErrorResponseDto,
    example: {
      statusCode: 409,
      error: 'EMAIL_ALREADY_EXISTS',
      message: 'Email is already registered',
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  register(@Body() dto: RegisterDto): Promise<AuthUserResponseDto> {
    return this.authService.register(dto);
  }

  @Public()
  @ApiSecurity({})
  @Get('confirm-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Confirm user email address with token',
    description:
      'Validates and consumes the single-use email confirmation token delivered during registration.',
  })
  @ApiQuery({
    name: 'token',
    required: true,
    type: String,
    description:
      'Single-use email confirmation token sent to the user email address.',
    example: 'c4f9b2e1a8d74c6391e0f2a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5',
  })
  @ApiNoContentResponse({ description: 'Email confirmed successfully.' })
  @ApiBadRequestResponse({
    description: 'Query parameters failed input validation.',
    type: ErrorResponseDto,
    example: {
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['token should not be empty'],
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Confirmation token is invalid, already used, or expired.',
    type: ErrorResponseDto,
    examples: {
      invalidToken: {
        summary: 'Invalid or already used token',
        value: {
          statusCode: 401,
          error: 'INVALID_TOKEN',
          message: 'Invalid or already used token',
        },
      },
      tokenExpired: {
        summary: 'Expired confirmation token',
        value: {
          statusCode: 401,
          error: 'TOKEN_EXPIRED',
          message: 'Token has expired',
        },
      },
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  async confirmEmail(@Query() dto: ConfirmEmailDto): Promise<void> {
    await this.authService.confirm(dto.token);
  }

  @Public()
  @ApiSecurity({})
  @Post('resend-confirmation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Resend email confirmation link',
    description:
      'Issues a fresh confirmation token for an unconfirmed account. Always returns 204 to prevent account enumeration.',
  })
  @ApiBody({
    type: ResendConfirmationDto,
    description: 'Email address of the unconfirmed account.',
  })
  @ApiNoContentResponse({
    description: 'Confirmation request processed (non-enumerating).',
  })
  @ApiBadRequestResponse({
    description: 'Request payload failed input validation.',
    type: ErrorResponseDto,
    example: {
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['email must be an email'],
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  async resendConfirmation(@Body() dto: ResendConfirmationDto): Promise<void> {
    await this.authService.resendConfirmation(dto.email);
  }

  @Public()
  @ApiSecurity({})
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Authenticate user and issue token pair',
    description:
      'Verifies user credentials for a confirmed account and issues a JWT access token and refresh token pair.',
  })
  @ApiBody({
    type: LoginDto,
    description: 'Email and password credentials for authentication.',
  })
  @ApiOkResponse({
    description: 'Authentication succeeded; access and refresh tokens issued.',
    type: AuthTokensResponseDto,
    example: EXAMPLE_TOKENS,
  })
  @ApiBadRequestResponse({
    description: 'Request payload failed input validation.',
    type: ErrorResponseDto,
    example: {
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['email must be an email', 'password should not be empty'],
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Email or password is incorrect.',
    type: ErrorResponseDto,
    example: {
      statusCode: 401,
      error: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    },
  })
  @ApiForbiddenResponse({
    description: 'Account email address has not been confirmed yet.',
    type: ErrorResponseDto,
    example: {
      statusCode: 403,
      error: 'EMAIL_NOT_CONFIRMED',
      message: 'Email not confirmed',
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  login(@Body() dto: LoginDto): Promise<AuthTokensResponseDto> {
    return this.authService.login(dto);
  }

  @Public()
  @ApiSecurity({})
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate refresh token and issue new token pair',
    description:
      'Validates and revokes the provided refresh token, issuing a new access and refresh token pair. Reusing a revoked token revokes all active sessions for the user.',
  })
  @ApiBody({
    type: RefreshTokenDto,
    description: 'Current refresh token to rotate.',
  })
  @ApiOkResponse({
    description: 'Refresh token rotated; new token pair issued.',
    type: AuthTokensResponseDto,
    example: EXAMPLE_TOKENS,
  })
  @ApiBadRequestResponse({
    description: 'Request payload failed input validation.',
    type: ErrorResponseDto,
    example: {
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['refresh_token should not be empty'],
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Refresh token is invalid, expired, or has been reused.',
    type: ErrorResponseDto,
    examples: {
      invalidToken: {
        summary: 'Invalid or already used refresh token',
        value: {
          statusCode: 401,
          error: 'INVALID_TOKEN',
          message: 'Invalid or already used token',
        },
      },
      tokenExpired: {
        summary: 'Expired refresh token',
        value: {
          statusCode: 401,
          error: 'TOKEN_EXPIRED',
          message: 'Token has expired',
        },
      },
      tokenReuseDetected: {
        summary: 'Revoked refresh token reuse detected',
        value: {
          statusCode: 401,
          error: 'TOKEN_REUSE_DETECTED',
          message: 'Token reuse detected — all sessions revoked',
        },
      },
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  refresh(@Body() dto: RefreshTokenDto): Promise<AuthTokensResponseDto> {
    return this.authService.refresh(dto.refresh_token);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Revoke all refresh tokens for current user',
    description:
      'Revokes every active refresh token belonging to the authenticated user.',
  })
  @ApiNoContentResponse({
    description: 'All refresh tokens revoked; user logged out.',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid, or expired Bearer access token.',
    type: ErrorResponseDto,
    example: EXAMPLE_MISSING_BEARER_ERROR,
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  async logout(@CurrentUser('sub') userId: string): Promise<void> {
    await this.authService.logout(userId);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get authenticated user profile',
    description:
      'Returns the identifier and email of the currently authenticated user from the verified Bearer JWT access token.',
  })
  @ApiOkResponse({
    description: 'Authenticated user profile returned.',
    type: AuthUserResponseDto,
    example: EXAMPLE_USER,
  })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid, or expired Bearer access token.',
    type: ErrorResponseDto,
    example: EXAMPLE_MISSING_BEARER_ERROR,
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  me(@CurrentUser() user: { sub: string; email: string }): AuthUserResponseDto {
    return { id: user.sub, email: user.email };
  }

  @Public()
  @ApiSecurity({})
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Request password reset email',
    description:
      'Generates a single-use password reset token and emails a reset link if the account exists. Always returns 204 to prevent account enumeration.',
  })
  @ApiBody({
    type: ForgotPasswordDto,
    description: 'Email address of the account requesting password recovery.',
  })
  @ApiNoContentResponse({
    description: 'Password reset request processed (non-enumerating).',
  })
  @ApiBadRequestResponse({
    description: 'Request payload failed input validation.',
    type: ErrorResponseDto,
    example: {
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: ['email must be an email'],
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.authService.forgotPassword(dto.email);
  }

  @Public()
  @ApiSecurity({})
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Reset password using reset token',
    description:
      'Validates and consumes the single-use password reset token, updates the user password, and revokes all active refresh tokens.',
  })
  @ApiBody({
    type: ResetPasswordDto,
    description: 'Password reset token and new account password.',
  })
  @ApiNoContentResponse({
    description: 'Password updated and existing sessions revoked.',
  })
  @ApiBadRequestResponse({
    description: 'Request payload failed input validation.',
    type: ErrorResponseDto,
    example: {
      statusCode: 400,
      error: 'VALIDATION_ERROR',
      message: [
        'token should not be empty',
        'new_password must be longer than or equal to 8 characters',
      ],
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Password reset token is invalid, already used, or expired.',
    type: ErrorResponseDto,
    examples: {
      invalidToken: {
        summary: 'Invalid or already used reset token',
        value: {
          statusCode: 401,
          error: 'INVALID_TOKEN',
          message: 'Invalid or already used token',
        },
      },
      tokenExpired: {
        summary: 'Expired password reset token',
        value: {
          statusCode: 401,
          error: 'TOKEN_EXPIRED',
          message: 'Token has expired',
        },
      },
    },
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded for authentication endpoints.',
    type: ErrorResponseDto,
    example: EXAMPLE_RATE_LIMIT_ERROR,
  })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.authService.resetPassword(dto.token, dto.new_password);
  }
}
