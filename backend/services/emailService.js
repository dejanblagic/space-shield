const nodemailer = require('nodemailer');

// Create reusable transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.EMAIL_PORT || '587'),
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/**
 * Send space weather alert email to user
 */
async function sendAlertEmail(user, alertData) {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.warn('Email not configured. Skipping email send.');
    return false;
  }

  try {
    const { severity, message, spaceWeatherData } = alertData;
    
    const subject = `🚨 Space Weather Alert: ${severity} - ${user.companyName}`;
    
    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: ${severity === 'Danger' ? '#dc3545' : '#ffc107'}; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
            .content { background-color: #f8f9fa; padding: 20px; border-radius: 0 0 5px 5px; }
            .alert-box { background-color: white; padding: 15px; margin: 15px 0; border-left: 4px solid ${severity === 'Danger' ? '#dc3545' : '#ffc107'}; }
            .metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 15px 0; }
            .metric { background-color: white; padding: 10px; border-radius: 4px; }
            .metric-label { font-size: 12px; color: #666; }
            .metric-value { font-size: 18px; font-weight: bold; }
            .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>${severity === 'Danger' ? '⚠️ DANGER' : '⚡ CAUTION'}</h1>
              <p>Space Weather Alert</p>
            </div>
            <div class="content">
              <div class="alert-box">
                <h2>Alert Details</h2>
                <p><strong>${message}</strong></p>
              </div>
              
              ${spaceWeatherData ? `
              <div class="metrics">
                <div class="metric">
                  <div class="metric-label">Solar Wind Speed</div>
                  <div class="metric-value">${spaceWeatherData.solarWindSpeed.toFixed(0)} km/s</div>
                </div>
                <div class="metric">
                  <div class="metric-label">K-Index</div>
                  <div class="metric-value">${spaceWeatherData.kIndex.toFixed(1)}</div>
                </div>
                <div class="metric">
                  <div class="metric-label">Atmospheric Drag</div>
                  <div class="metric-value">${spaceWeatherData.atmosphericDrag.toFixed(2)}</div>
                </div>
                <div class="metric">
                  <div class="metric-label">Risk Status</div>
                  <div class="metric-value">${spaceWeatherData.riskStatus}</div>
                </div>
              </div>
              ` : ''}
              
              <p>Please review your satellite operations and take appropriate precautions.</p>
              
              <div class="footer">
                <p>This is an automated alert from Space Weather Alert Platform</p>
                <p>Visit your dashboard for more details and historical data.</p>
              </div>
            </div>
          </div>
        </body>
      </html>
    `;

    const mailOptions = {
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to: user.email,
      subject,
      html: htmlContent,
      text: `${severity} Alert: ${message}\n\nVisit your dashboard for more details.`,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`Alert email sent to ${user.email}: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error(`Error sending email to ${user.email}:`, error.message);
    return false;
  }
}

/**
 * Verify email configuration
 */
async function verifyEmailConfig() {
  try {
    await transporter.verify();
    console.log('Email service is ready');
    return true;
  } catch (error) {
    console.warn('Email service not configured:', error.message);
    return false;
  }
}

module.exports = {
  sendAlertEmail,
  verifyEmailConfig,
};

