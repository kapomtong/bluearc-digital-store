export function buildOtpGmailHtml(params: {
  brandName: string;
  email: string;
  otp: string;
  perkSummary?: string;
}) {
  const { brandName, email, otp, perkSummary } = params;
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>รหัสยืนยันอีเมล ${brandName}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Noto Sans Thai',sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f6fb;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#0b2447 0%,#0b5ca8 55%,#0ea5e9 100%);padding:28px 28px 24px;text-align:center;color:#ffffff;">
              <div style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,0.16);font-size:12px;font-weight:700;letter-spacing:0.5px;margin-bottom:10px;">
                ${brandName.toUpperCase()} · EMAIL VERIFICATION
              </div>
              <h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:800;">ยืนยันอีเมลของคุณ</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">
                สวัสดีครับ <strong>${email}</strong> 👋
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                กรอกรหัส OTP 6 หลักด้านล่างนี้ในหน้าโปรไฟล์ของคุณเพื่อยืนยันอีเมลให้เรียบร้อย:
              </p>
              <div style="margin:0 0 22px;padding:18px;border-radius:16px;background:linear-gradient(135deg,#f0f9ff 0%,#e0f2fe 100%);border:1.5px dashed #38bdf8;text-align:center;">
                <div style="font-size:11px;font-weight:700;color:#0369a1;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">รหัส OTP ของคุณ (ใช้ได้ใน 10 นาที)</div>
                <div style="font-size:34px;font-weight:900;letter-spacing:10px;color:#0b2447;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${otp}</div>
              </div>
              ${perkSummary ? `<div style="margin:0 0 20px;padding:12px 16px;border-radius:12px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:13px;line-height:1.5;">🎁 <strong>สิทธิพิเศษหลังยืนยันอีเมล:</strong> ${perkSummary}</div>` : ""}
              <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
                หากคุณไม่ได้เป็นผู้ขอรหัสนี้ สามารถละเว้นอีเมลนี้ได้เลยครับ
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#94a3b8;">
              ส่งโดยระบบอัตโนมัติของร้าน ${brandName}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendOtpEmailIfConfigured(params: {
  to: string;
  brandName: string;
  otp: string;
  perkSummary?: string;
}): Promise<{ sent: boolean; provider: string }> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || `${params.brandName} <onboarding@resend.dev>`).trim();
  if (!apiKey) {
    return { sent: false, provider: "preview" };
  }
  const html = buildOtpGmailHtml({
    brandName: params.brandName,
    email: params.to,
    otp: params.otp,
    perkSummary: params.perkSummary,
  });
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.to],
        subject: `[${params.brandName}] รหัส OTP ยืนยันอีเมลของคุณ: ${params.otp}`,
        html,
      }),
      signal: AbortSignal.timeout(10000),
    });
    return { sent: res.ok, provider: res.ok ? "resend" : "preview" };
  } catch {
    return { sent: false, provider: "preview" };
  }
}
