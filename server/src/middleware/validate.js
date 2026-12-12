const ApiError = require('../utils/ApiError');

/**
 * Validate and coerce req.body / req.params / req.query against zod schemas.
 * Unknown keys are stripped, so clients cannot sneak in fields like `role` or `owner`.
 * Parsed values are stored on req.validated to avoid mutating Express' getters.
 */
const validate = (schemas) => (req, _res, next) => {
  const details = [];
  req.validated = {};

  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (result.success) {
      req.validated[part] = result.data;
    } else {
      result.error.issues.forEach((issue) => {
        details.push({
          location: part,
          field: issue.path.join('.') || part,
          message: issue.message,
        });
      });
    }
  }

  if (details.length) return next(ApiError.validation(details));
  return next();
};

module.exports = validate;
