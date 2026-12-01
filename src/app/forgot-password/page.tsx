"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import Logo from "@/components/Logo";

// Forgot password — mirrors the expense tracker's flow: request a
// reset link by email, then the link lands on /reset-password with
// Better Auth's token. The redirectTo origin must be trusted (see
// src/lib/auth.ts trustedOrigins) or the request fails with
// "Invalid redirectURL".
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      // The reset link points at /reset-password; Better Auth appends
      // the token when it redirects there from the email link.
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) {
        setError(result.error.message ?? "Could not send the reset link.");
        return;
      }
      setIsSent(true);
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-ice px-6">
      <div className="fade-up flex w-full max-w-sm flex-col items-center">
        <Logo className="h-20 w-20 drop-shadow-lg" />
        <h1 className="mt-6 text-2xl font-bold text-ink">Forgot password?</h1>
        <p className="mt-2 text-center text-sm leading-relaxed text-ink-soft">
          {isSent
            ? `If an account exists for ${email.trim()}, a password reset link is on its way.`
            : "Enter your account email and we will send you a link to choose a new password."}
        </p>

        {isSent ? (
          <p className="mt-4 w-full rounded-xl bg-card px-3 py-2.5 text-center text-sm leading-relaxed text-ink-soft">
            The link expires in 1 hour. Didn&apos;t get the email? Check
            your spam folder, or try again.
          </p>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4 w-full">
            <label className="block text-sm font-semibold text-ink-soft">
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-ink outline-none focus:border-ocean"
              />
            </label>
            {error && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-ocean px-6 py-3.5 text-base font-bold text-white shadow-md transition active:scale-[0.98] disabled:opacity-50"
            >
              {isSubmitting && (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              )}
              {isSubmitting ? "Please wait..." : "Send reset link"}
            </button>
          </form>
        )}

        <Link href="/" className="mt-4 text-sm font-semibold text-ocean">
          Remembered your password? Sign in
        </Link>
      </div>
    </div>
  );
}
