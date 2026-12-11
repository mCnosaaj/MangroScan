import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "icon";
  icon?: ReactNode;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  disabled,
  className = "",
  children,
  ...props
}, ref) {
  return (
    <button
      className={`button button--${variant} button--${size} ${className}`}
      aria-busy={loading || undefined}
      disabled={loading || disabled}
      ref={ref}
      {...props}
    >
      {loading ? <span className="button__spinner" aria-hidden="true"/> : icon}
      {children}
    </button>
  );
});

export { Button as AppButton };
