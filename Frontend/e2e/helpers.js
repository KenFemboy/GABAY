import { expect } from '@playwright/test'

// Must match Backend/app/scripts/e2e_server.py
export const PASSWORD = 'e2e-only-password-2026'
export const USERS = {
  admin: 'e2e.admin@example.test',
  coordinator: 'e2e.coordinator@example.test',
  teacher: 'e2e.teacher@example.test',
  other: 'e2e.other@example.test',
  head: 'e2e.head@example.test',
}

export async function signIn(page, who) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(USERS[who])
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard/)
}

export async function signOut(page) {
  await page.getByRole('button', { name: /sign out/i }).click()
  await expect(page).toHaveURL(/\/login/)
}

/** ISO date (YYYY-MM-DD) n days before today, never before `notBefore`. */
export function daysAgo(n, notBefore) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  const iso = d.toISOString().slice(0, 10)
  return notBefore && iso < notBefore ? notBefore : iso
}

export function schoolYear(today = new Date()) {
  const y = today.getFullYear()
  return today.getMonth() >= 5 ? `${y}-${y + 1}` : `${y - 1}-${y}`
}

/** Answer "yes" in the app's own confirm dialog (shared/components/ConfirmDialog). */
export async function confirmDialog(page) {
  const ask = page.getByRole('alertdialog')
  await ask.getByRole('button').last().click()
  await expect(ask).toHaveCount(0)
}

/** Accept every browser dialog (window.prompt) on this page. */
export function acceptDialogs(page) {
  page.on('dialog', (dialog) => dialog.accept())
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Find a form control by the START of its label. Controls wrapped in a <label> include their
 * current value in the accessible name ("Baseline value30"), so exact matching is brittle,
 * and plain substring matching hits other fields ("Filter by school year").
 */
export function field(scope, text) {
  return scope.getByLabel(new RegExp(`^${escape(text)}`))
}

/** A link in the main navigation (the home page repeats some of them under "Everything else"). */
export function navLink(page, name) {
  return page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true })
}
