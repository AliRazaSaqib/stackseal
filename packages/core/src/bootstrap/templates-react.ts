import type { ComponentId } from "./blueprints.ts";
import { COMPONENT_CSS } from "./styles.ts";

/**
 * React and Next.js component foundation. No hooks and no "use client": every
 * component works as a Server Component and inside Client Components alike.
 * Styling is a colocated CSS Module that only uses the design tokens.
 */
export const REACT_NAMES: Record<ComponentId, string> = {
  button: "Button",
  "text-field": "TextField",
  card: "Card",
  alert: "Alert",
  "empty-state": "EmptyState",
};

const join =
  'const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");';

const SOURCES: Record<ComponentId, string> = {
  button: `import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

${join}

/**
 * The project's button. Need a new look? Add a variant here instead of creating
 * another button component, so every consumer stays consistent.
 */
export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(styles.button, styles[variant], styles[size], className)}
      {...props}
    />
  );
}
`,
  "text-field": `import type { InputHTMLAttributes } from "react";
import styles from "./TextField.module.css";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  /** Required so the label, hint and error are always connected to the input. */
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

${join}

/** A labelled input with an accessible hint and error message. */
export function TextField({ id, label, hint, error, className, ...props }: TextFieldProps) {
  const hintId = hint ? \`\${id}-hint\` : undefined;
  const errorId = error ? \`\${id}-error\` : undefined;
  const describedBy = cx(hintId, errorId) || undefined;
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
`,
  card: `import type { HTMLAttributes } from "react";
import styles from "./Card.module.css";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  /** Keep the page's heading order: h2 under the page title, h3 inside a section. */
  headingLevel?: 2 | 3 | 4;
}

${join}

export function Card({ title, headingLevel = 2, className, children, ...props }: CardProps) {
  const Heading = \`h\${headingLevel}\` as "h2" | "h3" | "h4";
  return (
    <div className={cx(styles.card, className)} {...props}>
      {title && <Heading className={styles.title}>{title}</Heading>}
      {children}
    </div>
  );
}
`,
  alert: `import type { HTMLAttributes } from "react";
import styles from "./Alert.module.css";

export type AlertTone = "info" | "success" | "warning" | "danger";

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone;
  title?: string;
}

${join}

/** Danger alerts interrupt screen readers (role="alert"); the others are polite. */
export function Alert({ tone = "info", title, className, children, ...props }: AlertProps) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx(styles.alert, styles[tone], className)}
      {...props}
    >
      {title && <p className={styles.title}>{title}</p>}
      {children}
    </div>
  );
}
`,
  "empty-state": `import type { ReactNode } from "react";
import styles from "./EmptyState.module.css";

export interface EmptyStateProps {
  title: string;
  description?: string;
  /** A call to action, for example a Button or a link. */
  action?: ReactNode;
  /** The heading level that fits the page outline. */
  headingLevel?: 1 | 2 | 3;
}

export function EmptyState({ title, description, action, headingLevel = 2 }: EmptyStateProps) {
  const Heading = \`h\${headingLevel}\` as "h1" | "h2" | "h3";
  return (
    <div className={styles.empty}>
      <Heading className={styles.title}>{title}</Heading>
      {description && <p className={styles.description}>{description}</p>}
      {action}
    </div>
  );
}
`,
};

export interface TemplateFile {
  /** Path relative to the components directory. */
  path: string;
  content: string;
}

export function reactComponent(id: ComponentId): TemplateFile[] {
  const name = REACT_NAMES[id];
  return [
    { path: `${name}.tsx`, content: SOURCES[id] },
    { path: `${name}.module.css`, content: COMPONENT_CSS[id] },
  ];
}

export function reactIndex(ids: readonly ComponentId[]): TemplateFile {
  const lines = ids.map((id) => `export * from "./${REACT_NAMES[id]}";`);
  return { path: "index.ts", content: lines.join("\n") + "\n" };
}
