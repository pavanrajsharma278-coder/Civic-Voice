import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./session";
import { LifecycleTransitionError } from "@/server/services/lifecycle";
import { EmailDeliveryError, ProviderNotConfiguredError } from "@/server/providers/otp-provider";

export function ok<T>(data: T, meta?: Record<string, unknown>, status = 200) {
  return NextResponse.json({ success: true, data, ...(meta ? { meta } : {}) }, { status });
}

export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    { success: false, error: message, ...(details ? { details } : {}) },
    { status }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return fail(err.message, err.status);
  }
  if (err instanceof LifecycleTransitionError) {
    return fail(err.message, err.status);
  }
  if (err instanceof ProviderNotConfiguredError) {
    return fail(err.message, 503);
  }
  if (err instanceof EmailDeliveryError) {
    return fail(err.message, err.status);
  }
  if (err instanceof ZodError) {
    return fail("Validation error", 400, err.flatten());
  }
  console.error("[Civic Voice API Error]", err);
  return fail("Internal server error", 500);
}
