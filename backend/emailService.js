const nodemailer = require("nodemailer");

const useBrevo = Boolean(process.env.BREVO_API_KEY);

// Gmail SMTP: used only when no Brevo key is set (your local setup)
const transporter = useBrevo
  ? null
  : nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      connectionTimeout: 10000, // fail fast instead of hanging if a port is blocked
    });

async function sendWithBrevo(to, subject, message) {
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM must be set when using Brevo");

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "Vault", email: from }, // change "Vault" to your app's name
      to: [{ email: to }],
      subject,
      textContent: message,
    }),
  });

  if (!res.ok) {
    throw new Error(`Email API error ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

async function sendWithSmtp(to, subject, message) {
  return transporter.sendMail({
    from: process.env.EMAIL_USER,
    to,
    subject,
    text: message,
  });
}

async function sendEmail(to, subject, message) {
  return useBrevo
    ? sendWithBrevo(to, subject, message)
    : sendWithSmtp(to, subject, message);
}

module.exports = sendEmail;
