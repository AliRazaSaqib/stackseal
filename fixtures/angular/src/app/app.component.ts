import { Component, inject } from "@angular/core";
import { DomSanitizer } from "@angular/platform-browser";

// Deliberate issues: [innerHTML] in inline template, sanitizer bypass, missing alt in external template.
@Component({
  selector: "app-root",
  standalone: true,
  template: `
    <section>
      <div [innerHTML]="content"></div>
      <img [src]="logo" [alt]="logoAlt" />
    </section>
  `,
})
export class AppComponent {
  private readonly sanitizer = inject(DomSanitizer);
  content = this.sanitizer.bypassSecurityTrustHtml(location.hash);
  logo = "/logo.png";
  logoAlt = "Logo";
}
