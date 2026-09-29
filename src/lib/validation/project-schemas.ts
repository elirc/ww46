/**
 * This file defines project payload validation before project services mutate tenant data.
 * It is called by project API routes.
 * It calls Zod and Prisma enum values.
 * A junior engineer often validates only field presence and misses normalization rules such as project code shape, which later breaks uniqueness and filtering.
 */
import { ProjectStatus } from "@prisma/client";
import { z } from "zod";

export const createProjectSchema = z.object({
  name: z.string().trim().min(3).max(80),
  code: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z0-9-]+$/.test(value), {
      message: "Project code may only use uppercase letters, numbers, and hyphens.",
    }),
  description: z.string().trim().min(10).max(500),
});

export const updateProjectStatusSchema = z.object({
  status: z.enum([
    ProjectStatus.DRAFT,
    ProjectStatus.ACTIVE,
    ProjectStatus.ARCHIVED,
  ]),
});
