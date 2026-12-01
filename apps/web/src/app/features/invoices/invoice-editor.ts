import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  calculateInvoiceTotals,
  parseDecimalToUnits,
  type CalculatedInvoiceTotals,
  type CreateInvoiceDto,
} from '@invoice-reconciliation-platform/shared';
import { LucideArrowLeft, LucidePlus, LucideTrash } from '@lucide/angular';
import { CustomersApiService, CustomerRecord } from '../customers/customers-api.service';
import { InvoicesApiService } from './invoices-api.service';

const MONEY_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const QUANTITY_PATTERN = /^-?\d+(?:\.\d{1,3})?$/;
const VAT_PATTERN = /^\d+(?:\.\d{1,2})?$/;

function localDate(): string {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-invoice-editor',
  imports: [
    CurrencyPipe,
    LucideArrowLeft,
    LucidePlus,
    LucideTrash,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './invoice-editor.html',
  styleUrl: './invoice-editor.css',
})
export class InvoiceEditor implements OnInit {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly customersApi = inject(CustomersApiService);
  private readonly invoicesApi = inject(InvoicesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly customers = signal<CustomerRecord[]>([]);
  protected readonly customerSearch = signal('');
  protected readonly loadingCustomers = signal(false);
  protected readonly loadingInvoice = signal(false);
  protected readonly saving = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly calculationError = signal('');
  protected readonly totals = signal<CalculatedInvoiceTotals | null>(null);
  protected readonly issueDate = signal(localDate());
  protected readonly form = this.fb.group({
    customerId: ['', Validators.required],
    currency: ['ZAR', [Validators.required, Validators.pattern(/^[A-Z]{3}$/)]],
    dueDate: [localDate(), Validators.required],
    notes: ['', Validators.maxLength(2000)],
    lines: this.fb.array([this.createLine()]),
  });

  protected get lines(): FormArray {
    return this.form.controls.lines;
  }

  ngOnInit(): void {
    this.loadCustomers();
    const invoiceId = this.route.snapshot.paramMap.get('id');
    if (invoiceId) {
      this.editingId.set(invoiceId);
      this.loadInvoice(invoiceId);
    }
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recalculate());
    this.recalculate();
  }

  protected loadCustomers(): void {
    this.loadingCustomers.set(true);
    this.customersApi.list(this.customerSearch().trim()).subscribe({
      next: (customers) => {
        this.customers.set(customers);
        this.loadingCustomers.set(false);
      },
      error: (error: unknown) => {
        this.loadingCustomers.set(false);
        this.message.set(this.getErrorMessage(error));
      },
    });
  }

  protected onCustomerSearch(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) {
      return;
    }
    this.customerSearch.set(event.target.value);
    this.loadCustomers();
  }

  protected addLine(): void {
    this.lines.push(this.createLine());
    this.form.markAsDirty();
    this.recalculate();
  }

  protected removeLine(index: number): void {
    if (this.lines.length <= 1) {
      return;
    }
    this.lines.removeAt(index);
    this.form.markAsDirty();
    this.recalculate();
  }

  protected save(): void {
    this.message.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving() || this.loadingInvoice() || !this.totals()) {
      if (this.calculationError()) {
        this.message.set(this.calculationError());
      }
      return;
    }

    const raw = this.form.getRawValue();
    let payload: CreateInvoiceDto;
    try {
      payload = {
        customerId: raw.customerId,
        currency: raw.currency,
        dueDate: raw.dueDate,
        notes: raw.notes.trim() || undefined,
        lines: raw.lines.map((line) => ({
          description: line.description.trim(),
          quantityMilli: parseDecimalToUnits(line.quantity, 3),
          unitPriceCents: parseDecimalToUnits(line.unitPrice, 2),
          discountCents: parseDecimalToUnits(line.discount || '0', 2),
          vatRateBasisPoints: parseDecimalToUnits(line.vatRate, 2),
        })),
      };
    } catch (error) {
      this.message.set(
        error instanceof Error ? error.message : 'Check the invoice line values.',
      );
      return;
    }

    this.saving.set(true);
    const editingId = this.editingId();
    const operation = editingId
      ? this.invoicesApi.update(editingId, payload)
      : this.invoicesApi.create(payload);
    operation.subscribe({
      next: (invoice) => {
        this.saving.set(false);
        this.form.markAsPristine();
        void this.router.navigate(['/invoices', invoice.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.set(this.getErrorMessage(error));
      },
    });
  }

  canDeactivate(): boolean {
    if (!this.form.dirty || this.saving()) {
      return true;
    }
    return window.confirm('Discard this unsaved invoice?');
  }

  protected formatCents(cents: number): number {
    return cents / 100;
  }

  private loadInvoice(invoiceId: string): void {
    this.loadingInvoice.set(true);
    this.invoicesApi.get(invoiceId).subscribe({
      next: (invoice) => {
        if (invoice.status !== 'DRAFT') {
          this.message.set('Only draft invoices can be edited.');
          this.loadingInvoice.set(false);
          void this.router.navigate(['/invoices', invoice.id]);
          return;
        }
        this.issueDate.set(invoice.issueDate.slice(0, 10));
        this.form.patchValue({
          customerId: invoice.customerId,
          currency: invoice.currency,
          dueDate: invoice.dueDate.slice(0, 10),
          notes: invoice.notes ?? '',
        });
        this.form.setControl(
          'lines',
          this.fb.array(
            invoice.lines.map((line) =>
              this.fb.group({
                description: [
                  line.description,
                  [Validators.required, Validators.maxLength(500)],
                ],
                quantity: [
                  (line.quantityMilli / 1000).toFixed(3),
                  [Validators.required, Validators.pattern(QUANTITY_PATTERN)],
                ],
                unitPrice: [
                  (line.unitPriceCents / 100).toFixed(2),
                  [Validators.required, Validators.pattern(MONEY_PATTERN)],
                ],
                discount: [
                  (line.discountCents / 100).toFixed(2),
                  [Validators.pattern(MONEY_PATTERN)],
                ],
                vatRate: [
                  (line.vatRateBasisPoints / 100).toFixed(2),
                  [
                    Validators.required,
                    Validators.pattern(VAT_PATTERN),
                    Validators.min(0),
                    Validators.max(100),
                  ],
                ],
              }),
            ),
          ),
        );
        this.form.markAsPristine();
        this.loadingInvoice.set(false);
        this.recalculate();
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.loadingInvoice.set(false);
      },
    });
  }

  private createLine() {
    return this.fb.group({
      description: ['', [Validators.required, Validators.maxLength(500)]],
      quantity: [
        '1',
        [Validators.required, Validators.pattern(QUANTITY_PATTERN)],
      ],
      unitPrice: [
        '0.00',
        [Validators.required, Validators.pattern(MONEY_PATTERN)],
      ],
      discount: ['0.00', [Validators.pattern(MONEY_PATTERN)]],
      vatRate: [
        '15.00',
        [
          Validators.required,
          Validators.pattern(VAT_PATTERN),
          Validators.min(0),
          Validators.max(100),
        ],
      ],
    });
  }

  private recalculate(): void {
    if (this.form.invalid || this.lines.length === 0) {
      this.totals.set(null);
      this.calculationError.set('');
      return;
    }

    try {
      const inputs = this.form.getRawValue().lines.map((line) => ({
        quantityMilli: parseDecimalToUnits(line.quantity, 3),
        unitPriceCents: parseDecimalToUnits(line.unitPrice, 2),
        discountCents: parseDecimalToUnits(line.discount || '0', 2),
        vatRateBasisPoints: parseDecimalToUnits(line.vatRate, 2),
      }));
      this.totals.set(calculateInvoiceTotals(inputs));
      this.calculationError.set('');
    } catch (error) {
      this.totals.set(null);
      this.calculationError.set(
        error instanceof Error ? error.message : 'Unable to calculate invoice totals.',
      );
    }
  }

  private getErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return error instanceof Error ? error.message : 'The request could not be completed.';
    }
    const message = error.error?.message;
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message)) {
      return message.join(' ');
    }
    return error.status === 0 || error.status >= 500
      ? 'The invoice service is unavailable. Please try again.'
      : 'The request could not be completed.';
  }
}
