import { describe, expect, it } from 'vitest';
import api, { validDate, validInt, validPrice } from './index';

describe('management input', () => {
  it('rejects impossible dates, fractional cents and out-of-range integers', () => {
    expect(validDate('2028-02-29')).toBe(true);
    expect(validDate('2026-02-29')).toBe(false);
    expect(validPrice(1999)).toBe(true);
    expect(validPrice(19.99)).toBe(false);
    expect(validInt(5, 1, 20)).toBe(true);
    expect(validInt(0, 1, 20)).toBe(false);
    expect(validInt(2.5, 1, 20)).toBe(false);
  });

  it('rejects anonymous management calls before touching D1', async () => {
    expect((await api.request('/api/dashboard')).status).toBe(401);
    expect((await api.request('/api/operators', { method: 'POST' })).status).toBe(401);
    expect((await api.request('/api/clients/123', { method: 'PATCH' })).status).toBe(401);
    expect((await api.request('/api/services/123', { method: 'DELETE' })).status).toBe(401);
    expect((await api.request('/api/accounts', { method: 'POST' })).status).toBe(401);
    expect((await api.request('/api/receipts', { method: 'POST' })).status).toBe(401);
    expect((await api.request('/api/notifications/test-telegram', { method: 'POST' })).status).toBe(401);
  });
});
