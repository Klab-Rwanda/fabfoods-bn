import env from '../config/env.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function money(amount, currency = 'RWF') {
  return `${Number(amount ?? 0).toLocaleString('en-RW')} ${currency}`;
}

function isAbsoluteHttpUrl(value) {
  return /^https?:\/\//i.test(String(value ?? '').trim());
}

function isLocalhostUrl(value) {
  return /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(String(value ?? '').trim());
}

const EMAIL_LOGO = Object.freeze({
  srcPath: '/brand/fab-foods-logo.webp',
  width: 200,
  height: 58,
  alt: 'FAB FOODS',
});

function pickPublicHttpUrl(...values) {
  for (const value of values) {
    const candidate = String(value || '').trim().replace(/\/+$/, '');
    if (isAbsoluteHttpUrl(candidate) && !isLocalhostUrl(candidate)) return candidate;
  }
  return '';
}

export function resolveEmailLogoUrl() {
  const configured = pickPublicHttpUrl(env.EMAIL_LOGO_URL, process.env.EMAIL_LOGO_URL);
  if (configured) return configured;
  const base = pickPublicHttpUrl(env.PUBLIC_BASE_URL, process.env.PUBLIC_BASE_URL, env.clientOrigins?.[0]);
  if (base) return `${base}${EMAIL_LOGO.srcPath}`;
  return '';
}

function formatDateTime(value) {
  if (!value) return 'Unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return new Intl.DateTimeFormat('en-RW', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Kigali',
  }).format(date);
}

function formatKigaliDateTime(date, time) {
  if (!date || !time) return 'Unavailable';
  const dt = new Date(`${date}T${time}:00+02:00`);
  if (Number.isNaN(dt.getTime())) return `${date} ${time} (Africa/Kigali)`;
  return `${new Intl.DateTimeFormat('en-RW', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Kigali' }).format(dt)} (Africa/Kigali)`;
}

function detailRows(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0;">${rows
    .map(
      ([label, value]) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #ece3d6;color:#6b5a48;font-size:13px;font-weight:600;width:170px;vertical-align:top;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(label)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #ece3d6;color:#2b2118;font-size:14px;line-height:1.6;vertical-align:top;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(value ?? '')}</td>
      </tr>`,
    )
    .join('')}</table>`;
}

function section(title, content) {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border:1px solid #eadfce;border-radius:12px;background:#fffdfa;margin:0 0 20px 0;">
      <tr>
        <td style="padding:20px 22px;">
          <p style="margin:0 0 14px 0;font-size:12px;line-height:1.4;letter-spacing:1.2px;text-transform:uppercase;color:#8a6a43;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(title)}</p>
          ${content}
        </td>
      </tr>
    </table>`;
}

function statusBadge(label) {
  return `<span style="display:inline-block;padding:6px 12px;border-radius:999px;background:#efe4d3;color:#5a4328;font-size:12px;font-weight:700;letter-spacing:0.3px;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(label)}</span>`;
}

function button(label, url) {
  const safeUrl = isAbsoluteHttpUrl(url) ? String(url) : '';
  if (!safeUrl) return '';
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 0 0;">
      <tr>
        <td align="center" style="border-radius:8px;background:#2b2118;">
          <a href="${escapeHtml(safeUrl)}" style="display:inline-block;padding:14px 22px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(label)}</a>
        </td>
      </tr>
    </table>`;
}

function preheader(text) {
  const safe = escapeHtml(text);
  return `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${safe}</div>`;
}

function layout({ title, preview, reference, body, footerNote }) {
  const logoUrl = resolveEmailLogoUrl();
  const logo = logoUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto;border-collapse:separate;"><tr><td align="center" style="background:#f7f1e8;padding:10px 16px;border-radius:10px;line-height:0;"><img src="${escapeHtml(logoUrl)}" alt="${EMAIL_LOGO.alt}" width="${EMAIL_LOGO.width}" height="${EMAIL_LOGO.height}" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;width:${EMAIL_LOGO.width}px;max-width:100%;height:auto;color:#2b2118;font-size:16px;font-family:Georgia,'Times New Roman',serif;" /></td></tr></table>`
    : `<div style="font-size:30px;line-height:1;font-weight:700;letter-spacing:2px;color:#f5efe6;font-family:Georgia,'Times New Roman',serif;">FAB FOODS</div>`;
  const ref = reference
    ? `<p style="margin:14px 0 0 0;font-size:12px;line-height:1.5;letter-spacing:1px;text-transform:uppercase;color:#8a6a43;font-weight:700;font-family:Arial,Helvetica,sans-serif;">Reference: ${escapeHtml(reference)}</p>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f4efe6;color:#2b2118;">
    ${preheader(preview || title)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe6;margin:0;padding:0;width:100%;">
      <tr>
        <td align="center" style="padding:28px 12px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border-collapse:separate;">
            <tr>
              <td style="background:#221a14;padding:30px 24px 26px 24px;border-radius:16px 16px 0 0;text-align:center;">
                ${logo}
                <p style="margin:12px 0 0 0;font-size:12px;line-height:1.5;letter-spacing:1.6px;text-transform:uppercase;color:#d8c3a3;font-family:Arial,Helvetica,sans-serif;">Restaurant &amp; Coffee House</p>
                <p style="margin:6px 0 0 0;font-size:12px;line-height:1.5;color:#cbb491;font-family:Arial,Helvetica,sans-serif;">Kigali, Rwanda</p>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff;padding:34px 30px;border-left:1px solid #e7dccb;border-right:1px solid #e7dccb;">
                ${ref}
                <h1 style="margin:${reference ? '10px' : '0'} 0 18px 0;font-size:28px;line-height:1.25;color:#221a14;font-weight:700;font-family:Georgia,'Times New Roman',serif;">${escapeHtml(title)}</h1>
                ${body}
              </td>
            </tr>
            <tr>
              <td style="background:#fbf8f3;padding:22px 30px;border:1px solid #e7dccb;border-top:0;border-radius:0 0 16px 16px;text-align:center;">
                <p style="margin:0 0 8px 0;font-size:13px;line-height:1.6;color:#5d4c3b;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(footerNote || 'This message was sent by FAB FOODS.')}</p>
                <p style="margin:0;font-size:12px;line-height:1.6;color:#7a6957;font-family:Arial,Helvetica,sans-serif;">FAB FOODS &bull; Restaurant &amp; Coffee House &bull; Kigali, Rwanda</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function orderItemsTable(order) {
  const rows = (order.items ?? [])
    .map((item) => {
      const summary = item.selectionSummary?.length
        ? `<div style="margin-top:4px;color:#7a6957;font-size:12px;line-height:1.5;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(item.selectionSummary.join(', '))}</div>`
        : '';
      return `<tr>
        <td style="padding:12px 0;border-bottom:1px solid #ece3d6;vertical-align:top;font-family:Arial,Helvetica,sans-serif;">
          <div style="font-size:14px;line-height:1.5;color:#2b2118;font-weight:600;">${escapeHtml(item.name)}</div>
          ${summary}
          <div style="margin-top:4px;color:#7a6957;font-size:12px;line-height:1.5;">Qty ${Number(item.quantity ?? 0)} &times; ${money(item.unitPrice, order.currency)}</div>
        </td>
        <td align="right" style="padding:12px 0;border-bottom:1px solid #ece3d6;vertical-align:top;font-size:14px;color:#2b2118;font-weight:600;font-family:Arial,Helvetica,sans-serif;">${money(item.lineTotal, order.currency)}</td>
      </tr>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    ${rows}
    <tr><td style="padding:14px 0 4px 0;color:#6b5a48;font-size:14px;font-family:Arial,Helvetica,sans-serif;">Subtotal</td><td align="right" style="padding:14px 0 4px 0;color:#2b2118;font-size:14px;font-family:Arial,Helvetica,sans-serif;">${money(order.subtotal, order.currency)}</td></tr>
    ${order.deliveryFee ? `<tr><td style="padding:4px 0;color:#6b5a48;font-size:14px;font-family:Arial,Helvetica,sans-serif;">Delivery fee</td><td align="right" style="padding:4px 0;color:#2b2118;font-size:14px;font-family:Arial,Helvetica,sans-serif;">${money(order.deliveryFee, order.currency)}</td></tr>` : ''}
    <tr><td style="padding:10px 0 0 0;color:#221a14;font-size:16px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">Total</td><td align="right" style="padding:10px 0 0 0;color:#221a14;font-size:16px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${money(order.total, order.currency)}</td></tr>
  </table>`;
}

function fulfillmentDetails(order) {
  const type = String(order.fulfillmentType ?? '').replaceAll('_', ' ');
  if (order.fulfillmentType !== 'delivery') return `<p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;"><strong>Fulfillment:</strong> ${escapeHtml(type || 'Pickup')}</p>`;
  const address = order.deliveryAddress?.line1
    ? `${order.deliveryAddress.line1}${order.deliveryAddress.notes ? ` (${order.deliveryAddress.notes})` : ''}`
    : 'Address not provided';
  return `<p style="margin:0 0 8px 0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;"><strong>Fulfillment:</strong> ${escapeHtml(type || 'Delivery')}</p><p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;"><strong>Delivery address:</strong> ${escapeHtml(address)}</p>`;
}

function customerRows(order) {
  return detailRows([
    ['Name', order.customer?.name || 'Not provided'],
    ['Email', order.customer?.email || 'Not provided'],
    ['Phone', order.customer?.phone || 'Not provided'],
  ]);
}

function plainOrderLines(order) {
  return (order.items ?? [])
    .map((item) => {
      const summary = item.selectionSummary?.length ? ` (${item.selectionSummary.join(', ')})` : '';
      return `- ${item.name}${summary} x${item.quantity} @ ${money(item.unitPrice, order.currency)} = ${money(item.lineTotal, order.currency)}`;
    })
    .join('\n');
}

const builders = {
  admin_invitation: (payload) => {
    const inviteUrl = String(payload.inviteUrl ?? '');
    return {
      subject: "You've been invited to administer FAB FOODS",
      html: layout({
        title: 'Administrator invitation',
        preview: 'You have been invited to administer FAB FOODS.',
        body: `
          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(payload.name)},</p>
          <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;"><strong>${escapeHtml(payload.inviterName || 'A FAB FOODS administrator')}</strong> has invited you to become an administrator for FAB FOODS. This role provides access to the administrator dashboard and management tools according to assigned permissions.</p>
          ${section('Invitation details', detailRows([
            ['Role', 'Administrator (ADMIN)'],
            ['Invited by', payload.inviterName || 'FAB FOODS administrator'],
            ['Expires', payload.expiresAt || 'See invitation details'],
          ]))}
          <p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Use the secure button below to accept your invitation and activate your administrator account.</p>
          ${button('Accept administrator invitation', inviteUrl)}
          <p style="margin:18px 0 0 0;font-size:13px;line-height:1.7;color:#7a6957;font-family:Arial,Helvetica,sans-serif;">This secure invitation link expires on <strong>${escapeHtml(payload.expiresAt)}</strong> and can be used once.</p>
          <p style="margin:12px 0 0 0;font-size:13px;line-height:1.7;color:#7a6957;font-family:Arial,Helvetica,sans-serif;">If you did not expect this invitation, you can safely ignore this message.</p>
        `,
        footerNote: 'This invitation was sent by FAB FOODS for administrator account activation.',
      }),
      text: [
        `Hello ${payload.name},`,
        `${payload.inviterName || 'A FAB FOODS administrator'} has invited you to become an administrator for FAB FOODS.`,
        'Role: Administrator (ADMIN)',
        `Expires: ${payload.expiresAt}`,
        `Accept at ${inviteUrl}`,
        'This secure invitation link can be used once. If you did not expect it, you can ignore this message.',
      ].join('\n'),
    };
  },

  account_registered: (payload) => ({
    subject: 'Welcome to FAB FOODS',
    html: layout({
      title: 'Welcome to FAB FOODS',
      preview: 'Your FAB FOODS account has been created.',
      body: `
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(payload.name)},</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Your FAB FOODS account has been created successfully. You can now place orders, submit table requests, and track your activity with ease.</p>
        ${section('Account', `<p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">We're glad to have you with us. If you need assistance, please contact FAB FOODS directly.</p>`)}
      `,
    }),
    text: `Hello ${payload.name},\nYour FAB FOODS account has been created successfully. You can now place orders and submit table requests.`,
  }),

  order_confirmation: (payload) => {
    const { order } = payload;
    return {
      subject: `Order ${order.orderNumber} received`,
      html: layout({
        title: 'Order received',
        preview: `Your FAB FOODS order ${order.orderNumber} has been received.`,
        reference: order.orderNumber,
        body: `
          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(order.customer?.name ?? 'Customer')},</p>
          <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Thank you for your order. We have received your ${escapeHtml(String(order.fulfillmentType ?? '').replaceAll('_', ' '))} request and the restaurant will review it before preparation.</p>
          ${section('Order details', detailRows([
            ['Date & time', `${formatDateTime(order.createdAt)} (Africa/Kigali)`],
            ['Order type', String(order.fulfillmentType ?? '').replaceAll('_', ' ')],
            ['Payment', `${String(order.paymentMethod ?? '').replaceAll('_', ' ')} (${String(order.paymentStatus ?? '')})`],
          ]))}
          ${section('Items', orderItemsTable(order))}
          ${section('Fulfillment', fulfillmentDetails(order))}
          ${order.notes ? section('Notes', `<p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(order.notes)}</p>`) : ''}
        `,
      }),
      text: [
        `Hello ${order.customer?.name ?? 'Customer'},`,
        `Your FAB FOODS order ${order.orderNumber} has been received.`,
        `Date/time: ${formatDateTime(order.createdAt)} (Africa/Kigali)`,
        `Fulfillment: ${String(order.fulfillmentType ?? '').replaceAll('_', ' ')}`,
        'Items:',
        plainOrderLines(order),
        `Total: ${money(order.total, order.currency)}`,
        `Payment: ${String(order.paymentMethod ?? '').replaceAll('_', ' ')} (${String(order.paymentStatus ?? '')})`,
        order.notes ? `Notes: ${order.notes}` : null,
      ].filter(Boolean).join('\n'),
    };
  },

  order_admin_notification: (payload) => {
    const { order } = payload;
    const dashboardUrl = payload.dashboardUrl ? String(payload.dashboardUrl) : null;
    const missingCustomerEmail = !order.customer?.email;
    const replyNote = missingCustomerEmail
      ? '<p style="margin:0;font-size:13px;line-height:1.7;color:#7a6957;font-family:Arial,Helvetica,sans-serif;"><strong>Reply-To:</strong> Not set because the customer email is missing or invalid. Contact the customer by phone or confirm the email in the order record.</p>'
      : `<p style="margin:0;font-size:13px;line-height:1.7;color:#7a6957;font-family:Arial,Helvetica,sans-serif;"><strong>Reply-To:</strong> ${escapeHtml(order.customer.email)}. Clicking Reply in your email app should address the customer.</p>`;
    return {
      subject: `New FAB FOODS order ${order.orderNumber}`,
      html: layout({
        title: 'New order received',
        preview: `New FAB FOODS order ${order.orderNumber} requires attention.`,
        reference: order.orderNumber,
        body: `
          <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">A new customer order has been placed and saved successfully. Review the details below and take action in the admin dashboard if needed.</p>
          ${section('Order summary', detailRows([
            ['Order reference', order.orderNumber],
            ['Date & time', `${formatDateTime(order.createdAt)} (Africa/Kigali)`],
            ['Order type', String(order.fulfillmentType ?? '').replaceAll('_', ' ')],
            ['Payment', `${String(order.paymentMethod ?? '').replaceAll('_', ' ')} (${String(order.paymentStatus ?? '')})`],
          ]))}
          ${section('Customer', `${customerRows(order)}<div style="margin-top:14px;">${replyNote}</div>`)}
          ${section('Fulfillment', fulfillmentDetails(order))}
          ${section('Items', orderItemsTable(order))}
          ${section('Customer notes', `<p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(order.notes || 'None provided.')}</p>`)}
          ${dashboardUrl ? button('Open order in admin dashboard', dashboardUrl) : section('Admin dashboard', `<p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Open the Orders page in the FAB FOODS admin dashboard and locate the order reference above.</p>`)}
        `,
        footerNote: 'Internal administrator notification from FAB FOODS.',
      }),
      text: [
        `New FAB FOODS order ${order.orderNumber}`,
        `Date/time: ${formatDateTime(order.createdAt)} (Africa/Kigali)`,
        `Customer: ${order.customer?.name ?? ''}`,
        `Email: ${order.customer?.email ?? 'Not provided'}`,
        `Phone: ${order.customer?.phone ?? 'Not provided'}`,
        missingCustomerEmail ? 'Reply-To: not set because customer email is missing or invalid.' : `Reply-To: ${order.customer.email}`,
        `Fulfillment: ${String(order.fulfillmentType ?? '').replaceAll('_', ' ')}`,
        order.deliveryAddress?.line1 ? `Delivery address: ${order.deliveryAddress.line1}` : null,
        'Items:',
        plainOrderLines(order),
        `Total: ${money(order.total, order.currency)}`,
        `Payment: ${String(order.paymentMethod ?? '').replaceAll('_', ' ')} (${String(order.paymentStatus ?? '')})`,
        `Customer notes: ${order.notes || 'None provided.'}`,
        dashboardUrl ? `Admin dashboard: ${dashboardUrl}` : 'Admin dashboard: locate the order in FAB FOODS admin Orders.',
      ].filter(Boolean).join('\n'),
    };
  },

  payment_confirmation: (payload) => ({
    subject: `Payment confirmed for order ${payload.order.orderNumber}`,
    html: layout({
      title: 'Payment confirmed',
      preview: `Payment confirmed for FAB FOODS order ${payload.order.orderNumber}.`,
      reference: payload.order.orderNumber,
      body: `
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(payload.order.customer?.name ?? 'Customer')},</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">We have confirmed your payment for order <strong>${escapeHtml(payload.order.orderNumber)}</strong>.</p>
        ${section('Payment details', detailRows([
          ['Order reference', payload.order.orderNumber],
          ['Amount paid', money(payload.order.total, payload.order.currency)],
          ['Payment status', String(payload.order.paymentStatus ?? 'paid')],
        ]))}
      `,
    }),
    text: `Hello ${payload.order.customer?.name ?? 'Customer'},\nPayment confirmed for order ${payload.order.orderNumber}. Amount: ${money(payload.order.total, payload.order.currency)}.`,
  }),

  order_status_update: (payload) => ({
    subject: `Order ${payload.order.orderNumber}: ${payload.statusLabel}`,
    html: layout({
      title: 'Order status update',
      preview: `Your FAB FOODS order ${payload.order.orderNumber} is now ${payload.statusLabel}.`,
      reference: payload.order.orderNumber,
      body: `
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(payload.order.customer?.name ?? 'Customer')},</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">There is an update to your FAB FOODS order.</p>
        ${section('Status', `<p style="margin:0 0 12px 0;">${statusBadge(payload.statusLabel)}</p><p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(payload.note || 'The restaurant has updated your order status.')}</p>`)}
      `,
    }),
    text: `Hello ${payload.order.customer?.name ?? 'Customer'},\nOrder ${payload.order.orderNumber} is now ${payload.statusLabel}.${payload.note ? ` ${payload.note}` : ''}`,
  }),

  reservation_received: (payload) => ({
    subject: `Table request ${payload.reservation.reference} received`,
    html: layout({
      title: 'Table request received',
      preview: `Your FAB FOODS table request ${payload.reservation.reference} has been received.`,
      reference: payload.reservation.reference,
      body: `
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(payload.reservation.name)},</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">We have received your table request. This is not a confirmed reservation until the restaurant responds.</p>
        ${section('Request details', detailRows([
          ['Reference', payload.reservation.reference],
          ['Date & time', formatKigaliDateTime(payload.reservation.date, payload.reservation.time)],
          ['Guests', payload.reservation.partySize],
          ['Occasion', payload.reservation.occasion || 'None provided'],
          ['Special requests', payload.reservation.specialRequests || 'None provided'],
        ]))}
      `,
    }),
    text: `Hello ${payload.reservation.name},\nTable request ${payload.reservation.reference} received for ${payload.reservation.date} ${payload.reservation.time} (Africa/Kigali), ${payload.reservation.partySize} guests. This is not confirmed until the restaurant responds.`,
  }),

  reservation_admin_notification: (payload) => {
    const { reservation } = payload;
    const dashboardUrl = payload.dashboardUrl ? String(payload.dashboardUrl) : null;
    const adminLocation = payload.adminLocation
      ? String(payload.adminLocation)
      : 'Open the Reservations page in the FAB FOODS admin dashboard and locate the reservation reference above.';
    const rows = [
      ['Reference', reservation.reference],
      ['Submitted', `${formatDateTime(reservation.createdAt)} (Africa/Kigali)`],
      ['Customer name', reservation.name],
      ['Customer email', reservation.email || 'Not provided'],
      ['Customer phone', reservation.phone || 'Not provided'],
      ['Date', reservation.date],
      ['Time', `${reservation.time} (Africa/Kigali)`],
      ['Date & time', formatKigaliDateTime(reservation.date, reservation.time)],
      ['Guests', reservation.partySize],
      ['Occasion', reservation.occasion || 'None provided'],
      ['Notes/special requests', reservation.specialRequests || 'None provided'],
      ['Preparation notes', reservation.preparationNotes || 'None provided'],
      ['Status', reservation.status || 'pending'],
    ];
    return {
      subject: `New FAB FOODS reservation ${reservation.reference}`,
      html: layout({
        title: 'New reservation/table booking',
        preview: `New FAB FOODS reservation ${reservation.reference} received.`,
        reference: reservation.reference,
        body: `
          <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">A new table request has been saved. Review the details below and respond in the admin dashboard.</p>
          ${section('Reservation details', detailRows(rows))}
          ${section('Reply', `<p style="margin:0;font-size:13px;line-height:1.7;color:#7a6957;font-family:Arial,Helvetica,sans-serif;">${reservation.email ? `<strong>Reply-To:</strong> ${escapeHtml(reservation.email)}. Clicking Reply in your email app should address the customer.` : '<strong>Reply-To:</strong> Not set because the customer email is missing or invalid. Contact the customer by phone if needed.'}</p>`)}
          ${dashboardUrl ? button('Open reservation in admin dashboard', dashboardUrl) : section('Admin dashboard', `<p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(adminLocation)}</p>`)}
        `,
        footerNote: 'Internal administrator notification from FAB FOODS.',
      }),
      text: [
        `New FAB FOODS reservation ${reservation.reference}`,
        ...rows.map(([label, value]) => `${label}: ${value}`),
        reservation.email ? `Reply-To: ${reservation.email}` : 'Reply-To: not set because customer email is missing or invalid.',
        dashboardUrl ? `Admin dashboard: ${dashboardUrl}` : `Admin dashboard: ${adminLocation}`,
      ].join('\n'),
    };
  },

  reservation_decision: (payload) => ({
    subject: `Table request ${payload.reservation.reference}: ${payload.statusLabel}`,
    html: layout({
      title: 'Table request update',
      preview: `Your FAB FOODS table request ${payload.reservation.reference} is ${payload.statusLabel}.`,
      reference: payload.reservation.reference,
      body: `
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(payload.reservation.name)},</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Your table request has been updated by FAB FOODS.</p>
        ${section('Status', `<p style="margin:0 0 12px 0;">${statusBadge(payload.statusLabel)}</p><p style="margin:0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">${escapeHtml(payload.message || '')}</p>${payload.note ? `<p style="margin:12px 0 0 0;font-size:14px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;"><strong>Note:</strong> ${escapeHtml(payload.note)}</p>` : ''}`)}
      `,
    }),
    text: `Hello ${payload.reservation.name},\nTable request ${payload.reservation.reference} is now ${payload.statusLabel}. ${payload.message ?? ''} ${payload.note ?? ''}`.trim(),
  }),

  reservation_cancelled: (payload) => ({
    subject: `Table request ${payload.reservation.reference} cancelled`,
    html: layout({
      title: 'Table request cancelled',
      preview: `Your FAB FOODS table request ${payload.reservation.reference} was cancelled.`,
      reference: payload.reservation.reference,
      body: `
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Hello ${escapeHtml(payload.reservation.name)},</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.7;color:#3d3126;font-family:Arial,Helvetica,sans-serif;">Your table request has been cancelled.</p>
        ${section('Reservation details', detailRows([
          ['Reference', payload.reservation.reference],
          ['Date & time', formatKigaliDateTime(payload.reservation.date, payload.reservation.time)],
          ['Guests', payload.reservation.partySize],
          ['Note', payload.note || 'None provided'],
        ]))}
      `,
    }),
    text: `Hello ${payload.reservation.name},\nTable request ${payload.reservation.reference} for ${payload.reservation.date} ${payload.reservation.time} (Africa/Kigali) has been cancelled.${payload.note ? ` Note: ${payload.note}` : ''}`,
  }),
};

export function renderEmailTemplate(template, payload) {
  const builder = builders[template];
  if (!builder) throw new Error(`Unknown email template: ${template}`);
  return builder(payload);
}

export const EMAIL_TEMPLATE_NAMES = Object.freeze(Object.keys(builders));

export default renderEmailTemplate;
