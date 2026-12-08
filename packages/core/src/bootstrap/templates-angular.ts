import type { ComponentId } from "./blueprints.ts";
import { COMPONENT_CSS } from "./styles.ts";
import type { TemplateFile } from "./templates-react.ts";

/**
 * Angular component foundation: standalone components, signal inputs (input(),
 * model()), OnPush change detection and built-in control flow. Needs Angular 18+.
 * From Angular 20 the style guide drops the `.component` file and class suffixes.
 */
export const MIN_ANGULAR_MAJOR = 18;

const BASE: Record<ComponentId, { file: string; cls: string; selector: string }> = {
  button: { file: "button", cls: "Button", selector: "button[appButton]" },
  "text-field": { file: "text-field", cls: "TextField", selector: "app-text-field" },
  card: { file: "card", cls: "Card", selector: "app-card" },
  alert: { file: "alert", cls: "Alert", selector: "app-alert" },
  "empty-state": { file: "empty-state", cls: "EmptyState", selector: "app-empty-state" },
};

export function angularNames(id: ComponentId, major: number) {
  const b = BASE[id];
  const modern = major >= 20;
  return {
    dir: b.file,
    file: modern ? `${b.file}.ts` : `${b.file}.component.ts`,
    cls: modern ? b.cls : `${b.cls}Component`,
    selector: b.selector,
  };
}

/** The button styles its host <button>, so class selectors become :host selectors. */
function hostify(css: string): string {
  return css.replace(/^\.([a-z]+)([^\s,{]*)/gm, (_, name: string, rest: string) =>
    name === "button" ? `:host${rest}` : `:host(.${name}${rest})`,
  );
}

const indent = (text: string, n: number) =>
  text
    .split("\n")
    .map((l) => (l ? " ".repeat(n) + l : l))
    .join("\n");

const BODY: Record<
  ComponentId,
  { imports: string; template: string; host?: string; members: string }
> = {
  button: {
    imports: "",
    host: `host: { "[class]": "variant() + ' ' + size()" },`,
    template: "<ng-content />",
    members: `/** Need a new look? Add a variant here instead of creating another button. */
readonly variant = input<"primary" | "secondary" | "ghost" | "destructive">("primary");
readonly size = input<"sm" | "md" | "lg">("md");`,
  },
  "text-field": {
    imports: ", computed, model",
    template: `<div class="field">
  <label [for]="id()" class="label">{{ label() }}</label>
  <input
    [id]="id()"
    class="input"
    [type]="type()"
    [value]="value()"
    [attr.autocomplete]="autocomplete() ?? null"
    [attr.aria-invalid]="error() ? true : null"
    [attr.aria-describedby]="describedBy()"
    (input)="onInput($event)"
  />
  @if (hint()) {
    <p [id]="id() + '-hint'" class="hint">{{ hint() }}</p>
  }
  @if (error()) {
    <p [id]="id() + '-error'" class="error" role="alert">{{ error() }}</p>
  }
</div>`,
    members: `/** Required so the label, hint and error are always connected to the input. */
readonly id = input.required<string>();
readonly label = input.required<string>();
readonly type = input<"text" | "email" | "password" | "search" | "tel" | "url">("text");
readonly autocomplete = input<string>();
readonly hint = input<string>();
readonly error = input<string>();
/** Two-way binding: [(value)]="name". */
readonly value = model("");

readonly describedBy = computed(
  () =>
    [this.hint() && this.id() + "-hint", this.error() && this.id() + "-error"]
      .filter(Boolean)
      .join(" ") || null,
);

onInput(event: Event): void {
  this.value.set((event.target as HTMLInputElement).value);
}`,
  },
  card: {
    imports: "",
    template: `<div class="card">
  @if (title()) {
    @switch (headingLevel()) {
      @case (3) { <h3 class="title">{{ title() }}</h3> }
      @case (4) { <h4 class="title">{{ title() }}</h4> }
      @default { <h2 class="title">{{ title() }}</h2> }
    }
  }
  <ng-content />
</div>`,
    members: `readonly title = input<string>();
/** Keep the page's heading order. */
readonly headingLevel = input<2 | 3 | 4>(2);`,
  },
  alert: {
    imports: "",
    template: `<div [attr.role]="tone() === 'danger' ? 'alert' : 'status'" [class]="'alert ' + tone()">
  @if (title()) {
    <p class="title">{{ title() }}</p>
  }
  <ng-content />
</div>`,
    members: `/** Danger alerts interrupt screen readers (role="alert"); the others are polite. */
readonly tone = input<"info" | "success" | "warning" | "danger">("info");
readonly title = input<string>();`,
  },
  "empty-state": {
    imports: "",
    template: `<div class="empty">
  @switch (headingLevel()) {
    @case (1) { <h1 class="title">{{ title() }}</h1> }
    @case (3) { <h3 class="title">{{ title() }}</h3> }
    @default { <h2 class="title">{{ title() }}</h2> }
  }
  @if (description()) {
    <p class="description">{{ description() }}</p>
  }
  <ng-content select="[action]" />
</div>`,
    members: `readonly title = input.required<string>();
readonly description = input<string>();
readonly headingLevel = input<1 | 2 | 3>(2);`,
  },
};

export function angularComponent(id: ComponentId, major: number): TemplateFile[] {
  const n = angularNames(id, major);
  const b = BODY[id];
  const css = id === "button" ? hostify(COMPONENT_CSS[id]) : COMPONENT_CSS[id];
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
  const lines: Array<string | null> = [
    `import { ChangeDetectionStrategy, Component, input${b.imports} } from "@angular/core";`,
    "",
    "@Component({",
    `  selector: "${n.selector}",`,
    major < 19 ? "  standalone: true," : null,
    b.host ? `  ${b.host}` : null,
    "  template: `",
    indent(esc(b.template), 4),
    "  `,",
    "  styles: `",
    indent(esc(css.trimEnd()), 4),
    "  `,",
    "  changeDetection: ChangeDetectionStrategy.OnPush,",
    "})",
    `export class ${n.cls} {`,
    indent(b.members, 2),
    "}",
    "",
  ];
  return [{ path: `${n.dir}/${n.file}`, content: lines.filter((l) => l !== null).join("\n") }];
}
