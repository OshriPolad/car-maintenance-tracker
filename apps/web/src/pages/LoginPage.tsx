import { Link } from "react-router";
import AuthForm from "../components/AuthForm";
import { LOGIN_ERROR_MESSAGES, authApi } from "../lib/auth";

export default function LoginPage() {
  return (
    <AuthForm
      title="התחברות"
      submitLabel="התחברות"
      passwordAutoComplete="current-password"
      submit={authApi.login}
      errorMessages={LOGIN_ERROR_MESSAGES}
      footer={
        <>
          אין לכם חשבון?{" "}
          <Link to="/register" className="font-medium text-slate-900 underline">
            להרשמה
          </Link>
        </>
      }
    />
  );
}
