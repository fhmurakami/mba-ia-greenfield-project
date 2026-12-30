import { nestHttp } from "@/mocks/http";

/**
 * Baseline health check handler (`GET /`).
 *
 * External non-OpenAPI targets (e.g. S3/MinIO presigned uploads) can be added in
 * dedicated handler modules using `nestHttp.untyped` or `http` from `"msw"`.
 */
export const healthHandlers = [
  nestHttp.get("/", ({ response }) => response(200).json("Hello World!")),
];
