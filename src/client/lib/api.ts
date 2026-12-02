import type { ApiErrorCode, ApiResponse } from '../../shared/api';

export class ApiClientError extends Error {
  constructor(
    readonly code: ApiErrorCode | 'NETWORK',
    message: string
  ) {
    super(message);
  }
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, init);
  } catch {
    throw new ApiClientError('NETWORK', 'Could not reach the game server.');
  }
  let body: ApiResponse<T>;
  try {
    body = await response.json();
  } catch {
    throw new ApiClientError('SERVER_ERROR', `Unexpected response (${response.status}).`);
  }
  if (!body.ok) throw new ApiClientError(body.error.code, body.error.message);
  return body.data;
};

export const getJson = <T>(path: string): Promise<T> => request<T>(path);

export const postJson = <T>(path: string, payload: unknown): Promise<T> =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
