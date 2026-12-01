import { ServiceUnavailableException } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { Readable } from 'node:stream';
import { InvoiceEmailService } from './invoice-email.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

describe('InvoiceEmailService', () => {
  const originalSmtpUrl = process.env.SMTP_URL;
  const originalSender = process.env.SMTP_FROM;

  afterEach(() => {
    if (originalSmtpUrl === undefined) {
      delete process.env.SMTP_URL;
    } else {
      process.env.SMTP_URL = originalSmtpUrl;
    }
    if (originalSender === undefined) {
      delete process.env.SMTP_FROM;
    } else {
      process.env.SMTP_FROM = originalSender;
    }
  });

  it('fails explicitly when SMTP settings are missing', async () => {
    delete process.env.SMTP_URL;
    delete process.env.SMTP_FROM;
    const service = new InvoiceEmailService();

    await expect(
      service.sendInvoice(
        'accounts@example.test',
        'INV-000001',
        Readable.from([]),
      ),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('sends the generated PDF as an invoice attachment', async () => {
    const sendMail = jest.fn().mockResolvedValue(undefined);
    (createTransport as jest.Mock).mockReturnValue({ sendMail });
    process.env.SMTP_URL = 'smtp://mail.example.test';
    process.env.SMTP_FROM = 'billing@example.test';
    const pdf = Readable.from(['pdf-content']);

    await new InvoiceEmailService().sendInvoice(
      'accounts@example.test',
      'INV-000042',
      pdf,
    );

    expect(createTransport).toHaveBeenCalledWith({
      url: 'smtp://mail.example.test',
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'billing@example.test',
        to: 'accounts@example.test',
        subject: 'Invoice INV-000042',
        attachments: [
          expect.objectContaining({
            filename: 'INV-000042.pdf',
            content: pdf,
            contentType: 'application/pdf',
          }),
        ],
      }),
    );
  });
});
