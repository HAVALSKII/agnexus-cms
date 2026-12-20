import type { ApiError } from "../types/auth";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api/v1"
).replace(/\/+$/, "");

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly data: ApiError | null;

  constructor(status: number, data: ApiError | null) {
    const message = Array.isArray(data?.message)
      ? data.message.join(", ")
      : data?.message || "Request failed";

    super(message);

    this.name = "ApiRequestError";
    this.status = status;
    this.data = data;
  }
}

interface ApiRequestOptions extends RequestInit {
  csrf?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { csrf = false, headers, ...requestOptions } = options;

  const requestHeaders = new Headers(headers);

  if (
    requestOptions.body &&
    !(requestOptions.body instanceof FormData) &&
    !requestHeaders.has("Content-Type")
  ) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (csrf) {
    if (!csrfToken) {
      throw new Error("CSRF token is missing");
    }

    requestHeaders.set("X-CSRF-Token", csrfToken);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...requestOptions,
    headers: requestHeaders,
    credentials: "include",
  });

  const contentType = response.headers.get("content-type");
  const data = contentType?.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    throw new ApiRequestError(response.status, data);
  }

  return data as T;
}
