import { z } from "zod";
import { COMPLAINT_CATEGORIES, LIFECYCLE_STAGES } from "@/lib/constants";

const categorySlugs = COMPLAINT_CATEGORIES.map((c) => c.slug) as [string, ...string[]];
const lifecycleKeys = [
  LIFECYCLE_STAGES[0].key,
  ...LIFECYCLE_STAGES.slice(1).map((s) => s.key),
  "INFO_REQUESTED",
  "REJECTED",
] as [string, ...string[]];

export const createComplaintSchema = z.object({
  categorySlug: z.enum(categorySlugs),
  subcategory: z.string().trim().max(120).optional(),
  title: z.string().trim().min(8, "Title must be at least 8 characters").max(160),
  description: z.string().trim().min(20, "Description must be at least 20 characters").max(4000),
  latitude: z.number().min(12.6).max(13.35),
  longitude: z.number().min(77.25).max(77.95),
  addressText: z.string().trim().max(300).optional(),
  areaName: z.string().trim().min(2, "Area name is required").max(120),
  landmark: z.string().trim().max(160).optional(),
  wardId: z.string().trim().optional(),
  linkedClusterId: z.string().trim().optional(),
  mediaIds: z.array(z.string().trim()).max(8).default([]),
  acceptPrivacyPolicy: z.literal(true, {
    errorMap: () => ({ message: "Please confirm the grievance privacy & consent notice." }),
  }),
});

export const transitionComplaintSchema = z.object({
  toStatus: z.enum(lifecycleKeys),
  note: z.string().trim().max(1000).optional(),
  assignedOfficerId: z.string().trim().optional(),
  assignedContractorId: z.string().trim().optional(),
  projectId: z.string().trim().optional(),
  workInstructions: z.string().trim().max(1000).optional(),
  workDeadlineHours: z.number().int().min(4).max(720).optional(),
  mediaIds: z.array(z.string().trim()).max(8).default([]),
});

export const commentCreateSchema = z.object({
  body: z.string().trim().min(2, "Comment cannot be empty").max(1500),
  parentId: z.string().trim().optional(),
});

export const moderationReportSchema = z.object({
  reason: z.enum([
    "SPAM",
    "ABUSIVE_LANGUAGE",
    "FALSE_INFORMATION",
    "PRIVACY_VIOLATION",
    "DUPLICATE_ABUSE",
    "OTHER",
  ]),
  details: z.string().trim().max(800).optional(),
  commentId: z.string().trim().optional(),
});

export const slaUpdateSchema = z.object({
  categoryId: z.string().trim().min(1),
  acknowledgementHours: z.number().int().min(1).max(720),
  inspectionHours: z.number().int().min(2).max(1440),
  resolutionHours: z.number().int().min(4).max(4320),
  disclaimerText: z.string().trim().min(10).max(500).optional(),
});
