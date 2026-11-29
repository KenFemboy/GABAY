import { describe, expect, it } from 'vitest'

import { getErrorCode, getErrorMessage, getFieldErrors } from './apiError'

const apiError = (error) => ({ response: { data: { error } } })

describe('apiError helpers', () => {
  it('reads the backend message and code', () => {
    const err = apiError({ code: 'invalid_credentials', message: 'Incorrect email or password.' })
    expect(getErrorMessage(err)).toBe('Incorrect email or password.')
    expect(getErrorCode(err)).toBe('invalid_credentials')
  })

  it('explains a network failure', () => {
    expect(getErrorMessage({ request: {} })).toBe('Cannot reach the server. Check your connection.')
  })

  it('falls back when there is no usable message', () => {
    expect(getErrorMessage(new Error('x'), 'Unable to sign in.')).toBe('Unable to sign in.')
    expect(getErrorCode(undefined)).toBeNull()
  })

  it('maps validation details to fields', () => {
    const err = apiError({ code: 'validation_error', message: 'Invalid', details: [
      { field: 'first_name', message: 'This field is required.' }, { message: 'no field' }] })
    expect(getFieldErrors(err)).toEqual({ first_name: 'This field is required.' })
  })
})
