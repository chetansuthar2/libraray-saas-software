import { getReceiptPdfBase64 } from './receiptPdf';

async function safeJson(res) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

function normalizeServerError(err) {
  const msg = String(err?.message || '');
  if (
    msg.includes('Failed to fetch') ||
    msg.includes('NetworkError') ||
    msg.includes('ECONNREFUSED')
  ) {
    return 'Email API is unreachable right now. Please try again.';
  }
  return msg || 'Email service unreachable.';
}

export async function fetchSmtpConfig() {
  try {
    const res = await fetch('/api/smtp');
    if (!res.ok) {
      return { ok: false, offline: true, error: 'Mail server not running.' };
    }
    const data = await safeJson(res);
    return { ok: true, config: data.config };
  } catch (err) {
    return { ok: false, offline: true, error: normalizeServerError(err) };
  }
}

export async function saveSmtpConfig(payload) {
  try {
    const res = await fetch('/api/smtp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not save SMTP settings.' };
    }
    return { ok: true, config: data.config };
  } catch (err) {
    return { ok: false, offline: true, error: normalizeServerError(err) };
  }
}

export async function sendTestSmtpEmail(to) {
  try {
    const res = await fetch('/api/smtp/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Test email failed.' };
    }
    return { ok: true, message: data.message };
  } catch (err) {
    return { ok: false, offline: true, error: normalizeServerError(err) };
  }
}

export async function sendWelcomeStudentEmail({
  student,
  pay,
  plan,
  tenant,
  portalUrl,
}) {
  try {
    let pdfBase64 = '';
    let pdfFileName = '';
    try {
      const pdf = getReceiptPdfBase64(pay, student, plan, tenant);
      pdfBase64 = pdf.base64;
      pdfFileName = pdf.fileName;
    } catch (pdfErr) {
      console.warn('Could not attach PDF receipt to email:', pdfErr);
    }

    const res = await fetch('/api/email/welcome', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student,
        pay,
        plan: plan
          ? {
              id: plan.id,
              name: plan.name,
              days: plan.days,
              price: plan.price,
              shift: plan.shift,
            }
          : null,
        library: {
          name: tenant?.name || 'Library ERP',
          ownerName: tenant?.ownerName || '',
          city: tenant?.city || '',
          phone: tenant?.phone || '',
        },
        portalUrl: portalUrl || (typeof window !== 'undefined' ? window.location.origin : ''),
        pdfBase64,
        pdfFileName,
      }),
    });

    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        code: data.code || 'SEND_FAILED',
        error: data.error || 'Could not send welcome email.',
      };
    }
    return { ok: true, to: data.to, messageId: data.messageId };
  } catch (err) {
    return { ok: false, offline: true, error: normalizeServerError(err) };
  }
}

export async function sendTenantWelcomeEmail({
  tenant,
  plan,
  durationDays,
  platformName,
  supportPhone,
  supportEmail,
  portalUrl,
}) {
  try {
    const res = await fetch('/api/email/tenant-welcome', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenant,
        plan: plan
          ? {
              id: plan.id,
              name: plan.name,
              price: plan.price,
              days: plan.days,
              maxSeats: plan.maxSeats,
              maxStudents: plan.maxStudents,
            }
          : null,
        durationDays,
        platformName: platformName || 'Library ERP',
        supportPhone: supportPhone || '',
        supportEmail: supportEmail || '',
        portalUrl: portalUrl || (typeof window !== 'undefined' ? window.location.origin : ''),
      }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        code: data.code || 'SEND_FAILED',
        error: data.error || 'Could not send library welcome email.',
      };
    }
    return { ok: true, to: data.to, messageId: data.messageId };
  } catch (err) {
    return { ok: false, offline: true, error: normalizeServerError(err) };
  }
}

export async function requestPasswordResetOtp(email) {
  try {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not send OTP.' };
    }
    return { ok: true, message: data.message, accounts: data.accounts || [] };
  } catch (err) {
    return { ok: false, error: normalizeServerError(err) };
  }
}

export async function verifyPasswordResetOtp(email, otp) {
  try {
    const res = await fetch('/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'OTP verification failed.' };
    }
    return { ok: true, accounts: data.accounts || [] };
  } catch (err) {
    return { ok: false, error: normalizeServerError(err) };
  }
}

export async function completePasswordReset({ email, otp, newPassword, accountKey }) {
  try {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp, newPassword, accountKey }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not reset password.' };
    }
    return { ok: true, message: data.message, loginId: data.loginId || '' };
  } catch (err) {
    return { ok: false, error: normalizeServerError(err) };
  }
}
