import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { AuthTokens, Credentials } from "../lib/auth";
import { validateCredentials, type FieldErrors } from "../lib/validation";
import Button from "./Button";
import Card from "./Card";
import Input from "./Input";

interface AuthFormProps {
  title: string;
  submitLabel: string;
  /** Tells the browser / password manager whether this is a sign-in or a new password. */
  passwordAutoComplete: "current-password" | "new-password";
  /** Called with the credentials once they pass validation (authApi.login / authApi.register). */
  submit: (credentials: Credentials) => Promise<AuthTokens>;
  /** Link to the other auth page, shown under the form. */
  footer: ReactNode;
}

/** Shared by the login and register pages: email + password, validation, loading and error. */
export default function AuthForm({
  title,
  submitLabel,
  passwordAutoComplete,
  submit,
  footer,
}: AuthFormProps) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  const mutation = useMutation({
    mutationFn: submit,
    onSuccess: () => {
      // TODO (next task): store the tokens safely before navigating.
      void navigate("/vehicles");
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
        />

        {mutation.isError && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {mutation.error.message}
          </p>
        )}

        <Button type="submit" loading={mutation.isPending} className="w-full">
          {submitLabel}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-600">{footer}</p>
    </Card>
  );
}
