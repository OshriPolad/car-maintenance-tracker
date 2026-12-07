import { Link } from "react-router";
import { PASSWORD_MIN_LENGTH } from "@cmt/shared";
import AuthForm from "../components/AuthForm";
import { REGISTER_ERROR_MESSAGES, authApi } from "../lib/auth";

export default function RegisterPage() {
  return (
    <AuthForm
      title="הרשמה"
      submitLabel="יצירת חשבון"
      passwordAutoComplete="new-password"
      passwordHint={`לפחות ${PASSWORD_MIN_LENGTH} תווים`}
      submit={authApi.register}
      errorMessages={REGISTER_ERROR_MESSAGES}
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
