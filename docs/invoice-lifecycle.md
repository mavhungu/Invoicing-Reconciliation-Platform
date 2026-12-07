# Invoice Lifecycle

This document defines the Phase 2 invoice lifecycle for the invoicing and reconciliation platform.

## Goals

The invoice lifecycle must protect financial correctness by ensuring:

- invoice numbers are sequential per tenant;
- draft invoices can be edited before being sent;
- sent invoices are locked against direct editing;
- corrections after sending are handled by voiding and reissuing, not mutation;
- payment-related statuses are controlled by payment allocation logic;
- every status-changing action writes an audit log entry;
- tenant isolation is enforced by application filtering and PostgreSQL RLS.

## Invoice statuses

| Status | Meaning |
|---|---|
| `DRAFT` | Invoice is being prepared and can still be edited. |
| `SENT` | Invoice has been issued to the customer and is locked against direct edits. |
| `PARTIALLY_PAID` | One or more payments have been allocated, but an outstanding balance remains. |
| `PAID` | The invoice outstanding balance is zero. |
| `OVERDUE` | The invoice is unpaid or partially paid after its due date. |
| `VOID` | The invoice was cancelled/reversed and must no longer be collected. |

## Allowed transitions

| From | To | Triggered by | Actor | Side effects |
|---|---|---|---|---|
| `DRAFT` | `SENT` | Send invoice | `owner`, `accountant` | Generate/send invoice PDF, set `sentAt`, write audit log, lock edits. |
| `DRAFT` | `VOID` | Void draft | `owner`, `accountant` | Set `voidedAt`, write audit log. |
| `SENT` | `OVERDUE` | Mark overdue | `owner`, `accountant`, later system job | Validate due date has passed, write audit log. |
| `SENT` | `VOID` | Void issued invoice | `owner`, `accountant` | Set `voidedAt`, write audit log. |
| `SENT` | `PARTIALLY_PAID` | Payment allocation | System/payment service | Update outstanding balance, write payment/audit records. |
| `SENT` | `PAID` | Payment allocation | System/payment service | Set outstanding balance to zero, write payment/audit records. |
| `PARTIALLY_PAID` | `PAID` | Payment allocation | System/payment service | Set outstanding balance to zero, write payment/audit records. |
| `PARTIALLY_PAID` | `OVERDUE` | Mark overdue | `owner`, `accountant`, later system job | Validate due date has passed, write audit log. |
| `PARTIALLY_PAID` | `VOID` | Void issued invoice | `owner`, `accountant` | Set `voidedAt`, write audit log. |
| `OVERDUE` | `PARTIALLY_PAID` | Payment allocation | System/payment service | Update outstanding balance, write payment/audit records. |
| `OVERDUE` | `PAID` | Payment allocation | System/payment service | Set outstanding balance to zero, write payment/audit records. |
| `OVERDUE` | `VOID` | Void overdue invoice | `owner`, `accountant` | Set `voidedAt`, write audit log. |

## Disallowed transitions

The following transitions are intentionally blocked:

| From | To | Reason |
|---|---|---|
| `DRAFT` | `PAID` | Payments must not apply to unissued invoices. |
| `DRAFT` | `PARTIALLY_PAID` | Payments must not apply to unissued invoices. |
| `DRAFT` | `OVERDUE` | Draft invoices are not collectable. |
| `SENT` | `DRAFT` | Issued invoices must not be changed after sending. |
| `PAID` | Any manual status | Paid invoices should only change through future reversal/credit-note workflows. |
| `VOID` | Any status | Voided invoices are terminal. |

## Editing rules

Only `DRAFT` invoices can be edited.

Once an invoice is `SENT`, the original invoice is treated as an issued financial document. Its customer, line items, totals, VAT, due date, and currency should not be changed directly.

This prevents:

- audit gaps;
- customer disputes caused by mutable issued invoices;
- reconciliation errors;
- incorrect VAT or revenue reporting.

## Correction strategy

### Before sending

If an error is found before sending, edit the draft invoice.

### After sending

If an error is found after sending:

1. Void the incorrect invoice.
2. Write an audit log entry with the reason.
3. Create and send a replacement invoice.

This is the Phase 2 correction model.

### Future enhancement: credit notes

Credit notes are not part of Phase 2. They should be added later for cases where an issued invoice has already been partially or fully paid and the business needs to reduce or reverse the amount owed without deleting or mutating the original invoice.

## Payment-related statuses

`PARTIALLY_PAID` and `PAID` are not manually assigned by invoice endpoints.

They are controlled by payment allocation logic because the invoice status must match the invoice's outstanding balance.

Rules:

- if `outstandingCents === totalCents`, status remains `SENT` or `OVERDUE`;
- if `0 < outstandingCents < totalCents`, status becomes `PARTIALLY_PAID`;
- if `outstandingCents === 0`, status becomes `PAID`;
- reversing a payment allocation may move an invoice from `PAID` back to `PARTIALLY_PAID`, `SENT`, or `OVERDUE`.

## PDF and email delivery

Phase 2 includes functional PDF generation and invoice sending.

Current implementation uses PDFKit because it is lighter than browser-based HTML-to-PDF rendering and does not require Docker or a headless browser runtime.

For Phase 3, invoice email delivery should be moved to a background job so that:

- HTTP requests do not block on SMTP latency;
- external email calls do not happen inside database transactions;
- retries can be idempotent;
- failed emails can be monitored and retried safely.

## Tenant isolation

Every invoice and invoice line is tenant-owned.

Application code must always scope invoice queries by `tenantId`, and PostgreSQL Row-Level Security must enforce tenant isolation at the database layer.

Invoice numbers are unique per tenant, not globally unique.
