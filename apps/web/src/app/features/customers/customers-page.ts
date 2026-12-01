import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import {
  LucideArchive,
  LucideCirclePlus,
  LucidePencil,
  LucideSearch,
} from '@lucide/angular';
import {
  CustomersApiService,
  CustomerDirectoryRecord,
  CustomerRecord,
} from './customers-api.service';
import { TenantService } from '../../core/tenant/tenant.service';

@Component({
  selector: 'app-customers-page',
  imports: [
    CurrencyPipe,
    FormsModule,
    LucideArchive,
    LucideCirclePlus,
    LucidePencil,
    LucideSearch,
  ],
  templateUrl: './customers-page.html',
  styleUrl: './customers-page.css',
})
export class CustomersPage implements OnInit {
  private readonly api = inject(CustomersApiService);
  private readonly tenant = inject(TenantService);

  protected readonly customers = signal<CustomerDirectoryRecord[]>([]);
  protected readonly canManage = computed(() =>
    ['owner', 'accountant'].includes(this.tenant.activeRole() ?? ''),
  );
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly message = signal('');
  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected search = '';
  protected name = '';
  protected email = '';
  protected phone = '';
  protected taxNumber = '';
  protected notes = '';
  protected payerNames = '';

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.list(this.search.trim()).subscribe({
      next: (customers) => {
        this.customers.set(customers);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  protected save(form: NgForm): void {
    if (form.invalid || this.saving()) {
      form.control.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.message.set('');
    const request = {
      name: this.name.trim(),
      email: this.email.trim() || undefined,
      phone: this.phone.trim() || undefined,
      taxNumber: this.taxNumber.trim() || undefined,
      notes: this.notes.trim() || undefined,
      payerNames: this.payerNames
        .split(',')
        .map((payerName) => payerName.trim())
        .filter(Boolean),
    };
    const editingId = this.editingId();
    const operation = editingId
      ? this.api.update(editingId, request)
      : this.api.create(request);

    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.resetForm(form);
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.set(this.getErrorMessage(error));
      },
    });
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.name = '';
    this.email = '';
    this.phone = '';
    this.taxNumber = '';
    this.notes = '';
    this.payerNames = '';
    this.formOpen.set(true);
    this.message.set('');
  }

  protected edit(customer: CustomerRecord): void {
    this.editingId.set(customer.id);
    this.name = customer.name;
    this.email = customer.email ?? '';
    this.phone = customer.phone ?? '';
    this.taxNumber = customer.taxNumber ?? '';
    this.notes = customer.notes ?? '';
    this.payerNames = customer.payerNames.join(', ');
    this.formOpen.set(true);
  }

  protected statusLabel(customer: CustomerDirectoryRecord): string {
    if (customer.overdueDays > 0) {
      return `${customer.overdueDays} days overdue`;
    }
    return customer.openInvoiceCount > 0 ? 'Current' : 'Paid up';
  }

  protected statusType(customer: CustomerDirectoryRecord): string {
    if (customer.overdueDays > 0) {
      return 'overdue';
    }
    return customer.openInvoiceCount > 0 ? 'current' : 'paid';
  }

  protected archive(customer: CustomerRecord): void {
    if (
      this.saving() ||
      !window.confirm(`Archive ${customer.name}? Existing invoices will be kept.`)
    ) {
      return;
    }
    this.saving.set(true);
    this.api.archive(customer.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.set(this.getErrorMessage(error));
      },
    });
  }

  protected cancelEdit(form: NgForm): void {
    this.resetForm(form);
  }

  private resetForm(form: NgForm): void {
    this.editingId.set(null);
    this.formOpen.set(false);
    this.name = '';
    this.email = '';
    this.phone = '';
    this.taxNumber = '';
    this.notes = '';
    this.payerNames = '';
    form.resetForm();
  }

  private getErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'The request could not be completed. Please try again.';
    }
    const message = error.error?.message;
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message)) {
      return message.join(' ');
    }
    return error.status === 0 || error.status >= 500
      ? 'The customer service is unavailable. Please try again.'
      : 'The request could not be completed.';
  }
}
