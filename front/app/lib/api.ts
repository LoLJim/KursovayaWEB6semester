// Клиент API. Все запросы идут через прокси Next.js (/api -> backend),
// cookie с токеном отправляется автоматически.

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Текст ошибки из ответа FastAPI
function errorMessage(data: any, status: number): string {
  const detail = data?.detail;

  if (typeof detail === 'string') return detail;

  // Ошибки проверки данных (422) приходят списком
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => String(item.msg ?? '').replace(/^Value error, /, ''))
      .join('. ');
  }

  if (status >= 500) return 'Ошибка сервера. Попробуйте позже';
  return `Ошибка запроса (${status})`;
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response;
  // FormData (файлы) отправляем как есть — браузер сам выставит заголовок
  const isForm = body instanceof FormData;

  try {
    response = await fetch(`/api${url}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      headers: body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером');
  }

  const text = await response.text();
  let data: any = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    // Сессия истекла — сообщаем AuthContext
    if (response.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('auth:unauthorized'));
    }
    throw new ApiError(response.status, errorMessage(data, response.status));
  }

  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>('GET', url),
  post: <T>(url: string, body?: unknown) => request<T>('POST', url, body ?? {}),
  put: <T>(url: string, body?: unknown) => request<T>('PUT', url, body ?? {}),
  del: <T>(url: string) => request<T>('DELETE', url),
  upload: <T>(url: string, form: FormData) => request<T>('POST', url, form),
};


export function getErrorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Неизвестная ошибка';
}
