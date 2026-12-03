/**
 * Creates an Error object annotated with an HTTP status code and machine-readable
 * error code for Express's global JSON error middleware.
 */
export function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.expose = true;
  return err;
}
