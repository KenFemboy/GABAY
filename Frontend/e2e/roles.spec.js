// Role boundaries as users see them (runs after the full workflow created learner E2E-0001).
import { expect, test } from '@playwright/test'

import { field, navLink, signIn } from './helpers'

test('School Head reads learner records but cannot change them', async ({ page }) => {
  await signIn(page, 'head')
  await navLink(page, 'Learners').click()
  await page.getByRole('cell', { name: 'Endtoend, Paolo' }).click()
  await expect(page.getByRole('heading', { name: 'Paolo Endtoend' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit learner' })).toHaveCount(0)
  await expect(field(page, 'Teacher to assign')).toHaveCount(0)
  await page.getByRole('tab', { name: /Assessments/ }).click()
  await expect(page.getByRole('button', { name: 'Add the report' })).toHaveCount(0)
  await expect(navLink(page, 'Audit log')).toHaveCount(0)
})

test('A Teacher who is not assigned cannot open the learner', async ({ page }) => {
  await signIn(page, 'other')
  await navLink(page, 'Learners').click()
  await expect(page.getByRole('cell', { name: 'Endtoend, Paolo' })).toHaveCount(0)
  await page.goto('/learners/1')
  await expect(page.getByRole('heading', { name: 'Learner not found' })).toBeVisible()
})

test('The System Admin manages users and the audit log, not learners', async ({ page }) => {
  await signIn(page, 'admin')
  await expect(navLink(page, 'Users')).toBeVisible()
  await expect(navLink(page, 'Learners')).toHaveCount(0)
  await navLink(page, 'Audit log').click()
  await field(page, 'Type').selectOption('auth')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByText('Signed in').first()).toBeVisible()
  await page.goto('/learners')
  await expect(page.getByText(/not have access|not allowed|permission/i).first()).toBeVisible()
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
