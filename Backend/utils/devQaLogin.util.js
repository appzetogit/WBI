/**
 * Local development shortcut: password 123456 for QA test accounts.
 * Applies only with NODE_ENV=development and USE_DEFAULT_OTP=true, and only to
 * accounts on the @qa.wbi.test email domain. Stored passwords are not changed.
 */
const isDevQaLogin = (account, password) =>
  process.env.NODE_ENV === 'development' &&
  process.env.USE_DEFAULT_OTP === 'true' &&
  password === '123456' &&
  String(account?.email || '').toLowerCase().endsWith('@qa.wbi.test');

module.exports = { isDevQaLogin };
