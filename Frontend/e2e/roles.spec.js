// Role boundaries as users see them (runs after the full workflow created learner E2E-0001).
import { expect, test } from '@playwright/test'

import { field, navLink, signIn, signOut } from './helpers'

test('School Head reads learner records but cannot change them', async ({ page }) => {
  await signIn(page, 'head')
  await expect(page.getByRole('link', { name: 'Open the IEP for Paolo Endtoend' })).toBeVisible()
  // Ctrl+K finds a learner from any page.
  await page.keyboard.press('Control+k')
  await page.keyboard.type('endto')
  await expect(page.getByRole('option', { name: /Paolo Endtoend/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Paolo Endtoend' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit learner' })).toHaveCount(0)
  await expect(field(page, 'Teacher to assign')).toHaveCount(0)
  await page.getByRole('tab', { name: /Assessments/ }).click()
  await expect(page.getByRole('link', { name: 'Add a report' })).toHaveCount(0)
  await expect(navLink(page, 'Audit log')).toHaveCount(0)
})

test('A Teacher who is not assigned cannot open the learner', async ({ page }) => {
  await signIn(page, 'other')
  await navLink(page, 'Learners').click()
  await expect(page.getByText(/^No learners/)).toBeVisible()
  await expect(page.getByRole('link', { name: /^Endtoend, Paolo/ })).toHaveCount(0)
  await page.goto('/learners/1')
  await expect(page.getByRole('heading', { name: 'Learner not found' })).toBeVisible()
})

test('The System Admin manages users and the audit log, not learners', async ({ page }) => {
  await signIn(page, 'admin')
  await expect(navLink(page, 'Users')).toBeVisible()
  await expect(navLink(page, 'Learners')).toHaveCount(0)
  await navLink(page, 'Audit log').click()
  await field(page, 'What').selectOption('auth')
  await page.getByRole('button', { name: 'Show results' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'E2E Administrator signed in' }).first()).toBeVisible()
  await page.goto('/learners')
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByText("You don't have access to that page.")).toBeVisible()
})

test('Open tabs share one session', async ({ page, context }) => {
  await signIn(page, 'admin')
  const second = await context.newPage()
  await second.goto('/admin/users')
  await expect(second.getByRole('heading', { name: 'Users' })).toBeVisible() // no sign-in in the new tab
  await signOut(second)
  await expect(page).toHaveURL(/\/login/) // the first tab follows
  await second.close()
})

test('The System Admin sets up the school year and checks system health', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept())
  await signIn(page, 'admin')
  await navLink(page, 'School year').click()
  await page.getByRole('button', { name: '+ Add a school year' }).click()
  const name = await field(page, 'School year').inputValue()
  expect(name).toMatch(/^\d{4}-\d{4}$/)  // prefilled from today's date
  await page.getByRole('button', { name: 'Add a school year' }).click()
  await expect(page.getByText(`${name} added.`)).toBeVisible()
  await page.getByRole('button', { name: 'Make current' }).click()
  await expect(page.getByText(`${name} is now the current school year.`)).toBeVisible()

  await navLink(page, 'System health').click()
  await expect(page.getByRole('heading', { name: 'System health' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Database/ })).toBeVisible()
  await expect(page.getByText(/OCR|embedding|worker/i)).toHaveCount(0)
})
