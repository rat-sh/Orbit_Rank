import { z } from 'zod';

// Clerk's current plan and dashboard enforce an 8-character minimum.
export const MIN_PASSWORD_LENGTH = 8;
const passwordSchema = z.string().min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`);

export function clerkPasswordErrorMessage(message: string | undefined): string {
  if (message && /password/i.test(message) && /(?:at least|minimum|min\.?|must be)[^\d]{0,12}(1[5-9]|[2-9]\d)\s*(?:characters?|chars?)/i.test(message)) {
    return `Orbit accepts passwords with ${MIN_PASSWORD_LENGTH} or more characters, but Clerk is enforcing a longer minimum. Update the Clerk password policy to ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return message || 'Could not complete authentication. Please try again.';
}

export const LoginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: passwordSchema,
});

export const SignupSchema = z.object({
  full_name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().optional(),
  email: z.string().email('Enter a valid email address'),
  password: passwordSchema,
  subject: z.string().optional(),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

export const ResetPasswordSchema = z.object({
  password: passwordSchema,
  confirmPassword: passwordSchema,
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

export type LoginInput = z.infer<typeof LoginSchema>;
export type SignupInput = z.infer<typeof SignupSchema>;
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;
