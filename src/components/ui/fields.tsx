import { forwardRef, useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

type FieldMeta = { label: string; description?: string; error?: string };

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "children"> & FieldMeta;
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { id, label, description, error, className = "", required, "aria-describedby": describedBy, ...props }, ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? inputId + "-description" : undefined;
  const errorId = error ? inputId + "-error" : undefined;
  const details = [describedBy, descriptionId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="rl-field">
      <label className="rl-field__label" htmlFor={inputId}>
        {label}{required && <span className="rl-field__required" aria-hidden="true">*</span>}
      </label>
      <input {...props} ref={ref} id={inputId} required={required} aria-required={required || undefined} aria-invalid={Boolean(error)} aria-describedby={details} className={["rl-field__control", className].filter(Boolean).join(" ")} />
      {description && <p className="rl-field__help" id={descriptionId}>{description}</p>}
      {error && <p className="rl-field__error" id={errorId}>{error}</p>}
    </div>
  );
});

export type TextAreaFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "children"> & FieldMeta;
export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(function TextAreaField(
  { id, label, description, error, className = "", required, "aria-describedby": describedBy, ...props }, ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? inputId + "-description" : undefined;
  const errorId = error ? inputId + "-error" : undefined;
  const details = [describedBy, descriptionId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="rl-field">
      <label className="rl-field__label" htmlFor={inputId}>
        {label}{required && <span className="rl-field__required" aria-hidden="true">*</span>}
      </label>
      <textarea {...props} ref={ref} id={inputId} required={required} aria-required={required || undefined} aria-invalid={Boolean(error)} aria-describedby={details} className={["rl-field__control", className].filter(Boolean).join(" ")} />
      {description && <p className="rl-field__help" id={descriptionId}>{description}</p>}
      {error && <p className="rl-field__error" id={errorId}>{error}</p>}
    </div>
  );
});
