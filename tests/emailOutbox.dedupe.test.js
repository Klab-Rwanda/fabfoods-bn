import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { sendEmailMock } = vi.hoisted(() => ({
  sendEmailMock: vi.fn(async () => ({ messageId: 'brevo-test-message' })),
}));

vi.mock('../src/emails/brevo.provider.js', () => ({
  isEmailConfigured: () => true,
  sendEmail: sendEmailMock,
  default: sendEmailMock,
}));

import mongoose from 'mongoose';
import EmailOutbox from '../src/models/EmailOutbox.js';
import env from '../src/config/env.js';
import { enqueueEmail, processEmailOutbox } from '../src/services/email.service.js';
import { clearDatabase, startTestDatabase, stopTestDatabase } from './helpers/db.js';

describe('email outbox dedupe/concurrency', () => {
  beforeAll(async () => {
    await startTestDatabase();
    await EmailOutbox.syncIndexes();
  });
  afterAll(async () => {
    await stopTestDatabase();
  });
  beforeEach(async () => {
    await clearDatabase();
    sendEmailMock.mockClear();
    sendEmailMock.mockImplementation(async () => ({ messageId: 'brevo-test-message' }));
    try { env.EMAIL_DELIVERY_ENABLED = true; } catch { /* readonly in some envs */ }
    try { env.BREVO_API_KEY = 'test-brevo-key'; } catch { /* readonly in some envs */ }
    try { env.BREVO_SENDER_EMAIL = 'noreply@fabfoods.test'; } catch { /* readonly in some envs */ }
    try { env.EMAIL_FROM_EMAIL = 'noreply@fabfoods.test'; } catch { /* readonly in some envs */ }
  });

  it('uses the real MongoDB partial unique index for string dedupe keys', async () => {
    const indexes = await EmailOutbox.collection.indexes();
    const dedupe = indexes.find((i) => i.name === 'dedupeKey_1_correct');
    expect(dedupe).toBeTruthy();
    expect(dedupe.name).toBe('dedupeKey_1_correct');
    expect(dedupe.unique).toBe(true);
    expect(dedupe.key).toEqual({ dedupeKey: 1 });
    expect(dedupe.partialFilterExpression).toEqual({ dedupeKey: { $type: 'string' } });
    expect(indexes.some((i) => i.name === 'dedupeKey_1')).toBe(false);
  });

  it('concurrent enqueue of same admin notification dedupe key creates one outbox record', async () => {
    const orderId = new mongoose.Types.ObjectId();
    const dedupeKey = `order-admin-notification:${orderId}`;
    const payload = {
      to: 'admin@example.com',
      template: 'order_admin_notification',
      subject: 'New FAB FOODS order FF-260101-000001',
      payload: { order: { orderNumber: 'FF-260101-000001', id: String(orderId) } },
      dedupeKey,
      order: orderId,
    };

    const results = await Promise.all(Array.from({ length: 10 }, () => enqueueEmail(payload)));
    const rows = await EmailOutbox.find({ dedupeKey }).lean();

    expect(rows).toHaveLength(1);
    const ids = new Set(results.filter(Boolean).map((r) => String(r._id ?? r.id)));
    expect(ids.size).toBe(1);
    expect(String(rows[0]._id)).toBe([...ids][0]);
  });

  it('allows multiple records without a string dedupe key (null/missing)', async () => {
    const base = {
      to: 'admin@example.com',
      template: 'order_admin_notification',
      subject: 'No dedupe',
      payload: {},
      status: 'queued',
      nextAttemptAt: new Date(),
    };

    await EmailOutbox.create({ ...base, dedupeKey: null });
    await EmailOutbox.create({ ...base }); // missing dedupeKey
    await EmailOutbox.create({ ...base, dedupeKey: null });

    const rows = await EmailOutbox.find({ template: 'order_admin_notification' }).lean();
    expect(rows).toHaveLength(3);
    expect(rows.filter((r) => r.dedupeKey === null || r.dedupeKey === undefined)).toHaveLength(3);
  });

  it('concurrent workers do not send the same queued notification twice', async () => {
    const orderId = new mongoose.Types.ObjectId();
    await EmailOutbox.create({
      to: 'admin@example.com',
      template: 'order_admin_notification',
      subject: 'New FAB FOODS order FF-260101-000002',
      payload: { order: { orderNumber: 'FF-260101-000002', id: String(orderId) } },
      dedupeKey: `order-admin-notification:${orderId}`,
      order: orderId,
      status: 'queued',
      nextAttemptAt: new Date(),
    });

    const results = await Promise.all(Array.from({ length: 5 }, () => processEmailOutbox({ limit: 10 })));
    const rows = await EmailOutbox.find({}).lean();

    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('sent');
    expect(rows[0].attempts).toBe(1);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const totalSent = results.reduce((n, r) => n + (r.sent || 0), 0);
    expect(totalSent).toBe(1);
  });
});
