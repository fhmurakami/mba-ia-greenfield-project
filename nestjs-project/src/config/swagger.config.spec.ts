import swaggerConfig from './swagger.config';

describe('swaggerConfig', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.SWAGGER_ENABLED;
    delete process.env.NODE_ENV;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should enable Swagger by default when NODE_ENV=development', () => {
    process.env.NODE_ENV = 'development';

    expect(swaggerConfig()).toEqual({ enabled: true, path: 'docs' });
  });

  it('should enable Swagger by default when NODE_ENV=test', () => {
    process.env.NODE_ENV = 'test';

    expect(swaggerConfig()).toEqual({ enabled: true, path: 'docs' });
  });

  it('should disable Swagger by default when NODE_ENV=production', () => {
    process.env.NODE_ENV = 'production';

    expect(swaggerConfig()).toEqual({ enabled: false, path: 'docs' });
  });

  it('should allow explicit opt-in when NODE_ENV=production and SWAGGER_ENABLED=true', () => {
    process.env.NODE_ENV = 'production';
    process.env.SWAGGER_ENABLED = 'true';

    expect(swaggerConfig()).toEqual({ enabled: true, path: 'docs' });
  });

  it('should allow explicit opt-out when NODE_ENV=test and SWAGGER_ENABLED=false', () => {
    process.env.NODE_ENV = 'test';
    process.env.SWAGGER_ENABLED = 'false';

    expect(swaggerConfig()).toEqual({ enabled: false, path: 'docs' });
  });
});
