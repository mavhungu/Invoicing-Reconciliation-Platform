import { Component, input } from '@angular/core';
import {
  LucideFileText,
  LucideLayoutDashboard,
  LucideLogOut,
  LucideRepeat2,
  LucideSettings,
  LucideUsersRound,
} from '@lucide/angular';

export type IconName =
  | 'dashboard'
  | 'customers'
  | 'invoices'
  | 'reconciliation'
  | 'settings'
  | 'logout';

@Component({
  selector: 'app-icon',
  template: `
    @switch (name()) {
      @case ('dashboard') { <svg lucideLayoutDashboard size="20" /> }
      @case ('customers') { <svg lucideUsersRound size="20" /> }
      @case ('invoices') { <svg lucideFileText size="20" /> }
      @case ('reconciliation') { <svg lucideRepeat2 size="20" /> }
      @case ('settings') { <svg lucideSettings size="20" /> }
      @case ('logout') { <svg lucideLogOut size="18" /> }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 20px;
      height: 20px;
      flex: 0 0 20px;
    }

    :host svg {
      display: block;
    }
  `,
  imports: [
    LucideFileText,
    LucideLayoutDashboard,
    LucideLogOut,
    LucideRepeat2,
    LucideSettings,
    LucideUsersRound,
  ],
})
export class Icon {
  readonly name = input.required<IconName>();
}
