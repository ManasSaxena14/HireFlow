import { clsx } from 'clsx';
import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { useId } from 'react';

const CONTROL =
  'w-full rounded-control border bg-sunken px-3.5 text-[15px] text-fg shadow-[inset_0_1px_2px_rgb(0_0_0/0.35)] placeholder:text-subtle transition-[border-color,box-shadow,background-color] hover:border-line-strong focus:outline-none focus:border-accent/70 focus:bg-[#101113] focus:ring-4 focus:ring-accent/15 aria-invalid:border-danger disabled:opacity-60';

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: string;
  children: (props: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
    className: string;
  }) => ReactNode;
}

function FieldShell({ label, error, hint, children }: FieldShellProps) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-[13px] font-semibold tracking-[0.005em] text-fg"
      >
        {label}
      </label>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': error || hint ? noteId : undefined,
        className: clsx(CONTROL, error ? 'border-danger' : 'border-line'),
      })}
      {(error || hint) && (
        <p id={noteId} className={clsx('mt-1.5 text-[13px]', error ? 'text-danger' : 'text-muted')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  ref?: Ref<HTMLInputElement>;
}

export function TextField({ label, error, hint, className, ref, ...rest }: TextFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(props) => (
        <input
          ref={ref}
          {...rest}
          {...props}
          className={clsx(props.className, 'h-11', className)}
        />
      )}
    </FieldShell>
  );
}

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  hint?: string;
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextAreaField({ label, error, hint, className, ref, ...rest }: TextAreaFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(props) => (
        <textarea
          ref={ref}
          rows={3}
          {...rest}
          {...props}
          className={clsx(props.className, 'py-3 leading-relaxed', className)}
        />
      )}
    </FieldShell>
  );
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  hint?: string;
  ref?: Ref<HTMLSelectElement>;
}

export function SelectField({
  label,
  error,
  hint,
  className,
  children,
  ref,
  ...rest
}: SelectFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(props) => (
        <select ref={ref} {...rest} {...props} className={clsx(props.className, 'h-11', className)}>
          {children}
        </select>
      )}
    </FieldShell>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="animate-toast-in flex items-start gap-2.5 rounded-control border border-danger/25 bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
    >
      <span aria-hidden className="station mt-1.5 text-danger [box-shadow:none]" />
      {children}
    </p>
  );
}
