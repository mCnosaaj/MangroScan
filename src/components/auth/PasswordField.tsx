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
  name?: string;
  error?: string;
}

export function PasswordField({
  label = "Password",
  value,
  onChange,
  autoComplete = "current-password",
  minLength,
  required = true,
  disabled = false,
  name,
  error,
}: PasswordFieldProps) {
  const fieldId = useId();
  const inputId = name ?? fieldId;
  const [visible, setVisible] = useState(false);
  const toggleLabel = (visible ? "Hide " : "Show ") + label.toLowerCase();

  return (
    <div className="field password-control">
      <label htmlFor={inputId}>{label}</label>
      <div className="password-field">
        <input
          aria-describedby={error ? `${inputId}-error` : undefined}
          aria-invalid={error ? true : undefined}
          autoComplete={autoComplete}
          disabled={disabled}
          id={inputId}
          minLength={minLength}
          name={name}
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
      {error && <span className="app-field__error" id={`${inputId}-error`} role="alert">{error}</span>}
    </div>
  );
}
