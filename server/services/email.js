const nodemailer = require('nodemailer');
const SystemSettings = require('../models/SystemSettings');

// Only deliver to mainstream consumer inboxes we trust to accept our mail.
// Anything else (corporate domains, typo'd TLDs, disposable addresses) is skipped
// rather than risking bounces / spam-listing of the sending account.
const ALLOWED_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'outlook.com',
  'hotmail.com',
]);

const isDeliverableEmail = (email) => {
  if (!email || typeof email !== 'string') return false;
  const match = email.trim().toLowerCase().match(/^[^\s@]+@([^\s@]+\.[^\s@]+)$/);
  if (!match) return false;
  return ALLOWED_EMAIL_DOMAINS.has(match[1]);
};

/**
 * Email service to handle sending notifications for scan results.
 * Uses SMTP configuration from database or environment variables.
 */

/**
 * Send a notification email when a scan is completed or failed.
 * @param {string} toEmail - Recipient email address
 * @param {Object} scanDetails - Object containing scan information (type, status, target, etc.)
 */
const sendScanNotification = async (toEmail, scanDetails) => {
  if (!toEmail) {
    console.warn('[EmailService] No recipient email provided. Skipping email notification.');
    return;
  }

  if (!isDeliverableEmail(toEmail)) {
    console.warn(`[EmailService] Recipient "${toEmail}" is not a supported provider (gmail/outlook/hotmail). Skipping email notification.`);
    return;
  }

  const { scanType, status, target, resultSummary, errorMessage, scanId } = scanDetails;
  const isSuccess = status === 'Completed';

  const subject = `[NVMS] ${isSuccess ? 'Scan Completed' : 'Scan Failed'}: ${scanType} on ${target}`;
  
  const htmlContent = `
    <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #ddd; border-radius: 8px; overflow: hidden;">
      <div style="background-color: ${isSuccess ? '#10b981' : '#ef4444'}; color: white; padding: 20px; text-align: center;">
        <h1 style="margin: 0;">Scan ${status}</h1>
      </div>
      <div style="padding: 20px; color: #333;">
        <p>Hello,</p>
        <p>Your network scan has finished with the following details:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #eee; font-weight: bold;">Scan Type:</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee;">${scanType}</td>
          </tr>
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #eee; font-weight: bold;">Target:</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee;">${target}</td>
          </tr>
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #eee; font-weight: bold;">Status:</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee; color: ${isSuccess ? '#10b981' : '#ef4444'}; font-weight: bold;">${status}</td>
          </tr>
          ${resultSummary ? `
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #eee; font-weight: bold;">Summary:</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee;">${resultSummary}</td>
          </tr>` : ''}
          ${errorMessage ? `
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #eee; font-weight: bold;">Error:</td>
            <td style="padding: 10px; border-bottom: 1px solid #eee; color: #ef4444;">${errorMessage}</td>
          </tr>` : ''}
        </table>
        <div style="text-align: center; margin-top: 30px;">
          <a href="http://localhost:3000/scans-history" style="background-color: #0f172a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">View Scan History</a>
        </div>
      </div>
      <div style="background-color: #f9fafb; padding: 15px; text-align: center; font-size: 12px; color: #6b7280; border-top: 1px solid #eee;">
        Sent by NVMS CyberGuard Dashboard. This is an automated notification.
      </div>
    </div>
  `;

  try {
    const settings = await SystemSettings.findOne();
    let transporterConfig = null;
    let fromAddress = `"NVMS Monitoring" <no-reply@nvms.local>`;

    if (settings && settings.smtp && settings.smtp.enabled && settings.smtp.user && settings.smtp.password) {
      transporterConfig = {
        host: settings.smtp.host,
        port: parseInt(settings.smtp.port),
        secure: settings.smtp.secure ?? (parseInt(settings.smtp.port) === 465), // Fallback if undefined
        auth: {
          user: settings.smtp.user,
          pass: settings.smtp.password
        }
      };
      fromAddress = `"NVMS Monitoring" <${settings.smtp.user}>`;
    } else if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      transporterConfig = {
        host: process.env.SMTP_HOST || 'smtp.ethereal.email',
        port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT) : 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS.replace(/\s/g, ''), // strip spaces (Gmail App Password format)
        }
      };
      fromAddress = `"NVMS Monitoring" <${process.env.SMTP_USER}>`;
    }

    if (!transporterConfig) {
      console.log('--- EMAIL NOTIFICATION [DEV MODE] ---');
      console.log(`the email was sent to "${toEmail}"`);
      console.log(`Subject: ${subject}`);
      console.log(`Summary: ${resultSummary || errorMessage}`);
      console.log('------------------------------------');
      return;
    }

    const transporter = nodemailer.createTransport(transporterConfig);

    await transporter.sendMail({
      from: fromAddress,
      to: toEmail,
      subject: subject,
      html: htmlContent,
    });

    console.log(`the email was sent to "${toEmail}"`);
  } catch (error) {
    console.error('[EmailService] Failed to send email:', error);
  }
};

/**
 * Send a 6-digit OTP email for signup verification.
 * @param {string} toEmail - recipient email
 * @param {string} name    - recipient display name
 * @param {string} otp     - the 6-digit code
 */
const sendOtpEmail = async (toEmail, name, otp) => {
  const subject = '[CyberGuard] Your Verification Code';

  const digits = otp.split('').map(d =>
    `<span style="display:inline-block;width:44px;height:56px;line-height:56px;text-align:center;font-size:28px;font-weight:700;border-radius:10px;background:#f1f5f9;border:2px solid #e2e8f0;color:#0f172a;margin:0 4px;">${d}</span>`
  ).join('');

  const htmlContent = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:560px;margin:auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);border:1px solid #e2e8f0;">
      <!-- Header -->
      <div style="background:linear-gradient(135deg,#1e293b 0%,#0f172a 100%);padding:36px 40px;text-align:center;">
        <div style="display:inline-flex;align-items:center;gap:12px;">
          <svg width="36" height="36" fill="#60a5fa" viewBox="0 0 48 48"><path d="M36.7273 44C33.9891 44 31.6043 39.8386 30.3636 33.69C29.123 39.8386 26.7382 44 24 44C21.2618 44 18.877 39.8386 17.6364 33.69C16.3957 39.8386 14.0109 44 11.2727 44C7.25611 44 4 35.0457 4 24C4 12.9543 7.25611 4 11.2727 4C14.0109 4 16.3957 8.16144 17.6364 14.31C18.877 8.16144 21.2618 4 24 4C26.7382 4 29.123 8.16144 30.3636 14.31C31.6043 8.16144 33.9891 4 36.7273 4C40.7439 4 44 12.9543 44 24C44 35.0457 40.7439 44 36.7273 44Z"/></svg>
          <span style="color:#ffffff;font-size:22px;font-weight:800;letter-spacing:-0.5px;">CyberGuard</span>
        </div>
        <p style="color:#94a3b8;margin:10px 0 0;font-size:13px;letter-spacing:0.5px;">NETWORK VULNERABILITY MONITORING SYSTEM</p>
      </div>

      <!-- Body -->
      <div style="padding:40px;">
        <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Verify your email address</h2>
        <p style="color:#475569;margin:0 0 28px;font-size:15px;line-height:1.6;">
          Hi <strong>${name}</strong>, use the 6-digit code below to complete your registration. This code expires in <strong>10 minutes</strong>.
        </p>

        <!-- OTP Block -->
        <div style="text-align:center;padding:28px 20px;background:#f8fafc;border-radius:12px;border:1px dashed #cbd5e1;margin-bottom:28px;">
          <p style="color:#64748b;font-size:12px;font-weight:600;letter-spacing:2px;text-transform:uppercase;margin:0 0 16px;">Your Verification Code</p>
          <div>${digits}</div>
        </div>

        <p style="color:#64748b;font-size:13px;line-height:1.7;margin:0;">
          If you didn't request this, you can safely ignore this email. Someone may have entered your email address by mistake.
        </p>
      </div>

      <!-- Footer -->
      <div style="background:#f8fafc;padding:20px 40px;border-top:1px solid #e2e8f0;text-align:center;">
        <p style="color:#94a3b8;font-size:12px;margin:0;">
          © ${new Date().getFullYear()} CyberGuard Infrastructure Inc. · This is an automated message, do not reply.
        </p>
      </div>
    </div>
  `;

  try {
    const settings = await SystemSettings.findOne();
    let transporterConfig = null;
    let fromAddress = '"CyberGuard" <no-reply@nvms.local>';

    if (settings && settings.smtp && settings.smtp.enabled && settings.smtp.user && settings.smtp.password) {
      transporterConfig = {
        host: settings.smtp.host,
        port: parseInt(settings.smtp.port),
        secure: settings.smtp.secure ?? (parseInt(settings.smtp.port) === 465),
        auth: { user: settings.smtp.user, pass: settings.smtp.password }
      };
      fromAddress = `"CyberGuard" <${settings.smtp.user}>`;
    } else if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      transporterConfig = {
        host: process.env.SMTP_HOST || 'smtp.ethereal.email',
        port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT) : 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS.replace(/\s/g, '') } // strip spaces
      };
      fromAddress = `"CyberGuard" <${process.env.SMTP_USER}>`;
    }

    if (!transporterConfig) {
      console.log('--- OTP EMAIL [DEV MODE] ---');
      console.log(`To: ${toEmail}`);
      console.log(`Subject: ${subject}`);
      console.log(`OTP Code: ${otp}`);
      console.log('----------------------------');
      return;
    }

    const transporter = nodemailer.createTransport(transporterConfig);
    await transporter.sendMail({ from: fromAddress, to: toEmail, subject, html: htmlContent });
    console.log(`[EmailService] OTP email sent to "${toEmail}"`);
  } catch (error) {
    console.error('[EmailService] Failed to send OTP email:', error);
    throw error; // Re-throw so the route can return a meaningful error
  }
};

module.exports = { sendScanNotification, sendOtpEmail };

