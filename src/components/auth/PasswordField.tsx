import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";

interface PasswordFieldProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  minLength?: number;
  required?: boolean;
  disabled?: boolean;
}

export function PasswordField({
  label = "Password",
  value,
  onChange,
  autoComplete = "current-password",
  minLength,
  required = true,
  disabled = false,
}: PasswordFieldProps) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "Hide password" : "Show password";

  return (
    <div className="field password-control">
      <label htmlFor={inputId}>{label}</label>
      <div className="password-field">
        <input
          autoComplete={autoComplete}
          disabled={disabled}
          id={inputId}
          minLength={minLength}
          required={required}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          aria-label={toggleLabel}
          className="password-field__toggle"
          disabled={disabled}
          title={toggleLabel}
          type="button"
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}
