const nodemailer = require('nodemailer');
const SystemSettings = require('../models/SystemSettings');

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
          pass: process.env.SMTP_PASS,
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

module.exports = { sendScanNotification };
