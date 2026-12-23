import { registerAs } from '@nestjs/config';

export default registerAs('swagger', () => {
  const rawEnabled = process.env.SWAGGER_ENABLED?.trim().toLowerCase();
  const nodeEnv = process.env.NODE_ENV || 'development';

  let enabled: boolean;
  if (rawEnabled === 'true') {
    enabled = true;
  } else if (rawEnabled === 'false') {
    enabled = false;
  } else {
    enabled = nodeEnv !== 'production';
  }

  return {
    enabled,
    path: 'docs',
  };
});
