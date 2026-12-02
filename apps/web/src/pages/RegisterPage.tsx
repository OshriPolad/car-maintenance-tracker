import { Link } from "react-router";
import AuthForm from "../components/AuthForm";
import { authApi } from "../lib/auth";

export default function RegisterPage() {
  return (
    <AuthForm
      title="הרשמה"
      submitLabel="יצירת חשבון"
      passwordAutoComplete="new-password"
      submit={authApi.register}
      footer={
        <>
          כבר יש לכם חשבון?{" "}
          <Link to="/login" className="font-medium text-slate-900 underline">
            להתחברות
          </Link>
        </>
      }
    />
  );
}
