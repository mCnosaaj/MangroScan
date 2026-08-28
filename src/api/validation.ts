import { apiClient } from "./client";
import { createValidationApi } from "./validationCore";

export const validationApi = createValidationApi(apiClient);
export { createValidationApi } from "./validationCore";
export type * from "./validationCore";
