"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AuthFooter } from "@/components/ui/auth-footer";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormLabel } from "@/components/ui/form-label";
import { TextField } from "@/components/ui/text-field";
import { cn } from "@/lib/utils";

export interface LoginFormValues {
  email: string;
  password: string;
}

export interface LoginFormProps {
  onSubmit?: (values: LoginFormValues) => void | Promise<void>;
  className?: string;
}

interface LoginFormErrors {
  email?: string;
  password?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateLoginForm({ email, password }: LoginFormValues): LoginFormErrors {
  const errors: LoginFormErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = "Enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  }

  return errors;
}

export function LoginForm({ onSubmit, className }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateLoginForm({ email, password });
    setErrors(validationErrors);

    if (validationErrors.email || validationErrors.password) {
      return;
    }

    if (!onSubmit) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({ email: email.trim(), password });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card
      className={cn(
        "flex w-full max-w-[448px] flex-col items-center gap-6 px-6 py-10",
        className,
      )}
    >
      <BrandLogo size="lg" href="/" />

      <h1 className="text-center text-h1 text-foreground">Sign in</h1>

      <form
        noValidate
        onSubmit={handleSubmit}
        className="flex w-full flex-col gap-6"
      >
        <div className="flex w-full flex-col gap-2">
          <FormLabel htmlFor="login-email">Email address</FormLabel>
          <TextField
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email"
            value={email}
            error={errors.email}
            disabled={isSubmitting}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errors.email) {
                setErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
          />
        </div>

        <div className="flex w-full flex-col gap-2">
          <div className="flex w-full items-center justify-between gap-2">
            <FormLabel htmlFor="login-password">Password</FormLabel>
            <Link
              href="/forgot-password"
              className="rounded-0-5 whitespace-nowrap text-body-md text-link hover:underline focus-visible:shadow-focus-ring focus-visible:underline focus-visible:outline-none"
            >
              Forgot password?
            </Link>
          </div>
          <TextField
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            error={errors.password}
            disabled={isSubmitting}
            onChange={(event) => {
              setPassword(event.target.value);
              if (errors.password) {
                setErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
          />
        </div>

        <Button
          type="submit"
          variant="default"
          size="md"
          fullWidth
          loading={isSubmitting}
        >
          Sign in
        </Button>
      </form>

      <AuthFooter
        question="Don't have an account?"
        linkText="Sign up"
        href="/register"
      />
    </Card>
  );
}
