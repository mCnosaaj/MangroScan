import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

interface PasswordFieldProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  minLength?: number;
}

export function PasswordField({
  label = "Password",
  value,
  onChange,
  autoComplete = "current-password",
  minLength,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "Hide password" : "Show password";

  return (
    <label className="field">
      <span>{label}</span>
      <div className="password-field">
        <input
          autoComplete={autoComplete}
          minLength={minLength}
          required
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          aria-label={toggleLabel}
          className="password-field__toggle"
          title={toggleLabel}
          type="button"
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </label>
  );
}
