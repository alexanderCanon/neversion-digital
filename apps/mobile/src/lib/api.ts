const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, '');

export const sessionKey = 'neversionDigitalSession';

export const money = (cents: number) => 'Q' + (cents / 100).toFixed(2);

export function todayDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86400 * 1000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDate(isoDate: string, days: number): string {
  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? new Date(isoDate + 'T00:00:00Z')
    : new Date();
  const next = new Date(baseDate.getTime() + days * 86400 * 1000);
  return next.toISOString().slice(0, 10);
}

export function parseQuetzales(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Ingresa un precio válido en quetzales (ej. 35 o 35.50).');
  }
  return Math.round(Number(normalized) * 100);
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function request<T>(path: string, token?: string, method = 'GET', data?: object): Promise<T> {
  if (!base) throw new Error('Configura la URL de la API en EXPO_PUBLIC_API_URL.');
  const response = await fetch(base + '/api/' + path, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 204) return undefined as T;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, result.error || 'No se pudo completar la solicitud.');
  return result as T;
}
