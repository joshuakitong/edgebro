export const ALLOWED_EMAIL = 'joshuakitong@gmail.com';

export function isAuthorizedEmail(email: string | null | undefined): boolean {
  return email === ALLOWED_EMAIL;
}
