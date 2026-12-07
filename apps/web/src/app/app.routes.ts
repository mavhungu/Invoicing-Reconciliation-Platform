import { Route } from '@angular/router';
import { authGuard, roleGuard } from './core/auth/auth.guard';
import { unsavedChangesGuard } from './core/auth/unsaved-changes.guard';
import { CustomersPage } from './features/customers/customers-page';
import { Dashboard } from './features/dashboard/dashboard';
import { InvoiceDetail } from './features/invoices/invoice-detail';
import { InvoiceEditor } from './features/invoices/invoice-editor';
import { InvoicesPage } from './features/invoices/invoices-page';
import { PaymentsPage } from './features/payments/payments-page';
import { RecurringInvoicesPage } from './features/payments/recurring-invoices-page';
import { PlaceholderPage } from './features/placeholder-page';
import { SignIn } from './features/login/sign-in';
import { Shell } from './layout/shell';

export const appRoutes: Route[] = [
  { path: 'sign-in', component: SignIn, title: 'Sign in | RonewaPay' },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: Dashboard, title: 'Dashboard | RonewaPay' },
      {
        path: 'customers',
        component: CustomersPage,
        title: 'Customers | RonewaPay',
      },
      {
        path: 'invoices/new',
        component: InvoiceEditor,
        canActivate: [roleGuard],
        canDeactivate: [unsavedChangesGuard],
        title: 'New invoice | RonewaPay',
        data: { roles: ['owner', 'accountant'] },
      },
      {
        path: 'invoices',
        component: InvoicesPage,
        title: 'Invoices | RonewaPay',
      },
      {
        path: 'payments',
        component: PaymentsPage,
        title: 'Payments | RonewaPay',
        canActivate: [roleGuard],
        data: { roles: ['owner', 'accountant'] },
      },
      {
        path: 'recurring-invoices',
        component: RecurringInvoicesPage,
        title: 'Recurring invoices | RonewaPay',
        canActivate: [roleGuard],
        data: { roles: ['owner', 'accountant'] },
      },
      {
        path: 'invoices/:id/edit',
        component: InvoiceEditor,
        canActivate: [roleGuard],
        canDeactivate: [unsavedChangesGuard],
        title: 'Edit invoice | RonewaPay',
        data: { roles: ['owner', 'accountant'] },
      },
      {
        path: 'invoices/:id',
        component: InvoiceDetail,
        title: 'Invoice | RonewaPay',
      },
      {
        path: 'reconciliation',
        component: PlaceholderPage,
        title: 'Reconciliation | RonewaPay',
        data: {
          title: 'Reconciliation',
          message: 'Import bank statements to start matching transactions.',
        },
      },
      {
        path: 'settings',
        component: PlaceholderPage,
        canActivate: [roleGuard],
        title: 'Settings | RonewaPay',
        data: {
          roles: ['owner'],
          title: 'Settings',
          message: 'Organisation settings will be available here.',
        },
      },
    ],
  },
  { path: '**', redirectTo: 'sign-in' },
];
