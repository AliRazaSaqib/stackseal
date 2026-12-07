import { Component, signal } from "@angular/core";
import { formatCount } from "./format";

// Interpolation ({{ }}) escapes untrusted text; no [innerHTML], no sanitizer bypass.
@Component({
  selector: "app-root",
  standalone: true,
  templateUrl: "./app.component.html",
})
export class AppComponent {
  readonly message = signal(`${formatCount(1200)} checks, rendered as text.`);
}
