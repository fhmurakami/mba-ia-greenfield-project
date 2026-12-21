import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { buildOpenApiDocument } from '../common/setup-swagger';

async function generateOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    const document = buildOpenApiDocument(app);
    const outputPath = resolve(__dirname, '..', '..', 'openapi.json');
    writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  } finally {
    await app.close();
  }
}

void generateOpenApi().catch((error: unknown) => {
  console.error('Failed to generate OpenAPI specification:', error);
  process.exit(1);
});
