import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

/** Tabs in tests: an in-memory BroadcastChannel. Like the real one, a message reaches the other channels of the same name, later. */
class FakeBroadcastChannel {
  static open = new Set()
  constructor(name) {
    this.name = name
    this.onmessage = null
    FakeBroadcastChannel.open.add(this)
  }
  postMessage(data) {
    const copy = structuredClone(data)
    for (const other of FakeBroadcastChannel.open) {
      if (other !== this && other.name === this.name) queueMicrotask(() => other.onmessage?.({ data: copy }))
    }
  }
  close() {
    FakeBroadcastChannel.open.delete(this)
  }
}
globalThis.BroadcastChannel = FakeBroadcastChannel

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  FakeBroadcastChannel.open.clear()
})
