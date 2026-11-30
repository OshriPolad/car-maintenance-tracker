import { Link } from "react-router";
import AuthForm from "../components/AuthForm";
import { authApi } from "../lib/auth";

export default function LoginPage() {
  return (
    <AuthForm
      title="התחברות"
      submitLabel="התחברות"
      passwordAutoComplete="current-password"
      submit={authApi.login}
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
