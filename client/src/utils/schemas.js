import { z } from 'zod';
import { PRIORITIES, PROJECT_STATUSES, TASK_STATUSES } from './constants';

// Client-side rules mirror the API validators; the API remains the source of truth.
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    password,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((v) => v.password === v.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  jobTitle: z.string().trim().max(80).optional(),
  avatar: z.union([z.string().trim().url('Enter a valid image URL'), z.literal('')]).optional(),
});

export const passwordSchema = z
  .object({
    currentPassword: z.string().optional(),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });

const dateString = z.string().optional();

export const projectSchema = z
  .object({
    name: z.string().trim().min(3, 'Name must be at least 3 characters').max(120),
    description: z.string().trim().max(2000, 'Keep it under 2000 characters').optional(),
    status: z.enum(PROJECT_STATUSES),
    startDate: dateString,
    dueDate: dateString,
    members: z.array(z.string()).optional(),
  })
  .refine((v) => !v.startDate || !v.dueDate || v.dueDate >= v.startDate, {
    message: 'Due date must be on or after the start date',
    path: ['dueDate'],
  });

export const taskSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().max(5000).optional(),
  projectId: z.string().min(1, 'Choose a project'),
  assignedTo: z.string().optional(),
  priority: z.enum(PRIORITIES),
  status: z.enum(TASK_STATUSES),
  dueDate: dateString,
  labels: z
    .string()
    .optional()
    .refine((v) => !v || v.split(',').filter((l) => l.trim()).length <= 10, 'At most 10 labels')
    .refine((v) => !v || v.split(',').every((l) => l.trim().length <= 30), 'Each label must be 30 characters or less'),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1, 'Write something first').max(2000, 'Keep comments under 2000 characters'),
});
