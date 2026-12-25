// What each dialog's form holds, turned into the request the API takes.
import api from '@/src/services/api'

import type { FormValues, SaveRecord } from './staff-companies-module'

const text = (values: FormValues, name: string) => String(values[name] ?? '').trim() || null
const texts = (values: FormValues, names: string[]) => Object.fromEntries(names.map((name) => [name, text(values, name)]))
const amount = (values: FormValues, name: string) => {
  const value = text(values, name)
  return value === null ? null : Number(value)
}

export const saveCompany: SaveRecord = async (id, values) => {
  const body = {
    ...texts(values, ['company_name', 'industry', 'province', 'address', 'email', 'phone', 'website', 'description', 'status_reason']),
    status: values.status,
    // A box that is off is absent from the form.
    show_on_landing: 'show_on_landing' in values,
  }
  const { data } = await (id ? api.put(`/companies/${id}`, body) : api.post('/companies', body))

  // The logo goes after the company exists, so its failure must not send the company twice.
  const logo = values.logo
  if (!(logo instanceof File) || !logo.size) return
  const form = new FormData()
  form.append('file', logo)
  try {
    await api.post(`/companies/${data.company_id}/logo`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  } catch {
    return 'logoFailed'
  }
}

export const restoreCompany = async (id: string) => {
  await api.put(`/companies/${id}`, { is_active: true })
}

export const savePosition: SaveRecord = async (id, values) => {
  const lines = String(values.requirements ?? '').split('\n').map((line) => line.trim()).filter(Boolean)
  const body = {
    ...texts(values, ['position_name', 'description', 'required_skills', 'project_topic', 'start_date', 'end_date', 'application_deadline']),
    company_id: values.company_id,
    // Absent when the list is switched off: leave what the position holds.
    ...('job_field_id' in values ? { job_field_id: text(values, 'job_field_id') } : {}),
    requirements: lines.length ? lines : null,
    capacity: amount(values, 'capacity'),
    salary: amount(values, 'salary'),
    status: values.status,
  }
  await (id ? api.patch(`/positions/${id}`, body) : api.post('/positions', body))
}

export const saveJobField: SaveRecord = async (id, values) => {
  const body = { name: text(values, 'name'), is_active: 'is_active' in values }
  await (id ? api.patch(`/job-fields/${id}`, body) : api.post('/job-fields', body))
}
