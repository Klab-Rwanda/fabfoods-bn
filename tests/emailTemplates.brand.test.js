import { describe, expect, it, beforeEach } from 'vitest';
import env from '../src/config/env.js';
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate, resolveEmailLogoUrl } from '../src/emails/templates.js';

function sampleOrder() {
  return {
    orderNumber: 'FF-261204-000001',
    createdAt: '2026-12-04T07:30:00.000Z',
    fulfillmentType: 'delivery',
    paymentMethod: 'mobile_money',
    paymentStatus: 'pending',
    currency: 'RWF',
    subtotal: 8000,
    deliveryFee: 2000,
    total: 10000,
    notes: '<script>alert(1)</script>',
    customer: { name: '<b>Jane</b>', email: 'jane@example.com', phone: '+250788123456' },
    deliveryAddress: { line1: 'KG 123 <St>', notes: 'Gate <2>' },
    items: [{ name: 'French <Fries>', quantity: 2, unitPrice: 4000, lineTotal: 8000, selectionSummary: ['Spicy <Hot>'] }],
  };
}
function sampleReservation() {
  return {
    reference: 'RS-261204-100',
    createdAt: '2026-12-04T07:30:00.000Z',
    name: '<Guest>',
    email: 'guest@example.com',
    phone: '+250788654321',
    date: '2026-12-10',
    time: '19:30',
    partySize: 4,
    occasion: 'Birthday <vip>',
    specialRequests: 'Window <table>',
    preparationNotes: 'No <nuts>',
    status: 'pending',
  };
}

const payloads = {
  admin_invitation: { name: '<Admin>', inviterName: '<Owner>', inviteUrl: 'https://example.com/admin/accept-invitation#invitation=tok', expiresAt: '2026-12-06 09:00 UTC' },
  account_registered: { name: '<User>' },
  order_confirmation: { order: sampleOrder() },
  order_admin_notification: { order: sampleOrder(), dashboardUrl: 'https://example.com/admin/orders' },
  payment_confirmation: { order: sampleOrder() },
  order_status_update: { order: sampleOrder(), statusLabel: 'Preparing', note: 'On it <now>' },
  reservation_received: { reservation: sampleReservation() },
  reservation_admin_notification: { reservation: sampleReservation(), dashboardUrl: 'https://example.com/admin/reservations' },
  reservation_decision: { reservation: sampleReservation(), statusLabel: 'Confirmed', message: 'See you <soon>', note: 'Table <1>' },
  reservation_cancelled: { reservation: sampleReservation(), note: 'Cancelled <reason>' },
};

describe('email template branding', () => {
  beforeEach(() => {
    try { env.EMAIL_LOGO_URL = 'https://cdn.example.com/fab-foods-logo.webp'; } catch { process.env.EMAIL_LOGO_URL = 'https://cdn.example.com/fab-foods-logo.webp'; }
    try { env.PUBLIC_BASE_URL = 'https://example.com'; } catch { process.env.PUBLIC_BASE_URL = 'https://example.com'; }
  });

  it('covers all templates with shared branding layout', () => {
    expect(EMAIL_TEMPLATE_NAMES).toEqual(expect.arrayContaining(Object.keys(payloads)));
    for (const name of EMAIL_TEMPLATE_NAMES) {
      const rendered = renderEmailTemplate(name, payloads[name]);
      expect(rendered.subject).toBeTruthy();
      expect(rendered.html).toContain('FAB FOODS');
      expect(rendered.html).toContain('Kigali, Rwanda');
      expect(rendered.html).toContain('max-width:600px');
      expect(rendered.html).toContain('https://cdn.example.com/fab-foods-logo.webp');
      expect(rendered.html).toContain('alt="FAB FOODS"');
      expect(rendered.html).toContain('width="200"');
      expect(rendered.html).toContain('height="58"');
      expect(rendered.html).toContain('width:200px;max-width:100%;height:auto;');
      expect(rendered.text.length).toBeGreaterThan(20);
      expect(rendered.html).not.toContain('localhost');
      expect(rendered.html).not.toContain('src="/');
    }
  });

  it('falls back when logo URL is missing/local', () => {
    try { env.EMAIL_LOGO_URL = 'http://localhost:5173/brand/fab-foods-logo.webp'; } catch { process.env.EMAIL_LOGO_URL = 'http://localhost:5173/brand/fab-foods-logo.webp'; }
    try { env.PUBLIC_BASE_URL = 'http://localhost:5173'; } catch { process.env.PUBLIC_BASE_URL = 'http://localhost:5173'; }
    expect(resolveEmailLogoUrl()).toBe('');
    const html = renderEmailTemplate('account_registered', { name: 'User' }).html;
    expect(html).not.toContain('<img');
    expect(html).toContain('FAB FOODS');
  });

  it('uses the official FAB FOODS logo path from a public base URL', () => {
    try { env.EMAIL_LOGO_URL = ''; } catch { process.env.EMAIL_LOGO_URL = ''; }
    try { env.PUBLIC_BASE_URL = 'https://fab-foods-restaurant-web.onrender.com/'; } catch { process.env.PUBLIC_BASE_URL = 'https://fab-foods-restaurant-web.onrender.com/'; }
    expect(resolveEmailLogoUrl()).toBe('https://fab-foods-restaurant-web.onrender.com/brand/fab-foods-logo.webp');
    const html = renderEmailTemplate('account_registered', { name: 'User' }).html;
    expect(html).toContain('https://fab-foods-restaurant-web.onrender.com/brand/fab-foods-logo.webp');
    expect(html).toContain('width="200"');
    expect(html).toContain('height="58"');
    expect(html).not.toContain('localhost');
  });

  it('escapes customer-provided HTML', () => {
    for (const name of EMAIL_TEMPLATE_NAMES) {
      const html = renderEmailTemplate(name, payloads[name]).html;
      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).not.toContain('<b>Jane</b>');
      expect(html).not.toContain('<Guest>');
    }
    const orderHtml = renderEmailTemplate('order_admin_notification', payloads.order_admin_notification).html;
    expect(orderHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(orderHtml).toContain('&lt;b&gt;Jane&lt;/b&gt;');
  });

  it('includes key content for admin and invitation emails', () => {
    const invite = renderEmailTemplate('admin_invitation', payloads.admin_invitation);
    expect(invite.html).toContain('Accept administrator invitation');
    expect(invite.html).toContain(payloads.admin_invitation.inviteUrl);
    expect(invite.text).toContain(payloads.admin_invitation.inviteUrl);

    const order = renderEmailTemplate('order_admin_notification', payloads.order_admin_notification);
    expect(order.html).toContain('Open order in admin dashboard');
    expect(order.html).toContain('FF-261204-000001');
    expect(order.html).toContain('Africa/Kigali');
    const reservation = renderEmailTemplate('reservation_admin_notification', payloads.reservation_admin_notification);
    expect(reservation.html).toContain('Open reservation in admin dashboard');
    expect(reservation.html).toContain('RS-261204-100');
  });
});
