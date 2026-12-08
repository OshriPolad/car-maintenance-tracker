import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import type { AuthTokens, LoginRequest } from "@cmt/shared";
import { toUserMessage, type StatusMessages } from "../lib/errors";
import { validateCredentials, type FieldErrors } from "../lib/validation";
import { useAuth } from "./AuthProvider";
import Button from "./Button";
import Card from "./Card";
import Input from "./Input";
import SlowHint from "./SlowHint";

interface AuthFormProps {
  title: string;
  submitLabel: string;
  /** Tells the browser / password manager whether this is a sign-in or a new password. */
  passwordAutoComplete: "current-password" | "new-password";
  /** Help text under the password field (for example the length rule on the register page). */
  passwordHint?: string;
  /** Called with the credentials once they pass validation (authApi.login / authApi.register). */
  submit: (credentials: LoginRequest) => Promise<AuthTokens>;
  /** Hebrew message per error status of `submit`. */
  errorMessages: StatusMessages;
  /** Link to the other auth page, shown under the form. */
  footer: ReactNode;
}

/** Shared by the login and register pages: email + password, validation, loading and error. */
export default function AuthForm({
  title,
  submitLabel,
  passwordAutoComplete,
  passwordHint,
  submit,
  errorMessages,
  footer,
}: AuthFormProps) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  // On success the AuthProvider flips to "authenticated" and GuestRoute moves the user on.
  const mutation = useMutation({
    mutationFn: async (credentials: LoginRequest) => {
      const tokens = await submit(credentials);
      await signIn(tokens);
    },
  });

  function clearError(field: keyof FieldErrors) {
    setErrors((previous) => {
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateCredentials({ email, password });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    mutation.mutate({ email: email.trim(), password });
  }

  return (
    <Card className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">{title}</h1>

      {/* noValidate: we show our own (Hebrew) messages instead of the browser's. */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="אימייל"
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            clearError("email");
          }}
          error={errors.email}
        />
        <Input
          label="סיסמה"
          type="password"
          dir="ltr"
          autoComplete={passwordAutoComplete}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            clearError("password");
          }}
          error={errors.password}
          hint={passwordHint}
        />

        {mutation.isError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {toUserMessage(mutation.error, errorMessages)}
          </p>
        )}

        <Button type="submit" loading={mutation.isPending} className="w-full">
          {submitLabel}
        </Button>
        {mutation.isPending && <SlowHint />}
      </form>

      <p className="mt-4 text-center text-sm text-slate-600">{footer}</p>
    </Card>
  );
}
