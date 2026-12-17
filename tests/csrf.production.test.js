import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const ORIGINAL_ENV = { ...process.env };

async function loadApp(overrides = {}) {
  process.env = {
    ...ORIGINAL_ENV,
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/fabfoods_test_placeholder',
    CLIENT_ORIGIN: 'https://fab-foods-restaurant-web.onrender.com',
    TRUST_PROXY: 'true',
    ACCESS_TOKEN_SECRET: 'prod-access-secret-0123456789abcdef0123456789abcd',
    REFRESH_TOKEN_PEPPER: 'prod-refresh-pepper-0123456789abcdef0123456789abc',
    COOKIE_SECURE: 'true',
    COOKIE_SAME_SITE: 'none',
    RATE_LIMIT_DISABLED: 'true',
    LOG_LEVEL: 'error',
    ALLOW_ADMIN_BOOTSTRAP: 'false',
    PAYMENT_PROVIDER: 'disabled',
    EMAIL_DELIVERY_ENABLED: 'false',
    ...overrides,
  };
  vi.resetModules();
  const { createApp } = await import('../src/app.js');
  return createApp();
}

describe('CSRF production cookie configuration', () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.resetModules();
  });

  it('issues Secure SameSite=None CSRF cookie when cross-site cookies are explicitly configured', async () => {
    const app = await loadApp({ COOKIE_SAME_SITE: 'none', COOKIE_SECURE: 'true' });
    const response = await request(app).get('/api/v1/auth/csrf').expect(200);
    const csrfCookie = (response.headers['set-cookie'] ?? []).find((line) => line.startsWith('ff_csrf='));

    expect(csrfCookie).toBeDefined();
    expect(csrfCookie).toContain('Secure');
    expect(csrfCookie).toMatch(/SameSite=None/i);
    expect(csrfCookie).not.toContain('HttpOnly');
    expect(response.body.data.csrfToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps Secure SameSite=Lax for same-origin proxy deployments', async () => {
    const app = await loadApp({ COOKIE_SAME_SITE: 'lax', COOKIE_SECURE: 'true' });
    const response = await request(app).get('/api/v1/auth/csrf').expect(200);
    const csrfCookie = (response.headers['set-cookie'] ?? []).find((line) => line.startsWith('ff_csrf='));

    expect(csrfCookie).toContain('Secure');
    expect(csrfCookie).toMatch(/SameSite=Lax/i);
  });
});
