export { api, publicApi, unwrap, registerAuthHooks, refreshAccessToken, type AuthHooks } from './client';
export { getApiBaseUrl, computeApiBaseUrl, MOCKS_ENABLED } from './config';
export {
  ApiError,
  apiErrorFromResponse,
  errorMessage,
  errorMessageKey,
  fieldErrorMessage,
  isApiError,
  toApiError,
  type ApiErrorCode,
  type ApiErrorKind,
  type FieldError,
} from './errors';
export { queryClient, createQueryClient, shouldRetry, wireQueryManagers } from './queryClient';
export { useErrorMessage } from './useErrorMessage';
export type { paths, components } from '@/api/schema';
