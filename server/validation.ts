import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password is too long.')
  .refine((v) => /[A-Z]/.test(v), 'Password must include at least one uppercase letter.')
  .refine((v) => /[a-z]/.test(v), 'Password must include at least one lowercase letter.')
  .refine((v) => /\d/.test(v), 'Password must include at least one number.');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(120),
    email: z.string().trim().email('Please enter a valid email address.').max(160),
    phone: z
      .string()
      .trim()
      .min(7, 'Please enter a valid phone number.')
      .max(24)
      .regex(/^[+\d\s\-()]+$/, 'Phone number contains invalid characters.'),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
    acceptedTerms: z.literal(true, {
      message: 'You must accept the terms and conditions.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const adminSetupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Admin name is required.').max(120),
    email: z.string().trim().email('Please enter a valid admin email.').max(160),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z.string().min(1, 'Password is required.').max(128),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token.'),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'New passwords do not match.',
  });

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  phone: z.string().trim().max(24).optional().default(''),
  dateOfBirth: z.string().trim().max(20).nullable().optional(),
  gender: z.string().trim().max(40).optional().default(''),
  heightCm: z.number().min(30).max(260).nullable().optional(),
  weightKg: z.number().min(1).max(450).nullable().optional(),
  bloodGroup: z.string().trim().max(10).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  profilePhotoUrl: z.string().nullable().optional(),
});

export const notificationSettingsSchema = z.object({
  emailNotifications: z.boolean(),
  browserNotifications: z.boolean(),
});

export const vitalSchema = z
  .object({
    type: z.enum([
      'BLOOD_PRESSURE',
      'HEART_RATE',
      'TEMPERATURE',
      'BLOOD_SUGAR',
      'WEIGHT_HEIGHT',
    ]),
    systolic: z.number().int().min(40).max(300).nullable().optional(),
    diastolic: z.number().int().min(20).max(200).nullable().optional(),
    heartRate: z.number().int().min(25).max(250).nullable().optional(),
    temperature: z.number().min(25).max(115).nullable().optional(),
    tempUnit: z.enum(['C', 'F']).optional().default('C'),
    bloodSugar: z.number().min(1).max(900).nullable().optional(),
    sugarUnit: z.enum(['mg/dL', 'mmol/L']).optional().default('mg/dL'),
    sugarType: z.enum(['FASTING', 'POST_MEAL', 'RANDOM']).nullable().optional(),
    weightKg: z.number().min(1).max(450).nullable().optional(),
    heightCm: z.number().min(30).max(260).nullable().optional(),
    notes: z.string().trim().max(500).optional().default(''),
    measuredAt: z.string().trim().min(10, 'Measurement date and time is required.'),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'BLOOD_PRESSURE') {
      if (data.systolic == null || data.diastolic == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Both systolic and diastolic values are required.',
          path: ['systolic'],
        });
      } else if (data.systolic <= data.diastolic) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Systolic value must be higher than diastolic value.',
          path: ['systolic'],
        });
      }
    } else if (data.type === 'HEART_RATE' && data.heartRate == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Heart rate in BPM is required.',
        path: ['heartRate'],
      });
    } else if (data.type === 'TEMPERATURE' && data.temperature == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Body temperature value is required.',
        path: ['temperature'],
      });
    } else if (data.type === 'BLOOD_SUGAR') {
      if (data.bloodSugar == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Blood sugar value is required.',
          path: ['bloodSugar'],
        });
      }
      if (!data.sugarType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please select measurement type (Fasting, Post-meal, or Random).',
          path: ['sugarType'],
        });
      }
    } else if (data.type === 'WEIGHT_HEIGHT') {
      if (data.weightKg == null || data.heightCm == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Both weight (kg) and height (cm) are required.',
          path: ['weightKg'],
        });
      }
    }
  });

export const medicationSchema = z.object({
  name: z.string().trim().min(1, 'Medicine name is required.').max(140),
  category: z.string().trim().min(1, 'Category is required.').max(80),
  dosage: z.string().trim().min(1, 'Dosage is required.').max(40),
  dosageUnit: z.string().trim().min(1, 'Dosage unit is required.').max(30),
  frequency: z.string().trim().min(1, 'Frequency is required.').max(80),
  timing: z.string().trim().min(1, 'Timing is required.').max(80),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid start date is required.'),
  endDate: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Valid end date is required.')
    .nullable()
    .optional(),
  instructions: z.string().trim().max(300).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
  reminderTimes: z
    .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM.'))
    .optional(),
});

export const reminderSchema = z.object({
  medicationId: z.number().int().positive(),
  reminderTimes: z
    .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM format.'))
    .min(1, 'Add at least one reminder time.')
    .max(8, 'Maximum 8 reminder times per medication.'),
  daysLabel: z.string().trim().min(1).max(60).optional().default('Daily'),
});

export const reminderLogSchema = z.object({
  reminderId: z.number().int().positive(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['TAKEN', 'SKIPPED', 'MISSED']),
  notes: z.string().trim().max(300).optional().default(''),
});

export const reminderUpdateSchema = z.object({
  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Use 24-hour HH:MM format.'),
  daysLabel: z.string().trim().min(1).max(60).optional().default('Daily'),
  isEnabled: z.boolean().optional(),
});

export const medicationHistoryUpdateSchema = z.object({
  status: z.enum(['TAKEN', 'SKIPPED', 'MISSED']),
  notes: z.string().trim().max(300).optional().default(''),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters.').max(160),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(2000),
});
