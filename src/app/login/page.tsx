"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Wallet,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDefaultRouteForUser } from "@/lib/permissions";
import { signInSchema, type SignInFormValues } from "@/schemas";
import { toast, useSessionStore } from "@/stores";

export default function LoginPage() {
  const router = useRouter();
  const session = useSessionStore((state) => state.session);
  const hydrated = useSessionStore((state) => state.hydrated);
  const isLoading = useSessionStore((state) => state.isLoading);
  const authError = useSessionStore((state) => state.error);
  const hydrateSession = useSessionStore((state) => state.hydrateSession);
  const signIn = useSessionStore((state) => state.signIn);
  const clearError = useSessionStore((state) => state.clearError);

  const [showPassword, setShowPassword] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInFormValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  React.useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  React.useEffect(() => {
    if (!hydrated || !session) return;
    router.replace(getDefaultRouteForUser(session.user));
  }, [hydrated, session, router]);

  async function onSubmit(values: SignInFormValues) {
    clearError();
    const nextSession = await signIn({
      username: values.username,
      password: values.password,
    });
    if (!nextSession) return;

    toast({
      title: `Signed in as ${nextSession.user.name}`,
      description: nextSession.user.displayLabel,
      variant: "success",
    });

    router.replace(getDefaultRouteForUser(nextSession.user));
  }

  const submitting = isSubmitting || isLoading;
  const usernameField = register("username", {
    onChange: () => {
      if (authError) clearError();
    },
  });
  const passwordField = register("password", {
    onChange: () => {
      if (authError) clearError();
    },
  });

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--background)] px-4 py-8 sm:px-6 sm:py-12">
      <div className="w-full max-w-md space-y-6">
        {/* CashTrack Identity */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex size-16 items-center justify-center rounded-[20px] border border-white/65 bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow-elevated)]">
            <Wallet className="size-8" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl">
            CashTrack
          </h1>
          <p className="mt-1.5 text-sm text-[var(--foreground-secondary)]">
            Sign in to access your CashTrack workspace.
          </p>
        </div>

        {/* Neumorphic Sign-In Card */}
        <Card variant="elevated">
          <CardContent className="p-6 sm:p-8">
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="space-y-5"
            >
              {authError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[12px] border border-[#B64336]/30 bg-[#F0E4E3] px-3.5 py-3 text-sm text-[var(--foreground)] shadow-[var(--shadow-recessed-sm)]"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-[var(--destructive)]">
                    {authError}
                  </span>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="login-username" required>
                  Username
                </Label>
                <Input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Enter your username"
                  disabled={submitting}
                  aria-invalid={Boolean(errors.username)}
                  aria-describedby={
                    errors.username ? "login-username-error" : undefined
                  }
                  {...usernameField}
                />
                {errors.username ? (
                  <p
                    id="login-username-error"
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {errors.username.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="login-password" required>
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={
                      errors.password ? "login-password-error" : undefined
                    }
                    className="pr-12"
                    {...passwordField}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    disabled={submitting}
                    className="absolute top-1/2 right-1.5 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[10px] text-[var(--foreground-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password ? (
                  <p
                    id="login-password-error"
                    role="alert"
                    className="text-xs font-medium text-[var(--destructive)]"
                  >
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={submitting}
                className="w-full"
              >
                {submitting ? (
                  <>
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="size-4" aria-hidden="true" />
                    <span>Sign In</span>
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
