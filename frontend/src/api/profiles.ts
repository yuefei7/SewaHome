import type { District } from './auth'
import { api } from './client'

export interface CustomerProfile {
  full_name: string
  email: string
  phone: string
  photo_url: string | null
}

export type LoginChange = { current_password: string } & (
  | { email: string }
  | { new_password: string }
)

export type VerificationStatus = 'unsubmitted' | 'pending' | 'approved' | 'rejected'

export interface ProviderProfile extends CustomerProfile {
  id: string
  bio: string
  years_experience: number
  district: District
  verification_status: VerificationStatus
  rating_avg: number | null
  rating_count: number
}

export type CustomerUpdate = Partial<Pick<CustomerProfile, 'full_name' | 'phone'>>
export type ProviderUpdate = Partial<
  Pick<ProviderProfile, 'full_name' | 'phone' | 'bio' | 'years_experience' | 'district'>
>

export const getCustomerProfile = async () =>
  (await api.get<CustomerProfile>('/customers/me')).data
export const updateCustomerProfile = async (changes: CustomerUpdate) =>
  (await api.patch<CustomerProfile>('/customers/me', changes)).data
export async function uploadCustomerPhoto(file: File) {
  const form = new FormData()
  form.set('file', file)
  return (await api.post<CustomerProfile>('/customers/me/photo', form)).data
}
/** Changing either one signs the customer out everywhere else. */
export const updateCustomerLogin = async (changes: LoginChange) =>
  (await api.post<CustomerProfile>('/customers/me/login', changes)).data

export const getProviderProfile = async () =>
  (await api.get<ProviderProfile>('/providers/me')).data
export const updateProviderProfile = async (changes: ProviderUpdate) =>
  (await api.patch<ProviderProfile>('/providers/me', changes)).data

export async function uploadPhoto(file: File) {
  const form = new FormData()
  form.set('file', file)
  return (await api.post<ProviderProfile>('/providers/me/photo', form)).data
}
