import { describe, expect, it } from 'vitest'

import { translate } from './i18n/translate'
import { statusFor } from './status'

describe('statusFor (three user statuses)', () => {
  it('maps every backend value', () => {
    expect(statusFor('draft')).toBe('not_started')
    expect(statusFor('uploaded')).toBe('reading')
    expect(statusFor('processing')).toBe('reading')
    expect(statusFor('processed')).toBe('check')
    expect(statusFor('needs_review')).toBe('check')
    expect(statusFor('finalized')).toBe('done')
  })

  it('shows a failed read as its own status', () => {
    expect(statusFor('uploaded', 'Tesseract failed')).toBe('failed')
    expect(translate('en', 'status.failed')).toBe("Couldn't read this file. Try again.")
  })
})

describe('translate', () => {
  it('picks plurals and fills variables', () => {
    expect(translate('en', 'home.card.reports_to_check', { count: 1 })).toBe('1 report needs your check')
    expect(translate('en', 'home.card.reports_to_check', { count: 3 })).toBe('3 reports need your check')
    // Filipino entries are English copies marked TODO until a human translates them.
    expect(translate('fil', 'home.card.reports_to_check', { count: 3 })).toBe('3 reports need your check')
  })

  it('falls back to English, then to the key', () => {
    expect(translate('fil', 'lang.en')).toBe('EN') // not in the Filipino dictionary
    expect(translate('fil', 'no.such.key')).toBe('no.such.key')
    expect(translate('en', 'home.greeting', {})).toBe('Hello, {name}')
  })

  it('never uses machinery words for users', () => {
    for (const lang of ['en', 'fil']) {
      for (const key of ['status.reading', 'status.check', 'status.done', 'reports.reading', 'reports.ready']) {
        expect(translate(lang, key)).not.toMatch(/OCR|extraction|embedding|similarity|score/i)
      }
    }
  })
})
