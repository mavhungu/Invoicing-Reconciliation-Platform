import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import type { Readable } from 'node:stream';

@Injectable()
export class InvoiceEmailService {
  async sendInvoice(
    recipient: string,
    invoiceNumber: string,
    pdf: Readable,
  ): Promise<void> {
    const smtpUrl = process.env.SMTP_URL;
    const sender = process.env.SMTP_FROM;
    if (!smtpUrl || !sender) {
      throw new ServiceUnavailableException(
        'Invoice email delivery is not configured. Set SMTP_URL and SMTP_FROM.',
      );
    }

    const transporter = createTransport({
      url: smtpUrl,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
    await transporter.sendMail({
      from: sender,
      to: recipient,
      subject: `Invoice ${invoiceNumber}`,
      text: `Please find invoice ${invoiceNumber} attached.`,
      attachments: [
        {
          filename: `${invoiceNumber}.pdf`,
          content: pdf,
          contentType: 'application/pdf',
        },
      ],
    });
  }
}
