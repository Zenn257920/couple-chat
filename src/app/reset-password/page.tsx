"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import Logo from "@/components/Logo";

// Choose a new password from a reset link. The token comes from the
// link Better Auth emailed (see /forgot-password). On success the
// user lands back on the sign-in screen — this app has no /login
// route, the home page is the sign-in screen.
// useSearchParams needs a Suspense boundary, hence the split below.
function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const linkError = searchParams.get("error");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(
    linkError ? "This reset link is invalid or has expired." : "",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasToken = token.length > 0 && !linkError;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      const result = await authClient.resetPassword({
        newPassword,
        token,
      });
      if (result.error) {
        setError(
          result.error.message ??
            "Could not reset your password. The link may have expired.",
        );
        return;
      }
      router.replace("/");
      router.refresh();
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
        <h1 className="mt-6 text-2xl font-bold text-ink">
          Choose a new password
        </h1>
        <p className="mt-2 text-center text-sm leading-relaxed text-ink-soft">
          Pick a new password for your account.
        </p>

        {!hasToken ? (
          <div className="mt-4 flex w-full flex-col">
            {error && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
            <Link
              href="/forgot-password"
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-ocean px-6 py-3.5 text-base font-bold text-white shadow-md transition active:scale-[0.98]"
            >
              Request a new reset link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4 w-full">
            <label className="block text-sm font-semibold text-ink-soft">
              New password
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-ink outline-none focus:border-ocean"
              />
            </label>
            <label className="mt-3 block text-sm font-semibold text-ink-soft">
              Confirm new password
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Repeat the new password"
                autoComplete="new-password"
                className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2.5 text-ink outline-none focus:border-ocean"
              />
            </label>
            <p className="mt-2 text-xs text-ink-soft">
              At least 8 characters
            </p>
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
              {isSubmitting ? "Please wait..." : "Reset password"}
            </button>
          </form>
        )}

        <Link href="/" className="mt-4 text-sm font-semibold text-ocean">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-ice text-sm text-ink-soft">
          Loading password reset...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
