import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const { sendEmailMock } = vi.hoisted(() => ({
  sendEmailMock: vi.fn(async () => ({ messageId: 'brevo-test-message' })),
}));

vi.mock('../src/emails/brevo.provider.js', () => ({
  isEmailConfigured: () => true,
  sendEmail: sendEmailMock,
  default: sendEmailMock,
}));

import app from '../src/app.js';
import EmailOutbox from '../src/models/EmailOutbox.js';
import Order from '../src/models/Order.js';
import PaymentTransaction from '../src/models/PaymentTransaction.js';
import env from '../src/config/env.js';
import { PAYMENT_METHODS } from '../src/config/constants.js';
import Reservation from '../src/models/Reservation.js';
import { seedMenu } from '../scripts/seedMenu.js';
import { getSettings } from '../src/services/settings.service.js';
import { processEmailOutbox } from '../src/services/email.service.js';
import { startTestDatabase, stopTestDatabase } from './helpers/db.js';
import { publishSeededMenu } from './helpers/menu.js';
import { API, fetchCsrf } from './helpers/auth.js';

function customer(overrides = {}) {
  return {
    name: 'Brevo Customer',
    email: `brevo-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`,
    phone: '+250788123456',
    ...overrides,
  };
}

function kigaliDate(offsetDays = 4) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kigali' }).format(
    new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000),
  );
}

function orderPayload(overrides = {}) {
  return {
    items: [{ slug: 'french-fries', quantity: 2 }],
    fulfillmentType: 'pickup',
    customer: customer(),
    paymentMethod: PAYMENT_METHODS.PAY_AT_RESTAURANT,
    notes: 'Please call on arrival',
    ...overrides,
  };
}

function reservationPayload(overrides = {}) {
  return {
    name: 'Brevo Guest',
    email: `brevo-guest-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`,
    phone: '+250788654321',
    date: kigaliDate(),
    time: '19:30',
    partySize: 4,
    occasion: 'Birthday',
    specialRequests: 'Window table please',
    ...overrides,
  };
}

async function placeOrder(payload, tokens, idempotencyKey) {
  const call = request(app)
    .post(`${API}/orders`)
    .set(
      'Cookie',
      Object.entries(tokens)
        .filter(([name, value]) => name.startsWith('ff_') && value)
        .map(([name, value]) => `${name}=${value}`)
        .join('; '),
    )
    .set('X-CSRF-Token', tokens.ff_csrf)
    .send(payload);
  if (idempotencyKey) call.set('Idempotency-Key', idempotencyKey);
  const response = await call;
  if (response.status !== 201) {
    throw new Error(`Expected 201, got ${response.status}: ${JSON.stringify(response.body)}`);
  }
  return response;
}

async function placeReservation(payload, tokens) {
  const response = await request(app)
    .post(`${API}/reservations`)
    .set(
      'Cookie',
      Object.entries(tokens)
        .filter(([name, value]) => name.startsWith('ff_') && value)
        .map(([name, value]) => `${name}=${value}`)
        .join('; '),
    )
    .set('X-CSRF-Token', tokens.ff_csrf)
    .send(payload);
  if (response.status !== 201) {
    throw new Error(`Expected 201, got ${response.status}: ${JSON.stringify(response.body)}`);
  }
  return response;
}

const originalOrderNotificationEmail = env.ORDER_NOTIFICATION_EMAIL;

beforeAll(async () => {
  await startTestDatabase();
  await seedMenu({ allowUnverified: true });
  await publishSeededMenu();
  const settings = await getSettings();
  settings.payments.acceptedMethods = Object.values(PAYMENT_METHODS);
  settings.payments.enabledMethods = [PAYMENT_METHODS.PAY_AT_RESTAURANT, PAYMENT_METHODS.CASH_ON_DELIVERY];
  settings.payments.onlineEnabled = false;
  settings.fulfillment.pickupEnabled = true;
  settings.fulfillment.deliveryEnabled = false;
  settings.fulfillment.orderingPaused = false;
  await settings.save();
});

afterAll(async () => {
  try { env.ORDER_NOTIFICATION_EMAIL = originalOrderNotificationEmail; } catch { /* env may be readonly */ }
  process.env.ORDER_NOTIFICATION_EMAIL = originalOrderNotificationEmail;
  await stopTestDatabase();
});

beforeEach(() => {
  sendEmailMock.mockClear();
  sendEmailMock.mockImplementation(async () => ({ messageId: 'brevo-test-message' }));
  process.env.ORDER_NOTIFICATION_EMAIL = 'jeanremymiami@gmail.com';
  process.env.EMAIL_DELIVERY_ENABLED = 'true';
  process.env.BREVO_API_KEY = 'test-brevo-key';
  process.env.BREVO_SENDER_EMAIL = 'noreply@fabfoods.test';
  process.env.BREVO_SENDER_NAME = 'FAB FOODS';
  try { env.ORDER_NOTIFICATION_EMAIL = 'jeanremymiami@gmail.com'; } catch { /* env may be readonly */ }
  try { env.EMAIL_DELIVERY_ENABLED = true; } catch { /* env may be readonly */ }
  try { env.BREVO_API_KEY = 'test-brevo-key'; } catch { /* env may be readonly */ }
  try { env.BREVO_SENDER_EMAIL = 'noreply@fabfoods.test'; } catch { /* env may be readonly */ }
  try { env.EMAIL_FROM_EMAIL = 'noreply@fabfoods.test'; } catch { /* env may be readonly */ }
  try { env.BREVO_SENDER_NAME = 'FAB FOODS'; } catch { /* env may be readonly */ }
});

afterEach(async () => {
  await Promise.all([
    Order.deleteMany({}),
    PaymentTransaction.deleteMany({}),
    Reservation.deleteMany({}),
    EmailOutbox.deleteMany({}),
  ]);
});

describe('Brevo order notification', () => {
  it('keeps order when confirmation enqueue fails but still attempts admin notification', async () => {
    const { enqueueEmail } = await import('../src/services/email.service.js');
    const realEnqueue = enqueueEmail;
    const spy = vi.spyOn(await import('../src/services/email.service.js'), 'enqueueEmail');
    spy.mockImplementation(async (options) => {
      if (options.template === 'order_confirmation') {
        throw new Error('confirmation enqueue failed');
      }
      return realEnqueue(options);
    });

    const { tokens } = await fetchCsrf();
    const response = await placeOrder(orderPayload(), tokens);

    expect(response.status).toBe(201);
    expect(response.body.data.order.orderNumber).toMatch(/^FF-\d{6}-\d{6}$/);
    expect(await Order.countDocuments()).toBe(1);
    expect(spy.mock.calls.some(([call]) => call.template === 'order_confirmation')).toBe(true);
    expect(spy.mock.calls.some(([call]) => call.template === 'order_admin_notification')).toBe(true);
    expect(await EmailOutbox.countDocuments({ template: 'order_admin_notification' })).toBe(1);

    spy.mockRestore();
  });

  it('keeps order when admin notification fails but still attempts customer confirmation', async () => {
    const { enqueueEmail } = await import('../src/services/email.service.js');
    const realEnqueue = enqueueEmail;
    const spy = vi.spyOn(await import('../src/services/email.service.js'), 'enqueueEmail');
    spy.mockImplementation(async (options) => {
      if (options.template === 'order_admin_notification') {
        throw new Error('admin enqueue failed');
      }
      return realEnqueue(options);
    });

    const { tokens } = await fetchCsrf();
    const response = await placeOrder(orderPayload(), tokens);

    expect(response.status).toBe(201);
    expect(response.body.data.order.orderNumber).toMatch(/^FF-\d{6}-\d{6}$/);
    expect(await Order.countDocuments()).toBe(1);
    expect(spy.mock.calls.some(([call]) => call.template === 'order_confirmation')).toBe(true);
    expect(spy.mock.calls.some(([call]) => call.template === 'order_admin_notification')).toBe(true);
    expect(await EmailOutbox.countDocuments({ template: 'order_confirmation' })).toBe(1);

    spy.mockRestore();
  });

  it('queues one restaurant notification with customer Reply-To', async () => {
    const { tokens } = await fetchCsrf();
    const payload = orderPayload();
    const response = await placeOrder(payload, tokens);
    const order = response.body.data.order;

    const notifications = await EmailOutbox.find({ template: 'order_admin_notification' });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].to).toBe('jeanremymiami@gmail.com');
    expect(notifications[0].dedupeKey).toBe(`order-admin-notification:${order.id}`);
    expect(notifications[0].payload.replyTo).toEqual({
      email: payload.customer.email.toLowerCase(),
      name: payload.customer.name,
    });
  });

  it('sends to jeanremymiami@gmail.com with Reply-To and persisted order details', async () => {
    const { tokens } = await fetchCsrf();
    const payload = orderPayload();
    const response = await placeOrder(payload, tokens);
    const order = response.body.data.order;

    const result = await processEmailOutbox({ limit: 10 });
    expect(result.skipped).toBe(false);
    expect(result.failed).toBe(0);
    expect(sendEmailMock.mock.calls.some(([m]) => String(m.subject).startsWith('New FAB FOODS order '))).toBe(true);

    const adminCall = sendEmailMock.mock.calls
      .map(([message]) => message)
      .find((message) => message.subject === `New FAB FOODS order ${order.orderNumber}`);
    expect(adminCall.to).toBe('jeanremymiami@gmail.com');
    expect(adminCall.replyTo.email).toBe(payload.customer.email.toLowerCase());
    expect(adminCall.html).toContain(order.orderNumber);
    expect(adminCall.html).toContain(payload.customer.name);
    expect(adminCall.html).toContain(payload.customer.phone);
    expect(adminCall.html.toLowerCase()).toContain('french fries');
    expect(adminCall.html).toContain('8,000 RWF');
    expect(adminCall.html).toContain('Please call on arrival');
    expect(adminCall.text).toContain(order.orderNumber);
  });

  it('keeps order when Brevo delivery fails', async () => {
    sendEmailMock.mockImplementation(async ({ subject }) => {
      if (String(subject).startsWith('New FAB FOODS order ')) throw new Error('Brevo temporary failure');
      return { messageId: 'ok' };
    });
    const { tokens } = await fetchCsrf();
    const response = await placeOrder(orderPayload(), tokens);
    expect(response.body.data.order.orderNumber).toMatch(/^FF-\d{6}-\d{6}$/);
    expect(await Order.countDocuments()).toBe(1);

    await processEmailOutbox({ limit: 10 });
    const failed = await EmailOutbox.findOne({ template: 'order_admin_notification' });
    expect(failed.attempts).toBeGreaterThanOrEqual(1);
    expect(['queued', 'failed']).toContain(failed.status);
    expect(failed.lastError).toContain('Brevo temporary failure');
  });

  it('handles missing/invalid customer email safely', async () => {
    const { tokens } = await fetchCsrf();
    const bad = await request(app)
      .post(`${API}/orders`)
      .set(
        'Cookie',
        Object.entries(tokens)
          .filter(([name, value]) => name.startsWith('ff_') && value)
          .map(([name, value]) => `${name}=${value}`)
          .join('; '),
      )
      .set('X-CSRF-Token', tokens.ff_csrf)
      .send(orderPayload({ customer: customer({ email: 'invalid-email' }) }));
    expect(bad.status).toBe(400);
    expect(await EmailOutbox.countDocuments({ template: 'order_admin_notification' })).toBe(0);
  });

  it('does not duplicate notification for idempotent replay or dedupe key', async () => {
    const { tokens } = await fetchCsrf();
    const payload = orderPayload();
    const key = `brevo-idem-${Date.now()}`;
    const first = await placeOrder(payload, tokens, key);
    await placeOrder(payload, tokens, key);
    expect(await EmailOutbox.countDocuments({ template: 'order_admin_notification' })).toBe(1);

    await processEmailOutbox({ limit: 10 });
    const adminSends = sendEmailMock.mock.calls.filter(([m]) => String(m.subject).startsWith('New FAB FOODS order '));
    expect(adminSends).toHaveLength(1);

    const { enqueueEmail } = await import('../src/services/email.service.js');
    const dedupeKey = `order-admin-notification:${first.body.data.order.id}`;
    const queued = await enqueueEmail({
      to: 'jeanremymiami@gmail.com',
      template: 'order_admin_notification',
      payload: { order: first.body.data.order },
      dedupeKey,
      order: first.body.data.order.id,
    });
    const dedupeRows = await EmailOutbox.find({ dedupeKey }).lean();
    expect(dedupeRows).toHaveLength(1);
    expect(String(queued?._id ?? queued?.id)).toBe(String(dedupeRows[0]._id));
  });

  it('never exposes API keys', async () => {
    const { tokens } = await fetchCsrf();
    const response = await placeOrder(orderPayload(), tokens);
    expect(JSON.stringify(response.body)).not.toContain('BREVO_API_KEY');
    expect(JSON.stringify(response.body)).not.toContain('api-key');
  });
});


describe('Brevo reservation/table booking notifications', () => {
  it('queues and sends reservation admin notification with details and Reply-To', async () => {
    const { tokens } = await fetchCsrf();
    const payload = reservationPayload();
    const response = await placeReservation(payload, tokens);
    const reservation = response.body.data.reservation;

    const notifications = await EmailOutbox.find({ template: 'reservation_admin_notification' });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].to).toBe('jeanremymiami@gmail.com');
    expect(notifications[0].dedupeKey).toBe(`reservation-admin-notification:${reservation.id}`);
    expect(notifications[0].payload.replyTo.email).toBe(payload.email.toLowerCase());

    const result = await processEmailOutbox({ limit: 10 });
    expect(result.skipped).toBe(false);
    const adminCall = sendEmailMock.mock.calls
      .map(([m]) => m)
      .find((m) => String(m.subject) === `New FAB FOODS reservation ${reservation.reference}`);
    expect(adminCall).toBeTruthy();
    expect(adminCall.to).toBe('jeanremymiami@gmail.com');
    expect(adminCall.replyTo.email).toBe(payload.email.toLowerCase());
    expect(adminCall.html).toContain(reservation.reference);
    expect(adminCall.html).toContain(payload.name);
    expect(adminCall.html).toContain(payload.phone);
    expect(adminCall.html).toContain(payload.date);
    expect(adminCall.html).toContain('19:30');
    expect(adminCall.html).toContain('Africa/Kigali');
    expect(adminCall.html).toContain('4');
    expect(adminCall.html).toContain('Window table please');
    expect(adminCall.html).toContain('/admin/reservations');
    expect(adminCall.text).toContain(reservation.reference);
  });

  it('table booking shares reservation flow without duplicate admin notification', async () => {
    const { tokens } = await fetchCsrf();
    const response = await placeReservation(reservationPayload(), tokens);
    const reservation = response.body.data.reservation;
    const dedupeKey = `reservation-admin-notification:${reservation.id}`;
    expect(await EmailOutbox.countDocuments({ dedupeKey })).toBe(1);

    const { enqueueEmail } = await import('../src/services/email.service.js');
    await enqueueEmail({
      to: 'jeanremymiami@gmail.com',
      template: 'reservation_admin_notification',
      payload: { reservation },
      dedupeKey,
      reservation: reservation.id,
    });
    expect(await EmailOutbox.countDocuments({ dedupeKey })).toBe(1);

    await processEmailOutbox({ limit: 10 });
    const sends = sendEmailMock.mock.calls.filter(([m]) => String(m.subject) === `New FAB FOODS reservation ${reservation.reference}`);
    expect(sends).toHaveLength(1);
  });

  it('keeps reservation successful when Brevo fails and handles invalid customer email safely', async () => {
    sendEmailMock.mockImplementation(async ({ subject }) => {
      if (String(subject).startsWith('New FAB FOODS reservation ')) throw new Error('Brevo temporary failure');
      return { messageId: 'ok' };
    });
    const { tokens } = await fetchCsrf();
    const ok = await placeReservation(reservationPayload(), tokens);
    expect(ok.body.data.reservation.reference).toMatch(/^RS-\d{6}-\d{3}$/);
    expect(await Reservation.countDocuments()).toBe(1);
    await processEmailOutbox({ limit: 10 });
    const failed = await EmailOutbox.findOne({ template: 'reservation_admin_notification' });
    expect(failed.attempts).toBeGreaterThanOrEqual(1);
    expect(failed.lastError).toContain('Brevo temporary failure');

    const bad = await request(app)
      .post(`${API}/reservations`)
      .set('Cookie', Object.entries(tokens).filter(([n,v])=>n.startsWith('ff_')&&v).map(([n,v])=>`${n}=${v}`).join('; '))
      .set('X-CSRF-Token', tokens.ff_csrf)
      .send(reservationPayload({ email: 'bad-email' }));
    expect(bad.status).toBe(400);
  });

  it('never exposes API keys in reservation responses', async () => {
    const { tokens } = await fetchCsrf();
    const response = await placeReservation(reservationPayload(), tokens);
    expect(JSON.stringify(response.body)).not.toContain('BREVO_API_KEY');
    expect(JSON.stringify(response.body)).not.toContain('api-key');
  });
});
