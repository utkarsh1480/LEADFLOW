import axios from 'axios'
import { fixture } from './fixture'

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '' })

export async function getHealth() {
  const response = await api.get('/api/health')
  return response.data
}

export async function getCampaigns() {
  const response = await api.get('/api/campaigns')
  return response.data
}

export async function getCampaignDetails(id) {
  const response = await api.get('/api/campaigns/' + id)
  return response.data
}

export async function resetDemo() {
  await api.post('/api/demo/reset', {})
}

export async function sendWebhook(action) {
  const useSecondSample = action === 'fail' || action === 'retry'
  const body = fixture(useSecondSample)
  const headers = useSecondSample ? { 'X-Demo': action } : {}
  const response = await api.post('/api/webhook/leads', body, { headers })
  return response.data
}

export function getErrorMessage(error) {
  if (!axios.isAxiosError(error) || !error.response) return error.message
  const { status, data } = error.response
  return status + ' · ' + (data?.error || error.message)
}
