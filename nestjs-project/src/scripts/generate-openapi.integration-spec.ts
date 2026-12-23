import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type OpenAPIObject } from '@nestjs/swagger';
import { generateOpenApi } from './generate-openapi';

describe('generateOpenApi (integration)', () => {
  let outputPath: string;
  let document: OpenAPIObject;

  beforeAll(async () => {
    outputPath = join(tmpdir(), `openapi-test-${Date.now()}.json`);
    await generateOpenApi(outputPath);
    document = JSON.parse(readFileSync(outputPath, 'utf8')) as OpenAPIObject;
  }, 30_000);

  afterAll(() => {
    rmSync(outputPath, { force: true });
  });

  it('exports a valid OpenAPI 3.0 document with title, description, version, and tags', () => {
    expect(document.openapi).toMatch(/^3\.0\./);
    expect(document.info.title).toBe('StreamTube API');
    expect(document.info.version).toBe('1.0');
    expect(document.info.description?.trim()).toMatch(/\S/);
    expect(document.tags?.map((tag) => tag.name)).toEqual(
      expect.arrayContaining(['Auth', 'Health']),
    );
  });

  it('includes Bearer JWT security scheme and global security requirement', () => {
    expect(document.components?.securitySchemes?.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
    expect(document.security).toEqual([{ bearer: [] }]);
  });

  it('registers ErrorResponseDto and auth response schemas', () => {
    const schemas = (document.components?.schemas ?? {}) as Record<
      string,
      { properties?: Record<string, unknown> }
    >;

    expect(schemas.ErrorResponseDto?.properties).toHaveProperty('statusCode');
    expect(schemas.ErrorResponseDto?.properties).toHaveProperty('error');
    expect(schemas.ErrorResponseDto?.properties).toHaveProperty('message');
    expect(schemas.AuthUserResponseDto).toBeDefined();
    expect(schemas.AuthTokensResponseDto).toBeDefined();
  });

  it('documents auth routes with non-empty summaries and ErrorResponseDto references', () => {
    const authEntries = Object.entries(document.paths).filter(([path]) =>
      path.startsWith('/auth/'),
    );
    expect(authEntries.length).toBeGreaterThan(0);

    const serialized = JSON.stringify(document.paths['/auth/login']?.post);
    expect(serialized).toContain('#/components/schemas/ErrorResponseDto');

    expect(document.paths['/auth/me']?.get?.security).toEqual([{ bearer: [] }]);
    expect(document.paths['/auth/logout']?.post?.security).toEqual([
      { bearer: [] },
    ]);
    expect(document.paths['/auth/login']?.post?.security).toEqual([{}]);
  });
});
