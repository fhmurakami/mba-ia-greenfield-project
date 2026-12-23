const transformer = require('@nestjs/swagger/plugin');

module.exports.name = 'nestjs-swagger-transformer';
// Bump version whenever plugin options change so Jest invalidates its cache
module.exports.version = 3;

module.exports.factory = (cs) => {
  return transformer.before(
    {
      classValidatorShim: true,
    },
    cs.program,
  );
};
