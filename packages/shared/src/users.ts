import { z } from 'zod';
import { usernameSchema } from './pages.ts';
import { roleSchema } from './roles.ts';

export const PASSWORD_MIN_LENGTH = 10;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(200);

const displayNameSchema = z.string().trim().max(80);

export const userConfigSchema = z.strictObject({
  username: usernameSchema,
  displayName: displayNameSchema.default(''),
  role: roleSchema.default('viewer'),
  disabled: z.boolean().default(false),
});
export type UserConfig = z.infer<typeof userConfigSchema>;

export const createUserSchema = z.strictObject({
  ...userConfigSchema.shape,
  password: passwordSchema,
});

export const updateUserSchema = z.strictObject({
  displayName: displayNameSchema.optional(),
  role: roleSchema.optional(),
  disabled: z.boolean().optional(),
});

export const setupSchema = z.strictObject({
  siteTitle: z.string().trim().min(1).max(60).default('Atrium'),
  username: usernameSchema,
  displayName: displayNameSchema.default(''),
  password: passwordSchema,
});

export const loginSchema = z.strictObject({
  username: z.string().trim().toLowerCase().min(1).max(40),
  password: z.string().min(1).max(200),
});

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});
