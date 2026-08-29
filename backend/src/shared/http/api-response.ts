export type ApiResponse<T> = {
  data: T | null;
  error: { code: string; message: string } | null;
};

export function success<T>(data: T): ApiResponse<T> {
  return { data, error: null };
}

export function failure(code: string, message: string): ApiResponse<null> {
  return { data: null, error: { code, message } };
}
