import { createTransport } from 'nodemailer';
import type { Sender } from './types.ts';

export const sendEmail: Sender<'email'> = async (config, message) => {
  const transport = createTransport({
    host: config.host,
    port: config.port,
    secure: config.security === 'tls',
    requireTLS: config.security === 'starttls',
    ignoreTLS: config.security === 'none',
    tls: { rejectUnauthorized: !config.allowInvalidCertificate },
    ...(config.username && { auth: { user: config.username, pass: config.password } }),
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 15_000,
  });
  try {
    const link = message.service.url ? `\n\n${message.service.url}` : '';
    await transport.sendMail({
      from: config.from,
      to: config.to,
      subject: message.title,
      text: `${message.message}${link}`,
    });
  } finally {
    transport.close();
  }
};
