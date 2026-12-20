import { getConfigStatus } from '../../api/systemApi'

/** 'on' | 'not_set_up' | 'off': whether AI can write an evaluation draft here. */
export async function getAiState() {
  const ai = await getConfigStatus().then(({ data }) => data.evaluation_ai).catch(() => null)
  if (!ai?.enabled) return 'off'
  return ai.configured ? 'on' : 'not_set_up'
}

export const AI_TEXT = { on: 'eval.aiOn', not_set_up: 'eval.aiNotSetUp', off: 'eval.aiOff' }
