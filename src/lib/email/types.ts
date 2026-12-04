export type EmailContent = {
  subject: string;
  html: string;
  text: string;
};

export type SendEmailInput = EmailContent & {
  to: string | string[];
  from?: string;
  replyTo?: string | string[];
  idempotencyKey?: string;
  tags?: { name: string; value: string }[];
};
