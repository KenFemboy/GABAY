// The whole GABAY workflow through the browser, on the real stack (synthetic data only):
// learner -> assessment upload -> OCR -> extraction -> goal matching -> IEP -> ILAW ->
// progress -> year-end evaluation -> analytics, audit log and history.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

import { acceptDialogs, daysAgo, field, schoolYear, signIn, signOut } from './helpers'

const here = path.dirname(fileURLToPath(import.meta.url))
const REPORT = path.join(here, 'fixtures', 'formal_report.pdf')
const CODE = 'E2E-0001'
const YEAR = schoolYear()
const YEAR_START = `${YEAR.slice(0, 4)}-06-01`

test.describe.configure({ mode: 'serial' })

let learnerUrl = ''

test('Coordinator: learner, assessment, OCR, extraction and goal matching', async ({ page }) => {
  acceptDialogs(page)
  await signIn(page, 'coordinator')

  // 1. Learner
  await page.getByRole('link', { name: 'Learners' }).click()
  await page.getByRole('button', { name: 'Add learner' }).click()
  await field(page, 'Learner code').fill(CODE)
  await field(page, 'School year').fill(YEAR)
  await field(page, 'Grade level').selectOption('3')
  await field(page, 'First name').fill('Paolo')
  await field(page, 'Last name').fill('Endtoend')
  await field(page, 'Birth date').fill('2017-04-12')
  await field(page, 'Sex').selectOption('male')
  await field(page, 'Section').fill('Rosal')
  await page.getByRole('button', { name: 'Create learner' }).click()
  await expect(page.getByRole('heading', { name: 'Paolo Endtoend' })).toBeVisible()
  learnerUrl = new URL(page.url()).pathname

  await field(page, 'Teacher to assign').selectOption({ label: 'E2E Teacher' })
  await page.getByRole('button', { name: 'Assign' }).click()
  await expect(page.getByText('E2E Teacher').first()).toBeVisible()

  // 2. Assessment + document + OCR (text-layer PDF, processed by the worker)
  await page.getByRole('button', { name: 'New assessment' }).click()
  await field(page, 'Type').selectOption('formal')
  await field(page, 'Assessment date').fill(daysAgo(10, YEAR_START))
  await field(page, 'Assessor').fill('Licensed Psychologist (sample)')
  await page.getByRole('button', { name: 'Create assessment' }).click()
  await field(page, 'Upload assessment document').setInputFiles(REPORT)
  await page.getByRole('button', { name: 'Upload', exact: true }).click()
  await expect(page.getByText('Document uploaded.')).toBeVisible()
  await page.getByRole('button', { name: 'Process document' }).click()
  await expect(page.getByRole('link', { name: 'Review text' })).toBeVisible({ timeout: 60_000 })

  // OCR review: correct one page, then finalize the assessment.
  await page.getByRole('link', { name: 'Review text' }).click()
  const pageText = page.getByRole('textbox').first()
  await expect(pageText).toContainText('PSYCHOLOGICAL EVALUATION REPORT')
  await pageText.fill(`${await pageText.inputValue()}\n(Reviewed by the coordinator.)`)
  await page.getByRole('button', { name: 'Save page' }).click()
  await expect(page.getByRole('button', { name: 'Save page' })).toBeDisabled()
  await page.goto(learnerUrl)
  await page.getByRole('cell', { name: 'formal_report.pdf' }).click()  // expand the assessment row
  await page.getByRole('button', { name: 'Finalized', exact: true }).click()
  await expect(page.getByRole('link', { name: /^Analysis/ })).toBeVisible()

  // 3. Extraction + approval
  await page.getByRole('link', { name: /^Analysis/ }).click()
  await page.getByRole('button', { name: 'Run extraction' }).click()
  await expect(page.getByText('Autism Spectrum Disorder, Level 1, with language delay.').first()).toBeVisible()
  await page.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText(/approved/i).first()).toBeVisible()

  // 4. Goal matching: accept the best suggestion for the first need.
  await page.goto(`${learnerUrl}/goals`)
  await page.getByRole('button', { name: 'Run matching' }).click()  // opens the options panel
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible()
  await page.getByRole('button', { name: 'Run matching' }).last().click()
  const accept = page.getByRole('button', { name: 'Accept', exact: true }).first()
  await expect(accept).toBeVisible({ timeout: 90_000 })
  await accept.click()
  await expect(page.getByRole('button', { name: 'Undo' }).first()).toBeVisible()
})

test('Coordinator: build, finalize and download the IEP', async ({ page }) => {
  acceptDialogs(page)
  await signIn(page, 'coordinator')
  await page.goto(`${learnerUrl}?tab=iep`)
  await page.getByRole('button', { name: `Create IEP for ${YEAR}` }).click()
  await expect(page).toHaveURL(/\/ieps\/\d+/)

  // Plan details: period starting a month ago (so earlier data points fit), review date, team.
  await field(page, 'IEP start').fill(daysAgo(30, YEAR_START))
  await field(page, 'Annual review').fill(`${Number(YEAR.slice(0, 4)) + 1}-05-15`)
  await field(page, 'Accommodations and modifications').fill('Extra time on written tasks; visual schedule.')
  const team = field(page, 'Team member 1 name')
  if (!(await team.count())) await page.getByRole('button', { name: /Add member/ }).click()
  await field(page, 'Team member 1 name').fill('E2E Coordinator')
  await field(page, 'Team member 1 role').fill('SNED Coordinator')
  await page.getByRole('button', { name: 'Save details' }).click()
  await expect(page.getByRole('button', { name: 'Save details' })).toBeDisabled()

  // Each goal card (li#goal-<id>): baseline and responsible staff.
  const cards = page.locator('li[id^="goal-"]')
  const goals = await cards.count()
  expect(goals).toBeGreaterThan(0)
  for (let i = 0; i < goals; i += 1) {
    const card = cards.nth(i)
    await card.getByRole('button', { name: 'Edit', exact: true }).click()
    await field(card, 'Baseline (current performance)').fill('Succeeds in about 1 of 4 opportunities.')
    await field(card, 'Baseline value').fill('1')
    await field(card, 'Responsible staff').fill('E2E Teacher (adviser)')
    await card.getByRole('button', { name: 'Save goal' }).click()
    await expect(card.getByRole('button', { name: 'Save goal' })).toHaveCount(0)
  }

  await expect(page.getByText('All required information is complete.')).toBeVisible()
  await page.getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText(/Finalized/).first()).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download DOCX' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.docx$/)
})

test('Teacher: ILAW activity with a confirmed goal link, and progress data', async ({ page }) => {
  acceptDialogs(page)
  await signIn(page, 'teacher')
  await page.getByRole('link', { name: 'Learners' }).click()
  await page.getByRole('cell', { name: 'Endtoend, Paolo' }).click()

  await page.getByRole('tab', { name: /ILAW/ }).click()
  await page.getByRole('button', { name: 'Log activity' }).first().click()
  await field(page, 'Date').fill(daysAgo(3, YEAR_START))
  await field(page, 'Activity title').fill('Turn-taking board game')
  await field(page, 'Activity description').fill('Played a board game in a small group, practising waiting and taking turns.')
  await field(page, "Learner's response / performance").fill('Waited for his turn with two reminders.')
  await page.getByRole('button', { name: 'Log activity' }).last().click()
  await expect(page.getByText(/Activity logged/)).toBeVisible()
  const confirm = page.getByRole('button', { name: 'Confirm' }).first()
  if (await confirm.count()) {
    await confirm.click()
    await expect(page.getByText(/✓ Linked/).first()).toBeVisible()
  } else {
    // No suggestion above the threshold: link it to a goal by hand.
    await page.getByLabel(/Link (to )?another goal/).first().selectOption({ index: 1 })
    await page.getByRole('button', { name: 'Link' }).first().click()
  }

  await page.getByRole('tab', { name: /Progress/ }).click()
  // Three probes on the first goal (its own "Add data point" form, goal fixed).
  for (const [days, value] of [[21, '1'], [14, '2'], [7, '3']]) {
    await page.getByRole('button', { name: 'Add data point' }).first().click()
    const form = page.locator('form', { has: page.getByRole('combobox', { name: 'Evidence type' }) })
    await field(form, 'Date').fill(daysAgo(days, YEAR_START))
    await form.getByRole('spinbutton').first().fill(value)
    const outOf = field(form, 'Out of (trials given)')
    if (await outOf.count()) await outOf.fill('4')
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form).toHaveCount(0)
  }
  await expect(page.getByText('No data points yet.')).toHaveCount(0)
})

test('Coordinator: manual year-end evaluation, then analytics, audit log and history', async ({ page }) => {
  acceptDialogs(page)
  await signIn(page, 'coordinator')
  await page.goto(`${learnerUrl}?tab=evaluations`)
  await page.getByRole('button', { name: 'Write manually' }).click()
  await expect(page).toHaveURL(/\/evaluations\/\d+/)
  await field(page, 'Overall summary').fill('Paolo made steady progress this year, especially in turn-taking.')
  const narratives = page.getByLabel(/Narrative for goal/)
  for (let i = 0; i < (await narratives.count()); i += 1) {
    await narratives.nth(i).fill('Worked on this goal every week; success rose from 1 to 3 of 4 opportunities.')
  }
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  await page.getByRole('button', { name: 'Finalize' }).click()
  await expect(page.getByText('Evaluation finalized.')).toBeVisible()
  await expect(field(page, 'Overall summary')).toBeDisabled()

  await page.getByRole('link', { name: 'Analytics' }).click()
  await expect(page.getByText(/Active learners/i).first()).toBeVisible()

  await page.getByRole('link', { name: 'Audit log' }).click()
  for (const summary of ['Finalized IEP', 'Approved extraction', 'Finalized evaluation', 'Uploaded document']) {
    await expect(page.getByText(summary).first()).toBeVisible()
  }

  await page.goto(`${learnerUrl}?tab=history`)
  await expect(page.getByText('Opened learner profile').first()).toBeVisible()
  await expect(page.getByText('Added progress record').first()).toBeVisible()
  await signOut(page)
})
