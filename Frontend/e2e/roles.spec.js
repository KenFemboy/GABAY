// Role boundaries as users see them (runs after the full workflow created learner E2E-0001).
import { expect, test } from '@playwright/test'

import { field, signIn } from './helpers'

test('School Head reads learner records but cannot change them', async ({ page }) => {
  await signIn(page, 'head')
  await page.getByRole('link', { name: 'Learners' }).click()
  await page.getByRole('cell', { name: 'Endtoend, Paolo' }).click()
  await expect(page.getByRole('heading', { name: 'Paolo Endtoend' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit learner' })).toHaveCount(0)
  await expect(field(page, 'Teacher to assign')).toHaveCount(0)
  await page.getByRole('tab', { name: /Assessments/ }).click()
  await expect(page.getByRole('button', { name: 'New assessment' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Audit log' })).toHaveCount(0)
})

test('A Teacher who is not assigned cannot open the learner', async ({ page }) => {
  await signIn(page, 'other')
  await page.getByRole('link', { name: 'Learners' }).click()
  await expect(page.getByRole('cell', { name: 'Endtoend, Paolo' })).toHaveCount(0)
  await page.goto('/learners/1')
  await expect(page.getByRole('heading', { name: 'Learner not found' })).toBeVisible()
})

test('The System Admin manages users and the audit log, not learners', async ({ page }) => {
  await signIn(page, 'admin')
  await expect(page.getByRole('link', { name: 'Users' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Learners' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Audit log' }).click()
  await field(page, 'Type').selectOption('auth')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByText('Signed in').first()).toBeVisible()
  await page.goto('/learners')
  await expect(page.getByText(/not have access|not allowed|permission/i).first()).toBeVisible()
})
