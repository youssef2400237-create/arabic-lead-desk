import { z } from 'zod';

export const factsSchema = (company) => z.object({
  kind: z.enum(['enquiry', 'complaint', 'other']),
  service: z.enum([...company.services.map((service) => service.id), 'other', 'unknown']),
  city: z.string().nullable(),
  district: z.string().nullable(),
  areaSqm: z.number().nullable(),
  budgetSar: z.number().nullable(),
  timeline: z.enum(['within_month', 'within_3_months', 'later', 'unknown']),
  summary: z.string(),
});

export const replySchema = z.object({ reply: z.string() });
export const reviewSchema = z.object({ problems: z.array(z.string()) });
