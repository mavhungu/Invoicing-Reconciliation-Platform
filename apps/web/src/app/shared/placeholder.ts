import { Component, input } from '@angular/core';

@Component({
  selector: 'app-placeholder',
  template: `
    <section class="placeholder">
      <h2>{{ title() }}</h2>
      <p>{{ message() }}</p>
    </section>
  `,
  styles: `
    .placeholder {
      padding: 24px;
      border: 1px solid var(--color-border);
      border-radius: 10px;
      color: var(--color-muted);
      background: var(--color-surface);
      box-shadow: 0 2px 8px rgb(20 30 40 / 3%);
    }

    h2 {
      margin: 0 0 7px;
      color: var(--color-text);
      font-size: 15px;
    }

    p {
      margin: 0;
      font-size: 13px;
      line-height: 1.55;
    }
  `,
})
export class Placeholder {
  readonly title = input.required<string>();
  readonly message = input('This section is not available yet.');
}
