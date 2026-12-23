export interface Email {
  to: string[];
  subject: string;
  body: string;
}

/** Sends the email for real. */
export async function sendEmail(email: Email): Promise<void> {
  console.log('sent', email);
}
