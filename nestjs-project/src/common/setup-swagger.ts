import { type INestApplication } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import swaggerConfig from '../config/swagger.config';
import { ErrorResponseDto } from './dto/error-response.dto';

export function buildOpenApiDocument<TServer = unknown>(
  app: INestApplication<TServer>,
): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('StreamTube API')
    .setDescription(
      'REST API for the StreamTube video-sharing platform. Protected routes require a Bearer JWT access token issued by POST /auth/login or POST /auth/refresh. Error responses follow the standardized { statusCode, error, message } contract.',
    )
    .setVersion('1.0')
    .addServer('http://localhost:3000', 'Local development server')
    .addTag(
      'Auth',
      'User registration, email confirmation, JWT authentication, refresh token rotation, and password recovery.',
    )
    .addTag('Health', 'Service availability and liveness checks.')
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description:
        'JWT access token returned by POST /auth/login or POST /auth/refresh.',
    })
    .addSecurityRequirements('bearer')
    .build();

  return SwaggerModule.createDocument(app, config, {
    extraModels: [ErrorResponseDto],
  });
}

export function setupSwagger<TServer = unknown>(
  app: INestApplication<TServer>,
): void {
  const config = app.get<ConfigType<typeof swaggerConfig>>(swaggerConfig.KEY);

  if (!config.enabled) {
    return;
  }

  SwaggerModule.setup(config.path, app, () => buildOpenApiDocument(app), {
    swaggerOptions: {
      persistAuthorization: true,
    },
    customSiteTitle: 'StreamTube API Docs',
  });
}
