import { Link, type LinkProps } from "react-router";
import { buttonClasses, type ButtonVariant } from "./Button";

interface LinkButtonProps extends LinkProps {
  variant?: ButtonVariant;
}

/** A link (<a>) that looks like a Button. Use it to navigate; use Button for actions. */
export default function LinkButton({ variant = "primary", className, ...props }: LinkButtonProps) {
  return <Link className={buttonClasses(variant, className)} {...props} />;
}
