import { type INestApplication } from '@nestjs/common';
import { type OpenAPIObject } from '@nestjs/swagger';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';

describe('OpenAPI / Swagger (e2e)', () => {
  describe('when enabled (default in test environment)', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleFixture.createNestApplication();
      configureApp(app);
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /docs should return 200 with Swagger UI HTML using local static assets', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs')
        .expect(200);

      expect(response.headers['content-type']).toMatch(/text\/html/);
      expect(response.text).toContain('StreamTube API Docs');
      expect(response.text).not.toMatch(
        /unpkg\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/i,
      );
    });

    it('GET /docs-json should return 200 with OpenAPI 3.0 spec, Bearer security, and class-validator DTO constraints', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs-json')
        .expect(200);

      expect(response.headers['content-type']).toMatch(/application\/json/);

      const doc = response.body as OpenAPIObject;
      expect(doc.openapi).toMatch(/^3\.0\./);
      expect(doc.info.title).toBe('StreamTube API');
      expect(doc.info.description?.trim().length).toBeGreaterThan(0);
      expect(doc.servers?.length).toBeGreaterThan(0);
      expect(doc.tags).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: 'Auth',
            description: expect.stringMatching(/\S/),
          }),
          expect.objectContaining({
            name: 'Health',
            description: expect.stringMatching(/\S/),
          }),
        ]),
      );
      expect(doc.components?.securitySchemes?.bearer).toMatchObject({
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      });

      expect(doc.paths['/auth/register']?.post).toBeDefined();
      expect(doc.paths['/auth/login']?.post).toBeDefined();
      expect(doc.paths['/auth/me']?.get).toBeDefined();
      expect(doc.paths['/auth/logout']?.post).toBeDefined();

      expect(doc.paths['/auth/login']?.post?.security).toEqual([{}]);
      expect(doc.paths['/auth/me']?.get?.security).toEqual([{ bearer: [] }]);

      const schemas = doc.components?.schemas as Record<
        string,
        { properties?: Record<string, Record<string, unknown>> }
      >;
      expect(schemas.AuthUserResponseDto).toBeDefined();
      expect(schemas.AuthTokensResponseDto).toBeDefined();
      expect(schemas.ErrorResponseDto).toBeDefined();
      expect(schemas.RegisterDto?.properties?.password).toMatchObject({
        type: 'string',
        format: 'password',
        minLength: 8,
        maxLength: 128,
      });
      expect(schemas.AuthUserResponseDto?.properties?.id).toMatchObject({
        type: 'string',
        format: 'uuid',
      });
      expect(schemas.AuthUserResponseDto?.properties?.email).toMatchObject({
        type: 'string',
        format: 'email',
      });
    });

    it('GET /docs-json should document descriptions, examples, parameters, and domain errors across all routes and DTOs', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs-json')
        .expect(200);

      const doc = response.body as OpenAPIObject;

      const schemas = (doc.components?.schemas ?? {}) as Record<
        string,
        {
          properties?: Record<
            string,
            { description?: string; example?: unknown }
          >;
        }
      >;

      expect(Object.keys(schemas).length).toBeGreaterThan(0);
      for (const [schemaName, schema] of Object.entries(schemas)) {
        const properties = schema.properties ?? {};
        expect(Object.keys(properties).length).toBeGreaterThan(0);

        for (const [propName, propDef] of Object.entries(properties)) {
          expect({
            schema: `${schemaName}.${propName}`,
            description: propDef.description?.trim(),
          }).toEqual({
            schema: `${schemaName}.${propName}`,
            description: expect.stringMatching(/\S/),
          });
          expect(propDef.example).toBeDefined();
        }
      }

      type OperationLike = {
        summary?: string;
        description?: string;
        parameters?: Array<{
          name?: string;
          in?: string;
          required?: boolean;
          description?: string;
          schema?: { example?: unknown };
        }>;
        requestBody?: { description?: string };
        responses?: Record<
          string,
          {
            description?: string;
            content?: Record<
              string,
              {
                example?: { statusCode?: number; error?: string };
                examples?: Record<
                  string,
                  {
                    summary?: string;
                    value?: { statusCode?: number; error?: string };
                  }
                >;
              }
            >;
          }
        >;
      };

      const httpMethods = ['get', 'post', 'put', 'patch', 'delete'] as const;
      for (const [pathKey, pathItem] of Object.entries(doc.paths)) {
        for (const method of httpMethods) {
          const operation = (pathItem as Record<string, OperationLike>)[method];
          if (!operation) {
            continue;
          }

          expect({
            op: `${method.toUpperCase()} ${pathKey}`,
            summary: operation.summary?.trim(),
            description: operation.description?.trim(),
          }).toEqual({
            op: `${method.toUpperCase()} ${pathKey}`,
            summary: expect.stringMatching(/\S/),
            description: expect.stringMatching(/\S/),
          });

          if (operation.requestBody) {
            expect(operation.requestBody.description?.trim()).toMatch(/\S/);
          }

          const responses = operation.responses ?? {};
          expect(Object.keys(responses).length).toBeGreaterThan(0);
          for (const [status, resDef] of Object.entries(responses)) {
            expect({
              op: `${method.toUpperCase()} ${pathKey} [${status}]`,
              description: resDef.description?.trim(),
            }).toEqual({
              op: `${method.toUpperCase()} ${pathKey} [${status}]`,
              description: expect.stringMatching(/\S/),
            });
          }
        }
      }

      const confirmEmailOp = doc.paths['/auth/confirm-email']
        ?.get as OperationLike;
      expect(confirmEmailOp.parameters).toHaveLength(1);
      expect(confirmEmailOp.parameters?.[0]).toMatchObject({
        name: 'token',
        in: 'query',
        required: true,
        description: expect.stringMatching(/\S/),
        schema: expect.objectContaining({
          example: expect.stringMatching(/\S/),
        }),
      });

      const registerOp = doc.paths['/auth/register']?.post as OperationLike;
      expect(
        registerOp.responses?.['400']?.content?.['application/json']?.example,
      ).toMatchObject({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
      });
      expect(
        registerOp.responses?.['409']?.content?.['application/json']?.example,
      ).toMatchObject({
        statusCode: 409,
        error: 'EMAIL_ALREADY_EXISTS',
      });
      expect(
        registerOp.responses?.['429']?.content?.['application/json']?.example,
      ).toMatchObject({
        statusCode: 429,
        error: 'Too Many Requests',
      });

      const loginOp = doc.paths['/auth/login']?.post as OperationLike;
      expect(
        loginOp.responses?.['401']?.content?.['application/json']?.example,
      ).toMatchObject({
        statusCode: 401,
        error: 'INVALID_CREDENTIALS',
      });
      expect(
        loginOp.responses?.['403']?.content?.['application/json']?.example,
      ).toMatchObject({
        statusCode: 403,
        error: 'EMAIL_NOT_CONFIRMED',
      });

      const refreshOp = doc.paths['/auth/refresh']?.post as OperationLike;
      const refresh401Examples =
        refreshOp.responses?.['401']?.content?.['application/json']?.examples;
      expect(refresh401Examples?.invalidToken?.value).toMatchObject({
        statusCode: 401,
        error: 'INVALID_TOKEN',
      });
      expect(refresh401Examples?.tokenExpired?.value).toMatchObject({
        statusCode: 401,
        error: 'TOKEN_EXPIRED',
      });
      expect(refresh401Examples?.tokenReuseDetected?.value).toMatchObject({
        statusCode: 401,
        error: 'TOKEN_REUSE_DETECTED',
      });

      const confirm401Examples =
        confirmEmailOp.responses?.['401']?.content?.['application/json']
          ?.examples;
      expect(confirm401Examples?.invalidToken?.value).toMatchObject({
        statusCode: 401,
        error: 'INVALID_TOKEN',
      });
      expect(confirm401Examples?.tokenExpired?.value).toMatchObject({
        statusCode: 401,
        error: 'TOKEN_EXPIRED',
      });
    });

    it('GET /docs-yaml should return 200 with OpenAPI YAML document', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs-yaml')
        .expect(200);

      expect(response.headers['content-type']).toMatch(/text\/yaml/);
      expect(response.text).toContain('openapi: 3.0.');
      expect(response.text).toContain('title: StreamTube API');
    });
  });

  describe('when disabled (SWAGGER_ENABLED=false)', () => {
    let app: INestApplication<App>;
    let originalSwaggerEnabled: string | undefined;

    beforeAll(async () => {
      originalSwaggerEnabled = process.env.SWAGGER_ENABLED;
      process.env.SWAGGER_ENABLED = 'false';

      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleFixture.createNestApplication();
      configureApp(app);
      await app.init();
    });

    afterAll(async () => {
      await app.close();
      if (originalSwaggerEnabled === undefined) {
        delete process.env.SWAGGER_ENABLED;
      } else {
        process.env.SWAGGER_ENABLED = originalSwaggerEnabled;
      }
    });

    it('GET /docs should return 404', async () => {
      await request(app.getHttpServer()).get('/docs').expect(404);
    });

    it('GET /docs-json should return 404', async () => {
      await request(app.getHttpServer()).get('/docs-json').expect(404);
    });

    it('GET /docs-yaml should return 404', async () => {
      await request(app.getHttpServer()).get('/docs-yaml').expect(404);
    });
  });
});
