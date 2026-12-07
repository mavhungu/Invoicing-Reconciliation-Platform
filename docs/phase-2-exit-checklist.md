# Phase 2 Exit Checklist: Customers and Invoices

This checklist tracks whether Phase 2 is complete enough to move into Phase 3 payments and automation.

## Schema

- [x] `Customer` exists.
- [x] `Invoice` exists.
- [x] `InvoiceLine` exists.
- [x] All customer/invoice models are tenant-scoped.
- [x] Common tenant-scoped indexes exist.
- [x] Money is stored as integer cents.
- [x] Currency is stored per invoice.
- [x] VAT rate is stored per invoice line.
- [x] Discount is stored per invoice line.
- [x] Invoice status supports `DRAFT`, `SENT`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, and `VOID`.
- [x] Invoice number is unique per tenant.
- [x] Customers are archived with `archivedAt`, not hard-deleted.
- [x] Customer payer aliases exist for future reconciliation.
- [x] Invoice due date exists.
- [x] Invoice outstanding amount exists.

## Shared money calculation

- [x] Invoice totals are calculated in `libs/shared`.
- [x] Calculation uses integer arithmetic/BigInt, not floating-point money arithmetic.
- [x] Rounding strategy is documented.
- [x] Per-line VAT calculation exists.
- [x] Discounts are included.
- [x] Zero and negative line values are handled according to the shared calculator rules.
- [x] Unsafe/oversized integer values are rejected.
- [x] Jest tests cover invoice calculation edge cases.

## Customers backend

- [x] Customers can be listed.
- [x] Customers can be searched.
- [x] Customers can be created.
- [x] Customers can be updated.
- [x] Customers can be archived.
- [x] Archived customers are excluded from normal invoice creation.
- [x] Customer changes write audit logs.
- [x] Customer routes require authentication.
- [x] Customer writes require `owner` or `accountant`.
- [x] `viewer` users are read-only.

## Invoices backend

- [x] Invoices can be listed.
- [x] Invoices can be filtered by status.
- [x] Invoice detail can be fetched.
- [x] Draft invoices can be created.
- [x] Draft invoices can be edited.
- [x] Sent/non-draft invoices cannot be edited.
- [x] Invoice creation calculates and stores line totals.
- [x] Invoice creation sets `outstandingCents = totalCents`.
- [x] Invoice creation writes audit logs.
- [x] Invoice updates write audit logs.
- [x] Invoice status transitions are validated.
- [x] Invalid status transitions are rejected.
- [x] `PARTIALLY_PAID` and `PAID` cannot be manually assigned by invoice endpoints.
- [x] Invoice voiding writes audit logs and does not delete invoice records.
- [x] Invoice routes require authentication.
- [x] Invoice writes require `owner` or `accountant`.
- [x] `viewer` users are read-only.

## Sequential invoice numbers

- [x] Invoice numbers are generated from a tenant-scoped counter.
- [x] Invoice numbers are generated inside the same transaction as invoice creation.
- [x] Invoice numbers are unique per tenant at the database level.
- [x] PostgreSQL integration test exists for concurrent invoice creation.
- [ ] PostgreSQL integration test also proves tenant sequences are independent.

## PDF generation and sending

- [x] Invoice PDFs can be generated.
- [x] PDF includes invoice number.
- [x] PDF includes tenant/company details.
- [x] PDF includes customer details.
- [x] PDF includes invoice line items.
- [x] PDF includes subtotal, VAT, discount, and total.
- [x] PDF includes banking details when configured.
- [x] PDF can be streamed to the HTTP response.
- [x] Invoice sending requires customer email.
- [x] Invoice sending writes audit logs.
- [ ] Email sending is moved out of the request/transaction path. Deferred to Phase 3 background jobs.

## Angular UI

- [x] Customer page exists.
- [x] Invoice list page exists.
- [x] Invoice editor exists.
- [x] Invoice detail page exists.
- [x] Invoice editor uses reactive forms.
- [x] Invoice editor uses signals for component state.
- [x] Invoice editor uses shared invoice calculation.
- [x] Invoice editor supports adding/removing lines.
- [x] Invoice editor validates required fields.
- [x] Invoice editor protects against unsaved changes.
- [x] Invoice editor blocks editing non-draft invoices.
- [x] Invoice detail supports send/download/void actions.
- [ ] Full payment history is incomplete until Phase 3 payment allocations are complete.

## Known Phase 3 carry-over

The following items are intentionally carried into Phase 3:

- asynchronous invoice email delivery through background jobs;
- payment allocation-driven invoice status updates;
- complete payment history display;
- overdue detection automation;
- recurring invoice generation;
- reminder email scheduling.
