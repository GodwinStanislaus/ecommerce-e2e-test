import { expect, type Locator, type Page } from '@playwright/test';

import { env } from '../support/env';

export class LoginPage {
  readonly mobile: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;
  readonly workspaceHeading: Locator;
  readonly codeHeading: Locator;
  readonly code: Locator;
  readonly verify: Locator;

  constructor(private readonly page: Page) {
    this.mobile = page.getByLabel('Mobile number');
    this.password = page.getByLabel('Password', { exact: true });
    this.submit = page.getByRole('button', { name: /^sign in/i });
    this.error = page.getByRole('alert');
    this.workspaceHeading = page.getByRole('heading', { name: 'Choose a business' });
    this.codeHeading = page.getByRole('heading', { name: "Verify it's you" });
    // Six one-digit boxes ("Verification code digit 1".."6") in newer UIs, one field in older ones.
    this.code = page.getByRole('textbox', { name: /^Verification code( digit 1)?$/ });
    this.verify = page.getByRole('button', { name: /^verify/i });
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
    await expect(this.submit).toBeVisible();
  }

  async fill(mobile: string, password: string): Promise<void> {
    await this.mobile.fill(mobile);
    await this.password.fill(password);
  }

  /** Signs in and, when the account has several businesses, picks one (first listed if none named). */
  async signIn(mobile: string, password: string, business = ''): Promise<void> {
    await this.fill(mobile, password);
    await this.submit.click();

    const landed = this.page.waitForURL((url) => !url.pathname.startsWith('/login'));
    const picker = this.workspaceHeading.waitFor();
    const codeStep = this.codeHeading.waitFor();
    await Promise.race([landed, picker, codeStep]);

    // Accounts sign in with a second step. The API runs SMS_MODE=fixed, so the code is a known constant.
    if (await this.codeHeading.isVisible()) {
      // Typing (not fill) so the digit boxes advance on their own.
      await this.code.click();
      await this.code.pressSequentially(env.twoFactorCode);
      // Newer UIs submit on the sixth digit (Verify disables, then the step is replaced); older ones need the click.
      const verifyReady = this.verify.and(this.page.locator(':enabled'));
      await Promise.race([landed, verifyReady.or(this.workspaceHeading).first().waitFor()]);
      if (await verifyReady.isVisible()) {
        try {
          await verifyReady.click({ timeout: 3000 });
        } catch (error) {
          // The auto-submit can replace the step between the check and the click; only that is fine.
          if (await this.codeHeading.isVisible()) throw error;
        }
      }
      await Promise.race([landed, picker]);
    }

    if (await this.workspaceHeading.isVisible()) {
      const items = this.page.getByRole('listitem').getByRole('button');
      const choice = business ? items.filter({ hasText: new RegExp(business, 'i') }).first() : items.first();
      await choice.click();
      await landed;
    }
  }
}
