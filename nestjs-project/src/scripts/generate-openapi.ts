import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { type OpenAPIObject } from '@nestjs/swagger';
import { AppModule } from '../app.module';
import { buildOpenApiDocument } from '../common/setup-swagger';

export async function generateOpenApi(
  outputPath = resolve(__dirname, '..', '..', 'openapi.json'),
): Promise<OpenAPIObject> {
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    const document = buildOpenApiDocument(app);
    writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
    return document;
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  void generateOpenApi().catch((error: unknown) => {
    console.error('Failed to generate OpenAPI specification:', error);
    process.exit(1);
  });
}
