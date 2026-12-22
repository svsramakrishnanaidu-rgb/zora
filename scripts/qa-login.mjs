// Use a disposable account for browser checks. Never commit its credentials.
export const qaEmail = process.env.QA_EMAIL;
export const qaPassword = process.env.QA_PASSWORD;

if (!qaEmail || !qaPassword) {
  throw new Error("Set QA_EMAIL and QA_PASSWORD for a disposable local test account.");
}
