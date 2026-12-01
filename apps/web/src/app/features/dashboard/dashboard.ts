import { Component } from '@angular/core';
import {
  LucideCircleDollarSign,
  LucideReceipt,
  LucideRepeat2,
} from '@lucide/angular';
import { Placeholder } from '../../shared/placeholder';

@Component({
  selector: 'app-dashboard',
  imports: [LucideCircleDollarSign, LucideReceipt, LucideRepeat2, Placeholder],
  template: `
    <header class="page-header">
      <div>
        <p class="eyebrow">Overview</p>
        <h1>Dashboard</h1>
        <p class="subtitle">Your invoicing and reconciliation at a glance.</p>
      </div>
      <span class="period">This month</span>
    </header>

    <section class="summary-grid" aria-label="Monthly summary">
      <article class="summary-card">
        <div class="summary-card-heading">
          <span class="summary-icon"><svg lucideReceipt size="18" /></span>
          <span>Outstanding invoices</span>
        </div>
        <strong>—</strong>
        <small>Invoice data will appear here</small>
      </article>
      <article class="summary-card">
        <div class="summary-card-heading">
          <span class="summary-icon"><svg lucideCircleDollarSign size="18" /></span>
          <span>Payments received</span>
        </div>
        <strong>—</strong>
        <small>Payment data will appear here</small>
      </article>
      <article class="summary-card">
        <div class="summary-card-heading">
          <span class="summary-icon"><svg lucideRepeat2 size="18" /></span>
          <span>Unmatched transactions</span>
        </div>
        <strong>—</strong>
        <small>Import a statement to get started</small>
      </article>
    </section>

    <app-placeholder
      title="Your workspace is ready"
      message="Invoices, bank statements, and reconciliation activity will appear here once connected."
    />
  `,
  styles: `
    :host {
      display: block;
    }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 20px;
      margin-bottom: 26px;
    }

    .eyebrow {
      margin: 0 0 8px;
      color: var(--color-brand);
      font-size: 13px;
      font-weight: 650;
      letter-spacing: 1.1px;
      text-transform: uppercase;
    }

    h1 {
      margin: 0;
      color: var(--color-text);
      font-size: clamp(28px, 4vw, 34px);
      letter-spacing: -1.1px;
    }

    .subtitle {
      margin: 10px 0 0;
      color: var(--color-muted);
      font-size: 14px;
    }

    .period {
      padding: 8px 11px;
      border: 1px solid var(--color-border);
      border-radius: 7px;
      color: var(--color-muted);
      background: var(--color-surface);
      font-size: 12px;
    }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }

    .summary-card {
      display: grid;
      min-height: 150px;
      align-content: space-between;
      gap: 14px;
      padding: 18px;
      border: 1px solid var(--color-border);
      border-radius: 10px;
      background: var(--color-surface);
      box-shadow: 0 2px 8px rgb(20 30 40 / 3%);
    }

    .summary-card-heading {
      display: flex;
      align-items: center;
      gap: 9px;
      color: var(--color-muted);
      font-size: 12px;
      font-weight: 550;
    }

    .summary-icon {
      display: grid;
      width: 34px;
      height: 34px;
      flex: 0 0 34px;
      place-items: center;
      border-radius: 9px;
      color: var(--color-brand);
      background: var(--color-brand-soft);
    }

    .summary-card small {
      color: var(--color-muted);
      font-size: 11px;
    }

    .summary-card strong {
      color: var(--color-text);
      font-size: 25px;
      letter-spacing: -0.5px;
    }

    @media (max-width: 720px) {
      .summary-grid {
        grid-template-columns: 1fr;
      }

      .page-header {
        align-items: center;
      }
    }
  `,
})
export class Dashboard {}
