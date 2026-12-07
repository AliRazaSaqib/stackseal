import type { ComponentId } from "./blueprints.ts";

/**
 * Component styles shared by every framework template. They use tokens only
 * (var(--...)), never literals, so the bootstrap output passes the design rules
 * and follows a rebrand made in the token file.
 */
const transition = (prop: string) => `${prop} var(--duration-fast) var(--easing-standard)`;

const hover = (token: string) => `color-mix(in oklab, var(${token}) 88%, var(--foreground))`;

export const COMPONENT_CSS: Record<ComponentId, string> = {
  button: `.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  font: inherit;
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-tight);
  cursor: pointer;
  transition: ${transition("background-color")}, ${transition("border-color")};
}

.button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.sm {
  padding: var(--space-1) var(--space-3);
  font-size: var(--font-size-sm);
}

.md {
  padding: var(--space-2) var(--space-4);
  font-size: var(--font-size-md);
}

.lg {
  padding: var(--space-3) var(--space-6);
  font-size: var(--font-size-lg);
}

.primary {
  background: var(--primary);
  color: var(--primary-foreground);
}

.primary:hover:not(:disabled) {
  background: ${hover("--primary")};
}

.secondary {
  background: var(--secondary);
  color: var(--secondary-foreground);
}

.secondary:hover:not(:disabled) {
  background: ${hover("--secondary")};
}

.ghost {
  background: transparent;
  color: var(--foreground);
}

.ghost:hover:not(:disabled) {
  background: var(--muted);
}

.destructive {
  background: var(--danger);
  color: var(--danger-foreground);
}

.destructive:hover:not(:disabled) {
  background: ${hover("--danger")};
}
`,
  "text-field": `.field {
  display: grid;
  gap: var(--space-1);
}

.label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.input {
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--input);
  border-radius: var(--radius-control);
  background: var(--background);
  color: var(--foreground);
  font: inherit;
}

.input[aria-invalid="true"] {
  border-color: var(--danger);
}

.hint,
.error {
  margin: 0;
  font-size: var(--font-size-sm);
}

.hint {
  color: var(--muted-foreground);
}

.error {
  color: var(--danger);
}
`,
  card: `.card {
  padding: var(--space-6);
  border: 1px solid var(--border);
  border-radius: var(--radius-surface);
  background: var(--surface);
  color: var(--surface-foreground);
  box-shadow: var(--elevation-1);
}

.title {
  margin: 0 0 var(--space-3);
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-tight);
}
`,
  alert: `.alert {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--border);
  border-inline-start-width: var(--space-1);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--surface-foreground);
}

.title {
  margin: 0;
  font-weight: var(--font-weight-semibold);
}

.info {
  border-inline-start-color: var(--info);
}

.success {
  border-inline-start-color: var(--success);
}

.warning {
  border-inline-start-color: var(--warning);
}

.danger {
  border-inline-start-color: var(--danger);
}
`,
  "empty-state": `.empty {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-12) var(--space-6);
  text-align: center;
  color: var(--muted-foreground);
}

.title {
  margin: 0;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  color: var(--foreground);
}

.description {
  margin: 0;
  max-width: 40ch;
}
`,
};
