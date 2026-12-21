// The whole GABAY workflow through the browser, on the real stack (synthetic data only):
// learner -> assessment upload -> OCR -> extraction -> goal matching -> IEP -> ILAW ->
// progress -> year-end evaluation -> analytics, audit log and history.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

import { acceptDialogs, confirmDialog, daysAgo, field, navLink, schoolYear, signIn, signOut } from './helpers'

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
  // Stage 16: every role opens on its to-do home.
  await expect(page.getByRole('heading', { name: 'Hello, E2E' })).toBeVisible()

  // 1. Learner
  await navLink(page, 'Learners').click()
  await page.getByRole('link', { name: 'Add a learner' }).click()
  await field(page, 'Learner code').fill(CODE)
  await field(page, 'School year').fill(YEAR)
  await field(page, 'Grade level').selectOption('3')
  await field(page, 'First name').fill('Paolo')
  await field(page, 'Last name').fill('Endtoend')
  await field(page, 'Birth date').fill('2017-04-12')
  await field(page, 'Sex').selectOption('male')
  await field(page, 'Section').fill('Rosal')
  await page.getByRole('button', { name: 'Save learner' }).click()
  await expect(page.getByRole('heading', { name: 'Paolo Endtoend' })).toBeVisible()
  learnerUrl = new URL(page.url()).pathname
  // Stage 16: the 5-step tracker starts at "Report".
  const tracker = page.getByRole('navigation', { name: 'Learner progress through the IEP steps' })
  await expect(tracker.locator('a[aria-current="step"]')).toContainText('Report')

  await field(page, 'Teacher to assign').selectOption({ label: 'E2E Teacher' })
  await page.getByRole('button', { name: 'Assign' }).click()
  await expect(page.getByText('E2E Teacher').first()).toBeVisible()

  // 2. Add a report: details and pages on one screen. Reading starts by itself after saving.
  await page.getByRole('link', { name: 'Add a report' }).click()
  await expect(page.getByRole('heading', { name: 'Add a report for Paolo Endtoend' })).toBeVisible()
  await page.getByRole('radio', { name: /^Formal/ }).check()
  await field(page, 'Date of the report').fill(daysAgo(10, YEAR_START))
  await field(page, 'Assessed by').fill('Licensed Psychologist (sample)')
  await page.getByTestId('pages-files').setInputFiles(REPORT)
  await page.getByRole('button', { name: 'Save and start reading' }).click()
  await expect(page.getByText(/GABAY is reading it/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Process document' })).toHaveCount(0)
  await expect(page.getByText('A report is ready to check.')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('cell', { name: 'Needs your check' })).toBeVisible()
  await expect(tracker.locator('a[aria-current="step"]')).toContainText('Findings')

  // 3. One review screen (Stage 16 Phase 2): the report on the left, the findings on the right.
  //    GABAY found the findings right after reading.
  const check = page.getByRole('link', { name: /^Check what GABAY found/ }).first()
  if (!(await check.count())) await page.getByRole('cell', { name: 'formal_report.pdf', exact: true }).click()
  await check.click()
  await expect(page.getByRole('heading', { name: 'Check what GABAY found' })).toBeVisible()
  await expect(page.getByText('Autism Spectrum Disorder, Level 1, with language delay.').first()).toBeVisible({ timeout: 30_000 })
  // Fix a word in the text of page 1, then update the findings from the corrected text.
  await page.getByRole('button', { name: 'Fix the text of this page' }).click()
  const pageText = page.getByLabel('Text GABAY read on page 1')
  await pageText.fill(`${await pageText.inputValue()}\n(Reviewed by the coordinator.)`)
  await page.getByRole('button', { name: 'Save the text' }).click()
  await page.getByRole('button', { name: 'Update the findings' }).click()
  await confirmDialog(page)
  await expect(page.getByRole('button', { name: 'Update the findings' })).toHaveCount(0)
  // Approve: the report is marked done and we move on to choosing goals.
  await page.getByRole('button', { name: 'Looks right, approve' }).click()
  await confirmDialog(page)
  await expect(page.getByRole('heading', { name: 'Choose goals' })).toBeVisible()

  // 4. Choose goals: one click finds them; accept all strong matches (or the best one).
  await page.getByRole('button', { name: 'Find goals' }).click()
  await expect(page.getByText(/Strong match|Possible match/).first()).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText(/% match|Similarity|similarity/)).toHaveCount(0)  // no scores shown to users
  const acceptAll = page.getByRole('button', { name: 'Accept all strong matches' })
  if (await acceptAll.count()) {
    await acceptAll.click()
    await confirmDialog(page)
    await expect(page.getByText(/goals? accepted\./)).toBeVisible()
  } else {
    await page.getByRole('button', { name: 'Accept', exact: true }).first().click()
  }
  await expect(page.getByRole('link', { name: 'Next: finish the IEP' })).toBeVisible()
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
  // Stage 16: no Save button; the plan saves itself.
  await expect(page.getByRole('button', { name: 'Save details' })).toHaveCount(0)
  await expect(page.getByText(/^✓ Saved/).first()).toBeVisible()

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
    await card.getByRole('button', { name: 'Done' }).click()  // autosaved; Done closes the goal
    await expect(card.getByRole('button', { name: 'Done' })).toHaveCount(0)
  }

  await expect(page.getByText('All required information is complete.')).toBeVisible()
  await page.getByRole('button', { name: 'Finalize' }).click()
  await confirmDialog(page)
  await expect(page.getByText(/Finalized/).first()).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download DOCX' }).click()
  expect((await download).suggestedFilename()).toMatch(/\.docx$/)
})

test('Teacher: the quick weekly log fills the activity log and the progress record', async ({ page }) => {
  acceptDialogs(page)
  await signIn(page, 'teacher')
  // The Teacher's home lists the learner as "Not logged this week".
  await expect(page.getByRole('heading', { name: 'My learners this week' })).toBeVisible()
  await expect(page.getByText('Not logged this week', { exact: true })).toBeVisible()

  // Three weekly logs in the phone-friendly form (each one: activity + goal link + progress).
  await page.getByRole('link', { name: 'Log the week', exact: true }).click()
  for (const [days, title, value] of [[21, 'Turn-taking board game', '1'], [14, 'Conversation practice', '2'], [7, 'Show and tell', '3']]) {
    await expect(page.getByRole('heading', { name: 'Log the week' })).toBeVisible()
    await field(page, 'Date').fill(daysAgo(days, YEAR_START))
    await field(page, 'What did you do?').fill(title)
    await field(page, 'Short description').fill(`${title} in a small group.`)
    await page.getByRole('checkbox').first().check()
    // "How did it go?" follows the goal's measurement type.
    const result = page.getByRole('region', { name: 'How did it go?' })
    const outOf = result.getByLabel('Out of', { exact: true })
    if (await outOf.count()) await outOf.fill('4')
    const number = result.getByRole('spinbutton').first()
    if (await number.count()) await number.fill(value)
    else await result.getByRole('button', { name: new RegExp(`^${value}`) }).click()
    await page.getByRole('button', { name: 'Save log' }).click()
    await expect(page.getByText(/Saved: activity and progress/)).toBeVisible()
    await page.getByRole('button', { name: 'Log another' }).click()
  }

  // The learner's tabs show the result: linked activities and progress points.
  await page.goto(`${learnerUrl}?tab=ilaw`)
  await expect(page.getByText('Show and tell').first()).toBeVisible()
  await expect(page.getByText(/✓ Linked/).first()).toBeVisible()
  await page.goto(`${learnerUrl}?tab=progress`)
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
  // The draft saves itself. Finalize opens once the checklist is done, and asks first.
  await expect(page.getByText('Everything is written.')).toBeVisible()
  await page.getByRole('button', { name: 'Finalize evaluation' }).click()
  const ask = page.getByRole('alertdialog', { name: 'Finalize this evaluation?' })
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await expect(ask).toHaveCount(0)
  await page.getByRole('button', { name: 'Finalize evaluation' }).click()
  await ask.getByRole('button', { name: 'Finalize evaluation' }).click()
  await expect(page.getByText('Evaluation finalized.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Finalize evaluation' })).toHaveCount(0)

  // The evaluation is a full-screen page: Back returns to the learner, where the menu is.
  await page.getByRole('link', { name: /^Back/ }).click()
  await navLink(page, 'Analytics').click()
  await expect(page.getByText(/Active learners/i).first()).toBeVisible()

  await navLink(page, 'Audit log').click()
  for (const summary of ['finalized the IEP of', 'approved the findings for', 'finalized the evaluation of', 'uploaded a report file for']) {
    await expect(page.getByRole('listitem').filter({ hasText: `E2E Coordinator ${summary} Paolo Endtoend` }).first()).toBeVisible()
  }

  await page.goto(`${learnerUrl}?tab=history`)
  await expect(page.getByText('Opened learner profile').first()).toBeVisible()
  await expect(page.getByText('Added progress record').first()).toBeVisible()
  await signOut(page)
})
