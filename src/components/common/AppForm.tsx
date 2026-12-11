import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { RichTextEditor, type RichTextEditorProps } from "./RichTextEditor";

type FieldProps = {
  children: ReactNode;
  className?: string;
  error?: string;
  helperText?: string;
  htmlFor?: string;
  label: string;
  optional?: boolean;
};

export function AppFormField({
  children,
  className = "",
  error,
  helperText,
  htmlFor,
  label,
  optional = false,
}: FieldProps) {
  return (
    <div className={`app-field ${error ? "app-field--invalid" : ""} ${className}`}>
      <label className="app-field__label" htmlFor={htmlFor}>
        <span>{label}</span>
        {optional ? <small>Optional</small> : null}
      </label>
      {children}
      {error ? <span className="app-field__error" id={htmlFor ? `${htmlFor}-error` : undefined} role="alert">{error}</span> : null}
      {!error && helperText ? <span className="app-field__help">{helperText}</span> : null}
    </div>
  );
}

export const AppInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function AppInput({ className = "", ...props }, ref) {
    return <input className={`app-control ${className}`} ref={ref} {...props}/>;
  },
);

export const AppDatePicker = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type">>(
  function AppDatePicker({ className = "", ...props }, ref) {
    return <input className={`app-control ${className}`} ref={ref} type="date" {...props}/>;
  },
);

export const AppTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function AppTextarea({ className = "", rows = 4, ...props }, ref) {
    return <textarea className={`app-control app-control--textarea ${className}`} ref={ref} rows={rows} {...props}/>;
  },
);

export function AppRichTextEditor(props: RichTextEditorProps) {
  return <RichTextEditor {...props} />;
}

export const AppSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function AppSelect({ className = "", children, ...props }, ref) {
    return <select className={`app-control app-control--select ${className}`} ref={ref} {...props}>{children}</select>;
  },
);

type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode };

export const AppCheckbox = forwardRef<HTMLInputElement, ChoiceProps>(
  function AppCheckbox({ className = "", label, ...props }, ref) {
    return <label className={`app-choice ${className}`}>
      <input ref={ref} type="checkbox" {...props}/><span>{label}</span>
    </label>;
  },
);

export const AppSwitch = forwardRef<HTMLInputElement, ChoiceProps>(
  function AppSwitch({ className = "", label, ...props }, ref) {
    return <label className={`app-switch ${className}`}>
      <input ref={ref} role="switch" type="checkbox" {...props}/>
      <span className="app-switch__track" aria-hidden="true"><i/></span>
      <span>{label}</span>
    </label>;
  },
);

export type RadioOption = { description?: string; disabled?: boolean; label: string; value: string };

export function AppRadioGroup({
  label,
  name,
  onChange,
  options,
  value,
}: {
  label: string;
  name: string;
  onChange: (value: string) => void;
  options: RadioOption[];
  value?: string;
}) {
  const legendId = useId();
  return <fieldset className="app-radio-group" aria-labelledby={legendId}>
    <legend id={legendId}>{label}</legend>
    <div className="app-radio-group__options">
      {options.map((option) => <label className="app-radio" key={option.value}>
        <input
          checked={value === option.value}
          disabled={option.disabled}
          name={name}
          onChange={() => onChange(option.value)}
          type="radio"
          value={option.value}
        />
        <span><strong>{option.label}</strong>{option.description ? <small>{option.description}</small> : null}</span>
      </label>)}
    </div>
  </fieldset>;
}

export function AppFormGrid({ children, columns = 2, className = "" }: {
  children: ReactNode;
  className?: string;
  columns?: 1 | 2 | 3 | 4;
}) {
  return <div className={`app-form-grid app-form-grid--${columns} ${className}`}>{children}</div>;
}
